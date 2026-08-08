import { useState } from 'react';
import { useWorkspaceStore, getGraphPath } from '../../stores/workspaceStore';
import GraphLinkModal from './GraphLinkModal';
import NodeRefPicker from './NodeRefPicker';
import FormatPanel from './FormatPanel';
import StructurePanel from './StructurePanel';
import TextStylePanel from './TextStylePanel';
import { hrefHostname, isSafeHref } from '../../utils/url';

type DrawerTab = 'content' | 'structure' | 'format' | 'text';

const TABS: { id: DrawerTab; label: string }[] = [
  { id: 'content', label: '内容' },
  { id: 'format', label: '样式' },
  { id: 'text', label: '文本' },
  { id: 'structure', label: '结构' },
];

/** 点击节点后的右侧面板：内容 / 结构 / 样式 / 文本 Tab */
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

  const [tab, setTab] = useState<DrawerTab>('content');
  const [relinking, setRelinking] = useState(false);
  const [refPickerOpen, setRefPickerOpen] = useState(false);

  const graph = activeGraphId ? graphs[activeGraphId] : null;
  const node = graph?.nodes.find((n) => n.id === selectedNodeId);
  if (!node) return null;

  const editable = mode === 'edit';
  const subgraphId = node.data.subgraphId;
  const targetGraph = subgraphId ? graphs[subgraphId] : undefined;
  const ref = node.data.ref;
  const locked = Boolean(node.data.locked);

  const inputCls =
    'w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20';

  return (
    <aside className="absolute inset-y-0 right-0 z-20 flex w-full max-w-xs flex-col border-l border-line bg-surface-2 shadow-2xl shadow-black/40 sm:w-72">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-2 py-1 text-xs font-medium ${
                tab === t.id ? 'bg-accent/15 text-accent' : 'text-fg-faint hover:text-fg'
              }`}
            >
              {t.label}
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

      {tab === 'structure' ? (
        <div className="flex-1 overflow-y-auto">
          <StructurePanel editable={editable} />
        </div>
      ) : tab === 'format' ? (
        editable ? (
          <div className="flex-1 overflow-y-auto">
            <FormatPanel />
          </div>
        ) : (
          <p className="p-4 text-sm text-fg-mute">浏览模式下不可改样式</p>
        )
      ) : tab === 'text' ? (
        editable ? (
          <div className="flex-1 overflow-y-auto">
            <TextStylePanel />
          </div>
        ) : (
          <p className="p-4 text-sm text-fg-mute">浏览模式下不可改文本样式</p>
        )
      ) : (
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <dl className="space-y-1 font-mono text-[11px] text-fg-faint">
            <div className="flex justify-between gap-2">
              <dt className="shrink-0">graphId</dt>
              <dd className="truncate text-fg-mute" title={activeGraphId ?? undefined}>
                {activeGraphId ?? '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="shrink-0">parentId</dt>
              <dd className="truncate text-fg-mute" title={node.parentId ?? undefined}>
                {node.parentId ?? '—'}
              </dd>
            </div>
          </dl>

          <div>
            <label htmlFor="node-text" className="mb-1 block text-sm text-fg-mute">
              文本
            </label>
            {editable ? (
              <textarea
                id="node-text"
                rows={4}
                className={`${inputCls} nokey resize-none`}
                value={node.data.label}
                onChange={(e) => updateNodeData(node.id, { label: e.target.value })}
                placeholder="节点文本…"
              />
            ) : (
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg">
                {node.data.label || '未命名'}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-accent/30 bg-accent/5 p-3">
            <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-accent/70">
              能力 · 子图入口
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
              <p className="text-sm text-fg-mute">目标图不存在或未链接</p>
            ) : (
              <p className="text-sm text-fg-mute">未设置 · 双击不会进入子图</p>
            )}
            {editable && (
              <div className="mt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setRelinking(true)}
                  className="text-xs text-accent underline-offset-2 hover:underline"
                >
                  {subgraphId ? '更改链接目标' : '设为子图入口'}
                </button>
                {subgraphId && (
                  <button
                    type="button"
                    onClick={() => updateNodeData(node.id, { subgraphId: undefined })}
                    className="text-xs text-danger underline-offset-2 hover:underline"
                  >
                    清除
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-line-strong bg-surface-1 p-3">
            <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-fg-faint">
              能力 · 指向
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
            {!ref && <p className="text-sm text-fg-mute">未设置 · 内部节点与外链互斥</p>}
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

          {locked && (
            <p className="rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-xs text-fg-mute">
              已锁定 · 禁止移动 / 缩放 / 删除
            </p>
          )}
        </div>
      )}

      {editable && (
        <div className="border-t border-line p-4">
          <button
            type="button"
            disabled={locked}
            onClick={() => deleteNode(node.id)}
            className="w-full rounded-md border border-danger/30 px-3 py-2 text-sm text-danger hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {locked ? '已锁定，无法删除' : '删除节点'}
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
