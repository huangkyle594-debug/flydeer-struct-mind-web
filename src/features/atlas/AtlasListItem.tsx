import { useState } from 'react';
import type { AtlasListEntry, AtlasStatus } from '../../types';
import { formatDateTime } from '../../utils/time';
import Modal from '../../components/Modal';

interface AtlasListItemProps {
  item: AtlasListEntry;
  onOpen: () => void;
  onPublish: () => void;
  onEditInfo: () => void;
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
  onPublish,
  onEditInfo,
  onDelete,
}: AtlasListItemProps) {
  const [publishOpen, setPublishOpen] = useState(false);
  const status = STATUS_STYLE[item.status];
  const actionBtn = 'rounded-md px-2.5 py-1 text-xs transition-colors';

  return (
    <>
      <article
        onClick={onOpen}
        className="group cursor-pointer rounded-xl border border-line bg-surface-2 p-4 transition-colors hover:border-accent/40"
      >
        <div className="flex items-center gap-2">
          <h3 className="font-display truncate text-base font-semibold text-fg">{item.name}</h3>
          <span className="shrink-0 text-xs text-fg-mute">@{item.authorName}</span>
          {(item.editable || item.status !== 'published') && (
            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] ${status.cls}`}>
              {status.label}
            </span>
          )}
          <span className="ml-auto shrink-0 font-mono text-[11px] text-fg-faint">
            {formatDateTime(item.updatedAt)}
          </span>
        </div>

        {/* 简介：超长省略，hover 以 title 展示全部 */}
        <p
          title={item.description || undefined}
          className="mt-1.5 line-clamp-2 min-h-10 text-sm leading-relaxed text-fg-mute"
        >
          {item.description || '暂无简介'}
        </p>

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
                  onClick={() => setPublishOpen(true)}
                  className={`${actionBtn} bg-accent-deep font-medium text-white hover:bg-accent-hover`}
                >
                  发布
                </button>
              )}
              <button
                onClick={onEditInfo}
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
            </div>
          )}
        </div>
      </article>

      <Modal open={publishOpen} title="确认发布" onClose={() => setPublishOpen(false)}>
        <p className="text-sm leading-relaxed text-fg-mute">
          申请发布后将进入人审阶段，期间任何改动都会导致图集回滚到草稿状态，确认现在提交吗？
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={() => setPublishOpen(false)}
            className="rounded-md px-3.5 py-2 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg"
          >
            取消
          </button>
          <button
            onClick={() => {
              setPublishOpen(false);
              onPublish();
            }}
            className="rounded-md bg-accent-deep px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover"
          >
            确认提交
          </button>
        </div>
      </Modal>
    </>
  );
}
