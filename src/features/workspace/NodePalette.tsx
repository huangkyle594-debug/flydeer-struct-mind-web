import { useMemo, useState } from 'react';
import type { XYPosition } from '@xyflow/react';
import { useReactFlow } from '@xyflow/react';
import type { NodeTemplate } from '../../types';
import { listShapesByGroup } from '../../flow/shapes';
import { useWorkspaceStore } from '../../stores/workspaceStore';

export const NODE_DRAG_MIME = 'application/struct-mind-node-template';

interface NodePaletteProps {
  /** 子图入口需要先选择链接目标，由父级弹窗处理 */
  onRequestGraphNode: (position: XYPosition) => void;
}

/** 编辑模式下的左侧形状库：按注册表分组，拖拽或点击添加 */
export default function NodePalette({ onRequestGraphNode }: NodePaletteProps) {
  const addNode = useWorkspaceStore((s) => s.addNode);
  const { screenToFlowPosition } = useReactFlow();
  const [query, setQuery] = useState('');
  const groups = useMemo(() => listShapesByGroup(), []);

  function centerPosition(): XYPosition {
    return screenToFlowPosition({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    });
  }

  function handleTemplate(template: NodeTemplate, position?: XYPosition) {
    addNode(template, position ?? centerPosition());
  }

  const filtered = groups
    .map((g) => ({
      ...g,
      shapes: g.shapes.filter(
        (s) =>
          !query ||
          s.title.includes(query) ||
          s.name.includes(query.toLowerCase()),
      ),
    }))
    .filter((g) => g.shapes.length > 0);

  return (
    <aside className="flex w-48 shrink-0 flex-col gap-2 border-r border-line bg-surface-1 p-3">
      <p className="font-mono text-[11px] uppercase tracking-wider text-fg-faint">形状库</p>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="搜索…"
        className="nokey w-full rounded-md border border-line-strong bg-surface-2 px-2 py-1.5 text-xs text-fg outline-none focus:border-accent"
      />

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
        <div>
          <p className="mb-1.5 text-[11px] text-fg-faint">子图入口</p>
          <button
            type="button"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(
                NODE_DRAG_MIME,
                JSON.stringify({ shape: 'roundRect', subgraph: true } satisfies DragPayload),
              );
              e.dataTransfer.effectAllowed = 'move';
            }}
            onClick={() => onRequestGraphNode(centerPosition())}
            title="拖拽到画布，或点击添加"
            className="w-full cursor-grab rounded-lg border border-accent/30 bg-accent/5 px-3 py-2.5 text-left transition-colors hover:bg-accent/10 active:cursor-grabbing"
          >
            <div className="text-sm font-medium text-fg">子图入口</div>
            <div className="mt-0.5 text-xs text-fg-faint">嵌套另一张图</div>
          </button>
        </div>

        {filtered.map(({ group, shapes }) => (
          <div key={group}>
            <p className="mb-1.5 text-[11px] text-fg-faint">{group}</p>
            <div className="flex flex-col gap-1.5">
              {shapes.map((shape) => {
                const template: NodeTemplate = {
                  shape: shape.name,
                  defaultStyle: shape.defaultStyle,
                  defaultSize: shape.defaultSize,
                  label: shape.title,
                };
                return (
                  <button
                    key={shape.name}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(NODE_DRAG_MIME, JSON.stringify(template));
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onClick={() => handleTemplate(template)}
                    title="拖拽到画布，或点击添加"
                    className="cursor-grab rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-left transition-colors hover:bg-surface-3 active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <ShapeThumb name={shape.name} />
                      <div>
                        <div className="text-sm font-medium text-fg">{shape.title}</div>
                        <div className="text-[11px] text-fg-faint">{shape.name}</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <p className="text-[11px] leading-relaxed text-fg-faint">
        拖拽或点击添加；端口在选中或连线时显示。
      </p>
    </aside>
  );
}

type DragPayload = NodeTemplate & { subgraph?: boolean };

function ShapeThumb({ name }: { name: string }) {
  const paths: Record<string, string> = {
    rect: 'M2 4h12v8H2z',
    roundRect: 'M4 4h8a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
    ellipse: 'M8 3.5a5.5 4.5 0 1 0 0 9 5.5 4.5 0 1 0 0-9z',
    circle: 'M8 3a5 5 0 1 0 0 10A5 5 0 1 0 8 3z',
    diamond: 'M8 2.5 13.5 8 8 13.5 2.5 8Z',
    hexagon: 'M5 3.5h6L13.5 8 11 12.5H5L2.5 8Z',
    parallelogram: 'M5 3.5h9L11 12.5H2Z',
    triangle: 'M8 3l5.5 10H2.5Z',
  };
  return (
    <svg viewBox="0 0 16 16" className="size-5 shrink-0 text-fg-mute" fill="currentColor" opacity={0.55}>
      <path d={paths[name] ?? paths.roundRect} />
    </svg>
  );
}

export type { DragPayload };
