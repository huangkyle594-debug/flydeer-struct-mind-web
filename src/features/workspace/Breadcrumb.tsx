import { useWorkspaceStore, getGraphPath } from '../../stores/workspaceStore';

/** 当前图的嵌套路径，等宽字体呈现"文件路径"感，每一级可点击跳转 */
export default function Breadcrumb() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const openGraph = useWorkspaceStore((s) => s.openGraph);

  if (!activeGraphId) return null;
  const path = getGraphPath(graphs, activeGraphId);

  return (
    <nav aria-label="图路径" className="flex items-center gap-1 overflow-x-auto font-mono text-xs">
      <span className="text-fg-faint">~</span>
      {path.map((graph, i) => {
        const last = i === path.length - 1;
        return (
          <span key={graph.id} className="flex shrink-0 items-center gap-1">
            <span className="text-fg-faint/60">/</span>
            {last ? (
              <span className="rounded bg-accent/10 px-1.5 py-0.5 font-medium text-accent">
                {graph.name}
              </span>
            ) : (
              <button
                onClick={() => openGraph(graph.id)}
                className="rounded px-1.5 py-0.5 text-fg-mute hover:bg-surface-3 hover:text-fg"
              >
                {graph.name}
              </button>
            )}
          </span>
        );
      })}
    </nav>
  );
}
