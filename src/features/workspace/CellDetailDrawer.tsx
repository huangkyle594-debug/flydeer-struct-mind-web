import { useState } from 'react';
import { useWorkspaceStore, getGraphPath } from '../../stores/workspaceStore';
import { resolveSelectionCells } from '../../flow/styleSchema';
import GraphLinkModal from './GraphLinkModal';
import NodeRefPicker from './NodeRefPicker';
import FormatPanel from './FormatPanel';
import StructurePanel from './StructurePanel';
import TextStylePanel from './TextStylePanel';
import { hrefHostname, isSafeHref } from '../../utils/url';

type DrawerTab = 'content' | 'structure' | 'format' | 'text' | 'multi';

const VERTEX_TABS: { id: DrawerTab; label: string }[] = [
  { id: 'content', label: '内容' },
  { id: 'format', label: '样式' },
  { id: 'text', label: '文本' },
  { id: 'structure', label: '结构' },
];

const VERTEX_MULTI_TABS: { id: DrawerTab; label: string }[] = [
  { id: 'multi', label: '批量' },
  { id: 'format', label: '样式' },
  { id: 'text', label: '文本' },
];

const EDGE_TABS: { id: DrawerTab; label: string }[] = [
  { id: 'content', label: '内容' },
  { id: 'format', label: '样式' },
  { id: 'text', label: '文本' },
];

const MIXED_TABS: { id: DrawerTab; label: string }[] = [
  { id: 'format', label: '样式' },
  { id: 'text', label: '文本' },
];

function MultiActionsPanel() {
  const selectedNodeIds = useWorkspaceStore((s) => s.selectedNodeIds);
  const alignNodes = useWorkspaceStore((s) => s.alignNodes);
  const distributeNodes = useWorkspaceStore((s) => s.distributeNodes);
  const groupSelection = useWorkspaceStore((s) => s.groupSelection);
  const duplicateNodes = useWorkspaceStore((s) => s.duplicateNodes);
  const deleteSelection = useWorkspaceStore((s) => s.deleteSelection);

  const btnCls =
    'rounded-md border border-line-strong px-2 py-1.5 text-xs text-fg-mute hover:border-accent/50 hover:text-fg';

  return (
    <div className="space-y-4 p-4">
      <p className="text-sm text-fg-mute">
        已选 <span className="font-medium text-fg">{selectedNodeIds.length}</span> 个节点
      </p>

      <div>
        <p className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-fg-faint">对齐</p>
        <div className="grid grid-cols-3 gap-1.5">
          <button type="button" className={btnCls} onClick={() => alignNodes(selectedNodeIds, 'left')}>左对齐</button>
          <button type="button" className={btnCls} onClick={() => alignNodes(selectedNodeIds, 'centerX')}>水平居中</button>
          <button type="button" className={btnCls} onClick={() => alignNodes(selectedNodeIds, 'right')}>右对齐</button>
          <button type="button" className={btnCls} onClick={() => alignNodes(selectedNodeIds, 'top')}>顶对齐</button>
          <button type="button" className={btnCls} onClick={() => alignNodes(selectedNodeIds, 'centerY')}>垂直居中</button>
          <button type="button" className={btnCls} onClick={() => alignNodes(selectedNodeIds, 'bottom')}>底对齐</button>
        </div>
      </div>

      <div>
        <p className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-fg-faint">分布</p>
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" className={btnCls} onClick={() => distributeNodes(selectedNodeIds, 'horizontal')}>水平等距</button>
          <button type="button" className={btnCls} onClick={() => distributeNodes(selectedNodeIds, 'vertical')}>垂直等距</button>
        </div>
      </div>

      <div>
        <p className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-fg-faint">操作</p>
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" className={btnCls} onClick={() => groupSelection()}>编组</button>
          <button
            type="button"
            className={btnCls}
            onClick={() => duplicateNodes(selectedNodeIds, { select: true })}
          >
            复制副本
          </button>
        </div>
        <button
          type="button"
          onClick={() => deleteSelection()}
          className="mt-1.5 w-full rounded-md border border-danger/30 px-2 py-1.5 text-xs text-danger hover:bg-danger/10"
        >
          删除全部选中
        </button>
      </div>
    </div>
  );
}

