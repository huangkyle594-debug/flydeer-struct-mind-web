import type { ReactNode } from 'react';
import type { PortConstraint, StyleDict, TableData } from '../../types';
import type { PerimeterFn, Rect } from './perimeter';

export type ShapeGroup = '通用' | '流程' | '容器' | '标注' | '数据';

export type ShapePortsCtx = {
  table?: TableData;
};

export type ShapePortsFn = (
  w: number,
  h: number,
  style: StyleDict,
  ctx?: ShapePortsCtx,
) => PortConstraint[];

/** 扩展几何控制点：拖拽更新 style 中的形状参数 */
export interface ShapeParamDef {
  id: string;
  key: string;
  label?: string;
  cursor?: string;
  position: (w: number, h: number, style: StyleDict) => { x: number; y: number };
  fromPointer: (ctx: {
    w: number;
    h: number;
    style: StyleDict;
    localX: number;
    localY: number;
  }) => StyleDict;
  clampValue?: (w: number, h: number, style: StyleDict) => StyleDict;
  formatValue?: (style: StyleDict, w: number, h: number) => string;
}

export interface ShapeDef {
  name: string;
  group: ShapeGroup;
  title: string;
  aspect: 'variable' | 'fixed';
  defaultSize: { w: number; h: number };
  defaultStyle?: StyleDict;
  /** path 轮廓；table 等 DOM 形状可用矩形占位供缩略图 */
  path: (w: number, h: number, style: StyleDict) => string;
  decor?: (w: number, h: number, style: StyleDict) => ReactNode;
  params?: ShapeParamDef[];
  ports: PortConstraint[] | ShapePortsFn;
  /** DOM 复合渲染（如表格）；缺省走 SVG path */
  renderMode?: 'path' | 'dom';
  /** 形状默认表格数据 */
  defaultTable?: TableData;
  perimeter: PerimeterFn;
  labelArea?: (w: number, h: number) => Rect;
}

/** 解析形状端口（静态数组或动态函数） */
export function resolveShapePorts(
  shape: ShapeDef,
  w: number,
  h: number,
  style: StyleDict,
  ctx?: ShapePortsCtx,
): PortConstraint[] {
  return typeof shape.ports === 'function' ? shape.ports(w, h, style, ctx) : shape.ports;
}

const registry = new Map<string, ShapeDef>();

export function registerShape(def: ShapeDef) {
  registry.set(def.name, def);
}

export function getShape(name: string | undefined | null): ShapeDef {
  if (name && registry.has(name)) return registry.get(name)!;
  return registry.get('roundRect')!;
}

export function listShapes(): ShapeDef[] {
  return [...registry.values()];
}

export function listShapesByGroup(): { group: ShapeGroup; shapes: ShapeDef[] }[] {
  const order: ShapeGroup[] = ['通用', '流程', '容器', '标注', '数据'];
  const byGroup = new Map<ShapeGroup, ShapeDef[]>();
  for (const shape of registry.values()) {
    const list = byGroup.get(shape.group) ?? [];
    list.push(shape);
    byGroup.set(shape.group, list);
  }
  return order
    .filter((g) => byGroup.has(g))
    .map((group) => ({ group, shapes: byGroup.get(group)! }));
}
