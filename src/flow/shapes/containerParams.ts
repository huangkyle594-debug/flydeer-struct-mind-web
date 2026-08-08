import type { ShapeParamDef } from './registry';
import { clamp } from './paramUtils';

/** draw.io 风格：标题栏底部分隔线中央的橙菱形，拖拽改 startSize */
export const startSizeParam: ShapeParamDef = {
  id: 'startSize',
  key: 'startSize',
  label: '标题栏高度',
  cursor: 'ns-resize',
  position: (w, _h, style) => ({
    x: w / 2,
    y: Math.max(0, Number(style.startSize ?? 0)),
  }),
  fromPointer: ({ h, localY }) => ({
    startSize: Math.round(clamp(localY, 0, Math.max(0, h - 24))),
  }),
  clampValue: (_w, h, style) => ({
    startSize: Math.round(
      clamp(Number(style.startSize ?? 0), 0, Math.max(0, h - 24)),
    ),
  }),
  formatValue: (style) => `${Math.round(Number(style.startSize ?? 0))}px`,
};
