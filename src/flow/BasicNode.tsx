import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { BasicNode as BasicNodeType } from '../types';

export default memo(function BasicNode({ data, isConnectable }: NodeProps<BasicNodeType>) {
  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={isConnectable} />
      <div className="sm-node-card min-w-32 max-w-56 rounded-lg border border-line-strong bg-surface-2 px-3.5 py-2.5 shadow-sm shadow-black/30 transition-[border-color,box-shadow]">
        <div className="text-sm font-medium text-fg">{data.label || '未命名'}</div>
        {data.description && (
          <div className="mt-1 line-clamp-2 text-xs leading-relaxed text-fg-mute">
            {data.description}
          </div>
        )}
      </div>
      <Handle type="source" position={Position.Right} isConnectable={isConnectable} />
    </>
  );
});
