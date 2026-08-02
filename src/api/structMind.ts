import { apiPost } from '../lib/http';
import type { AtlasListItemVO, AtlasPageVO, AtlasVO } from '../types/api';
import type { Atlas, AtlasListEntry, AtlasPage } from '../types';

const BASE = '/api/struct-mind/v1';

function toAtlas(vo: AtlasVO): Atlas {
  return {
    id: vo.id,
    name: vo.name,
    description: vo.description ?? '',
    authorId: vo.authorId,
    authorName: vo.authorName,
    status: vo.status,
    tags: vo.tags ?? [],
    createdAt: vo.createdAt,
    updatedAt: vo.updatedAt,
  };
}

function toListEntry(vo: AtlasListItemVO): AtlasListEntry {
  return { ...toAtlas(vo), editable: vo.editable };
}

function atlasIdBody(atlasId: string): number {
  const n = Number(atlasId);
  if (!Number.isFinite(n)) throw new Error(`无效的图集 ID：${atlasId}`);
  return n;
}

export interface AtlasPageParams {
  keyword?: string;
  editable?: boolean;
  tags?: string[];
  page?: number;
  pageSize?: number;
}

/** POST /atlases/query */
export async function fetchAtlasPage(params: AtlasPageParams): Promise<AtlasPage> {
  const data = await apiPost<AtlasPageVO>(`${BASE}/atlases/query`, {
    keyword: params.keyword || undefined,
    editable: params.editable || undefined,
    tags: params.tags?.length ? params.tags : undefined,
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 10,
  });
  return {
    items: (data.items ?? []).map(toListEntry),
    hasMore: data.hasMore,
    total: data.total,
  };
}

/** POST /tags/query */
export function fetchTags(): Promise<string[]> {
  return apiPost<string[]>(`${BASE}/tags/query`, {});
}

/** POST /atlases/create — 作者由后端从 token 解析 */
export async function createAtlas(body: {
  name: string;
  description: string;
  tags: string[];
}): Promise<Atlas> {
  const vo = await apiPost<AtlasVO>(`${BASE}/atlases/create`, body);
  return toAtlas(vo);
}

/** POST /atlases/update */
export async function updateAtlasInfo(
  atlasId: string,
  patch: Partial<Pick<Atlas, 'name' | 'description' | 'tags'>>,
): Promise<Atlas> {
  const vo = await apiPost<AtlasVO>(`${BASE}/atlases/update`, {
    atlasId: atlasIdBody(atlasId),
    ...patch,
  });
  return toAtlas(vo);
}

/** POST /atlases/submit-review */
export function submitForReview(atlasId: string): Promise<null> {
  return apiPost<null>(`${BASE}/atlases/submit-review`, { atlasId: atlasIdBody(atlasId) });
}

/** POST /atlases/delete */
export function removeAtlas(atlasId: string): Promise<null> {
  return apiPost<null>(`${BASE}/atlases/delete`, { atlasId: atlasIdBody(atlasId) });
}
