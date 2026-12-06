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
    { code: '1212', title: '双12主会场', url: 'https://m.example-shop.com/campaign/1212', daysAgo: 14, weight: 7 },
    { code: 'coupon', title: '满300减80 优惠券', url: 'https://m.example-shop.com/coupon/300-80', daysAgo: 11, weight: 5 },
    { code: 'live', title: '12.12 直播预约', url: 'https://live.example-shop.com/room/1212', daysAgo: 8, weight: 4 },
    { code: 'new', title: '冬季新品首发', url: 'https://m.example-shop.com/new-arrival/winter', daysAgo: 19, weight: 3 },
    { code: 'lottery', title: '加购抽奖活动', url: 'https://m.example-shop.com/lottery', daysAgo: 6, weight: 3 },
    { code: 'member', title: '会员日专享价', url: 'https://m.example-shop.com/member-day', daysAgo: 27, weight: 2 },
    { code: 'store', title: '附近门店导购', url: 'https://m.example-shop.com/store-locator', daysAgo: 34, weight: 2 },
    { code: 'help', title: '售后与退换货指南', url: 'https://help.example-shop.com/return-policy', daysAgo: 45, weight: 1 },
    { code: 'app', title: 'App 下载引导页', url: 'https://m.example-shop.com/app', daysAgo: 52, weight: 2 },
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
    ['www.douyin.com', 25],
    ['www.xiaohongshu.com', 19],
    ['mp.weixin.qq.com', 18],
    ['直接访问', 16],
    ['weibo.com', 6],
    ['www.kuaishou.com', 6],
    ['www.baidu.com', 4],
    ['其他', 6],
  ];

  const micro = (seed: number) => mulberry32(seed);

  // 访客池：控制重复访问比例，使“独立访客”< 总点击数
  const VISITOR_POOL = 9000;
  const visitors = Array.from({ length: VISITOR_POOL }, (_, i) => `v${i.toString(36).padStart(4, '0')}`);
  const pickVisitor = () => visitors[Math.floor(rand() * VISITOR_POOL)];

  let total = 0;
  const DAYS = 30;

  for (let d = DAYS - 1; d >= 0; d -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - d);
    const weekday = date.getDay();
    const weekendFactor = weekday === 0 || weekday === 6 ? 0.62 : 1;
    // 大促前流量逐日爬升，越靠近 12.12 增幅越明显
    const growth = 150 + (DAYS - d) * 12;
    const campaignBoost = d <= 6 ? 420 : d <= 13 ? 180 : 0;
    const base = Math.round((growth + campaignBoost) * weekendFactor * (0.82 + rand() * 0.36));

    const weights = rows
      .filter((l) => date.getTime() >= l.created.getTime() - 86400000)
      .map((l) => {
        let w = l.weight;
        if (d <= 6 && (l.code === '1212' || l.code === 'live')) w += 8;
        if (d <= 13 && (l.code === 'coupon' || l.code === 'lottery')) w += 5;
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
          ['手机', 86],
          ['桌面', 10],
          ['平板', 4],
        ]);

        let os: string;
        let browser: string;
        if (device === '手机') {
          os = weighted([['iOS', 44], ['Android', 56]]);
          browser = weighted([['微信', 42], ['Chrome', 22], ['Safari', 14], ['其他', 22]]);
        } else if (device === '平板') {
          os = weighted([['iOS', 62], ['Android', 38]]);
          browser = weighted([['Safari', 46], ['微信', 28], ['Chrome', 26]]);
        } else {
          os = weighted([['Windows 10/11', 72], ['macOS', 26], ['Linux', 2]]);
          browser = weighted([['Chrome', 55], ['Edge', 18], ['Safari', 11], ['微信', 10], ['Firefox', 6]]);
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
