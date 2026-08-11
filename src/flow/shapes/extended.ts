import { createElement } from 'react';
import { Position } from '@xyflow/react';
import type { PortConstraint, StyleDict } from '../../types';
import { baseStyle } from './builtin';
import { clamp, styleNum } from './paramUtils';
import { CYLINDER_8 } from './ports';
import { polygonPerimeter, rectanglePerimeter } from './perimeter';
import { registerShape, type ShapeDef, type ShapeParamDef } from './registry';

function maxSkew(w: number): number {
  return Math.max(0, w * 0.45);
}

function clampSkew(w: number, skew: number): number {
  return clamp(Math.round(skew), 0, Math.floor(maxSkew(w)));
}

function maxCylinderSize(h: number): number {
  return Math.max(4, h / 2);
}

function clampCylinderSize(h: number, size: number): number {
  return clamp(Math.round(size), 4, Math.floor(maxCylinderSize(h)));
}

function maxStepSize(w: number): number {
  return Math.max(0, w / 2);
}

function clampStepSize(w: number, size: number): number {
  return clamp(Math.round(size), 0, Math.floor(maxStepSize(w)));
}

function maxCalloutSize(h: number): number {
  return Math.max(8, h * 0.55);
}

function clampCalloutSize(h: number, size: number): number {
  return clamp(Math.round(size), 8, Math.floor(maxCalloutSize(h)));
}

function clampRatio(v: number): number {
  return clamp(v, 0.02, 0.98);
}

function clampBodyY(v: number): number {
  return clamp(v, 0.2, 0.9);
}

/** 标注几何：基点 X 独立、Y 联动；尾尖仅控制 tip；兼容旧 size */
function readCalloutGeom(h: number, style: StyleDict) {
  const legacySize = style.base1y == null && style.base2y == null && style.size != null;
  let bodyY: number;
  if (legacySize) {
    const size = clampCalloutSize(h, styleNum(style, 'size', 28));
    bodyY = clampBodyY((h - size) / h);
  } else {
    // 两基点高度联动：优先 base1y，缺省时用 base2y
    const raw =
      style.base1y != null
        ? styleNum(style, 'base1y', 0.72)
        : styleNum(style, 'base2y', 0.72);
    bodyY = clampBodyY(raw);
  }
  const b1y = bodyY;
  const b2y = bodyY;

  let b1x = clampRatio(styleNum(style, 'base1', 0.22));
  let b2x = clampRatio(styleNum(style, 'base2', 0.48));
  if (b1x > b2x - 0.04) {
    const mid = (b1x + b2x) / 2;
    b1x = Math.max(0.02, mid - 0.02);
    b2x = Math.min(0.98, mid + 0.02);
  }

  const tipX = clampRatio(styleNum(style, 'dx', 0.35));
  const minTipY = Math.min(0.98, bodyY + 0.06);
  const tipY = clamp(styleNum(style, 'dy', 1), minTipY, 1);

  return { b1x, b1y, b2x, b2y, tipX, tipY, bodyY };
}

const parallelogramSkew: ShapeParamDef = {
  id: 'skew',
  key: 'skew',
  label: '倾斜',
  cursor: 'ew-resize',
  position: (w, h, style) => {
    const skew = clampSkew(w, styleNum(style, 'skew', 32));
    // 左斜边上约 25% 处
    return { x: skew * 0.75, y: h * 0.25 };
  },
  fromPointer: ({ w, localX }) => ({ skew: clampSkew(w, localX / 0.75) }),
  clampValue: (w, _h, style) => ({ skew: clampSkew(w, styleNum(style, 'skew', 32)) }),
  formatValue: (style, w) => `${clampSkew(w, styleNum(style, 'skew', 32))}px`,
};

const cylinderSize: ShapeParamDef = {
  id: 'size',
  key: 'size',
  label: '顶面',
  cursor: 'ns-resize',
  position: (_w, h, style) => ({
    x: 0,
    y: clampCylinderSize(h, styleNum(style, 'size', 16)),
  }),
  fromPointer: ({ h, localY }) => ({ size: clampCylinderSize(h, localY) }),
  clampValue: (_w, h, style) => ({ size: clampCylinderSize(h, styleNum(style, 'size', 16)) }),
  formatValue: (style, _w, h) => `${clampCylinderSize(h, styleNum(style, 'size', 16))}px`,
};

