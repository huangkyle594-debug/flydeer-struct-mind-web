import type { StyleDict, TableData } from '../types';
import type { MindNode } from '../types';
import { getShape } from './shapes';
import { containerStartSize, nodeSize } from './containerUtils';

export function createTableMeta(rows: number, cols: number): TableData {
  const r = Math.max(1, Math.floor(rows));
  const c = Math.max(1, Math.floor(cols));
  return {
    rows: r,
    cols: c,
    colWidths: Array.from({ length: c }, () => 1 / c),
    rowHeights: undefined,
  };
}

export function defaultTableMeta(): TableData {
  return createTableMeta(3, 3);
}

export function defaultEntityTableMeta(): TableData {
  return createTableMeta(4, 1);
}

export function normalizeTableMeta(raw: TableData | undefined, contentHeight: number): TableData {
  const rows = Math.max(1, Math.floor(raw?.rows ?? 1));
  const cols = Math.max(1, Math.floor(raw?.cols ?? 1));

  let colWidths = raw?.colWidths?.slice(0, cols);
  if (!colWidths || colWidths.length !== cols) {
    colWidths = Array.from({ length: cols }, () => 1 / cols);
  } else {
    const sum = colWidths.reduce((a, b) => a + (Number.isFinite(b) && b > 0 ? b : 0), 0) || 1;
    colWidths = colWidths.map((w) => (Number.isFinite(w) && w > 0 ? w : 0) / sum);
  }

  const bodyH = Math.max(rows * 20, contentHeight);
  let rowHeights = raw?.rowHeights?.slice(0, rows);
  if (!rowHeights || rowHeights.length !== rows) {
    const each = bodyH / rows;
    rowHeights = Array.from({ length: rows }, () => each);
  } else {
    rowHeights = rowHeights.map((h) => (Number.isFinite(h) && h > 8 ? h : 24));
    const sum = rowHeights.reduce((a, b) => a + b, 0);
    if (Math.abs(sum - bodyH) > 1 && sum > 0) {
      const scale = bodyH / sum;
      rowHeights = rowHeights.map((h) => Math.max(16, h * scale));
    }
  }

  return { rows, cols, colWidths, rowHeights };
}

export function scaleTableMetaHeights(
  table: TableData,
  prevContentH: number,
  nextContentH: number,
): TableData {
  const normalized = normalizeTableMeta(table, prevContentH);
  if (prevContentH <= 0 || nextContentH <= 0) {
    return normalizeTableMeta(normalized, nextContentH);
  }
  const scale = nextContentH / prevContentH;
  return {
    ...normalized,
    rowHeights: (normalized.rowHeights ?? []).map((h) => Math.max(16, h * scale)),
  };
}

export function isTableCellNode(node: MindNode): boolean {
  return String(node.data.style?.shape) === 'tableCell';
}

export function cellRow(style: StyleDict | undefined): number {
  const v = Number(style?.cellRow ?? 0);
  return Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

export function cellCol(style: StyleDict | undefined): number {
  const v = Number(style?.cellCol ?? 0);
  return Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

/** 按 table.meta 摆放并设定子单元格宽高（相对父坐标） */
export function layoutTableCells(tableNode: MindNode, cells: MindNode[]): MindNode[] {
  const start = containerStartSize(tableNode.data.style);
  const { w, h } = nodeSize(tableNode);
  const contentH = Math.max(1, h - start);
  const meta = normalizeTableMeta(tableNode.data.table, contentH);
  const colWidths = meta.colWidths!;
  const rowHeights = meta.rowHeights!;

  const colX: number[] = [];
  let x = 0;
  for (let c = 0; c < meta.cols; c++) {
    colX.push(x);
    x += colWidths[c]! * w;
  }
  const rowY: number[] = [];
  let y = start;
  for (let r = 0; r < meta.rows; r++) {
    rowY.push(y);
    y += rowHeights[r]!;
  }

  return cells.map((cell) => {
    const r = Math.min(meta.rows - 1, cellRow(cell.data.style));
    const c = Math.min(meta.cols - 1, cellCol(cell.data.style));
    const cw = Math.max(24, colWidths[c]! * w);
    const ch = Math.max(16, rowHeights[r]!);
    return {
      ...cell,
      parentId: tableNode.id,
      extent: 'parent' as const,
      position: { x: colX[c]!, y: rowY[r]! },
      width: cw,
      height: ch,
      initialWidth: cw,
      initialHeight: ch,
      style: { ...cell.style, width: cw, height: ch },
      data: {
        ...cell.data,
        style: {
          ...cell.data.style,
          shape: 'tableCell',
          cellRow: r,
          cellCol: c,
          resizable: false,
          rotatable: false,
          movable: false,
        },
      },
    };
  });
}

export function emptyTableCellLabel(row: number, col: number): string {
  const letter = String.fromCharCode(65 + (col % 26));
  return `${letter}${row + 1}`;
}

/** 读取表格下的单元格子节点 */
export function getTableCellChildren(nodes: MindNode[], tableId: string): MindNode[] {
  return nodes.filter((n) => n.parentId === tableId && isTableCellNode(n));
}

export function tableContentHeight(node: MindNode): number {
  const start = containerStartSize(node.data.style);
  const shape = getShape('table');
  const h = node.height ?? shape.defaultSize.h;
  return Math.max(1, h - start);
}
