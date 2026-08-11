import type { Rect } from './shapes/perimeter';

/** 对齐参考线（画布坐标） */
export interface GuideLine {
  orientation: 'h' | 'v';
  /** 线所在坐标：v 为 x，h 为 y */
  at: number;
  from: number;
  to: number;
}

export interface GuideResult {
  /** 吸附修正量，加到拖拽中的位置上 */
  dx: number;
  dy: number;
  lines: GuideLine[];
}

interface Candidate {
  /** 修正量 */
  delta: number;
  /** 吸附后的线坐标 */
  at: number;
  /** 参照矩形（用于确定线的跨度） */
  other: Rect;
}

const EMPTY: GuideResult = { dx: 0, dy: 0, lines: [] };

function edgesOf(r: Rect, axis: 'x' | 'y'): number[] {
  return axis === 'x' ? [r.x, r.x + r.w / 2, r.x + r.w] : [r.y, r.y + r.h / 2, r.y + r.h];
}

function bestCandidate(
  moving: Rect,
  others: Rect[],
  axis: 'x' | 'y',
  threshold: number,
): Candidate | null {
  const movingEdges = edgesOf(moving, axis);
  let best: Candidate | null = null;
  for (const other of others) {
    for (const oe of edgesOf(other, axis)) {
      for (const me of movingEdges) {
        const delta = oe - me;
        if (Math.abs(delta) > threshold) continue;
        if (!best || Math.abs(delta) < Math.abs(best.delta)) {
          best = { delta, at: oe, other };
        }
      }
    }
  }
  return best;
}

/**
 * 智能对齐：拖拽选区与邻近节点的边缘/中线对齐并吸附。
 * moving 为选区包围盒，others 为参照节点包围盒（调用方裁剪到视口并限量）。
 */
export function computeGuides(
  moving: Rect,
  others: Rect[],
  threshold: number,
): GuideResult {
  if (others.length === 0) return EMPTY;

  const vx = bestCandidate(moving, others, 'x', threshold);
  const vy = bestCandidate(moving, others, 'y', threshold);
  if (!vx && !vy) return EMPTY;

  const dx = vx?.delta ?? 0;
  const dy = vy?.delta ?? 0;
  const snapped: Rect = { x: moving.x + dx, y: moving.y + dy, w: moving.w, h: moving.h };

  const lines: GuideLine[] = [];
  if (vx) {
    // 纵线：跨过选区与全部对齐到该坐标的参照节点
    let from = Math.min(snapped.y, vx.other.y);
    let to = Math.max(snapped.y + snapped.h, vx.other.y + vx.other.h);
    for (const o of others) {
      if (edgesOf(o, 'x').some((e) => Math.abs(e - vx.at) < 0.5)) {
        from = Math.min(from, o.y);
        to = Math.max(to, o.y + o.h);
      }
    }
    lines.push({ orientation: 'v', at: vx.at, from, to });
  }
  if (vy) {
    let from = Math.min(snapped.x, vy.other.x);
    let to = Math.max(snapped.x + snapped.w, vy.other.x + vy.other.w);
    for (const o of others) {
      if (edgesOf(o, 'y').some((e) => Math.abs(e - vy.at) < 0.5)) {
        from = Math.min(from, o.x);
        to = Math.max(to, o.x + o.w);
      }
    }
    lines.push({ orientation: 'h', at: vy.at, from, to });
  }

  return { dx, dy, lines };
}

/** 参照集裁剪：视口内 + 距离最近的前 limit 个 */
export function pickReferenceRects(
  rects: Rect[],
  moving: Rect,
  viewport: Rect,
  limit = 50,
): Rect[] {
  const cx = moving.x + moving.w / 2;
  const cy = moving.y + moving.h / 2;
  return rects
    .filter(
      (r) =>
        r.x + r.w >= viewport.x &&
        r.x <= viewport.x + viewport.w &&
        r.y + r.h >= viewport.y &&
        r.y <= viewport.y + viewport.h,
    )
    .map((r) => ({
      r,
      d: Math.hypot(r.x + r.w / 2 - cx, r.y + r.h / 2 - cy),
    }))
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map((x) => x.r);
}
