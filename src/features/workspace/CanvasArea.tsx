import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  SelectionMode,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type EdgeMouseHandler,
  type NodeChange,
  type NodeMouseHandler,
  type OnConnectEnd,
  type OnNodeDrag,
  type XYPosition,
} from '@xyflow/react';
import { edgeTypes } from '../../flow/edgeTypes';
import { DEFAULT_EDGE_STYLE } from '../../flow/edgeStyle';
import {
  arrowSideOf,
  consumeArrowQuickAdd,
  findPortNearPoint,
  floatOnPerimeter,
  normalizeSourceHandle,
  snapPointerToNodePerimeter,
} from '../../flow/edgeEndpoints';
import { nodeTypes } from '../../flow/nodeTypes';
import SnapConnectionLine from '../../flow/SnapConnectionLine';
import {
  computeGuides,
  pickReferenceRects,
  type GuideLine,
} from '../../flow/alignmentGuides';
import type { Rect } from '../../flow/shapes/perimeter';
import type { MindEdge, MindNode, NodeTemplate } from '../../types';
import {
  findDropContainer,
  getAbsolutePosition,
  getDescendantIds,
  nodeSize,
  withContainerRuntime,
} from '../../flow/containerUtils';
import { useWorkspaceStore, type SnapMode } from '../../stores/workspaceStore';
import { NODE_DRAG_MIME, EDGE_DRAG_MIME, type DragPayload } from './NodePalette';
import CanvasContextMenu, { type ContextMenuState } from './CanvasContextMenu';
import GuideOverlay from './GuideOverlay';
import QuickShapePicker from './QuickShapePicker';
import { edgeIdForAnchor, isEdgeAnchorNode } from '../../flow/edgeAnchor';

/** 交互标志由 mode + 能力字段派生，不写入持久化 */
function withInteractionFlags(nodes: MindNode[], editable: boolean): MindNode[] {
  return withContainerRuntime(nodes).map((n) => {
    const isAnchor = String(n.data.style?.shape) === 'edgeAnchor';
    if (isAnchor) {
      return {
        ...n,
        selectable: false,
        draggable: false,
        deletable: false,
        connectable: editable,
        selected: false,
        style: {
          ...n.style,
          width: n.width,
          height: n.height,
          pointerEvents: 'none',
        },
      };
    }
    const locked = Boolean(n.data.locked);
    const movable = n.data.style?.movable !== false;
    const connectable = n.data.style?.connectable !== false;
    return {
      ...n,
      draggable: editable && !locked && movable,
      deletable: editable && !locked,
      connectable: editable && !locked && connectable,
    };
  });
}

/** 旧图缺 type/data 时补默认连线样式 */
function withEdgeRuntime(edges: MindEdge[]): MindEdge[] {
  return edges.map((e) => {
    const free = Boolean(e.data?.sourceFree || e.data?.targetFree);
    return {
      ...e,
      type: 'mind',
      zIndex: free ? Math.max(e.zIndex ?? 0, 2) : (e.zIndex ?? 1),
      data: {
        ...e.data,
        style: { ...DEFAULT_EDGE_STYLE, ...e.data?.style },
      },
    };
  });
}

const SNAP_MODES: { value: SnapMode; label: string; title: string }[] = [
  { value: 'guides', label: '参考线', title: '拖拽时对齐邻近节点（按住 ⌘ 临时禁用）' },
  { value: 'grid', label: '网格', title: '拖拽吸附 20px 网格' },
  { value: 'off', label: '关', title: '关闭吸附' },
];

interface PickerState {
  x: number;
  y: number;
  flow: XYPosition;
  fromId: string;
  fromHandle: string | null;
}

