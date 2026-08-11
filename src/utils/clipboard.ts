import type { XYPosition } from '@xyflow/react';
import type { MindCell, MindEdge, MindNode, StyleDict } from '../types';
import { genId } from './id';
import { getAbsolutePosition, getDescendantIds } from '../flow/containerUtils';
import { isEdgeAnchorNode } from '../flow/edgeAnchor';
import { rfToCells } from '../flow/cellModel';

/** 剪贴板载荷：以 MindCell[] 为真源；nodes/edges 仅兼容旧剪贴板 */
export interface CellClipboardPayload {
  kind: 'struct-mind/cells';
  version?: 2;
  atlasId: string;
  graphId: string;
  cells: MindCell[];
  /** @deprecated 旧版剪贴板 */
  nodes?: MindNode[];
  edges?: MindEdge[];
}

let memoryClipboard: CellClipboardPayload | null = null;

/** 格式刷槽位（仅内存） */
let styleClipboard: StyleDict | null = null;

/** 格式刷排除的 key：形状与几何参数不随格式走 */
const STYLE_PASTE_EXCLUDE = new Set([
  'shape',
  'container',
  'startSize',
  'childLayout',
  'cellRow',
  'cellCol',
  'skew',
  'size',
  'base1',
  'base1y',
  'base2',
  'base2y',
  'dx',
  'dy',
  'rotation',
  'flipH',
  'flipV',
]);

export function setStyleClipboard(style: StyleDict) {
  styleClipboard = { ...style };
}

export function getStyleClipboardPatch(): StyleDict | null {
  if (!styleClipboard) return null;
  const patch: StyleDict = {};
  for (const [k, v] of Object.entries(styleClipboard)) {
    if (STYLE_PASTE_EXCLUDE.has(k)) continue;
    patch[k] = v;
  }
  return patch;
}

export function hasStyleClipboard(): boolean {
  return styleClipboard !== null;
}

function stripRuntime(node: MindNode): MindNode {
  const { selected: _s, draggable: _d, deletable: _del, connectable: _c, ...rest } = node;
  void _s;
  void _d;
  void _del;
  void _c;
  return rest as MindNode;
}

/**
 * 从选区收集可复制的 cell 簇：
 * - 选中容器自动带上全部子孙
 * - 孤立 tableCell（其 table 不在选区内）丢弃
 * - 顶层节点（父不在选区）坐标转绝对并去除 parentId
 */
export function collectCells(
  nodes: MindNode[],
  edges: MindEdge[],
  selectedNodeIds: string[],
): { nodes: MindNode[]; edges: MindEdge[]; cells: MindCell[] } {
  const idSet = new Set<string>();
  for (const id of selectedNodeIds) {
    const node = nodes.find((n) => n.id === id);
    if (!node) continue;
    idSet.add(id);
    for (const d of getDescendantIds(nodes, id)) idSet.add(d);
  }

  const included: MindNode[] = [];
  for (const n of nodes) {
    if (!idSet.has(n.id)) continue;
    if (isEdgeAnchorNode(n)) {
      idSet.delete(n.id);
      continue;
    }
    if (
      String(n.data.style?.shape) === 'tableCell' &&
      (!n.parentId || !idSet.has(n.parentId))
    ) {
      idSet.delete(n.id);
      continue;
    }
    included.push(n);
  }

  const outNodes = included.map((n) => {
    if (n.parentId && idSet.has(n.parentId)) return stripRuntime(n);
    const abs = getAbsolutePosition(nodes, n.id);
    const { parentId: _p, extent: _e, ...rest } = stripRuntime(n);
    void _p;
    void _e;
    return { ...rest, position: abs } as MindNode;
  });

  const outEdges = edges
    .filter((e) => idSet.has(e.source) && idSet.has(e.target))
    .map((e) => {
      const { selected: _s, ...rest } = e;
      void _s;
      return rest as MindEdge;
    });

  return { nodes: outNodes, edges: outEdges, cells: rfToCells(outNodes, outEdges) };
}

export interface RemapResult {
  nodes: MindNode[];
  edges: MindEdge[];
  cells: MindCell[];
  /** 旧 id → 新 id */
  idMap: Map<string, string>;
  /** 因跨图集被清除的指向/子图入口数量 */
  clearedRefs: number;
}

