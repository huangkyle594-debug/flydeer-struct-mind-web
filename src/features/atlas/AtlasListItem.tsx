import { useEffect, useRef, useState } from 'react';
import type { AtlasListEntry, AtlasStatus } from '../../types';
import { formatTime } from '../../utils/time';

interface AtlasListItemProps {
  item: AtlasListEntry;
  onOpen: () => void;
  onEdit: () => void;
  onPublish: () => void;
  onEditInfo: () => void;
  onExport: () => void;
  onDelete: () => void;
}

const STATUS_STYLE: Record<AtlasStatus, { label: string; cls: string }> = {
  draft: { label: '草稿', cls: 'border-line-strong bg-surface-1 text-fg-mute' },
  pending: { label: '待审核', cls: 'border-amber-400/30 bg-amber-400/10 text-amber-400' },
  published: { label: '已发布', cls: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-400' },
};

export default function AtlasListItem({
  item,
  onOpen,
  onEdit,
  onPublish,
  onEditInfo,
  onExport,
  onDelete,
}: AtlasListItemProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [menuOpen]);

  const status = STATUS_STYLE[item.status];
  const actionBtn =
    'rounded-md px-2.5 py-1 text-xs transition-colors';

  return (
    <article
      onClick={onOpen}
      className="group cursor-pointer rounded-xl border border-line bg-surface-2 p-4 transition-colors hover:border-accent/40"
    >
      <div className="flex items-center gap-2">
        <h3 className="font-display truncate text-base font-semibold text-fg">{item.name}</h3>
        {(item.editable || item.status !== 'published') && (
          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] ${status.cls}`}>
            {status.label}
          </span>
        )}
        {/* 作者右靠 */}
        <span className="ml-auto shrink-0 text-xs text-fg-mute">{item.authorName}</span>
      </div>

      {/* 简介：超长省略，hover 以 title 展示全部 */}
      <p
        title={item.description || undefined}
        className="mt-1.5 line-clamp-2 min-h-10 text-sm leading-relaxed text-fg-mute"
      >
        {item.description || '暂无简介'}
      </p>

      <div className="mt-2 font-mono text-[11px] text-fg-faint">
        创建于 {formatTime(item.createdAt)} · {item.graphIds.length} 张图
      </div>

      <div className="mt-3 flex items-center gap-1.5">
        <div className="flex min-w-0 flex-wrap gap-1.5">
          {item.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-line-strong bg-surface-1 px-2 py-0.5 text-[11px] text-fg-mute"
            >
              {tag}
            </span>
          ))}
        </div>

        {/* 后端返回编辑权限，可编辑时才展示操作 */}
        {item.editable && (
          <div
            className="ml-auto flex shrink-0 items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            {item.status === 'draft' && (
              <button
                onClick={onPublish}
                className={`${actionBtn} bg-accent-deep font-medium text-white hover:bg-accent-hover`}
              >
                发布
              </button>
            )}
            <button
              onClick={onEdit}
              className={`${actionBtn} border border-line-strong text-fg-mute hover:bg-surface-3 hover:text-fg`}
            >
              编辑
            </button>
            <button
              onClick={onDelete}
              className={`${actionBtn} border border-danger/30 text-danger hover:bg-danger/10`}
            >
              删除
            </button>
            <div ref={menuRef} className="relative">
              <button
                aria-label="更多操作"
                onClick={() => setMenuOpen((v) => !v)}
                className="rounded-md p-1 text-fg-faint hover:bg-surface-3 hover:text-fg"
              >
                <svg viewBox="0 0 16 16" className="size-4" fill="currentColor">
                  <circle cx="3" cy="8" r="1.4" />
                  <circle cx="8" cy="8" r="1.4" />
                  <circle cx="13" cy="8" r="1.4" />
                </svg>
              </button>
              {menuOpen && (
                <div className="absolute right-0 z-10 mt-1 w-32 overflow-hidden rounded-lg border border-line-strong bg-surface-3 py-1 shadow-lg shadow-black/40">
                  <button
                    className="block w-full px-3 py-1.5 text-left text-sm text-fg hover:bg-white/5"
                    onClick={() => {
                      setMenuOpen(false);
                      onEditInfo();
                    }}
                  >
                    修改信息
                  </button>
                  <button
                    className="block w-full px-3 py-1.5 text-left text-sm text-fg hover:bg-white/5"
                    onClick={() => {
                      setMenuOpen(false);
                      onExport();
                    }}
                  >
                    导出 JSON
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
