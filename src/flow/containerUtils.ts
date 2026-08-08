import type { XYPosition } from '@xyflow/react';
import type { MindNode, StyleDict } from '../types';
import { getShape } from './shapes';

export function isContainerNode(node: MindNode): boolean {
  return node.data.style?.container === true;
}

export function nodeSize(node: MindNode): { w: number; h: number } {
  const shape = getShape(String(node.data.style?.shape ?? 'roundRect'));
  return {
    w: node.width ?? shape.defaultSize.w,
    h: node.height ?? shape.defaultSize.h,
  };
}

/** 绝对坐标（累加 parent 链） */
export function getAbsolutePosition(
  nodes: MindNode[],
  nodeId: string,
  cache = new Map<string, XYPosition>(),
): XYPosition {
  const hit = cache.get(nodeId);
  if (hit) return hit;
  const node = nodes.find((n) => n.id === nodeId);
  if (!node) return { x: 0, y: 0 };
  if (!node.parentId) {
    cache.set(nodeId, { ...node.position });
    return node.position;
  }
  const parentAbs = getAbsolutePosition(nodes, node.parentId, cache);
  const abs = { x: parentAbs.x + node.position.x, y: parentAbs.y + node.position.y };
  cache.set(nodeId, abs);
  return abs;
}

export function absoluteToRelative(
  nodes: MindNode[],
  parentId: string,
  abs: XYPosition,
): XYPosition {
  const parentAbs = getAbsolutePosition(nodes, parentId);
  return { x: abs.x - parentAbs.x, y: abs.y - parentAbs.y };
}

export function relativeToAbsolute(
  nodes: MindNode[],
  parentId: string | undefined,
  rel: XYPosition,
): XYPosition {
  if (!parentId) return { ...rel };
  const parentAbs = getAbsolutePosition(nodes, parentId);
  return { x: parentAbs.x + rel.x, y: parentAbs.y + rel.y };
}

export function getDescendantIds(nodes: MindNode[], rootId: string): Set<string> {
  const kids = new Map<string, string[]>();
  for (const n of nodes) {
    if (!n.parentId) continue;
    const list = kids.get(n.parentId) ?? [];
    list.push(n.id);
    kids.set(n.parentId, list);
  }
  const out = new Set<string>();
  const stack = [...(kids.get(rootId) ?? [])];
  while (stack.length) {
    const id = stack.pop()!;
    if (out.has(id)) continue;
    out.add(id);
    for (const c of kids.get(id) ?? []) stack.push(c);
  }
  return out;
}

export function getDirectChildIds(nodes: MindNode[], parentId: string): string[] {
  return nodes.filter((n) => n.parentId === parentId).map((n) => n.id);
}

/** 点是否落在节点绝对包围盒内 */
export function pointInNode(nodes: MindNode[], node: MindNode, point: XYPosition): boolean {
  const abs = getAbsolutePosition(nodes, node.id);
  const { w, h } = nodeSize(node);
  return point.x >= abs.x && point.x <= abs.x + w && point.y >= abs.y && point.y <= abs.y + h;
}

/**
 * 落点处最靠上的容器（排除自身与子孙）。
 * z 高优先；同 z 时数组靠后优先。
 */
export function findDropContainer(
  nodes: MindNode[],
  point: XYPosition,
  excludeId?: string,
): MindNode | null {
  const excluded = excludeId ? getDescendantIds(nodes, excludeId) : new Set<string>();
  if (excludeId) excluded.add(excludeId);

  let best: MindNode | null = null;
  let bestZ = -Infinity;
  let bestIndex = -1;

  nodes.forEach((n, index) => {
    if (!isContainerNode(n) || excluded.has(n.id)) return;
    // 表格容器只通过布局托管 tableCell，不作为自由拖放目标
    if (String(n.data.style?.shape) === 'table') return;
    if (!pointInNode(nodes, n, point)) return;
    const z = n.zIndex ?? index;
    if (z > bestZ || (z === bestZ && index > bestIndex)) {
      best = n;
      bestZ = z;
      bestIndex = index;
    }
  });
  return best;
}

/** 父先于子；同层保持原相对顺序 */
export function topoSortNodes(nodes: MindNode[]): MindNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const indeg = new Map<string, number>();
  const children = new Map<string, string[]>();

  for (const n of nodes) {
    indeg.set(n.id, 0);
    children.set(n.id, []);
  }
  for (const n of nodes) {
    if (n.parentId && byId.has(n.parentId)) {
      children.get(n.parentId)!.push(n.id);
      indeg.set(n.id, (indeg.get(n.id) ?? 0) + 1);
    }
  }

  const queue: string[] = [];
  for (const n of nodes) {
    if ((indeg.get(n.id) ?? 0) === 0) queue.push(n.id);
  }

  const out: MindNode[] = [];
  const seen = new Set<string>();
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const node = byId.get(id);
    if (node) out.push(node);
    for (const c of children.get(id) ?? []) {
      const next = (indeg.get(c) ?? 1) - 1;
      indeg.set(c, next);
      if (next <= 0) queue.push(c);
    }
  }

  // 环或孤儿：补上未输出节点
  for (const n of nodes) {
    if (!seen.has(n.id)) out.push({ ...n, parentId: undefined, extent: undefined });
  }
  return out;
}

/** 为画布注入 extent / 尺寸 style；子节点叠在父节点之上以便命中 */
export function withContainerRuntime(nodes: MindNode[]): MindNode[] {
  const sorted = topoSortNodes(nodes);
  const depth = new Map<string, number>();
  for (const n of sorted) {
    depth.set(n.id, n.parentId ? (depth.get(n.parentId) ?? 0) + 1 : 0);
  }
  return sorted.map((n) => {
    const d = depth.get(n.id) ?? 0;
    const orderZ = n.zIndex ?? 0;
    const zIndex = orderZ + d * 10_000;
    const { w, h } = nodeSize(n);
    // React Flow Sub Flows：父节点必须用 style.width/height 声明包围盒，子节点相对定位才稳定
    const boxStyle = {
      ...n.style,
      width: w,
      height: h,
      ...(isContainerNode(n) || n.parentId ? { overflow: 'visible' as const } : {}),
    };

    const withBox: MindNode = {
      ...n,
      width: w,
      height: h,
      initialWidth: w,
      initialHeight: h,
      style: boxStyle,
      zIndex,
    };

    if (!n.parentId) {
      const { extent: _e, ...rest } = withBox;
      void _e;
      return rest as MindNode;
    }
    const parent = sorted.find((p) => p.id === n.parentId);
    if (!parent || !isContainerNode(parent)) {
      const { parentId: _p, extent: _e, ...rest } = withBox;
      void _p;
      void _e;
      return rest as MindNode;
    }
    return { ...withBox, extent: 'parent' as const };
  });
}

export function containerStartSize(style: StyleDict | undefined): number {
  const raw = Number(style?.startSize ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.round(raw);
}
