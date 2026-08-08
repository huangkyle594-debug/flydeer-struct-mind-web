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

/** 连线落点算法（第二期浮动连接使用；第一期先占位） */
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
