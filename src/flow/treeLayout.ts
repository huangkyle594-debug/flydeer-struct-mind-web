import type { MindEdge, MindNode } from '../types';
import { containerStartSize, isContainerNode, nodeSize } from './containerUtils';

export type ChildLayoutKind = 'treeLayout' | 'horizontalTree';

export function readChildLayout(
  style: MindNode['data']['style'] | undefined,
): ChildLayoutKind | null {
  const v = String(style?.childLayout ?? '');
  if (v === 'treeLayout' || v === 'horizontalTree') return v;
  return null;
}

/** 表格自有布局；其它容器可挂 treeLayout */
export function isTreeLayoutContainer(node: MindNode): boolean {
  if (!isContainerNode(node)) return false;
  if (String(node.data.style?.shape) === 'table') return false;
  return readChildLayout(node.data.style) != null;
}

type Subtree = {
  id: string;
  w: number;
  h: number;
  /** 垂直布局下为子树宽度；水平布局下为子树高度 */
  span: number;
  kids: Subtree[];
};

/**
 * 在容器内按子节点之间的边做紧凑树排布。
 * 边 source→target 视为父→子；无入边者为根；多根并排放置。
 */
export function reflowTreeLayout(
  nodes: MindNode[],
  edges: MindEdge[],
  containerId: string,
): MindNode[] {
  const container = nodes.find((n) => n.id === containerId);
  if (!container || !isTreeLayoutContainer(container)) return nodes;

  const horizontal = readChildLayout(container.data.style) === 'horizontalTree';
  const children = nodes.filter(
    (n) => n.parentId === containerId && String(n.data.style?.shape) !== 'tableCell',
  );
  if (children.length === 0) return nodes;

  const byId = new Map(children.map((n) => [n.id, n]));
  const childIds = new Set(children.map((n) => n.id));

  const childrenOf = new Map<string, string[]>();
  for (const id of childIds) childrenOf.set(id, []);

  // 边出现顺序 = 兄弟顺序；每个节点只认一个父，避免菱形/环
  const parentOf = new Map<string, string>();
  for (const e of edges) {
    if (!childIds.has(e.source) || !childIds.has(e.target) || e.source === e.target) continue;
    if (parentOf.has(e.target)) continue;
    parentOf.set(e.target, e.source);
    childrenOf.get(e.source)!.push(e.target);
  }

  const roots = children.filter((n) => !parentOf.has(n.id)).map((n) => n.id);
  if (roots.length === 0) roots.push(children[0]!.id);

  const nodeSpacing = Math.max(8, Number(container.data.style?.nodeSpacing ?? 24));
  const levelSpacing = Math.max(16, Number(container.data.style?.levelSpacing ?? 56));
  const pad = Math.max(8, Number(container.data.style?.padding ?? 16));
  const start = containerStartSize(container.data.style);

  function build(id: string, visiting: Set<string>): Subtree {
    if (visiting.has(id)) {
      const n = byId.get(id)!;
      const { w, h } = nodeSize(n);
      return { id, w, h, span: horizontal ? h : w, kids: [] };
    }
    visiting.add(id);
    const node = byId.get(id)!;
    const { w, h } = nodeSize(node);
    const kidIds = childrenOf.get(id) ?? [];
    const kids = kidIds.map((k) => build(k, visiting));
    visiting.delete(id);

    if (kids.length === 0) {
      return { id, w, h, span: horizontal ? h : w, kids };
    }
    const kidsSpan =
      kids.reduce((s, k) => s + k.span, 0) + nodeSpacing * (kids.length - 1);
    const selfSpan = horizontal ? h : w;
    return { id, w, h, span: Math.max(selfSpan, kidsSpan), kids };
  }

  const positions = new Map<string, { x: number; y: number }>();

  function place(tree: Subtree, originX: number, originY: number) {
    if (tree.kids.length === 0) {
      positions.set(tree.id, { x: originX, y: originY });
      return;
    }

    const kidsSpan =
      tree.kids.reduce((s, k) => s + k.span, 0) + nodeSpacing * (tree.kids.length - 1);

    if (horizontal) {
      const selfY = originY + Math.max(0, (kidsSpan - tree.h) / 2);
      positions.set(tree.id, { x: originX, y: selfY });
      let y = originY;
      const childX = originX + tree.w + levelSpacing;
      for (const kid of tree.kids) {
        place(kid, childX, y);
        y += kid.span + nodeSpacing;
      }
    } else {
      const selfX = originX + Math.max(0, (kidsSpan - tree.w) / 2);
      positions.set(tree.id, { x: selfX, y: originY });
      let x = originX;
      const childY = originY + tree.h + levelSpacing;
      for (const kid of tree.kids) {
        place(kid, x, childY);
        x += kid.span + nodeSpacing;
      }
    }
  }

  const forest = roots.map((r) => build(r, new Set()));
  let forestOffset = 0;
  for (const tree of forest) {
    if (horizontal) {
      place(tree, pad, start + pad + forestOffset);
      forestOffset += tree.span + nodeSpacing * 2;
    } else {
      place(tree, pad + forestOffset, start + pad);
      forestOffset += tree.span + nodeSpacing * 2;
    }
  }

  // 环导致未放置的节点：堆叠在角落
  let orphan = 0;
  for (const c of children) {
    if (positions.has(c.id)) continue;
    positions.set(c.id, {
      x: pad + orphan * 12,
      y: start + pad + orphan * 12,
    });
    orphan += 1;
  }

  let maxX = 0;
  let maxY = 0;
  for (const c of children) {
    const pos = positions.get(c.id)!;
    const { w, h } = nodeSize(c);
    maxX = Math.max(maxX, pos.x + w);
    maxY = Math.max(maxY, pos.y + h);
  }

  const resizeParent = container.data.style?.resizeParent !== false;
  const nextW = resizeParent
    ? Math.max(nodeSize(container).w, Math.ceil(maxX + pad))
    : nodeSize(container).w;
  const nextH = resizeParent
    ? Math.max(nodeSize(container).h, Math.ceil(maxY + pad))
    : nodeSize(container).h;

  return nodes.map((n) => {
    if (n.id === containerId) {
      return {
        ...n,
        width: nextW,
        height: nextH,
        style: { ...n.style, width: nextW, height: nextH },
      };
    }
    const pos = positions.get(n.id);
    if (!pos || n.parentId !== containerId) return n;
    return { ...n, position: { x: pos.x, y: pos.y }, extent: 'parent' as const };
  });
}

export function reflowAllTreeLayouts(nodes: MindNode[], edges: MindEdge[]): MindNode[] {
  let next = nodes;
  for (const n of nodes) {
    if (isTreeLayoutContainer(n)) next = reflowTreeLayout(next, edges, n.id);
  }
  return next;
}

export function relatedTreeLayoutContainerIds(
  nodes: MindNode[],
  nodeIds: string[],
): string[] {
  const out = new Set<string>();
  for (const id of nodeIds) {
    const n = nodes.find((x) => x.id === id);
    if (!n) continue;
    if (isTreeLayoutContainer(n)) out.add(n.id);
    if (n.parentId) {
      const p = nodes.find((x) => x.id === n.parentId);
      if (p && isTreeLayoutContainer(p)) out.add(p.id);
    }
  }
  return [...out];
}
