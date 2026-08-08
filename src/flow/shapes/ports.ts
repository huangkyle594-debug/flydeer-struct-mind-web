import { Position } from '@xyflow/react';
import type { PortConstraint } from '../../types';

/** 四向固定端口（边中点） */
export const FOUR_WAY: PortConstraint[] = [
  { id: 'n', x: 0.5, y: 0, side: Position.Top },
  { id: 'e', x: 1, y: 0.5, side: Position.Right },
  { id: 's', x: 0.5, y: 1, side: Position.Bottom },
  { id: 'w', x: 0, y: 0.5, side: Position.Left },
];

/** 圆形八向端口（每 45°，落在圆周上） */
const Q = Math.SQRT2 / 4; // ≈ 0.3536，圆心 0.5 半径 0.5 时对角线偏移
export const CIRCLE_8: PortConstraint[] = [
  { id: 'n', x: 0.5, y: 0, side: Position.Top },
  { id: 'ne', x: 0.5 + Q, y: 0.5 - Q, side: Position.Top },
  { id: 'e', x: 1, y: 0.5, side: Position.Right },
  { id: 'se', x: 0.5 + Q, y: 0.5 + Q, side: Position.Bottom },
  { id: 's', x: 0.5, y: 1, side: Position.Bottom },
  { id: 'sw', x: 0.5 - Q, y: 0.5 + Q, side: Position.Bottom },
  { id: 'w', x: 0, y: 0.5, side: Position.Left },
  { id: 'nw', x: 0.5 - Q, y: 0.5 - Q, side: Position.Top },
];

/** 菱形八向：四顶点 + 四边中点 */
export const DIAMOND_8: PortConstraint[] = [
  { id: 'n', x: 0.5, y: 0, side: Position.Top },
  { id: 'ne', x: 0.75, y: 0.25, side: Position.Top },
  { id: 'e', x: 1, y: 0.5, side: Position.Right },
  { id: 'se', x: 0.75, y: 0.75, side: Position.Bottom },
  { id: 's', x: 0.5, y: 1, side: Position.Bottom },
  { id: 'sw', x: 0.25, y: 0.75, side: Position.Bottom },
  { id: 'w', x: 0, y: 0.5, side: Position.Left },
  { id: 'nw', x: 0.25, y: 0.25, side: Position.Top },
];

/** 三角形六向：三顶点 + 三边中点（顶角朝上） */
export const TRIANGLE_6: PortConstraint[] = [
  { id: 'n', x: 0.5, y: 0, side: Position.Top },
  { id: 'ne', x: 0.75, y: 0.5, side: Position.Right },
  { id: 'se', x: 1, y: 1, side: Position.Bottom },
  { id: 's', x: 0.5, y: 1, side: Position.Bottom },
  { id: 'sw', x: 0, y: 1, side: Position.Bottom },
  { id: 'nw', x: 0.25, y: 0.5, side: Position.Left },
];

/**
 * 矩形密端口：每边 5 点（含角），共 16 个。
 * 角点挂在顶/底边上，避免左右边重复。
 */
export const RECT_DENSE: PortConstraint[] = [
  // 顶边：左 → 右
  { id: 'n0', x: 0, y: 0, side: Position.Top },
  { id: 'n1', x: 0.25, y: 0, side: Position.Top },
  { id: 'n2', x: 0.5, y: 0, side: Position.Top },
  { id: 'n3', x: 0.75, y: 0, side: Position.Top },
  { id: 'n4', x: 1, y: 0, side: Position.Top },
  // 右边（不含角）
  { id: 'e1', x: 1, y: 0.25, side: Position.Right },
  { id: 'e2', x: 1, y: 0.5, side: Position.Right },
  { id: 'e3', x: 1, y: 0.75, side: Position.Right },
  // 底边：从左到右
  { id: 's0', x: 0, y: 1, side: Position.Bottom },
  { id: 's1', x: 0.25, y: 1, side: Position.Bottom },
  { id: 's2', x: 0.5, y: 1, side: Position.Bottom },
  { id: 's3', x: 0.75, y: 1, side: Position.Bottom },
  { id: 's4', x: 1, y: 1, side: Position.Bottom },
  // 左边（不含角）
  { id: 'w1', x: 0, y: 0.25, side: Position.Left },
  { id: 'w2', x: 0, y: 0.5, side: Position.Left },
  { id: 'w3', x: 0, y: 0.75, side: Position.Left },
];

/**
 * 步骤（chevron）：落在六边形轮廓上（静态近似，缺省 size≈0.18w）。
 * 动态版本见 extended.stepPorts。
 */
export const STEP_8: PortConstraint[] = [
  { id: 'nw', x: 0, y: 0, side: Position.Top },
  { id: 'n', x: 0.4, y: 0, side: Position.Top },
  { id: 'ne', x: 0.9, y: 0.25, side: Position.Right },
  { id: 'e', x: 1, y: 0.5, side: Position.Right },
  { id: 'se', x: 0.9, y: 0.75, side: Position.Right },
  { id: 's', x: 0.4, y: 1, side: Position.Bottom },
  { id: 'sw', x: 0, y: 1, side: Position.Bottom },
  { id: 'w', x: 0.18, y: 0.5, side: Position.Left },
];

/**
 * 数据库（圆柱）：顶/底弧中点 + 左右立面（含椭圆赤道）。
 * y=0.15/0.85 对应默认 size≈0.13h 的顶底椭圆赤道附近。
 */
export const CYLINDER_8: PortConstraint[] = [
  { id: 'n', x: 0.5, y: 0, side: Position.Top },
  { id: 'ne', x: 1, y: 0.15, side: Position.Right },
  { id: 'e', x: 1, y: 0.5, side: Position.Right },
  { id: 'se', x: 1, y: 0.85, side: Position.Right },
  { id: 's', x: 0.5, y: 1, side: Position.Bottom },
  { id: 'sw', x: 0, y: 0.85, side: Position.Left },
  { id: 'w', x: 0, y: 0.5, side: Position.Left },
  { id: 'nw', x: 0, y: 0.15, side: Position.Left },
];
