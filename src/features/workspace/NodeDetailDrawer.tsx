import { useState } from 'react';
import { useWorkspaceStore, getGraphPath } from '../../stores/workspaceStore';
import GraphLinkModal from './GraphLinkModal';
import NodeRefPicker from './NodeRefPicker';
import FormatPanel from './FormatPanel';
import { hrefHostname, isSafeHref } from '../../utils/url';

/** 点击节点后的右侧面板：内容 / 格式 Tab */
export default function NodeDetailDrawer() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const selectedNodeId = useWorkspaceStore((s) => s.selectedNodeId);
  const mode = useWorkspaceStore((s) => s.mode);
  const selectNode = useWorkspaceStore((s) => s.selectNode);
  const updateNodeData = useWorkspaceStore((s) => s.updateNodeData);
  const deleteNode = useWorkspaceStore((s) => s.deleteNode);
  const openGraph = useWorkspaceStore((s) => s.openGraph);
  const setNodeRef = useWorkspaceStore((s) => s.setNodeRef);
  const clearNodeRef = useWorkspaceStore((s) => s.clearNodeRef);
  const followRef = useWorkspaceStore((s) => s.followRef);

  const [tab, setTab] = useState<'content' | 'format'>('content');
  const [relinking, setRelinking] = useState(false);
  const [refPickerOpen, setRefPickerOpen] = useState(false);

  const graph = activeGraphId ? graphs[activeGraphId] : null;
  const node = graph?.nodes.find((n) => n.id === selectedNodeId);
  if (!node) return null;

  const editable = mode === 'edit';
  const subgraphId = node.data.subgraphId;
  const targetGraph = subgraphId ? graphs[subgraphId] : undefined;
  const ref = node.data.ref;

  const inputCls =
    'w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20';

  return (
    <aside className="absolute inset-y-0 right-0 z-20 flex w-full max-w-xs flex-col border-l border-line bg-surface-2 shadow-2xl shadow-black/40 sm:w-72">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex gap-1">
          {(['content', 'format'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                tab === t ? 'bg-accent/15 text-accent' : 'text-fg-faint hover:text-fg'
              }`}
            >
              {t === 'content' ? '内容' : '格式'}
            </button>
          ))}
        </div>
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

      {tab === 'format' ? (
        editable ? (
          <div className="flex-1 overflow-y-auto">
            <FormatPanel />
          </div>
        ) : (
          <p className="p-4 text-sm text-fg-mute">浏览模式下不可改格式</p>
        )
      ) : (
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
                rows={4}
                className={`${inputCls} nokey resize-none`}
                value={node.data.description ?? ''}
                onChange={(e) => updateNodeData(node.id, { description: e.target.value })}
                placeholder="补充说明…"
              />
            ) : (
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg-mute">
                {node.data.description || '暂无描述'}
              </p>
            )}
          </div>

          {(subgraphId || editable) && (
            <div className="rounded-lg border border-accent/30 bg-accent/5 p-3">
              <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-accent/70">
                子图入口
              </p>
              {targetGraph ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-fg">{targetGraph.name}</span>
                  <button
                    type="button"
                    onClick={() => openGraph(targetGraph.id)}
                    className="shrink-0 rounded-md bg-accent-deep px-2.5 py-1 text-xs font-medium text-white hover:bg-accent-hover"
                  >
                    进入
                  </button>
                </div>
              ) : subgraphId ? (
                <p className="text-sm text-fg-mute">目标图不存在或未链接。</p>
              ) : (
                <p className="text-sm text-fg-mute">未设置子图入口</p>
              )}
              {editable && (
                <button
                  type="button"
                  onClick={() => setRelinking(true)}
                  className="mt-2 text-xs text-accent underline-offset-2 hover:underline"
                >
                  {subgraphId ? '更改链接目标' : '设为子图入口'}
                </button>
              )}
            </div>
          )}

          <div className="rounded-lg border border-line-strong bg-surface-1 p-3">
            <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-fg-faint">
              指向
            </p>
            {ref?.kind === 'node' && (
              <div className="space-y-2">
                <p className="text-sm text-fg">
                  {ref.labelSnapshot || ref.nodeId}
                  <span className="mt-0.5 block truncate font-mono text-[11px] text-fg-faint">
                    {getGraphPath(graphs, ref.graphId)
                      .map((g) => g.name)
                      .join(' / ') || ref.graphId}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => void followRef(ref)}
                  className="rounded-md bg-accent-deep px-2.5 py-1 text-xs font-medium text-white hover:bg-accent-hover"
                >
                  跳转
                </button>
              </div>
            )}
            {ref?.kind === 'url' && (
              <div className="space-y-2">
                <p className="truncate text-sm text-fg">{ref.labelSnapshot || hrefHostname(ref.href)}</p>
                <p className="truncate font-mono text-[11px] text-fg-faint">
                  {isSafeHref(ref.href) ? ref.href : '（不安全链接）'}
                </p>
                <button
                  type="button"
                  onClick={() => void followRef(ref)}
                  className="rounded-md bg-accent-deep px-2.5 py-1 text-xs font-medium text-white hover:bg-accent-hover"
                >
                  打开链接
                </button>
              </div>
            )}
            {!ref && <p className="text-sm text-fg-mute">未设置指向</p>}
            {editable && (
              <div className="mt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setRefPickerOpen(true)}
                  className="text-xs text-accent underline-offset-2 hover:underline"
                >
                  {ref ? '更改指向' : '添加指向'}
                </button>
                {ref && (
                  <button
                    type="button"
                    onClick={() => clearNodeRef(node.id)}
                    className="text-xs text-danger underline-offset-2 hover:underline"
                  >
                    清除
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {editable && (
        <div className="border-t border-line p-4">
          <button
            type="button"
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
          updateNodeData(node.id, {
            subgraphId: graphId,
            label: node.data.label || graphName,
          });
          setRelinking(false);
        }}
      />

      <NodeRefPicker
        open={refPickerOpen}
        sourceNodeId={node.id}
        initialKind={ref?.kind ?? 'node'}
        onClose={() => setRefPickerOpen(false)}
        onConfirm={(next) => setNodeRef(node.id, next)}
      />
    </aside>
  );
}
