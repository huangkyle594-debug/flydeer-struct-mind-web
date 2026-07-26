import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { GraphRefNode } from '../types';
import { useWorkspaceStore } from '../stores/workspaceStore';

/** 图节点：引用图集内另一张图，双击进入。双层边框 + 图标以区分基础节点 */
export default memo(function GraphNode({ data, isConnectable }: NodeProps<GraphRefNode>) {
  const targetGraph = useWorkspaceStore((s) => (data.graphId ? s.graphs[data.graphId] : undefined));

  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={isConnectable} />
      <div className="sm-node-card min-w-36 max-w-56 rounded-lg border border-accent/50 bg-surface-2 p-1 shadow-sm shadow-black/30 transition-[border-color,box-shadow]">
        <div className="rounded-md border border-dashed border-accent/30 bg-accent/5 px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <svg viewBox="0 0 16 16" className="size-3.5 shrink-0 text-accent" fill="none">
              <circle cx="4" cy="4" r="1.8" fill="currentColor" />
              <circle cx="12" cy="7" r="1.8" fill="currentColor" />
              <circle cx="5.5" cy="12" r="1.8" fill="currentColor" />
              <path d="M5.5 4.8 10.5 6.5M10.6 8.3 7 11" stroke="currentColor" strokeWidth="1.1" />
            </svg>
            <span className="truncate text-sm font-medium text-fg">
              {data.label || '子图'}
            </span>
          </div>
          <div className="mt-1 truncate font-mono text-[11px] text-accent/80">
            {targetGraph ? `↳ ${targetGraph.name}` : '未链接目标图'}
          </div>
        </div>
      </div>
      <Handle type="source" position={Position.Right} isConnectable={isConnectable} />
    </>
  );
});
