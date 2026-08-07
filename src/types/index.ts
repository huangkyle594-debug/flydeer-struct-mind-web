import type { Node, Edge, Viewport } from '@xyflow/react';

/** 基础节点：标题 + 描述 */
export interface BasicNodeData extends Record<string, unknown> {
  label: string;
  description: string;
}

/** 图节点：引用图集内另一张图，实现图的嵌套 */
export interface GraphNodeData extends Record<string, unknown> {
  label: string;
  description: string;
  graphId: string;
}

export type BasicNode = Node<BasicNodeData, 'basic'>;
export type GraphRefNode = Node<GraphNodeData, 'graph'>;
export type MindNode = BasicNode | GraphRefNode;

export type MindEdge = Edge;

export type MindNodeType = NonNullable<MindNode['type']>;

/** 用户（来自 GET /api/v1/user/me） */
export interface User {
  id: string;
  name: string;
  verified: boolean;
  channel?: 'PHONE' | 'GITEE' | 'GITHUB';
}

/** 图集状态：DRAFT → PENDING → PUBLISHED（服务端流转） */
export type AtlasStatus = 'DRAFT' | 'PENDING' | 'PUBLISHED';

/** 图集元信息（对齐后端 AtlasVO，不含下属图） */
export interface Atlas {
  id: string;
  name: string;
  description: string;
  /** 作者由后端从 Token 解析写入 */
  authorId: string;
  authorName: string;
  status: AtlasStatus;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

/** 首页列表项：后端返回是否有编辑权限 */
export interface AtlasListEntry extends Atlas {
  editable: boolean;
}

/** 工作区本地侧车：图引用仅存前端，服务端图集接口不返回 */
export interface WorkspaceAtlas extends Atlas {
  graphIds: string[];
  rootGraphId: string;
}

/** 首页分页结果 */
export interface AtlasPage {
  items: AtlasListEntry[];
  hasMore: boolean;
  total: number;
}

/** 单张图 */
export interface Graph {
  id: string;
  atlasId: string;
  name: string;
  /** 被哪张图的图节点引用，用于推导路径（面包屑） */
  parentGraphId: string | null;
  nodes: MindNode[];
  edges: MindEdge[];
  viewport?: Viewport;
  createdAt: number;
  updatedAt: number;
}

/** 图的元信息（列表 / 搜索场景，不含节点数据） */
export type GraphMeta = Omit<Graph, 'nodes' | 'edges' | 'viewport'> & {
  nodeCount: number;
};

export type WorkMode = 'browse' | 'edit';

/** 导出文件格式，与 doc/02-api-design.md 保持一致 */
export interface GraphExportFile {
  format: 'struct-mind/graph';
  version: 1;
  graph: Graph;
}

export interface AtlasExportFile {
  format: 'struct-mind/atlas';
  version: 1;
  /** 导出可附带本地 graphIds/rootGraphId；导入为纯前端，写入 localStorage */
  atlas: Atlas & Partial<Pick<WorkspaceAtlas, 'graphIds' | 'rootGraphId'>>;
  graphs: Graph[];
}
