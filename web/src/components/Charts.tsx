import { formatNumber, type Breakdown, type SeriesPoint } from '../api';

const COLORS = ['#6366f1', '#22d3ee', '#34d399', '#f59e0b', '#f472b6', '#a78bfa'];

export function TrendChart({ series }: { series: SeriesPoint[] }) {
  const W = 680;
  const H = 190;
  const paddingX = 8;
  const paddingTop = 18;
  const chartBottom = H - 24;
  const max = Math.max(1, ...series.map((s) => s.count));
  const slot = (W - paddingX * 2) / series.length;
  const barWidth = Math.max(4, slot * 0.58);
  const step = Math.ceil(series.length / 7);
  const total = series.reduce((sum, s) => sum + s.count, 0);

  return (
    <div className="trend">
      <div className="trend-head">
        <div>
          <span className="section-label">访问趋势</span>
          <strong className="trend-total">{formatNumber(total)}</strong>
          <span className="muted">次点击</span>
        </div>
        <span className="muted">峰值 {formatNumber(max)} / 天</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="trend-svg" role="img" aria-label="访问趋势柱状图">
        <defs>
          <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#818cf8" />
            <stop offset="100%" stopColor="#4338ca" stopOpacity="0.55" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75, 1].map((r) => (
          <line
            key={r}
            x1={paddingX}
            x2={W - paddingX}
            y1={paddingTop + (chartBottom - paddingTop) * (1 - r)}
            y2={paddingTop + (chartBottom - paddingTop) * (1 - r)}
            stroke="rgba(148,163,184,0.12)"
            strokeDasharray="4 6"
          />
        ))}
        {series.map((point, i) => {
          const height = Math.max(3, ((chartBottom - paddingTop) * point.count) / max);
          const x = paddingX + i * slot + (slot - barWidth) / 2;
          const y = chartBottom - height;
          const label = point.day.slice(5).replace('-', '/');
          return (
            <g key={point.day}>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={height}
                rx={Math.min(5, barWidth / 2)}
                fill="url(#barGradient)"
                className="trend-bar"
              >
                <title>{`${point.day}：${point.count} 次`}</title>
              </rect>
              {i % step === 0 && (
                <text x={x + barWidth / 2} y={H - 6} textAnchor="middle" className="axis-label">
                  {label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function DeviceDonut({ items }: { items: Breakdown[] }) {
  const total = items.reduce((sum, item) => sum + item.count, 0) || 1;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 140 140" className="donut">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="rgba(148,163,184,0.15)" strokeWidth="16" />
        {items.map((item, i) => {
          const ratio = item.count / total;
          const dash = ratio * circumference;
          const circle = (
            <circle
              key={item.name}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={COLORS[i % COLORS.length]}
              strokeWidth="16"
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
              transform="rotate(-90 70 70)"
            >
              <title>{`${item.name}：${Math.round(ratio * 100)}%`}</title>
            </circle>
          );
          offset += dash;
          return circle;
        })}
        <text x="70" y="66" textAnchor="middle" className="donut-value">
          {formatNumber(total)}
        </text>
        <text x="70" y="86" textAnchor="middle" className="donut-label">
          总点击
        </text>
      </svg>
      <ul className="legend">
        {items.map((item, i) => (
          <li key={item.name}>
            <i style={{ background: COLORS[i % COLORS.length] }} />
            <span>{item.name}</span>
            <b>{Math.round((item.count / total) * 100)}%</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BreakdownList({
  title,
  items,
  emptyText = '暂无数据',
}: {
  title: string;
  items: Breakdown[];
  emptyText?: string;
}) {
  const max = Math.max(1, ...items.map((item) => item.count));
  return (
    <div className="breakdown">
      <span className="section-label">{title}</span>
      {items.length === 0 && <p className="muted empty">{emptyText}</p>}
      <ul>
        {items.slice(0, 5).map((item) => (
          <li key={item.name}>
            <div className="breakdown-row">
              <span className="breakdown-name" title={item.name}>
                {item.name}
              </span>
              <span className="breakdown-count">{formatNumber(item.count)}</span>
            </div>
            <div className="breakdown-track">
              <div style={{ width: `${(item.count / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
