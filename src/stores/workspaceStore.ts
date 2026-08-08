import { create } from 'zustand';
import {
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  type NodeChange,
  type EdgeChange,
  type Connection,
  type Viewport,
  type XYPosition,
} from '@xyflow/react';
import type {
  Atlas,
  AtlasListEntry,
  Graph,
  MindCellData,
  MindNode,
  NodeRef,
  NodeTemplate,
  StyleDict,
  WorkMode,
  WorkspaceAtlas,
} from '../types';
import { storage } from '../services/storage';
import {
  fetchAtlasDetail,
  listGraphsForAtlas,
  loadGraphContent,
  saveGraphToServer,
  saveGraphsToServer,
} from '../services/mockApi';
import { ApiError } from '../lib/apiError';
import { genId } from '../utils/id';
import { getShape } from '../flow/shapes';
import { isSafeHref } from '../utils/url';

const SAVE_DEBOUNCE_MS = 400;
const NOTICE_MS = 2500;
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
let noticeTimer: ReturnType<typeof setTimeout> | null = null;

/** 关闭/离开前的保存确认请求 */
export interface PendingClose {
  /** close：关闭图（含子树）；leave：离开工作区（返回图集列表） */
  intent: 'close' | 'leave';
  /** 将被关闭的已打开图（leave 时为空） */
  graphIds: string[];
  /** 其中有未保存变更的图 */
  dirtyIds: string[];
}

/** 目录树 ×：删除图及其子孙的确认请求 */
export interface PendingDelete {
  /** 将被删除的图（含子树），首项为用户点击的目标 */
  graphIds: string[];
  dirtyIds: string[];
}

export interface NavHistoryEntry {
  graphId: string;
  nodeId: string | null;
}

interface WorkspaceState {
  atlas: WorkspaceAtlas | null;
  graphs: Record<string, Graph>;
  openGraphIds: string[];
  activeGraphId: string | null;
  mode: WorkMode;
  selectedNodeId: string | null;
  loading: boolean;

  /** 未推送后端的图（本地草稿仍会自动存） */
  dirtyGraphIds: Record<string, true>;
  saving: boolean;
  /** 保存结果的轻量提示（toast），自动清除 */
  saveNotice: string | null;
  pendingClose: PendingClose | null;
  pendingDelete: PendingDelete | null;
  /** 指向跳转的浏览历史，用于「← 返回」 */
  navHistory: NavHistoryEntry[];

  /** 打开工作区：拉取 atlases/detail 判定 editable；图内容仍走图服务/本地 */
  loadAtlas: (atlasId: string, meta?: Atlas | AtlasListEntry) => Promise<boolean>;
  reset: () => void;
  openGraph: (graphId: string) => void;
  setActiveGraph: (graphId: string) => void;
  setMode: (mode: WorkMode) => void;
  selectNode: (nodeId: string | null) => void;

  /** 请求关闭图：级联收集已打开的子树，有脏则弹确认，否则直接关闭 */
  requestCloseGraph: (graphId: string) => void;
  /** 请求离开工作区：无脏图返回 true 可直接离开，否则弹确认并返回 false */
  requestLeave: () => boolean;
  confirmCloseSave: () => Promise<void>;
  confirmCloseDiscard: () => void;
  cancelClose: () => void;

  /** 请求删除图及其子孙（目录树上的 ×） */
  requestDeleteGraph: (graphId: string) => void;
  confirmDelete: () => Promise<void>;
  cancelDelete: () => void;

  /** 保存当前图到后端（mock PUT /graphs/{id}） */
  saveActiveGraph: () => Promise<void>;
  /** 全部保存：推送所有脏图 */
  saveAllDirty: () => Promise<void>;

  createGraph: (name: string, parentGraphId: string | null) => Promise<Graph>;
  /** 导入的单图落库并加入当前图集 */
  addImportedGraph: (graph: Graph) => Promise<void>;

