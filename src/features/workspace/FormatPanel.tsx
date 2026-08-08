import type { ReactNode } from 'react';
import Select from '../../components/Select';
import { getShape } from '../../flow/shapes';
import { clampArcSize, maxArcSize, supportsArcSizeHandle } from '../../flow/arcSize';
import { GRADIENT_DIRECTIONS, type GradientDirection } from '../../flow/styleResolve';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import ColorSwatch from './ColorSwatch';

type StrokeStyleKind = 'solid' | 'dashed' | 'longDashed';

const STROKE_STYLES: { value: StrokeStyleKind; label: string; dash: string }[] = [
  { value: 'solid', label: '实线', dash: '' },
  { value: 'dashed', label: '虚线', dash: '8 4' },
  { value: 'longDashed', label: '长虚线', dash: '18 8' },
];

const inputCls =
  'w-full rounded-md border border-line-strong bg-surface-1 px-2 py-1.5 text-sm text-fg outline-none focus:border-accent disabled:opacity-40';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <p className="font-mono text-[11px] uppercase tracking-wider text-fg-faint">{title}</p>
      {children}
    </section>
  );
}

function resolveStrokeStyle(style: {
  strokeStyle?: string | number | boolean;
  dashed?: string | number | boolean;
}): StrokeStyleKind {
  if (style.strokeStyle === 'dashed' || style.strokeStyle === 'longDashed') {
    return style.strokeStyle;
  }
  return style.dashed ? 'dashed' : 'solid';
}

