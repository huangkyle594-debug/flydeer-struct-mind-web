import { useEffect, useState } from 'react';
import Modal from '../../components/Modal';

interface AtlasFormModalProps {
  open: boolean;
  title: string;
  initialName?: string;
  initialDescription?: string;
  submitText: string;
  onClose: () => void;
  onSubmit: (name: string, description: string) => void;
}

export default function AtlasFormModal({
  open,
  title,
  initialName = '',
  initialDescription = '',
  submitText,
  onClose,
  onSubmit,
}: AtlasFormModalProps) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setDescription(initialDescription);
    }
  }, [open, initialName, initialDescription]);

  return (
    <Modal open={open} title={title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onSubmit(name.trim(), description.trim());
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
            className="w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </div>
        <div>
          <label htmlFor="atlas-desc" className="mb-1 block text-sm text-fg-mute">
            描述（可选）
          </label>
          <textarea
            id="atlas-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="这个图集用来整理什么？"
            className="w-full resize-none rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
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
