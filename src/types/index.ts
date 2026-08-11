import type { Node, Edge, Viewport, Position, XYPosition } from '@xyflow/react';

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

/** RF 节点 data：形状视图用（由领域 MindCell 派生） */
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
  /** 表格布局元数据（仅 shape=table；单元格为 parentId 子节点） */
  table?: TableData;
}

/** 表格布局元数据：行列与尺寸；单元格内容在子 vertex cell 上 */
export interface TableData {
  cols: number;
  rows: number;
  /** 列宽比例，长度 = cols，和为 1；缺省均分 */
  colWidths?: number[];
  /** 行高 px，长度 = rows；缺省均分内容区高度 */
  rowHeights?: number[];
}

/**
 * 领域统一 cell（与 RF 解耦，对齐 draw.io mxCell）。
 * `edge: false` = vertex（形状）；`edge: true` = 连线。
 * 差异主要由 edge 标志 + style 参数表达。
 */
export interface MindCell {
  id: string;
  /** true = 连线；false = 形状 */
  edge: boolean;
  /** 容器父子（仅 vertex） */
  parent?: string | null;
  /** vertex 几何；edge 可占位为 0 */
  x: number;
  y: number;
  width?: number;
  height?: number;
  /** 连线对端 vertex id；悬空为 null */
  source?: string | null;
  target?: string | null;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  sourceFloat?: EdgeFloatPoint;
  targetFloat?: EdgeFloatPoint;
  /** 悬空或绝对端点（替代 RF 视图里的 sourceFree/targetFree） */
  sourcePoint?: XYPosition;
  targetPoint?: XYPosition;
  waypoints?: XYPosition[];
  /** 标签（draw.io value） */
  value: string;
  description?: string;
  style: StyleDict;
  subgraphId?: string;
  ref?: NodeRef;
  ports?: PortConstraint[];
  locked?: boolean;
  table?: TableData;
  zIndex?: number;
}

/** RF 视图：形状节点（由 cellsToRf 派生，含运行时 edgeAnchor） */
export type MindNode = Node<MindCellData, 'cell'>;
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

/** RF 视图：连线 */
export type MindEdge = Edge<MindEdgeData, 'mind'>;

/** 相对节点包围盒的挂点（0–1） */
export interface EdgeFloatPoint {
  x: number;
  y: number;
}

/** RF 边 data（由领域 edge cell 派生） */
export interface MindEdgeData extends Record<string, unknown> {
  style?: StyleDict;
  label?: string;
  sourceFloat?: EdgeFloatPoint;
  targetFloat?: EdgeFloatPoint;
  sourceFree?: XYPosition;
  targetFree?: XYPosition;
  waypoints?: XYPosition[];
}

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

/** 单张图：cells 为真源；nodes/edges 为 RF 适配缓存 */
export interface Graph {
  id: string;
  atlasId: string;
  name: string;
  /** 被哪张图的图节点引用，用于推导路径（面包屑） */
  parentGraphId: string | null;
  /** 领域真源（vertex + edge cells） */
  cells: MindCell[];
  /** 1 = 已采用统一 cell 模型 */
  cellModel?: 1;
  /** RF 视图缓存（含合成 edgeAnchor，保存前由 cells 重算） */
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
export type GraphMeta = Omit<Graph, 'nodes' | 'edges' | 'viewport' | 'cells'> & {
  nodeCount: number;
};

export type WorkMode = 'browse' | 'edit';

/** 导出文件格式 */
export interface GraphExportFile {
  format: 'struct-mind/graph';
  /** 2 = cells 真源 */
  version: 1 | 2;
  graph: Graph;
}

export interface AtlasExportFile {
  format: 'struct-mind/atlas';
  version: 1 | 2;
  /** 导出可附带本地 graphIds/rootGraphId；导入为纯前端，写入 localStorage */
  atlas: Atlas & Partial<Pick<WorkspaceAtlas, 'graphIds' | 'rootGraphId'>>;
  graphs: Graph[];
}
