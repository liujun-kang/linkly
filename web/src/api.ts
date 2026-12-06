export type LinkItem = {
  id: number;
  code: string;
  url: string;
  title: string;
  createdAt: string;
  expiresAt: string | null;
  status: number;
  clicks: number;
  lastVisitAt: string | null;
  shortUrl: string;
};

export type SeriesPoint = { day: string; count: number };
export type Breakdown = { name: string; count: number };

export type Overview = {
  links: number;
  clicks: number;
  visitors: number;
  today: number;
  days: number;
  series: SeriesPoint[];
  devices: Breakdown[];
  browsers: Breakdown[];
  referers: Breakdown[];
  topLinks: { id: number; code: string; title: string; count: number }[];
};

export type LinkStats = {
  link: LinkItem;
  clicks: number;
  visitors: number;
  series: SeriesPoint[];
  devices: Breakdown[];
  browsers: Breakdown[];
  referers: Breakdown[];
  recent: {
    ts: string;
    device: string;
    browser: string;
    os: string;
    refererHost: string;
  }[];
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `请求失败 (${res.status})`);
  return data as T;
}

export const api = {
  overview: (days: number) => request<Overview>(`/api/overview?days=${days}`),
  links: (params: { q?: string; page?: number; size?: number }) => {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    search.set('page', String(params.page ?? 1));
    search.set('size', String(params.size ?? 20));
    return request<{ items: LinkItem[]; total: number }>(`/api/links?${search}`);
  },
  create: (body: { url: string; title?: string; slug?: string; expiresAt?: string }) =>
    request<LinkItem>('/api/links', { method: 'POST', body: JSON.stringify(body) }),
  updateStatus: (id: number, status: number) =>
    request<LinkItem>(`/api/links/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/links/${id}`, { method: 'DELETE' }),
  stats: (id: number, days: number) => request<LinkStats>(`/api/links/${id}/stats?days=${days}`),
};

export function relativeTime(iso: string | null) {
  if (!iso) return '暂无访问';
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} 小时前`;
  const day = Math.floor(hour / 24);
  if (day < 30) return `${day} 天前`;
  return new Date(iso).toLocaleDateString('zh-CN');
}

export function formatNumber(n: number) {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`;
  return n.toLocaleString('zh-CN');
}
