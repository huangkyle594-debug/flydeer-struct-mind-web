import type { ReactNode } from 'react';
import type { PortConstraint, StyleDict } from '../../types';
import type { PerimeterFn, Rect } from './perimeter';

export type ShapeGroup = '通用' | '流程' | '容器' | '标注' | '数据';

export interface ShapeDef {
  name: string;
  group: ShapeGroup;
  title: string;
  aspect: 'variable' | 'fixed';
  defaultSize: { w: number; h: number };
  defaultStyle?: StyleDict;
  path: (w: number, h: number, style: StyleDict) => string;
  decor?: (w: number, h: number, style: StyleDict) => ReactNode;
  ports: PortConstraint[];
  perimeter: PerimeterFn;
  labelArea?: (w: number, h: number) => Rect;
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
