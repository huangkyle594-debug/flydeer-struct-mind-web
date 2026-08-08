import { useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ReactFlowProvider, type XYPosition } from '@xyflow/react';
import type { Atlas, AtlasListEntry } from '../types';
import { useWorkspaceStore } from '../stores/workspaceStore';
import { canEditAtlas } from '../services/mockApi';
import GraphSelector from '../features/workspace/GraphSelector';
import GraphTabs from '../features/workspace/GraphTabs';
import GraphTreePanel from '../features/workspace/GraphTreePanel';
import ModeToggle from '../features/workspace/ModeToggle';
import ActionsMenu from '../features/workspace/ActionsMenu';
import CloseConfirmModal from '../features/workspace/CloseConfirmModal';
import DeleteConfirmModal from '../features/workspace/DeleteConfirmModal';
import NodePalette from '../features/workspace/NodePalette';
import CanvasArea from '../features/workspace/CanvasArea';
import NodeDetailDrawer from '../features/workspace/NodeDetailDrawer';
import GraphLinkModal from '../features/workspace/GraphLinkModal';

export default function WorkspacePage() {
  const { atlasId } = useParams<{ atlasId: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const atlasFromNav = (location.state as { atlas?: Atlas | AtlasListEntry } | null)?.atlas;

  const atlas = useWorkspaceStore((s) => s.atlas);
  const loading = useWorkspaceStore((s) => s.loading);
  const mode = useWorkspaceStore((s) => s.mode);
  const dirtyCount = useWorkspaceStore((s) => Object.keys(s.dirtyGraphIds).length);
  const saveNotice = useWorkspaceStore((s) => s.saveNotice);
  const loadAtlas = useWorkspaceStore((s) => s.loadAtlas);
  const reset = useWorkspaceStore((s) => s.reset);
  const openGraph = useWorkspaceStore((s) => s.openGraph);
  const addNode = useWorkspaceStore((s) => s.addNode);
  const goBackNav = useWorkspaceStore((s) => s.goBackNav);
  const navHistoryLen = useWorkspaceStore((s) => s.navHistory.length);
  const requestLeave = useWorkspaceStore((s) => s.requestLeave);

  const [notFound, setNotFound] = useState(false);
  /** 拖入/点击图节点时暂存落点，待选择链接目标后创建 */
  const [pendingGraphNodePos, setPendingGraphNodePos] = useState<XYPosition | null>(null);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);

  useEffect(() => {
    if (!atlasId) return;
    let cancelled = false;
    // 首页列表/创建可带元信息；打开时仍调 atlases/detail 判定 editable
    void loadAtlas(atlasId, atlasFromNav?.id === atlasId ? atlasFromNav : undefined).then((ok) => {
      if (cancelled) return;
      setNotFound(!ok);
      if (!ok) return;
      const graphId = searchParams.get('graph');
      if (graphId) openGraph(graphId);
      // 默认浏览模式；带 ?mode=edit 且 detail.editable 时进入编辑模式
      const store = useWorkspaceStore.getState();
      if (searchParams.get('mode') === 'edit' && canEditAtlas(store.atlas)) {
        store.setMode('edit');
      }
    });
    return () => {
      cancelled = true;
      reset();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atlasId]);

  // 保存快捷键：Cmd/Ctrl+S 保存当前图，加 Shift 全部保存（仅编辑模式）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 's') return;
      e.preventDefault();
      const store = useWorkspaceStore.getState();
      if (store.mode !== 'edit' || store.saving) return;
      if (e.shiftKey) void store.saveAllDirty();
      else if (store.activeGraphId && store.dirtyGraphIds[store.activeGraphId]) {
        void store.saveActiveGraph();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // 离开守卫：存在未保存变更时，刷新/关闭页面前浏览器原生提示
  useEffect(() => {
    if (dirtyCount === 0) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirtyCount]);

  if (notFound) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <p className="text-sm text-fg-mute">图集不存在，可能已被删除。</p>
        <Link to="/" className="text-sm text-accent underline underline-offset-2">
          返回首页
        </Link>
      </div>
    );
  }

  if (loading || !atlas) {
    return (
      <div className="flex h-full items-center justify-center font-mono text-sm text-fg-faint">
        加载中…
      </div>
    );
  }

  return (
    <ReactFlowProvider>
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 border-b border-line bg-surface-1 px-3 py-2">
          <Link
            to="/"
            aria-label="返回图集列表"
            onClick={(e) => {
              // 有未保存变更时拦截，弹保存确认框
              if (!requestLeave()) e.preventDefault();
            }}
            className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg"
          >
            <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M10 3 5 8l5 5" />
            </svg>
            <span className="font-display hidden max-w-32 truncate font-medium text-fg sm:inline">
              {atlas.name}
            </span>
          </Link>
          <div className="h-5 w-px shrink-0 bg-line" />
          <GraphSelector />
          <GraphTabs />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {navHistoryLen > 0 && (
              <button
                type="button"
                onClick={() => goBackNav()}
                className="rounded-md border border-line-strong px-2.5 py-1 text-xs text-fg-mute hover:bg-surface-3 hover:text-fg"
                title="返回上一跳转位置"
              >
                ← 返回
              </button>
            )}
            <ModeToggle />
            <ActionsMenu />
          </div>
        </header>

        <GraphTreePanel />

        <div className="relative flex min-h-0 flex-1">
          {mode === 'edit' && (
            <>
              <div className="hidden md:contents">
                <NodePalette onRequestGraphNode={setPendingGraphNodePos} />
              </div>
              {mobilePaletteOpen && (
                <div className="absolute inset-y-0 left-0 z-20 flex shadow-xl md:hidden">
                  <NodePalette
                    onRequestGraphNode={(pos) => {
                      setMobilePaletteOpen(false);
                      setPendingGraphNodePos(pos);
                    }}
                  />
                </div>
              )}
              <button
                onClick={() => setMobilePaletteOpen((v) => !v)}
                className="absolute bottom-4 left-4 z-20 rounded-full bg-accent-deep px-4 py-2 text-sm font-medium text-white shadow-lg shadow-black/40 md:hidden"
              >
                {mobilePaletteOpen ? '收起' : '+ 节点'}
              </button>
            </>
          )}

          <CanvasArea onRequestGraphNode={setPendingGraphNodePos} />
          <NodeDetailDrawer />
        </div>
      </div>

      {saveNotice && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-line-strong bg-surface-3 px-4 py-1.5 text-sm text-fg shadow-lg shadow-black/40"
        >
          {saveNotice}
        </div>
      )}

      <CloseConfirmModal />
      <DeleteConfirmModal />

      <GraphLinkModal
        open={pendingGraphNodePos !== null}
        onClose={() => setPendingGraphNodePos(null)}
        onSubmit={(graphId, graphName) => {
          if (pendingGraphNodePos) {
            addNode(
              {
                shape: 'roundRect',
                label: graphName,
                subgraphId: graphId,
                defaultStyle: { fillColor: 'surface-2', strokeColor: 'accent' },
              },
              pendingGraphNodePos,
            );
          }
          setPendingGraphNodePos(null);
        }}
      />
    </ReactFlowProvider>
  );
}
