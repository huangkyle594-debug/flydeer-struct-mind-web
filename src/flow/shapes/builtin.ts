import { clampArcSize } from '../arcSize';
import { styleNum } from './paramUtils';
import { CIRCLE_8, DIAMOND_8, RECT_DENSE, TRIANGLE_6 } from './ports';
import {
  ellipsePerimeter,
  polygonPerimeter,
  rectanglePerimeter,
  rhombusPerimeter,
} from './perimeter';
import { registerShape, type ShapeDef, type ShapeParamDef } from './registry';
import type { StyleDict } from '../../types';

function roundRectPath(w: number, h: number, r: number): string {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  return [
    `M ${radius} 0`,
    `H ${w - radius}`,
    `Q ${w} 0 ${w} ${radius}`,
    `V ${h - radius}`,
    `Q ${w} ${h} ${w - radius} ${h}`,
    `H ${radius}`,
    `Q 0 ${h} 0 ${h - radius}`,
    `V ${radius}`,
    `Q 0 0 ${radius} 0`,
    'Z',
  ].join(' ');
}

const baseStyle: StyleDict = {
  fillColor: 'surface-2',
  strokeColor: 'line-strong',
  strokeWidth: 1.5,
  fontSize: 13,
  fontColor: 'fg',
  align: 'center',
  verticalAlign: 'middle',
  spacingTop: 0,
  spacingRight: 0,
  spacingBottom: 0,
  spacingLeft: 0,
  opacity: 100,
  whiteSpace: 'wrap',
  overflow: 'hidden',
};

/** 圆角矩形：arcSize 通过控制点参数化（扩展几何范式的起点） */
const arcSizeParam: ShapeParamDef = {
  id: 'arcSize',
  key: 'arcSize',
  label: '圆角',
  cursor: 'ew-resize',
  position: (w, h, style) => ({
    x: clampArcSize(w, h, styleNum(style, 'arcSize', 10)),
    y: 0,
  }),
  fromPointer: ({ w, h, localX }) => ({
    arcSize: clampArcSize(w, h, Math.round(localX)),
  }),
  clampValue: (w, h, style) => ({
    arcSize: clampArcSize(w, h, styleNum(style, 'arcSize', 10)),
  }),
  formatValue: (style, w, h) => `${Math.round(clampArcSize(w, h, styleNum(style, 'arcSize', 10)))}px`,
};

const builtins: ShapeDef[] = [
  {
    name: 'rect',
    group: '通用',
    title: '矩形',
    aspect: 'variable',
    defaultSize: { w: 160, h: 80 },
    defaultStyle: { ...baseStyle },
    path: (w, h) => `M 0 0 H ${w} V ${h} H 0 Z`,
    ports: RECT_DENSE,
    perimeter: rectanglePerimeter,
  },
  {
    name: 'roundRect',
    group: '通用',
    title: '圆角矩形',
    aspect: 'variable',
    defaultSize: { w: 160, h: 80 },
    defaultStyle: { ...baseStyle, arcSize: 10 },
    path: (w, h, style) => {
      const r = clampArcSize(w, h, styleNum(style, 'arcSize', 10));
      return roundRectPath(w, h, r);
    },
    params: [arcSizeParam],
    ports: RECT_DENSE,
    perimeter: rectanglePerimeter,
  },
  {
    name: 'ellipse',
    group: '通用',
    title: '椭圆',
    aspect: 'variable',
    defaultSize: { w: 160, h: 90 },
    defaultStyle: { ...baseStyle },
    path: (w, h) => {
      const rx = w / 2;
      const ry = h / 2;
      return `M ${rx} 0 A ${rx} ${ry} 0 1 1 ${rx} ${h} A ${rx} ${ry} 0 1 1 ${rx} 0 Z`;
    },
    ports: CIRCLE_8,
    perimeter: ellipsePerimeter,
    labelArea: (w, h) => ({ x: w * 0.15, y: h * 0.2, w: w * 0.7, h: h * 0.6 }),
  },
  {
    name: 'circle',
    group: '通用',
    title: '圆形',
    aspect: 'fixed',
    defaultSize: { w: 100, h: 100 },
    defaultStyle: { ...baseStyle },
    path: (w, h) => {
      const r = Math.min(w, h) / 2;
      const cx = w / 2;
      const cy = h / 2;
      return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`;
    },
    ports: CIRCLE_8,
    perimeter: ellipsePerimeter,
    labelArea: (w, h) => ({ x: w * 0.2, y: h * 0.25, w: w * 0.6, h: h * 0.5 }),
  },
  {
    name: 'diamond',
    group: '流程',
    title: '菱形',
    aspect: 'variable',
    defaultSize: { w: 140, h: 90 },
    defaultStyle: { ...baseStyle },
    path: (w, h) => `M ${w / 2} 0 L ${w} ${h / 2} L ${w / 2} ${h} L 0 ${h / 2} Z`,
    ports: DIAMOND_8,
    perimeter: rhombusPerimeter,
    labelArea: (w, h) => ({ x: w * 0.25, y: h * 0.25, w: w * 0.5, h: h * 0.5 }),
  },
  {
    name: 'triangle',
    group: '流程',
    title: '三角形',
    aspect: 'variable',
    defaultSize: { w: 120, h: 100 },
    defaultStyle: { ...baseStyle },
    path: (w, h) => `M ${w / 2} 0 L ${w} ${h} L 0 ${h} Z`,
    ports: TRIANGLE_6,
    perimeter: polygonPerimeter((w, h) => [
      { x: w / 2, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ]),
    labelArea: (w, h) => ({ x: w * 0.25, y: h * 0.45, w: w * 0.5, h: h * 0.4 }),
  },
  {
    // RF 边必须挂 source/target 节点：悬空端点用隐形锚点占位，不是用户形状
    name: 'edgeAnchor',
    group: '通用',
    title: '连线锚点',
    aspect: 'fixed',
    defaultSize: { w: 12, h: 12 },
    defaultStyle: {
      fillColor: 'none',
      strokeColor: 'none',
      strokeWidth: 0,
      connectable: true,
      movable: false,
      resizable: false,
    },
    path: () => '',
    ports: [],
    perimeter: rectanglePerimeter,
  },
];

for (const def of builtins) registerShape(def);

export { builtins, baseStyle };
