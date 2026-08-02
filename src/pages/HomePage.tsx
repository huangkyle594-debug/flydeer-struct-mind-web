import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import logoUrl from '../assets/logo.png';
import type { AtlasListEntry } from '../types';
import { useAuthStore } from '../stores/authStore';
import {
  createAtlas,
  fetchAtlasPage,
  fetchTags,
  removeAtlas,
  submitForReview,
  updateAtlasInfo,
} from '../api/structMind';
import { isApiError } from '../lib/apiError';
import {
  importAtlasLocal,
  isAtlasFile,
  isLocalImportedAtlasId,
  readJsonFile,
} from '../services/importExport';
import { storage } from '../services/storage';
import AtlasListItem from '../features/atlas/AtlasListItem';
import AtlasFormModal from '../features/atlas/AtlasFormModal';
import UserMenu from '../features/auth/UserMenu';

interface Filters {
  keyword: string;
  editableOnly: boolean;
  tags: string[];
}

function errorMessage(err: unknown, fallback: string): string {
  if (isApiError(err)) return err.message || fallback;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export default function HomePage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const status = useAuthStore((s) => s.status);

  const [keywordInput, setKeywordInput] = useState('');
  const [filters, setFilters] = useState<Filters>({ keyword: '', editableOnly: false, tags: [] });
  const [allTags, setAllTags] = useState<string[]>([]);

  const [items, setItems] = useState<AtlasListEntry[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);

  const [creating, setCreating] = useState(false);
  const [editingInfo, setEditingInfo] = useState<AtlasListEntry | null>(null);
  const [toast, setToast] = useState('');
  const [importError, setImportError] = useState('');

  const fileRef = useRef<HTMLInputElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const requestSeq = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3000);
  }

  const loadPage = useCallback(async (targetPage: number, f: Filters) => {
    const seq = ++requestSeq.current;
    setLoading(true);
    try {
      const res = await fetchAtlasPage({
        keyword: f.keyword || undefined,
        editable: f.editableOnly || undefined,
        tags: f.tags.length ? f.tags : undefined,
        page: targetPage,
        pageSize: 10,
      });
      if (seq !== requestSeq.current) return;

      let nextItems = res.items;
      // 第一页仅合并「当前用户」的纯前端导入；旧 mock 种子不再进列表
      if (targetPage === 1 && user) {
        const local = await storage.listLocalAtlases();
        const kw = f.keyword.trim().toLowerCase();
        const localEntries: AtlasListEntry[] = local
          .filter((a) => isLocalImportedAtlasId(a.id) && a.authorId === user.id)
          .filter(
            (a) =>
              !kw ||
              a.name.toLowerCase().includes(kw) ||
              a.description.toLowerCase().includes(kw) ||
              a.authorName.toLowerCase().includes(kw),
          )
          .filter((a) => f.tags.length === 0 || a.tags.some((t) => f.tags.includes(t)))
          .map((a) => ({
            id: a.id,
            name: a.name,
            description: a.description,
            authorId: a.authorId,
            authorName: a.authorName,
            status: a.status,
            tags: a.tags,
            createdAt: a.createdAt,
            updatedAt: a.updatedAt,
            editable: true,
          }))
          .sort((a, b) => b.updatedAt - a.updatedAt);
        nextItems = [...localEntries, ...res.items];
      }

      setItems((prev) => (targetPage === 1 ? nextItems : [...prev, ...res.items]));
      setPage(targetPage);
      setHasMore(res.hasMore);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      if (targetPage === 1) setItems([]);
      setHasMore(false);
      showToast(errorMessage(err, '加载图集失败'));
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [user]);

  // 筛选条件或登录态变化 → 回到第一页重新请求
  useEffect(() => {
    void loadPage(1, filters);
  }, [filters, user?.id, loadPage]);

  useEffect(() => {
    void fetchTags()
      .then(setAllTags)
      .catch((err) => showToast(errorMessage(err, '加载标签失败')));
  }, []);

  // 退出登录后"可编辑"筛选失效，自动复位
  useEffect(() => {
    if (!user) setFilters((f) => (f.editableOnly ? { ...f, editableOnly: false } : f));
  }, [user]);

  // 无限滚动：哨兵进入视口且还有下一页时加载
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading) {
          void loadPage(page + 1, filters);
        }
      },
      { rootMargin: '240px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [page, hasMore, loading, filters, loadPage]);

  /** 未登录静默忽略，不弹窗、不跳转 */
  function ensureLogin(): boolean {
    return status === 'authenticated' && user !== null;
  }

  function toggleTag(tag: string) {
    setFilters((f) => ({
      ...f,
      tags: f.tags.includes(tag) ? f.tags.filter((t) => t !== tag) : [...f.tags, tag],
    }));
  }

  function setEditableOnly(value: boolean) {
    if (value && !ensureLogin()) return;
    setFilters((f) => ({ ...f, editableOnly: value }));
  }

  async function handleImportFile(file: File) {
    setImportError('');
    if (!ensureLogin() || !user) {
      setImportError('请先登录后再导入图集。');
      return;
    }
    try {
      const data = await readJsonFile(file);
      if (!isAtlasFile(data)) {
        setImportError('文件格式不正确，请选择导出的图集 JSON（struct-mind/atlas）。');
        return;
      }
      const entry = await importAtlasLocal(data, user);
      showToast('导入成功：已保存到本地');
      void loadPage(1, filters);
      navigate(`/atlas/${entry.id}?mode=edit`, { state: { atlas: entry } });
    } catch {
      setImportError('无法解析该文件，请确认是有效的 JSON。');
    }
  }

  async function handlePublish(item: AtlasListEntry) {
    if (isLocalImportedAtlasId(item.id)) {
      showToast('本地导入的图集暂不支持提交审核');
      return;
    }
    try {
      await submitForReview(item.id);
      showToast('已提交审核，审核通过后将对所有人可见');
      void loadPage(1, filters);
    } catch (err) {
      showToast(errorMessage(err, '提交审核失败'));
    }
  }

  async function handleDelete(item: AtlasListEntry) {
    if (!window.confirm(`删除图集「${item.name}」？此操作不可恢复。`)) {
      return;
    }
    try {
      if (isLocalImportedAtlasId(item.id)) {
        await storage.deleteLocalAtlas(item.id);
      } else {
        await removeAtlas(item.id);
      }
      void loadPage(1, filters);
    } catch (err) {
      showToast(errorMessage(err, '删除失败'));
    }
  }

  const filterLabel = 'w-12 shrink-0 text-sm text-fg-mute';

  return (
    <div className="min-h-full">
      <header className="border-b border-line bg-surface-1">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-6 py-3">
          <a href="/" className="shrink-0" aria-label="返回首页" title="返回首页">
            <img src={logoUrl} alt="飞天小鹭" className="size-9" />
          </a>
          <h1 className="font-display text-lg font-bold tracking-tight text-fg">结构导图</h1>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => {
                if (ensureLogin()) setCreating(true);
              }}
              className="rounded-md bg-accent-deep px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover"
            >
              新建图集
            </button>
            <button
              onClick={() => {
                if (ensureLogin()) fileRef.current?.click();
              }}
              className="rounded-md border border-line-strong bg-surface-2 px-3.5 py-2 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg"
            >
              导入图集
            </button>
            <UserMenu />
          </div>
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
      </header>

      <main className="mx-auto max-w-5xl px-6 py-6">
        {/* 筛选区：关键词回车、切换可编辑、点选标签 任一变化即重新搜索 */}
        <section className="mb-6 space-y-3 rounded-xl border border-line bg-surface-1 p-4">
          <div className="flex items-center gap-3">
            <label htmlFor="home-keyword" className={filterLabel}>
              关键词
            </label>
            <input
              id="home-keyword"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setFilters((f) => ({ ...f, keyword: keywordInput }));
              }}
              placeholder="支持搜索标题/描述/作者，回车确认"
              className="w-full max-w-md rounded-md border border-line-strong bg-surface-0 px-3 py-1.5 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </div>

          <div className="flex items-center gap-3">
            <span className={filterLabel}>可编辑</span>
            <div role="radiogroup" aria-label="仅看可编辑" className="flex rounded-lg border border-line bg-surface-0 p-0.5">
              {[
                { value: true, label: '是' },
                { value: false, label: '否' },
              ].map((opt) => (
                <button
                  key={opt.label}
                  role="radio"
                  aria-checked={filters.editableOnly === opt.value}
                  onClick={() => setEditableOnly(opt.value)}
                  className={`rounded-md px-3.5 py-0.5 text-sm transition-colors ${
                    filters.editableOnly === opt.value
                      ? 'bg-surface-3 font-medium text-accent'
                      : 'text-fg-mute hover:text-fg'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className={`${filterLabel} pt-0.5`}>标签</span>
            <div className="flex flex-wrap gap-1.5">
              {allTags.map((tag) => {
                const active = filters.tags.includes(tag);
                return (
                  <button
                    key={tag}
                    onClick={() => toggleTag(tag)}
                    aria-pressed={active}
                    className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                      active
                        ? 'border-accent/40 bg-accent/15 text-accent'
                        : 'border-line-strong bg-surface-2 text-fg-mute hover:text-fg'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {importError && (
          <p className="mb-4 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
            {importError}
          </p>
        )}

        {/* 列表区：1/2 列自适应 + 无限滚动 */}
        {items.length === 0 && !loading ? (
          <div className="rounded-xl border border-dashed border-line-strong px-6 py-16 text-center">
            <p className="text-sm text-fg-mute">
              {filters.keyword || filters.tags.length > 0 || filters.editableOnly
                ? '没有符合条件的图集。'
                : '还没有图集。在首页登录后可新建，开始搭建你的结构化思维导图。'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {items.map((item) => (
              <AtlasListItem
                key={item.id}
                item={item}
                onOpen={() => navigate(`/atlas/${item.id}`, { state: { atlas: item } })}
                onPublish={() => void handlePublish(item)}
                onEditInfo={() => setEditingInfo(item)}
                onDelete={() => void handleDelete(item)}
              />
            ))}
          </div>
        )}

        <div ref={sentinelRef} className="py-6 text-center font-mono text-xs text-fg-faint">
          {loading ? '加载中…' : hasMore ? '' : items.length > 0 ? '没有更多了' : ''}
        </div>
      </main>

      <AtlasFormModal
        open={creating}
        title="新建图集"
        submitText="创建并打开"
        availableTags={allTags}
        onClose={() => setCreating(false)}
        onSubmit={(name, description, tags) => {
          setCreating(false);
          void createAtlas({ name, description, tags })
            .then((atlas) => navigate(`/atlas/${atlas.id}?mode=edit`, { state: { atlas } }))
            .catch((err) => showToast(errorMessage(err, '创建失败')));
        }}
      />

      <AtlasFormModal
        open={editingInfo !== null}
        title="修改图集信息"
        submitText="保存"
        availableTags={allTags}
        initialName={editingInfo?.name}
        initialDescription={editingInfo?.description}
        initialTags={editingInfo?.tags}
        onClose={() => setEditingInfo(null)}
        onSubmit={(name, description, tags) => {
          const target = editingInfo;
          setEditingInfo(null);
          if (!target) return;
          void (async () => {
            try {
              if (isLocalImportedAtlasId(target.id)) {
                const local = await storage.getLocalAtlas(target.id);
                if (!local) throw new Error('本地图集不存在');
                await storage.saveLocalAtlas({
                  ...local,
                  name,
                  description,
                  tags,
                  updatedAt: Date.now(),
                });
              } else {
                await updateAtlasInfo(target.id, { name, description, tags });
              }
              await loadPage(1, filters);
            } catch (err) {
              showToast(errorMessage(err, '保存失败'));
            }
          })();
        }}
      />

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-line-strong bg-surface-3 px-4 py-2 text-sm text-fg shadow-lg shadow-black/40">
          {toast}
        </div>
      )}
    </div>
  );
}
