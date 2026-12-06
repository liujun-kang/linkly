import { useEffect, useState } from 'react';
import { api, formatNumber, relativeTime, type LinkStats } from '../api';
import { BreakdownList, DeviceDonut, TrendChart } from './Charts';

export function LinkDetail({
  linkId,
  days,
  onClose,
  onCopy,
}: {
  linkId: number;
  days: number;
  onClose: () => void;
  onCopy: (shortUrl: string) => void;
}) {
  const [data, setData] = useState<LinkStats | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setData(null);
    api
      .stats(linkId, days)
      .then((res) => alive && setData(res))
      .catch((err: Error) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, [linkId, days]);

  return (
    <div className="drawer-mask" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <header className="drawer-head">
          <div>
            <span className="muted">/{data?.link.code ?? '...'}</span>
            <h3>{data?.link.title || '链接详情'}</h3>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>

        {error && <p className="form-error">{error}</p>}
        {!data && !error && <p className="muted">加载中…</p>}

        {data && (
          <>
            <div className="drawer-link" onClick={() => onCopy(data.link.shortUrl)}>
              {data.link.shortUrl}
              <span>点击复制</span>
            </div>

            <div className="mini-stats">
              <div>
                <span>点击</span>
                <strong>{formatNumber(data.clicks)}</strong>
              </div>
              <div>
                <span>独立访客</span>
                <strong>{formatNumber(data.visitors)}</strong>
              </div>
              <div>
                <span>最近访问</span>
                <strong>{relativeTime(data.recent[0]?.ts ?? null)}</strong>
              </div>
            </div>

            <TrendChart series={data.series} />
            <DeviceDonut items={data.devices} />
            <BreakdownList title="访问来源" items={data.referers} />
            <BreakdownList title="浏览器分布" items={data.browsers} />

            <div className="recent">
              <span className="section-label">最近访问记录</span>
              <ul>
                {data.recent.length === 0 && <li className="muted">暂无访问</li>}
                {data.recent.map((visit, i) => (
                  <li key={`${visit.ts}-${i}`}>
                    <span>{relativeTime(visit.ts)}</span>
                    <span className="muted">
                      {visit.device} · {visit.browser} · {visit.refererHost}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
