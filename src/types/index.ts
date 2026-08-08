import type { Node, Edge, Viewport, Position } from '@xyflow/react';

/** 开放样式字典。值域限定为标量，便于 JSON 存储与 diff */
export type StyleDict = Record<string, string | number | boolean>;

/** 指向：判别联合，两类互斥 */
export type NodeRef =
  | { kind: 'node'; graphId: string; nodeId: string; labelSnapshot?: string }
  | { kind: 'url'; href: string; labelSnapshot?: string };

/** 固定端口约束 */
export interface PortConstraint {
  id: string;
  x: number;
  y: number;
  dx?: number;
  dy?: number;
  side: Position;
  bidirectional?: boolean;
}

/** 统一节点数据。差异由 style 与能力字段表达 */
export interface MindCellData extends Record<string, unknown> {
  label: string;
  description?: string;
  style: StyleDict;
  /** 子图入口 */
  subgraphId?: string;
  /** 指向：内部节点与外部链接互斥 */
  ref?: NodeRef;
  ports?: PortConstraint[];
  locked?: boolean;
  /** 表格网格（仅 shape=table） */
  table?: TableData;
}

/** 表格单元格 */
export interface TableCellData {
  text: string;
  style?: StyleDict;
}

/** 内嵌表格模型（行优先 cells） */
export interface TableData {
  cols: number;
  rows: number;
  /** 列宽比例，和为 1 */
  colWidths?: number[];
  /** 行高 px */
  rowHeights?: number[];
  cells: TableCellData[];
}

/** 统一 cell 节点。React Flow type 固定为 'cell'（text/group 第二期） */
export type MindCell = Node<MindCellData, 'cell'>;
export type MindNode = MindCell;
export type MindNodeType = NonNullable<MindNode['type']>;

/** 形状库拖拽 / 点击添加用的模板 */
export interface NodeTemplate {
  shape: string;
  defaultStyle?: StyleDict;
  defaultSize?: { w: number; h: number };
  label?: string;
  /** 有值则为子图入口节点 */
  subgraphId?: string;
  /** 表格默认网格 */
  table?: TableData;
}

export type MindEdge = Edge;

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
  /** 打开工作区时由 atlases/detail 写入；本地纯导入图集可自标 true */
  editable: boolean;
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
  /** 乐观锁版本；本地草稿可缺省，保存后由服务端回写 */
  rev?: number;
  /** false = 仅元信息占位，内容未加载 */
  loaded?: boolean;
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
