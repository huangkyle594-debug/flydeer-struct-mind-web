import type { EdgeArrow } from './edgeStyle';

/** marker 视口固定 10×10，实际尺寸由 markerWidth/Height 控制 */
export function markerShape(
  kind: EdgeArrow,
  filled: boolean,
): { path: string; refX: number; refY: number; fill: boolean } | null {
  if (kind === 'none') return null;
  switch (kind) {
    case 'classic':
      return { path: 'M 0 0 L 10 5 L 0 10 z', refX: 10, refY: 5, fill: true };
    case 'block':
      return { path: 'M 0 1 L 10 5 L 0 9 z', refX: 10, refY: 5, fill: true };
    case 'open':
      return {
        path: 'M 1 1 L 9 5 L 1 9',
        refX: 9,
        refY: 5,
        fill: false,
      };
    case 'oval':
      return {
        path: 'M 5 0 A 5 5 0 1 1 5 10 A 5 5 0 1 1 5 0 z',
        refX: filled ? 5 : 10,
        refY: 5,
        fill: filled,
      };
    case 'diamond':
      return { path: 'M 5 0 L 10 5 L 5 10 L 0 5 z', refX: 10, refY: 5, fill: filled };
    case 'dash':
      return { path: 'M 7 0 L 7 10', refX: 7, refY: 5, fill: false };
    default:
      return null;
  }
}
