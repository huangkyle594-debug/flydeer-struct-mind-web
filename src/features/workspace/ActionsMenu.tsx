import { useEffect, useRef, useState } from 'react';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import {
  exportAtlasFile,
  exportGraphFile,
  isGraphFile,
  readJsonFile,
  remapGraphImport,
} from '../../services/importExport';

/** 顶栏「操作」菜单：保存当前图 / 全部保存 / 导出 / 导入 */
export default function ActionsMenu() {
  const atlas = useWorkspaceStore((s) => s.atlas);
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const mode = useWorkspaceStore((s) => s.mode);
  const dirtyGraphIds = useWorkspaceStore((s) => s.dirtyGraphIds);
  const saving = useWorkspaceStore((s) => s.saving);
  const saveActiveGraph = useWorkspaceStore((s) => s.saveActiveGraph);
  const saveAllDirty = useWorkspaceStore((s) => s.saveAllDirty);
  const addImportedGraph = useWorkspaceStore((s) => s.addImportedGraph);

  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [open]);

  async function handleImportFile(file: File) {
    if (!atlas) return;
    setError('');
    try {
      const data = await readJsonFile(file);
      if (!isGraphFile(data)) {
        setError('请选择导出的单图 JSON（struct-mind/graph）');
        return;
      }
      await addImportedGraph(remapGraphImport(data, atlas.id));
    } catch {
      setError('无法解析该文件');
    }
  }

  const activeGraph = activeGraphId ? graphs[activeGraphId] : null;
  const dirtyCount = Object.keys(dirtyGraphIds).length;
  const activeDirty = activeGraphId !== null && Boolean(dirtyGraphIds[activeGraphId]);
  const editing = mode === 'edit';
  const itemCls =
    'flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-fg hover:bg-white/5 disabled:opacity-40';

  return (
    <div ref={menuRef} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-1.5 rounded-md border border-line-strong bg-surface-2 px-3 py-1.5 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg"
      >
        操作
        {dirtyCount > 0 && (
          <span
            title={`${dirtyCount} 张图未保存`}
            className="rounded-full bg-accent/15 px-1.5 py-px font-mono text-[10px] font-medium text-accent"
          >
            {dirtyCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1 w-52 overflow-hidden rounded-lg border border-line-strong bg-surface-3 py-1 shadow-lg shadow-black/40"
        >
          <button
            className={itemCls}
            disabled={!editing || !activeGraph || !activeDirty || saving}
            title={!editing ? '编辑模式下可保存' : undefined}
            onClick={() => {
              setOpen(false);
              void saveActiveGraph();
            }}
          >
            {saving ? '保存中…' : '保存当前图'}
            <kbd className="ml-auto font-mono text-[10px] text-fg-faint">⌘S</kbd>
          </button>
          <button
            className={itemCls}
            disabled={!editing || dirtyCount === 0 || saving}
            title={!editing ? '编辑模式下可保存' : undefined}
            onClick={() => {
              setOpen(false);
              void saveAllDirty();
            }}
          >
            全部保存{dirtyCount > 0 ? `（${dirtyCount}）` : ''}
            <kbd className="ml-auto font-mono text-[10px] text-fg-faint">⇧⌘S</kbd>
          </button>
          <div className="my-1 border-t border-line" />
          <button
            className={itemCls}
            disabled={!activeGraph}
            onClick={() => {
              if (activeGraph) exportGraphFile(activeGraph);
              setOpen(false);
            }}
          >
            导出当前图
          </button>
          <button
            className={itemCls}
            onClick={() => {
              if (atlas) exportAtlasFile(atlas, Object.values(graphs));
              setOpen(false);
            }}
          >
            导出整个图集
          </button>
          <div className="my-1 border-t border-line" />
          <button
            className={itemCls}
            disabled={!editing}
            title={!editing ? '编辑模式下可导入' : undefined}
            onClick={() => {
              fileRef.current?.click();
              setOpen(false);
            }}
          >
            导入图 JSON…
          </button>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleImportFile(file);
          e.target.value = '';
        }}
      />

      {error && (
        <p className="absolute right-0 top-full z-30 mt-1 w-56 rounded-md border border-danger/30 bg-surface-3 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