  onNodesChange: (changes: NodeChange<MindNode>[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  addNode: (template: NodeTemplate, position: XYPosition) => void;
  updateNodeData: (nodeId: string, patch: Partial<MindCellData>) => void;
  updateNodeStyle: (nodeId: string, patch: StyleDict) => void;
  setNodeRef: (nodeId: string, ref: NodeRef) => void;
  clearNodeRef: (nodeId: string) => void;
  followRef: (ref: NodeRef) => Promise<void>;
  goBackNav: () => void;
  deleteNode: (nodeId: string) => void;
  setViewport: (viewport: Viewport) => void;
}

function isServerAtlasId(atlasId: string): boolean {
  return Number.isFinite(Number(atlasId));
}

/** detail 明确表示不可见 / 不存在 */
function isAtlasDetailDenied(err: unknown): boolean {
  if (!(err instanceof ApiError)) return false;
  return (
    err.httpStatus === 403 ||
    err.httpStatus === 404 ||
    err.code === 40300 ||
    err.code === 40400
  );
}

function scheduleSave(graphId: string, getGraph: () => Graph | undefined) {
  const existing = saveTimers.get(graphId);
  if (existing) clearTimeout(existing);
  saveTimers.set(
    graphId,
    setTimeout(() => {
      saveTimers.delete(graphId);
      const graph = getGraph();
      if (graph) void storage.saveGraph(graph);
    }, SAVE_DEBOUNCE_MS),
  );
}

function omitKeys(record: Record<string, true>, keys: string[]): Record<string, true> {
  const next = { ...record };
  for (const key of keys) delete next[key];
  return next;
}

function createCellFromTemplate(template: NodeTemplate, position: XYPosition): MindNode {
  const shape = getShape(template.shape);
  const size = template.defaultSize ?? shape.defaultSize;
  const style: StyleDict = {
    shape: shape.name,
    ...shape.defaultStyle,
    ...template.defaultStyle,
  };
  const data: MindCellData = {
    label: template.label ?? shape.title,
    description: '',
    style,
    ...(template.subgraphId ? { subgraphId: template.subgraphId } : {}),
  };
  return {
    id: genId('nod'),
    type: 'cell',
    position,
    width: size.w,
    height: size.h,
    data,
  };
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => {
  /** 修改当前激活的图并触发防抖保存（本地草稿）；touch 的变更同时标脏 */
  function mutateActiveGraph(mutate: (graph: Graph) => Partial<Graph>, touch = true) {
    const { activeGraphId, graphs, dirtyGraphIds } = get();
    if (!activeGraphId) return;
    const graph = graphs[activeGraphId];
    if (!graph) return;
    const next: Graph = {
      ...graph,
      ...mutate(graph),
      ...(touch ? { updatedAt: Date.now() } : {}),
    };
    set({
      graphs: { ...graphs, [activeGraphId]: next },
      ...(touch ? { dirtyGraphIds: { ...dirtyGraphIds, [activeGraphId]: true as const } } : {}),
    });
    scheduleSave(activeGraphId, () => get().graphs[activeGraphId]);
  }

  /** 从打开列表移除一组根图标签；若激活图所属根图被关闭则切换激活图 */
  function closeGraphs(rootIds: string[]) {
    const { openGraphIds, activeGraphId, graphs } = get();
    const closing = new Set(rootIds);
    const next = openGraphIds.filter((id) => !closing.has(id));
    let nextActive = activeGraphId;
    const activeRoot = activeGraphId ? getGraphPath(graphs, activeGraphId)[0]?.id : null;
    if (activeRoot && closing.has(activeRoot)) {
      const idx = openGraphIds.indexOf(activeRoot);
      nextActive = next[Math.min(idx, next.length - 1)] ?? null;
    }
    set({ openGraphIds: next, activeGraphId: nextActive, selectedNodeId: null });
  }

  function showNotice(text: string) {
    if (noticeTimer) clearTimeout(noticeTimer);
    set({ saveNotice: text });
    noticeTimer = setTimeout(() => set({ saveNotice: null }), NOTICE_MS);
  }

  /** 按目录打开目标图并定位节点（内部指向） */
  async function ensureGraphLoaded(graphId: string): Promise<Graph | null> {
    const current = get().graphs[graphId];
    if (!current) return null;
    if (current.loaded !== false) return current;
    const full = await loadGraphContent(graphId);
    if (!full) return null;
    const next = { ...full, loaded: true };
    set({ graphs: { ...get().graphs, [graphId]: next } });
    return next;
  }

  async function jumpToNodeRef(ref: Extract<NodeRef, { kind: 'node' }>, pushHistory: boolean) {
    const { graphs, atlas, activeGraphId, selectedNodeId, navHistory } = get();

    if (pushHistory && activeGraphId) {
      set({
        navHistory: [...navHistory, { graphId: activeGraphId, nodeId: selectedNodeId }],
      });
    }

    const targetMeta = graphs[ref.graphId];
    if (!targetMeta) {
      showNotice('目标图不存在');
      return;
    }
    if (atlas && targetMeta.atlasId !== atlas.id) {
      showNotice('目标不在当前图集');
      return;
    }

    const target = await ensureGraphLoaded(ref.graphId);
    if (!target) {
      showNotice('目标图不存在');
      return;
    }

    const path = getGraphPath(get().graphs, ref.graphId);
    const rootId = path[0]?.id ?? ref.graphId;
    const nextOpen = get().openGraphIds.includes(rootId)
      ? get().openGraphIds
      : [...get().openGraphIds, rootId];

    const nodeExists = Boolean(ref.nodeId) && target.nodes.some((n) => n.id === ref.nodeId);
    set({
      openGraphIds: nextOpen,
      activeGraphId: ref.graphId,
      selectedNodeId: nodeExists ? ref.nodeId : null,
    });

    if (ref.nodeId && !nodeExists) {
      showNotice('目标节点不存在');
    }
  }

  return {
    atlas: null,
    graphs: {},
    openGraphIds: [],
    activeGraphId: null,
    mode: 'browse',
    selectedNodeId: null,
    loading: true,

    dirtyGraphIds: {},
    saving: false,
    saveNotice: null,
    pendingClose: null,
    pendingDelete: null,
    navHistory: [],

    loadAtlas: async (atlasId, meta) => {
      set({ loading: true });

      const local = await storage.getLocalAtlas(atlasId);

      let detail: AtlasListEntry | null = null;
      if (isServerAtlasId(atlasId)) {
        try {
          detail = await fetchAtlasDetail(atlasId);
        } catch (err) {
          if (isAtlasDetailDenied(err)) {
            set({ loading: false });
            return false;
          }
          // 网络等异常：回退导航态 / 本地缓存，editable 偏保守
        }
      }

      const navEntry = meta && 'editable' in meta ? (meta as AtlasListEntry) : null;
      const baseMeta: Atlas = detail ??
        meta ??
        (local
          ? {
              id: local.id,
              name: local.name,
              description: local.description,
              authorId: local.authorId,
              authorName: local.authorName,
              status: local.status,
              tags: local.tags,
              createdAt: local.createdAt,
              updatedAt: local.updatedAt,
            }
          : {
              id: atlasId,
              name: '',
              description: '',
              authorId: '',
              authorName: '',
              status: 'DRAFT',
              tags: [],
              createdAt: Date.now(),
              updatedAt: Date.now(),
            });

      // 权限以 detail 为准；无 detail 时用列表带入的 editable；本地纯导入图集用本地侧车
      const editable =
        detail?.editable ?? navEntry?.editable ?? local?.editable ?? false;

      const graphs: Record<string, Graph> = {};
      // 优先图服务元信息；失败时 listGraphsForAtlas 会回退本地
      const listed = await listGraphsForAtlas(atlasId);
      for (const graph of listed) {
        graphs[graph.id] = graph;
      }
      // 本地草稿覆盖同 id 的服务端元信息占位
      const localGraphs = await storage.listGraphsByAtlas(atlasId);
      for (const graph of localGraphs) {
        const existing = graphs[graph.id];
        if (!existing || existing.loaded === false) {
          graphs[graph.id] = {
            ...graph,
            loaded: true,
            rev: graph.rev ?? existing?.rev ?? 0,
          };
        }
      }

      const graphIds = local?.graphIds.filter((id) => graphs[id]) ?? Object.keys(graphs);
      // 无「主图」概念：不自动建图；由用户自行新建
      const rootGraphId =
        (local?.rootGraphId && graphs[local.rootGraphId] ? local.rootGraphId : undefined) ??
        graphIds.find((id) => graphs[id]?.parentGraphId === null) ??
        graphIds[0] ??
        '';

      const atlas: WorkspaceAtlas = {
        ...baseMeta,
        id: atlasId,
        graphIds,
        rootGraphId,
        editable,
      };
      await storage.saveLocalAtlas(atlas);

      set({
        atlas,
        graphs,
        openGraphIds: [],
        activeGraphId: null,
        selectedNodeId: null,
        dirtyGraphIds: {},
        pendingClose: null,
        pendingDelete: null,
        navHistory: [],
        loading: false,
      });
      return true;
    },

    reset: () =>
      set({
        atlas: null,
        graphs: {},
        openGraphIds: [],
        activeGraphId: null,
        selectedNodeId: null,
        mode: 'browse',
        dirtyGraphIds: {},
        saving: false,
        saveNotice: null,
        pendingClose: null,
        pendingDelete: null,
        navHistory: [],
        loading: true,
      }),

    openGraph: (graphId) => {
      const { graphs, openGraphIds } = get();
      if (!graphs[graphId]) return;
      // 标签栏只承载根图：打开内嵌图时把其所属根图加入标签，激活图指向内嵌图本身
      const rootId = getGraphPath(graphs, graphId)[0]?.id ?? graphId;
      set({
        openGraphIds: openGraphIds.includes(rootId) ? openGraphIds : [...openGraphIds, rootId],
        activeGraphId: graphId,
        selectedNodeId: null,
      });
      // 懒加载：仅元信息时拉取完整内容
      if (graphs[graphId].loaded === false) {
        void ensureGraphLoaded(graphId);
      }
    },

    setActiveGraph: (graphId) => {
      if (get().openGraphIds.includes(graphId)) {
        set({ activeGraphId: graphId, selectedNodeId: null });
      }
    },

    setMode: (mode) => set({ mode, selectedNodeId: null }),

    selectNode: (nodeId) => set({ selectedNodeId: nodeId }),

    requestCloseGraph: (graphId) => {
      const { graphs, openGraphIds, dirtyGraphIds } = get();
      // 图 = 文件夹：关闭根图标签即关闭整棵目录树，脏检查覆盖全部子孙图
      const subtree = new Set([graphId, ...getDescendantIds(graphs, graphId)]);
      const closingIds = openGraphIds.filter((id) => subtree.has(id));
      if (closingIds.length === 0) return;
      const dirtyIds = [...subtree].filter((id) => dirtyGraphIds[id]);
      if (dirtyIds.length === 0) {
        closeGraphs(closingIds);
      } else {
        set({ pendingClose: { intent: 'close', graphIds: closingIds, dirtyIds } });
      }
    },

    requestLeave: () => {
      const dirtyIds = Object.keys(get().dirtyGraphIds);
      if (dirtyIds.length === 0) return true;
      set({ pendingClose: { intent: 'leave', graphIds: [], dirtyIds } });
      return false;
    },

    confirmCloseSave: async () => {
      const { pendingClose, graphs } = get();
      if (!pendingClose) return;
      const toSave = pendingClose.dirtyIds
        .map((id) => graphs[id])
        .filter((g): g is Graph => Boolean(g));
      set({ saving: true });
      try {
        const savedList = await saveGraphsToServer(toSave);
        const nextGraphs = { ...get().graphs };
        for (const saved of savedList) {
          nextGraphs[saved.id] = { ...saved, loaded: true };
        }
        set({
          graphs: nextGraphs,
          dirtyGraphIds: omitKeys(get().dirtyGraphIds, pendingClose.dirtyIds),
          pendingClose: null,
        });
        closeGraphs(pendingClose.graphIds);
        showNotice(`已保存 ${savedList.length} 张图`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : '保存失败');
        set({ pendingClose: null });
      } finally {
        set({ saving: false });
      }
    },

    confirmCloseDiscard: () => {
      const { pendingClose, dirtyGraphIds } = get();
      if (!pendingClose) return;
      // 不保存 = 放弃脏标（内存与本地草稿保留，仅不推后端）
      set({ dirtyGraphIds: omitKeys(dirtyGraphIds, pendingClose.dirtyIds), pendingClose: null });
      closeGraphs(pendingClose.graphIds);
    },

    cancelClose: () => set({ pendingClose: null }),

    requestDeleteGraph: (graphId) => {
      const { graphs, dirtyGraphIds } = get();
      if (!graphs[graphId]) return;
      const graphIds = [graphId, ...getDescendantIds(graphs, graphId)];
      set({
        pendingDelete: {
          graphIds,
          dirtyIds: graphIds.filter((id) => dirtyGraphIds[id]),
        },
      });
    },

    confirmDelete: async () => {
      const { pendingDelete, atlas, graphs, openGraphIds, activeGraphId, dirtyGraphIds } = get();
      if (!pendingDelete || !atlas) return;
      const removing = new Set(pendingDelete.graphIds);
      const targetId = pendingDelete.graphIds[0];
      const parentId = graphs[targetId]?.parentGraphId ?? null;

      // 清理其它图中指向被删图的子图入口节点
      const nextGraphs: Record<string, Graph> = {};
      const touchedIds: string[] = [];
      for (const [id, graph] of Object.entries(graphs)) {
        if (removing.has(id)) continue;
        const cleanedNodes = graph.nodes.filter(
          (n) => !(n.data.subgraphId && removing.has(n.data.subgraphId)),
        );
        if (cleanedNodes.length === graph.nodes.length) {
          nextGraphs[id] = graph;
          continue;
        }
        const nodeIds = new Set(cleanedNodes.map((n) => n.id));
        const cleanedEdges = graph.edges.filter(
          (e) => nodeIds.has(e.source) && nodeIds.has(e.target),
        );
        nextGraphs[id] = {
          ...graph,
          nodes: cleanedNodes,
          edges: cleanedEdges,
          updatedAt: Date.now(),
        };
        touchedIds.push(id);
      }

      for (const id of pendingDelete.graphIds) {
        await storage.deleteGraph(id);
      }
      for (const id of touchedIds) {
        await storage.saveGraph(nextGraphs[id]);
      }

      const remainingIds = atlas.graphIds.filter((id) => !removing.has(id));
      let rootGraphId = atlas.rootGraphId;
      if (removing.has(rootGraphId)) {
        rootGraphId =
          remainingIds.find((id) => nextGraphs[id]?.parentGraphId === null) ??
          remainingIds[0] ??
          '';
      }
      const nextAtlas: WorkspaceAtlas = {
        ...atlas,
        graphIds: remainingIds,
        rootGraphId,
        updatedAt: Date.now(),
      };
      await storage.saveLocalAtlas(nextAtlas);

      const nextOpen = openGraphIds.filter((id) => !removing.has(id));
      let nextActive = activeGraphId;
      if (activeGraphId && removing.has(activeGraphId)) {
        if (parentId && nextGraphs[parentId]) nextActive = parentId;
        else if (nextOpen[0]) nextActive = nextOpen[0];
        else if (rootGraphId && nextGraphs[rootGraphId]) nextActive = rootGraphId;
        else nextActive = null;

        if (nextActive && nextGraphs[nextActive]) {
          const activeRoot = getGraphPath(nextGraphs, nextActive)[0]?.id;
          if (activeRoot && !nextOpen.includes(activeRoot)) nextOpen.push(activeRoot);
        }
      }

      set({
        atlas: nextAtlas,
        graphs: nextGraphs,
        openGraphIds: nextOpen,
        activeGraphId: nextActive && nextGraphs[nextActive] ? nextActive : null,
        selectedNodeId: null,
        dirtyGraphIds: omitKeys(dirtyGraphIds, pendingDelete.graphIds),
        pendingDelete: null,
      });
      showNotice(
        pendingDelete.graphIds.length > 1
          ? `已删除 ${pendingDelete.graphIds.length} 张图`
          : `已删除「${graphs[targetId]?.name ?? ''}」`,
      );
    },

    cancelDelete: () => set({ pendingDelete: null }),

    saveActiveGraph: async () => {
      const { activeGraphId, graphs, saving } = get();
      if (!activeGraphId || saving) return;
      const graph = graphs[activeGraphId];
      if (!graph) return;
      set({ saving: true });
      try {
        const saved = await saveGraphToServer(graph);
        if (saved) {
          set({
            graphs: { ...get().graphs, [saved.id]: { ...saved, loaded: true } },
            dirtyGraphIds: omitKeys(get().dirtyGraphIds, [activeGraphId]),
          });
        } else {
          set({ dirtyGraphIds: omitKeys(get().dirtyGraphIds, [activeGraphId]) });
        }
        showNotice(`已保存「${graph.name}」`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : '保存失败');
      } finally {
        set({ saving: false });
      }
    },

    saveAllDirty: async () => {
      const { graphs, dirtyGraphIds, saving } = get();
      if (saving) return;
      const ids = Object.keys(dirtyGraphIds);
      const toSave = ids.map((id) => graphs[id]).filter((g): g is Graph => Boolean(g));
      if (toSave.length === 0) return;
      set({ saving: true });
      try {
        const savedList = await saveGraphsToServer(toSave);
        const nextGraphs = { ...get().graphs };
        for (const saved of savedList) {
          nextGraphs[saved.id] = { ...saved, loaded: true };
        }
        set({
          graphs: nextGraphs,
          dirtyGraphIds: omitKeys(get().dirtyGraphIds, ids),
        });
        showNotice(`已保存 ${toSave.length} 张图`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : '保存失败');
      } finally {
        set({ saving: false });
      }
    },

    createGraph: async (name, parentGraphId) => {
      const { atlas, graphs, dirtyGraphIds } = get();
      if (!atlas) throw new Error('图集未加载');
      const now = Date.now();
      const graph: Graph = {
        id: genId('gph'),
        atlasId: atlas.id,
        name,
        parentGraphId,
        nodes: [],
        edges: [],
        rev: 0,
        loaded: true,
        createdAt: now,
        updatedAt: now,
      };
      const nextAtlas: WorkspaceAtlas = {
        ...atlas,
        graphIds: [...atlas.graphIds, graph.id],
        updatedAt: now,
      };
      // 本地草稿落库；尚未显式「保存到后端」，故标脏
      await storage.saveGraph(graph);
      await storage.saveLocalAtlas(nextAtlas);
      set({
        atlas: nextAtlas,
        graphs: { ...graphs, [graph.id]: graph },
        dirtyGraphIds: { ...dirtyGraphIds, [graph.id]: true },
      });
      return graph;
    },

    addImportedGraph: async (graph) => {
      const { atlas, graphs, openGraphIds, dirtyGraphIds } = get();
      if (!atlas) return;
      const nextAtlas: WorkspaceAtlas = {
        ...atlas,
        graphIds: [...atlas.graphIds, graph.id],
        updatedAt: Date.now(),
      };
      const withFlags: Graph = { ...graph, loaded: true, rev: graph.rev ?? 0 };
      await storage.saveGraph(withFlags);
      await storage.saveLocalAtlas(nextAtlas);
      set({
        atlas: nextAtlas,
        graphs: { ...graphs, [graph.id]: withFlags },
        openGraphIds: [...openGraphIds, graph.id],
        activeGraphId: graph.id,
        selectedNodeId: null,
        dirtyGraphIds: { ...dirtyGraphIds, [graph.id]: true },
      });
    },

    onNodesChange: (changes) =>
      mutateActiveGraph(
        (graph) => ({ nodes: applyNodeChanges(changes, graph.nodes) }),
        changes.some((c) => c.type !== 'select'),
      ),

    onEdgesChange: (changes) =>
      mutateActiveGraph(
        (graph) => ({ edges: applyEdgeChanges(changes, graph.edges) }),
        changes.some((c) => c.type !== 'select'),
      ),

    onConnect: (connection) =>
      mutateActiveGraph((graph) => ({ edges: addEdge(connection, graph.edges) })),

    addNode: (template, position) => {
      const node = createCellFromTemplate(template, position);
      mutateActiveGraph((graph) => ({ nodes: [...graph.nodes, node] }));
      set({ selectedNodeId: node.id });
    },

    updateNodeData: (nodeId, patch) =>
      mutateActiveGraph((graph) => ({
        nodes: graph.nodes.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n,
        ),
      })),

    updateNodeStyle: (nodeId, patch) =>
      mutateActiveGraph((graph) => ({
        nodes: graph.nodes.map((n) =>
          n.id === nodeId
            ? { ...n, data: { ...n.data, style: { ...n.data.style, ...patch } } }
            : n,
        ),
      })),

    setNodeRef: (nodeId, ref) =>
      mutateActiveGraph((graph) => ({
        nodes: graph.nodes.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, ref } } : n,
        ),
      })),

