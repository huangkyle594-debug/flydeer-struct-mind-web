import type { StyleDict } from '../types';

/** 折角样式：锐利正交 / 圆角正交 / 贝塞尔曲线 */
export type EdgeCornerStyle = 'sharp' | 'rounded' | 'curved';

/** 线型（对齐节点 strokeStyle） */
export type EdgeStrokeStyle = 'solid' | 'dashed' | 'dotted' | 'longDashed';

/** 端点箭头（首期常用子集） */
export type EdgeArrow =
  | 'none'
  | 'classic'
  | 'block'
  | 'open'
  | 'oval'
  | 'diamond'
  | 'dash';

export interface ResolvedEdgeStyle {
  edgeStyle: EdgeCornerStyle;
  strokeColor: string;
  strokeWidth: number;
  strokeStyle: EdgeStrokeStyle;
  dashed: boolean;
  dashPattern: string;
  startArrow: EdgeArrow;
  endArrow: EdgeArrow;
  startSize: number;
  endSize: number;
  startSpacing: number;
  endSpacing: number;
  opacity: number;
}

export const DEFAULT_EDGE_STYLE: StyleDict = {
  edgeStyle: 'curved',
  strokeColor: '#3a4c59',
  strokeWidth: 1.5,
  strokeStyle: 'solid',
  startArrow: 'none',
  endArrow: 'classic',
  startSize: 6,
  endSize: 6,
  startSpacing: 0,
  endSpacing: 0,
  /** 与 vertex / draw.io 一致：0–100；resolve 时兼容旧 0–1 */
  opacity: 100,
};

export const EDGE_CORNER_OPTIONS: { value: EdgeCornerStyle; label: string }[] = [
  { value: 'sharp', label: '锐利' },
  { value: 'rounded', label: '圆角' },
  { value: 'curved', label: '曲线' },
];

/** 线型预设：写入 strokeStyle + dashed + dashPattern */
export const EDGE_STROKE_STYLES: {
  value: EdgeStrokeStyle;
  label: string;
  dash: string;
}[] = [
  { value: 'solid', label: '实线', dash: '' },
  { value: 'dashed', label: '虚线', dash: '8 4' },
  { value: 'dotted', label: '点线', dash: '2 4' },
  { value: 'longDashed', label: '长虚线', dash: '18 8' },
];

export const EDGE_ARROW_OPTIONS: { value: EdgeArrow; label: string }[] = [
  { value: 'none', label: '无' },
  { value: 'classic', label: '经典箭头' },
  { value: 'block', label: '块状箭头' },
  { value: 'open', label: '开放箭头' },
  { value: 'oval', label: '圆' },
  { value: 'diamond', label: '菱形' },
  { value: 'dash', label: '短横' },
];

function num(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function arrow(v: unknown, fallback: EdgeArrow): EdgeArrow {
  const s = String(v ?? fallback);
  if (EDGE_ARROW_OPTIONS.some((o) => o.value === s)) return s as EdgeArrow;
  return fallback;
}

function resolveStrokeStyleKind(s: StyleDict): EdgeStrokeStyle {
  const raw = String(s.strokeStyle ?? '');
  if (raw === 'dashed' || raw === 'dotted' || raw === 'longDashed' || raw === 'solid') {
    return raw;
  }
  if (s.dashed) {
    const pat = String(s.dashPattern ?? '');
    if (pat === '2 4' || pat.startsWith('1 ') || pat.startsWith('2 ')) return 'dotted';
    if (pat.startsWith('18') || pat.startsWith('16')) return 'longDashed';
    return 'dashed';
  }
  return 'solid';
}

/** 存储 0–100；旧数据 ≤1 视为 0–1 比例。返回 SVG 用 0–1 */
export function resolveOpacity01(v: unknown, fallback100 = 100): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return Math.min(1, Math.max(0, fallback100 / 100));
  if (n > 1) return Math.min(1, Math.max(0, n / 100));
  return Math.min(1, Math.max(0, n));
}

export function resolveEdgeStyle(style: StyleDict | undefined): ResolvedEdgeStyle {
  const s = { ...DEFAULT_EDGE_STYLE, ...style };
  const corner = String(s.edgeStyle ?? 'curved');
  const edgeStyle: EdgeCornerStyle =
    corner === 'sharp' || corner === 'rounded' || corner === 'curved' ? corner : 'curved';
  const strokeStyle = resolveStrokeStyleKind(s);
  const preset = EDGE_STROKE_STYLES.find((o) => o.value === strokeStyle);
  const dashed = strokeStyle !== 'solid';
  const dashPattern = dashed
    ? String(s.dashPattern || preset?.dash || '8 4')
    : '';
  return {
    edgeStyle,
    strokeColor: String(s.strokeColor ?? DEFAULT_EDGE_STYLE.strokeColor),
    strokeWidth: Math.max(0.5, num(s.strokeWidth, 1.5)),
    strokeStyle,
    dashed,
    dashPattern,
    startArrow: arrow(s.startArrow, 'none'),
    endArrow: arrow(s.endArrow, 'classic'),
    startSize: Math.max(1, num(s.startSize, 6)),
    endSize: Math.max(1, num(s.endSize, 6)),
    startSpacing: num(s.startSpacing, 0),
    endSpacing: num(s.endSpacing, 0),
    opacity: resolveOpacity01(s.opacity, 100),
  };
}
