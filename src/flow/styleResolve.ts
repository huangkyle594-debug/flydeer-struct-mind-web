import type { StyleDict } from '../types';
import { clampArcSize } from './arcSize';

/** 语义色 token → CSS 变量；十六进制原样；none → transparent */
const COLOR_TOKENS: Record<string, string> = {
  accent: 'var(--color-accent)',
  'accent-deep': 'var(--color-accent-deep)',
  'line-strong': 'var(--color-line-strong)',
  line: 'var(--color-line)',
  'surface-2': 'var(--color-surface-2)',
  'surface-3': 'var(--color-surface-3)',
  'surface-1': 'var(--color-surface-1)',
  fg: 'var(--color-fg)',
  'fg-mute': 'var(--color-fg-mute)',
  none: 'transparent',
};

/** 取色器回退用的近似 hex（仅 UI，不写入 style） */
export const TOKEN_HEX: Record<string, string> = {
  accent: '#22d3ee',
  'accent-deep': '#0891b2',
  'line-strong': '#2f3f4a',
  line: '#233039',
  'surface-2': '#182027',
  'surface-3': '#1f2a33',
  'surface-1': '#11181e',
  fg: '#e6edf3',
  'fg-mute': '#8b98a5',
};

export type GradientDirection = 'radial' | 'north' | 'south' | 'east' | 'west';

export const GRADIENT_DIRECTIONS: { value: GradientDirection; label: string }[] = [
  { value: 'radial', label: '径向' },
  { value: 'south', label: '向下' },
  { value: 'north', label: '向上' },
  { value: 'east', label: '向右' },
  { value: 'west', label: '向左' },
];

export function resolveColor(value: string | number | boolean | undefined, fallback: string): string {
  if (value === undefined || value === null || value === '') return fallback;
  const s = String(value);
  if (s === 'none') return 'transparent';
  if (COLOR_TOKENS[s]) return COLOR_TOKENS[s];
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s)) return s;
  return fallback;
}

/** 供 `<input type="color">` 使用的 hex */
export function toColorInputValue(value: string | number | boolean | undefined, fallback = '#182027'): string {
  const s = String(value ?? '');
  if (/^#([0-9a-fA-F]{6})$/.test(s)) return s;
  if (/^#([0-9a-fA-F]{3})$/.test(s)) {
    const [, r, g, b] = s;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  if (TOKEN_HEX[s]) return TOKEN_HEX[s];
  return fallback;
}

function parseGradientDirection(raw: unknown): GradientDirection {
  if (raw === 'radial' || raw === 'north' || raw === 'south' || raw === 'east' || raw === 'west') {
    return raw;
  }
  return 'radial';
}

/** 渲染白名单映射：只读已知 key，未知 key 忽略但不删 */
export function readStyle(style: StyleDict, size?: { w: number; h: number }) {
  const fillEnabled = style.fillColor !== 'none';
  const fillColor = fillEnabled
    ? resolveColor(style.fillColor, 'var(--color-surface-2)')
    : 'transparent';
  const strokeOn = style.strokeColor !== 'none';
  const strokeColor = strokeOn
    ? resolveColor(style.strokeColor, 'var(--color-line-strong)')
    : 'none';
  const fontColorOn = style.fontColor !== 'none';
  const fontColor = fontColorOn
    ? resolveColor(style.fontColor, 'var(--color-fg)')
    : 'var(--color-fg)';
  const labelBgOn = Boolean(style.labelBackgroundColor) && style.labelBackgroundColor !== 'none';
  const labelBackgroundColor = labelBgOn
    ? resolveColor(style.labelBackgroundColor, 'transparent')
    : 'transparent';
  const labelBorderOn = Boolean(style.labelBorderColor) && style.labelBorderColor !== 'none';
  const labelBorderColor = labelBorderOn
    ? resolveColor(style.labelBorderColor, 'var(--color-line-strong)')
    : 'transparent';
  const strokeWidth = strokeOn ? Number(style.strokeWidth ?? 1.5) : 0;
  const strokeStyle: 'solid' | 'dashed' | 'longDashed' =
    style.strokeStyle === 'dashed' || style.strokeStyle === 'longDashed'
      ? style.strokeStyle
      : style.dashed
        ? 'dashed'
        : 'solid';
  const dashed = strokeOn && strokeStyle !== 'solid';
  const dashPattern =
    strokeStyle === 'longDashed'
      ? String(style.dashPattern ?? '18 8')
      : strokeStyle === 'dashed'
        ? String(style.dashPattern ?? '8 4')
        : '';
  const opacity = Math.max(0, Math.min(100, Number(style.opacity ?? 100))) / 100;
  const fontSize = Number(style.fontSize ?? 13);
  const fontFamily = String(style.fontFamily ?? '');
  const bold = Boolean(style.bold);
  const italic = Boolean(style.italic);
  const underline = Boolean(style.underline);
  const align = String(style.align ?? 'center');
  const verticalAlign = String(style.verticalAlign ?? 'middle');
  const labelPosition = String(style.labelPosition ?? 'center');
  const textDirection =
    style.textDirection === 'horizontal' || style.textDirection === 'vertical'
      ? style.textDirection
      : 'auto';
  const textReverse = Boolean(style.textReverse);
  const spacing = Number(style.spacing ?? 0);
  const spacingTop = Number(style.spacingTop ?? 0);
  const spacingRight = Number(style.spacingRight ?? 0);
  const spacingBottom = Number(style.spacingBottom ?? 0);
  const spacingLeft = Number(style.spacingLeft ?? 0);
  const shadow = Boolean(style.shadow);
  const textShadow = Boolean(style.textShadow);
  const rotation = Number(style.rotation ?? 0);
  const flipH = Boolean(style.flipH);
  const flipV = Boolean(style.flipV);
  const aspectFixed = style.aspect === 'fixed';
  const resizable = style.resizable !== false;
  const connectable = style.connectable !== false;
  const movable = style.movable !== false;
  const whiteSpace = style.whiteSpace === 'nowrap' ? 'nowrap' : 'wrap';
  const overflow =
    style.overflow === 'visible' || style.overflow === 'ellipsis'
      ? style.overflow
      : 'hidden';
  const rawArc = Number(style.arcSize ?? 10);
  const arcSize = size
    ? clampArcSize(size.w, size.h, rawArc)
    : Math.max(0, rawArc);
  const gradient = Boolean(style.gradient) && fillEnabled;
  const gradientColor = resolveColor(style.gradientColor, 'var(--color-surface-1)');
  const gradientDirection = parseGradientDirection(style.gradientDirection);

  return {
    fillEnabled,
    fillColor,
    strokeOn,
    strokeColor,
    strokeStyle,
    fontColorOn,
    fontColor,
    labelBgOn,
    labelBackgroundColor,
    labelBorderOn,
    labelBorderColor,
    strokeWidth,
    dashed,
    dashPattern,
    opacity,
    fontSize,
    fontFamily,
    bold,
    italic,
    underline,
    align,
    verticalAlign,
    labelPosition,
    textDirection,
    textReverse,
    spacing,
    spacingTop,
    spacingRight,
    spacingBottom,
    spacingLeft,
    shadow,
    textShadow,
    rotation,
    flipH,
    flipV,
    aspectFixed,
    resizable,
    connectable,
    movable,
    whiteSpace,
    overflow,
    arcSize,
    gradient,
    gradientColor,
    gradientDirection,
  };
}
