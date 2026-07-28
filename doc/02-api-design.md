# 接口设计（预留）

> 第一阶段数据存储在浏览器本地（localStorage），本文档为第二阶段后端服务的 REST 接口预设计。前端已通过 `StorageProvider` 接口抽象数据读写，后端就绪后新增 `HttpProvider` 实现即可切换。

## 1. 约定

* Base URL：`/api/struct-mind/v1`
* 格式：请求与响应均为 JSON；时间戳为毫秒级 Unix 时间。
* 响应包裹结构：

```json
{ "code": 0, "message": "ok", "data": { } }
```

* 错误码：`0` 成功；`40001` 参数错误；`40401` 资源不存在；`50000` 服务器错误。

## 2. 数据结构

与前端 `src/types` 保持一一对应。

```ts
// 图集状态：自动流转，不支持手动修改
// draft --提交审核--> pending --后端审核通过--> published
AtlasStatus = 'draft' | 'pending' | 'published'

// 图集
Atlas {
  id: string
  name: string
  description: string
  authorId: string      // 作者由后端鉴权解析，创建/导入接口不接收该字段
  authorName: string
  status: AtlasStatus
  tags: string[]        // 标签，标签全集由 GET /tags 返回
  graphIds: string[]
  rootGraphId: string
  createdAt: number
  updatedAt: number
}

// 图（nodes/edges 为 React Flow 序列化结构）
Graph {
  id: string
  atlasId: string
  name: string
  parentGraphId: string | null
  nodes: Node[]      // { id, type: 'basic'|'graph', position: {x,y}, data }
  edges: Edge[]      // { id, source, target }
  viewport?: { x: number, y: number, zoom: number }
  createdAt: number
  updatedAt: number
}
```

## 3. 图集接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/atlases` | 图集列表（分页），见下方查询参数 |
| GET | `/tags` | 标签全集（预置 + 数据聚合），用于首页筛选区 |
| POST | `/atlases` | 新建图集（自动创建根图，状态=草稿，作者取自鉴权），body: `{ name, description, tags }` |
| GET | `/atlases/{atlasId}` | 图集详情（含图的元信息列表，不含 nodes/edges） |
| PATCH | `/atlases/{atlasId}` | 更新图集信息，body: `{ name?, description?, tags? }` |
| POST | `/atlases/{atlasId}/submit-review` | 草稿提交审核（draft → pending）；审核由后端异步完成，通过后 pending → published |
| DELETE | `/atlases/{atlasId}` | 删除图集及其全部图（需编辑权限） |

`GET /atlases` 查询参数（对应首页筛选区与无限滚动）：

| 参数 | 类型 | 说明 |
|------|------|------|
| `keyword` | string | 匹配标题/简介/作者名 |
| `editable` | boolean | 仅返回当前用户可编辑的图集 |
| `tags` | string（逗号分隔） | 命中任一标签即返回 |
| `page` / `pageSize` | number | 分页，默认 pageSize=10 |

可见范围：已发布的全部图集 + 当前用户自己的全部图集（含草稿/待审核）。每项附带 `editable` 标记（后端按鉴权判定），前端据此展示编辑/删除操作。

`GET /atlases` 响应示例：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "items": [
      {
        "id": "atl_xxx", "name": "产品知识库", "description": "",
        "authorId": "usr_xxx", "authorName": "知远",
        "status": "published", "tags": ["架构", "入门"],
        "graphIds": ["gph_a"], "rootGraphId": "gph_a",
        "createdAt": 1753545600000, "updatedAt": 1753545600000,
        "editable": false
      }
    ],
    "hasMore": true,
    "total": 42
  }
}
```

## 4. 图接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/atlases/{atlasId}/graphs` | 图集内图的元信息列表，支持 `?keyword=` |
| POST | `/atlases/{atlasId}/graphs` | 新建图，body: `{ name, parentGraphId? }` |
| GET | `/graphs/{graphId}` | 图完整内容（含 nodes/edges/viewport） |
| PUT | `/graphs/{graphId}` | 全量保存图内容，body: `{ name?, nodes, edges, viewport? }` |
| PATCH | `/graphs/{graphId}` | 更新图元信息，body: `{ name?, parentGraphId? }` |
| DELETE | `/graphs/{graphId}` | 删除图（其子图的 parentGraphId 置空，引用它的图节点标记失效） |

> 第一阶段编辑保存以图为粒度全量 PUT（与 localStorage 行为一致）；后续如需协同编辑再引入增量 PATCH（节点/边级别）。
>
> **保存语义**：编辑产生的变更先落本地草稿（前端自动），推送后端须经显式保存（操作菜单的「保存当前图 / 全部保存」，或关闭图/离开工作区时的保存确认）。「全部保存」第一阶段实现为对每张脏图逐个 `PUT /graphs/{graphId}`；若图较多可在第二阶段增加批量端点 `PUT /atlases/{atlasId}/graphs`（body 为 `Graph[]`），前端 mock 层已按批量函数封装，届时只需替换实现。

## 5. 导入导出接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/graphs/{graphId}/export` | 导出单图 JSON |
| POST | `/atlases/{atlasId}/graphs/import` | 导入单图到指定图集 |
| GET | `/atlases/{atlasId}/export` | 导出整个图集 JSON |
| POST | `/atlases/import` | 导入图集（新建一个图集） |

导出文件格式（与前端本地导入导出使用**同一格式**）：

```json
// 单图
{ "format": "struct-mind/graph", "version": 1, "graph": { /* Graph */ } }

// 图集
{ "format": "struct-mind/atlas", "version": 1, "atlas": { /* Atlas */ }, "graphs": [ /* Graph[] */ ] }
```

导入时服务端需重新生成 id 并重映射 `graphIds`、`parentGraphId`、图节点 `data.graphId` 的引用关系；作者重置为当前登录用户（鉴权解析），状态重置为草稿。

## 6. 鉴权

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/auth/login` | 登录，body: `{ username, password }`，返回 token 与用户信息（当前前端 mock：输入用户名即登录） |
| POST | `/auth/logout` | 退出登录 |
| GET | `/auth/me` | 当前用户信息 |

登录后所有接口携带 `Authorization: Bearer <token>`。创建/导入图集的**作者由后端从鉴权信息解析**，前端不传作者字段；列表接口的 `editable` 同样由后端判定。未登录时可访问列表/详情的已发布内容，写操作返回 401。
