import { useMemo } from 'react';
import {
  BaseEdge,
  getBezierPath,
  useConnection,
  type ConnectionLineComponentProps,
} from '@xyflow/react';
import { useWorkspaceStore } from '../stores/workspaceStore';
import { snapPointerToNodePerimeter } from './edgeEndpoints';

/** 连接预览线：终点吸附到附近节点轮廓 */
export default function SnapConnectionLine({
  fromX,
  fromY,
  toX,
  toY,
}: ConnectionLineComponentProps) {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const connection = useConnection();
  const nodes = (activeGraphId ? graphs[activeGraphId]?.nodes : undefined) ?? [];

  const end = useMemo(() => {
    const pointer = { x: toX, y: toY };
    const fromId = connection.inProgress ? connection.fromNode?.id : undefined;
    const snap = snapPointerToNodePerimeter(nodes, pointer, {
      excludeId: fromId,
      radius: 64,
    });
    if (snap) return snap.point;
    return pointer;
  }, [nodes, toX, toY, connection]);

  const [path] = getBezierPath({
    sourceX: fromX,
    sourceY: fromY,
    targetX: end.x,
    targetY: end.y,
  });

  return (
    <BaseEdge
      path={path}
      style={{ stroke: '#3a4c59', strokeWidth: 1.5 }}
    />
  );
}