const stepSize: ShapeParamDef = {
  id: 'size',
  key: 'size',
  label: '缺口',
  cursor: 'ew-resize',
  position: (w, h, style) => ({
    x: clampStepSize(w, styleNum(style, 'size', 28)),
    y: h / 2,
  }),
  fromPointer: ({ w, localX }) => ({ size: clampStepSize(w, localX) }),
  clampValue: (w, _h, style) => ({ size: clampStepSize(w, styleNum(style, 'size', 28)) }),
  formatValue: (style, w) => `${clampStepSize(w, styleNum(style, 'size', 28))}px`,
};

const calloutBase1: ShapeParamDef = {
  id: 'base1',
  key: 'base1',
  label: '尾基点',
  cursor: 'move',
  position: (w, h, style) => {
    const g = readCalloutGeom(h, style);
    return { x: g.b1x * w, y: g.bodyY * h };
  },
  fromPointer: ({ w, h, style, localX, localY }) => {
    const g = readCalloutGeom(h, style);
    let b1 = clampRatio(localX / w);
    if (b1 > g.b2x - 0.04) b1 = g.b2x - 0.04;
    const bodyY = Math.round(clampBodyY(localY / h) * 1000) / 1000;
    return {
      base1: Math.round(b1 * 1000) / 1000,
      base1y: bodyY,
      base2y: bodyY,
    };
  },
  clampValue: (_w, h, style) => {
    const g = readCalloutGeom(h, style);
    return { base1: g.b1x, base1y: g.bodyY, base2y: g.bodyY };
  },
  formatValue: (style, _w, h) => {
    const g = readCalloutGeom(h, style);
    return `${Math.round(g.b1x * 100)}% · ${Math.round(g.bodyY * 100)}%`;
  },
};

const calloutBase2: ShapeParamDef = {
  id: 'base2',
  key: 'base2',
  label: '尾基点',
  cursor: 'move',
  position: (w, h, style) => {
    const g = readCalloutGeom(h, style);
    return { x: g.b2x * w, y: g.bodyY * h };
  },
  fromPointer: ({ w, h, style, localX, localY }) => {
    const g = readCalloutGeom(h, style);
    let b2 = clampRatio(localX / w);
    if (b2 < g.b1x + 0.04) b2 = g.b1x + 0.04;
    const bodyY = Math.round(clampBodyY(localY / h) * 1000) / 1000;
    return {
      base2: Math.round(b2 * 1000) / 1000,
      base1y: bodyY,
      base2y: bodyY,
    };
  },
  clampValue: (_w, h, style) => {
    const g = readCalloutGeom(h, style);
    return { base2: g.b2x, base1y: g.bodyY, base2y: g.bodyY };
  },
  formatValue: (style, _w, h) => {
    const g = readCalloutGeom(h, style);
    return `${Math.round(g.b2x * 100)}% · ${Math.round(g.bodyY * 100)}%`;
  },
};

const calloutTip: ShapeParamDef = {
  id: 'tip',
  key: 'dx',
  label: '尾尖',
  cursor: 'move',
  position: (w, h, style) => {
    const g = readCalloutGeom(h, style);
    return { x: g.tipX * w, y: g.tipY * h };
  },
  fromPointer: ({ w, h, style, localX, localY }) => {
    const g = readCalloutGeom(h, style);
    const minTipY = Math.min(0.98, g.bodyY + 0.06);
    return {
      dx: Math.round(clampRatio(localX / w) * 1000) / 1000,
      dy: Math.round(clamp(localY / h, minTipY, 1) * 1000) / 1000,
    };
  },
  clampValue: (_w, h, style) => {
    const g = readCalloutGeom(h, style);
    return { dx: g.tipX, dy: g.tipY };
  },
  formatValue: (style, _w, h) => {
    const g = readCalloutGeom(h, style);
    return `${Math.round(g.tipX * 100)}% · ${Math.round(g.tipY * 100)}%`;
  },
};

/** 标注连接点：顶 5 + 左右各 3（含主体底角）+ 尾尖；随几何动态 */
function calloutPorts(_w: number, h: number, style: StyleDict): PortConstraint[] {
  const g = readCalloutGeom(h, style);
  return [
    { id: 'n0', x: 0, y: 0, side: Position.Top },
    { id: 'n1', x: 0.25, y: 0, side: Position.Top },
    { id: 'n2', x: 0.5, y: 0, side: Position.Top },
    { id: 'n3', x: 0.75, y: 0, side: Position.Top },
    { id: 'n4', x: 1, y: 0, side: Position.Top },
    { id: 'e1', x: 1, y: g.b2y / 3, side: Position.Right },
    { id: 'e2', x: 1, y: (g.b2y * 2) / 3, side: Position.Right },
    { id: 'se', x: 1, y: g.b2y, side: Position.Bottom },
    { id: 'tip', x: g.tipX, y: g.tipY, side: Position.Bottom },
    { id: 'sw', x: 0, y: g.b1y, side: Position.Bottom },
    { id: 'w2', x: 0, y: (g.b1y * 2) / 3, side: Position.Left },
    { id: 'w1', x: 0, y: g.b1y / 3, side: Position.Left },
  ];
}

