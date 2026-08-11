import { useMemo } from 'react';
import type { XYPosition } from '@xyflow/react';
import { useReactFlow } from '@xyflow/react';
import type { NodeTemplate } from '../../types';
import { getShape, listShapesByGroup } from '../../flow/shapes';
import { defaultEntityTableMeta } from '../../flow/tableUtils';
import { useWorkspaceStore } from '../../stores/workspaceStore';

export const NODE_DRAG_MIME = 'application/struct-mind-node-template';
/** 独立连线：MindEdge（edge），不是形状 */
export const EDGE_DRAG_MIME = 'application/struct-mind-free-edge';

const HIDDEN_PALETTE_SHAPES = new Set(['tableCell', 'edgeAnchor']);

/** 编辑模式下的左侧形状库：按注册表分组，拖拽或点击添加 */
export default function NodePalette() {
  const addNode = useWorkspaceStore((s) => s.addNode);
  const addFreeEdge = useWorkspaceStore((s) => s.addFreeEdge);
  const { screenToFlowPosition } = useReactFlow();
  const groups = useMemo(
    () =>
      listShapesByGroup()
        .map(({ group, shapes }) => ({
          group,
          shapes: shapes.filter((s) => !HIDDEN_PALETTE_SHAPES.has(s.name)),
        }))
        .filter(({ shapes }) => shapes.length > 0),
    [],
  );

  function centerPosition(): XYPosition {
    const pane = document.querySelector('.react-flow') as HTMLElement | null;
    if (pane) {
      const r = pane.getBoundingClientRect();
      return screenToFlowPosition({
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
      });
    }
    return screenToFlowPosition({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    });
  }

  function handleTemplate(template: NodeTemplate, position?: XYPosition) {
    addNode(template, position ?? centerPosition());
  }

  function handleFreeEdge(position?: XYPosition) {
    addFreeEdge(position ?? centerPosition());
  }

  return (
    <aside className="flex w-48 shrink-0 flex-col gap-2 border-r border-line bg-surface-1 p-3">
      <p className="font-mono text-[11px] uppercase tracking-wider text-fg-faint">形状库</p>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
        <div>
          <p className="mb-1.5 text-[11px] text-fg-faint">连线</p>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(EDGE_DRAG_MIME, '1');
                e.dataTransfer.effectAllowed = 'move';
              }}
              onClick={() => handleFreeEdge()}
              title="拖拽到画布，或点击添加独立连线（MindEdge）；端点可挂到形状或留在空白"
              className="cursor-grab rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-left transition-colors hover:bg-surface-3 active:cursor-grabbing"
            >
              <div className="flex items-center gap-2">
                <EdgeThumb />
                <div>
                  <div className="text-sm font-medium text-fg">连线</div>
                  <div className="text-[11px] text-fg-faint">边 · 非形状</div>
                </div>
              </div>
            </button>
          </div>
        </div>

        {groups.map(({ group, shapes }) => (
          <div key={group}>
            <p className="mb-1.5 text-[11px] text-fg-faint">{group}</p>
            <div className="flex flex-col gap-1.5">
              {shapes.map((shape) => {
                const template: NodeTemplate = {
                  shape: shape.name,
                  defaultStyle: shape.defaultStyle,
                  defaultSize: shape.defaultSize,
                  label: shape.title,
                  ...(shape.defaultTable ? { table: shape.defaultTable } : {}),
                };
                const isPrimary = shape.name === 'roundRect';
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
                    title="拖拽到画布，或点击添加；形状创建后不可更改"
                    className={`cursor-grab rounded-lg border px-3 py-2 text-left transition-colors active:cursor-grabbing ${
                      isPrimary
                        ? 'border-accent/35 bg-accent/5 hover:bg-accent/10'
                        : 'border-line-strong bg-surface-2 hover:bg-surface-3'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <ShapeThumb name={shape.name} />
                      <div>
                        <div className="text-sm font-medium text-fg">{shape.title}</div>
                        <div className="text-[11px] text-fg-faint">
                          {shape.name === 'roundRect'
                            ? '文本框 · 可调圆角'
                            : shape.name === 'table'
                              ? '容器表 · 独立单元格'
                              : shape.name === 'group'
                                ? '虚线框 · 可嵌套'
                                : shape.name === 'swimlane'
                                  ? '标题栏 · 垂直树排布'
                                  : shape.aspect === 'fixed'
                                    ? '固定比例'
                                    : shape.name}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
              {group === '容器' && (
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    const template: NodeTemplate = {
                      shape: 'table',
                      defaultSize: { w: 200, h: 160 },
                      label: 'Entity',
                      table: defaultEntityTableMeta(),
                      defaultStyle: {
                        startSize: 28,
                        align: 'left',
                        fontSize: 12,
                      },
                    };
                    e.dataTransfer.setData(NODE_DRAG_MIME, JSON.stringify(template));
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onClick={() =>
                    handleTemplate({
                      shape: 'table',
                      defaultSize: { w: 200, h: 160 },
                      label: 'Entity',
                      table: defaultEntityTableMeta(),
                      defaultStyle: {
                        startSize: 28,
                        align: 'left',
                        fontSize: 12,
                      },
                    })
                  }
                  title="拖拽到画布，或点击添加"
                  className="cursor-grab rounded-lg border border-line-strong bg-surface-2 px-3 py-2 text-left transition-colors hover:bg-surface-3 active:cursor-grabbing"
                >
                  <div className="flex items-center gap-2">
                    <ShapeThumb name="table" />
                    <div>
                      <div className="text-sm font-medium text-fg">实体表</div>
                      <div className="text-[11px] text-fg-faint">单列 · ER 字段</div>
                    </div>
                  </div>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <p className="text-[11px] leading-relaxed text-fg-faint">
        形状是 vertex；「连线」是 edge（与 draw.io 一致）。端点可挂到形状或悬空。
      </p>
    </aside>
  );
}

export type DragPayload = NodeTemplate;

function EdgeThumb() {
  return (
    <svg viewBox="0 0 16 16" className="size-5 shrink-0 text-fg-mute" fill="none" aria-hidden>
      <path
        d="M2 8h9.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity={0.7}
      />
      <path
        d="M10.2 5.2 13.5 8l-3.3 2.8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.7}
      />
    </svg>
  );
}

function ShapeThumb({ name }: { name: string }) {
  const shape = getShape(name);
  const d = shape.path(16, 16, { ...shape.defaultStyle });
  return (
    <svg viewBox="0 0 16 16" className="size-5 shrink-0 text-fg-mute" fill="none" aria-hidden>
      <path d={d} stroke="currentColor" strokeWidth="1.2" fill="currentColor" fillOpacity={0.12} />
    </svg>
  );
}
