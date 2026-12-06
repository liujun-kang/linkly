import { relativeTime, type LinkItem } from '../api';

type Props = {
  items: LinkItem[];
  loading: boolean;
  onOpen: (link: LinkItem) => void;
  onCopy: (link: LinkItem) => void;
  onToggle: (link: LinkItem) => void;
  onDelete: (link: LinkItem) => void;
};

export function LinkTable({ items, loading, onOpen, onCopy, onToggle, onDelete }: Props) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>短链 / 标题</th>
            <th className="hide-sm">目标地址</th>
            <th>点击</th>
            <th className="hide-md">最近访问</th>
            <th>状态</th>
            <th className="right">操作</th>
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan={6} className="table-empty">
                加载中…
              </td>
            </tr>
          )}
          {!loading && items.length === 0 && (
            <tr>
              <td colSpan={6} className="table-empty">
                还没有短链，先在上方创建一条
              </td>
            </tr>
          )}
          {!loading &&
            items.map((link) => (
              <tr key={link.id} className="link-row">
                <td>
                  <button className="code-cell" onClick={() => onOpen(link)}>
                    <span className="short-code">/{link.code}</span>
                    <span className="link-title">{link.title || '未命名短链'}</span>
                  </button>
                </td>
                <td className="hide-sm">
                  <span className="url-cell" title={link.url}>
                    {link.url}
                  </span>
                </td>
                <td>
                  <span className={`clicks ${link.clicks > 0 ? '' : 'muted'}`}>{link.clicks}</span>
                </td>
                <td className="hide-md muted">{relativeTime(link.lastVisitAt)}</td>
                <td>
                  <span className={`status ${link.status === 1 ? 'on' : 'off'}`}>
                    {link.status === 1 ? '生效中' : '已停用'}
                  </span>
                </td>
                <td className="right">
                  <div className="row-actions">
                    <button onClick={() => onCopy(link)} title="复制短链">
                      复制
                    </button>
                    <button onClick={() => onToggle(link)} title="启用或停用">
                      {link.status === 1 ? '停用' : '启用'}
                    </button>
                    <button className="danger" onClick={() => onDelete(link)} title="删除">
                      删除
                    </button>
                  </div>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