/**
 * 重映射领域 cells：全部 id 重生成；顶层 vertex 按 offset / at 平移。
 */
export function remapMindCells(
  cells: MindCell[],
  opts: { sameAtlas: boolean; offset?: XYPosition; at?: XYPosition },
): { cells: MindCell[]; idMap: Map<string, string>; clearedRefs: number } {
  const idMap = new Map<string, string>();
  for (const c of cells) {
    idMap.set(c.id, genId(c.edge ? 'edg' : 'nod'));
  }

  let delta = opts.offset ?? { x: 16, y: 16 };
  if (opts.at) {
    let minX = Infinity;
    let minY = Infinity;
    for (const c of cells) {
      if (c.edge) continue;
      if (c.parent && idMap.has(c.parent)) continue;
      minX = Math.min(minX, c.x);
      minY = Math.min(minY, c.y);
    }
    if (Number.isFinite(minX)) {
      delta = { x: opts.at.x - minX, y: opts.at.y - minY };
    }
  }

  let clearedRefs = 0;
  const remapped = cells.map((c) => {
    const id = idMap.get(c.id)!;
    if (c.edge) {
      return {
        ...c,
        id,
        source: c.source && idMap.has(c.source) ? idMap.get(c.source)! : c.source,
        target: c.target && idMap.has(c.target) ? idMap.get(c.target)! : c.target,
        parent: undefined,
        waypoints: undefined,
        style: { ...c.style },
      } satisfies MindCell;
    }

    const isChild = Boolean(c.parent && idMap.has(c.parent));
    let subgraphId = c.subgraphId;
    let ref = c.ref;
    if (!opts.sameAtlas) {
      if (subgraphId) {
        subgraphId = undefined;
        clearedRefs += 1;
      }
      if (ref?.kind === 'node') {
        ref = undefined;
        clearedRefs += 1;
      }
    }
    return {
      ...c,
      id,
      parent: isChild ? idMap.get(c.parent!)! : undefined,
      x: isChild ? c.x : c.x + delta.x,
      y: isChild ? c.y : c.y + delta.y,
      subgraphId,
      ref,
      style: { ...c.style },
      table: c.table ? { ...c.table } : undefined,
    } satisfies MindCell;
  });

  return { cells: remapped, idMap, clearedRefs };
}

/**
 * 重映射粘贴簇（RF 视图，兼容旧剪贴板）。
 */
export function remapCells(
  payload: { nodes: MindNode[]; edges: MindEdge[]; cells?: MindCell[] },
  opts: { sameAtlas: boolean; offset?: XYPosition; at?: XYPosition },
): RemapResult {
  const sourceCells =
    payload.cells && payload.cells.length > 0
      ? payload.cells
      : rfToCells(payload.nodes, payload.edges);
  const { cells, idMap, clearedRefs } = remapMindCells(sourceCells, opts);
  // 粘贴路径以 cells 为准；nodes/edges 由 store syncRfFromCells 派生
  return { nodes: [], edges: [], cells, idMap, clearedRefs };
}

export function isCellClipboardPayload(data: unknown): data is CellClipboardPayload {
  if (typeof data !== 'object' || data === null) return false;
  const p = data as CellClipboardPayload;
  if (p.kind !== 'struct-mind/cells') return false;
  if (Array.isArray(p.cells)) return true;
  return Array.isArray(p.nodes);
}

export function payloadCells(payload: CellClipboardPayload): MindCell[] {
  if (payload.cells?.length) return payload.cells;
  return rfToCells(payload.nodes ?? [], payload.edges ?? []);
}

export async function writeCellClipboard(payload: CellClipboardPayload): Promise<void> {
  memoryClipboard = payload;
  try {
    await navigator.clipboard.writeText(JSON.stringify(payload));
  } catch {
    // 权限被拒 / 非安全上下文：内存副本仍可在本标签页粘贴
  }
}

export async function readCellClipboard(): Promise<CellClipboardPayload | null> {
  try {
    const text = await navigator.clipboard.readText();
    const parsed = JSON.parse(text) as unknown;
    if (isCellClipboardPayload(parsed)) return parsed;
  } catch {
    // 读取失败：走内存兜底
  }
  return memoryClipboard;
}
