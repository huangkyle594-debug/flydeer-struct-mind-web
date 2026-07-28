import {
  useWorkspaceStore,
  getGraphPath,
  getDescendantIds,
} from '../../stores/workspaceStore';

/**
 * 打开的图标签：只展示根图（文件夹顶层），内嵌图不产生标签。
 * 激活态跟随当前激活图所属的根图；脏标与关闭时的保存检查覆盖整棵子树。
 */
export default function GraphTabs() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const openGraphIds = useWorkspaceStore((s) => s.openGraphIds);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const dirtyGraphIds = useWorkspaceStore((s) => s.dirtyGraphIds);
  const setActiveGraph = useWorkspaceStore((s) => s.setActiveGraph);
  const requestCloseGraph = useWorkspaceStore((s) => s.requestCloseGraph);

  const activeRootId = activeGraphId ? getGraphPath(graphs, activeGraphId)[0]?.id : null;

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
      {openGraphIds.map((id) => {
        const graph = graphs[id];
        if (!graph) return null;
        const active = id === activeRootId;
        const dirty =
          Boolean(dirtyGraphIds[id]) ||
          getDescendantIds(graphs, id).some((d) => dirtyGraphIds[d]);
        return (
          <div
            key={id}
            className={`group flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-sm transition-colors ${
              active
                ? 'border-accent/40 bg-accent/10 text-accent'
                : 'border-transparent text-fg-mute hover:bg-surface-3 hover:text-fg'
            }`}
          >
            {dirty && (
              <span
                title="有未保存的变更"
                className="size-1.5 shrink-0 rounded-full bg-accent"
              />
            )}
            <button onClick={() => setActiveGraph(id)} className="max-w-36 truncate">
              {graph.name}
            </button>
            <button
              aria-label={`关闭 ${graph.name}`}
              onClick={() => requestCloseGraph(id)}
              className="rounded p-0.5 text-fg-faint opacity-0 hover:bg-white/10 hover:text-fg focus:opacity-100 group-hover:opacity-100"
            >
              <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M3 3l6 6M9 3l-6 6" />
              </svg>
            </button>
          </div>
        );
      })}
      {openGraphIds.length === 0 && (
        <span className="px-1 text-sm text-fg-faint">没有打开的图，从左侧「打开图」选择</span>
      )}
    </div>
  );
}
