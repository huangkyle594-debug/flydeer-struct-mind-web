import { listShapes } from '../../flow/shapes';
import { useWorkspaceStore } from '../../stores/workspaceStore';

const FILL_PRESETS = [
  { label: '默认', value: 'surface-2' },
  { label: '加深', value: 'surface-3' },
  { label: '强调', value: 'accent' },
  { label: '无', value: 'none' },
];

const STROKE_PRESETS = [
  { label: '默认', value: 'line-strong' },
  { label: '弱', value: 'line' },
  { label: '强调', value: 'accent' },
  { label: '无', value: 'none' },
];

/** 格式面板：改当前选中 cell 的 style，不改形状定义 */
export default function FormatPanel() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const selectedNodeId = useWorkspaceStore((s) => s.selectedNodeId);
  const updateNodeStyle = useWorkspaceStore((s) => s.updateNodeStyle);
  const updateNodeData = useWorkspaceStore((s) => s.updateNodeData);

  const graph = activeGraphId ? graphs[activeGraphId] : null;
  const node = graph?.nodes.find((n) => n.id === selectedNodeId);
  if (!node) return null;

  const style = node.data.style;
  const shapes = listShapes();
  const inputCls =
    'w-full rounded-md border border-line-strong bg-surface-1 px-2 py-1.5 text-sm text-fg outline-none focus:border-accent';

  return (
    <div className="space-y-4 p-4">
      <div>
        <label className="mb-1 block text-sm text-fg-mute">形状</label>
        <select
          className={inputCls}
          value={String(style.shape ?? 'roundRect')}
          onChange={(e) => updateNodeStyle(node.id, { shape: e.target.value })}
        >
          {shapes.map((s) => (
            <option key={s.name} value={s.name}>
              {s.title}
            </option>
          ))}
        </select>
      </div>

      <div>
        <p className="mb-1.5 text-sm text-fg-mute">填充</p>
        <div className="flex flex-wrap gap-1.5">
          {FILL_PRESETS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => updateNodeStyle(node.id, { fillColor: p.value })}
              className={`rounded-md border px-2 py-1 text-xs ${
                style.fillColor === p.value
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line-strong text-fg-mute hover:bg-surface-3'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-sm text-fg-mute">描边</p>
        <div className="flex flex-wrap gap-1.5">
          {STROKE_PRESETS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => updateNodeStyle(node.id, { strokeColor: p.value })}
              className={`rounded-md border px-2 py-1 text-xs ${
                style.strokeColor === p.value
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line-strong text-fg-mute hover:bg-surface-3'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="mb-1 block text-sm text-fg-mute">描边宽度</label>
        <input
          type="number"
          min={0}
          max={8}
          step={0.5}
          className={inputCls}
          value={Number(style.strokeWidth ?? 1.5)}
          onChange={(e) => updateNodeStyle(node.id, { strokeWidth: Number(e.target.value) })}
        />
      </div>

      <div>
        <label className="mb-1 block text-sm text-fg-mute">字号</label>
        <input
          type="number"
          min={10}
          max={32}
          className={inputCls}
          value={Number(style.fontSize ?? 13)}
          onChange={(e) => updateNodeStyle(node.id, { fontSize: Number(e.target.value) })}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['bold', '粗体'],
            ['italic', '斜体'],
            ['underline', '下划线'],
            ['dashed', '虚线'],
            ['shadow', '阴影'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => updateNodeStyle(node.id, { [key]: !style[key] })}
            className={`rounded-md border px-2 py-1 text-xs ${
              style[key]
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-line-strong text-fg-mute hover:bg-surface-3'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div>
        <label className="mb-1 block text-sm text-fg-mute">对齐</label>
        <div className="flex gap-1">
          {(['left', 'center', 'right'] as const).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => updateNodeStyle(node.id, { align: a })}
              className={`flex-1 rounded-md border px-2 py-1 text-xs ${
                (style.align ?? 'center') === a
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line-strong text-fg-mute hover:bg-surface-3'
              }`}
            >
              {a === 'left' ? '左' : a === 'center' ? '中' : '右'}
            </button>
          ))}
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm text-fg-mute">
        <input
          type="checkbox"
          checked={Boolean(node.data.locked)}
          onChange={(e) => updateNodeData(node.id, { locked: e.target.checked || undefined })}
        />
        锁定节点
      </label>
    </div>
  );
}
