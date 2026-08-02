import type { Atlas, Graph, User } from '../types';
import { storage } from './storage';

/**
 * 薄封装：图集走真实 API；图内容仍本地直至 Graph 服务就绪。
 * 权限辅助 canEditAtlas 供工作区使用（detail 无 editable 字段）。
 */

export {
  fetchAtlasPage,
  fetchTags,
  createAtlas,
  updateAtlasInfo,
  submitForReview,
  removeAtlas,
} from '../api/structMind';

export type { AtlasPageParams } from '../api/structMind';
export type { AtlasPage } from '../types';

/** 编辑权限：作者本人可编辑（兼容旧本地数据 usr_local） */
export function canEditAtlas(atlas: Atlas, user: User | null): boolean {
  if (!user) return false;
  return atlas.authorId === user.id || atlas.authorId === 'usr_local';
}

/** 保存单张图到本地（Graph API 未就绪） */
export async function saveGraphToServer(graph: Graph): Promise<void> {
  await storage.saveGraph(graph);
}

/** 全部保存：逐张写入本地 */
export async function saveGraphsToServer(graphs: Graph[]): Promise<void> {
  for (const graph of graphs) await storage.saveGraph(graph);
}
