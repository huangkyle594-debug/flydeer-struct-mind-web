import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  Position,
  useInternalNode,
  useReactFlow,
  type EdgeProps,
  type XYPosition,
} from '@xyflow/react';
import type { MindEdge } from '../types';
import { useWorkspaceStore } from '../stores/workspaceStore';
import { markerShape } from './edgeMarkers';
import {
  findPortNearPoint,
  isFloatHandleId,
  resolveEdgeEndpoint,
  resolveNodeBounds,
  snapPointerToNodePerimeter,
} from './edgeEndpoints';
import type { Rect } from './shapes/perimeter';
import { buildEdgePath, segmentMidpoints, simplifyWaypoints } from './edgePath';
import { resolveEdgeStyle, type EdgeArrow } from './edgeStyle';
import { resolveColor } from './styleResolve';
import { getAbsolutePosition, nodeSize } from './containerUtils';
import { isEdgeAnchorNode } from './edgeAnchor';

function insetPoint(
  x: number,
  y: number,
  position: Position,
  spacing: number,
): XYPosition {
  if (!spacing) return { x, y };
  switch (position) {
    case Position.Left:
      return { x: x - spacing, y };
    case Position.Right:
      return { x: x + spacing, y };
    case Position.Top:
      return { x, y: y - spacing };
    case Position.Bottom:
      return { x, y: y + spacing };
    default:
      return { x, y };
  }
}

function MarkerDef({
  id,
  kind,
  color,
  size,
  strokeWidth,
}: {
  id: string;
  kind: EdgeArrow;
  color: string;
  size: number;
  strokeWidth: number;
}) {
  const shape = markerShape(kind, true);
  if (!shape) return null;
  const w = Math.max(4, size);
  const h = Math.max(4, size);
  return (
    <marker
      id={id}
      markerWidth={w}
      markerHeight={h}
      viewBox="0 0 10 10"
      refX={shape.refX}
      refY={shape.refY}
      orient="auto-start-reverse"
      markerUnits="userSpaceOnUse"
    >
      <path
        d={shape.path}
        fill={shape.fill ? color : 'none'}
        stroke={color}
        strokeWidth={shape.fill ? 0 : Math.max(1, strokeWidth)}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </marker>
  );
}

