import type { ReactNode } from 'react';
import Select from '../../components/Select';
import { getShape } from '../../flow/shapes';
import { clampArcSize, maxArcSize, supportsArcSizeHandle } from '../../flow/arcSize';
import { GRADIENT_DIRECTIONS, type GradientDirection } from '../../flow/styleResolve';
import {
  EDGE_ARROW_OPTIONS,
  EDGE_CORNER_OPTIONS,
  EDGE_STROKE_STYLES,
  resolveEdgeStyle,
  type EdgeArrow,
  type EdgeCornerStyle,
  type EdgeStrokeStyle,
} from '../../flow/edgeStyle';
import { resolveSelectionCells, type StyleSelectionKind } from '../../flow/styleSchema';
import type { StyleDict } from '../../types';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import ColorSwatch from './ColorSwatch';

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

function NumField({
  label,
  value,
  onChange,
  step = 1,
  min,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  step?: number;
  min?: number;
}) {
  return (
    <label className="block min-w-0 flex-1">
      <span className="mb-1 block text-[11px] text-fg-mute">{label}</span>
      <input
        type="number"
        className={inputCls}
        value={value}
        step={step}
        min={min}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

/** 展示用：兼容边旧 opacity 0–1 */
function opacity100(v: unknown): number {
  const n = Number(v ?? 100);
  if (!Number.isFinite(n)) return 100;
  if (n > 0 && n <= 1) return Math.round(n * 100);
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * 统一样式面板：按选中 cell 种类显隐 section（vertex / edge / mixed）。
 * 写入一律 updateCellStyle。
 */
export default function FormatPanel() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const selectedNodeIds = useWorkspaceStore((s) => s.selectedNodeIds);
  const selectedEdgeIds = useWorkspaceStore((s) => s.selectedEdgeIds);
  const updateCellStyle = useWorkspaceStore((s) => s.updateCellStyle);
  const updateEdgeGeometry = useWorkspaceStore((s) => s.updateEdgeGeometry);

  const graph = activeGraphId ? graphs[activeGraphId] : null;
  const { kind, cells, ids } = resolveSelectionCells(
    graph?.cells,
    selectedNodeIds,
    selectedEdgeIds,
  );
  if (!kind || cells.length === 0) return null;

  const primary = cells[0];
  const style = primary.style;
  const patch = (p: StyleDict) => updateCellStyle(ids, p);

  const showVertex = kind === 'vertex';
  const showEdge = kind === 'edge';
  const showShared = kind === 'mixed' || kind === 'vertex' || kind === 'edge';

  const shapeName = String(style.shape ?? 'roundRect');
  const shape = getShape(shapeName);
  const w = primary.width ?? shape.defaultSize.w;
  const h = primary.height ?? shape.defaultSize.h;
  const maxR = maxArcSize(w, h);
  const arcSize = clampArcSize(w, h, Number(style.arcSize ?? shape.defaultStyle?.arcSize ?? 10));
  const showArc = showVertex && supportsArcSizeHandle(shapeName);

  const fillOn = style.fillColor !== 'none';
  const gradientOn = Boolean(style.gradient) && fillOn;
  const fillValue = fillOn ? (style.fillColor ?? 'surface-2') : 'surface-2';
  const gradientValue = style.gradientColor ?? 'surface-1';
  const gradientDir = (style.gradientDirection as GradientDirection | undefined) ?? 'radial';

  const edgeVisual = resolveEdgeStyle(style);
  const strokeOn = showEdge
    ? true
    : style.strokeColor !== 'none';
  const strokeValue = showEdge
    ? edgeVisual.strokeColor
    : strokeOn
      ? (style.strokeColor ?? 'line-strong')
      : 'line-strong';
  const strokeStyleKind: EdgeStrokeStyle = showEdge
    ? edgeVisual.strokeStyle
    : EDGE_STROKE_STYLES.some((s) => s.value === style.strokeStyle)
      ? (style.strokeStyle as EdgeStrokeStyle)
      : style.dashed
        ? 'dashed'
        : 'solid';

  const rfEdge = showEdge ? graph?.edges.find((e) => e.id === primary.id) : undefined;
  const hasWaypoints = (rfEdge?.data?.waypoints?.length ?? primary.waypoints?.length ?? 0) > 0;

  const kindLabel =
    kind === 'mixed'
      ? `已选 ${cells.length} 个（节点+连线）· 仅显示共有样式`
      : kind === 'edge'
        ? cells.length > 1
          ? `已选 ${cells.length} 条连线 · 修改将应用到全部`
          : null
        : cells.length > 1
          ? `已选 ${cells.length} 个节点 · 修改将应用到全部`
          : null;

  return (
    <div className="space-y-5 p-4">
      {kindLabel && (
        <p className="rounded-md border border-accent/30 bg-accent/5 px-2.5 py-2 text-[11px] leading-relaxed text-accent/90">
          {kindLabel}
        </p>
      )}

      {showVertex && (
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
                  patch({ arcSize: clampArcSize(w, h, Number(e.target.value)) })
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
                      patch({
                        fillColor:
                          style.fillColor && style.fillColor !== 'none'
                            ? style.fillColor
                            : 'surface-2',
                      });
                    } else {
                      patch({ fillColor: 'none', gradient: false });
                    }
                  }}
                />
                填充
              </label>
              <ColorSwatch
                value={fillValue}
                fallback="var(--color-surface-2)"
                disabled={!fillOn}
                onChange={(hex) => patch({ fillColor: hex })}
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
                      patch({
                        gradient: true,
                        gradientColor: style.gradientColor ?? 'surface-1',
                        gradientDirection: style.gradientDirection ?? 'radial',
                      });
                    } else {
                      patch({ gradient: false });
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
                onChange={(v) => patch({ gradientDirection: v as GradientDirection })}
                options={GRADIENT_DIRECTIONS.map((d) => ({
                  value: d.value,
                  label: d.label,
                }))}
              />
              <ColorSwatch
                value={gradientValue}
                fallback="var(--color-surface-1)"
                disabled={!gradientOn}
                onChange={(hex) => patch({ gradientColor: hex })}
              />
            </div>
          </div>
        </Section>
      )}

      {showShared && (
        <Section title={showEdge && !showVertex ? '线条' : '描边'}>
          {showEdge && (
            <>
              <div className="grid grid-cols-3 gap-1 rounded-md border border-line-strong bg-surface-1 p-1">
                {EDGE_CORNER_OPTIONS.map((opt) => {
                  const active = edgeVisual.edgeStyle === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`rounded px-1 py-1.5 text-xs font-medium ${
                        active ? 'bg-accent/20 text-accent' : 'text-fg-mute hover:text-fg'
                      }`}
                      onClick={() => patch({ edgeStyle: opt.value as EdgeCornerStyle })}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {hasWaypoints && (
                <button
                  type="button"
                  className="w-full rounded-md border border-line-strong px-2 py-1.5 text-xs text-fg-mute hover:border-accent/50 hover:text-fg"
                  onClick={() => {
                    for (const id of ids) updateEdgeGeometry(id, { waypoints: [] });
                  }}
                >
                  清除航点
                </button>
              )}
            </>
          )}

          <div className="flex items-center gap-2">
            {showVertex && (
              <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-fg">
                <input
                  type="checkbox"
                  checked={strokeOn}
                  onChange={(e) => {
                    if (e.target.checked) {
                      patch({
                        strokeColor:
                          style.strokeColor && style.strokeColor !== 'none'
                            ? style.strokeColor
                            : 'line-strong',
                      });
                    } else {
                      patch({ strokeColor: 'none' });
                    }
                  }}
                />
                线条
              </label>
            )}
            {!showVertex && <span className="shrink-0 text-xs text-fg-mute">颜色</span>}
            <ColorSwatch
              value={strokeValue}
              fallback={showEdge ? '#3a4c59' : 'var(--color-line-strong)'}
              disabled={showVertex && !strokeOn}
              onChange={(hex) => patch({ strokeColor: hex })}
            />
            {(showEdge || kind === 'mixed') && (
              <label className="ml-auto block w-20">
                <span className="mb-1 block text-[11px] text-fg-mute">线宽</span>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  className={inputCls}
                  value={
                    showEdge
                      ? edgeVisual.strokeWidth
                      : Number(style.strokeWidth ?? 1.5)
                  }
                  onChange={(e) =>
                    patch({ strokeWidth: Math.max(0.5, Number(e.target.value)) })
                  }
                />
              </label>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Select
              className="min-w-0 flex-1"
              disabled={showVertex && !strokeOn}
              aria-label="线型"
              value={strokeStyleKind}
              onChange={(next) => {
                const preset = EDGE_STROKE_STYLES.find((s) => s.value === next);
                patch({
                  strokeStyle: next,
                  dashed: next !== 'solid',
                  dashPattern: preset?.dash || '',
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
                    strokeLinecap={strokeStyleKind === 'dotted' ? 'round' : 'butt'}
                    strokeDasharray={
                      strokeStyleKind === 'solid'
                        ? undefined
                        : EDGE_STROKE_STYLES.find((s) => s.value === strokeStyleKind)?.dash ||
                          undefined
                    }
                  />
                </svg>
              }
              options={EDGE_STROKE_STYLES.map((s) => ({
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
                        strokeLinecap={s.value === 'dotted' ? 'round' : 'butt'}
                        strokeDasharray={s.dash || undefined}
                      />
                    </svg>
                    <span>{s.label}</span>
                  </span>
                ),
              }))}
            />
            {showVertex && kind !== 'mixed' && (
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
                    patch({ strokeWidth: Math.max(0, Number(e.target.value)) })
                  }
                  aria-label="线宽"
                />
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-fg-faint">
                  pt
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-xs text-fg-mute">不透明度</span>
              <input
                type="number"
                min={0}
                max={100}
                className={inputCls}
                value={opacity100(style.opacity)}
                onChange={(e) =>
                  patch({
                    opacity: Math.max(0, Math.min(100, Number(e.target.value))),
                  })
                }
              />
            </label>
            {showVertex && (
              <label className="flex items-end gap-2 pb-1.5 text-sm text-fg-mute">
                <input
                  type="checkbox"
                  checked={Boolean(style.shadow)}
                  onChange={(e) => patch({ shadow: e.target.checked })}
                />
                阴影
              </label>
            )}
          </div>

          {showEdge && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <label className="block min-w-0">
                  <span className="mb-1 block text-[11px] text-fg-mute">线始端</span>
                  <Select<EdgeArrow>
                    aria-label="线始端"
                    value={edgeVisual.startArrow}
                    onChange={(v) => patch({ startArrow: v })}
                    options={EDGE_ARROW_OPTIONS}
                  />
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-[11px] text-fg-mute">线末端</span>
                  <Select<EdgeArrow>
                    aria-label="线末端"
                    value={edgeVisual.endArrow}
                    onChange={(v) => patch({ endArrow: v })}
                    options={EDGE_ARROW_OPTIONS}
                  />
                </label>
              </div>
              <div>
                <p className="mb-1 text-[11px] text-fg-mute">线始端 · 大小 / 间距</p>
                <div className="flex gap-2">
                  <NumField
                    label="大小"
                    value={edgeVisual.startSize}
                    min={1}
                    onChange={(n) => patch({ startSize: Math.max(1, n) })}
                  />
                  <NumField
                    label="间距"
                    value={edgeVisual.startSpacing}
                    onChange={(n) => patch({ startSpacing: n })}
                  />
                </div>
              </div>
              <div>
                <p className="mb-1 text-[11px] text-fg-mute">线末端 · 大小 / 间距</p>
                <div className="flex gap-2">
                  <NumField
                    label="大小"
                    value={edgeVisual.endSize}
                    min={1}
                    onChange={(n) => patch({ endSize: Math.max(1, n) })}
                  />
                  <NumField
                    label="间距"
                    value={edgeVisual.endSpacing}
                    onChange={(n) => patch({ endSpacing: n })}
                  />
                </div>
              </div>
            </>
          )}
        </Section>
      )}

      {showVertex && (
        <Section title="能力">
          <label className="flex items-center gap-2 text-sm text-fg-mute">
            <input
              type="checkbox"
              checked={style.connectable !== false}
              onChange={(e) => patch({ connectable: e.target.checked })}
            />
            可连接
          </label>
          {shapeName !== 'tableCell' && (
            <label className="flex items-center gap-2 text-sm text-fg-mute">
              <input
                type="checkbox"
                disabled={
                  shapeName === 'table' || shapeName === 'group' || shapeName === 'swimlane'
                }
                checked={style.container === true}
                onChange={(e) => patch({ container: e.target.checked })}
              />
              容器
              {(shapeName === 'table' ||
                shapeName === 'group' ||
                shapeName === 'swimlane') && (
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
                onChange={(e) => patch({ startSize: Number(e.target.value) })}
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
                  onChange={(v) => patch({ childLayout: v })}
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
                    onChange={(e) => patch({ resizeParent: e.target.checked })}
                  />
                  随子树撑开容器
                </label>
              )}
            </>
          )}
        </Section>
      )}
    </div>
  );
}

/** @deprecated 使用 StyleSelectionKind from styleSchema */
export type FormatSelectionKind = StyleSelectionKind;
