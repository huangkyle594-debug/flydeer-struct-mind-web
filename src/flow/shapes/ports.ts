import { Position } from '@xyflow/react';
import type { PortConstraint } from '../../types';

/** 四向固定端口 */
export const FOUR_WAY: PortConstraint[] = [
  { id: 'n', x: 0.5, y: 0, side: Position.Top },
  { id: 'e', x: 1, y: 0.5, side: Position.Right },
  { id: 's', x: 0.5, y: 1, side: Position.Bottom },
  { id: 'w', x: 0, y: 0.5, side: Position.Left },
];
