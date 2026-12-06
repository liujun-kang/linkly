import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  createLink,
  codeExists,
  dailySeries,
  deleteLink,
  findLinkByCode,
  findLinkById,
  groupBreakdown,
  hashIp,
  linkCount,
  listLinks,
  recordVisit,
  recentVisits,
  todayClicks,
  topLinks,
  totals,
  updateLinkStatus,
} from './db.js';
import { parseUa, refererHost } from './ua.js';
import { ensureDemoData } from './demoData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3001);
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL ?? '').replace(/\/$/, '');

const app = express();
app.set('trust proxy', true);
app.use(cors());
app.use(express.json({ limit: '64kb' }));

const RESERVED = new Set(['api', 'admin', 'assets', 'stats', 'login', 'favicon.ico']);
const ALPHABET = '23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';

function randomCode(len = 6) {
  let out = '';
  const bytes = crypto.randomBytes(len);
  for (let i = 0; i < len; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

function baseUrl(req: express.Request) {
  return PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`;
}

function serializeLink(req: express.Request, row: any) {
  return {
    id: row.id,
    code: row.code,
    url: row.url,
    title: row.title,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    status: row.status,
    clicks: row.clicks ?? 0,
    lastVisitAt: row.last_visit_at ?? null,
    shortUrl: `${baseUrl(req)}/${row.code}`,
  };
}

const api = express.Router();

api.get('/health', (_req, res) => {
  res.json({ ok: true, uptime: Math.round(process.uptime()) });
});

api.get('/overview', (req, res) => {
  const days = Math.min(90, Math.max(7, Number(req.query.days) || 14));
  const t = totals();
  res.json({
    links: linkCount(),
    clicks: t.clicks,
    visitors: t.visitors,
    today: todayClicks(),
    days,
    series: dailySeries(days),
    devices: groupBreakdown('device', days),
    browsers: groupBreakdown('browser', days),
    referers: groupBreakdown('referer_host', days),
    topLinks: topLinks(days),
  });
});

api.get('/links', (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const size = Math.min(100, Math.max(1, Number(req.query.size) || 20));
  const q = String(req.query.q ?? '').trim();
  const { rows, total } = listLinks({ q: q || undefined, limit: size, offset: (page - 1) * size });
  res.json({ items: rows.map((r) => serializeLink(req, r)), total, page, size });
});

api.post('/links', (req, res) => {
  const body = req.body ?? {};
  const url = String(body.url ?? '').trim();
  const title = String(body.title ?? '').trim().slice(0, 60);
  const slug = String(body.slug ?? '').trim();
  const expiresAt = body.expiresAt ? new Date(String(body.expiresAt)) : null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return res.status(400).json({ error: '请输入合法的链接地址' });
  }
  if (!/^https?:$/.test(parsed.protocol)) {
    return res.status(400).json({ error: '仅支持 http / https 链接' });
  }
  if (url.length > 2048) {
    return res.status(400).json({ error: '链接过长（上限 2048 字符）' });
  }
  if (slug && !/^[a-zA-Z0-9_-]{3,20}$/.test(slug)) {
    return res.status(400).json({ error: '短码需为 3-20 位字母、数字、下划线或短横线' });
  }
  if (slug && RESERVED.has(slug.toLowerCase())) {
    return res.status(400).json({ error: '该短码为系统保留字' });
  }
  if (expiresAt && Number.isNaN(expiresAt.getTime())) {
    return res.status(400).json({ error: '过期时间格式不正确' });
  }
  if (expiresAt && expiresAt.getTime() <= Date.now()) {
    return res.status(400).json({ error: '过期时间需晚于当前时间' });
  }

  let code = slug;
  if (code) {
    if (codeExists(code)) return res.status(409).json({ error: '该短码已被占用' });
  } else {
    do {
      code = randomCode(6);
    } while (codeExists(code));
  }

  const row = createLink({ code, url, title, expiresAt: expiresAt ? expiresAt.toISOString() : null });
  return res.status(201).json(serializeLink(req, row));
});

api.patch('/links/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!findLinkById(id)) return res.status(404).json({ error: '链接不存在' });
  const status = req.body?.status === 0 ? 0 : 1;
  res.json(serializeLink(req, updateLinkStatus(id, status)));
});

api.delete('/links/:id', (req, res) => {
  const ok = deleteLink(Number(req.params.id));
  if (!ok) return res.status(404).json({ error: '链接不存在' });
  res.json({ ok: true });
});

api.get('/links/:id/stats', (req, res) => {
  const id = Number(req.params.id);
  const row = findLinkById(id);
  if (!row) return res.status(404).json({ error: '链接不存在' });
  const days = Math.min(90, Math.max(7, Number(req.query.days) || 14));
  const t = totals(id);
  res.json({
    link: serializeLink(req, { ...row, clicks: t.clicks }),
    clicks: t.clicks,
    visitors: t.visitors,
    series: dailySeries(days, id),
    devices: groupBreakdown('device', days, id),
    browsers: groupBreakdown('browser', days, id),
    referers: groupBreakdown('referer_host', days, id),
    recent: recentVisits(id),
  });
});

app.use('/api', api);

// 静态资源：生产环境由后端托管前端构建产物
const webDist = path.resolve(__dirname, '../../web/dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
}

// 短链跳转 + 访问记录
app.get('/:code', (req, res) => {
  const link = findLinkByCode(req.params.code);
  if (!link || link.status !== 1) {
    return res.status(404).send('链接不存在或已停用');
  }
  if (link.expires_at && new Date(link.expires_at).getTime() < Date.now()) {
    return res.status(410).send('链接已过期');
  }

  const ua = req.get('user-agent') ?? '';
  recordVisit({
    linkId: link.id,
    ts: new Date(),
    ipHash: hashIp(req.ip ?? '0.0.0.0'),
    ...parseUa(ua),
    refererHost: refererHost(req.get('referer')),
  });

  return res.redirect(302, link.url);
});

if (!fs.existsSync(webDist)) {
  app.get('/', (_req, res) => {
    res.json({ service: 'Linkly API', hint: '开发环境请访问前端 http://localhost:5173' });
  });
}

app.use((_req, res) => res.status(404).json({ error: 'Not Found' }));

// 统一错误响应，避免把堆栈直接返回给前端
app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) return next(err);
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: '请求体不是合法的 JSON' });
  }
  console.error(err);
  return res.status(500).json({ error: '服务器内部错误' });
});

app.listen(PORT, () => {
  try {
    ensureDemoData();
  } catch (err) {
    console.error('初始数据初始化失败：', err);
  }
  console.log(`Linkly API 已启动: http://localhost:${PORT}`);
});
