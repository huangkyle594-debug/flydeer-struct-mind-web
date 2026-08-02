import { useEffect, useMemo, useRef, useState } from 'react';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import Modal from '../../components/Modal';

/** 根图多到该数量时，下拉内显示过滤输入框 */
const FILTER_THRESHOLD = 7;

/** 图下拉选择器：列出图集下的根图，首项固定为「新建一张图」 */
export default function GraphSelector() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const openGraphIds = useWorkspaceStore((s) => s.openGraphIds);
  const openGraph = useWorkspaceStore((s) => s.openGraph);
  const createGraph = useWorkspaceStore((s) => s.createGraph);
  const mode = useWorkspaceStore((s) => s.mode);

  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  const rootGraphs = useMemo(
    () =>
      Object.values(graphs)
        .filter((g) => g.parentGraphId === null)
        .sort((a, b) => a.createdAt - b.createdAt),
    [graphs],
  );

  const kw = keyword.trim().toLowerCase();
  const filtered = kw ? rootGraphs.filter((g) => g.name.toLowerCase().includes(kw)) : rootGraphs;

  useEffect(() => {
    if (!open) return;
    setKeyword('');
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [open]);

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex items-center gap-1.5 rounded-md border border-line-strong bg-surface-2 px-2.5 py-1.5 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg"
      >
        打开图
        <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 z-30 mt-1 w-60 overflow-hidden rounded-lg border border-line-strong bg-surface-3 py-1 shadow-lg shadow-black/40">
          <button
            disabled={mode !== 'edit'}
            title={mode !== 'edit' ? '编辑模式下可新建' : undefined}
            onClick={() => {
              setOpen(false);
              setName('');
              setCreating(true);
            }}
            className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-sm font-medium text-accent hover:bg-white/5 disabled:opacity-40"
          >
            <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M8 3v10M3 8h10" />
            </svg>
            新建一张图
          </button>
          <div className="my-1 border-t border-line" />

          {rootGraphs.length >= FILTER_THRESHOLD && (
            <div className="px-2 pb-1.5">
              <input
                autoFocus
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="过滤图名称…"
                className="w-full rounded-md border border-line-strong bg-surface-1 px-2 py-1 text-sm text-fg outline-none placeholder:text-fg-faint focus:border-accent"
              />
            </div>
          )}

          <div role="listbox" aria-label="图集内的图" className="max-h-64 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="px-3 py-3 text-center text-sm text-fg-faint">
                {rootGraphs.length === 0 ? '图集内暂无图，可新建' : '没有匹配的图'}
              </p>
            ) : (
              filtered.map((graph) => {
                const opened = openGraphIds.includes(graph.id);
                return (
                  <button
                    key={graph.id}
                    role="option"
                    aria-selected={opened}
                    onClick={() => {
                      openGraph(graph.id);
                      setOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-fg hover:bg-white/5"
                  >
                    <span className="max-w-44 truncate">{graph.name}</span>
                    {opened && (
                      <span className="ml-auto shrink-0 rounded bg-accent/10 px-1.5 py-px font-mono text-[10px] text-accent">
                        已打开
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      <Modal open={creating} title="新建一张图" onClose={() => setCreating(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            setCreating(false);
            void createGraph(name.trim(), null).then((g) => openGraph(g.id));
          }}
          className="space-y-4"
        >
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="图的名称"
            className="w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="rounded-md px-3.5 py-2 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="rounded-md bg-accent-deep px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-40"
            >
              创建并打开
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
