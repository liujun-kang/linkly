import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

// 生产环境运行在只读的应用目录中，数据文件放到系统临时目录
const defaultDir =
  process.env.NODE_ENV === 'production'
    ? path.join(os.tmpdir(), 'linkly-data')
    : path.resolve(process.cwd(), 'data');
const dataDir = process.env.DATA_DIR ?? defaultDir;
fs.mkdirSync(dataDir, { recursive: true });

export const db = new Database(path.join(dataDir, 'linkly.db'));
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    url TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    expires_at TEXT,
    status INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    link_id INTEGER NOT NULL,
    ts TEXT NOT NULL,
    day TEXT NOT NULL,
    ip_hash TEXT NOT NULL,
    device TEXT NOT NULL,
    browser TEXT NOT NULL,
    os TEXT NOT NULL,
    referer_host TEXT NOT NULL,
    FOREIGN KEY (link_id) REFERENCES links(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_visits_link_ts ON visits(link_id, ts);
  CREATE INDEX IF NOT EXISTS idx_visits_day ON visits(day);
  CREATE INDEX IF NOT EXISTS idx_links_code ON links(code);
`);

export type LinkRow = {
  id: number;
  code: string;
  url: string;
  title: string;
  created_at: string;
  expires_at: string | null;
  status: number;
};

export type VisitInput = {
  linkId: number;
  ts: Date;
  ipHash: string;
  device: string;
  browser: string;
  os: string;
  refererHost: string;
};

export const localDay = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const hashIp = (ip: string) =>
  crypto.createHash('sha256').update(`${ip}|linkly`).digest('hex').slice(0, 12);

const insertVisitStmt = db.prepare(`
  INSERT INTO visits (link_id, ts, day, ip_hash, device, browser, os, referer_host)
  VALUES (@linkId, @ts, @day, @ipHash, @device, @browser, @os, @refererHost)
`);

export function recordVisit(input: VisitInput) {
  insertVisitStmt.run({
    linkId: input.linkId,
    ts: input.ts.toISOString(),
    day: localDay(input.ts),
    ipHash: input.ipHash,
    device: input.device,
    browser: input.browser,
    os: input.os,
    refererHost: input.refererHost,
  });
}

export function findLinkByCode(code: string) {
  return db.prepare('SELECT * FROM links WHERE code = ?').get(code) as LinkRow | undefined;
}

export function findLinkById(id: number) {
  return db.prepare('SELECT * FROM links WHERE id = ?').get(id) as LinkRow | undefined;
}

export function codeExists(code: string) {
  return !!db.prepare('SELECT 1 FROM links WHERE code = ?').get(code);
}

export function createLink(data: {
  code: string;
  url: string;
  title: string;
  expiresAt: string | null;
}) {
  const now = new Date().toISOString();
  const info = db
    .prepare(
      'INSERT INTO links (code, url, title, created_at, expires_at, status) VALUES (?, ?, ?, ?, ?, 1)',
    )
    .run(data.code, data.url, data.title, now, data.expiresAt);
  return findLinkById(Number(info.lastInsertRowid))!;
}

export function listLinks(opts: { q?: string; limit: number; offset: number }) {
  const where = opts.q
    ? 'WHERE l.code LIKE @q OR l.url LIKE @q OR l.title LIKE @q'
    : '';
  const params = opts.q
    ? { q: `%${opts.q}%`, limit: opts.limit, offset: opts.offset }
    : { limit: opts.limit, offset: opts.offset };

  const rows = db
    .prepare(
      `SELECT l.*,
              (SELECT COUNT(*) FROM visits v WHERE v.link_id = l.id) AS clicks,
              (SELECT MAX(ts) FROM visits v WHERE v.link_id = l.id) AS last_visit_at
       FROM links l ${where}
       ORDER BY l.created_at DESC
       LIMIT @limit OFFSET @offset`,
    )
    .all(params) as (LinkRow & { clicks: number; last_visit_at: string | null })[];

  const total = db
    .prepare(`SELECT COUNT(*) AS n FROM links l ${where}`)
    .get(opts.q ? { q: `%${opts.q}%` } : {}) as { n: number };

  return { rows, total: total.n };
}

export function updateLinkStatus(id: number, status: number) {
  db.prepare('UPDATE links SET status = ? WHERE id = ?').run(status, id);
  return findLinkById(id);
}

export function deleteLink(id: number) {
  db.prepare('DELETE FROM visits WHERE link_id = ?').run(id);
  return db.prepare('DELETE FROM links WHERE id = ?').run(id).changes > 0;
}

export function dailySeries(days: number, linkId?: number) {
  const since = new Date();
  since.setDate(since.getDate() - (days - 1));
  const sinceDay = localDay(since);

  const rows = linkId
    ? (db
        .prepare(
          'SELECT day, COUNT(*) AS n FROM visits WHERE day >= ? AND link_id = ? GROUP BY day',
        )
        .all(sinceDay, linkId) as { day: string; n: number }[])
    : (db
        .prepare('SELECT day, COUNT(*) AS n FROM visits WHERE day >= ? GROUP BY day')
        .all(sinceDay) as { day: string; n: number }[]);

  const map = new Map(rows.map((r) => [r.day, r.n]));
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(since);
    d.setDate(since.getDate() + i);
    const day = localDay(d);
    return { day, count: map.get(day) ?? 0 };
  });
}

export function groupBreakdown(
  column: 'device' | 'browser' | 'os' | 'referer_host',
  days: number,
  linkId?: number,
) {
  const since = new Date();
  since.setDate(since.getDate() - (days - 1));
  const sinceDay = localDay(since);

  const sql = linkId
    ? `SELECT ${column} AS name, COUNT(*) AS count FROM visits
       WHERE day >= ? AND link_id = ? GROUP BY ${column} ORDER BY count DESC LIMIT 8`
    : `SELECT ${column} AS name, COUNT(*) AS count FROM visits
       WHERE day >= ? GROUP BY ${column} ORDER BY count DESC LIMIT 8`;

  return db.prepare(sql).all(...(linkId ? [sinceDay, linkId] : [sinceDay])) as {
    name: string;
    count: number;
  }[];
}

export function recentVisits(linkId: number, limit = 10) {
  return db
    .prepare(
      `SELECT ts, device, browser, os, referer_host AS refererHost
       FROM visits WHERE link_id = ? ORDER BY ts DESC LIMIT ?`,
    )
    .all(linkId, limit) as {
    ts: string;
    device: string;
    browser: string;
    os: string;
    refererHost: string;
  }[];
}

export function todayClicks() {
  const row = db
    .prepare('SELECT COUNT(*) AS n FROM visits WHERE day = ?')
    .get(localDay(new Date())) as { n: number };
  return row.n;
}

export function totals(linkId?: number) {
  const where = linkId ? 'WHERE link_id = ?' : '';
  const args = linkId ? [linkId] : [];
  const visits = db
    .prepare(`SELECT COUNT(*) AS n FROM visits ${where}`)
    .get(...args) as { n: number };
  const uniq = db
    .prepare(`SELECT COUNT(DISTINCT ip_hash) AS n FROM visits ${where}`)
    .get(...args) as { n: number };
  return { clicks: visits.n, visitors: uniq.n };
}

export function linkCount() {
  return (db.prepare('SELECT COUNT(*) AS n FROM links').get() as { n: number }).n;
}

export function topLinks(days: number, limit = 5) {
  const since = new Date();
  since.setDate(since.getDate() - (days - 1));
  return db
    .prepare(
      `SELECT l.id, l.code, l.title, COUNT(v.id) AS count
       FROM links l LEFT JOIN visits v ON v.link_id = l.id AND v.day >= ?
       GROUP BY l.id ORDER BY count DESC LIMIT ?`,
    )
    .all(localDay(since), limit) as {
    id: number;
    code: string;
    title: string;
    count: number;
  }[];
}
