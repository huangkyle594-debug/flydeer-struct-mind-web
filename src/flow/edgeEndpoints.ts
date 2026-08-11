import { Position, type XYPosition } from '@xyflow/react';
import type { EdgeFloatPoint, MindNode, PortConstraint, StyleDict } from '../types';
import { getAbsolutePosition, nodeSize } from './containerUtils';
import { getShape, resolveShapePorts } from './shapes';
import type { Rect } from './shapes/perimeter';

/** 全节点浮动连接用的 Handle id；持久化时会剥掉，不写入 sourceHandle/targetHandle */
export const FLOAT_HANDLE_ID = '__float';

export function isFloatHandleId(id: string | null | undefined): boolean {
  return !id || id === FLOAT_HANDLE_ID;
}

/** hover 方向箭头 Handle 的 id 前缀（`__arrow-n` 等），持久化时归一为浮动挂点 */
export const ARROW_HANDLE_PREFIX = '__arrow-';

export type ArrowSide = 'n' | 'e' | 's' | 'w';

export function isArrowHandleId(id: string | null | undefined): boolean {
  return Boolean(id && id.startsWith(ARROW_HANDLE_PREFIX));
}

export function arrowHandleId(side: ArrowSide): string {
  return `${ARROW_HANDLE_PREFIX}${side}`;
}

export function arrowSideOf(id: string | null | undefined): ArrowSide | null {
  if (!isArrowHandleId(id)) return null;
  const side = id!.slice(ARROW_HANDLE_PREFIX.length);
  return side === 'n' || side === 'e' || side === 's' || side === 'w' ? side : null;
}

/** 箭头点击与 onConnectEnd 去重 */
let arrowQuickAddAt = 0;
export function markArrowQuickAdd() {
  arrowQuickAddAt = Date.now();
}
export function consumeArrowQuickAdd(): boolean {
  if (Date.now() - arrowQuickAddAt > 500) return false;
  arrowQuickAddAt = 0;
  return true;
}

const ARROW_SIDE_FLOAT: Record<ArrowSide, EdgeFloatPoint> = {
  n: { x: 0.5, y: 0 },
  e: { x: 1, y: 0.5 },
  s: { x: 0.5, y: 1 },
  w: { x: 0, y: 0.5 },
};

/**
 * 归一化连线起点 Handle：
 * - 方向箭头 id → 浮动挂点钉在对应边中点
 * - 浮动 id → null（走 float）
 * - 真实端口 id 原样保留
 */
export function normalizeSourceHandle(
  nodes: MindNode[],
  nodeId: string,
  handleId: string | null | undefined,
): { handleId: string | null; float?: EdgeFloatPoint } {
  void nodes;
  void nodeId;
  const side = arrowSideOf(handleId);
  if (side) return { handleId: null, float: ARROW_SIDE_FLOAT[side] };
  if (isFloatHandleId(handleId)) return { handleId: null };
  return { handleId: handleId ?? null };
}

export function resolveNodeBounds(nodes: MindNode[], node: MindNode): Rect {
  const abs = getAbsolutePosition(nodes, node.id);
  const { w, h } = nodeSize(node);
  return { x: abs.x, y: abs.y, w, h };
}

function nodeRotationDeg(node: MindNode): number {
  const r = Number(node.data.style?.rotation ?? 0);
  return Number.isFinite(r) ? r : 0;
}

function rotateAround(
  point: XYPosition,
  origin: XYPosition,
  deg: number,
): XYPosition {
  if (!deg || deg % 360 === 0) return { ...point };
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  return {
    x: origin.x + dx * cos - dy * sin,
    y: origin.y + dx * sin + dy * cos,
  };
}

function portAbsolute(
  bounds: Rect,
  port: PortConstraint,
): XYPosition {
  return {
    x: bounds.x + port.x * bounds.w + (port.dx ?? 0),
    y: bounds.y + port.y * bounds.h + (port.dy ?? 0),
  };
}

function sideFromVector(dx: number, dy: number): Position {
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx >= 0 ? Position.Right : Position.Left;
  }
  return dy >= 0 ? Position.Bottom : Position.Top;
}

/**
 * 解析边端点绝对坐标与出线方向。
 * - 有真实 handle → 固定端口中心
 * - 否则浮动：perimeter(bounds, towards)；有 float 时先落到相对点再投影轮廓
 */
