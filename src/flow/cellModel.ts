import type { XYPosition } from '@xyflow/react';
import type {
  Graph,
  MindCell,
  MindCellData,
  MindEdge,
  MindEdgeData,
  MindNode,
  StyleDict,
} from '../types';
import { DEFAULT_EDGE_STYLE } from './edgeStyle';
import {
  createEdgeAnchorNode,
  EDGE_ANCHOR_SIZE,
  isEdgeAnchorNode,
} from './edgeAnchor';
import { FLOAT_HANDLE_ID } from './edgeEndpoints';

/** 合成锚点 id：不入领域 cells，仅 RF 视图 */
export function syntheticAnchorId(edgeId: string, which: 's' | 't'): string {
  return `ea:${edgeId}:${which}`;
}

export function isSyntheticAnchorId(id: string): boolean {
  return id.startsWith('ea:');
}

function anchorCenter(node: MindNode): XYPosition {
  const w = node.width ?? EDGE_ANCHOR_SIZE;
  const h = node.height ?? EDGE_ANCHOR_SIZE;
  return {
    x: node.position.x + w / 2,
    y: node.position.y + h / 2,
  };
}

/** RF 形状节点 → 领域 vertex cell */
export function vertexFromRf(node: MindNode): MindCell {
  const data = node.data;
  return {
    id: node.id,
    edge: false,
    parent: node.parentId ?? null,
    x: node.position.x,
    y: node.position.y,
    width: node.width,
    height: node.height,
    value: data.label ?? '',
    description: data.description,
    style: { ...(data.style ?? {}) },
    subgraphId: data.subgraphId,
    ref: data.ref,
    ports: data.ports,
    locked: data.locked,
    table: data.table,
    zIndex: node.zIndex,
  };
}

/** RF 边 + 锚点表 → 领域 edge cell（锚点变为 source/target null + points） */
export function edgeFromRf(
  edge: MindEdge,
  anchors: Map<string, MindNode>,
): MindCell {
  const data = edge.data ?? {};
  const srcAnchor = anchors.get(edge.source);
  const tgtAnchor = anchors.get(edge.target);

  let source: string | null = edge.source;
  let target: string | null = edge.target;
  let sourcePoint = data.sourceFree;
  let targetPoint = data.targetFree;

  if (srcAnchor || isSyntheticAnchorId(edge.source)) {
    source = null;
    sourcePoint = sourcePoint ?? (srcAnchor ? anchorCenter(srcAnchor) : undefined);
  }
  if (tgtAnchor || isSyntheticAnchorId(edge.target)) {
    target = null;
    targetPoint = targetPoint ?? (tgtAnchor ? anchorCenter(tgtAnchor) : undefined);
  }

  return {
    id: edge.id,
    edge: true,
    x: 0,
    y: 0,
    source,
    target,
    sourceHandle: edge.sourceHandle ?? null,
    targetHandle: edge.targetHandle ?? null,
    sourceFloat: data.sourceFloat,
    targetFloat: data.targetFloat,
    sourcePoint,
    targetPoint,
    waypoints: data.waypoints,
    value: String(data.label ?? ''),
    style: { ...DEFAULT_EDGE_STYLE, ...(data.style ?? {}) },
    zIndex: edge.zIndex,
  };
}

/** RF nodes/edges → 领域 cells（剥离 edgeAnchor） */
export function rfToCells(nodes: MindNode[], edges: MindEdge[]): MindCell[] {
  const anchors = new Map<string, MindNode>();
  for (const n of nodes) {
    if (isEdgeAnchorNode(n) || isSyntheticAnchorId(n.id)) {
      anchors.set(n.id, n);
    }
  }
  const cells: MindCell[] = [];
  for (const n of nodes) {
    if (isEdgeAnchorNode(n) || isSyntheticAnchorId(n.id)) continue;
    cells.push(vertexFromRf(n));
  }
  for (const e of edges) {
    cells.push(edgeFromRf(e, anchors));
  }
  return cells;
}

function vertexToRf(cell: MindCell): MindNode {
  const w = cell.width ?? 160;
  const h = cell.height ?? 80;
  const data: MindCellData = {
    label: cell.value,
    description: cell.description,
    style: { ...cell.style },
    ...(cell.subgraphId ? { subgraphId: cell.subgraphId } : {}),
    ...(cell.ref ? { ref: cell.ref } : {}),
    ...(cell.ports ? { ports: cell.ports } : {}),
    ...(cell.locked != null ? { locked: cell.locked } : {}),
    ...(cell.table ? { table: cell.table } : {}),
  };
  const node: MindNode = {
    id: cell.id,
    type: 'cell',
    position: { x: cell.x, y: cell.y },
    width: w,
    height: h,
    initialWidth: w,
    initialHeight: h,
    style: { width: w, height: h },
    data,
    ...(cell.zIndex != null ? { zIndex: cell.zIndex } : {}),
    ...(cell.parent
      ? { parentId: cell.parent, extent: 'parent' as const }
      : {}),
  };
  return node;
}