/** 样式面板：改当前选中 cell 的 style / 几何；形状创建后不可切换 */
export default function FormatPanel() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const selectedNodeId = useWorkspaceStore((s) => s.selectedNodeId);
  const updateNodeStyle = useWorkspaceStore((s) => s.updateNodeStyle);

  const graph = activeGraphId ? graphs[activeGraphId] : null;
  const node = graph?.nodes.find((n) => n.id === selectedNodeId);
  if (!node) return null;

  const style = node.data.style;
  const shapeName = String(style.shape ?? 'roundRect');
  const shape = getShape(shapeName);
  const w = node.width ?? shape.defaultSize.w;
  const h = node.height ?? shape.defaultSize.h;
  const maxR = maxArcSize(w, h);
  const arcSize = clampArcSize(w, h, Number(style.arcSize ?? shape.defaultStyle?.arcSize ?? 10));
  const showArc = supportsArcSizeHandle(shapeName);

  const fillOn = style.fillColor !== 'none';
  const gradientOn = Boolean(style.gradient) && fillOn;
  const fillValue = fillOn ? (style.fillColor ?? 'surface-2') : 'surface-2';
  const gradientValue = style.gradientColor ?? 'surface-1';
  const gradientDir = (style.gradientDirection as GradientDirection | undefined) ?? 'radial';
  const strokeOn = style.strokeColor !== 'none';
  const strokeValue = strokeOn ? (style.strokeColor ?? 'line-strong') : 'line-strong';
  const strokeStyleKind = resolveStrokeStyle(style);

  return (
    <div className="space-y-5 p-4">
      <Section title="外观">
        {showArc && (
          <label className="block">
            <span className="mb-1 flex items-center justify-between text-xs text-fg-mute">
              <span>圆角</span>
              <span className="font-mono text-fg-faint">
                {Math.round(arcSize)} / {Math.floor(maxR)}
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0, Math.floor(maxR))}
              step={1}
              className="w-full accent-[var(--color-accent)]"
              value={Math.round(arcSize)}
              onChange={(e) =>
                updateNodeStyle(node.id, {
                  arcSize: clampArcSize(w, h, Number(e.target.value)),
                })
              }
            />
            <p className="mt-1 text-[11px] text-fg-faint">也可拖选中节点橙色菱形锚点调节</p>
          </label>
        )}

        <div className="space-y-2">
          <p className="text-xs text-fg-mute">填充</p>

          <div className="flex items-center gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-fg">
              <input
                type="checkbox"
                checked={fillOn}
                onChange={(e) => {
                  if (e.target.checked) {
                    updateNodeStyle(node.id, {
                      fillColor:
                        style.fillColor && style.fillColor !== 'none'
                          ? style.fillColor
                          : 'surface-2',
                    });
                  } else {
                    updateNodeStyle(node.id, { fillColor: 'none', gradient: false });
                  }
                }}
              />
              填充
            </label>
            <ColorSwatch
              value={fillValue}
              fallback="var(--color-surface-2)"
              disabled={!fillOn}
              onChange={(hex) => updateNodeStyle(node.id, { fillColor: hex })}
            />
          </div>

          <div className="flex items-center gap-2">
            <label
              className={`flex shrink-0 items-center gap-2 text-sm ${
                fillOn ? 'text-fg' : 'text-fg-faint'
              }`}
            >
              <input
                type="checkbox"
                disabled={!fillOn}
                checked={gradientOn}
                onChange={(e) => {
                  if (e.target.checked) {
                    updateNodeStyle(node.id, {
                      gradient: true,
                      gradientColor: style.gradientColor ?? 'surface-1',
                      gradientDirection: style.gradientDirection ?? 'radial',
                    });
                  } else {
                    updateNodeStyle(node.id, { gradient: false });
                  }
                }}
              />
              渐变
            </label>
            <Select
              className="min-w-0 flex-1"
              triggerClassName="py-1 text-xs"
              disabled={!gradientOn}
              aria-label="渐变方向"
              value={gradientDir}
              onChange={(v) =>
                updateNodeStyle(node.id, { gradientDirection: v as GradientDirection })
              }
              options={GRADIENT_DIRECTIONS.map((d) => ({
                value: d.value,
                label: d.label,
              }))}
            />
            <ColorSwatch
              value={gradientValue}
              fallback="var(--color-surface-1)"
              disabled={!gradientOn}
              onChange={(hex) => updateNodeStyle(node.id, { gradientColor: hex })}
            />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs text-fg-mute">线条</p>

          <div className="flex items-center gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-fg">
              <input
                type="checkbox"
                checked={strokeOn}
                onChange={(e) => {
                  if (e.target.checked) {
                    updateNodeStyle(node.id, {
                      strokeColor:
                        style.strokeColor && style.strokeColor !== 'none'
                          ? style.strokeColor
                          : 'line-strong',
                    });
                  } else {
                    updateNodeStyle(node.id, { strokeColor: 'none' });
                  }
                }}
              />
              线条
            </label>
            <ColorSwatch
              value={strokeValue}
              fallback="var(--color-line-strong)"
              disabled={!strokeOn}
              onChange={(hex) => updateNodeStyle(node.id, { strokeColor: hex })}
            />
          </div>

          <div className="flex items-center gap-2">
            <Select
              className="min-w-0 flex-1"
              disabled={!strokeOn}
              aria-label="线型"
              value={strokeStyleKind}
              onChange={(next) => {
                const preset = STROKE_STYLES.find((s) => s.value === next);
                updateNodeStyle(node.id, {
                  strokeStyle: next,
                  dashed: next !== 'solid',
                  dashPattern: preset?.dash || '8 4',
                });
              }}
              display={
                <svg
                  viewBox="0 0 120 12"
                  className="h-3 w-full text-fg-mute"
                  preserveAspectRatio="none"
                  aria-hidden
                >
                  <line
                    x1="0"
                    y1="6"
                    x2="120"
                    y2="6"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeDasharray={
                      strokeStyleKind === 'solid'
                        ? undefined
                        : strokeStyleKind === 'longDashed'
                          ? '18 8'
                          : '8 4'
                    }
                  />
                </svg>
              }
              options={STROKE_STYLES.map((s) => ({
                value: s.value,
                label: s.label,
                render: (
                  <span className="flex w-full items-center gap-2">
                    <svg viewBox="0 0 64 12" className="h-3 w-12 shrink-0 text-fg-mute" aria-hidden>
                      <line
                        x1="0"
                        y1="6"
                        x2="64"
                        y2="6"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeDasharray={s.dash || undefined}
                      />
                    </svg>
                    <span>{s.label}</span>
                  </span>
                ),
              }))}
            />
            <div className="relative w-20 shrink-0">
              <input
                type="number"
                min={0}
                max={12}
                step={0.5}
                disabled={!strokeOn}
                className={`${inputCls} pr-7`}
                value={Number(style.strokeWidth ?? 1.5)}
                onChange={(e) =>
                  updateNodeStyle(node.id, {
                    strokeWidth: Math.max(0, Number(e.target.value)),
                  })
                }
                aria-label="线宽"
              />
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-fg-faint">
                pt
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block text-xs text-fg-mute">不透明度</span>
            <input
              type="number"
              min={0}
              max={100}
              className={inputCls}
              value={Number(style.opacity ?? 100)}
              onChange={(e) =>
                updateNodeStyle(node.id, {
                  opacity: Math.max(0, Math.min(100, Number(e.target.value))),
                })
              }
            />
          </label>
          <label className="flex items-end gap-2 pb-1.5 text-sm text-fg-mute">
            <input
              type="checkbox"
              checked={Boolean(style.shadow)}
              onChange={(e) => updateNodeStyle(node.id, { shadow: e.target.checked })}
            />
            阴影
          </label>
        </div>
      </Section>

      <Section title="能力">
        <label className="flex items-center gap-2 text-sm text-fg-mute">
          <input
            type="checkbox"
            checked={style.connectable !== false}
            onChange={(e) => updateNodeStyle(node.id, { connectable: e.target.checked })}
          />
          可连接
        </label>
        {shapeName !== 'tableCell' && (
          <label className="flex items-center gap-2 text-sm text-fg-mute">
            <input
              type="checkbox"
              disabled={shapeName === 'table' || shapeName === 'group' || shapeName === 'swimlane'}
              checked={style.container === true}
              onChange={(e) => updateNodeStyle(node.id, { container: e.target.checked })}
            />
            容器
            {(shapeName === 'table' || shapeName === 'group' || shapeName === 'swimlane') && (
              <span className="text-[11px] text-fg-faint">（此形状固定）</span>
            )}
          </label>
        )}
        {style.container === true && (
          <label className="block">
            <span className="mb-1 flex items-center justify-between text-xs text-fg-mute">
              <span>标题栏高度</span>
              <span className="font-mono text-fg-faint">{Number(style.startSize ?? 0)}</span>
            </span>
            <input
              type="range"
              min={0}
              max={64}
              step={1}
              className="w-full accent-[var(--color-accent)]"
              value={Number(style.startSize ?? 0)}
              onChange={(e) =>
                updateNodeStyle(node.id, { startSize: Number(e.target.value) })
              }
            />
          </label>
        )}
        {style.container === true && shapeName !== 'table' && (
          <>
            <label className="block">
              <span className="mb-1 block text-xs text-fg-mute">子节点排布</span>
              <Select
                aria-label="子节点排布"
                value={String(style.childLayout ?? '')}
                onChange={(v) =>
                  updateNodeStyle(node.id, {
                    childLayout: v,
                  })
                }
                display={
                  String(style.childLayout) === 'treeLayout'
                    ? '垂直树'
                    : String(style.childLayout) === 'horizontalTree'
                      ? '水平树'
                      : '手动'
                }
                options={[
                  { value: '', label: '手动' },
                  { value: 'treeLayout', label: '垂直树' },
                  { value: 'horizontalTree', label: '水平树' },
                ]}
              />
            </label>
            {(String(style.childLayout) === 'treeLayout' ||
              String(style.childLayout) === 'horizontalTree') && (
              <label className="flex items-center gap-2 text-sm text-fg-mute">
                <input
                  type="checkbox"
                  checked={style.resizeParent !== false}
                  onChange={(e) =>
                    updateNodeStyle(node.id, { resizeParent: e.target.checked })
                  }
                />
                随子树撑开容器
              </label>
            )}
          </>
        )}
      </Section>
    </div>
  );
}
