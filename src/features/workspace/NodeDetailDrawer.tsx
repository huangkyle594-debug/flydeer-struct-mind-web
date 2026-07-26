import { useState } from 'react';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import GraphLinkModal from './GraphLinkModal';

/** 点击节点后的右侧详情面板：浏览模式只读，编辑模式为表单 */
export default function NodeDetailDrawer() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const selectedNodeId = useWorkspaceStore((s) => s.selectedNodeId);
  const mode = useWorkspaceStore((s) => s.mode);
  const selectNode = useWorkspaceStore((s) => s.selectNode);
  const updateNodeData = useWorkspaceStore((s) => s.updateNodeData);
  const deleteNode = useWorkspaceStore((s) => s.deleteNode);
  const openGraph = useWorkspaceStore((s) => s.openGraph);

  const [relinking, setRelinking] = useState(false);

  const graph = activeGraphId ? graphs[activeGraphId] : null;
  const node = graph?.nodes.find((n) => n.id === selectedNodeId);
  if (!node) return null;

  const editable = mode === 'edit';
  const isGraphNode = node.type === 'graph';
  const targetGraph = isGraphNode && node.data.graphId ? graphs[node.data.graphId] : undefined;

  const inputCls =
    'w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20';

  return (
    <aside className="absolute inset-y-0 right-0 z-20 flex w-full max-w-xs flex-col border-l border-line bg-surface-2 shadow-2xl shadow-black/40 sm:w-72">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="font-mono text-[11px] uppercase tracking-wider text-fg-faint">
          {isGraphNode ? '图节点' : '基础节点'}
        </span>
        <button
          aria-label="关闭详情"
          onClick={() => selectNode(null)}
          className="rounded-md p-1 text-fg-faint hover:bg-surface-3 hover:text-fg"
        >
          <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div>
          <label htmlFor="node-label" className="mb-1 block text-sm text-fg-mute">
            标题
          </label>
          {editable ? (
            <input
              id="node-label"
              className={`${inputCls} nokey`}
              value={node.data.label}
              onChange={(e) => updateNodeData(node.id, { label: e.target.value })}
            />
          ) : (
            <p className="text-sm font-medium text-fg">{node.data.label || '未命名'}</p>
          )}
        </div>

        <div>
          <label htmlFor="node-desc" className="mb-1 block text-sm text-fg-mute">
            描述
          </label>
          {editable ? (
            <textarea
              id="node-desc"
              rows={5}
              className={`${inputCls} nokey resize-none`}
              value={node.data.description}
              onChange={(e) => updateNodeData(node.id, { description: e.target.value })}
              placeholder="补充说明…"
            />
          ) : (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg-mute">
              {node.data.description || '暂无描述'}
            </p>
          )}
        </div>

        {isGraphNode && (
          <div className="rounded-lg border border-accent/30 bg-accent/5 p-3">
            <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-accent/70">
              链接的图
            </p>
            {targetGraph ? (
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-fg">
                  {targetGraph.name}
                </span>
                <button
                  onClick={() => openGraph(targetGraph.id)}
                  className="shrink-0 rounded-md bg-accent-deep px-2.5 py-1 text-xs font-medium text-white hover:bg-accent-hover"
                >
                  进入
                </button>
              </div>
            ) : (
              <p className="text-sm text-fg-mute">目标图不存在或未链接。</p>
            )}
            {editable && (
              <button
                onClick={() => setRelinking(true)}
                className="mt-2 text-xs text-accent underline-offset-2 hover:underline"
              >
                更改链接目标
              </button>
            )}
          </div>
        )}
      </div>

      {editable && (
        <div className="border-t border-line p-4">
          <button
            onClick={() => deleteNode(node.id)}
            className="w-full rounded-md border border-danger/30 px-3 py-2 text-sm text-danger hover:bg-danger/10"
          >
            删除节点
          </button>
        </div>
      )}

      <GraphLinkModal
        open={relinking}
        onClose={() => setRelinking(false)}
        onSubmit={(graphId, graphName) => {
          updateNodeData(node.id, { graphId, label: node.data.label || graphName });
          setRelinking(false);
        }}
      />
    </aside>
  );
}
