import type { PortConstraint, StyleDict, TableCellData, TableData } from '../types';
import { Position } from '@xyflow/react';

export function emptyCell(text = ''): TableCellData {
  return { text };
}

export function createTableGrid(rows: number, cols: number, fill: string[][] = []): TableData {
  const r = Math.max(1, Math.floor(rows));
  const c = Math.max(1, Math.floor(cols));
  const cells: TableCellData[] = [];
  for (let i = 0; i < r; i++) {
    for (let j = 0; j < c; j++) {
      cells.push(emptyCell(fill[i]?.[j] ?? ''));
    }
  }
  return {
    rows: r,
    cols: c,
    colWidths: Array.from({ length: c }, () => 1 / c),
    rowHeights: undefined,
    cells,
  };
}

/** 默认 3×3 表格 */
export function defaultTableData(): TableData {
  return createTableGrid(3, 3, [
    ['A1', 'B1', 'C1'],
    ['A2', 'B2', 'C2'],
    ['A3', 'B3', 'C3'],
  ]);
}

/** ER 风格实体表：1 列，首行偏表头文案 */
export function defaultEntityTableData(): TableData {
  return createTableGrid(4, 1, [['主键 id'], ['name'], ['created_at'], ['updated_at']]);
}

export function tableStartSize(style: StyleDict): number {
  const raw = Number(style.startSize ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.round(raw);
}

/** 规范化行列 / 宽高比例 / 单元格数量 */
export function normalizeTable(
  raw: TableData | undefined,
  contentHeight: number,
): TableData {
  const rows = Math.max(1, Math.floor(raw?.rows ?? 1));
  const cols = Math.max(1, Math.floor(raw?.cols ?? 1));
  const need = rows * cols;
  const src = raw?.cells ?? [];
  const cells: TableCellData[] = [];
  for (let i = 0; i < need; i++) {
    const c = src[i];
    cells.push(c ? { text: String(c.text ?? ''), ...(c.style ? { style: { ...c.style } } : {}) } : emptyCell());
  }

  let colWidths = raw?.colWidths?.slice(0, cols);
  if (!colWidths || colWidths.length !== cols) {
    colWidths = Array.from({ length: cols }, () => 1 / cols);
  } else {
    const sum = colWidths.reduce((a, b) => a + (Number.isFinite(b) && b > 0 ? b : 0), 0);
    if (sum <= 0) {
      colWidths = Array.from({ length: cols }, () => 1 / cols);
    } else {
      colWidths = colWidths.map((w) => (Number.isFinite(w) && w > 0 ? w : 0) / sum);
      // 零宽列补最小份额
      const min = 0.04;
      let deficit = 0;
      colWidths = colWidths.map((w) => {
        if (w < min) {
          deficit += min - w;
          return min;
        }
        return w;
      });
      if (deficit > 0) {
        const flexible = colWidths.map((w, i) => (w > min ? i : -1)).filter((i) => i >= 0);
        const take = flexible.length ? deficit / flexible.length : 0;
        colWidths = colWidths.map((w, i) => (flexible.includes(i) ? Math.max(min, w - take) : w));
        const s2 = colWidths.reduce((a, b) => a + b, 0);
        colWidths = colWidths.map((w) => w / s2);
      }
    }
  }

  const bodyH = Math.max(rows * 16, contentHeight);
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

  return { rows, cols, colWidths, rowHeights, cells };
}

/** 整体高度变化时按比例缩放行高 */
export function scaleTableRowHeights(
  table: TableData,
  prevContentH: number,
  nextContentH: number,
): TableData {
  const normalized = normalizeTable(table, prevContentH);
  if (prevContentH <= 0 || nextContentH <= 0) {
    return normalizeTable(normalized, nextContentH);
  }
  const scale = nextContentH / prevContentH;
  return {
    ...normalized,
    rowHeights: (normalized.rowHeights ?? []).map((h) => Math.max(16, h * scale)),
  };
}

export function cellIndex(table: TableData, row: number, col: number): number {
  return row * table.cols + col;
}

/** 外框四向 + 每行左右中点 */
export function buildTablePorts(
  _w: number,
  h: number,
  style: StyleDict,
  table: TableData,
): PortConstraint[] {
  const start = tableStartSize(style);
  const contentH = Math.max(1, h - start);
  const t = normalizeTable(table, contentH);
  const ports: PortConstraint[] = [
    { id: 'n', x: 0.5, y: 0, side: Position.Top },
    { id: 'e', x: 1, y: 0.5, side: Position.Right },
    { id: 's', x: 0.5, y: 1, side: Position.Bottom },
    { id: 'w', x: 0, y: 0.5, side: Position.Left },
  ];

  let y = start;
  const heights = t.rowHeights ?? Array.from({ length: t.rows }, () => contentH / t.rows);
  for (let i = 0; i < t.rows; i++) {
    const rh = heights[i] ?? contentH / t.rows;
    const midY = (y + rh / 2) / h;
    ports.push({ id: `r${i}w`, x: 0, y: midY, side: Position.Left });
    ports.push({ id: `r${i}e`, x: 1, y: midY, side: Position.Right });
    y += rh;
  }
  return ports;
}
