import { useEffect, useRef, useState } from 'react';
import Modal from '../../components/Modal';

interface AtlasFormModalProps {
  open: boolean;
  title: string;
  initialName?: string;
  initialDescription?: string;
  initialTags?: string[];
  /** 可选标签（来自 GET /tags） */
  availableTags?: string[];
  submitText: string;
  onClose: () => void;
  onSubmit: (name: string, description: string, tags: string[]) => void;
}

const inputCls =
  'w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20';

export default function AtlasFormModal({
  open,
  title,
  initialName = '',
  initialDescription = '',
  initialTags = [],
  availableTags = [],
  submitText,
  onClose,
  onSubmit,
}: AtlasFormModalProps) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [tags, setTags] = useState<string[]>(initialTags);
  const [tagMenuOpen, setTagMenuOpen] = useState(false);
  const tagMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setDescription(initialDescription);
      setTags(initialTags);
      setTagMenuOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!tagMenuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!tagMenuRef.current?.contains(e.target as Node)) setTagMenuOpen(false);
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [tagMenuOpen]);

  const unusedTags = availableTags.filter((t) => !tags.includes(t));
  const triggerLabel =
    unusedTags.length === 0
      ? availableTags.length === 0
        ? '暂无可用标签'
        : '已选完全部标签'
      : '选择标签';

  return (
    <Modal open={open} title={title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onSubmit(name.trim(), description.trim(), tags);
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="atlas-name" className="mb-1 block text-sm text-fg-mute">
            名称
          </label>
          <input
            id="atlas-name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：产品知识体系"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="atlas-desc" className="mb-1 block text-sm text-fg-mute">
            简介（可选）
          </label>
          <textarea
            id="atlas-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="这个图集用来整理什么？"
            className={`${inputCls} resize-none`}
          />
        </div>
        <div>
          <span id="atlas-tags-label" className="mb-1 block text-sm text-fg-mute">
            标签（可选）
          </span>
          <div ref={tagMenuRef} className="relative">
            <button
              id="atlas-tags"
              type="button"
              aria-haspopup="listbox"
              aria-expanded={tagMenuOpen}
              aria-labelledby="atlas-tags-label"
              disabled={unusedTags.length === 0}
              onClick={() => setTagMenuOpen((v) => !v)}
              className={`${inputCls} flex items-center justify-between text-left disabled:cursor-not-allowed disabled:opacity-50 ${
                unusedTags.length === 0 ? 'text-fg-faint' : 'text-fg-mute'
              }`}
            >
              <span>{triggerLabel}</span>
              <svg
                viewBox="0 0 16 16"
                className={`size-4 shrink-0 text-fg-faint transition-transform ${tagMenuOpen ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden
              >
                <path d="M4 6l4 4 4-4" />
              </svg>
            </button>
            {tagMenuOpen && unusedTags.length > 0 && (
              <ul
                role="listbox"
                aria-labelledby="atlas-tags-label"
                className="absolute inset-x-0 z-30 mt-1 max-h-48 overflow-y-auto rounded-lg border border-line-strong bg-surface-3 py-1 shadow-lg shadow-black/40"
              >
                {unusedTags.map((tag) => (
                  <li key={tag} role="option">
                    <button
                      type="button"
                      onClick={() => {
                        setTags((prev) => (prev.includes(tag) ? prev : [...prev, tag]));
                        setTagMenuOpen(false);
                      }}
                      className="block w-full px-3 py-1.5 text-left text-sm text-fg hover:bg-white/5"
                    >
                      {tag}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="flex items-center gap-1 rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-xs text-accent"
                >
                  {tag}
                  <button
                    type="button"
                    aria-label={`移除标签 ${tag}`}
                    onClick={() => setTags(tags.filter((t) => t !== tag))}
                    className="text-accent/70 hover:text-accent"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-3.5 py-2 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="rounded-md bg-accent-deep px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-40"
          >
            {submitText}
          </button>
        </div>
      </form>
    </Modal>
  );
}
