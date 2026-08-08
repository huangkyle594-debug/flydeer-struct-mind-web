import type { StyleDict } from '../../types';
import { getShape, type ShapeDef, type ShapeParamDef } from './registry';

export function styleNum(style: StyleDict, key: string, fallback: number): number {
  const v = Number(style[key]);
  return Number.isFinite(v) ? v : fallback;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/** 合并形状全部 param 的钳制结果 */
export function clampShapeStyle(
  shape: ShapeDef,
  w: number,
  h: number,
  style: StyleDict,
): StyleDict {
  if (!shape.params?.length) return style;
  let next = style;
  let changed = false;
  const merged = { ...shape.defaultStyle, ...style };
  for (const param of shape.params) {
    if (!param.clampValue) continue;
    const patch = param.clampValue(w, h, merged);
    for (const [k, v] of Object.entries(patch)) {
      if (next[k] !== v) {
        if (!changed) {
          next = { ...next };
          changed = true;
        }
        next[k] = v;
        merged[k] = v;
      }
    }
  }
  return next;
}

export function shapeHasParams(shapeName: string | undefined | null): boolean {
  const shape = getShape(shapeName);
  return Boolean(shape.params?.length);
}

export function shapeHasParamKey(shapeName: string | undefined | null, key: string): boolean {
  const shape = getShape(shapeName);
  return Boolean(shape.params?.some((p: ShapeParamDef) => p.key === key));
}
