import { useReactFlow } from '@xyflow/react';
import type { XYPosition } from '@xyflow/react';
import type { MindNodeType } from '../../types';
import { useWorkspaceStore } from '../../stores/workspaceStore';

export const NODE_DRAG_MIME = 'application/struct-mind-node';

interface NodePaletteProps {
  /** 图节点需要先选择链接目标，由父级弹窗处理 */
  onRequestGraphNode: (position: XYPosition) => void;
}

const items: { type: MindNodeType; name: string; hint: string }[] = [
  { type: 'basic', name: '基础节点', hint: '标题 + 描述' },
  { type: 'graph', name: '图节点', hint: '嵌套另一张图' },
];

/** 编辑模式下的左侧节点面板：拖拽到画布，或点击添加到视野中心 */
export default function NodePalette({ onRequestGraphNode }: NodePaletteProps) {
  const addNode = useWorkspaceStore((s) => s.addNode);
  const { screenToFlowPosition } = useReactFlow();

  function centerPosition(): XYPosition {
    return screenToFlowPosition({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    });
  }

  function handleAdd(type: MindNodeType) {
    const position = centerPosition();
    if (type === 'graph') onRequestGraphNode(position);
    else addNode('basic', position);
  }

  return (
    <aside className="flex w-44 shrink-0 flex-col gap-2 border-r border-line bg-surface-1 p-3">
      <p className="font-mono text-[11px] uppercase tracking-wider text-fg-faint">节点</p>
      {items.map((item) => (
        <button
          key={item.type}
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData(NODE_DRAG_MIME, item.type);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onClick={() => handleAdd(item.type)}
          title="拖拽到画布，或点击添加"
          className={`cursor-grab rounded-lg border px-3 py-2.5 text-left transition-colors active:cursor-grabbing ${
            item.type === 'graph'
              ? 'border-accent/30 bg-accent/5 hover:bg-accent/10'
              : 'border-line-strong bg-surface-2 hover:bg-surface-3'
          }`}
        >
          <div className="text-sm font-medium text-fg">{item.name}</div>
          <div className="mt-0.5 text-xs text-fg-faint">{item.hint}</div>
        </button>
      ))}
      <p className="mt-auto text-[11px] leading-relaxed text-fg-faint">
        拖拽或点击添加节点；节点间从右侧拉线连接。
      </p>
    </aside>
  );
}
