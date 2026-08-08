import { apiGet, apiPost } from '../lib/http';
import type { AtlasPageVO, AtlasVO } from '../types/api';
import type { Atlas, AtlasListEntry, AtlasPage } from '../types';

/** 与 doc/21-图集服务-api.md 对齐 */
const BASE = '/api/v1/struct-mind/atlases';

function toAtlas(vo: AtlasVO): Atlas {
  return {
    id: String(vo.id),
    name: vo.name,
    description: vo.description ?? '',
    authorId: String(vo.authorId),
    authorName: vo.authorName ?? '',
    status: vo.status,
    tags: vo.tags ?? [],
    createdAt: vo.createdAt,
    updatedAt: vo.updatedAt,
  };
}

function toListEntry(vo: AtlasVO): AtlasListEntry {
  return { ...toAtlas(vo), editable: vo.editable };
}

function atlasIdBody(atlasId: string): number {
  const n = Number(atlasId);
  if (!Number.isFinite(n)) throw new Error(`无效的图集 ID：${atlasId}`);
  return n;
}

/** 列表权限筛选：公开列表 | 我创建的 | 我管理的 */
export type AtlasPermissionScope = 'PUBLISHED' | 'CREATED' | 'MANAGED';

export interface AtlasPageParams {
  keyword?: string;
  /** 权限范围；`PUBLISHED` 为公开列表默认 */
  scope?: AtlasPermissionScope;
  tags?: string[];
  page?: number;
  pageSize?: number;
}

/** POST .../atlases/query — PageRequest */
export async function fetchAtlasPage(params: AtlasPageParams): Promise<AtlasPage> {
  const data = await apiPost<AtlasPageVO>(`${BASE}/query`, {
    query: {
      keyword: params.keyword || undefined,
      scope: params.scope ?? 'PUBLISHED',
      tags: params.tags?.length ? params.tags : undefined,
    },
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 10,
    orderBy: 'updated_at',
    isAsc: false,
  });
  return {
    items: (data.list ?? []).map(toListEntry),
    hasMore: data.hasMore,
    total: data.total,
  };
}

/** GET .../atlases/tags */
export function fetchTags(): Promise<string[]> {
  return apiGet<string[]>(`${BASE}/tags`);
}

/** POST .../atlases/detail — 鉴权与列表一致；作者/委托人可读草稿 */
export async function fetchAtlasDetail(atlasId: string): Promise<AtlasListEntry> {
  const vo = await apiPost<AtlasVO>(`${BASE}/detail`, { atlasId: atlasIdBody(atlasId) });
  return toListEntry(vo);
}

/** POST .../atlases/create — 需已实名；作者由后端从 token 解析 */
export async function createAtlas(body: {
  name: string;
  description: string;
  tags: string[];
}): Promise<Atlas> {
  const vo = await apiPost<AtlasVO>(`${BASE}/create`, body);
  return toAtlas(vo);
}

/** POST .../atlases/update — 需已实名 + 可编辑 */
export async function updateAtlasInfo(
  atlasId: string,
  patch: Partial<Pick<Atlas, 'name' | 'description' | 'tags'>>,
): Promise<Atlas> {
  const vo = await apiPost<AtlasVO>(`${BASE}/update`, {
    atlasId: atlasIdBody(atlasId),
    ...patch,
  });
  return toAtlas(vo);
}

/** POST .../atlases/submit-review — 需已实名 + 可编辑 */
export function submitForReview(atlasId: string): Promise<null> {
  return apiPost<null>(`${BASE}/submit-review`, { atlasId: atlasIdBody(atlasId) });
}

/** POST .../atlases/delete — 需已实名 + 可编辑 */
export function removeAtlas(atlasId: string): Promise<null> {
  return apiPost<null>(`${BASE}/delete`, { atlasId: atlasIdBody(atlasId) });
}
