import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ReactFlowProvider, type XYPosition } from '@xyflow/react';
import { useWorkspaceStore } from '../stores/workspaceStore';
import { useAuthStore } from '../stores/authStore';
import { canEditAtlas } from '../services/mockApi';
import GraphTabs from '../features/workspace/GraphTabs';
import Breadcrumb from '../features/workspace/Breadcrumb';
import ModeToggle from '../features/workspace/ModeToggle';
import ExportMenu from '../features/workspace/ExportMenu';
import NodePalette from '../features/workspace/NodePalette';
import CanvasArea from '../features/workspace/CanvasArea';
import NodeDetailDrawer from '../features/workspace/NodeDetailDrawer';
import GraphLinkModal from '../features/workspace/GraphLinkModal';

export default function WorkspacePage() {
  const { atlasId } = useParams<{ atlasId: string }>();
  const [searchParams] = useSearchParams();

  const atlas = useWorkspaceStore((s) => s.atlas);
  const loading = useWorkspaceStore((s) => s.loading);
  const mode = useWorkspaceStore((s) => s.mode);
  const loadAtlas = useWorkspaceStore((s) => s.loadAtlas);
  const reset = useWorkspaceStore((s) => s.reset);
  const openGraph = useWorkspaceStore((s) => s.openGraph);
  const addNode = useWorkspaceStore((s) => s.addNode);

  const [notFound, setNotFound] = useState(false);
  /** 拖入/点击图节点时暂存落点，待选择链接目标后创建 */
  const [pendingGraphNodePos, setPendingGraphNodePos] = useState<XYPosition | null>(null);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);

  useEffect(() => {
    if (!atlasId) return;
    let cancelled = false;
    void loadAtlas(atlasId).then((ok) => {
      if (cancelled) return;
      setNotFound(!ok);
      if (!ok) return;
      const graphId = searchParams.get('graph');
      if (graphId) openGraph(graphId);
      // 默认浏览模式；带 ?mode=edit 且有编辑权限（mock 鉴权）时进入编辑模式
      const store = useWorkspaceStore.getState();
      const editable =
        store.atlas !== null && canEditAtlas(store.atlas, useAuthStore.getState().user);
      if (searchParams.get('mode') === 'edit' && editable) store.setMode('edit');
    });
    return () => {
      cancelled = true;
      reset();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atlasId]);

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
            aria-label="返回首页"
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
          <GraphTabs />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <ModeToggle />
            <ExportMenu />
          </div>
        </header>

        <div className="border-b border-line bg-surface-1 px-4 py-1.5">
          <Breadcrumb />
        </div>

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

      <GraphLinkModal
        open={pendingGraphNodePos !== null}
        onClose={() => setPendingGraphNodePos(null)}
        onSubmit={(graphId, graphName) => {
          if (pendingGraphNodePos) {
            addNode('graph', pendingGraphNodePos, { graphId, label: graphName });
          }
          setPendingGraphNodePos(null);
        }}
      />
    </ReactFlowProvider>
  );
}
