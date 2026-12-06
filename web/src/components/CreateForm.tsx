import { useState, type FormEvent } from 'react';
import { api, type LinkItem } from '../api';

export function CreateForm({ onCreated }: { onCreated: (link: LinkItem) => void }) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const link = await api.create({
        url: url.trim(),
        title: title.trim() || undefined,
        slug: slug.trim() || undefined,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
      });
      setUrl('');
      setTitle('');
      setSlug('');
      setExpiresAt('');
      onCreated(link);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="create-card" onSubmit={handleSubmit}>
      <div className="create-fields">
        <label className="field grow">
          <span>目标链接</span>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com/very/long/url"
            required
            inputMode="url"
          />
        </label>
        <label className="field">
          <span>标题（可选）</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="用于列表识别"
            maxLength={60}
          />
        </label>
        <label className="field">
          <span>自定义短码（可选）</span>
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="autumn"
            maxLength={20}
          />
        </label>
        <label className="field">
          <span>过期时间（可选）</span>
          <input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        </label>
        <button className="primary" type="submit" disabled={submitting}>
          {submitting ? '生成中…' : '生成短链'}
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}
    </form>
  );
}
