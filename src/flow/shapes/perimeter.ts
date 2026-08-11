import type { StyleDict } from '../../types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface XYPosition {
  x: number;
  y: number;
}

/** 连线落点算法（浮动连接 / perimeter 贴合） */
export type PerimeterFn = (
  bounds: Rect,
  towards: XYPosition,
  style: StyleDict,
) => XYPosition;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export const rectanglePerimeter: PerimeterFn = (bounds, towards) => {
  const cx = bounds.x + bounds.w / 2;
  const cy = bounds.y + bounds.h / 2;
  const dx = towards.x - cx;
  const dy = towards.y - cy;
  if (dx === 0 && dy === 0) return { x: cx + bounds.w / 2, y: cy };

  const hw = bounds.w / 2;
  const hh = bounds.h / 2;
  const sx = dx !== 0 ? hw / Math.abs(dx) : Infinity;
  const sy = dy !== 0 ? hh / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return { x: cx + dx * s, y: cy + dy * s };
};

export const ellipsePerimeter: PerimeterFn = (bounds, towards) => {
  const cx = bounds.x + bounds.w / 2;
  const cy = bounds.y + bounds.h / 2;
  const dx = towards.x - cx;
  const dy = towards.y - cy;
  if (dx === 0 && dy === 0) return { x: cx + bounds.w / 2, y: cy };
  const a = bounds.w / 2;
  const b = bounds.h / 2;
  const len = Math.hypot(dx / a, dy / b) || 1;
  return { x: cx + dx / len, y: cy + dy / len };
};

/** 局部坐标（0..w, 0..h）下的多边形顶点函数 */
export type VertexFn = (w: number, h: number, style: StyleDict) => XYPosition[];

/**
 * 通用多边形 perimeter：中心向 towards 发射线，取与轮廓最远的交点。
 * 取最远交点使凹轮廓（如 callout 尾巴）也能落在外边界上。
 */
export function polygonPerimeter(vertices: VertexFn): PerimeterFn {
  return (bounds, towards, style) => {
    const cx = bounds.x + bounds.w / 2;
    const cy = bounds.y + bounds.h / 2;
    let dx = towards.x - cx;
    let dy = towards.y - cy;
    if (dx === 0 && dy === 0) dx = 1;
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;

    const pts = vertices(bounds.w, bounds.h, style);
    let bestT = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % pts.length];
      const x1 = bounds.x + p1.x;
      const y1 = bounds.y + p1.y;
      const ex = bounds.x + p2.x - x1;
      const ey = bounds.y + p2.y - y1;
      // 解 c + t*d = p1 + u*e，t>=0，u∈[0,1]
      const denom = dx * ey - dy * ex;
      if (Math.abs(denom) < 1e-9) continue;
      const t = ((x1 - cx) * ey - (y1 - cy) * ex) / denom;
      const u = ex !== 0 ? (cx + t * dx - x1) / ex : (cy + t * dy - y1) / ey;
      if (t >= 0 && u >= -1e-6 && u <= 1 + 1e-6 && t > bestT) bestT = t;
    }
    if (!Number.isFinite(bestT) || bestT < 0) {
      return rectanglePerimeter(bounds, towards, style);
    }
    return { x: cx + dx * bestT, y: cy + dy * bestT };
  };
}

export const rhombusPerimeter: PerimeterFn = (bounds, towards) => {
  const cx = bounds.x + bounds.w / 2;
  const cy = bounds.y + bounds.h / 2;
  const dx = towards.x - cx;
  const dy = towards.y - cy;
  if (dx === 0 && dy === 0) return { x: cx + bounds.w / 2, y: cy };

  const hw = bounds.w / 2;
  const hh = bounds.h / 2;
  // 菱形边：|x|/hw + |y|/hh = 1
  const s = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh || 1);
  return {
    x: clamp(cx + dx * s, bounds.x, bounds.x + bounds.w),
    y: clamp(cy + dy * s, bounds.y, bounds.y + bounds.h),
  };
};