export default function CanvasArea() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const mode = useWorkspaceStore((s) => s.mode);
  const snapMode = useWorkspaceStore((s) => s.snapMode);
  const setSnapMode = useWorkspaceStore((s) => s.setSnapMode);
  const storeOnNodesChange = useWorkspaceStore((s) => s.onNodesChange);
  const onEdgesChange = useWorkspaceStore((s) => s.onEdgesChange);
  const onConnect = useWorkspaceStore((s) => s.onConnect);
  const connectFloating = useWorkspaceStore((s) => s.connectFloating);
  const addNode = useWorkspaceStore((s) => s.addNode);
  const addFreeEdge = useWorkspaceStore((s) => s.addFreeEdge);
  const reparentNode = useWorkspaceStore((s) => s.reparentNode);
  const beginNodeDrag = useWorkspaceStore((s) => s.beginNodeDrag);
  const endNodeDrag = useWorkspaceStore((s) => s.endNodeDrag);
  const commitDragPositions = useWorkspaceStore((s) => s.commitDragPositions);
  const selectNode = useWorkspaceStore((s) => s.selectNode);
  const selectEdge = useWorkspaceStore((s) => s.selectEdge);
  const clearSelection = useWorkspaceStore((s) => s.clearSelection);
  const openGraph = useWorkspaceStore((s) => s.openGraph);
  const setViewport = useWorkspaceStore((s) => s.setViewport);

  const { screenToFlowPosition, getZoom, getViewport } = useReactFlow();

  const wrapperRef = useRef<HTMLDivElement>(null);

  /** 拖拽期间使用本地节点，避免每帧写 zustand / topoSort */
  const [dragNodes, setDragNodes] = useState<MindNode[] | null>(null);
  const dragNodesRef = useRef<MindNode[] | null>(null);
  /** 拖拽中按住 ⌘/Ctrl 临时禁用吸附 */
  const snapDisabledRef = useRef(false);
  /** Alt 拖拽副本：dragStop 收口历史批次 */
  const altDragBatchRef = useRef(false);

  const [guides, setGuides] = useState<GuideLine[]>([]);
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const [picker, setPicker] = useState<PickerState | null>(null);
  const [miniMapOn, setMiniMapOn] = useState<boolean | null>(null);

  const graph = activeGraphId ? graphs[activeGraphId] : null;
  const editable = mode === 'edit';
  const storeNodes = graph?.nodes;

  const nodes = useMemo(() => {
    if (dragNodes) return dragNodes;
    return storeNodes ? withInteractionFlags(storeNodes, editable) : [];
  }, [dragNodes, storeNodes, editable]);

  const edges = useMemo(
    () => (graph?.edges ? withEdgeRuntime(graph.edges) : []),
    [graph?.edges],
  );

  const showMiniMap = miniMapOn ?? (graph ? graph.nodes.length > 50 : false);

  /** 拖拽中的智能对齐：吸附修正 position 变更并产出参考线 */
  const applyGuideSnap = useCallback(
    (changes: NodeChange<MindNode>[], local: MindNode[]): NodeChange<MindNode>[] => {
      const state = useWorkspaceStore.getState();
      if (state.snapMode !== 'guides' || snapDisabledRef.current) {
        return changes;
      }
      const posChanges = changes.filter(
        (c): c is NodeChange<MindNode> & { type: 'position'; id: string; position: XYPosition } =>
          c.type === 'position' && 'position' in c && Boolean(c.position) && Boolean(c.dragging),
      );
      if (posChanges.length === 0) return changes;

      const byId = new Map(local.map((n) => [n.id, n]));
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const c of posChanges) {
        const node = byId.get(c.id);
        if (!node) continue;
        const parentAbs = node.parentId
          ? getAbsolutePosition(local, node.parentId)
          : { x: 0, y: 0 };
        const { w, h } = nodeSize(node);
        const x = parentAbs.x + c.position.x;
        const y = parentAbs.y + c.position.y;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x + w);
        maxY = Math.max(maxY, y + h);
      }
      if (!Number.isFinite(minX)) return changes;
      const moving: Rect = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };

      const dragged = state.dragGhostIds;
      const others: Rect[] = [];
      for (const n of local) {
        if (dragged.has(n.id)) continue;
        if (String(n.data.style?.shape) === 'tableCell') continue;
        const abs = getAbsolutePosition(local, n.id);
        const { w, h } = nodeSize(n);
        others.push({ x: abs.x, y: abs.y, w, h });
      }

      const zoom = getZoom() || 1;
      const vp = getViewport();
      const el = wrapperRef.current;
      const viewRect: Rect = {
        x: -vp.x / zoom,
        y: -vp.y / zoom,
        w: (el?.clientWidth ?? window.innerWidth) / zoom,
        h: (el?.clientHeight ?? window.innerHeight) / zoom,
      };
      const refs = pickReferenceRects(others, moving, viewRect, 60);
      const result = computeGuides(moving, refs, 6 / zoom);
      setGuides(result.lines);
      if (result.dx === 0 && result.dy === 0) return changes;
      return changes.map((c) =>
        c.type === 'position' && c.position && c.dragging
          ? {
              ...c,
              position: { x: c.position.x + result.dx, y: c.position.y + result.dy },
            }
          : c,
      );
    },
    [getZoom, getViewport],
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<MindNode>[]) => {
      const local = dragNodesRef.current;
      if (local) {
        // 拖拽中：只本地 apply，保持未改动节点的引用以利 memo
        const snapped = applyGuideSnap(changes, local);
        const next = applyNodeChanges(snapped, local);
        dragNodesRef.current = next;
        setDragNodes(next);
        return;
      }
      storeOnNodesChange(changes);
    },
    [storeOnNodesChange, applyGuideSnap],
  );

  const onNodeClick = useCallback<NodeMouseHandler<MindNode>>(
    (e, node) => {
      if (e.shiftKey || e.metaKey || e.ctrlKey) return;
      // 悬空锚点不可作为节点选中 → 改选所属连线（才能改线型 / 拖端点）
      if (isEdgeAnchorNode(node)) {
        const g = useWorkspaceStore.getState().graphs[activeGraphId ?? ''];
        const eid = g ? edgeIdForAnchor(g.edges, node.id) : undefined;
        if (eid) selectEdge(eid);
        return;
      }
      selectNode(node.id);
    },
    [selectNode, selectEdge, activeGraphId],
  );

  const onEdgeClick = useCallback<EdgeMouseHandler<MindEdge>>(
    (e, edge) => {
      if (e.shiftKey || e.metaKey || e.ctrlKey) return;
      selectEdge(edge.id);
    },
    [selectEdge],
  );

  const onNodeDoubleClick = useCallback<NodeMouseHandler<MindNode>>(
    (_, node) => {
      if (node.data.subgraphId) openGraph(node.data.subgraphId);
    },
    [openGraph],
  );

  const onEdgeDoubleClick = useCallback<EdgeMouseHandler<MindEdge>>(
    (e, edge) => {
      if (!editable) return;
      e.stopPropagation();
      useWorkspaceStore.getState().requestEdgeLabelEdit(edge.id);
    },
    [editable],
  );

  const onNodeDragStart = useCallback<OnNodeDrag<MindNode>>(
    (e, _node, dragged) => {
      if (!editable || !graph || !storeNodes) return;
      snapDisabledRef.current = e.metaKey || e.ctrlKey;

      // Alt 拖拽：原位留下副本，被拖走的是原节点
      let baseNodes = storeNodes;
      if (e.altKey && dragged.length > 0) {
        const store = useWorkspaceStore.getState();
        store.beginHistoryBatch();
        altDragBatchRef.current = true;
        store.duplicateNodes(
          dragged.map((n) => n.id),
          { offset: { x: 0, y: 0 } },
        );
        baseNodes = useWorkspaceStore.getState().graphs[graph.id]?.nodes ?? storeNodes;
      }

      const ids = new Set<string>();
      for (const n of dragged) {
        ids.add(n.id);
        for (const d of getDescendantIds(baseNodes, n.id)) ids.add(d);
      }
      // 先快照运行时节点，后续帧只改 position，不再 topoSort
      const prepared = withInteractionFlags(baseNodes, editable);
      dragNodesRef.current = prepared;
      setDragNodes(prepared);
      beginNodeDrag(ids);
    },
    [editable, graph, storeNodes, beginNodeDrag],
  );

  const onNodeDrag = useCallback<OnNodeDrag<MindNode>>((e) => {
    snapDisabledRef.current = e.metaKey || e.ctrlKey;
  }, []);

  const onNodeDragStop = useCallback<OnNodeDrag<MindNode>>(
    (_e, node) => {
      const finalNodes = dragNodesRef.current;
      dragNodesRef.current = null;
      setDragNodes(null);
      setGuides([]);
      // 先清 ghost，再写回 store（否则 mutate 仍视为 dragging）
      endNodeDrag();
      if (!editable || !graph) {
        if (altDragBatchRef.current) {
          altDragBatchRef.current = false;
          useWorkspaceStore.getState().endHistoryBatch();
        }
        return;
      }
      const store = useWorkspaceStore.getState();
      // 拖拽落点的一组写回（位置 + 换父 + 重排）合并为一条撤销记录
      const openedBatch = !altDragBatchRef.current;
      if (openedBatch) store.beginHistoryBatch();
      try {
        if (finalNodes) commitDragPositions(finalNodes);

        const latest = useWorkspaceStore.getState().graphs[graph.id]?.nodes ?? graph.nodes;
        const abs = getAbsolutePosition(latest, node.id);
        const sizeW = node.width ?? 160;
        const sizeH = node.height ?? 80;
        const center = { x: abs.x + sizeW / 2, y: abs.y + sizeH / 2 };
        const target = findDropContainer(latest, center, node.id);
        const nextParent = target?.id ?? null;
        const curParent = node.parentId ?? null;
        if (nextParent !== curParent) {
          reparentNode(node.id, nextParent, abs);
        } else if (curParent) {
          useWorkspaceStore.getState().reflowChildLayout(curParent);
        } else if (String(node.data.style?.childLayout ?? '')) {
          useWorkspaceStore.getState().reflowChildLayout(node.id);
        }
      } finally {
        if (altDragBatchRef.current) {
          altDragBatchRef.current = false;
          useWorkspaceStore.getState().endHistoryBatch();
        } else if (openedBatch) {
          useWorkspaceStore.getState().endHistoryBatch();
        }
      }
    },
    [editable, graph, reparentNode, endNodeDrag, commitDragPositions],
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      onConnect(connection);
    },
    [onConnect],
  );

  /** 未落到 Handle 时：箭头点击快速创建 / 吸附轮廓浮动连线 / 空白弹快速建形 */
  const onConnectEnd = useCallback<OnConnectEnd>(
    (event, state) => {
      if (!editable || !graph) return;
      if (state.isValid) return;
      if (!state.fromNode) return;
      const clientX =
        'changedTouches' in event ? event.changedTouches[0]?.clientX : event.clientX;
      const clientY =
        'changedTouches' in event ? event.changedTouches[0]?.clientY : event.clientY;
      if (clientX == null || clientY == null) return;
      const pointer = screenToFlowPosition({ x: clientX, y: clientY });
      const latest = useWorkspaceStore.getState().graphs[graph.id]?.nodes ?? graph.nodes;
      const fromId = state.fromNode.id;
      const fromHandle = state.fromHandle?.id ?? null;
      const start = state.from ?? null;
      const arrowSide = arrowSideOf(fromHandle);
      // RF 有时不给 from：箭头点击仍应视为零位移
      const dragDist = start
        ? Math.hypot(pointer.x - start.x, pointer.y - start.y)
        : arrowSide
          ? 0
          : Infinity;

      // 方向箭头上的「点击」（几乎未拖动）→ 快速创建同形节点
      if (arrowSide && dragDist < 16) {
        if (!consumeArrowQuickAdd()) {
          useWorkspaceStore.getState().quickAddLinkedNode(fromId, arrowSide);
        }
        return;
      }

      const snap = snapPointerToNodePerimeter(latest, pointer, {
        excludeId: fromId,
        radius: 64,
      });
      if (snap) {
        const port = findPortNearPoint(latest, snap.node, pointer, 16);
        const sourceNode = latest.find((n) => n.id === fromId);
        if (!sourceNode) return;
        const norm = normalizeSourceHandle(latest, fromId, fromHandle);

        connectFloating({
          source: sourceNode.id,
          target: snap.node.id,
          sourceHandle: norm.handleId,
          targetHandle: port?.id ?? null,
          sourceFloat: norm.handleId
            ? undefined
            : (norm.float ?? floatOnPerimeter(latest, sourceNode, snap.point)),
          targetFloat: port ? undefined : snap.float,
        });
        return;
      }

      // 拖到空白且距离足够：弹快速建形面板（箭头短点除外）
      if (dragDist > 40) {
        const rect = wrapperRef.current?.getBoundingClientRect();
        setPicker({
          x: clientX - (rect?.left ?? 0),
          y: clientY - (rect?.top ?? 0),
          flow: pointer,
          fromId,
          fromHandle,
        });
      }
    },
    [editable, graph, screenToFlowPosition, connectFloating],
  );

  const menuPosition = useCallback(
    (clientX: number, clientY: number) => {
      const rect = wrapperRef.current?.getBoundingClientRect();
      return {
        x: clientX - (rect?.left ?? 0),
        y: clientY - (rect?.top ?? 0),
        flow: screenToFlowPosition({ x: clientX, y: clientY }),
      };
    },
    [screenToFlowPosition],
  );

  const onNodeContextMenu = useCallback<NodeMouseHandler<MindNode>>(
    (e, node) => {
      e.preventDefault();
      if (!editable) return;
      const sel = useWorkspaceStore.getState().selectedNodeIds;
      const inSelection = sel.includes(node.id);
      if (!inSelection) selectNode(node.id);
      const pos = menuPosition(e.clientX, e.clientY);
      if (inSelection && sel.length > 1) {
        setMenu({ kind: 'selection', ...pos });
      } else {
        setMenu({ kind: 'node', nodeId: node.id, ...pos });
      }
    },
    [editable, selectNode, menuPosition],
  );

  const onEdgeContextMenu = useCallback<EdgeMouseHandler<MindEdge>>(
    (e, edge) => {
      e.preventDefault();
      if (!editable) return;
      if (!useWorkspaceStore.getState().selectedEdgeIds.includes(edge.id)) {
        selectEdge(edge.id);
      }
      setMenu({ kind: 'edge', edgeId: edge.id, ...menuPosition(e.clientX, e.clientY) });
    },
    [editable, selectEdge, menuPosition],
  );

  const onPaneContextMenu = useCallback(
    (e: MouseEvent | React.MouseEvent) => {
      e.preventDefault();
      if (!editable) return;
      setMenu({ kind: 'pane', ...menuPosition(e.clientX, e.clientY) });
    },
    [editable, menuPosition],
  );

  const onSelectionContextMenu = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      if (!editable) return;
      setMenu({ kind: 'selection', ...menuPosition(e.clientX, e.clientY) });
    },
    [editable, menuPosition],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      const edgeRaw = e.dataTransfer.getData(EDGE_DRAG_MIME);
      if (edgeRaw) {
        e.preventDefault();
        const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
        addFreeEdge(position);
        return;
      }
      const raw = e.dataTransfer.getData(NODE_DRAG_MIME);
      if (!raw) return;
      e.preventDefault();
      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      let payload: DragPayload;
      try {
        payload = JSON.parse(raw) as DragPayload;
      } catch {
        return;
      }
      const template: NodeTemplate = {
        shape: payload.shape,
        defaultStyle: payload.defaultStyle,
        defaultSize: payload.defaultSize,
        label: payload.label,
        table: payload.table,
      };
      const latest = activeGraphId
        ? useWorkspaceStore.getState().graphs[activeGraphId]?.nodes ?? []
        : [];
      const container = findDropContainer(latest, position);
      addNode(template, position, container?.id);
    },
    [screenToFlowPosition, addNode, addFreeEdge, activeGraphId],
  );

  if (!graph) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-fg-faint">
        没有打开的图
      </div>
    );
  }

  if (graph.loaded === false) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-fg-faint">
        加载图内容…
      </div>
    );
  }

  return (
    <div ref={wrapperRef} className="relative min-w-0 flex-1">
      <ReactFlow<MindNode, MindEdge>
        key={graph.id}
        colorMode="dark"
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={handleConnect}
        onConnectEnd={onConnectEnd}
        connectionLineComponent={SnapConnectionLine}
        onNodeClick={onNodeClick}
        onEdgeClick={onEdgeClick}
        onNodeDoubleClick={onNodeDoubleClick}
        onEdgeDoubleClick={onEdgeDoubleClick}
        onNodeDragStart={onNodeDragStart}
        onNodeDrag={onNodeDrag}
        onNodeDragStop={onNodeDragStop}
        onNodeContextMenu={onNodeContextMenu}
        onEdgeContextMenu={onEdgeContextMenu}
        onPaneContextMenu={onPaneContextMenu}
        onSelectionContextMenu={onSelectionContextMenu}
        onPaneClick={() => {
          clearSelection();
          setMenu(null);
        }}
        onMove={() => setMenu(null)}
        onDrop={onDrop}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
        }}
        onMoveEnd={(_, viewport) => setViewport(viewport)}
        defaultViewport={graph.viewport}
        fitView={!graph.viewport}
        fitViewOptions={{ padding: 0.3, maxZoom: 1 }}
        defaultEdgeOptions={{
          type: 'mind',
          data: { style: { ...DEFAULT_EDGE_STYLE } },
        }}
        connectionRadius={64}
        nodesDraggable={editable}
        nodesConnectable={editable}
        edgesReconnectable={editable}
        elementsSelectable
        elevateNodesOnSelect={false}
        zIndexMode="manual"
        // 悬空边依赖隐形锚点：可视裁剪会误伤未测量锚点上的边
        onlyRenderVisibleElements={false}
        deleteKeyCode={editable ? ['Backspace', 'Delete'] : null}
        // 框选：编辑模式左键框选，中/右键平移；Shift/⌘ 加选
        selectionOnDrag={editable}
        selectionMode={SelectionMode.Partial}
        panOnDrag={editable ? [1, 2] : true}
        // 触控板双指滚动 / 鼠标滚轮：平移（⌘/Ctrl+滚轮缩放；捏合仍缩放）
        panOnScroll
        zoomOnScroll={false}
        zoomOnPinch
        multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
        snapToGrid={snapMode === 'grid'}
        snapGrid={[20, 20]}
        minZoom={0.1}
        maxZoom={2.5}
        proOptions={{ hideAttribution: false }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#233039" />
        <Controls showInteractive={false} />
        {showMiniMap && (
          <MiniMap
            pannable
            zoomable
            position="bottom-right"
            className="!bg-surface-1"
            maskColor="rgb(15 23 28 / 0.65)"
            nodeColor="#2b3b47"
            nodeStrokeColor="#3a4c59"
          />
        )}
        <GuideOverlay lines={guides} />
        {editable && (
          <Panel position="top-right" className="flex items-center gap-1">
            <div className="flex overflow-hidden rounded-md border border-line-strong bg-surface-2 shadow-sm">
              {SNAP_MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  title={m.title}
                  onClick={() => setSnapMode(m.value)}
                  className={`px-2 py-1 text-[11px] ${
                    snapMode === m.value
                      ? 'bg-accent/20 text-accent'
                      : 'text-fg-faint hover:bg-surface-3 hover:text-fg'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              title={showMiniMap ? '隐藏小地图' : '显示小地图'}
              onClick={() => setMiniMapOn(!showMiniMap)}
              className={`rounded-md border border-line-strong px-2 py-1 text-[11px] shadow-sm ${
                showMiniMap
                  ? 'bg-accent/20 text-accent'
                  : 'bg-surface-2 text-fg-faint hover:bg-surface-3 hover:text-fg'
              }`}
            >
              地图
            </button>
          </Panel>
        )}
      </ReactFlow>

      {menu && <CanvasContextMenu menu={menu} onClose={() => setMenu(null)} />}

      {picker && (
        <QuickShapePicker
          x={picker.x}
          y={picker.y}
          onClose={() => setPicker(null)}
          onPick={(template) => {
            useWorkspaceStore.getState().createConnectedNode({
              sourceId: picker.fromId,
              sourceHandle: picker.fromHandle,
              position: picker.flow,
              template,
            });
            setPicker(null);
          }}
        />
      )}
    </div>
  );
}