    clearNodeRef: (nodeId) =>
      mutateActiveGraph((graph) => ({
        nodes: graph.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          const { ref: _removed, ...rest } = n.data;
          void _removed;
          return { ...n, data: rest };
        }),
      })),

    followRef: async (ref) => {
      if (ref.kind === 'url') {
        if (!isSafeHref(ref.href)) {
          showNotice('不安全的链接，已拦截');
          return;
        }
        window.open(ref.href, '_blank', 'noopener,noreferrer');
        return;
      }
      await jumpToNodeRef(ref, true);
    },

    goBackNav: () => {
      const { navHistory } = get();
      if (navHistory.length === 0) return;
      const prev = navHistory[navHistory.length - 1];
      set({ navHistory: navHistory.slice(0, -1) });
      void jumpToNodeRef(
        { kind: 'node', graphId: prev.graphId, nodeId: prev.nodeId ?? '' },
        false,
      ).then(() => {
        if (prev.nodeId) set({ selectedNodeId: prev.nodeId });
      });
    },

    deleteNode: (nodeId) => {
      mutateActiveGraph((graph) => ({
        nodes: graph.nodes.filter((n) => n.id !== nodeId),
        edges: graph.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      }));
      if (get().selectedNodeId === nodeId) set({ selectedNodeId: null });
    },

    setViewport: (viewport) => mutateActiveGraph(() => ({ viewport }), false),
  };
});

