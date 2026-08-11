import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Handle,
  NodeResizer,
  Position,
  useConnection,
  useReactFlow,
  useStore,
  type NodeProps,
} from '@xyflow/react';
import type { MindNode, NodeRef, StyleDict } from '../types';
import { getShape, resolveShapePorts, type ShapeParamDef } from './shapes';
import { readStyle, type GradientDirection } from './styleResolve';
import { useWorkspaceStore } from '../stores/workspaceStore';
import { hrefHostname, isSafeHref } from '../utils/url';
import { containerStartSize } from './containerUtils';
import { arrowHandleId, FLOAT_HANDLE_ID, markArrowQuickAdd, type ArrowSide } from './edgeEndpoints';
import { defaultTableMeta, normalizeTableMeta } from './tableUtils';
import { measureLabelHeight } from '../utils/measureText';

function linearGradientAttrs(dir: GradientDirection): {
  x1: string;
  y1: string;
  x2: string;
  y2: string;
} {
  switch (dir) {
    case 'east':
      return { x1: '0%', y1: '0%', x2: '100%', y2: '0%' };
    case 'west':
      return { x1: '100%', y1: '0%', x2: '0%', y2: '0%' };
    case 'south':
      return { x1: '0%', y1: '0%', x2: '0%', y2: '100%' };
    case 'north':
      return { x1: '0%', y1: '100%', x2: '0%', y2: '0%' };
    default:
      return { x1: '0%', y1: '0%', x2: '0%', y2: '100%' };
  }
}

