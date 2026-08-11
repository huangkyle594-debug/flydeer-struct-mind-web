import type { Graph, GraphMeta, WorkspaceAtlas } from '../types';
import { graphForPersist, normalizeGraph } from '../flow/cellModel';

/**
 * 工作区本地侧车：图引用与图内容存 localStorage。
 * 图集列表/元信息以服务端为准；此处只服务工作区内的图。
 */
export interface StorageProvider {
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

function readAtlasIndex(): WorkspaceAtlas[] {
  const raw = readJson<Partial<WorkspaceAtlas>[]>(ATLASES_KEY) ?? [];
  return raw
    .filter((a): a is Partial<WorkspaceAtlas> & { id: string } => typeof a?.id === 'string')
    .map((raw) => ({
      id: raw.id,
      name: raw.name ?? '',
      description: raw.description ?? '',
      authorId: raw.authorId ?? '',
      authorName: raw.authorName ?? '',
      status: raw.status ?? 'DRAFT',
      tags: raw.tags ?? [],
      graphIds: raw.graphIds ?? [],
      rootGraphId: raw.rootGraphId ?? '',
      editable: raw.editable ?? false,
      createdAt: raw.createdAt ?? Date.now(),
      updatedAt: raw.updatedAt ?? Date.now(),
    }));
}

class LocalStorageProvider implements StorageProvider {
  async getLocalAtlas(atlasId: string): Promise<WorkspaceAtlas | null> {
    return readAtlasIndex().find((a) => a.id === atlasId) ?? null;
  }

  async saveLocalAtlas(atlas: WorkspaceAtlas): Promise<void> {
    const atlases = readAtlasIndex();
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
    const atlases = readAtlasIndex().filter((a) => a.id !== atlasId);
    localStorage.setItem(ATLASES_KEY, JSON.stringify(atlases));
  }

  async listGraphsByAtlas(atlasId: string): Promise<Graph[]> {
    const local = await this.getLocalAtlas(atlasId);
    if (!local?.graphIds.length) return [];
    const graphs: Graph[] = [];
    for (const graphId of local.graphIds) {
      const graph = readJson<Graph>(graphKey(graphId));
      if (graph) graphs.push(graph);
    }
    return graphs;
  }

  async listGraphMetas(atlasId: string): Promise<GraphMeta[]> {
    const graphs = await this.listGraphsByAtlas(atlasId);
    return graphs.map((graph) => {
      const g = normalizeGraph(graph);
      const { nodes, edges, viewport, cells, ...meta } = g;
      void edges;
      void viewport;
      void nodes;
      return {
        ...meta,
        nodeCount: (cells ?? []).filter((c) => !c.edge).length,
      };
    });
  }

  async getGraph(graphId: string): Promise<Graph | null> {
    const raw = readJson<Graph>(graphKey(graphId));
    return raw ? normalizeGraph(raw) : null;
  }

  async saveGraph(graph: Graph): Promise<void> {
    localStorage.setItem(graphKey(graph.id), JSON.stringify(graphForPersist(graph)));
  }

  async deleteGraph(graphId: string): Promise<void> {
    localStorage.removeItem(graphKey(graphId));
  }
}

export const storage: StorageProvider = new LocalStorageProvider();
