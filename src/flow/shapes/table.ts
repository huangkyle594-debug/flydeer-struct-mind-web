import { baseStyle } from './builtin';
import { FOUR_WAY, RECT_DENSE } from './ports';
import { rectanglePerimeter } from './perimeter';
import { registerShape } from './registry';
import { Position } from '@xyflow/react';
import type { PortConstraint } from '../../types';
import { defaultTableMeta, normalizeTableMeta } from '../tableUtils';
import { containerStartSize } from '../containerUtils';
import { startSizeParam } from './containerParams';

/** 表格外框四向 + 行级左右（按 startSize + 均分行高估） */
function tablePorts(w: number, h: number, style: Record<string, string | number | boolean>): PortConstraint[] {
  const start = containerStartSize(style);
  const meta = normalizeTableMeta(
    {
      rows: Number(style.tableRows ?? 3) || 3,
      cols: Number(style.tableCols ?? 3) || 3,
    },
    Math.max(1, h - start),
  );
  const ports: PortConstraint[] = [
    { id: 'n', x: 0.5, y: 0, side: Position.Top },
    { id: 'e', x: 1, y: 0.5, side: Position.Right },
    { id: 's', x: 0.5, y: 1, side: Position.Bottom },
    { id: 'w', x: 0, y: 0.5, side: Position.Left },
  ];
  const heights = meta.rowHeights ?? Array.from({ length: meta.rows }, () => (h - start) / meta.rows);
  let y = start;
  for (let i = 0; i < meta.rows; i++) {
    const rh = heights[i] ?? (h - start) / meta.rows;
    const midY = (y + rh / 2) / h;
    ports.push({ id: `r${i}w`, x: 0, y: midY, side: Position.Left });
    ports.push({ id: `r${i}e`, x: 1, y: midY, side: Position.Right });
    y += rh;
  }
  void w;
  return ports;
}

registerShape({
  name: 'table',
  group: '容器',
  title: '表格',
  aspect: 'variable',
  defaultSize: { w: 280, h: 180 },
  defaultStyle: {
    ...baseStyle,
    container: true,
    startSize: 28,
    fillColor: 'surface-1',
    align: 'center',
  },
  defaultTable: defaultTableMeta(),
  params: [startSizeParam],
  path: (w, h) => `M 0 0 H ${w} V ${h} H 0 Z`,
  ports: (w, h, style, ctx) => {
    const meta = ctx?.table ?? defaultTableMeta();
    return tablePorts(w, h, {
      ...style,
      tableRows: meta.rows,
      tableCols: meta.cols,
    });
  },
  perimeter: rectanglePerimeter,
});

registerShape({
  name: 'tableCell',
  group: '容器',
  title: '单元格',
  aspect: 'variable',
  defaultSize: { w: 80, h: 36 },
  defaultStyle: {
    ...baseStyle,
    fillColor: 'surface-2',
    strokeWidth: 1,
    align: 'left',
    verticalAlign: 'middle',
    spacingLeft: 6,
    spacingRight: 6,
    resizable: false,
    movable: false,
    connectable: true,
  },
  path: (w, h) => `M 0 0 H ${w} V ${h} H 0 Z`,
  ports: FOUR_WAY,
  perimeter: rectanglePerimeter,
});

/** 透明分组：无标题栏，虚线框，可拖入子节点 */
registerShape({
  name: 'group',
  group: '容器',
  title: '容器',
  aspect: 'variable',
  defaultSize: { w: 320, h: 220 },
  defaultStyle: {
    ...baseStyle,
    container: true,
    startSize: 0,
    fillColor: 'surface-1',
    strokeColor: 'line-strong',
    dashed: true,
    opacity: 90,
  },
  path: (w, h) => `M 0 0 H ${w} V ${h} H 0 Z`,
  ports: RECT_DENSE,
  perimeter: rectanglePerimeter,
});

/**
 * draw.io swimlane：带标题栏的容器。
 * 橙菱形拖拽柄调整 startSize；子节点手动摆放（childLayout 后续）。
 */
registerShape({
  name: 'swimlane',
  group: '容器',
  title: '泳道',
  aspect: 'variable',
  defaultSize: { w: 360, h: 280 },
  defaultStyle: {
    ...baseStyle,
    container: true,
    startSize: 30,
    childLayout: 'treeLayout',
    resizeParent: true,
    fillColor: 'surface-1',
    strokeColor: 'line-strong',
    align: 'center',
    bold: true,
    fontSize: 13,
  },
  params: [startSizeParam],
  path: (w, h) => `M 0 0 H ${w} V ${h} H 0 Z`,
  ports: RECT_DENSE,
  perimeter: rectanglePerimeter,
});
