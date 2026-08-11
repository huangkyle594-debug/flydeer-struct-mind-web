import type { ReactNode } from 'react';
import { getShape } from '../../flow/shapes';
import { useWorkspaceStore } from '../../stores/workspaceStore';

const inputCls =
  'w-full rounded-md border border-line-strong bg-surface-1 px-2 py-1.5 text-sm text-fg outline-none focus:border-accent disabled:opacity-40';

const btnCls =
  'rounded-md border border-line-strong bg-surface-1 px-2 py-1.5 text-xs text-fg-mute transition-colors hover:bg-surface-3 hover:text-fg disabled:pointer-events-none disabled:opacity-40';

function normalizeDeg(deg: number): number {
  const n = ((Math.round(deg) % 360) + 360) % 360;
  return n;
}

/** 角度输入：与尺寸/位置同款 number stepper（±1），聚焦全选避免前导 0 */
function AngleField({
  value,
  disabled,
  onCommit,
}: {
  value: number;
  disabled?: boolean;
  onCommit: (deg: number) => void;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-0.5">
      <input
        type="number"
        min={0}
        max={360}
        step={1}
        disabled={disabled}
        className={inputCls}
        value={value}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const next = Number(e.target.value);
          if (!Number.isFinite(next)) return;
          onCommit(next >= 360 ? 0 : normalizeDeg(next));
        }}
      />
      <span className="shrink-0 text-xs text-fg-faint">°</span>
    </div>
  );
}

function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2 border-b border-line pb-4 last:border-b-0 last:pb-0">
      <div className="text-xs font-medium text-fg-mute">{title}</div>
      {children}
    </section>
  );
}