/** 平行四边形连接点：贴顶/底边与左右斜边，随 skew 移动 */
function parallelogramPorts(w: number, _h: number, style: StyleDict): PortConstraint[] {
  const skew = clampSkew(w, styleNum(style, 'skew', 32));
  const sk = w > 0 ? skew / w : 0;
  const span = 1 - sk;

  const left = (t: number) => ({ x: sk * (1 - t), y: t });
  const right = (t: number) => ({ x: 1 - sk * t, y: t });
  const l1 = left(0.25);
  const l2 = left(0.5);
  const l3 = left(0.75);
  const r1 = right(0.25);
  const r2 = right(0.5);
  const r3 = right(0.75);

  return [
    { id: 'n0', x: sk, y: 0, side: Position.Top },
    { id: 'n1', x: sk + span * 0.25, y: 0, side: Position.Top },
    { id: 'n2', x: sk + span * 0.5, y: 0, side: Position.Top },
    { id: 'n3', x: sk + span * 0.75, y: 0, side: Position.Top },
    { id: 'n4', x: 1, y: 0, side: Position.Top },
    { id: 'e1', x: r1.x, y: r1.y, side: Position.Right },
    { id: 'e2', x: r2.x, y: r2.y, side: Position.Right },
    { id: 'e3', x: r3.x, y: r3.y, side: Position.Right },
    { id: 's0', x: 0, y: 1, side: Position.Bottom },
    { id: 's1', x: span * 0.25, y: 1, side: Position.Bottom },
    { id: 's2', x: span * 0.5, y: 1, side: Position.Bottom },
    { id: 's3', x: span * 0.75, y: 1, side: Position.Bottom },
    { id: 's4', x: span, y: 1, side: Position.Bottom },
    { id: 'w1', x: l1.x, y: l1.y, side: Position.Left },
    { id: 'w2', x: l2.x, y: l2.y, side: Position.Left },
    { id: 'w3', x: l3.x, y: l3.y, side: Position.Left },
  ];
}

/**
 * 步骤连接点：贴六边形顶点/边中点。
 * 右侧不用斜边中点，改用顶/底水平边与斜边的转折点（随 size 移动）。
 */
function stepPorts(w: number, _h: number, style: StyleDict): PortConstraint[] {
  const s = clampStepSize(w, styleNum(style, 'size', 28));
  const r = w > 0 ? s / w : 0.18;
  const topMid = (1 - r) * 0.5;
  return [
    { id: 'nw', x: 0, y: 0, side: Position.Top },
    { id: 'n', x: topMid, y: 0, side: Position.Top },
    { id: 'ne', x: 1 - r, y: 0, side: Position.Top },
    { id: 'e', x: 1, y: 0.5, side: Position.Right },
    { id: 'se', x: 1 - r, y: 1, side: Position.Bottom },
    { id: 's', x: topMid, y: 1, side: Position.Bottom },
    { id: 'sw', x: 0, y: 1, side: Position.Bottom },
    { id: 'w', x: r, y: 0.5, side: Position.Left },
  ];
}

