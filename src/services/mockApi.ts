import type { Graph } from '../types';
import { normalizeGraph } from '../flow/cellModel';
import { storage } from './storage';
import * as graphsApi from '../api/graphs';
import { ApiError, ErrorCode } from '../lib/apiError';

/**
 * 薄封装：图集走真实 API；图内容优先走图服务，未就绪时回退本地。
 */

export {
  fetchAtlasPage,
  fetchAtlasDetail,
  fetchTags,
  createAtlas,
  updateAtlasInfo,
  submitForReview,
  removeAtlas,
} from '../api/structMind';

export type { AtlasPageParams } from '../api/structMind';
export type { AtlasPage } from '../types';

/** 工作区编辑权限：以 atlases/detail 返回的 editable 为准 */
export function canEditAtlas(atlas: { editable?: boolean } | null | undefined): boolean {
  return atlas?.editable === true;
}

/** 图服务未就绪 / 网络失败时回退本地；冲突与鉴权错误上抛 */
function isGraphApiUnavailable(err: unknown): boolean {
  if (err instanceof ApiError) {
    if (err.code === 42130 || err.code === 42140) return false;
    if (err.code === ErrorCode.NEED_LOGIN || err.code === ErrorCode.NEED_VERIFY) return false;
    if (err.code === ErrorCode.AUTH_ACCESS_TOKEN || err.code === ErrorCode.AUTH_REFRESH_TOKEN) {
      return false;
    }
    return true;
  }
  return true;
}

/** 保存单张图：优先图服务，失败回退本地草稿 */
export async function saveGraphToServer(graph: Graph): Promise<Graph> {
  const normalized = normalizeGraph(graph);
  try {
    const meta = await graphsApi.saveGraph(normalized);
    const saved: Graph = {
      ...normalized,
      rev: meta.rev,
      updatedAt: meta.updatedAt,
      loaded: true,
    };
    await storage.saveGraph(saved);
    return saved;
  } catch (err) {
    if (!isGraphApiUnavailable(err)) throw err;
    await storage.saveGraph(normalized);
    return { ...normalized, loaded: true };
  }
}

/** 全部保存：优先批量接口，失败则逐张（含本地回退） */
export async function saveGraphsToServer(graphs: Graph[]): Promise<Graph[]> {
  if (graphs.length === 0) return [];
  const atlasId = graphs[0]?.atlasId;
  if (!atlasId) return [];

  try {
    const result = await graphsApi.batchSaveGraphs(atlasId, graphs);
    const byId = new Map(graphs.map((g) => [g.id, g]));
    const saved: Graph[] = [];
    for (const item of result.results) {
      const local = byId.get(item.graphId);
      if (!local) continue;
      if (item.ok) {
        const next: Graph = { ...local, rev: item.rev, loaded: true, updatedAt: Date.now() };
        await storage.saveGraph(next);
        saved.push(next);
      }
    }
    return saved;
  } catch (err) {
    if (!isGraphApiUnavailable(err)) throw err;
    const saved: Graph[] = [];
    for (const graph of graphs) {
      await storage.saveGraph(graph);
      saved.push({ ...graph, loaded: true });
    }
    return saved;
  }
}

/** 拉取图集内图元信息；失败回退本地 */
export async function listGraphsForAtlas(atlasId: string): Promise<Graph[]> {
  try {
    const metas = await graphsApi.listGraphs(atlasId);
    return metas.map((m) => ({
      id: m.id,
      atlasId: m.atlasId,
      name: m.name,
      parentGraphId: m.parentGraphId,
      cells: [],
      cellModel: 1 as const,
      nodes: [],
      edges: [],
      rev: m.rev,
      loaded: false,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
    }));
  } catch (err) {
    if (!isGraphApiUnavailable(err)) throw err;
    const local = await storage.listGraphsByAtlas(atlasId);
    return local.map((g) => ({
      ...normalizeGraph(g),
      loaded: true,
      rev: g.rev ?? 0,
    }));
  }
}

/** 拉取单图内容；失败回退本地 */
export async function loadGraphContent(graphId: string): Promise<Graph | null> {
  try {
    const graph = await graphsApi.fetchGraphDetail(graphId);
    const normalized = normalizeGraph(graph);
    await storage.saveGraph(normalized);
    return normalized;
  } catch (err) {
    if (!isGraphApiUnavailable(err)) throw err;
    const local = await storage.getGraph(graphId);
    return local ? normalizeGraph(local) : null;
  }
}
