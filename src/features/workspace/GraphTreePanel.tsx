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
 * 根图目录面板：按路径续行方式展开整棵树（首子同级续行，兄弟换行并对齐到父级列）。
 * 每个图节点旁有 ×，删除该图及其子树。可折叠为面包屑。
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
            className="max-h-48 min-w-0 flex-1 overflow-x-auto overflow-y-auto"
          >
            <PathBranch node={tree} />
          </div>
        ) : (
          <span className="font-mono text-xs text-fg-faint">没有打开的图</span>
        )}
      </div>
    </div>
  );
}

/**
 * 路径续行布局：
 *   /根图/图1/图122
 *        /图2
 *        /图3/图31
 *             /图32
 * 第一个子图接在父图同一行；其余兄弟换行，起点对齐到「子图列」（父 chip 右侧）。
 */
function PathBranch({ node }: { node: GraphTreeNode }) {
  const [first, ...rest] = node.children;

  return (
    <div className="inline-flex items-start">
      <TreeChip graphId={node.graph.id} name={node.graph.name} />
      {(first || rest.length > 0) && (
        <div className="flex flex-col items-start">
          {first && <PathBranch node={first} />}
          {rest.map((child) => (
            <PathBranch key={child.graph.id} node={child} />
          ))}
        </div>
      )}
    </div>
  );
}

function TreeChip({ graphId, name }: { graphId: string; name: string }) {
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const dirtyGraphIds = useWorkspaceStore((s) => s.dirtyGraphIds);
  const openGraph = useWorkspaceStore((s) => s.openGraph);
  const requestDeleteGraph = useWorkspaceStore((s) => s.requestDeleteGraph);

  const active = graphId === activeGraphId;
  const dirty = Boolean(dirtyGraphIds[graphId]);

  return (
    <span
      role="treeitem"
      aria-selected={active}
      className="group inline-flex shrink-0 items-center gap-0.5 font-mono text-xs"
    >
      <button
        onClick={() => openGraph(graphId)}
        className={`inline-flex max-w-40 items-center gap-1 rounded px-1.5 py-0.5 text-left ${
          active
            ? 'bg-accent/10 font-medium text-accent'
            : 'text-fg-mute hover:bg-surface-3 hover:text-fg'
        }`}
      >
        <span className="text-fg-faint/60">/</span>
        <span className="truncate">{name}</span>
        {dirty && (
          <span title="有未保存的变更" className="size-1.5 shrink-0 rounded-full bg-accent" />
        )}
      </button>
      <button
        aria-label={`删除 ${name}`}
        title="删除此图及其子图"
        onClick={(e) => {
          e.stopPropagation();
          requestDeleteGraph(graphId);
        }}
        className="rounded p-0.5 text-fg-faint opacity-0 hover:bg-white/10 hover:text-danger focus:opacity-100 group-hover:opacity-100"
      >
        <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M3 3l6 6M9 3l-6 6" />
        </svg>
      </button>
    </span>
  );
}
