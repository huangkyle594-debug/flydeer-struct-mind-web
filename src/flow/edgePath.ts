import { Position, type XYPosition } from '@xyflow/react';
import type { EdgeCornerStyle } from './edgeStyle';

function sideToward(from: XYPosition, to: XYPosition): Position {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx >= 0 ? Position.Right : Position.Left;
  }
  return dy >= 0 ? Position.Bottom : Position.Top;
}

/** 正交折线：从 from 沿 fromPos 出线，再到 to */
function orthoSegment(
  from: XYPosition,
  to: XYPosition,
  fromPos: Position,
  borderRadius: number,
): string {
  const midX = from.x + (to.x - from.x) / 2;
  const midY = from.y + (to.y - from.y) / 2;
  let via: XYPosition;
  if (fromPos === Position.Left || fromPos === Position.Right) {
    via = { x: midX, y: from.y };
    const bend = { x: midX, y: to.y };
    if (borderRadius <= 0) {
      return `L ${via.x} ${via.y} L ${bend.x} ${bend.y} L ${to.x} ${to.y}`;
    }
    return roundedOrtho(from, via, bend, to, borderRadius);
  }
  via = { x: from.x, y: midY };
  const bend = { x: to.x, y: midY };
  if (borderRadius <= 0) {
    return `L ${via.x} ${via.y} L ${bend.x} ${bend.y} L ${to.x} ${to.y}`;
  }
  return roundedOrtho(from, via, bend, to, borderRadius);
}

function roundedOrtho(
  a: XYPosition,
  b: XYPosition,
  c: XYPosition,
  d: XYPosition,
  r: number,
): string {
  // 简化：两拐点处用二次贝塞尔倒角
  const points = [a, b, c, d];
  let dpath = '';
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]!;
    const cur = points[i]!;
    const next = points[i + 1]!;
    const toCur = { x: cur.x - prev.x, y: cur.y - prev.y };
    const toNext = { x: next.x - cur.x, y: next.y - cur.y };
    const len1 = Math.hypot(toCur.x, toCur.y) || 1;
    const len2 = Math.hypot(toNext.x, toNext.y) || 1;
    const rr = Math.min(r, len1 / 2, len2 / 2);
    const p1 = {
      x: cur.x - (toCur.x / len1) * rr,
      y: cur.y - (toCur.y / len1) * rr,
    };
    const p2 = {
      x: cur.x + (toNext.x / len2) * rr,
      y: cur.y + (toNext.y / len2) * rr,
    };
    if (i === 1) dpath += `L ${p1.x} ${p1.y}`;
    else dpath += ` L ${p1.x} ${p1.y}`;
    dpath += ` Q ${cur.x} ${cur.y} ${p2.x} ${p2.y}`;
  }
  dpath += ` L ${d.x} ${d.y}`;
  return dpath;
}

function curveSegment(from: XYPosition, to: XYPosition, fromPos: Position): string {
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  const dist = Math.max(dx, dy, 40) * 0.45;
  let c1: XYPosition;
  let c2: XYPosition;
  switch (fromPos) {
    case Position.Left:
      c1 = { x: from.x - dist, y: from.y };
      break;
    case Position.Right:
      c1 = { x: from.x + dist, y: from.y };
      break;
    case Position.Top:
      c1 = { x: from.x, y: from.y - dist };
      break;
    default:
      c1 = { x: from.x, y: from.y + dist };
  }
  const toPos = sideToward(to, from);
  switch (toPos) {
    case Position.Left:
      c2 = { x: to.x - dist, y: to.y };
      break;
    case Position.Right:
      c2 = { x: to.x + dist, y: to.y };
      break;
    case Position.Top:
      c2 = { x: to.x, y: to.y - dist };
      break;
    default:
      c2 = { x: to.x, y: to.y + dist };
  }
  return `C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${to.x} ${to.y}`;
}

/**
 * 由端点 + 航点生成 SVG path，并返回标签锚点（中段）。
 */
export function buildEdgePath(opts: {
  source: XYPosition;
  target: XYPosition;
  sourcePosition: Position;
  targetPosition: Position;
  waypoints?: XYPosition[];
  edgeStyle: EdgeCornerStyle;
}): { path: string; labelX: number; labelY: number } {
  const { source, target, sourcePosition, edgeStyle } = opts;
  const wps = opts.waypoints ?? [];
  const points = [source, ...wps, target];
  const radius = edgeStyle === 'rounded' ? 12 : 0;

  let path = `M ${source.x} ${source.y}`;
  if (points.length === 2) {
    if (edgeStyle === 'curved') {
      path = `M ${source.x} ${source.y} ${curveSegment(source, target, sourcePosition)}`;
    } else if (edgeStyle === 'sharp' || edgeStyle === 'rounded') {
      path += ` ${orthoSegment(source, target, sourcePosition, radius)}`;
    } else {
      path += ` L ${target.x} ${target.y}`;
    }
  } else {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const pos = i === 0 ? sourcePosition : sideToward(a, b);
      if (edgeStyle === 'curved') {
        path += ` ${curveSegment(a, b, pos)}`;
      } else if (edgeStyle === 'sharp' || edgeStyle === 'rounded') {
        // 航点间：简单折线；首段正交出边
        if (i === 0) {
          path += ` ${orthoSegment(a, b, pos, radius)}`;
        } else {
          path += ` L ${b.x} ${b.y}`;
        }
      } else {
        path += ` L ${b.x} ${b.y}`;
      }
    }
  }

  const mid = points[Math.floor((points.length - 1) / 2)]!;
  const midNext = points[Math.floor((points.length - 1) / 2) + 1] ?? mid;
  return {
    path,
    labelX: (mid.x + midNext.x) / 2,
    labelY: (mid.y + midNext.y) / 2,
  };
}

/** 段中点列表（用于插入航点把手），points = [source, ...wps, target] */
export function segmentMidpoints(points: XYPosition[]): XYPosition[] {
  const mids: XYPosition[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    mids.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  return mids;
}

/** 合并过近或共线的航点 */
export function simplifyWaypoints(
  source: XYPosition,
  target: XYPosition,
  waypoints: XYPosition[],
  minDist = 8,
): XYPosition[] {
  const pts = [source, ...waypoints, target];
  const out: XYPosition[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = out.length ? out[out.length - 1]! : source;
    const cur = pts[i]!;
    const next = pts[i + 1]!;
    if (Math.hypot(cur.x - prev.x, cur.y - prev.y) < minDist) continue;
    if (Math.hypot(cur.x - next.x, cur.y - next.y) < minDist) continue;
    // 共线判定
    const cross =
      (cur.x - prev.x) * (next.y - prev.y) - (cur.y - prev.y) * (next.x - prev.x);
    if (Math.abs(cross) < 2) continue;
    out.push(cur);
  }
  return out;
}
