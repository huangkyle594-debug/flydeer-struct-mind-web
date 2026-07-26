import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAtlasStore } from '../stores/atlasStore';
import { storage } from '../services/storage';
import {
  exportAtlasFile,
  isAtlasFile,
  readJsonFile,
  remapAtlasImport,
} from '../services/importExport';
import AtlasCard from '../features/atlas/AtlasCard';
import AtlasFormModal from '../features/atlas/AtlasFormModal';
import type { Atlas, Graph } from '../types';

export default function HomePage() {
  const navigate = useNavigate();
  const { atlases, graphMetas, loaded, load, createAtlas, updateAtlas, deleteAtlas, addImportedAtlas } =
    useAtlasStore();
  const [keyword, setKeyword] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Atlas | null>(null);
  const [importError, setImportError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void load();
  }, [load]);

  const kw = keyword.trim().toLowerCase();

  const filteredAtlases = useMemo(() => {
    if (!kw) return atlases;
    return atlases.filter(
      (a) => a.name.toLowerCase().includes(kw) || a.description.toLowerCase().includes(kw),
    );
  }, [atlases, kw]);

  /** 搜索命中的图（跨图集），点击直达工作区并打开该图 */
  const matchedGraphs = useMemo(() => {
    if (!kw) return [];
    return atlases.flatMap((atlas) =>
      (graphMetas[atlas.id] ?? [])
        .filter((g) => g.name.toLowerCase().includes(kw))
        .map((g) => ({ graph: g, atlas })),
    );
  }, [atlases, graphMetas, kw]);

  async function handleExport(atlas: Atlas) {
    const graphs = (
      await Promise.all(atlas.graphIds.map((id) => storage.getGraph(id)))
    ).filter((g): g is Graph => g !== null);
    exportAtlasFile(atlas, graphs);
  }

  async function handleImportFile(file: File) {
    setImportError('');
    try {
      const data = await readJsonFile(file);
      if (!isAtlasFile(data)) {
        setImportError('文件格式不正确，请选择导出的图集 JSON（struct-mind/atlas）。');
        return;
      }
      const { atlas, graphs } = remapAtlasImport(data);
      await addImportedAtlas(atlas, graphs);
    } catch {
      setImportError('无法解析该文件，请确认是有效的 JSON。');
    }
  }

  return (
    <div className="min-h-full">
      <header className="border-b border-line bg-surface-1">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-6 py-4">
          <h1 className="font-display text-lg font-bold tracking-tight text-fg">
            飞天小鹭
            <span className="ml-2 font-mono text-xs font-normal text-accent">/struct-mind</span>
          </h1>
          <div className="ml-auto w-full max-w-xs">
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索图集或图…"
              aria-label="搜索图集或图"
              className="w-full rounded-md border border-line-strong bg-surface-0 px-3 py-1.5 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="mb-6 flex items-center gap-2">
          <button
            onClick={() => setCreating(true)}
            className="rounded-md bg-accent-deep px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover"
          >
            + 新建图集
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="rounded-md border border-line-strong bg-surface-2 px-3.5 py-2 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg"
          >
            导入图集
          </button>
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
        </div>

        {importError && (
          <p className="mb-4 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
            {importError}
          </p>
        )}

        {kw && matchedGraphs.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-2 font-mono text-xs uppercase tracking-wider text-fg-faint">
              匹配的图
            </h2>
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface-2">
              {matchedGraphs.map(({ graph, atlas }) => (
                <li key={graph.id}>
                  <Link
                    to={`/atlas/${atlas.id}?graph=${graph.id}`}
                    className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-surface-3"
                  >
                    <span className="font-medium text-fg">{graph.name}</span>
                    <span className="font-mono text-xs text-fg-faint">· {atlas.name}</span>
                    <span className="ml-auto font-mono text-xs text-fg-faint">
                      {graph.nodeCount} 节点
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {kw && <h2 className="mb-2 font-mono text-xs uppercase tracking-wider text-fg-faint">图集</h2>}

        {loaded && filteredAtlases.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line-strong px-6 py-16 text-center">
            <p className="text-sm text-fg-mute">
              {kw ? '没有匹配的图集。' : '还没有图集。新建一个图集，开始搭建你的结构化思维导图。'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredAtlases.map((atlas) => (
              <AtlasCard
                key={atlas.id}
                atlas={atlas}
                graphCount={atlas.graphIds.length}
                onRename={() => setEditing(atlas)}
                onExport={() => void handleExport(atlas)}
                onDelete={() => {
                  if (window.confirm(`删除图集「${atlas.name}」及其全部 ${atlas.graphIds.length} 张图？此操作不可恢复。`)) {
                    void deleteAtlas(atlas.id);
                  }
                }}
              />
            ))}
          </div>
        )}
      </main>

      <AtlasFormModal
        open={creating}
        title="新建图集"
        submitText="创建并打开"
        onClose={() => setCreating(false)}
        onSubmit={(name, description) => {
          setCreating(false);
          void createAtlas(name, description).then((atlas) => navigate(`/atlas/${atlas.id}`));
        }}
      />

      <AtlasFormModal
        open={editing !== null}
        title="编辑图集"
        submitText="保存"
        initialName={editing?.name}
        initialDescription={editing?.description}
        onClose={() => setEditing(null)}
        onSubmit={(name, description) => {
          if (editing) void updateAtlas(editing.id, { name, description });
          setEditing(null);
        }}
      />
    </div>
  );
}
