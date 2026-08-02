import type { Graph, GraphMeta, WorkspaceAtlas } from '../types';

/**
 * 工作区本地侧车：图引用与图内容存 localStorage。
 * 图集元信息以服务端为准；此处仅缓存 graphIds / rootGraphId 便于本地编辑。
 */
export interface StorageProvider {
  listLocalAtlases(): Promise<WorkspaceAtlas[]>;
  getLocalAtlas(atlasId: string): Promise<WorkspaceAtlas | null>;
  saveLocalAtlas(atlas: WorkspaceAtlas): Promise<void>;
  deleteLocalAtlas(atlasId: string): Promise<void>;
  listGraphsByAtlas(atlasId: string): Promise<Graph[]>;

  listGraphMetas(atlasId: string): Promise<GraphMeta[]>;
  getGraph(graphId: string): Promise<Graph | null>;
  saveGraph(graph: Graph): Promise<void>;
  deleteGraph(graphId: string): Promise<void>;
}

const ATLASES_KEY = 'struct-mind:atlases';
/** 旧 mock 种子标记；存在时说明 localStorage 里可能混有演示图集 */
const LEGACY_SEED_KEY = 'struct-mind:seeded:v1';
const graphKey = (id: string) => `struct-mind:graph:${id}`;

/**
 * 清理旧 mock 种子图集（authorId 形如 usr_*），避免首页把演示数据与后端列表混在一起。
 * 用户本人的纯前端导入（authorId = 真实 userId）会保留。
 */
export function purgeLegacyMockAtlases(): void {
  const raw = readJson<Partial<WorkspaceAtlas>[]>(ATLASES_KEY) ?? [];
  const keep: Partial<WorkspaceAtlas>[] = [];
  for (const entry of raw) {
    const authorId = entry.authorId ?? '';
    const isLegacyMock = authorId === 'usr_local' || authorId.startsWith('usr_');
    if (isLegacyMock) {
      for (const graphId of entry.graphIds ?? []) {
        localStorage.removeItem(graphKey(graphId));
      }
      continue;
    }
    keep.push(entry);
  }
  localStorage.setItem(ATLASES_KEY, JSON.stringify(keep));
  localStorage.removeItem(LEGACY_SEED_KEY);
}

function readJson<T>(key: string): T | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** 存量数据兼容：补齐作者/状态/标签与图引用默认值 */
function normalizeWorkspaceAtlas(raw: Partial<WorkspaceAtlas> & { id: string }): WorkspaceAtlas {
  return {
    id: raw.id,
    name: raw.name ?? '',
    description: raw.description ?? '',
    authorId: raw.authorId ?? 'usr_local',
    authorName: raw.authorName ?? '本地用户',
    status: raw.status ?? 'draft',
    tags: raw.tags ?? [],
    graphIds: raw.graphIds ?? [],
    rootGraphId: raw.rootGraphId ?? raw.graphIds?.[0] ?? '',
    createdAt: raw.createdAt ?? Date.now(),
    updatedAt: raw.updatedAt ?? Date.now(),
  };
}

class LocalStorageProvider implements StorageProvider {
  async listLocalAtlases(): Promise<WorkspaceAtlas[]> {
    const raw = readJson<Partial<WorkspaceAtlas>[]>(ATLASES_KEY) ?? [];
    return raw
      .filter((a): a is Partial<WorkspaceAtlas> & { id: string } => typeof a?.id === 'string')
      .map(normalizeWorkspaceAtlas);
  }

  async getLocalAtlas(atlasId: string): Promise<WorkspaceAtlas | null> {
    const atlases = await this.listLocalAtlases();
    return atlases.find((a) => a.id === atlasId) ?? null;
  }

  async saveLocalAtlas(atlas: WorkspaceAtlas): Promise<void> {
    const atlases = await this.listLocalAtlases();
    const idx = atlases.findIndex((a) => a.id === atlas.id);
    if (idx >= 0) atlases[idx] = atlas;
    else atlases.push(atlas);
    localStorage.setItem(ATLASES_KEY, JSON.stringify(atlases));
  }

  async deleteLocalAtlas(atlasId: string): Promise<void> {
    const atlas = await this.getLocalAtlas(atlasId);
    if (atlas) {
      for (const graphId of atlas.graphIds) {
        localStorage.removeItem(graphKey(graphId));
      }
    }
    const atlases = (await this.listLocalAtlases()).filter((a) => a.id !== atlasId);
    localStorage.setItem(ATLASES_KEY, JSON.stringify(atlases));
  }

  async listGraphsByAtlas(atlasId: string): Promise<Graph[]> {
    const local = await this.getLocalAtlas(atlasId);
    if (local?.graphIds.length) {
      const graphs: Graph[] = [];
      for (const graphId of local.graphIds) {
        const graph = readJson<Graph>(graphKey(graphId));
        if (graph) graphs.push(graph);
      }
      return graphs;
    }
    // 无侧车索引时：扫描已知图（仅通过侧车 graphIds 维护，无则空）
    return [];
  }

  async listGraphMetas(atlasId: string): Promise<GraphMeta[]> {
    const graphs = await this.listGraphsByAtlas(atlasId);
    return graphs.map((graph) => {
      const { nodes, edges, viewport, ...meta } = graph;
      void edges;
      void viewport;
      return { ...meta, nodeCount: nodes.length };
    });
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
