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
import type { Atlas, Graph, MindNode, MindNodeType, WorkMode } from '../types';
import { storage } from '../services/storage';
import { genId } from '../utils/id';

const SAVE_DEBOUNCE_MS = 400;
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

interface WorkspaceState {
  atlas: Atlas | null;
  graphs: Record<string, Graph>;
  openGraphIds: string[];
  activeGraphId: string | null;
  mode: WorkMode;
  selectedNodeId: string | null;
  loading: boolean;

  loadAtlas: (atlasId: string) => Promise<boolean>;
  reset: () => void;
  openGraph: (graphId: string) => void;
  closeGraph: (graphId: string) => void;
  setActiveGraph: (graphId: string) => void;
  setMode: (mode: WorkMode) => void;
  selectNode: (nodeId: string | null) => void;

  createGraph: (name: string, parentGraphId: string | null) => Promise<Graph>;
  /** 导入的单图落库并加入当前图集 */
  addImportedGraph: (graph: Graph) => Promise<void>;

  onNodesChange: (changes: NodeChange<MindNode>[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  addNode: (
    type: MindNodeType,
    position: XYPosition,
    opts?: { graphId?: string; label?: string },
  ) => void;
  updateNodeData: (nodeId: string, patch: Record<string, unknown>) => void;
  deleteNode: (nodeId: string) => void;
  setViewport: (viewport: Viewport) => void;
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

export const useWorkspaceStore = create<WorkspaceState>((set, get) => {
  /** 修改当前激活的图并触发防抖保存 */
  function mutateActiveGraph(mutate: (graph: Graph) => Partial<Graph>, touch = true) {
    const { activeGraphId, graphs } = get();
    if (!activeGraphId) return;
    const graph = graphs[activeGraphId];
    if (!graph) return;
    const next: Graph = {
      ...graph,
      ...mutate(graph),
      ...(touch ? { updatedAt: Date.now() } : {}),
    };
    set({ graphs: { ...graphs, [activeGraphId]: next } });
    scheduleSave(activeGraphId, () => get().graphs[activeGraphId]);
  }

  return {
    atlas: null,
    graphs: {},
    openGraphIds: [],
    activeGraphId: null,
    mode: 'browse',
    selectedNodeId: null,
    loading: true,

    loadAtlas: async (atlasId) => {
      set({ loading: true });
      const atlas = await storage.getAtlas(atlasId);
      if (!atlas) {
        set({ loading: false, atlas: null });
        return false;
      }
      const graphs: Record<string, Graph> = {};
      for (const graphId of atlas.graphIds) {
        const graph = await storage.getGraph(graphId);
        if (graph) graphs[graph.id] = graph;
      }
      const rootId = atlas.rootGraphId;
      set({
        atlas,
        graphs,
        openGraphIds: graphs[rootId] ? [rootId] : [],
        activeGraphId: graphs[rootId] ? rootId : null,
        selectedNodeId: null,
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
        loading: true,
      }),

    openGraph: (graphId) => {
      const { graphs, openGraphIds } = get();
      if (!graphs[graphId]) return;
      set({
        openGraphIds: openGraphIds.includes(graphId) ? openGraphIds : [...openGraphIds, graphId],
        activeGraphId: graphId,
        selectedNodeId: null,
      });
    },

    closeGraph: (graphId) => {
      const { openGraphIds, activeGraphId } = get();
      const next = openGraphIds.filter((id) => id !== graphId);
      let nextActive = activeGraphId;
      if (activeGraphId === graphId) {
        const idx = openGraphIds.indexOf(graphId);
        nextActive = next[Math.min(idx, next.length - 1)] ?? null;
      }
      set({ openGraphIds: next, activeGraphId: nextActive, selectedNodeId: null });
    },

    setActiveGraph: (graphId) => {
      if (get().openGraphIds.includes(graphId)) {
        set({ activeGraphId: graphId, selectedNodeId: null });
      }
    },

    setMode: (mode) => set({ mode, selectedNodeId: null }),

    selectNode: (nodeId) => set({ selectedNodeId: nodeId }),

    createGraph: async (name, parentGraphId) => {
      const { atlas, graphs } = get();
      if (!atlas) throw new Error('图集未加载');
      const now = Date.now();
      const graph: Graph = {
        id: genId('gph'),
        atlasId: atlas.id,
        name,
        parentGraphId,
        nodes: [],
        edges: [],
        createdAt: now,
        updatedAt: now,
      };
      const nextAtlas: Atlas = {
        ...atlas,
        graphIds: [...atlas.graphIds, graph.id],
        updatedAt: now,
      };
      await storage.saveGraph(graph);
      await storage.saveAtlas(nextAtlas);
      set({ atlas: nextAtlas, graphs: { ...graphs, [graph.id]: graph } });
      return graph;
    },

    addImportedGraph: async (graph) => {
      const { atlas, graphs, openGraphIds } = get();
      if (!atlas) return;
      const nextAtlas: Atlas = {
        ...atlas,
        graphIds: [...atlas.graphIds, graph.id],
        updatedAt: Date.now(),
      };
      await storage.saveGraph(graph);
      await storage.saveAtlas(nextAtlas);
      set({
        atlas: nextAtlas,
        graphs: { ...graphs, [graph.id]: graph },
        openGraphIds: [...openGraphIds, graph.id],
        activeGraphId: graph.id,
        selectedNodeId: null,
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

    addNode: (type, position, opts) => {
      const node: MindNode =
        type === 'graph'
          ? {
              id: genId('nod'),
              type: 'graph',
              position,
              data: { label: opts?.label ?? '子图', description: '', graphId: opts?.graphId ?? '' },
            }
          : {
              id: genId('nod'),
              type: 'basic',
              position,
              data: { label: opts?.label ?? '新节点', description: '' },
            };
      mutateActiveGraph((graph) => ({ nodes: [...graph.nodes, node] }));
      set({ selectedNodeId: node.id });
    },

    updateNodeData: (nodeId, patch) =>
      mutateActiveGraph((graph) => ({
        nodes: graph.nodes.map((n) =>
          n.id === nodeId ? ({ ...n, data: { ...n.data, ...patch } } as MindNode) : n,
        ),
      })),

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
