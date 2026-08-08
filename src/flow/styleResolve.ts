import type { StyleDict } from '../types';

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

export function resolveColor(value: string | number | boolean | undefined, fallback: string): string {
  if (value === undefined || value === null || value === '') return fallback;
  const s = String(value);
  if (s === 'none') return 'transparent';
  if (COLOR_TOKENS[s]) return COLOR_TOKENS[s];
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s)) return s;
  return fallback;
}

export function readStyle(style: StyleDict) {
  const fillColor = resolveColor(style.fillColor, 'var(--color-surface-2)');
  const strokeColor = resolveColor(style.strokeColor, 'var(--color-line-strong)');
  const fontColor = resolveColor(style.fontColor, 'var(--color-fg)');
  const strokeWidth = Number(style.strokeWidth ?? 1.5);
  const dashed = Boolean(style.dashed);
  const dashPattern = String(style.dashPattern ?? '8 4');
  const opacity = Math.max(0, Math.min(100, Number(style.opacity ?? 100))) / 100;
  const fontSize = Number(style.fontSize ?? 13);
  const bold = Boolean(style.bold);
  const italic = Boolean(style.italic);
  const underline = Boolean(style.underline);
  const align = String(style.align ?? 'center');
  const verticalAlign = String(style.verticalAlign ?? 'middle');
  const spacing = Number(style.spacing ?? 8);
  const shadow = Boolean(style.shadow);
  const rotation = Number(style.rotation ?? 0);
  const resizable = style.resizable !== false;
  const connectable = style.connectable !== false;

  return {
    fillColor,
    strokeColor,
    fontColor,
    strokeWidth,
    dashed,
    dashPattern,
    opacity,
    fontSize,
    bold,
    italic,
    underline,
    align,
    verticalAlign,
    spacing,
    shadow,
    rotation,
    resizable,
    connectable,
  };
}