/** 领域 cells → RF nodes/edges（悬空端合成锚点，不回写 cells） */
export function cellsToRf(cells: MindCell[]): { nodes: MindNode[]; edges: MindEdge[] } {
  const nodes: MindNode[] = [];
  const edges: MindEdge[] = [];

  for (const c of cells) {
    if (!c.edge) nodes.push(vertexToRf(c));
  }

  for (const c of cells) {
    if (!c.edge) continue;

    let source = c.source ?? null;
    let target = c.target ?? null;
    let sourceFree = c.sourcePoint;
    let targetFree = c.targetPoint;
    let sourceHandle = c.sourceHandle ?? undefined;
    let targetHandle = c.targetHandle ?? undefined;

    if (!source) {
      const pt = c.sourcePoint ?? { x: 0, y: 0 };
      const aid = syntheticAnchorId(c.id, 's');
      nodes.push(createEdgeAnchorNode(pt, aid));
      source = aid;
      sourceFree = pt;
      sourceHandle = FLOAT_HANDLE_ID;
    }
    if (!target) {
      const pt = c.targetPoint ?? { x: 160, y: 0 };
      const aid = syntheticAnchorId(c.id, 't');
      nodes.push(createEdgeAnchorNode(pt, aid));
      target = aid;
      targetFree = pt;
      targetHandle = FLOAT_HANDLE_ID;
    }

    const data: MindEdgeData = {
      style: { ...DEFAULT_EDGE_STYLE, ...c.style },
      label: c.value,
      ...(c.sourceFloat ? { sourceFloat: c.sourceFloat } : {}),
      ...(c.targetFloat ? { targetFloat: c.targetFloat } : {}),
      ...(sourceFree ? { sourceFree } : {}),
      ...(targetFree ? { targetFree } : {}),
      ...(c.waypoints?.length ? { waypoints: c.waypoints } : {}),
    };

    edges.push({
      id: c.id,
      type: 'mind',
      source,
      target,
      sourceHandle,
      targetHandle,
      zIndex: c.zIndex ?? (sourceFree || targetFree ? 2 : 1),
      data,
    });
  }

  return { nodes, edges };
}

/** 用 cells 重算 RF 视图缓存 */
export function syncRfFromCells(graph: Graph): Graph {
  const cells = graph.cells ?? [];
  const { nodes, edges } = cellsToRf(cells);
  return { ...graph, cells, nodes, edges, cellModel: 1 };
}

/** 旧 nodes/edges 或已有 cells → 规范化 Graph */
export function normalizeGraph(graph: Graph): Graph {
  if (graph.cellModel === 1 && Array.isArray(graph.cells)) {
    return syncRfFromCells(graph);
  }
  const cells = rfToCells(graph.nodes ?? [], graph.edges ?? []);
  return syncRfFromCells({ ...graph, cells, cellModel: 1 });
}

/** 保存/导出用：只带 cells + 空 RF 缓存（或同步后的视图）；剥离合成锚点已在 cells 侧保证 */
export function graphForPersist(graph: Graph): Graph {
  const normalized = normalizeGraph(graph);
  return {
    ...normalized,
    // 持久化保留 cells；nodes/edges 仍写出以便旧客户端可读，但已无 edgeAnchor
    nodes: normalized.nodes.filter((n) => !isEdgeAnchorNode(n) && !isSyntheticAnchorId(n.id)),
    edges: normalized.edges.map((e) => {
      // 若仍指向合成锚点，改为依赖 data.sourceFree（normalize 后不应发生）
      if (isSyntheticAnchorId(e.source) || isSyntheticAnchorId(e.target)) {
        return e;
      }
      return e;
    }),
  };
}

/** 合并 style 补丁到 cell（shape 不可改） */
export function patchCellStyle(cell: MindCell, patch: StyleDict): MindCell {
  const { shape: _ignored, ...rest } = patch;
  void _ignored;
  return {
    ...cell,
    style: { ...cell.style, ...rest },
  };
}

/** 更新 cells 中指定 id 的 style */
export function updateCellsStyle(
  cells: MindCell[],
  ids: string[],
  patch: StyleDict,
): MindCell[] {
  const idSet = new Set(ids);
  return cells.map((c) => (idSet.has(c.id) ? patchCellStyle(c, patch) : c));
}

export function vertexCells(cells: MindCell[]): MindCell[] {
  return cells.filter((c) => !c.edge);
}

export function edgeCells(cells: MindCell[]): MindCell[] {
  return cells.filter((c) => c.edge);
}
