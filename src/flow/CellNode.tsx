import { Fragment, memo, type MouseEvent } from 'react';
import {
  Handle,
  NodeResizer,
  useConnection,
  type NodeProps,
} from '@xyflow/react';
import type { MindCell, NodeRef } from '../types';
import { getShape } from './shapes';
import { readStyle } from './styleResolve';
import { useWorkspaceStore } from '../stores/workspaceStore';
import { hrefHostname, isSafeHref } from '../utils/url';

function RefBadge({
  refValue,
  browse,
  onActivate,
}: {
  refValue: NodeRef;
  browse: boolean;
  onActivate: (e: MouseEvent) => void;
}) {
  const isUrl = refValue.kind === 'url';
  const tip =
    refValue.kind === 'url'
      ? isSafeHref(refValue.href)
        ? hrefHostname(refValue.href) || refValue.labelSnapshot || refValue.href
        : '不安全的链接'
      : refValue.labelSnapshot || '跳转节点';

  return (
    <button
      type="button"
      title={tip}
      onClick={onActivate}
      className={`absolute -right-1.5 -top-1.5 z-20 flex size-5 items-center justify-center rounded-full border border-line-strong bg-surface-3 text-[10px] shadow-sm ${
        isUrl ? 'text-accent' : 'text-fg-mute'
      } ${browse ? 'cursor-pointer hover:bg-accent/20 hover:text-accent' : 'cursor-pointer hover:bg-surface-2'}`}
      aria-label={isUrl ? '打开外部链接' : '跳转到指向节点'}
    >
      {isUrl ? (
        <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.4">
          <path d="M5 3H3.5A1.5 1.5 0 0 0 2 4.5v4A1.5 1.5 0 0 0 3.5 10h4A1.5 1.5 0 0 0 9 8.5V7" />
          <path d="M7 2h3v3M10 2 6 6" />
        </svg>
      ) : (
        <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.4">
          <circle cx="4" cy="4" r="1.5" />
          <circle cx="9" cy="8" r="1.5" />
          <path d="M5.2 4.8 7.8 7.2" />
        </svg>
      )}
    </button>
  );
}

