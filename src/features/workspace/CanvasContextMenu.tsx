import { useEffect, useRef } from 'react';
import { useReactFlow, type XYPosition } from '@xyflow/react';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { hasStyleClipboard } from '../../utils/clipboard';

export type ContextMenuState =
  | { kind: 'node'; nodeId: string; x: number; y: number; flow: XYPosition }
  | { kind: 'selection'; x: number; y: number; flow: XYPosition }
  | { kind: 'edge'; edgeId: string; x: number; y: number; flow: XYPosition }
  | { kind: 'pane'; x: number; y: number; flow: XYPosition };

function MenuItem({
  label,
  shortcut,
  danger,
  disabled,
  onClick,
}: {
  label: string;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-4 rounded px-2.5 py-1.5 text-left text-xs disabled:cursor-not-allowed disabled:opacity-40 ${
        danger ? 'text-danger hover:bg-danger/10' : 'text-fg hover:bg-surface-3'
      }`}
    >
      <span>{label}</span>
      {shortcut && <span className="font-mono text-[10px] text-fg-faint">{shortcut}</span>}
    </button>
  );
}

function Divider() {
  return <div className="my-1 h-px bg-line" />;
}

/** 画布右键菜单：节点 / 多选 / 连线 / 空白 四种上下文 */
export default function CanvasContextMenu({
  menu,
  onClose,
}: {
  menu: ContextMenuState;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { fitView } = useReactFlow();

  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const selectedNodeIds = useWorkspaceStore((s) => s.selectedNodeIds);
  const graph = activeGraphId ? graphs[activeGraphId] : null;

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const store = useWorkspaceStore.getState();
  const run = (fn: () => void) => () => {
    onClose();
    fn();
  };

  let content: React.ReactNode = null;

  if (menu.kind === 'node') {
    const node = graph?.nodes.find((n) => n.id === menu.nodeId);
    if (!node) return null;
    const locked = Boolean(node.data.locked);
    content = (
      <>
        <MenuItem
          label="编辑标签"
          shortcut="F2"
          disabled={locked}
          onClick={run(() => store.requestLabelEdit(menu.nodeId))}
        />
        <Divider />
        <MenuItem label="复制" shortcut="⌘C" onClick={run(() => store.copySelection())} />
        <MenuItem
          label="剪切"
          shortcut="⌘X"
          disabled={locked}
          onClick={run(() => store.cutSelection())}
        />
        <MenuItem
          label="复制副本"
          shortcut="⌘D"
          onClick={run(() => store.duplicateNodes(store.selectedNodeIds, { select: true }))}
        />
        <Divider />
        <MenuItem
          label="复制格式"
          shortcut="⌘⌥C"
          onClick={run(() => store.copyCellStyle(menu.nodeId))}
        />
        <MenuItem
          label="粘贴格式"
          shortcut="⌘⌥V"
          disabled={!hasStyleClipboard() || locked}
          onClick={run(() => store.pasteCellStyle(store.selectedNodeIds))}
        />
        <Divider />
        <MenuItem
          label="置于顶层"
          disabled={locked}
          onClick={run(() => store.reorderNode(menu.nodeId, 'front'))}
        />
        <MenuItem
          label="置于底层"
          disabled={locked}
          onClick={run(() => store.reorderNode(menu.nodeId, 'back'))}
        />
        <MenuItem
          label={locked ? '解锁' : '锁定'}
          onClick={run(() =>
            store.updateNodeData(menu.nodeId, { locked: locked ? undefined : true }),
          )}
        />
        {node.data.subgraphId && (
          <MenuItem
            label="进入子图"
            onClick={run(() => store.openGraph(node.data.subgraphId!))}
          />
        )}
        {node.data.ref && (
          <MenuItem label="跳转指向" onClick={run(() => void store.followRef(node.data.ref!))} />
        )}
        <Divider />
        <MenuItem
          label="删除"
          shortcut="⌫"
          danger
          disabled={locked}
          onClick={run(() => store.deleteNode(menu.nodeId))}
        />
      </>
    );
  } else if (menu.kind === 'selection') {
    content = (
      <>
        <p className="px-2.5 py-1 text-[10px] text-fg-faint">已选 {selectedNodeIds.length} 个节点</p>
        <MenuItem label="复制" shortcut="⌘C" onClick={run(() => store.copySelection())} />
        <MenuItem label="剪切" shortcut="⌘X" onClick={run(() => store.cutSelection())} />
        <MenuItem
          label="复制副本"
          shortcut="⌘D"
          onClick={run(() => store.duplicateNodes(store.selectedNodeIds, { select: true }))}
        />
        <Divider />
        <MenuItem label="左对齐" onClick={run(() => store.alignNodes(store.selectedNodeIds, 'left'))} />
        <MenuItem label="水平居中" onClick={run(() => store.alignNodes(store.selectedNodeIds, 'centerX'))} />
        <MenuItem label="右对齐" onClick={run(() => store.alignNodes(store.selectedNodeIds, 'right'))} />
        <MenuItem label="顶对齐" onClick={run(() => store.alignNodes(store.selectedNodeIds, 'top'))} />
        <MenuItem label="垂直居中" onClick={run(() => store.alignNodes(store.selectedNodeIds, 'centerY'))} />
        <MenuItem label="底对齐" onClick={run(() => store.alignNodes(store.selectedNodeIds, 'bottom'))} />
        <Divider />
        <MenuItem
          label="水平等距分布"
          onClick={run(() => store.distributeNodes(store.selectedNodeIds, 'horizontal'))}
        />
        <MenuItem
          label="垂直等距分布"
          onClick={run(() => store.distributeNodes(store.selectedNodeIds, 'vertical'))}
        />
        <Divider />
        <MenuItem label="编组" shortcut="⌘G" onClick={run(() => store.groupSelection())} />
        <MenuItem label="解组" shortcut="⇧⌘G" onClick={run(() => store.ungroupSelection())} />
        <Divider />
        <MenuItem label="删除" shortcut="⌫" danger onClick={run(() => store.deleteSelection())} />
      </>
    );
  } else if (menu.kind === 'edge') {
    const edge = graph?.edges.find((e) => e.id === menu.edgeId);
    if (!edge) return null;
    content = (
      <>
        <MenuItem
          label="编辑标签"
          onClick={run(() => store.requestEdgeLabelEdit(menu.edgeId))}
        />
        <MenuItem
          label="清除航点"
          disabled={(edge.data?.waypoints?.length ?? 0) === 0}
          onClick={run(() => store.updateEdgeGeometry(menu.edgeId, { waypoints: [] }))}
        />
        <Divider />
        <MenuItem label="删除连线" danger onClick={run(() => store.deleteEdge(menu.edgeId))} />
      </>
    );
  } else {
    content = (
      <>
        <MenuItem label="在此粘贴" shortcut="⌘V" onClick={run(() => store.pasteClipboard(menu.flow))} />
        <MenuItem label="全选" shortcut="⌘A" onClick={run(() => store.selectAll())} />
        <Divider />
        <MenuItem
          label="撤销"
          shortcut="⌘Z"
          disabled={!store.undoStack.some((e) => e.graphId === activeGraphId)}
          onClick={run(() => store.undo())}
        />
        <MenuItem
          label="重做"
          shortcut="⇧⌘Z"
          disabled={!store.redoStack.some((e) => e.graphId === activeGraphId)}
          onClick={run(() => store.redo())}
        />
        <Divider />
        <MenuItem
          label="适配视图"
          onClick={run(() => void fitView({ padding: 0.3, maxZoom: 1, duration: 250 }))}
        />
      </>
    );
  }

  return (
    <div
      ref={ref}
      className="absolute z-40 min-w-40 rounded-lg border border-line-strong bg-surface-2 p-1 shadow-xl shadow-black/40"
      style={{ left: menu.x, top: menu.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {content}
    </div>
  );
}
