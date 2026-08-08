import { useMemo, useState } from 'react';
import type { NodeRef } from '../../types';
import { useWorkspaceStore, getGraphPath } from '../../stores/workspaceStore';
import { toSafeHref, hrefHostname } from '../../utils/url';
import Modal from '../../components/Modal';

interface NodeRefPickerProps {
  open: boolean;
  sourceNodeId: string;
  initialKind?: 'node' | 'url';
  onClose: () => void;
  onConfirm: (ref: NodeRef) => void;
}

/** 双 Tab 指向选择器：图集内节点 / 外部链接 */
export default function NodeRefPicker({
  open,
  sourceNodeId,
  initialKind = 'node',
  onClose,
  onConfirm,
}: NodeRefPickerProps) {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const [tab, setTab] = useState<'node' | 'url'>(initialKind);
  const [query, setQuery] = useState('');
  const [manualGraphId, setManualGraphId] = useState('');
  const [manualNodeId, setManualNodeId] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [href, setHref] = useState('');
  const [urlLabel, setUrlLabel] = useState('');
  const [urlError, setUrlError] = useState('');

  const candidates = useMemo(() => {
    const rows: { graphId: string; graphPath: string; nodeId: string; label: string; description: string }[] = [];
    for (const graph of Object.values(graphs)) {
      if (graph.loaded === false) continue;
      const path = getGraphPath(graphs, graph.id)
        .map((g) => g.name)
        .join(' / ');
      for (const node of graph.nodes) {
        if (node.id === sourceNodeId) continue;
        const label = node.data.label || '未命名';
        const description = node.data.description ?? '';
        if (
          query &&
          !label.includes(query) &&
          !description.includes(query) &&
          !path.includes(query)
        ) {
          continue;
        }
        rows.push({
          graphId: graph.id,
          graphPath: path || graph.name,
          nodeId: node.id,
          label,
          description,
        });
      }
    }
    return rows;
  }, [graphs, query, sourceNodeId]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof candidates>();
    for (const row of candidates) {
      const list = map.get(row.graphPath) ?? [];
      list.push(row);
      map.set(row.graphPath, list);
    }
    return [...map.entries()];
  }, [candidates]);

  if (!open) return null;

  return (
    <Modal open={open} onClose={onClose} title="添加指向">
      <div className="flex gap-1 border-b border-line pb-2">
        {(['node', 'url'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-md px-3 py-1.5 text-sm ${
              tab === k ? 'bg-accent/15 text-accent' : 'text-fg-mute hover:bg-surface-3'
            }`}
          >
            {k === 'node' ? '图集内节点' : '外部链接'}
          </button>
        ))}
      </div>

      {tab === 'node' ? (
        <div className="mt-3 space-y-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索图集内节点…"
            className="nokey w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          />
          <div className="max-h-64 space-y-3 overflow-y-auto">
            {grouped.length === 0 && (
              <p className="text-sm text-fg-faint">暂无可选节点（仅显示已加载的图）</p>
            )}
            {grouped.map(([path, rows]) => (
              <div key={path}>
                <p className="mb-1 truncate font-mono text-[11px] text-fg-faint">{path}</p>
                <div className="space-y-1">
                  {rows.map((row) => (
                    <button
                      key={`${row.graphId}:${row.nodeId}`}
                      type="button"
                      onClick={() => {
                        onConfirm({
                          kind: 'node',
                          graphId: row.graphId,
                          nodeId: row.nodeId,
                          labelSnapshot: row.label,
                        });
                        onClose();
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface-3"
                    >
                      <span className="size-1.5 shrink-0 rounded-full bg-accent" />
                      <span className="truncate text-fg">{row.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="text-xs text-accent underline-offset-2 hover:underline"
          >
            {showManual ? '收起手动输入' : '手动输入 id'}
          </button>
          {showManual && (
            <div className="space-y-2 rounded-md border border-line bg-surface-1 p-3">
              <input
                value={manualGraphId}
                onChange={(e) => setManualGraphId(e.target.value)}
                placeholder="graphId（gph_…）"
                className="nokey w-full rounded-md border border-line-strong bg-surface-2 px-2 py-1.5 font-mono text-xs text-fg outline-none focus:border-accent"
              />
              <input
                value={manualNodeId}
                onChange={(e) => setManualNodeId(e.target.value)}
                placeholder="nodeId（nod_…）"
                className="nokey w-full rounded-md border border-line-strong bg-surface-2 px-2 py-1.5 font-mono text-xs text-fg outline-none focus:border-accent"
              />
              <button
                type="button"
                disabled={!manualGraphId.trim() || !manualNodeId.trim()}
                onClick={() => {
                  onConfirm({
                    kind: 'node',
                    graphId: manualGraphId.trim(),
                    nodeId: manualNodeId.trim(),
                  });
                  onClose();
                }}
                className="rounded-md bg-accent-deep px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-40"
              >
                确认
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <div>
            <label className="mb-1 block text-sm text-fg-mute">网址</label>
            <input
              value={href}
              onChange={(e) => {
                setHref(e.target.value);
                setUrlError('');
              }}
              placeholder="https://…"
              className="nokey w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm text-fg-mute">备注（可选）</label>
            <input
              value={urlLabel}
              onChange={(e) => setUrlLabel(e.target.value)}
              placeholder="显示在角标提示上"
              className="nokey w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent"
            />
          </div>
          <p className="text-xs text-fg-faint">仅支持 http / https</p>
          {urlError && <p className="text-xs text-danger">{urlError}</p>}
          <button
            type="button"
            onClick={() => {
              const safe = toSafeHref(href);
              if (!safe) {
                setUrlError('请输入合法的 http/https 网址');
                return;
              }
              onConfirm({
                kind: 'url',
                href: safe,
                labelSnapshot: urlLabel.trim() || hrefHostname(safe) || safe,
              });
              onClose();
            }}
            className="rounded-md bg-accent-deep px-3 py-2 text-sm font-medium text-white hover:bg-accent-hover"
          >
            确认
          </button>
        </div>
      )}
    </Modal>
  );
}