/** 统一 cell 详情抽屉：按选中 vertex / edge / mixed 显隐 Tab */
export default function CellDetailDrawer() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const selectedNodeIds = useWorkspaceStore((s) => s.selectedNodeIds);
  const selectedEdgeIds = useWorkspaceStore((s) => s.selectedEdgeIds);
  const mode = useWorkspaceStore((s) => s.mode);
  const clearSelection = useWorkspaceStore((s) => s.clearSelection);
  const updateNodeData = useWorkspaceStore((s) => s.updateNodeData);
  const updateEdgeData = useWorkspaceStore((s) => s.updateEdgeData);
  const deleteNode = useWorkspaceStore((s) => s.deleteNode);
  const deleteSelection = useWorkspaceStore((s) => s.deleteSelection);
  const openGraph = useWorkspaceStore((s) => s.openGraph);
  const setNodeRef = useWorkspaceStore((s) => s.setNodeRef);
  const clearNodeRef = useWorkspaceStore((s) => s.clearNodeRef);
  const followRef = useWorkspaceStore((s) => s.followRef);

  const [tab, setTab] = useState<DrawerTab>('content');
  const [relinking, setRelinking] = useState(false);
  const [refPickerOpen, setRefPickerOpen] = useState(false);

  const graph = activeGraphId ? graphs[activeGraphId] : null;
  const { kind, cells } = resolveSelectionCells(
    graph?.cells,
    selectedNodeIds,
    selectedEdgeIds,
  );
  if (!kind || cells.length === 0) return null;

  const primary = cells[0];
  const multi = cells.length > 1;
  const tabs =
    kind === 'mixed'
      ? MIXED_TABS
      : kind === 'edge'
        ? EDGE_TABS
        : multi
          ? VERTEX_MULTI_TABS
          : VERTEX_TABS;
  const activeTab = tabs.some((t) => t.id === tab) ? tab : tabs[0].id;

  const editable = mode === 'edit';
  const node = kind === 'vertex' ? graph?.nodes.find((n) => n.id === primary.id) : undefined;
  const subgraphId = node?.data.subgraphId;
  const targetGraph = subgraphId ? graphs[subgraphId] : undefined;
  const ref = node?.data.ref;
  const locked = Boolean(node?.data.locked);

  const inputCls =
    'w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20';

  const title =
    kind === 'mixed' ? '混合选中' : kind === 'edge' ? (multi ? '连线' : '连线样式') : multi ? '多选' : '节点';

  return (
    <aside className="absolute inset-y-0 right-0 z-20 flex w-full max-w-xs flex-col border-l border-line bg-surface-2 shadow-2xl shadow-black/40 sm:w-72">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="truncate text-[10px] text-fg-faint">{title}</p>
          <div className="flex gap-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-md px-2 py-1 text-xs font-medium ${
                  activeTab === t.id ? 'bg-accent/15 text-accent' : 'text-fg-faint hover:text-fg'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <button
          aria-label="关闭详情"
          onClick={() => clearSelection()}
          className="rounded-md p-1 text-fg-faint hover:bg-surface-3 hover:text-fg"
        >
          <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </div>

      {activeTab === 'multi' ? (
        editable ? (
          <div className="flex-1 overflow-y-auto">
            <MultiActionsPanel />
          </div>
        ) : (
          <p className="p-4 text-sm text-fg-mute">浏览模式下不可批量操作</p>
        )
      ) : activeTab === 'structure' ? (
        <div className="flex-1 overflow-y-auto">
          <StructurePanel editable={editable} />
        </div>
      ) : activeTab === 'format' ? (
        editable ? (
          <div className="flex-1 overflow-y-auto">
            <FormatPanel />
          </div>
        ) : (
          <p className="p-4 text-sm text-fg-mute">浏览模式下不可改样式</p>
        )
      ) : activeTab === 'text' ? (
        editable ? (
          <div className="flex-1 overflow-y-auto">
            <TextStylePanel />
          </div>
        ) : (
          <p className="p-4 text-sm text-fg-mute">浏览模式下不可改文本样式</p>
        )
      ) : kind === 'edge' ? (
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div>
            <label htmlFor="edge-label" className="mb-1 block text-sm text-fg-mute">
              标签
            </label>
            {editable ? (
              <input
                id="edge-label"
                type="text"
                className={`${inputCls} nokey`}
                placeholder="双击连线也可直接编辑…"
                value={String(primary.value ?? '')}
                onChange={(e) => {
                  for (const c of cells) {
                    if (c.edge) updateEdgeData(c.id, { label: e.target.value });
                  }
                }}
              />
            ) : (
              <p className="text-sm text-fg">{primary.value || '（无标签）'}</p>
            )}
          </div>
          {multi && (
            <p className="text-[11px] text-fg-faint">修改标签将写入全部选中连线</p>
          )}
        </div>
      ) : node ? (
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
      ) : (
        <p className="p-4 text-sm text-fg-mute">无内容可编辑</p>
      )}

      {editable && kind === 'vertex' && !multi && node && (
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

      {editable && kind === 'edge' && (
        <div className="border-t border-line p-4">
          <button
            type="button"
            onClick={() => deleteSelection()}
            className="w-full rounded-md border border-danger/30 px-3 py-2 text-sm text-danger hover:bg-danger/10"
          >
            {multi ? '删除选中连线' : '删除连线'}
          </button>
        </div>
      )}

      {node && (
        <>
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
        </>
      )}
    </aside>
  );
}