function MindEdgeComponent({
  id,
  source,
  target,
  sourceHandleId,
  targetHandleId,
  data,
  selected,
  style: rfStyle,
  label,
}: EdgeProps<MindEdge>) {
  const sourceHandle = sourceHandleId;
  const targetHandle = targetHandleId;
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const updateEdgeGeometry = useWorkspaceStore((s) => s.updateEdgeGeometry);
  const setEdgeEndpoint = useWorkspaceStore((s) => s.setEdgeEndpoint);
  const updateEdgeData = useWorkspaceStore((s) => s.updateEdgeData);
  const requestEdgeLabelEdit = useWorkspaceStore((s) => s.requestEdgeLabelEdit);
  const editingLabel = useWorkspaceStore((s) => s.labelEditEdgeId === id);
  const mode = useWorkspaceStore((s) => s.mode);
  const { screenToFlowPosition } = useReactFlow();
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);

  const [labelDraft, setLabelDraft] = useState('');
  /** 端点拖动中的改挂预览：跟手点 + 候选节点包围盒 */
  const [endPreview, setEndPreview] = useState<{
    which: 'source' | 'target';
    pointer: XYPosition;
    candidate: Rect | null;
  } | null>(null);

  useEffect(() => {
    if (editingLabel) setLabelDraft(String(data?.label ?? ''));
    // 进入编辑时同步一次草稿
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingLabel]);

  const nodes = (activeGraphId ? graphs[activeGraphId]?.nodes : undefined) ?? [];
  const visual = resolveEdgeStyle(data?.style);
  const stroke = visual.strokeColor;
  const editable = mode === 'edit';

  const endpoints = useMemo(() => {
    const freeSide = (from: XYPosition, to: XYPosition): Position => {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      if (Math.abs(dx) > Math.abs(dy)) return dx >= 0 ? Position.Right : Position.Left;
      return dy >= 0 ? Position.Bottom : Position.Top;
    };

    const wps = data?.waypoints ?? [];

    // 两端均悬空：几何完全在边上（RF 锚点仅占位），对齐 draw.io edge 的绝对坐标
    if (data?.sourceFree && data?.targetFree) {
      const srcPt = data.sourceFree;
      const tgtPt = data.targetFree;
      const sourceTowards = wps[0] ?? tgtPt;
      const targetTowards = wps.length ? wps[wps.length - 1]! : srcPt;
      return {
        source: insetPoint(
          srcPt.x,
          srcPt.y,
          freeSide(srcPt, sourceTowards),
          visual.startSpacing,
        ),
        target: insetPoint(
          tgtPt.x,
          tgtPt.y,
          freeSide(tgtPt, targetTowards),
          visual.endSpacing,
        ),
        sourcePosition: freeSide(srcPt, sourceTowards),
        targetPosition: freeSide(tgtPt, targetTowards),
        waypoints: wps,
      };
    }

    const src = nodes.find((n) => n.id === source);
    const tgt = nodes.find((n) => n.id === target);
    if (!src || !tgt) return null;

    const srcAbs = getAbsolutePosition(nodes, source);
    const tgtAbs = getAbsolutePosition(nodes, target);
    const srcSize = nodeSize(src);
    const tgtSize = nodeSize(tgt);
    const srcCenter = {
      x: srcAbs.x + srcSize.w / 2,
      y: srcAbs.y + srcSize.h / 2,
    };
    const tgtCenter = {
      x: tgtAbs.x + tgtSize.w / 2,
      y: tgtAbs.y + tgtSize.h / 2,
    };

    const sourceTowards = wps[0] ?? data?.targetFree ?? tgtCenter;
    const targetTowards = wps.length
      ? wps[wps.length - 1]!
      : (data?.sourceFree ?? srcCenter);

    const srcEp =
      data?.sourceFree || isEdgeAnchorNode(src)
        ? {
            point: data?.sourceFree ?? srcCenter,
            position: freeSide(data?.sourceFree ?? srcCenter, sourceTowards),
          }
        : resolveEdgeEndpoint({
            nodes,
            node: src,
            handleId: sourceHandle,
            float: isFloatHandleId(sourceHandle) ? data?.sourceFloat : undefined,
            towards: sourceTowards,
          });
    const tgtEp =
      data?.targetFree || isEdgeAnchorNode(tgt)
        ? {
            point: data?.targetFree ?? tgtCenter,
            position: freeSide(data?.targetFree ?? tgtCenter, targetTowards),
          }
        : resolveEdgeEndpoint({
            nodes,
            node: tgt,
            handleId: targetHandle,
            float: isFloatHandleId(targetHandle) ? data?.targetFloat : undefined,
            towards: targetTowards,
          });

    const sx = insetPoint(
      srcEp.point.x,
      srcEp.point.y,
      srcEp.position,
      visual.startSpacing,
    );
    const ty = insetPoint(
      tgtEp.point.x,
      tgtEp.point.y,
      tgtEp.position,
      visual.endSpacing,
    );

    return {
      source: sx,
      target: ty,
      sourcePosition: srcEp.position,
      targetPosition: tgtEp.position,
      waypoints: wps,
    };
  }, [
    nodes,
    source,
    target,
    sourceHandle,
    targetHandle,
    data?.sourceFloat,
    data?.targetFloat,
    data?.sourceFree,
    data?.targetFree,
    data?.waypoints,
    visual.startSpacing,
    visual.endSpacing,
    sourceNode?.internals.positionAbsolute,
    targetNode?.internals.positionAbsolute,
    sourceNode?.measured,
    targetNode?.measured,
  ]);

  const { path, labelX, labelY } = useMemo(() => {
    if (!endpoints) {
      return { path: '', labelX: 0, labelY: 0 };
    }
    return buildEdgePath({
      source: endpoints.source,
      target: endpoints.target,
      sourcePosition: endpoints.sourcePosition,
      targetPosition: endpoints.targetPosition,
      waypoints: endpoints.waypoints,
      edgeStyle: visual.edgeStyle,
    });
  }, [endpoints, visual.edgeStyle]);

  const points = useMemo(() => {
    if (!endpoints) return [];
    return [endpoints.source, ...endpoints.waypoints, endpoints.target];
  }, [endpoints]);

  const mids = useMemo(() => segmentMidpoints(points), [points]);

  const dragWpIndex = useRef<number | null>(null);
  const dragMidIndex = useRef<number | null>(null);
  const dragEnd = useRef<'source' | 'target' | null>(null);

  const onWaypointPointerDown = useCallback(
    (index: number, e: ReactPointerEvent) => {
      if (!editable) return;
      e.preventDefault();
      e.stopPropagation();
      dragWpIndex.current = index;
      useWorkspaceStore.getState().beginHistoryBatch();
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    },
    [editable],
  );

  const onWaypointPointerMove = useCallback(
    (e: ReactPointerEvent) => {
      if (dragWpIndex.current === null) return;
      const flow = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const wps = [...(data?.waypoints ?? [])];
      wps[dragWpIndex.current] = flow;
      updateEdgeGeometry(id, { waypoints: wps });
    },
    [data?.waypoints, id, screenToFlowPosition, updateEdgeGeometry],
  );

  const onWaypointPointerUp = useCallback(
    (e: ReactPointerEvent) => {
      if (dragWpIndex.current === null || !endpoints) return;
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      dragWpIndex.current = null;
      const simplified = simplifyWaypoints(
        endpoints.source,
        endpoints.target,
        data?.waypoints ?? [],
      );
      updateEdgeGeometry(id, { waypoints: simplified });
      useWorkspaceStore.getState().endHistoryBatch();
    },
    [data?.waypoints, endpoints, id, updateEdgeGeometry],
  );

  const onMidPointerDown = useCallback(
    (segIndex: number, e: ReactPointerEvent) => {
      if (!editable) return;
      e.preventDefault();
      e.stopPropagation();
      useWorkspaceStore.getState().beginHistoryBatch();
      const flow = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const wps = [...(data?.waypoints ?? [])];
      wps.splice(segIndex, 0, flow);
      updateEdgeGeometry(id, { waypoints: wps });
      dragMidIndex.current = segIndex;
      dragWpIndex.current = segIndex;
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    },
    [data?.waypoints, editable, id, screenToFlowPosition, updateEdgeGeometry],
  );

  const reattachEnd = useCallback(
    (which: 'source' | 'target', flow: XYPosition) => {
      const snap = snapPointerToNodePerimeter(nodes, flow, {
        excludeId: which === 'source' ? target : source,
        radius: 72,
      });
      if (!snap) {
        // 空白处：悬空端点（edgeAnchor），连线可脱离形状独立存在
        setEdgeEndpoint(id, which, { kind: 'free', point: flow });
        return;
      }
      const port = findPortNearPoint(nodes, snap.node, flow, 16);
      if (port) {
        setEdgeEndpoint(id, which, {
          kind: 'node',
          nodeId: snap.node.id,
          handleId: port.id,
          float: null,
        });
      } else {
        setEdgeEndpoint(id, which, {
          kind: 'node',
          nodeId: snap.node.id,
          handleId: null,
          float: snap.float,
        });
      }
    },
    [id, nodes, setEdgeEndpoint, source, target],
  );

  const onEndPointerDown = useCallback(
    (which: 'source' | 'target', e: ReactPointerEvent) => {
      if (!editable) return;
      e.preventDefault();
      e.stopPropagation();
      dragEnd.current = which;
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    },
    [editable],
  );

  const onEndPointerMove = useCallback(
    (e: ReactPointerEvent) => {
      if (!dragEnd.current) return;
      // 移动中不写 store，只更新本地预览：跟手虚线 + 候选节点高亮
      const which = dragEnd.current;
      const flow = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const snap = snapPointerToNodePerimeter(nodes, flow, {
        excludeId: which === 'source' ? target : source,
        radius: 72,
      });
      setEndPreview({
        which,
        pointer: snap?.point ?? flow,
        candidate: snap ? resolveNodeBounds(nodes, snap.node) : null,
      });
    },
    [nodes, screenToFlowPosition, source, target],
  );

  const onEndPointerUp = useCallback(
    (e: ReactPointerEvent) => {
      if (!dragEnd.current) return;
      const which = dragEnd.current;
      dragEnd.current = null;
      setEndPreview(null);
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      const flow = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      reattachEnd(which, flow);
    },
    [reattachEnd, screenToFlowPosition],
  );

  if (!endpoints || !path) return null;

  const startId = `${id}-m-start`;
  const endId = `${id}-m-end`;
  const edgeLabel = label ?? data?.label;
  const labelStyle = data?.style;
  const labelFontSize = Number(labelStyle?.fontSize ?? 11);
  const labelFontFamily = labelStyle?.fontFamily ? String(labelStyle.fontFamily) : undefined;
  const labelBold = Boolean(labelStyle?.bold);
  const labelItalic = Boolean(labelStyle?.italic);
  const labelUnderline = Boolean(labelStyle?.underline);
  const labelColor =
    labelStyle?.fontColor && labelStyle.fontColor !== 'none'
      ? resolveColor(labelStyle.fontColor, 'var(--color-fg-mute)')
      : undefined;
  const labelBg =
    labelStyle?.labelBackgroundColor && labelStyle.labelBackgroundColor !== 'none'
      ? resolveColor(labelStyle.labelBackgroundColor, 'var(--color-surface-2)')
      : 'rgb(24 32 39 / 0.9)';

  return (
    <>
      <defs>
        <MarkerDef
          id={startId}
          kind={visual.startArrow}
          color={stroke}
          size={visual.startSize}
          strokeWidth={visual.strokeWidth}
        />
        <MarkerDef
          id={endId}
          kind={visual.endArrow}
          color={stroke}
          size={visual.endSize}
          strokeWidth={visual.strokeWidth}
        />
      </defs>
      <BaseEdge
        id={id}
        path={path}
        style={{
          ...rfStyle,
          stroke,
          strokeWidth: visual.strokeWidth,
          opacity: visual.opacity,
          strokeDasharray: visual.dashed ? visual.dashPattern : undefined,
          strokeLinecap: visual.strokeStyle === 'dotted' ? 'round' : undefined,
        }}
        markerStart={visual.startArrow !== 'none' ? `url(#${startId})` : undefined}
        markerEnd={visual.endArrow !== 'none' ? `url(#${endId})` : undefined}
        interactionWidth={28}
      />
      {endPreview && (
        <>
          <path
            d={`M ${
              endPreview.which === 'source' ? endpoints.target.x : endpoints.source.x
            } ${endPreview.which === 'source' ? endpoints.target.y : endpoints.source.y} L ${
              endPreview.pointer.x
            } ${endPreview.pointer.y}`}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth={1.5}
            strokeDasharray="6 4"
            pointerEvents="none"
          />
          <circle
            cx={endPreview.pointer.x}
            cy={endPreview.pointer.y}
            r={4}
            fill="var(--color-accent)"
            pointerEvents="none"
          />
          {endPreview.candidate && (
            <rect
              x={endPreview.candidate.x - 3}
              y={endPreview.candidate.y - 3}
              width={endPreview.candidate.w + 6}
              height={endPreview.candidate.h + 6}
              rx={4}
              fill="var(--color-accent)"
              fillOpacity={0.08}
              stroke="var(--color-accent)"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              pointerEvents="none"
            />
          )}
        </>
      )}
      <EdgeLabelRenderer>
        {selected && editable && (
          <>
            <DragHandle
              x={endpoints.source.x}
              y={endpoints.source.y}
              onPointerDown={(e) => onEndPointerDown('source', e)}
              onPointerMove={onEndPointerMove}
              onPointerUp={onEndPointerUp}
            />
            <DragHandle
              x={endpoints.target.x}
              y={endpoints.target.y}
              onPointerDown={(e) => onEndPointerDown('target', e)}
              onPointerMove={onEndPointerMove}
              onPointerUp={onEndPointerUp}
            />
            {(data?.waypoints ?? []).map((wp, i) => (
              <DragHandle
                key={`wp-${i}`}
                x={wp.x}
                y={wp.y}
                onPointerDown={(e) => onWaypointPointerDown(i, e)}
                onPointerMove={onWaypointPointerMove}
                onPointerUp={onWaypointPointerUp}
              />
            ))}
            {mids.map((mid, i) => (
              <MidHandle
                key={`mid-${i}`}
                x={mid.x}
                y={mid.y}
                onPointerDown={(e) => onMidPointerDown(i, e)}
                onPointerMove={onWaypointPointerMove}
                onPointerUp={onWaypointPointerUp}
              />
            ))}
          </>
        )}
        {selected && !editable && (
          <>
            <SelectionHandle x={endpoints.source.x} y={endpoints.source.y} />
            <SelectionHandle x={endpoints.target.x} y={endpoints.target.y} />
          </>
        )}
        {editingLabel ? (
          <input
            autoFocus
            className="nodrag nopan absolute w-32 rounded border border-accent bg-surface-2 px-1.5 py-0.5 text-center text-fg outline-none"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'all',
              zIndex: 5,
              fontSize: labelFontSize,
              fontFamily: labelFontFamily,
              fontWeight: labelBold ? 700 : undefined,
              fontStyle: labelItalic ? 'italic' : undefined,
              textDecoration: labelUnderline ? 'underline' : undefined,
              color: labelColor,
              background: labelBg,
            }}
            value={labelDraft}
            onChange={(e) => setLabelDraft(e.target.value)}
            onBlur={() => {
              updateEdgeData(id, { label: labelDraft.trim() || undefined });
              requestEdgeLabelEdit(null);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                updateEdgeData(id, { label: labelDraft.trim() || undefined });
                requestEdgeLabelEdit(null);
              } else if (e.key === 'Escape') {
                requestEdgeLabelEdit(null);
              }
            }}
            onPointerDown={(e) => e.stopPropagation()}
          />
        ) : edgeLabel ? (
          <div
            className={`nodrag nopan absolute rounded px-1.5 py-0.5 ${
              selected ? 'ring-1 ring-accent/60' : ''
            }`}
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'all',
              cursor: editable ? 'text' : 'default',
              fontSize: labelFontSize,
              fontFamily: labelFontFamily,
              fontWeight: labelBold ? 700 : undefined,
              fontStyle: labelItalic ? 'italic' : undefined,
              textDecoration: labelUnderline ? 'underline' : undefined,
              color: labelColor ?? (selected ? 'var(--color-fg)' : 'var(--color-fg-mute)'),
              background: labelBg,
            }}
            onDoubleClick={(e) => {
              if (!editable) return;
              e.stopPropagation();
              requestEdgeLabelEdit(id);
            }}
          >
            {String(edgeLabel)}
          </div>
        ) : null}
      </EdgeLabelRenderer>
    </>
  );
}

function SelectionHandle({ x, y }: { x: number; y: number }) {
  return (
    <div
      className="pointer-events-none absolute size-2 rounded-[1px] border border-fg bg-surface-2 shadow-sm"
      style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}
    />
  );
}

function DragHandle({
  x,
  y,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: {
  x: number;
  y: number;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
}) {
  return (
    <div
      className="nopan nodrag absolute size-[14px] cursor-grab rounded-[2px] border-2 border-fg bg-surface-2 shadow-md active:cursor-grabbing"
      style={{
        transform: `translate(-50%, -50%) translate(${x}px, ${y}px)`,
        pointerEvents: 'all',
        zIndex: 2,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}

function MidHandle({
  x,
  y,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: {
  x: number;
  y: number;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
}) {
  return (
    <div
      className="nopan nodrag absolute size-2.5 cursor-crosshair rounded-full border border-dashed border-accent/80 bg-surface-2/90"
      style={{
        transform: `translate(-50%, -50%) translate(${x}px, ${y}px)`,
        pointerEvents: 'all',
        zIndex: 1,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      title="拖拽以添加航点"
    />
  );
}

export default memo(MindEdgeComponent);
