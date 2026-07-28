import { useState } from 'react';
import {
  useWorkspaceStore,
  getGraphPath,
  buildGraphTree,
  type GraphTreeNode,
} from '../../stores/workspaceStore';
import Breadcrumb from './Breadcrumb';

const COLLAPSED_KEY = 'struct-mind:tree-collapsed';

/**
 * 根图目录树面板：展示当前激活图所属根图的整棵目录结构（文件夹语义）。
 * 可折叠：收起时退化为路径面包屑，只显示当前图的祖先链。
 */
export default function GraphTreePanel() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);

  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === '1');

  const rootId = activeGraphId ? getGraphPath(graphs, activeGraphId)[0]?.id : undefined;
  const tree = rootId ? buildGraphTree(graphs, rootId) : null;

  function toggle() {
    setCollapsed((v) => {
      localStorage.setItem(COLLAPSED_KEY, v ? '0' : '1');
      return !v;
    });
  }

  return (
    <div className="border-b border-line bg-surface-1 px-3 py-1.5">
      <div className="flex items-start gap-1">
        <button
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? '展开目录树' : '收起目录树'}
          title={collapsed ? '展开目录树' : '收起目录树'}
          className="mt-px shrink-0 rounded p-0.5 text-fg-faint hover:bg-surface-3 hover:text-fg"
        >
          <svg
            viewBox="0 0 12 12"
            className={`size-3 transition-transform ${collapsed ? '-rotate-90' : ''}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M2.5 4.5 6 8l3.5-3.5" />
          </svg>
        </button>

        {collapsed ? (
          <Breadcrumb />
        ) : tree ? (
          <div
            role="tree"
            aria-label="根图目录结构"
            className="max-h-40 min-w-0 flex-1 overflow-y-auto"
          >
            <TreeRow node={tree} depth={0} />
          </div>
        ) : (
          <span className="font-mono text-xs text-fg-faint">没有打开的图</span>
        )}
      </div>
    </div>
  );
}

function TreeRow({ node, depth }: { node: GraphTreeNode; depth: number }) {
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const dirtyGraphIds = useWorkspaceStore((s) => s.dirtyGraphIds);
  const openGraph = useWorkspaceStore((s) => s.openGraph);
  const requestCloseGraph = useWorkspaceStore((s) => s.requestCloseGraph);

  const { graph, children } = node;
  const active = graph.id === activeGraphId;
  const dirty = Boolean(dirtyGraphIds[graph.id]);
  // 标签只承载根图，内嵌图没有独立的打开/关闭状态，关闭入口仅在根图行
  const isRoot = depth === 0;

  return (
    <>
      <div
        role="treeitem"
        aria-selected={active}
        className="group flex items-center gap-1 font-mono text-xs"
        style={{ paddingLeft: depth * 16 }}
      >
        <button
          onClick={() => openGraph(graph.id)}
          className={`flex min-w-0 items-center gap-1 rounded px-1.5 py-0.5 text-left ${
            active
              ? 'bg-accent/10 font-medium text-accent'
              : 'text-fg-mute hover:bg-surface-3 hover:text-fg'
          }`}
        >
          <span className="text-fg-faint/60">/</span>
          <span className="max-w-48 truncate">{graph.name}</span>
          {dirty && (
            <span title="有未保存的变更" className="size-1.5 shrink-0 rounded-full bg-accent" />
          )}
        </button>
        {isRoot && (
          <button
            aria-label={`关闭 ${graph.name}`}
            onClick={() => requestCloseGraph(graph.id)}
            className="rounded p-0.5 text-fg-faint opacity-0 hover:bg-white/10 hover:text-fg focus:opacity-100 group-hover:opacity-100"
          >
            <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M3 3l6 6M9 3l-6 6" />
            </svg>
          </button>
        )}
      </div>
      {children.map((child) => (
        <TreeRow key={child.graph.id} node={child} depth={depth + 1} />
      ))}
    </>
  );
}