const extended: ShapeDef[] = [
  {
    name: 'parallelogram',
    group: '通用',
    title: '平行四边形',
    aspect: 'variable',
    defaultSize: { w: 160, h: 80 },
    defaultStyle: { ...baseStyle, skew: 32 },
    path: (w, h, style) => {
      const skew = clampSkew(w, styleNum(style, 'skew', 32));
      return `M ${skew} 0 L ${w} 0 L ${w - skew} ${h} L 0 ${h} Z`;
    },
    params: [parallelogramSkew],
    ports: parallelogramPorts,
    perimeter: polygonPerimeter((w, h, style) => {
      const skew = clampSkew(w, styleNum(style, 'skew', 32));
      return [
        { x: skew, y: 0 },
        { x: w, y: 0 },
        { x: w - skew, y: h },
        { x: 0, y: h },
      ];
    }),
    labelArea: (w, h) => ({ x: w * 0.18, y: h * 0.15, w: w * 0.64, h: h * 0.7 }),
  },
  {
    name: 'step',
    group: '流程',
    title: '步骤',
    aspect: 'variable',
    defaultSize: { w: 160, h: 80 },
    defaultStyle: { ...baseStyle, size: 28 },
    path: (w, h, style) => {
      const s = clampStepSize(w, styleNum(style, 'size', 28));
      return `M 0 0 L ${w - s} 0 L ${w} ${h / 2} L ${w - s} ${h} L 0 ${h} L ${s} ${h / 2} Z`;
    },
    params: [stepSize],
    ports: stepPorts,
    perimeter: polygonPerimeter((w, h, style) => {
      const s = clampStepSize(w, styleNum(style, 'size', 28));
      return [
        { x: 0, y: 0 },
        { x: w - s, y: 0 },
        { x: w, y: h / 2 },
        { x: w - s, y: h },
        { x: 0, y: h },
        { x: s, y: h / 2 },
      ];
    }),
    labelArea: (w, h) => ({ x: w * 0.2, y: h * 0.2, w: w * 0.55, h: h * 0.6 }),
  },
  {
    name: 'cylinder',
    group: '数据',
    title: '数据库',
    aspect: 'variable',
    defaultSize: { w: 120, h: 140 },
    defaultStyle: { ...baseStyle, size: 18 },
    path: (w, h, style) => {
      const ry = clampCylinderSize(h, styleNum(style, 'size', 18));
      const rx = w / 2;
      // 左立面 → 底弧 → 右立面 → 顶椭圆上半，闭合可填充轮廓
      return [
        `M 0 ${ry}`,
        `L 0 ${h - ry}`,
        `A ${rx} ${ry} 0 0 0 ${w} ${h - ry}`,
        `L ${w} ${ry}`,
        `A ${rx} ${ry} 0 0 0 0 ${ry}`,
        'Z',
      ].join(' ');
    },
    decor: (w, h, style) => {
      const ry = clampCylinderSize(h, styleNum(style, 'size', 18));
      const rx = w / 2;
      // 顶盖前缘（顶椭圆下半），与轮廓描边同色
      return createElement('path', {
        d: `M 0 ${ry} A ${rx} ${ry} 0 0 0 ${w} ${ry}`,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: styleNum(style, 'strokeWidth', 1.5),
        vectorEffect: 'non-scaling-stroke',
      });
    },
    params: [cylinderSize],
    ports: CYLINDER_8,
    perimeter: rectanglePerimeter,
    labelArea: (w, h) => ({ x: w * 0.12, y: h * 0.28, w: w * 0.76, h: h * 0.5 }),
  },
  {
    name: 'callout',
    group: '标注',
    title: '标注',
    aspect: 'variable',
    defaultSize: { w: 160, h: 110 },
    defaultStyle: {
      ...baseStyle,
      base1: 0.22,
      base1y: 0.72,
      base2: 0.48,
      base2y: 0.72,
      dx: 0.35,
      dy: 1,
    },
    path: (w, h, style) => {
      const g = readCalloutGeom(h, style);
      const b1x = g.b1x * w;
      const b1y = g.b1y * h;
      const b2x = g.b2x * w;
      const b2y = g.b2y * h;
      const tipX = g.tipX * w;
      const tipY = g.tipY * h;
      return [
        `M 0 0`,
        `H ${w}`,
        `V ${b2y}`,
        `H ${b2x}`,
        `L ${tipX} ${tipY}`,
        `L ${b1x} ${b1y}`,
        `H 0`,
        'Z',
      ].join(' ');
    },
    params: [calloutBase1, calloutBase2, calloutTip],
    ports: calloutPorts,
    perimeter: polygonPerimeter((w, h, style) => {
      const g = readCalloutGeom(h, style);
      return [
        { x: 0, y: 0 },
        { x: w, y: 0 },
        { x: w, y: g.b2y * h },
        { x: g.b2x * w, y: g.b2y * h },
        { x: g.tipX * w, y: g.tipY * h },
        { x: g.b1x * w, y: g.b1y * h },
        { x: 0, y: g.b1y * h },
      ];
    }),
    labelArea: (_w, h) => {
      // 用默认主体高度估标签区；运行时 style 由 path 消费
      return { x: 10, y: 8, w: _w - 20, h: Math.max(24, h * 0.5) };
    },
  },
];

for (const def of extended) registerShape(def);

export { extended };
