import { Position, type XYPosition } from '@xyflow/react';
import type { MindEdge, MindNode } from '../types';
import { genId } from '../utils/id';
import { FLOAT_HANDLE_ID } from './edgeEndpoints';

export const EDGE_ANCHOR_SHAPE = 'edgeAnchor';
export const EDGE_ANCHOR_SIZE = 12;

export function isEdgeAnchorNode(node: MindNode | undefined | null): boolean {
  return Boolean(node && String(node.data.style?.shape) === EDGE_ANCHOR_SHAPE);
}

/** 画布绝对点 → 锚点节点左上角 */
export function edgeAnchorPosition(center: XYPosition): XYPosition {
  const half = EDGE_ANCHOR_SIZE / 2;
  return { x: center.x - half, y: center.y - half };
}

export function createEdgeAnchorNode(center: XYPosition, id?: string): MindNode {
  const size = EDGE_ANCHOR_SIZE;
  const mid = size / 2;
  return {
    id: id ?? genId('nod'),
    type: 'cell',
    position: edgeAnchorPosition(center),
    width: size,
    height: size,
    initialWidth: size,
    initialHeight: size,
    measured: { width: size, height: size },
    handles: [
      {
        id: FLOAT_HANDLE_ID,
        type: 'source',
        position: Position.Bottom,
        x: mid,
        y: mid,
        width: 1,
        height: 1,
      },
      {
        id: FLOAT_HANDLE_ID,
        type: 'target',
        position: Position.Top,
        x: mid,
        y: mid,
        width: 1,
        height: 1,
      },
    ],
    selectable: false,
    deletable: false,
    draggable: false,
    connectable: true,
    style: { width: size, height: size, pointerEvents: 'none' },
    data: {
      label: '',
      style: {
        shape: EDGE_ANCHOR_SHAPE,
        fillColor: 'none',
        strokeColor: 'none',
        strokeWidth: 0,
        connectable: true,
        movable: false,
        resizable: false,
      },
    },
  };
}

/** 锚点 → 所属连线 id（一条锚点只挂一条边） */
export function edgeIdForAnchor(
  edges: MindEdge[],
  anchorId: string,
): string | undefined {
  return edges.find((e) => e.source === anchorId || e.target === anchorId)?.id;
}

/** 选中集合里的锚点改写为对应连线，避免锚点进入节点选中 */
export function rewriteAnchorSelection(
  nodes: MindNode[],
  edges: MindEdge[],
  nodeIds: string[],
  edgeIds: string[],
): { nodeIds: string[]; edgeIds: string[] } {
  const nextNodes: string[] = [];
  const nextEdges = new Set(edgeIds);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const id of nodeIds) {
    const n = byId.get(id);
    if (isEdgeAnchorNode(n)) {
      const eid = edgeIdForAnchor(edges, id);
      if (eid) nextEdges.add(eid);
    } else {
      nextNodes.push(id);
    }
  }
  return { nodeIds: nextNodes, edgeIds: [...nextEdges] };
}

/** 删除不再被任何边引用的悬空锚点 */
export function pruneOrphanEdgeAnchors(
  nodes: MindNode[],
  edges: MindEdge[],
): MindNode[] {
  const used = new Set<string>();
  for (const e of edges) {
    used.add(e.source);
    used.add(e.target);
  }
  return nodes.filter((n) => !isEdgeAnchorNode(n) || used.has(n.id));
}
