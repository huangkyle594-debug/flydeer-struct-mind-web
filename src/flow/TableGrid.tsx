import {
  memo,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { StyleDict, TableData } from '../types';
import { resolveColor } from './styleResolve';
import {
  cellIndex,
  normalizeTable,
  tableStartSize,
} from './tableUtils';
import { useWorkspaceStore } from '../stores/workspaceStore';

type Props = {
  nodeId: string;
  width: number;
  height: number;
  label: string;
  style: StyleDict;
  table: TableData;
  selected: boolean;
  editable: boolean;
  locked: boolean;
  strokeColor: string;
  fillColor: string;
  fontColor: string;
  fontSize: number;
  strokeWidth: number;
};

/** 表格 DOM 网格：标题栏 + 单元格编辑 + 列宽拖拽 */
function TableGrid({
  nodeId,
  width,
  height,
  label,
  style,
  table: rawTable,
  selected,
  editable,
  locked,
  strokeColor,
  fillColor,
  fontColor,
  fontSize,
  strokeWidth,
}: Props) {
  const updateTableCell = useWorkspaceStore((s) => s.updateTableCell);
  const setTableColWidths = useWorkspaceStore((s) => s.setTableColWidths);
  const setTableRowHeights = useWorkspaceStore((s) => s.setTableRowHeights);
  const updateNodeData = useWorkspaceStore((s) => s.updateNodeData);

  const start = tableStartSize(style);
  const contentH = Math.max(1, height - start);
  const table = normalizeTable(rawTable, contentH);
  const canEdit = editable && !locked;

  const [active, setActive] = useState<{ row: number; col: number } | null>(null);
  const [editing, setEditing] = useState<{ row: number; col: number } | null>(null);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const colWidths = table.colWidths!;
  const rowHeights = table.rowHeights!;
  const align = String(style.align ?? 'left');
  const vAlign = String(style.verticalAlign ?? 'middle');

  function commitEdit() {
    if (!editing) return;
    updateTableCell(nodeId, editing.row, editing.col, draft);
    setEditing(null);
  }

  function onColDividerDown(col: number, e: ReactPointerEvent) {
    if (!canEdit || !selected) return;
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const left = colWidths[col];
    const right = colWidths[col + 1];
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);

    function onMove(ev: PointerEvent) {
      const dx = (ev.clientX - startX) / width;
      let nextL = left + dx;
      let nextR = right - dx;
      const min = 0.08;
      if (nextL < min) {
        nextR -= min - nextL;
        nextL = min;
      }
      if (nextR < min) {
        nextL -= min - nextR;
        nextR = min;
      }
      const next = [...colWidths];
      next[col] = nextL;
      next[col + 1] = nextR;
      setTableColWidths(nodeId, next);
    }
    function onUp(ev: PointerEvent) {
      el.releasePointerCapture(ev.pointerId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function onRowDividerDown(row: number, e: ReactPointerEvent) {
    if (!canEdit || !selected) return;
    e.stopPropagation();
    e.preventDefault();
    const startY = e.clientY;
    const startH = rowHeights[row];
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);

    function onMove(ev: PointerEvent) {
      const dy = ev.clientY - startY;
      const nextH = Math.max(16, startH + dy);
      const delta = nextH - startH;
      const nextHeights = [...rowHeights];
      nextHeights[row] = nextH;
      setTableRowHeights(nodeId, nextHeights, height + delta);
    }
    function onUp(ev: PointerEvent) {
      el.releasePointerCapture(ev.pointerId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  const gridStyle: CSSProperties = {
    display: 'grid',
    gridTemplateColumns: colWidths.map((f) => `${f * 100}%`).join(' '),
    gridTemplateRows: rowHeights.map((px) => `${px}px`).join(' '),
    width: '100%',
    height: contentH,
    position: 'relative',
  };

  return (
    <div
      className="absolute inset-0 flex flex-col overflow-hidden"
      style={{
        background: fillColor,
        border: `${strokeWidth}px solid ${selected ? 'var(--color-accent)' : strokeColor}`,
        borderRadius: 2,
        boxSizing: 'border-box',
        color: fontColor,
        fontSize,
      }}
    >
      {start > 0 && (
        <div
          className="flex shrink-0 cursor-grab items-center truncate px-2 font-medium active:cursor-grabbing"
          style={{
            height: start,
            borderBottom: `1px solid ${strokeColor}`,
            background: resolveColor(style.fillColor, fillColor),
            filter: 'brightness(1.08)',
          }}
          onDoubleClick={(e) => {
            if (!canEdit) return;
            e.stopPropagation();
            const next = window.prompt('标题', label);
            if (next != null) updateNodeData(nodeId, { label: next });
          }}
        >
          {label || '表格'}
        </div>
      )}

      <div style={gridStyle} className="min-h-0 flex-1">
        {Array.from({ length: table.rows }, (_, row) =>
          Array.from({ length: table.cols }, (_, col) => {
            const idx = cellIndex(table, row, col);
            const cell = table.cells[idx] ?? { text: '' };
            const isActive = active?.row === row && active?.col === col;
            const isEditing = editing?.row === row && editing?.col === col;
            const cellBg = cell.style?.fillColor
              ? resolveColor(cell.style.fillColor, 'transparent')
              : undefined;
            return (
              <div
                key={`${row}-${col}`}
                className="relative min-w-0 overflow-hidden"
                style={{
                  borderRight: col < table.cols - 1 ? `1px solid ${strokeColor}` : undefined,
                  borderBottom: row < table.rows - 1 ? `1px solid ${strokeColor}` : undefined,
                  background: cellBg,
                  display: 'flex',
                  alignItems:
                    vAlign === 'top' ? 'flex-start' : vAlign === 'bottom' ? 'flex-end' : 'center',
                  justifyContent:
                    align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center',
                  padding: '2px 6px',
                  outline: isActive && canEdit ? '1px solid var(--color-accent)' : undefined,
                  outlineOffset: -1,
                }}
                onClick={(e) => {
                  if (!canEdit) return;
                  e.stopPropagation();
                  setActive({ row, col });
                }}
                onDoubleClick={(e) => {
                  if (!canEdit) return;
                  e.stopPropagation();
                  setEditing({ row, col });
                  setDraft(cell.text);
                }}
              >
                {isEditing ? (
                  <input
                    ref={inputRef}
                    className="nodrag nopan w-full min-w-0 bg-transparent text-inherit outline-none"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={commitEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitEdit();
                      } else if (e.key === 'Escape') {
                        setEditing(null);
                      }
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <span className="min-w-0 truncate whitespace-pre-wrap break-words">{cell.text}</span>
                )}
              </div>
            );
          }),
        )}

        {canEdit &&
          selected &&
          colWidths.slice(0, -1).map((_, col) => {
            const left = colWidths.slice(0, col + 1).reduce((a, b) => a + b, 0) * width;
            return (
              <div
                key={`cd-${col}`}
                className="nodrag nopan absolute top-0 z-10 h-full w-1.5 -translate-x-1/2 cursor-col-resize hover:bg-accent/40"
                style={{ left }}
                onPointerDown={(e) => onColDividerDown(col, e)}
              />
            );
          })}

        {canEdit &&
          selected &&
          rowHeights.slice(0, -1).map((_, row) => {
            const top = rowHeights.slice(0, row + 1).reduce((a, b) => a + b, 0);
            return (
              <div
                key={`rd-${row}`}
                className="nodrag nopan absolute left-0 z-10 h-1.5 w-full -translate-y-1/2 cursor-row-resize hover:bg-accent/40"
                style={{ top }}
                onPointerDown={(e) => onRowDividerDown(row, e)}
              />
            );
          })}
      </div>
    </div>
  );
}

export default memo(TableGrid);