function RefBadge({
  refValue,
  browse,
  onActivate,
}: {
  refValue: NodeRef;
  browse: boolean;
  onActivate: (e: React.MouseEvent) => void;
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

/** 扩展几何参数锚点（橙菱形）：拖拽更新 shape.params 对应 style */
function ShapeParamHandle({
  nodeId,
  width,
  height,
  style,
  param,
}: {
  nodeId: string;
  width: number;
  height: number;
  style: StyleDict;
  param: ShapeParamDef;
}) {
  const updateNodeStyle = useWorkspaceStore((s) => s.updateNodeStyle);
  const { getNode, screenToFlowPosition } = useReactFlow();
  const [dragging, setDragging] = useState(false);
  const [tip, setTip] = useState('');
  const pos = param.position(width, height, style);
  const label = param.label ?? param.key;

  function applyFromClient(clientX: number, clientY: number) {
    const node = getNode(nodeId);
    if (!node) return;
    const flow = screenToFlowPosition({ x: clientX, y: clientY });
    // 累加 parent 链，得到节点左上角绝对坐标（子节点 position 是相对的）
    let originX = node.position.x;
    let originY = node.position.y;
    let pid = node.parentId;
    while (pid) {
      const parent = getNode(pid);
      if (!parent) break;
      originX += parent.position.x;
      originY += parent.position.y;
      pid = parent.parentId;
    }
    const localX = flow.x - originX;
    const localY = flow.y - originY;
    const patch = param.fromPointer({
      w: width,
      h: height,
      style,
      localX,
      localY,
    });
    updateNodeStyle(nodeId, patch);
    setTip(param.formatValue?.({ ...style, ...patch }, width, height) ?? '');
  }

  function onPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    // 整段拖拽归并为一条撤销记录
    useWorkspaceStore.getState().beginHistoryBatch();
    setTip(param.formatValue?.(style, width, height) ?? '');
    applyFromClient(e.clientX, e.clientY);
  }

  function onPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    e.stopPropagation();
    applyFromClient(e.clientX, e.clientY);
  }

  function onPointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (dragging) useWorkspaceStore.getState().endHistoryBatch();
    setDragging(false);
  }

  return (
    <>
      <button
        type="button"
        aria-label={`调整${label}`}
        title={label}
        className="nodrag nopan absolute z-30 size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 border-amber-500 bg-amber-400 shadow-sm hover:bg-amber-300"
        style={{ left: pos.x, top: pos.y, cursor: param.cursor ?? 'grab' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      {dragging && tip && (
        <div
          className="pointer-events-none absolute z-40 rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[10px] text-amber-600 shadow"
          style={{ left: pos.x + 10, top: pos.y - 22 }}
        >
          {tip}
        </div>
      )}
    </>
  );
}

export default memo(function CellNode(props: NodeProps<MindNode>) {
  if (String(props.data.style?.shape) === 'edgeAnchor') {
    const w = props.width ?? 12;
    const h = props.height ?? 12;
    // RF 要求边挂在节点上：锚点仅占位，不参与选中/绘制；几何在 MindEdge.sourceFree/targetFree
    return (
      <div
        className="pointer-events-none relative opacity-0"
        style={{ width: w, height: h }}
        aria-hidden
      >
        <Handle
          id={FLOAT_HANDLE_ID}
          type="target"
          position={Position.Top}
          isConnectable={false}
          className="!opacity-0"
          style={{ left: w / 2, top: h / 2, pointerEvents: 'none' }}
        />
        <Handle
          id={FLOAT_HANDLE_ID}
          type="source"
          position={Position.Bottom}
          isConnectable={false}
          className="!opacity-0"
          style={{ left: w / 2, top: h / 2, pointerEvents: 'none' }}
        />
      </div>
    );
  }
  return <CellNodeBody {...props} />;
});

const CellNodeBody = memo(function CellNodeBody({
  id,
  data,
  selected,
  width,
  height,
  isConnectable,
  dragging,
}: NodeProps<MindNode>) {
  const mode = useWorkspaceStore((s) => s.mode);
  const followRef = useWorkspaceStore((s) => s.followRef);
  const updateNodeData = useWorkspaceStore((s) => s.updateNodeData);
  const graphs = useWorkspaceStore((s) => s.graphs);
  const isDragGhost = useWorkspaceStore((s) => s.dragGhostIds.has(id));
  const labelEditRequested = useWorkspaceStore((s) => s.labelEditNodeId === id);
  const connectionInProgress = useConnection((c) => c.inProgress);
  const [hovered, setHovered] = useState(false);
  const [arrowsOn, setArrowsOn] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data.label);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const arrowPtr = useRef<{ side: ArrowSide; x: number; y: number } | null>(null);
  const hoverLeaveTimer = useRef<number | null>(null);

  /** 方向箭头在节点外，移过去会穿过空隙；延迟取消 hover，避免箭头瞬间消失 */
  const armHover = () => {
    if (hoverLeaveTimer.current != null) {
      window.clearTimeout(hoverLeaveTimer.current);
      hoverLeaveTimer.current = null;
    }
    setHovered(true);
  };
  const releaseHover = () => {
    if (hoverLeaveTimer.current != null) window.clearTimeout(hoverLeaveTimer.current);
    hoverLeaveTimer.current = window.setTimeout(() => {
      hoverLeaveTimer.current = null;
      setHovered(false);
    }, 280);
  };

  const shapeName = String(data.style?.shape ?? 'roundRect');
  const shape = getShape(shapeName);
  const w = width ?? shape.defaultSize.w;
  const h = height ?? shape.defaultSize.h;

  // 连线拖拽时 pointer 被捕获，mouseenter 不可靠；用指针是否落在节点内模拟 hover
  const hoveredWhileConnecting = useStore(
    useCallback(
      (state) => {
        const c = state.connection;
        if (!c.inProgress) return false;
        const ptr = c.pointer;
        if (!ptr) return false;
        const node = state.nodeLookup.get(id);
        if (!node) return false;
        const { x, y } = node.internals.positionAbsolute;
        const nw = node.measured?.width ?? node.width ?? w;
        const nh = node.measured?.height ?? node.height ?? h;
        return ptr.x >= x && ptr.x <= x + nw && ptr.y >= y && ptr.y <= y + nh;
      },
      [id, w, h],
    ),
  );
  const style = { ...shape.defaultStyle, ...data.style };
  const visual = readStyle(style, { w, h });
  const isTable = shapeName === 'table';
  const isTableCell = shapeName === 'tableCell';
  const tableData = isTable
    ? normalizeTableMeta(
        data.table ?? shape.defaultTable ?? defaultTableMeta(),
        Math.max(1, h - containerStartSize(style)),
      )
    : undefined;
  const ports =
    data.ports ??
    resolveShapePorts(shape, w, h, style, isTable ? { table: tableData } : undefined);
  const browse = mode === 'browse';
  const editable = mode === 'edit';
  const locked = Boolean(data.locked);
  const asContainer = style.container === true;
  // 固定钉点：仅 hover 显示；浮动连接不依赖钉点
  const showPorts =
    editable && visual.connectable && !locked && (hovered || hoveredWhileConnecting);
  const canFloatConnect = isConnectable && visual.connectable && !browse && !locked && editable;
  const showResize = editable && selected && !locked && visual.resizable && !isTableCell;
  const showParamHandles = showResize && Boolean(shape.params?.length);
  const isSwimlane = shapeName === 'swimlane';
  // hover 方向箭头：点击建同形节点并连线，拖出走正常连线流程
  const showArrows =
    arrowsOn &&
    editable &&
    !locked &&
    !browse &&
    visual.connectable &&
    !editing &&
    !isTable &&
    !isTableCell &&
    !asContainer &&
    !dragging &&
    !connectionInProgress;
  const labelArea = shape.labelArea?.(w, h);
  const subgraph = data.subgraphId ? graphs[data.subgraphId] : undefined;
  const headerH = containerStartSize(style);
  const canInlineEdit = editable && !locked && !browse;

  useEffect(() => {
    if (!selected) setEditing(false);
  }, [selected]);

  // F2 / 快捷创建后：外部请求进入行内编辑
  useEffect(() => {
    if (!labelEditRequested) return;
    if (canInlineEdit && !data.subgraphId) setEditing(true);
    useWorkspaceStore.getState().requestLabelEdit(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labelEditRequested]);

  // hover 300ms 后显示方向箭头（连线拖拽中隐藏）
  useEffect(() => {
    if (!hovered || connectionInProgress) {
      setArrowsOn(false);
      return;
    }
    const t = window.setTimeout(() => setArrowsOn(true), 300);
    return () => window.clearTimeout(t);
  }, [hovered, connectionInProgress]);

  useEffect(
    () => () => {
      if (hoverLeaveTimer.current != null) window.clearTimeout(hoverLeaveTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!editing) return;
    setDraft(data.label);
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
    return () => window.clearTimeout(t);
    // 仅进入编辑态时同步草稿，避免输入过程被外部 label 冲掉
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  // 拖拽中只画边框占位，避免 SVG/文字每帧重绘
  if (isDragGhost || dragging) {
    return (
      <div
        className="pointer-events-none relative box-border border-2 border-dashed border-accent/70 bg-accent/5"
        style={{
          width: w,
          height: h,
          opacity: visual.opacity,
          transform: [
            visual.rotation ? `rotate(${visual.rotation}deg)` : '',
            visual.flipH ? 'scaleX(-1)' : '',
            visual.flipV ? 'scaleY(-1)' : '',
          ]
            .filter(Boolean)
            .join(' ') || undefined,
        }}
      >
        {ports.map((p) => {
          const left = p.x * w + (p.dx ?? 0);
          const top = p.y * h + (p.dy ?? 0);
          const handleStyle = {
            left,
            top,
            transform: 'translate(-50%, -50%)',
            opacity: 0,
            pointerEvents: 'none' as const,
          };
          return (
            <Fragment key={p.id}>
              <Handle
                id={p.id}
                type="target"
                position={p.side}
                isConnectable={false}
                className="!size-2.5 !rounded-full !border-accent !bg-surface-3"
                style={handleStyle}
              />
              <Handle
                id={p.id}
                type="source"
                position={p.side}
                isConnectable={false}
                className="!size-2 !rounded-full !border-accent !bg-accent"
                style={handleStyle}
              />
            </Fragment>
          );
        })}
        <Handle
          id={FLOAT_HANDLE_ID}
          type="target"
          position={Position.Top}
          isConnectable={false}
          className="!opacity-0"
          style={{ left: 0, top: 0, width: 1, height: 1, pointerEvents: 'none' }}
        />
        <Handle
          id={FLOAT_HANDLE_ID}
          type="source"
          position={Position.Bottom}
          isConnectable={false}
          className="!opacity-0"
          style={{ left: 0, top: 0, width: 1, height: 1, pointerEvents: 'none' }}
        />
      </div>
    );
  }

  function commitEdit() {
    const next = draft;
    setEditing(false);
    if (next === data.label) return;
    const store = useWorkspaceStore.getState();
    store.beginHistoryBatch();
    updateNodeData(id, { label: next });
    // autosize：文本超出当前高度时向下撑高（只增不减）
    if (style.autosize === true && !isTable && !asContainer && !isTableCell) {
      const innerW = Math.max(24, (labelArea?.w ?? w - padL - padR) - 8);
      const textH = measureLabelHeight(next, {
        width: innerW,
        fontSize: visual.fontSize,
        fontFamily: visual.fontFamily || undefined,
        bold: visual.bold,
      });
      const needed = Math.ceil(textH + padT + padB + 16);
      if (needed > h) store.updateNodeGeometry(id, { height: needed });
    }
    store.endHistoryBatch();
  }

  function cancelEdit() {
    setEditing(false);
    setDraft(data.label);
  }

  function startEdit(e: React.MouseEvent) {
    if (!canInlineEdit || data.subgraphId) return;
    e.stopPropagation();
    setEditing(true);
  }

  const d = shape.path(w, h, style);

  function onRefClick(e: React.MouseEvent) {
    e.stopPropagation();
    if (!data.ref) return;
    if (editable && !(e.metaKey || e.ctrlKey)) return;
    void followRef(data.ref);
  }

  const padT = visual.spacingTop;
  const padR = visual.spacingRight;
  const padB = visual.spacingBottom;
  const padL = visual.spacingLeft;
  const baseLeft = labelArea?.x ?? padL;
  const baseTop = labelArea?.y ?? padT;
  const baseW = labelArea?.w ?? Math.max(0, w - padL - padR);
  const baseH = labelArea?.h ?? Math.max(0, h - padT - padB);

  // labelPosition：外侧贴边；center 为框内
  let labelLeft = baseLeft;
  let labelTop = baseTop;
  let labelW = baseW;
  let labelH = baseH;
  const outside = 4;
  switch (visual.labelPosition) {
    case 'top':
      labelLeft = 0;
      labelTop = -Math.max(24, visual.fontSize + 8);
      labelW = w;
      labelH = Math.max(24, visual.fontSize + 8) - outside;
      break;
    case 'bottom':
      labelLeft = 0;
      labelTop = h + outside;
      labelW = w;
      labelH = Math.max(24, visual.fontSize + 8);
      break;
    case 'left':
      labelLeft = -Math.min(120, w * 0.8);
      labelTop = 0;
      labelW = Math.min(120, w * 0.8) - outside;
      labelH = h;
      break;
    case 'right':
      labelLeft = w + outside;
      labelTop = 0;
      labelW = Math.min(120, w * 0.8);
      labelH = h;
      break;
    default:
      break;
  }

  const vertical = visual.textDirection === 'vertical';
  const reverse = visual.textReverse;
  /** 竖向：整段文字旋转 90°（参考泳道标题），反向则顺时针 */
  const verticalTextStyle: CSSProperties | undefined = vertical
    ? {
        transform: reverse ? 'rotate(90deg)' : 'rotate(-90deg)',
        transformOrigin: 'center center',
        width: Math.max(32, labelH),
        maxHeight: Math.max(24, labelW),
      }
    : undefined;

  return (
    <>
      {showResize && (
        <NodeResizer
          minWidth={40}
          minHeight={32}
          isVisible
          keepAspectRatio={shape.aspect === 'fixed' || visual.aspectFixed}
          lineClassName="!border-accent/50"
          handleClassName="!size-2 !rounded-sm !border-accent !bg-surface-3"
        />
      )}

      <div
        className="relative"
        onMouseEnter={armHover}
        onMouseLeave={releaseHover}
        onDoubleClick={startEdit}
        style={{
          width: w,
          height: h,
          opacity: visual.opacity,
          transform: [
            visual.rotation ? `rotate(${visual.rotation}deg)` : '',
            visual.flipH ? 'scaleX(-1)' : '',
            visual.flipV ? 'scaleY(-1)' : '',
          ]
            .filter(Boolean)
            .join(' ') || undefined,
        }}
      >
        {editing && (
          <textarea
            ref={inputRef}
            className="nodrag nopan nowheel absolute z-30 resize-none rounded-sm border border-accent bg-surface-2 px-1.5 py-1 text-fg outline-none"
            style={{
              left: isTable || asContainer ? 2 : labelLeft,
              top: isTable || asContainer ? 2 : labelTop,
              width: isTable || asContainer ? Math.max(40, w - 4) : Math.max(40, labelW),
              height:
                isTable || asContainer
                  ? Math.max(24, headerH > 0 ? headerH - 4 : Math.min(72, h - 4))
                  : Math.max(24, labelH),
              color: visual.fontColor,
              fontSize: visual.fontSize,
              fontFamily: visual.fontFamily || undefined,
              fontWeight: visual.bold ? 600 : 500,
              textAlign: visual.align as 'left' | 'center' | 'right',
            }}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                cancelEdit();
              } else if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                e.stopPropagation();
                commitEdit();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          />
        )}
        {isTable || asContainer ? (
          <div
            className="pointer-events-none absolute inset-0 overflow-visible"
            style={{
              // 容器主体保持透明，避免盖住 parentId 子节点；仅边框 + 可选标题栏
              background: 'transparent',
              border: `${visual.strokeWidth}px ${
                visual.dashed && !isSwimlane && !isTable ? 'dashed' : 'solid'
              } ${selected || data.subgraphId ? 'var(--color-accent)' : visual.strokeColor}`,
              borderRadius: 2,
              boxSizing: 'border-box',
            }}
          >
            {headerH > 0 && (
              <div
                className="relative flex items-center truncate px-2"
                style={{
                  height: headerH,
                  boxSizing: 'border-box',
                  borderBottom: `1px solid ${
                    selected || data.subgraphId ? 'var(--color-accent)' : visual.strokeColor
                  }`,
                  paddingLeft: Math.max(8, padL),
                  paddingRight: Math.max(8, padR),
                  justifyContent:
                    visual.align === 'left'
                      ? 'flex-start'
                      : visual.align === 'right'
                        ? 'flex-end'
                        : 'center',
                  color: visual.fontColor,
                  fontSize: visual.fontSize,
                  fontFamily: visual.fontFamily || undefined,
                  fontWeight: visual.bold ? 600 : 500,
                  fontStyle: visual.italic ? 'italic' : undefined,
                  textDecoration: visual.underline ? 'underline' : undefined,
                  textAlign: visual.align as 'left' | 'center' | 'right',
                  background: visual.labelBgOn
                    ? visual.labelBackgroundColor
                    : visual.fillColor,
                  textShadow: visual.textShadow ? '0 1px 2px rgba(0,0,0,.45)' : undefined,
                  whiteSpace: visual.whiteSpace === 'nowrap' ? 'nowrap' : 'pre-wrap',
                }}
              >
                {editing
                  ? '\u00a0'
                  : data.label || (isTable ? '表格' : isSwimlane ? '泳道' : '容器')}
              </div>
            )}
            {asContainer && (
              <div
                className="absolute inset-x-1 bottom-1 rounded-sm border border-dashed border-accent/30"
                style={{
                  top: headerH + 4,
                  backgroundColor: visual.fillColor,
                  opacity: isSwimlane || isTable ? 0.2 : 0.25,
                }}
              />
            )}
          </div>
        ) : null}

        {!isTable && !asContainer ? (
          <>
        <svg
          width={w}
          height={h}
          className="absolute inset-0 overflow-visible"
          style={{
            color: !visual.strokeOn
              ? 'transparent'
              : data.subgraphId || selected
                ? 'var(--color-accent)'
                : visual.strokeColor,
            filter: visual.shadow ? 'drop-shadow(0 2px 4px rgba(0,0,0,.35))' : undefined,
          }}
        >
          {visual.gradient && (
            <defs>
              {visual.gradientDirection === 'radial' ? (
                <radialGradient id={`fill-${id}`} cx="50%" cy="50%" r="70%">
                  <stop offset="0%" stopColor={visual.fillColor} />
                  <stop offset="100%" stopColor={visual.gradientColor} />
                </radialGradient>
              ) : (
                <linearGradient id={`fill-${id}`} {...linearGradientAttrs(visual.gradientDirection)}>
                  <stop offset="0%" stopColor={visual.fillColor} />
                  <stop offset="100%" stopColor={visual.gradientColor} />
                </linearGradient>
              )}
            </defs>
          )}
          <path
            d={d}
            fill={visual.gradient ? `url(#fill-${id})` : visual.fillColor}
            stroke={
              !visual.strokeOn
                ? 'none'
                : data.subgraphId || selected
                  ? 'var(--color-accent)'
                  : visual.strokeColor
            }
            strokeWidth={
              !visual.strokeOn
                ? 0
                : data.subgraphId
                  ? Math.max(visual.strokeWidth, 1.8)
                  : visual.strokeWidth
            }
            strokeDasharray={visual.dashed ? visual.dashPattern : undefined}
            vectorEffect="non-scaling-stroke"
          />
          {shape.decor?.(w, h, style)}
        </svg>

        {/* 文本框：结构层内的标签安全区 */}
        <div
          className="pointer-events-none absolute flex"
          style={{
            left: labelLeft,
            top: labelTop,
            width: labelW,
            height: labelH,
            boxSizing: 'border-box',
            padding:
              visual.labelPosition === 'center'
                ? undefined
                : `${padT}px ${padR}px ${padB}px ${padL}px`,
            justifyContent: 'center',
            alignItems: 'center',
            color: visual.fontColor,
            fontSize: visual.fontSize,
            fontFamily: visual.fontFamily || undefined,
            fontWeight: visual.bold ? 600 : 500,
            fontStyle: visual.italic ? 'italic' : undefined,
            textDecoration: visual.underline ? 'underline' : undefined,
            overflow: visual.overflow === 'visible' ? 'visible' : 'hidden',
            backgroundColor: visual.labelBgOn ? visual.labelBackgroundColor : undefined,
            border: visual.labelBorderOn ? `1px solid ${visual.labelBorderColor}` : undefined,
            borderRadius: visual.labelBgOn || visual.labelBorderOn ? 4 : undefined,
            textShadow: visual.textShadow ? '0 1px 2px rgba(0,0,0,.45)' : undefined,
          }}
        >
          <div
            className={vertical ? '' : 'flex h-full w-full flex-col'}
            style={{
              ...(vertical
                ? verticalTextStyle
                : {
                    justifyContent:
                      visual.verticalAlign === 'top'
                        ? 'flex-start'
                        : visual.verticalAlign === 'bottom'
                          ? 'flex-end'
                          : 'center',
                    alignItems:
                      visual.align === 'left'
                        ? 'flex-start'
                        : visual.align === 'right'
                          ? 'flex-end'
                          : 'center',
                  }),
              textAlign: visual.align as 'left' | 'center' | 'right',
              whiteSpace: visual.whiteSpace === 'nowrap' ? 'nowrap' : 'pre-wrap',
              wordBreak: visual.whiteSpace === 'wrap' ? 'break-word' : undefined,
            }}
          >
            <div
              className={`inline-flex max-w-full items-center gap-1 px-0.5 ${
                visual.overflow === 'ellipsis' || visual.whiteSpace === 'nowrap' ? 'truncate' : ''
              }`}
            >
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
              <span
                className={
                  visual.overflow === 'ellipsis' || visual.whiteSpace === 'nowrap'
                    ? 'truncate'
                    : 'min-w-0 whitespace-pre-wrap'
                }
                style={
                  !vertical && reverse
                    ? { direction: 'rtl', unicodeBidi: 'bidi-override' }
                    : undefined
                }
              >
                {editing ? '\u00a0' : data.label || '未命名'}
              </span>
            </div>
            {data.subgraphId && (
              <div className="mt-0.5 truncate px-0.5 font-mono text-[10px] text-accent/80">
                {subgraph ? `↳ ${subgraph.name}` : '未链接目标图'}
              </div>
            )}
          </div>
        </div>
          </>
        ) : null}

        {showParamHandles &&
          shape.params!.map((param) => (
            <ShapeParamHandle
              key={param.id}
              nodeId={id}
              width={w}
              height={h}
              style={style}
              param={param}
            />
          ))}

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

        {/* 浮动连接：仅连线进行中接收命中，避免 hover 时抢走节点选中/拖拽 */}
        {canFloatConnect && (
          <>
            <Handle
              id={FLOAT_HANDLE_ID}
              type="target"
              position={Position.Top}
              isConnectable={hoveredWhileConnecting || connectionInProgress}
              className="!absolute !inset-0 !h-full !w-full !translate-x-0 !translate-y-0 !rounded-none !border-0 !bg-transparent !opacity-0"
              style={{
                left: 0,
                top: 0,
                zIndex: 1,
                pointerEvents:
                  hoveredWhileConnecting || connectionInProgress ? 'auto' : 'none',
                clipPath:
                  'polygon(0% 0%,100% 0%,100% 100%,0% 100%,0% 0%,12px 12px,12px calc(100% - 12px),calc(100% - 12px) calc(100% - 12px),calc(100% - 12px) 12px,12px 12px)',
              }}
            />
            <Handle
              id={FLOAT_HANDLE_ID}
              type="source"
              position={Position.Bottom}
              isConnectable={false}
              className="!absolute !inset-0 !h-full !w-full !translate-x-0 !translate-y-0 !rounded-none !border-0 !bg-transparent !opacity-0"
              style={{
                left: 0,
                top: 0,
                zIndex: 1,
                pointerEvents: 'none',
              }}
            />
          </>
        )}

        {/* hover 方向箭头：点击快速创建；拖出连线。放在节点外，不挡本体选中 */}
        {showArrows &&
          (['n', 'e', 's', 'w'] as ArrowSide[]).map((side) => {
            const pos =
              side === 'n'
                ? { left: w / 2, top: -28 }
                : side === 's'
                  ? { left: w / 2, top: h + 28 }
                  : side === 'e'
                    ? { left: w + 28, top: h / 2 }
                    : { left: -28, top: h / 2 };
            const rfPos =
              side === 'n'
                ? Position.Top
                : side === 's'
                  ? Position.Bottom
                  : side === 'e'
                    ? Position.Right
                    : Position.Left;
            const rotate =
              side === 'n' ? -90 : side === 's' ? 90 : side === 'w' ? 180 : 0;
            // 节点边缘到箭头之间的透明桥，避免穿过空隙时 mouseleave 把箭头卸掉
            const bridgeStyle: CSSProperties =
              side === 'n'
                ? {
                    left: w / 2,
                    top: -36,
                    width: 40,
                    height: 36,
                    transform: 'translateX(-50%)',
                  }
                : side === 's'
                  ? {
                      left: w / 2,
                      top: h,
                      width: 40,
                      height: 36,
                      transform: 'translateX(-50%)',
                    }
                  : side === 'e'
                    ? {
                        left: w,
                        top: h / 2,
                        width: 36,
                        height: 40,
                        transform: 'translateY(-50%)',
                      }
                    : {
                        left: -36,
                        top: h / 2,
                        width: 36,
                        height: 40,
                        transform: 'translateY(-50%)',
                      };
            return (
              <Fragment key={`arrow-${side}`}>
                <div
                  aria-hidden
                  className="nodrag nopan pointer-events-auto absolute z-20"
                  style={bridgeStyle}
                  onMouseEnter={armHover}
                />
                <Handle
                  id={arrowHandleId(side)}
                  type="source"
                  position={rfPos}
                  isConnectable
                  className="!m-0 !flex !h-3.5 !w-3.5 !min-h-0 !min-w-0 !translate-x-0 !translate-y-0 !cursor-crosshair !items-center !justify-center !rounded-full !border !border-accent/60 !bg-surface-2 shadow-sm hover:!border-accent hover:!bg-accent/20"
                  style={{
                    left: pos.left,
                    top: pos.top,
                    transform: 'translate(-50%, -50%)',
                    zIndex: 25,
                  }}
                  title="点击快速创建节点，拖出连线"
                  onMouseEnter={armHover}
                  onPointerDown={(e) => {
                    arrowPtr.current = { side, x: e.clientX, y: e.clientY };
                  }}
                  onPointerUp={(e) => {
                    const start = arrowPtr.current;
                    arrowPtr.current = null;
                    if (!start || start.side !== side) return;
                    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) >= 6) return;
                    e.stopPropagation();
                    markArrowQuickAdd();
                    useWorkspaceStore.getState().quickAddLinkedNode(id, side);
                  }}
                >
                  <svg
                    viewBox="0 0 12 12"
                    className="pointer-events-none size-2.5 text-accent"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    style={{ transform: `rotate(${rotate}deg)` }}
                    aria-hidden
                  >
                    <path d="M2 6h7M6.5 3 9.5 6l-3 3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Handle>
              </Fragment>
            );
          })}

        {/* 固定钉点：hover 可见，拖到此处才写入 port id */}
        {ports.map((p) => {
          const left = p.x * w + (p.dx ?? 0);
          const top = p.y * h + (p.dy ?? 0);
          const pinConnectable = canFloatConnect && showPorts;
          const handleStyle = {
            left,
            top,
            transform: 'translate(-50%, -50%)',
            opacity: showPorts ? 1 : 0,
            pointerEvents: (pinConnectable ? 'auto' : 'none') as 'auto' | 'none',
            background: 'transparent',
            zIndex: 10,
            boxShadow: showPorts ? '0 0 0 1px rgb(15 23 28 / 0.55)' : undefined,
          };
          return (
            <Fragment key={p.id}>
              <Handle
                id={p.id}
                type="target"
                position={p.side}
                isConnectable={pinConnectable}
                className="!size-3 !rounded-full !border-2 !border-accent !bg-transparent"
                style={handleStyle}
              />
              <Handle
                id={p.id}
                type="source"
                position={p.side}
                isConnectable={pinConnectable}
                className="!size-2.5 !rounded-full !border-2 !border-accent !bg-transparent"
                style={handleStyle}
              />
            </Fragment>
          );
        })}
      </div>
    </>
  );
});
