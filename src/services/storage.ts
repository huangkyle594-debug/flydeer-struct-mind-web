import type { Atlas, Graph, GraphMeta } from '../types';

/**
 * 数据读写的统一抽象。第一阶段由 LocalStorageProvider 实现；
 * 第二阶段对接后端时新增 HttpProvider（接口见 doc/02-api-design.md），上层无需改动。
 */
export interface StorageProvider {
  listAtlases(): Promise<Atlas[]>;
  getAtlas(atlasId: string): Promise<Atlas | null>;
  saveAtlas(atlas: Atlas): Promise<void>;
  deleteAtlas(atlasId: string): Promise<void>;

  listGraphMetas(atlasId: string): Promise<GraphMeta[]>;
  getGraph(graphId: string): Promise<Graph | null>;
  saveGraph(graph: Graph): Promise<void>;
  deleteGraph(graphId: string): Promise<void>;
}

const ATLASES_KEY = 'struct-mind:atlases';
const graphKey = (id: string) => `struct-mind:graph:${id}`;

function readJson<T>(key: string): T | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** 存量数据兼容：旧版本图集缺少作者/状态/标签字段，读取时补默认值 */
function normalizeAtlas(raw: Partial<Atlas>): Atlas {
  return {
    authorId: 'usr_local',
    authorName: '本地用户',
    status: 'draft',
    tags: [],
    ...raw,
  } as Atlas;
}

class LocalStorageProvider implements StorageProvider {
  async listAtlases(): Promise<Atlas[]> {
    return (readJson<Partial<Atlas>[]>(ATLASES_KEY) ?? []).map(normalizeAtlas);
  }

  async getAtlas(atlasId: string): Promise<Atlas | null> {
    const atlases = await this.listAtlases();
    return atlases.find((a) => a.id === atlasId) ?? null;
  }

  async saveAtlas(atlas: Atlas): Promise<void> {
    const atlases = await this.listAtlases();
    const idx = atlases.findIndex((a) => a.id === atlas.id);
    if (idx >= 0) atlases[idx] = atlas;
    else atlases.push(atlas);
    localStorage.setItem(ATLASES_KEY, JSON.stringify(atlases));
  }

  async deleteAtlas(atlasId: string): Promise<void> {
    const atlas = await this.getAtlas(atlasId);
    if (atlas) {
      for (const graphId of atlas.graphIds) {
        localStorage.removeItem(graphKey(graphId));
      }
    }
    const atlases = (await this.listAtlases()).filter((a) => a.id !== atlasId);
    localStorage.setItem(ATLASES_KEY, JSON.stringify(atlases));
  }

  async listGraphMetas(atlasId: string): Promise<GraphMeta[]> {
    const atlas = await this.getAtlas(atlasId);
    if (!atlas) return [];
    const metas: GraphMeta[] = [];
    for (const graphId of atlas.graphIds) {
      const graph = readJson<Graph>(graphKey(graphId));
      if (!graph) continue;
      const { nodes, edges, viewport, ...meta } = graph;
      void edges;
      void viewport;
      metas.push({ ...meta, nodeCount: nodes.length });
    }
    return metas;
  }

  async getGraph(graphId: string): Promise<Graph | null> {
    return readJson<Graph>(graphKey(graphId));
  }

  async saveGraph(graph: Graph): Promise<void> {
    localStorage.setItem(graphKey(graph.id), JSON.stringify(graph));
  }

  async deleteGraph(graphId: string): Promise<void> {
    localStorage.removeItem(graphKey(graphId));
  }
}

export const storage: StorageProvider = new LocalStorageProvider();
