import { FOUR_WAY } from './ports';
import { ellipsePerimeter, rectanglePerimeter, rhombusPerimeter } from './perimeter';
import { registerShape, type ShapeDef } from './registry';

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

const builtins: ShapeDef[] = [
  {
    name: 'rect',
    group: '通用',
    title: '矩形',
    aspect: 'variable',
    defaultSize: { w: 160, h: 80 },
    defaultStyle: { fillColor: 'surface-2', strokeColor: 'line-strong', arcSize: 0 },
    path: (w, h) => `M 0 0 H ${w} V ${h} H 0 Z`,
    ports: FOUR_WAY,
    perimeter: rectanglePerimeter,
  },
  {
    name: 'roundRect',
    group: '通用',
    title: '圆角矩形',
    aspect: 'variable',
    defaultSize: { w: 160, h: 80 },
    defaultStyle: { fillColor: 'surface-2', strokeColor: 'line-strong', arcSize: 10 },
    path: (w, h, style) => roundRectPath(w, h, Number(style.arcSize ?? 10)),
    ports: FOUR_WAY,
    perimeter: rectanglePerimeter,
  },
  {
    name: 'ellipse',
    group: '通用',
    title: '椭圆',
    aspect: 'variable',
    defaultSize: { w: 160, h: 90 },
    defaultStyle: { fillColor: 'surface-2', strokeColor: 'line-strong' },
    path: (w, h) => {
      const rx = w / 2;
      const ry = h / 2;
      return `M ${rx} 0 A ${rx} ${ry} 0 1 1 ${rx} ${h} A ${rx} ${ry} 0 1 1 ${rx} 0 Z`;
    },
    ports: FOUR_WAY,
    perimeter: ellipsePerimeter,
    labelArea: (w, h) => ({ x: w * 0.15, y: h * 0.2, w: w * 0.7, h: h * 0.6 }),
  },
  {
    name: 'circle',
    group: '通用',
    title: '圆形',
    aspect: 'fixed',
    defaultSize: { w: 100, h: 100 },
    defaultStyle: { fillColor: 'surface-2', strokeColor: 'line-strong' },
    path: (w, h) => {
      const r = Math.min(w, h) / 2;
      const cx = w / 2;
      const cy = h / 2;
      return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`;
    },
    ports: FOUR_WAY,
    perimeter: ellipsePerimeter,
    labelArea: (w, h) => ({ x: w * 0.2, y: h * 0.25, w: w * 0.6, h: h * 0.5 }),
  },
  {
    name: 'diamond',
    group: '流程',
    title: '判断',
    aspect: 'variable',
    defaultSize: { w: 140, h: 90 },
    defaultStyle: { fillColor: 'surface-2', strokeColor: 'line-strong' },
    path: (w, h) => `M ${w / 2} 0 L ${w} ${h / 2} L ${w / 2} ${h} L 0 ${h / 2} Z`,
    ports: FOUR_WAY,
    perimeter: rhombusPerimeter,
    labelArea: (w, h) => ({ x: w * 0.25, y: h * 0.25, w: w * 0.5, h: h * 0.5 }),
  },
  {
    name: 'hexagon',
    group: '流程',
    title: '六边形',
    aspect: 'variable',
    defaultSize: { w: 160, h: 80 },
    defaultStyle: { fillColor: 'surface-2', strokeColor: 'line-strong' },
    path: (w, h) => {
      const inset = Math.min(w * 0.2, 28);
      return `M ${inset} 0 H ${w - inset} L ${w} ${h / 2} L ${w - inset} ${h} H ${inset} L 0 ${h / 2} Z`;
    },
    ports: FOUR_WAY,
    perimeter: rectanglePerimeter,
  },
  {
    name: 'parallelogram',
    group: '流程',
    title: '平行四边形',
    aspect: 'variable',
    defaultSize: { w: 160, h: 80 },
    defaultStyle: { fillColor: 'surface-2', strokeColor: 'line-strong' },
    path: (w, h) => {
      const skew = Math.min(w * 0.2, 28);
      return `M ${skew} 0 H ${w} L ${w - skew} ${h} H 0 Z`;
    },
    ports: FOUR_WAY,
    perimeter: rectanglePerimeter,
  },
  {
    name: 'triangle',
    group: '流程',
    title: '三角形',
    aspect: 'variable',
    defaultSize: { w: 120, h: 100 },
    defaultStyle: { fillColor: 'surface-2', strokeColor: 'line-strong' },
    path: (w, h) => `M ${w / 2} 0 L ${w} ${h} L 0 ${h} Z`,
    ports: FOUR_WAY,
    perimeter: rectanglePerimeter,
    labelArea: (w, h) => ({ x: w * 0.25, y: h * 0.45, w: w * 0.5, h: h * 0.4 }),
  },
];

for (const def of builtins) registerShape(def);

export { builtins };
