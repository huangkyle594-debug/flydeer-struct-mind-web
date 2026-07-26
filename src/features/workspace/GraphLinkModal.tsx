import { useEffect, useState } from 'react';
import Modal from '../../components/Modal';
import { useWorkspaceStore } from '../../stores/workspaceStore';

interface GraphLinkModalProps {
  open: boolean;
  onClose: () => void;
  /** 确定链接目标后回调（新建子图时已完成创建） */
  onSubmit: (graphId: string, graphName: string) => void;
}

/** 图节点的目标选择：链接图集内已有图，或新建一张子图 */
export default function GraphLinkModal({ open, onClose, onSubmit }: GraphLinkModalProps) {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const createGraph = useWorkspaceStore((s) => s.createGraph);

  const [tab, setTab] = useState<'create' | 'link'>('create');
  const [name, setName] = useState('');
  const [targetId, setTargetId] = useState('');

  const candidates = Object.values(graphs).filter((g) => g.id !== activeGraphId);

  useEffect(() => {
    if (open) {
      setTab('create');
      setName('');
      setTargetId(candidates[0]?.id ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function handleSubmit() {
    if (tab === 'create') {
      if (!name.trim()) return;
      const graph = await createGraph(name.trim(), activeGraphId);
      onSubmit(graph.id, graph.name);
    } else {
      const target = graphs[targetId];
      if (!target) return;
      onSubmit(target.id, target.name);
    }
  }

  const tabBtn = (value: 'create' | 'link', label: string) => (
    <button
      onClick={() => setTab(value)}
      className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
        tab === value ? 'bg-surface-3 font-medium text-accent' : 'text-fg-mute hover:text-fg'
      }`}
    >
      {label}
    </button>
  );

  return (
    <Modal open={open} title="添加图节点" onClose={onClose}>
      <div className="mb-4 flex rounded-lg border border-line bg-surface-1 p-0.5">
        {tabBtn('create', '新建子图')}
        {tabBtn('link', '链接已有图')}
      </div>

      {tab === 'create' ? (
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void handleSubmit(); }}
          placeholder="子图名称"
          className="w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
        />
      ) : candidates.length === 0 ? (
        <p className="rounded-md bg-surface-1 px-3 py-4 text-center text-sm text-fg-mute">
          图集内暂无其他图可链接，可切换到「新建子图」。
        </p>
      ) : (
        <select
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
          aria-label="选择要链接的图"
          className="w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
        >
          {candidates.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <button
          onClick={onClose}
          className="rounded-md px-3.5 py-2 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg"
        >
          取消
        </button>
        <button
          onClick={() => void handleSubmit()}
          disabled={tab === 'create' ? !name.trim() : !graphs[targetId]}
          className="rounded-md bg-accent-deep px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-40"
        >
          确定
        </button>
      </div>
    </Modal>
  );
}