export default memo(function CellNode({
  data,
  selected,
  width,
  height,
  isConnectable,
}: NodeProps<MindCell>) {
  const mode = useWorkspaceStore((s) => s.mode);
  const followRef = useWorkspaceStore((s) => s.followRef);
  const graphs = useWorkspaceStore((s) => s.graphs);
  const connectionInProgress = useConnection((c) => c.inProgress);

  const shape = getShape(String(data.style?.shape ?? 'roundRect'));
  const w = width ?? shape.defaultSize.w;
  const h = height ?? shape.defaultSize.h;
  const style = { ...shape.defaultStyle, ...data.style };
  const visual = readStyle(style);
  const ports = data.ports ?? shape.ports;
  const browse = mode === 'browse';
  const editable = mode === 'edit';
  const showPorts = editable && (selected || connectionInProgress) && visual.connectable;
  const labelArea = shape.labelArea?.(w, h);
  const subgraph = data.subgraphId ? graphs[data.subgraphId] : undefined;
  const locked = Boolean(data.locked);

  const d = shape.path(w, h, style);

  function onRefClick(e: MouseEvent) {
    e.stopPropagation();
    if (!data.ref) return;
    // 浏览模式直接触发；编辑模式需 Cmd/Ctrl
    if (editable && !(e.metaKey || e.ctrlKey)) return;
    void followRef(data.ref);
  }

  return (
    <>
      {editable && visual.resizable && !locked && (
        <NodeResizer
          minWidth={40}
          minHeight={32}
          isVisible={selected}
          keepAspectRatio={shape.aspect === 'fixed' || style.aspect === 'fixed'}
          lineClassName="!border-accent/50"
          handleClassName="!size-2 !rounded-sm !border-accent !bg-surface-3"
        />
      )}

      <div
        className="relative"
        style={{
          width: w,
          height: h,
          opacity: visual.opacity,
          transform: visual.rotation ? `rotate(${visual.rotation}deg)` : undefined,
        }}
      >
        <svg
          width={w}
          height={h}
          className="absolute inset-0 overflow-visible"
          style={{ filter: visual.shadow ? 'drop-shadow(0 2px 4px rgba(0,0,0,.35))' : undefined }}
        >
          <path
            d={d}
            fill={visual.fillColor}
            stroke={
              data.subgraphId
                ? 'var(--color-accent)'
                : selected
                  ? 'var(--color-accent)'
                  : visual.strokeColor
            }
            strokeWidth={data.subgraphId ? Math.max(visual.strokeWidth, 1.8) : visual.strokeWidth}
            strokeDasharray={visual.dashed ? visual.dashPattern : undefined}
            vectorEffect="non-scaling-stroke"
          />
          {shape.decor?.(w, h, style)}
        </svg>

        {data.subgraphId && (
          <div
            className="pointer-events-none absolute inset-1 rounded-[inherit] border border-dashed border-accent/35"
            aria-hidden
          />
        )}

        <div
          className="pointer-events-none absolute flex flex-col overflow-hidden"
          style={{
            left: labelArea?.x ?? visual.spacing,
            top: labelArea?.y ?? visual.spacing,
            width: labelArea?.w ?? w - visual.spacing * 2,
            height: labelArea?.h ?? h - visual.spacing * 2,
            justifyContent:
              visual.verticalAlign === 'top'
                ? 'flex-start'
                : visual.verticalAlign === 'bottom'
                  ? 'flex-end'
                  : 'center',
            textAlign: visual.align as 'left' | 'center' | 'right',
            color: visual.fontColor,
            fontSize: visual.fontSize,
            fontWeight: visual.bold ? 600 : 500,
            fontStyle: visual.italic ? 'italic' : undefined,
            textDecoration: visual.underline ? 'underline' : undefined,
          }}
        >
          <div className="flex items-center justify-center gap-1 truncate px-0.5">
            {data.subgraphId && (
              <svg
                viewBox="0 0 16 16"
                className="size-3 shrink-0 text-accent"
                fill="none"
                aria-hidden
              >
                <circle cx="4" cy="4" r="1.8" fill="currentColor" />
                <circle cx="12" cy="7" r="1.8" fill="currentColor" />
                <circle cx="5.5" cy="12" r="1.8" fill="currentColor" />
                <path
                  d="M5.5 4.8 10.5 6.5M10.6 8.3 7 11"
                  stroke="currentColor"
                  strokeWidth="1.1"
                />
              </svg>
            )}
            <span className="truncate">{data.label || '未命名'}</span>
          </div>
          {data.subgraphId && (
            <div className="mt-0.5 truncate px-0.5 font-mono text-[10px] text-accent/80">
              {subgraph ? `↳ ${subgraph.name}` : '未链接目标图'}
            </div>
          )}
          {!data.subgraphId && data.description && (
            <div className="mt-0.5 line-clamp-2 px-0.5 text-[11px] leading-snug text-fg-mute">
              {data.description}
            </div>
          )}
        </div>

        {data.ref && (
          <RefBadge refValue={data.ref} browse={browse} onActivate={onRefClick} />
        )}

        {locked && (
          <span
            className="absolute -left-1.5 -top-1.5 z-20 flex size-4 items-center justify-center rounded-full border border-line-strong bg-surface-3 text-fg-faint"
            title="已锁定"
          >
            <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.3">
              <rect x="2.5" y="5.5" width="7" height="5" rx="1" />
              <path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" />
            </svg>
          </span>
        )}

        {ports.map((p) => {
          const left = p.x * w + (p.dx ?? 0);
          const top = p.y * h + (p.dy ?? 0);
          const handleStyle = {
            left,
            top,
            transform: 'translate(-50%, -50%)',
            opacity: showPorts ? 1 : 0,
            pointerEvents: (showPorts && isConnectable ? 'auto' : 'none') as 'auto' | 'none',
          };
          return (
            <Fragment key={p.id}>
              <Handle
                id={p.id}
                type="target"
                position={p.side}
                isConnectable={isConnectable && visual.connectable && !browse}
                className="!size-2.5 !rounded-full !border-accent !bg-surface-3"
                style={handleStyle}
              />
              <Handle
                id={p.id}
                type="source"
                position={p.side}
                isConnectable={isConnectable && visual.connectable && !browse}
                className="!size-2 !rounded-full !border-accent !bg-accent"
                style={handleStyle}
              />
            </Fragment>
          );
        })}
      </div>
    </>
  );
});
