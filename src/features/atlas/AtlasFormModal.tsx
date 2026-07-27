import { useEffect, useState } from 'react';
import Modal from '../../components/Modal';

interface AtlasFormModalProps {
  open: boolean;
  title: string;
  initialName?: string;
  initialDescription?: string;
  initialTags?: string[];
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
  submitText,
  onClose,
  onSubmit,
}: AtlasFormModalProps) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [tags, setTags] = useState<string[]>(initialTags);
  const [tagInput, setTagInput] = useState('');

  useEffect(() => {
    if (open) {
      setName(initialName);
      setDescription(initialDescription);
      setTags(initialTags);
      setTagInput('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function addTag() {
    const tag = tagInput.trim();
    if (tag && !tags.includes(tag)) setTags([...tags, tag]);
    setTagInput('');
  }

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
          <label htmlFor="atlas-tags" className="mb-1 block text-sm text-fg-mute">
            标签（回车添加）
          </label>
          <input
            id="atlas-tags"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addTag();
              }
            }}
            placeholder="例如：架构"
            className={inputCls}
          />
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
