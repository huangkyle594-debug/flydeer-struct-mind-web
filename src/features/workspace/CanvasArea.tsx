import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  applyNodeChanges,
  useReactFlow,
  type NodeChange,
  type NodeMouseHandler,
  type OnNodeDrag,
} from '@xyflow/react';
import type { MindNode, NodeTemplate } from '../../types';
import { nodeTypes } from '../../flow/nodeTypes';
import {
  findDropContainer,
  getAbsolutePosition,
  getDescendantIds,
  withContainerRuntime,
} from '../../flow/containerUtils';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { NODE_DRAG_MIME, type DragPayload } from './NodePalette';

/** 交互标志由 mode + 能力字段派生，不写入持久化 */
function withInteractionFlags(nodes: MindNode[], editable: boolean): MindNode[] {
  return withContainerRuntime(nodes).map((n) => {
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

export default function CanvasArea() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const mode = useWorkspaceStore((s) => s.mode);
  const storeOnNodesChange = useWorkspaceStore((s) => s.onNodesChange);
  const onEdgesChange = useWorkspaceStore((s) => s.onEdgesChange);
  const onConnect = useWorkspaceStore((s) => s.onConnect);
  const addNode = useWorkspaceStore((s) => s.addNode);
  const reparentNode = useWorkspaceStore((s) => s.reparentNode);
  const beginNodeDrag = useWorkspaceStore((s) => s.beginNodeDrag);
  const endNodeDrag = useWorkspaceStore((s) => s.endNodeDrag);
  const commitDragPositions = useWorkspaceStore((s) => s.commitDragPositions);
  const selectNode = useWorkspaceStore((s) => s.selectNode);
  const openGraph = useWorkspaceStore((s) => s.openGraph);
  const setViewport = useWorkspaceStore((s) => s.setViewport);

  const { screenToFlowPosition } = useReactFlow();

  /** 拖拽期间使用本地节点，避免每帧写 zustand / topoSort */
  const [dragNodes, setDragNodes] = useState<MindNode[] | null>(null);
  const dragNodesRef = useRef<MindNode[] | null>(null);

  const graph = activeGraphId ? graphs[activeGraphId] : null;
  const editable = mode === 'edit';
  const storeNodes = graph?.nodes;

  const nodes = useMemo(() => {
    if (dragNodes) return dragNodes;
    return storeNodes ? withInteractionFlags(storeNodes, editable) : [];
  }, [dragNodes, storeNodes, editable]);

  const onNodesChange = useCallback(
    (changes: NodeChange<MindNode>[]) => {
      const local = dragNodesRef.current;
      if (local) {
        // 拖拽中：只本地 apply，保持未改动节点的引用以利 memo
        const next = applyNodeChanges(changes, local);
        dragNodesRef.current = next;
        setDragNodes(next);
        return;
      }
      storeOnNodesChange(changes);
    },
    [storeOnNodesChange],
  );

  const onNodeClick = useCallback<NodeMouseHandler<MindNode>>(
    (_, node) => selectNode(node.id),
    [selectNode],
  );

  const onNodeDoubleClick = useCallback<NodeMouseHandler<MindNode>>(
    (_, node) => {
      if (node.data.subgraphId) openGraph(node.data.subgraphId);
    },
    [openGraph],
  );

  const onNodeDragStart = useCallback<OnNodeDrag<MindNode>>(
    (_e, _node, dragged) => {
      if (!editable || !graph || !storeNodes) return;
      const ids = new Set<string>();
      for (const n of dragged) {
        ids.add(n.id);
        for (const d of getDescendantIds(storeNodes, n.id)) ids.add(d);
      }
      // 先快照运行时节点，后续帧只改 position，不再 topoSort
      const prepared = withInteractionFlags(storeNodes, editable);
      dragNodesRef.current = prepared;
      setDragNodes(prepared);
      beginNodeDrag(ids);
    },
    [editable, graph, storeNodes, beginNodeDrag],
  );

  const onNodeDragStop = useCallback<OnNodeDrag<MindNode>>(
    (_e, node) => {
      const finalNodes = dragNodesRef.current;
      dragNodesRef.current = null;
      setDragNodes(null);
      // 先清 ghost，再写回 store（否则 mutate 仍视为 dragging）
      endNodeDrag();
      if (!editable || !graph) return;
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
    },
    [editable, graph, reparentNode, endNodeDrag, commitDragPositions],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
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
    [screenToFlowPosition, addNode, activeGraphId],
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
    <div className="min-w-0 flex-1">
      <ReactFlow<MindNode>
        key={graph.id}
        colorMode="dark"
        nodes={nodes}
        edges={graph.edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        onNodeDoubleClick={onNodeDoubleClick}
        onNodeDragStart={onNodeDragStart}
        onNodeDragStop={onNodeDragStop}
        onPaneClick={() => selectNode(null)}
        onDrop={onDrop}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
        }}
        onMoveEnd={(_, viewport) => setViewport(viewport)}
        defaultViewport={graph.viewport}
        fitView={!graph.viewport}
        fitViewOptions={{ padding: 0.3, maxZoom: 1 }}
        nodesDraggable={editable}
        nodesConnectable={editable}
        elementsSelectable
        elevateNodesOnSelect={false}
        zIndexMode="manual"
        onlyRenderVisibleElements
        deleteKeyCode={editable ? ['Backspace', 'Delete'] : null}
        minZoom={0.1}
        maxZoom={2.5}
        proOptions={{ hideAttribution: false }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#233039" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
