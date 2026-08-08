import { useCallback, useMemo } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  useReactFlow,
  type NodeMouseHandler,
} from '@xyflow/react';
import type { MindNode, NodeTemplate } from '../../types';
import { nodeTypes } from '../../flow/nodeTypes';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { NODE_DRAG_MIME, type DragPayload } from './NodePalette';

/** 交互标志由 mode + 能力字段派生，不写入持久化 */
function withInteractionFlags(nodes: MindNode[], editable: boolean): MindNode[] {
  return nodes.map((n) => {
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
  const onNodesChange = useWorkspaceStore((s) => s.onNodesChange);
  const onEdgesChange = useWorkspaceStore((s) => s.onEdgesChange);
  const onConnect = useWorkspaceStore((s) => s.onConnect);
  const addNode = useWorkspaceStore((s) => s.addNode);
  const selectNode = useWorkspaceStore((s) => s.selectNode);
  const openGraph = useWorkspaceStore((s) => s.openGraph);
  const setViewport = useWorkspaceStore((s) => s.setViewport);

  const { screenToFlowPosition } = useReactFlow();

  const graph = activeGraphId ? graphs[activeGraphId] : null;
  const editable = mode === 'edit';
  const nodes = useMemo(
    () => (graph ? withInteractionFlags(graph.nodes, editable) : []),
    [graph, editable],
  );

  const onNodeClick = useCallback<NodeMouseHandler<MindNode>>(
    (_, node) => selectNode(node.id),
    [selectNode],
  );

  /** 双击：有 subgraphId 则进入子图；编辑模式下其余就地选中（inline 编辑第二期） */
  const onNodeDoubleClick = useCallback<NodeMouseHandler<MindNode>>(
    (_, node) => {
      if (node.data.subgraphId) openGraph(node.data.subgraphId);
    },
    [openGraph],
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
      };
      addNode(template, position);
    },
    [screenToFlowPosition, addNode],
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
        deleteKeyCode={editable ? ['Backspace', 'Delete'] : null}
        minZoom={0.1}
        maxZoom={2.5}
        proOptions={{ hideAttribution: false }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#233039" />
        <Controls showInteractive={false} />
        <MiniMap pannable zoomable className="hidden! sm:block!" />
      </ReactFlow>
    </div>
  );
}
