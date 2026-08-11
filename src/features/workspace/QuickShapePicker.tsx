import { useEffect, useMemo, useRef, useState } from 'react';
import type { NodeTemplate } from '../../types';
import { getShape, listShapesByGroup } from '../../flow/shapes';

const RECENT_KEY = 'struct-mind.recent-shapes';
const RECENT_MAX = 6;
const DEFAULT_RECENT = ['roundRect', 'rect', 'ellipse', 'diamond'];
/** 容器/单元格不参与拖线快速建节点 */
const EXCLUDED = new Set(['table', 'tableCell', 'group', 'swimlane']);

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (raw) {
      const list = (JSON.parse(raw) as string[]).filter((s) => typeof s === 'string');
      if (list.length > 0) return list;
    }
  } catch {
    // 忽略损坏的存储
  }
  return DEFAULT_RECENT;
}

function saveRecent(name: string) {
  const next = [name, ...loadRecent().filter((s) => s !== name)].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // 存储不可用时静默
  }
}

function ShapeThumb({ name }: { name: string }) {
  const shape = getShape(name);
  const d = shape.path(20, 14, { ...shape.defaultStyle });
  return (
    <svg viewBox="-1 -1 22 16" className="h-4 w-6 shrink-0 text-fg-mute" fill="none" aria-hidden>
      <path d={d} stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

/** 拖线到空白松手后的快速建形面板：最近使用 + 全部形状 */
export default function QuickShapePicker({
  x,
  y,
  onPick,
  onClose,
}: {
  x: number;
  y: number;
  onPick: (template: NodeTemplate) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const recent = useMemo(() => loadRecent().filter((n) => !EXCLUDED.has(n)), []);
  const groups = useMemo(
    () =>
      listShapesByGroup()
        .map(({ group, shapes }) => ({
          group,
          shapes: shapes.filter((s) => !EXCLUDED.has(s.name)),
        }))
        .filter(({ shapes }) => shapes.length > 0),
    [],
  );

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  function pick(name: string) {
    const shape = getShape(name);
    saveRecent(name);
    onPick({
      shape: shape.name,
      defaultStyle: shape.defaultStyle,
      defaultSize: shape.defaultSize,
      label: '',
    });
  }

  return (
    <div
      ref={ref}
      className="absolute z-40 w-52 rounded-lg border border-line-strong bg-surface-2 p-2 shadow-xl shadow-black/40"
      style={{ left: x, top: y }}
    >
      <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-fg-faint">
        建节点并连线
      </p>
      <div className="grid grid-cols-3 gap-1">
        {recent.map((name) => {
          const shape = getShape(name);
          return (
            <button
              key={name}
              type="button"
              title={shape.title}
              onClick={() => pick(name)}
              className="flex flex-col items-center gap-1 rounded-md border border-line-strong bg-surface-1 px-1 py-1.5 hover:border-accent/50 hover:bg-surface-3"
            >
              <ShapeThumb name={name} />
              <span className="max-w-full truncate text-[10px] text-fg-mute">{shape.title}</span>
            </button>
          );
        })}
      </div>

      {expanded ? (
        <div className="mt-2 max-h-48 space-y-2 overflow-y-auto border-t border-line pt-2">
          {groups.map(({ group, shapes }) => (
            <div key={group}>
              <p className="mb-1 text-[10px] text-fg-faint">{group}</p>
              <div className="grid grid-cols-3 gap-1">
                {shapes.map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    title={s.title}
                    onClick={() => pick(s.name)}
                    className="flex flex-col items-center gap-1 rounded-md border border-line-strong bg-surface-1 px-1 py-1.5 hover:border-accent/50 hover:bg-surface-3"
                  >
                    <ShapeThumb name={s.name} />
                    <span className="max-w-full truncate text-[10px] text-fg-mute">{s.title}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="mt-1.5 w-full rounded-md px-2 py-1 text-center text-[11px] text-accent hover:bg-accent/10"
        >
          全部形状…
        </button>
      )}
    </div>
  );
}
