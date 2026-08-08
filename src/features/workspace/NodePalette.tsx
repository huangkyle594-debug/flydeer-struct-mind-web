import { useMemo } from 'react';
import type { XYPosition } from '@xyflow/react';
import { useReactFlow } from '@xyflow/react';
import type { NodeTemplate } from '../../types';
import { getShape, listShapesByGroup } from '../../flow/shapes';
import { defaultEntityTableMeta } from '../../flow/tableUtils';
import { useWorkspaceStore } from '../../stores/workspaceStore';

export const NODE_DRAG_MIME = 'application/struct-mind-node-template';

const HIDDEN_PALETTE_SHAPES = new Set(['tableCell']);

/** 编辑模式下的左侧形状库：按注册表分组，拖拽或点击添加 */
export default function NodePalette() {
  const addNode = useWorkspaceStore((s) => s.addNode);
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
    return screenToFlowPosition({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    });
  }

  function handleTemplate(template: NodeTemplate, position?: XYPosition) {
    addNode(template, position ?? centerPosition());
  }

  return (
    <aside className="flex w-48 shrink-0 flex-col gap-2 border-r border-line bg-surface-1 p-3">
      <p className="font-mono text-[11px] uppercase tracking-wider text-fg-faint">形状库</p>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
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
        拖拽或点击添加；子图入口在节点详情中设置。
      </p>
    </aside>
  );
}

export type DragPayload = NodeTemplate;

function ShapeThumb({ name }: { name: string }) {
  const shape = getShape(name);
  const d = shape.path(16, 16, { ...shape.defaultStyle });
  return (
    <svg viewBox="0 0 16 16" className="size-5 shrink-0 text-fg-mute" fill="currentColor" opacity={0.55}>
      <path d={d} />
    </svg>
  );
}
