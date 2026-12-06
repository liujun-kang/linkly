import { db, localDay } from './db.js';

// 固定种子，保证每次生成的数据口径一致
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type SeedResult = { skipped: true; links: number } | { skipped: false; links: number; visits: number; visitors: number };

export function seedDemoData(force = false): SeedResult {
  const rand = mulberry32(20241206);
  const weighted = <T>(pairs: [T, number][]): T => {
    const total = pairs.reduce((s, [, w]) => s + w, 0);
    let r = rand() * total;
    for (const [v, w] of pairs) {
      r -= w;
      if (r <= 0) return v;
    }
    return pairs[0][0];
  };

  const existing = db.prepare('SELECT COUNT(*) AS n FROM links').get() as { n: number };
  if (existing.n > 0 && !force) {
    return { skipped: true, links: existing.n };
  }

  if (force) {
    db.exec('DELETE FROM visits; DELETE FROM links; DELETE FROM sqlite_sequence;');
  }

  const links = [
    { code: 'prd', title: '产品需求文档 v2.1', url: 'https://docs.qq.com/doc/DU2xQbG1hY2N0Z0Zz', daysAgo: 46, weight: 3 },
    { code: 'onboard', title: '新人入职指引', url: 'https://www.yuque.com/linkly/team/onboarding', daysAgo: 38, weight: 2 },
    { code: 'autumn', title: '秋季活动落地页', url: 'https://linkly-demo.example.com/campaign/autumn-2024', daysAgo: 24, weight: 5 },
    { code: 'repo', title: 'GitHub 开源主页', url: 'https://github.com/linkly-demo/linkly', daysAgo: 60, weight: 1 },
    { code: 'survey', title: '内测用户问卷', url: 'https://wj.qq.com/s2/1489201/linkly-beta', daysAgo: 15, weight: 4 },
    { code: 'design', title: '设计规范 v3.0', url: 'https://www.figma.com/file/9xKq2mLinkly/design-system', daysAgo: 33, weight: 2 },
    { code: 'demo', title: '产品演示视频', url: 'https://www.bilibili.com/video/BV1LinklyDemo', daysAgo: 20, weight: 3 },
    { code: 'jobs', title: '内推岗位合集', url: 'https://linkly-demo.example.com/jobs', daysAgo: 9, weight: 2 },
    { code: 'release', title: '版本更新日志', url: 'https://linkly-demo.example.com/changelog', daysAgo: 12, weight: 1 },
  ];

  const insertLink = db.prepare(
    'INSERT INTO links (code, url, title, created_at, expires_at, status) VALUES (?, ?, ?, ?, ?, 1)',
  );
  const insertVisit = db.prepare(
    `INSERT INTO visits (link_id, ts, day, ip_hash, device, browser, os, referer_host)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  const rows = links.map((l) => {
    const created = new Date();
    created.setDate(created.getDate() - l.daysAgo);
    created.setHours(10, 0, 0, 0);
    const info = insertLink.run(l.code, l.url, l.title, created.toISOString(), null);
    return { id: Number(info.lastInsertRowid), ...l, created };
  });

  const referers: [string, number][] = [
    ['直接访问', 30],
    ['mp.weixin.qq.com', 24],
    ['feishu.cn', 13],
    ['weibo.com', 8],
    ['zhihu.com', 7],
    ['www.google.com', 6],
    ['www.baidu.com', 5],
    ['其他', 7],
  ];

  const micro = (seed: number) => mulberry32(seed);

  // 访客池：控制重复访问比例，使“独立访客”< 总点击数
  const VISITOR_POOL = 5200;
  const visitors = Array.from({ length: VISITOR_POOL }, (_, i) => `v${i.toString(36).padStart(4, '0')}`);
  const pickVisitor = () => visitors[Math.floor(rand() * VISITOR_POOL)];

  let total = 0;
  const DAYS = 30;

  for (let d = DAYS - 1; d >= 0; d -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - d);
    const weekday = date.getDay();
    const weekendFactor = weekday === 0 || weekday === 6 ? 0.62 : 1;
    // 整体缓慢增长的曲线，最后一周有一次活动高峰
    const growth = 90 + (DAYS - d) * 7;
    const campaignBoost = d <= 6 ? 170 : d <= 13 ? 70 : 0;
    const base = Math.round((growth + campaignBoost) * weekendFactor * (0.82 + rand() * 0.36));

    const weights = rows
      .filter((l) => date.getTime() >= l.created.getTime() - 86400000)
      .map((l) => {
        let w = l.weight;
        if (d <= 6 && l.code === 'autumn') w += 6;
        if (d <= 13 && l.code === 'survey') w += 4;
        return { l, w };
      });
    const sumW = weights.reduce((s, x) => s + x.w, 0);

    for (const { l, w } of weights) {
      const cnt = Math.round((base * w) / sumW);
      for (let i = 0; i < cnt; i += 1) {
        const r = micro(total * 7919 + i);
        const hour = 8 + Math.floor(r() * 14);
        const minute = Math.floor(r() * 60);
        const ts = new Date(date);
        ts.setHours(hour, minute, Math.floor(r() * 60), 0);

        const device = weighted<'手机' | '桌面' | '平板'>([
          ['手机', 66],
          ['桌面', 28],
          ['平板', 6],
        ]);

        let os: string;
        let browser: string;
        if (device === '手机') {
          os = weighted([['iOS', 52], ['Android', 48]]);
          browser = weighted([['微信', 58], ['Safari', 18], ['Chrome', 16], ['其他', 8]]);
        } else if (device === '平板') {
          os = weighted([['iOS', 70], ['Android', 30]]);
          browser = weighted([['Safari', 55], ['微信', 25], ['Chrome', 20]]);
        } else {
          os = weighted([['Windows 10/11', 70], ['macOS', 26], ['Linux', 4]]);
          browser = weighted([['Chrome', 52], ['Edge', 20], ['Safari', 12], ['Firefox', 9], ['微信', 7]]);
        }

        insertVisit.run(
          l.id,
          ts.toISOString(),
          localDay(ts),
          pickVisitor(),
          device,
          browser,
          os,
          weighted(referers),
        );
        total += 1;
      }
    }
  }

  const nVisits = (db.prepare('SELECT COUNT(*) AS n FROM visits').get() as { n: number }).n;
  const nUniq = (db.prepare('SELECT COUNT(DISTINCT ip_hash) AS n FROM visits').get() as { n: number })
    .n;

  return { skipped: false, links: rows.length, visits: nVisits, visitors: nUniq };
}

/** 空库时自动写入演示数据，保证部署后的页面有内容可展示 */
export function ensureDemoData() {
  const n = (db.prepare('SELECT COUNT(*) AS n FROM links').get() as { n: number }).n;
  if (n === 0) seedDemoData(false);
}
