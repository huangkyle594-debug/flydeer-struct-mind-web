import type { XYPosition } from '@xyflow/react';
import type { MindCellData, MindNode, NodeTemplate, StyleDict, TableData } from '../types';
import { genId } from '../utils/id';
import { getShape } from './shapes';
import {
  createTableMeta,
  defaultEntityTableMeta,
  defaultTableMeta,
  emptyTableCellLabel,
  layoutTableCells,
  normalizeTableMeta,
  tableContentHeight,
} from './tableUtils';
import { containerStartSize } from './containerUtils';

export { defaultEntityTableMeta, defaultTableMeta };

/** 从模板生成节点（表格会附带单元格子节点） */
export function createNodesFromTemplate(
  template: NodeTemplate,
  position: XYPosition,
  parentId?: string,
): MindNode[] {
  const shape = getShape(template.shape);
  const size = template.defaultSize ?? shape.defaultSize;
  const style: StyleDict = {
    ...shape.defaultStyle,
    ...template.defaultStyle,
    shape: shape.name === 'tableCell' ? 'tableCell' : shape.name,
  };

  if (shape.name === 'table') {
    return createTableCluster(template, position, parentId);
  }

  // 调色板不直接创建裸单元格
  if (shape.name === 'tableCell') {
    style.shape = 'roundRect';
  }

  if (style.container === true || shape.defaultStyle?.container === true) {
    style.container = true;
  }

  const data: MindCellData = {
    label: template.label ?? shape.title,
    description: '',
    style,
    ...(template.subgraphId ? { subgraphId: template.subgraphId } : {}),
  };

  const node: MindNode = {
    id: genId('nod'),
    type: 'cell',
    position,
    width: size.w,
    height: size.h,
    initialWidth: size.w,
    initialHeight: size.h,
    style: { width: size.w, height: size.h },
    data,
    ...(parentId
      ? { parentId, extent: 'parent' as const }
      : {}),
  };
  return [node];
}

function createTableCluster(
  template: NodeTemplate,
  position: XYPosition,
  parentId?: string,
): MindNode[] {
  const shape = getShape('table');
  const size = template.defaultSize ?? shape.defaultSize;
  const style: StyleDict = {
    ...shape.defaultStyle,
    ...template.defaultStyle,
    shape: 'table',
    container: true,
  };
  const start = containerStartSize(style);
  const meta = normalizeTableMeta(
    template.table ?? shape.defaultTable ?? defaultTableMeta(),
    Math.max(1, size.h - start),
  );

  const tableId = genId('nod');
  const tableNode: MindNode = {
    id: tableId,
    type: 'cell',
    position,
    width: size.w,
    height: size.h,
    initialWidth: size.w,
    initialHeight: size.h,
    style: { width: size.w, height: size.h, overflow: 'visible' },
    data: {
      label: template.label ?? shape.title,
      description: '',
      style,
      table: meta,
    },
    ...(parentId ? { parentId, extent: 'parent' as const } : {}),
  };

  const cells: MindNode[] = [];
  for (let r = 0; r < meta.rows; r++) {
    for (let c = 0; c < meta.cols; c++) {
      const cellStyle: StyleDict = {
        ...getShape('tableCell').defaultStyle,
        shape: 'tableCell',
        cellRow: r,
        cellCol: c,
        resizable: false,
        movable: false,
      };
      cells.push({
        id: genId('nod'),
        type: 'cell',
        position: { x: 0, y: 0 },
        width: 80,
        height: 36,
        initialWidth: 80,
        initialHeight: 36,
        style: { width: 80, height: 36 },
        parentId: tableId,
        extent: 'parent',
        data: {
          label: emptyTableCellLabel(r, c),
          description: '',
          style: cellStyle,
        },
      });
    }
  }

  const laid = layoutTableCells(tableNode, cells);
  return [tableNode, ...laid];
}

export function reflowTable(nodes: MindNode[], tableId: string): MindNode[] {
  const table = nodes.find((n) => n.id === tableId);
  if (!table || String(table.data.style?.shape) !== 'table') return nodes;
  const meta = normalizeTableMeta(table.data.table, tableContentHeight(table));
  const nextTable: MindNode = {
    ...table,
    data: { ...table.data, table: meta, style: { ...table.data.style, container: true } },
  };
  const cells = nodes.filter(
    (n) => n.parentId === tableId && String(n.data.style?.shape) === 'tableCell',
  );
  const laid = layoutTableCells(nextTable, cells);
  const laidIds = new Set(laid.map((c) => c.id));
  return nodes.map((n) => {
    if (n.id === tableId) return nextTable;
    if (laidIds.has(n.id)) return laid.find((c) => c.id === n.id)!;
    return n;
  });
}

export function buildInsertedRowCells(
  table: MindNode,
  meta: TableData,
  row: number,
): MindNode[] {
  const cells: MindNode[] = [];
  for (let c = 0; c < meta.cols; c++) {
    cells.push({
      id: genId('nod'),
      type: 'cell',
      position: { x: 0, y: 0 },
      width: 80,
      height: 36,
      initialWidth: 80,
      initialHeight: 36,
      style: { width: 80, height: 36 },
      parentId: table.id,
      extent: 'parent',
      data: {
        label: '',
        description: '',
        style: {
          ...getShape('tableCell').defaultStyle,
          shape: 'tableCell',
          cellRow: row,
          cellCol: c,
          resizable: false,
          movable: false,
        },
      },
    });
  }
  return cells;
}

export function buildInsertedColCells(
  table: MindNode,
  meta: TableData,
  col: number,
): MindNode[] {
  const cells: MindNode[] = [];
  for (let r = 0; r < meta.rows; r++) {
    cells.push({
      id: genId('nod'),
      type: 'cell',
      position: { x: 0, y: 0 },
      width: 80,
      height: 36,
      initialWidth: 80,
      initialHeight: 36,
      style: { width: 80, height: 36 },
      parentId: table.id,
      extent: 'parent',
      data: {
        label: '',
        description: '',
        style: {
          ...getShape('tableCell').defaultStyle,
          shape: 'tableCell',
          cellRow: r,
          cellCol: col,
          resizable: false,
          movable: false,
        },
      },
    });
  }
  return cells;
}

export { createTableMeta };
