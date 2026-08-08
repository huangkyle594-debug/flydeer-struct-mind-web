import { shapeHasParamKey } from './shapes/paramUtils';

/** 圆角半径上限：短边一半 */
export function maxArcSize(w: number, h: number): number {
  return Math.max(0, Math.min(w, h) / 2);
}

/** 将 arcSize 限制在 [0, 短边/2] */
export function clampArcSize(w: number, h: number, r: number): number {
  if (!Number.isFinite(r)) return 0;
  return Math.max(0, Math.min(maxArcSize(w, h), r));
}

/** 形状是否支持圆角控制（roundRect 等带 arcSize 参数） */
export function supportsArcSizeHandle(shape: string | undefined): boolean {
  return shapeHasParamKey(shape, 'arcSize');
}