export function resolveEdgeEndpoint(opts: {
  nodes: MindNode[];
  node: MindNode;
  handleId?: string | null;
  float?: EdgeFloatPoint | null;
  towards: XYPosition;
}): { point: XYPosition; position: Position } {
  const { nodes, node, handleId, float, towards } = opts;
  const bounds = resolveNodeBounds(nodes, node);
  const style = node.data.style ?? {};
  const shape = getShape(String(style.shape ?? 'roundRect'));
  const { w, h } = nodeSize(node);
  const rot = nodeRotationDeg(node);
  const center = { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 };

  if (handleId && !isFloatHandleId(handleId)) {
    const ports = resolveShapePorts(shape, w, h, style, {
      table: node.data.table,
    });
    const port = ports.find((p) => p.id === handleId) ?? ports[0];
    if (port) {
      let point = portAbsolute(bounds, port);
      if (rot) point = rotateAround(point, center, rot);
      return { point, position: port.side };
    }
  }

  // 浮动：对端点逆旋转到节点本地，再 perimeter，再正旋转回去
  let localTowards = towards;
  if (rot) localTowards = rotateAround(towards, center, -rot);

  let seed: XYPosition;
  if (float && Number.isFinite(float.x) && Number.isFinite(float.y)) {
    seed = {
      x: bounds.x + float.x * bounds.w,
      y: bounds.y + float.y * bounds.h,
    };
    // 有钉点时仍向轮廓投影：用钉点相对中心方向作为 towards
    localTowards = seed;
  }

  let point = shape.perimeter(bounds, localTowards, style);
  if (rot) point = rotateAround(point, center, rot);

  const position = sideFromVector(point.x - center.x, point.y - center.y);
  return { point, position };
}

/** 绝对点 → 相对节点 0–1（钳制） */
export function absoluteToFloat(
  nodes: MindNode[],
  node: MindNode,
  abs: XYPosition,
): EdgeFloatPoint {
  const bounds = resolveNodeBounds(nodes, node);
  const rot = nodeRotationDeg(node);
  const center = { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 };
  let local = abs;
  if (rot) local = rotateAround(abs, center, -rot);
  const x = bounds.w > 0 ? (local.x - bounds.x) / bounds.w : 0.5;
  const y = bounds.h > 0 ? (local.y - bounds.y) / bounds.h : 0.5;
  return {
    x: Math.min(1, Math.max(0, x)),
    y: Math.min(1, Math.max(0, y)),
  };
}

/** 从对端方向生成浮动挂点（落在轮廓上） */
export function floatOnPerimeter(
  nodes: MindNode[],
  node: MindNode,
  towards: XYPosition,
): EdgeFloatPoint {
  const { point } = resolveEdgeEndpoint({
    nodes,
    node,
    towards,
    handleId: null,
    float: null,
  });
  return absoluteToFloat(nodes, node, point);
}

/** 指针靠近节点时吸附到轮廓 */
export function snapPointerToNodePerimeter(
  nodes: MindNode[],
  pointer: XYPosition,
  opts?: { excludeId?: string; radius?: number },
): { node: MindNode; point: XYPosition; float: EdgeFloatPoint } | null {
  const radius = opts?.radius ?? 64;
  let best: { node: MindNode; point: XYPosition; float: EdgeFloatPoint; dist: number } | null =
    null;

  for (const node of nodes) {
    if (opts?.excludeId && node.id === opts.excludeId) continue;
    if (node.data.style?.connectable === false) continue;
    // 悬空锚点不参与吸附，避免自由端互相粘住
    if (String(node.data.style?.shape) === 'edgeAnchor') continue;
    const bounds = resolveNodeBounds(nodes, node);
    const pad = radius;
    if (
      pointer.x < bounds.x - pad ||
      pointer.x > bounds.x + bounds.w + pad ||
      pointer.y < bounds.y - pad ||
      pointer.y > bounds.y + bounds.h + pad
    ) {
      continue;
    }
    const center = { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 };
    const { point } = resolveEdgeEndpoint({
      nodes,
      node,
      towards: pointer,
      handleId: null,
      float: null,
    });
    // 到包围盒的距离（在盒内为 0）
    const dx = Math.max(bounds.x - pointer.x, 0, pointer.x - (bounds.x + bounds.w));
    const dy = Math.max(bounds.y - pointer.y, 0, pointer.y - (bounds.y + bounds.h));
    const dist = Math.hypot(dx, dy) + Math.hypot(pointer.x - center.x, pointer.y - center.y) * 0.001;
    if (!best || dist < best.dist) {
      best = {
        node,
        point,
        float: absoluteToFloat(nodes, node, point),
        dist,
      };
    }
  }
  return best ? { node: best.node, point: best.point, float: best.float } : null;
}

export function findPortNearPoint(
  nodes: MindNode[],
  node: MindNode,
  pointer: XYPosition,
  maxDist = 18,
): PortConstraint | null {
  const bounds = resolveNodeBounds(nodes, node);
  const style = (node.data.style ?? {}) as StyleDict;
  const shape = getShape(String(style.shape ?? 'roundRect'));
  const { w, h } = nodeSize(node);
  const ports = resolveShapePorts(shape, w, h, style, { table: node.data.table });
  const rot = nodeRotationDeg(node);
  const center = { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 };
  let best: { port: PortConstraint; dist: number } | null = null;
  for (const port of ports) {
    let p = portAbsolute(bounds, port);
    if (rot) p = rotateAround(p, center, rot);
    const dist = Math.hypot(p.x - pointer.x, p.y - pointer.y);
    if (dist <= maxDist && (!best || dist < best.dist)) {
      best = { port, dist };
    }
  }
  return best?.port ?? null;
}
