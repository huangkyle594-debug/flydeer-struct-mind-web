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

/** 用户（mock 登录体系） */
export interface User {
  id: string;
  name: string;
}

/** 图集状态：自动流转 草稿 → (发布) 待审核 → (后端审核) 已发布 */
export type AtlasStatus = 'draft' | 'pending' | 'published';

/** 图集：思维导图的集合，关联关系的边界，独立工作区 */
export interface Atlas {
  id: string;
  name: string;
  description: string;
  /** 作者由后端鉴权解析（mock：登录态写入） */
  authorId: string;
  authorName: string;
  status: AtlasStatus;
  tags: string[];
  graphIds: string[];
  rootGraphId: string;
  createdAt: number;
  updatedAt: number;
}

/** 首页列表项：后端返回是否有编辑权限 */
export interface AtlasListEntry extends Atlas {
  editable: boolean;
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
  atlas: Atlas;
  graphs: Graph[];
}
