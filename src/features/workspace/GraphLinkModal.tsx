import { useEffect, useState } from 'react';
import Modal from '../../components/Modal';
import { useWorkspaceStore } from '../../stores/workspaceStore';

interface GraphLinkModalProps {
  open: boolean;
  onClose: () => void;
  /** 新建子图完成后回调 */
  onSubmit: (graphId: string, graphName: string) => void;
}

/** 子图入口：仅允许新建子图，不允许链接已有图 */
export default function GraphLinkModal({ open, onClose, onSubmit }: GraphLinkModalProps) {
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const createGraph = useWorkspaceStore((s) => s.createGraph);

  const [name, setName] = useState('');

  useEffect(() => {
    if (open) setName('');
  }, [open]);

  async function handleSubmit() {
    if (!name.trim()) return;
    const graph = await createGraph(name.trim(), activeGraphId);
    onSubmit(graph.id, graph.name);
  }

  return (
    <Modal open={open} title="新建子图" onClose={onClose}>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void handleSubmit();
        }}
        placeholder="子图名称"
        className="w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
      />

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-md px-3.5 py-2 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg"
        >
          取消
        </button>
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={!name.trim()}
          className="rounded-md bg-accent-deep px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-40"
        >
          确定
        </button>
      </div>
    </Modal>
  );
}
