import { useState } from 'react';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import Modal from '../../components/Modal';

export default function GraphTabs() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const openGraphIds = useWorkspaceStore((s) => s.openGraphIds);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const setActiveGraph = useWorkspaceStore((s) => s.setActiveGraph);
  const closeGraph = useWorkspaceStore((s) => s.closeGraph);
  const openGraph = useWorkspaceStore((s) => s.openGraph);
  const createGraph = useWorkspaceStore((s) => s.createGraph);

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
      {openGraphIds.map((id) => {
        const graph = graphs[id];
        if (!graph) return null;
        const active = id === activeGraphId;
        return (
          <div
            key={id}
            className={`group flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-sm transition-colors ${
              active
                ? 'border-accent/40 bg-accent/10 text-accent'
                : 'border-transparent text-fg-mute hover:bg-surface-3 hover:text-fg'
            }`}
          >
            <button onClick={() => setActiveGraph(id)} className="max-w-36 truncate">
              {graph.name}
            </button>
            {openGraphIds.length > 1 && (
              <button
                aria-label={`关闭 ${graph.name}`}
                onClick={() => closeGraph(id)}
                className="rounded p-0.5 text-fg-faint opacity-0 hover:bg-white/10 hover:text-fg focus:opacity-100 group-hover:opacity-100"
              >
                <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M3 3l6 6M9 3l-6 6" />
                </svg>
              </button>
            )}
          </div>
        );
      })}

      <button
        aria-label="新建图"
        onClick={() => { setName(''); setCreating(true); }}
        className="shrink-0 rounded-md p-1.5 text-fg-faint hover:bg-surface-3 hover:text-fg"
      >
        <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M8 3v10M3 8h10" />
        </svg>
      </button>

      <Modal open={creating} title="新建图" onClose={() => setCreating(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            setCreating(false);
            void createGraph(name.trim(), null).then((g) => openGraph(g.id));
          }}
          className="space-y-4"
        >
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="图的名称"
            className="w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="rounded-md px-3.5 py-2 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="rounded-md bg-accent-deep px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-40"
            >
              创建并打开
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
