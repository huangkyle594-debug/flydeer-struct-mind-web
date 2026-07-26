import { create } from 'zustand';
import type { Atlas, Graph, GraphMeta } from '../types';
import { storage } from '../services/storage';
import { genId } from '../utils/id';

interface AtlasState {
  atlases: Atlas[];
  graphMetas: Record<string, GraphMeta[]>; // atlasId -> 图元信息（用于首页搜索）
  loaded: boolean;

  load: () => Promise<void>;
  createAtlas: (name: string, description: string) => Promise<Atlas>;
  updateAtlas: (atlasId: string, patch: Partial<Pick<Atlas, 'name' | 'description'>>) => Promise<void>;
  deleteAtlas: (atlasId: string) => Promise<void>;
  addImportedAtlas: (atlas: Atlas, graphs: Graph[]) => Promise<void>;
}

export const useAtlasStore = create<AtlasState>((set, get) => ({
  atlases: [],
  graphMetas: {},
  loaded: false,

  load: async () => {
    const atlases = await storage.listAtlases();
    const graphMetas: Record<string, GraphMeta[]> = {};
    for (const atlas of atlases) {
      graphMetas[atlas.id] = await storage.listGraphMetas(atlas.id);
    }
    set({ atlases, graphMetas, loaded: true });
  },

  createAtlas: async (name, description) => {
    const now = Date.now();
    const atlasId = genId('atl');
    const rootGraph: Graph = {
      id: genId('gph'),
      atlasId,
      name: '主图',
      parentGraphId: null,
      nodes: [],
      edges: [],
      createdAt: now,
      updatedAt: now,
    };
    const atlas: Atlas = {
      id: atlasId,
      name,
      description,
      graphIds: [rootGraph.id],
      rootGraphId: rootGraph.id,
      createdAt: now,
      updatedAt: now,
    };
    await storage.saveGraph(rootGraph);
    await storage.saveAtlas(atlas);
    await get().load();
    return atlas;
  },

  updateAtlas: async (atlasId, patch) => {
    const atlas = get().atlases.find((a) => a.id === atlasId);
    if (!atlas) return;
    await storage.saveAtlas({ ...atlas, ...patch, updatedAt: Date.now() });
    await get().load();
  },

  deleteAtlas: async (atlasId) => {
    await storage.deleteAtlas(atlasId);
    await get().load();
  },

  addImportedAtlas: async (atlas, graphs) => {
    for (const graph of graphs) await storage.saveGraph(graph);
    await storage.saveAtlas(atlas);
    await get().load();
  },
}));
