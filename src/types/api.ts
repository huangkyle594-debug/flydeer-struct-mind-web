/** 后端统一响应信封（用户中心 / 业务 API） */
export type ApiResult<T> = {
  code: number;
  message: string;
  data: T;
};

export type JwtTokenVO = {
  accessToken: string;
  refreshToken: string | null;
  expiresInSeconds: number;
};

export type LoginChannel = 'PHONE' | 'GITEE' | 'GITHUB';

export type UserProfileVO = {
  userId: number;
  channel: LoginChannel;
  name: string;
  verified: boolean;
  phone: string | null;
};

export type AtlasStatusVO = 'DRAFT' | 'PENDING' | 'PUBLISHED';

/** 图集 VO（不含下属图信息） */
export type AtlasVO = {
  id: number;
  name: string;
  description: string;
  authorId: number;
  authorName: string;
  status: AtlasStatusVO;
  tags: string[];
  createdAt: number;
  updatedAt: number;
  editable: boolean;
};

export type AtlasPageVO = {
  list: AtlasVO[];
  hasMore: boolean;
  total: number;
  page?: number;
  pageSize?: number;
};

/** 图元信息 VO（对齐 doc-plan/07-graph-api.md） */
export type GraphMetaVO = {
  graphId: string;
  atlasId: number;
  name: string;
  /** 根图为 null；后端可能省略该字段 */
  parentGraphId?: string | null;
  nodeCount: number;
  rev: number;
  createdAt: number;
  updatedAt: number;
};

export type GraphContentVO = {
  nodes: unknown[];
  edges: unknown[];
  viewport?: { x: number; y: number; zoom: number };
};

export type GraphVO = GraphMetaVO & {
  content: GraphContentVO;
};

export type GraphSaveResultVO = {
  graphId: string;
  ok: boolean;
  rev: number;
  code: number;
};

export type GraphBatchSaveVO = {
  okCount: number;
  results: GraphSaveResultVO[];
};