/** 结构面板：层级、大小/位置、旋转、翻转 */
export default function StructurePanel({ editable }: { editable: boolean }) {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const selectedNodeId = useWorkspaceStore((s) => s.selectedNodeIds[0] ?? null);
  const updateNodeGeometry = useWorkspaceStore((s) => s.updateNodeGeometry);
  const updateNodeStyle = useWorkspaceStore((s) => s.updateNodeStyle);
  const reorderNode = useWorkspaceStore((s) => s.reorderNode);
  const insertTableRow = useWorkspaceStore((s) => s.insertTableRow);
  const insertTableCol = useWorkspaceStore((s) => s.insertTableCol);
  const removeTableRow = useWorkspaceStore((s) => s.removeTableRow);
  const removeTableCol = useWorkspaceStore((s) => s.removeTableCol);
  const reflowChildLayout = useWorkspaceStore((s) => s.reflowChildLayout);

  const graph = activeGraphId ? graphs[activeGraphId] : null;
  const node = graph?.nodes.find((n) => n.id === selectedNodeId);
  if (!node) return null;

  const shapeName = String(node.data.style?.shape ?? 'roundRect');
  const shape = getShape(shapeName);
  const style = node.data.style;
  const w = node.width ?? shape.defaultSize.w;
  const h = node.height ?? shape.defaultSize.h;
  const locked = Boolean(node.data.locked);
  const canEdit = editable && !locked;
  const sizeLocked = style.resizable === false;
  const positionLocked = style.movable === false;
  const canEditSize = canEdit && !sizeLocked;
  const canEditPosition = canEdit && !positionLocked;
  const constrain = style.aspect === 'fixed' || shape.aspect === 'fixed';
  const shapeLocksAspect = shape.aspect === 'fixed';
  const rotation = normalizeDeg(Number(style.rotation ?? 0));
  const flipH = Boolean(style.flipH);
  const flipV = Boolean(style.flipV);
  const ratio = h > 0 ? w / h : 1;
  const isTable = shapeName === 'table';
  const table = node.data.table;

  function setWidth(nextW: number) {
    const width = Math.max(40, nextW);
    if (constrain) {
      updateNodeGeometry(node!.id, {
        width,
        height: Math.max(32, Math.round(width / ratio)),
      });
    } else {
      updateNodeGeometry(node!.id, { width });
    }
  }

  function setHeight(nextH: number) {
    const height = Math.max(32, nextH);
    if (constrain) {
      updateNodeGeometry(node!.id, {
        height,
        width: Math.max(40, Math.round(height * ratio)),
      });
    } else {
      updateNodeGeometry(node!.id, { height });
    }
  }

  if (!editable) {
    return (
      <div className="space-y-3 p-4 text-sm">
        <dl className="space-y-2 font-mono text-[11px] text-fg-faint">
          <div className="flex justify-between gap-2">
            <dt>形状</dt>
            <dd className="text-fg-mute">{shape.title}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>尺寸</dt>
            <dd className="text-fg-mute">
              {Math.round(w)} × {Math.round(h)}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>位置</dt>
            <dd className="text-fg-mute">
              {Math.round(node.position.x)}, {Math.round(node.position.y)}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>旋转</dt>
            <dd className="text-fg-mute">{rotation}°</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>parent</dt>
            <dd className="truncate text-fg-mute" title={node.parentId ?? undefined}>
              {node.parentId ?? '—'}
            </dd>
          </div>
        </dl>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4">
      <Section title="图层">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={!canEdit}
            className={btnCls}
            onClick={() => reorderNode(node.id, 'front')}
          >
            移至最前
          </button>
          <button
            type="button"
            disabled={!canEdit}
            className={btnCls}
            onClick={() => reorderNode(node.id, 'back')}
          >
            移至最后
          </button>
          <button
            type="button"
            disabled={!canEdit}
            className={btnCls}
            onClick={() => reorderNode(node.id, 'up')}
          >
            上移一层
          </button>
          <button
            type="button"
            disabled={!canEdit}
            className={btnCls}
            onClick={() => reorderNode(node.id, 'down')}
          >
            下移一层
          </button>
        </div>
      </Section>

      <Section
        title={
          <span className="flex items-center justify-between gap-2">
            <span>尺寸</span>
            <span className="flex items-center gap-3 font-normal">
              <label className="flex items-center gap-1.5 text-fg-mute">
                <input
                  type="checkbox"
                  disabled={!canEditSize || shapeLocksAspect}
                  checked={constrain}
                  onChange={(e) =>
                    updateNodeStyle(node.id, {
                      aspect: e.target.checked ? 'fixed' : 'variable',
                    })
                  }
                />
                限制比例
                {shapeLocksAspect && (
                  <span className="text-fg-faint">（此形状固定）</span>
                )}
              </label>
              <label className="flex items-center gap-1.5 text-fg-mute">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={sizeLocked}
                  onChange={(e) =>
                    updateNodeStyle(node.id, { resizable: !e.target.checked })
                  }
                />
                锁定
              </label>
            </span>
          </span>
        }
      >
        <div className="flex items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="shrink-0 text-xs text-fg-faint">宽</span>
            <input
              type="number"
              min={40}
              max={2000}
              disabled={!canEditSize}
              className={inputCls}
              value={Math.round(w)}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (!Number.isFinite(next)) return;
                setWidth(next);
              }}
            />
          </label>
          <label className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="shrink-0 text-xs text-fg-faint">高</span>
            <input
              type="number"
              min={32}
              max={2000}
              disabled={!canEditSize}
              className={inputCls}
              value={Math.round(h)}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (!Number.isFinite(next)) return;
                setHeight(next);
              }}
            />
          </label>
        </div>
      </Section>

      <Section
        title={
          <span className="flex items-center justify-between gap-2">
            <span>位置</span>
            <label className="flex items-center gap-1.5 font-normal text-fg-mute">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={positionLocked}
                onChange={(e) =>
                  updateNodeStyle(node.id, { movable: !e.target.checked })
                }
              />
              锁定
            </label>
          </span>
        }
      >
        <div className="flex items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="shrink-0 text-xs text-fg-faint">左</span>
            <input
              type="number"
              disabled={!canEditPosition}
              className={inputCls}
              value={Math.round(node.position.x)}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (!Number.isFinite(next)) return;
                updateNodeGeometry(node.id, {
                  position: { ...node.position, x: next },
                });
              }}
            />
          </label>
          <label className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="shrink-0 text-xs text-fg-faint">上</span>
            <input
              type="number"
              disabled={!canEditPosition}
              className={inputCls}
              value={Math.round(node.position.y)}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (!Number.isFinite(next)) return;
                updateNodeGeometry(node.id, {
                  position: { ...node.position, y: next },
                });
              }}
            />
          </label>
        </div>
      </Section>

      {isTable && table && (
        <Section title="表格">
          <p className="font-mono text-[11px] text-fg-faint">
            {table.rows} 行 × {table.cols} 列
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!canEdit}
              className={btnCls}
              onClick={() => insertTableRow(node.id, table.rows)}
            >
              底部加行
            </button>
            <button
              type="button"
              disabled={!canEdit || table.rows <= 1}
              className={btnCls}
              onClick={() => removeTableRow(node.id, table.rows - 1)}
            >
              删末行
            </button>
            <button
              type="button"
              disabled={!canEdit}
              className={btnCls}
              onClick={() => insertTableCol(node.id, table.cols)}
            >
              右侧加列
            </button>
            <button
              type="button"
              disabled={!canEdit || table.cols <= 1}
              className={btnCls}
              onClick={() => removeTableCol(node.id, table.cols - 1)}
            >
              删末列
            </button>
          </div>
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
              disabled={!canEdit}
              className="w-full accent-[var(--color-accent)] disabled:opacity-40"
              value={Number(style.startSize ?? 0)}
              onChange={(e) =>
                updateNodeStyle(node.id, { startSize: Number(e.target.value) })
              }
            />
          </label>
        </Section>
      )}

      {!isTable && style.container === true && (
        <Section title="容器">
          <p className="font-mono text-[11px] text-fg-faint">
            可将节点拖入此区域；删除时可选级联或解除从属
          </p>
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
              disabled={!canEdit}
              className="w-full accent-[var(--color-accent)] disabled:opacity-40"
              value={Number(style.startSize ?? 0)}
              onChange={(e) =>
                updateNodeStyle(node.id, { startSize: Number(e.target.value) })
              }
            />
          </label>
          {(String(style.childLayout) === 'treeLayout' ||
            String(style.childLayout) === 'horizontalTree') && (
            <button
              type="button"
              disabled={!canEdit}
              className={btnCls}
              onClick={() => reflowChildLayout(node.id)}
            >
              重新排布子树
            </button>
          )}
        </Section>
      )}

      <Section title="旋转">
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-xs text-fg-mute">角度</span>
            <div className="w-24">
              <AngleField
                value={rotation}
                disabled={!canEdit}
                onCommit={(deg) => updateNodeStyle(node.id, { rotation: deg })}
              />
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={360}
            step={1}
            disabled={!canEdit}
            className="w-full accent-[var(--color-accent)] disabled:opacity-40"
            value={rotation}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (!Number.isFinite(next)) return;
              updateNodeStyle(node.id, {
                rotation: next >= 360 ? 0 : normalizeDeg(next),
              });
            }}
          />
        </div>
      </Section>

      <Section title="翻转">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={!canEdit}
            className={`${btnCls} ${flipH ? 'border-accent bg-accent/15 text-accent' : ''}`}
            onClick={() => updateNodeStyle(node.id, { flipH: !flipH })}
          >
            水平
          </button>
          <button
            type="button"
            disabled={!canEdit}
            className={`${btnCls} ${flipV ? 'border-accent bg-accent/15 text-accent' : ''}`}
            onClick={() => updateNodeStyle(node.id, { flipV: !flipV })}
          >
            垂直
          </button>
        </div>
      </Section>
    </div>
  );
}