/** 由 parentGraphId 链推导当前图的路径（根图在前），用于面包屑 */
export function getGraphPath(graphs: Record<string, Graph>, graphId: string): Graph[] {
  const path: Graph[] = [];
  const visited = new Set<string>();
  let current: Graph | undefined = graphs[graphId];
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    path.unshift(current);
    current = current.parentGraphId ? graphs[current.parentGraphId] : undefined;
  }
  return path;
}

/** 收集某图目录树下的全部子孙图 id */
export function getDescendantIds(graphs: Record<string, Graph>, graphId: string): string[] {
  const result: string[] = [];
  const visited = new Set<string>([graphId]);
  const queue = [graphId];
  while (queue.length > 0) {
    const parent = queue.shift()!;
    for (const graph of Object.values(graphs)) {
      if (graph.parentGraphId === parent && !visited.has(graph.id)) {
        visited.add(graph.id);
        result.push(graph.id);
        queue.push(graph.id);
      }
    }
  }
  return result;
}

/** 图目录树节点（文件夹语义），由 parentGraphId 推导 */
export interface GraphTreeNode {
  graph: Graph;
  children: GraphTreeNode[];
}

/** 构建某根图的目录树（带环防御），子图按创建时间排序 */
export function buildGraphTree(
  graphs: Record<string, Graph>,
  rootId: string,
): GraphTreeNode | null {
  const root = graphs[rootId];
  if (!root) return null;
  const byParent = new Map<string, Graph[]>();
  for (const graph of Object.values(graphs)) {
    if (!graph.parentGraphId) continue;
    const list = byParent.get(graph.parentGraphId) ?? [];
    list.push(graph);
    byParent.set(graph.parentGraphId, list);
  }
  const visited = new Set<string>();
  function build(graph: Graph): GraphTreeNode {
    visited.add(graph.id);
    const children = (byParent.get(graph.id) ?? [])
      .filter((g) => !visited.has(g.id))
      .sort((a, b) => a.createdAt - b.createdAt)
      .map(build);
    return { graph, children };
  }
  return build(root);
}
