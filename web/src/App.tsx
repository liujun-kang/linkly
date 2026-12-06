import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  api,
  formatNumber,
  type LinkItem,
  type Overview,
} from './api';
import { BreakdownList, DeviceDonut, TrendChart } from './components/Charts';
import { CreateForm } from './components/CreateForm';
import { LinkDetail } from './components/LinkDetail';
import { LinkTable } from './components/LinkTable';

const RANGES = [7, 14, 30];

export default function App() {
  const [days, setDays] = useState(14);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [links, setLinks] = useState<LinkItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<number | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2200);
  }, []);

  const loadOverview = useCallback(async (range: number) => {
    try {
      setOverview(await api.overview(range));
    } catch (err) {
      notify((err as Error).message);
    }
  }, [notify]);

  const loadLinks = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const res = await api.links({ q, size: 50 });
      setLinks(res.items);
      setTotal(res.total);
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadOverview(days);
  }, [days, loadOverview]);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    loadLinks(query);
  }, [query, loadLinks]);

  const copy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        notify('已复制到剪贴板');
      } catch {
        notify('复制失败，请手动复制');
      }
    },
    [notify],
  );

  async function handleCreated(link: LinkItem) {
    notify(`短链已生成：/${link.code}`);
    await Promise.all([loadLinks(query), loadOverview(days)]);
  }

  async function handleToggle(link: LinkItem) {
    try {
      await api.updateStatus(link.id, link.status === 1 ? 0 : 1);
      notify(link.status === 1 ? '已停用该链接' : '已启用该链接');
      loadLinks(query);
    } catch (err) {
      notify((err as Error).message);
    }
  }

  async function handleDelete(link: LinkItem) {
    if (!window.confirm(`确定删除 /${link.code} 及其访问记录？`)) return;
    try {
      await api.remove(link.id);
      if (selectedId === link.id) setSelectedId(null);
      notify('已删除');
      await Promise.all([loadLinks(query), loadOverview(days)]);
    } catch (err) {
      notify((err as Error).message);
    }
  }

  const stats = useMemo(() => {
    if (!overview) return [];
    const avg = overview.series.length
      ? Math.round(overview.series.reduce((s, p) => s + p.count, 0) / overview.series.length)
      : 0;
    return [
      { label: '短链总数', value: formatNumber(overview.links), sub: `当前展示 ${total} 条` },
      { label: '累计点击', value: formatNumber(overview.clicks), sub: `近 ${days} 天趋势` },
      { label: '独立访客', value: formatNumber(overview.visitors), sub: '按 IP 去重' },
      { label: '今日点击', value: formatNumber(overview.today), sub: `日均 ${formatNumber(avg)}` },
    ];
  }, [overview, days, total]);

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <span className="logo">L</span>
          <div>
            <h1>Linkly</h1>
            <p>短链生成 · 访问分析</p>
          </div>
        </div>
        <div className="topbar-right">
          <span className="chip">Node.js + SQLite</span>
          <div className="range">
            {RANGES.map((range) => (
              <button
                key={range}
                className={range === days ? 'active' : ''}
                onClick={() => setDays(range)}
              >
                {range} 天
              </button>
            ))}
          </div>
        </div>
      </header>

      <section className="stats">
        {stats.map((item) => (
          <div className="stat-card" key={item.label}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <em>{item.sub}</em>
          </div>
        ))}
      </section>

      <section className="charts">
        <div className="panel trend-panel">
          {overview ? <TrendChart series={overview.series} /> : <p className="muted">加载中…</p>}
        </div>
        <div className="panel">
          <span className="section-label">设备分布</span>
          {overview ? <DeviceDonut items={overview.devices} /> : <p className="muted">加载中…</p>}
        </div>
        <div className="panel">
          <BreakdownList title="访问来源 Top 5" items={overview?.referers ?? []} />
        </div>
      </section>

      <section className="panel links-panel">
        <div className="links-head">
          <div>
            <h2>短链管理</h2>
            <p className="muted">点击短码查看单条链接的访问分析</p>
          </div>
          <input
            className="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索短码、标题或链接"
          />
        </div>

        <CreateForm onCreated={handleCreated} />

        <LinkTable
          items={links}
          loading={loading}
          onOpen={(link) => setSelectedId(link.id)}
          onCopy={(link) => copy(link.shortUrl)}
          onToggle={handleToggle}
          onDelete={handleDelete}
        />
      </section>

      <footer className="footer">
        Linkly · React + Node.js/Express + SQLite · 演示数据为内置种子生成
      </footer>

      {selectedId !== null && (
        <LinkDetail
          linkId={selectedId}
          days={days}
          onClose={() => setSelectedId(null)}
          onCopy={copy}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
