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

export type AtlasStatusVO = 'draft' | 'pending' | 'published';

/** 图集 VO（不含下属图信息） */
export type AtlasVO = {
  id: string;
  name: string;
  description: string;
  authorId: string;
  authorName: string;
  status: AtlasStatusVO;
  tags: string[];
  createdAt: number;
  updatedAt: number;
};

export type AtlasListItemVO = AtlasVO & {
  editable: boolean;
};

export type AtlasPageVO = {
  items: AtlasListItemVO[];
  hasMore: boolean;
  total: number;
};
