# 需求理解与总体设计

> 本文档是对 `doc/01-introduce.md` 的理解与展开，作为开发的设计依据。文件结构和编号与 doc 目录保持对齐。

## 1. 项目定位

飞天小鹭-结构化思维导图，是一个基于 React + React Flow（`@xyflow/react`）的思维导图工具。与传统单张思维导图的核心差异在于**结构化**：

1. **图与图可以嵌套**：节点的类型可以是"图"，双击图节点即可进入子图，类似于文件夹目录的层级结构。
2. **跨图链接**：同一图集内的图可以互相连接引用，强调单张图在整套知识体系中的全局定位。
3. **图集即工作区**：图集（Atlas）是图的集合与关联边界，跨图集的图互不关联。

部署路径：`www.flydeer.com/struct-mind`，前端构建时以 `/struct-mind/` 为 base 路径。

## 2. 核心概念模型

```
图集 Atlas（独立工作区）
 └── 图 Graph（可多张，可通过图节点嵌套形成树状路径）
      ├── 节点 Node（第一阶段：基础节点 basic、图节点 graph）
      └── 连线 Edge（第一阶段：默认连线）
```

### 2.1 图集（Atlas）

* 思维导图的集合，是关联关系的边界：图集内的图可互相连接，跨图集无关联。
* 用户可以创建、编辑、删除图集，每个图集是一个独立工作区。

### 2.2 图（Graph）

* 由节点与连线构成，基于 React Flow 渲染。
* 图具有**路径定位**：通过"图节点"的嵌套关系推导出类似 `根图/子图A/子子图B` 的路径，在工作区顶部以面包屑形式展示。
* 一个图集内可以同时打开多张图（Tab 形式），但同一时刻只有一张图处于激活状态（可编辑/浏览）。

### 2.3 节点（Node）

第一阶段只实现最简形态，但类型系统预留扩展：

* `basic`：基础节点，包含标题与描述。
* `graph`：图节点，引用图集内另一张图的 id，实现图的嵌套。双击进入被引用的图。

### 2.4 连线（Edge）

第一阶段使用最简单的默认连线（贝塞尔曲线），类型系统预留扩展（后续可加标签、样式、方向语义等）。

## 3. 工作模式

| 模式 | 能力 |
|------|------|
| 编辑模式 | 新建/修改/删除节点与连线，拖拽左侧面板添加节点，编辑节点属性 |
| 浏览模式 | 画布只读，可拖动视野与缩放，双击图节点跳转子图，查看节点详情 |

## 4. 数据模型设计

```ts
interface Atlas {
  id: string;
  name: string;
  description: string;
  graphIds: string[];      // 属于该图集的图
  rootGraphId: string;     // 图集的入口图
  createdAt: number;
  updatedAt: number;
}

interface Graph {
  id: string;
  atlasId: string;
  name: string;
  parentGraphId: string | null; // 由哪张图的图节点引用（用于推导路径）
  nodes: MindNode[];            // React Flow Node，data 内含业务字段
  edges: MindEdge[];            // React Flow Edge
  viewport?: { x: number; y: number; zoom: number };
  createdAt: number;
  updatedAt: number;
}

// 节点 data
interface BasicNodeData { label: string; description: string }
interface GraphNodeData { label: string; description: string; graphId: string }
```

* 图的路径由 `parentGraphId` 链向上推导，不冗余存储，避免移动/改名时失步。
* `nodes` / `edges` 直接沿用 React Flow 的结构（`id/position/type/data`、`id/source/target`），导入导出即原样序列化。

## 5. 架构分层

```
UI 层（pages / features / components）
   │
状态层（zustand stores：atlasStore、workspaceStore）
   │
服务层（StorageProvider 接口）
   ├── LocalStorageProvider（第一阶段：localStorage 持久化）
   └── HttpProvider（第二阶段：对接后端 REST API，见 doc/02-api-design.md）
```

* 所有数据读写经过 `StorageProvider` 接口，第一阶段落地 localStorage，后续切换后端时 UI 与状态层不需要改动。
* JSON 导入导出（单图 / 整图集）在服务层实现，格式与未来后端接口的传输结构保持一致。

## 6. 第一阶段交付范围

1. 本文档与 UI 设计文档（`doc-plan/`）、接口设计文档（`doc/02-api-design.md`）。
2. 可运行的项目骨架：首页（图集列表、搜索、新建、导入）+ 工作区（画布、Tab、面包屑、节点面板、详情面板、模式切换、子图跳转）。
3. localStorage 自动保存；单图 / 图集的 JSON 导入导出。
