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
// 图集
Atlas {
  id: string
  name: string
  description: string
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
| GET | `/atlases` | 图集列表，支持 `?keyword=` 搜索 |
| POST | `/atlases` | 新建图集（自动创建根图），body: `{ name, description }` |
| GET | `/atlases/{atlasId}` | 图集详情（含图的元信息列表，不含 nodes/edges） |
| PATCH | `/atlases/{atlasId}` | 更新图集，body: `{ name?, description? }` |
| DELETE | `/atlases/{atlasId}` | 删除图集及其全部图 |

`GET /atlases` 响应示例：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "items": [
      {
        "id": "atl_xxx", "name": "产品知识库", "description": "",
        "graphIds": ["gph_a"], "rootGraphId": "gph_a",
        "createdAt": 1753545600000, "updatedAt": 1753545600000
      }
    ]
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

导入时服务端需重新生成 id 并重映射 `graphIds`、`parentGraphId`、图节点 `data.graphId` 的引用关系。

## 6. 鉴权（预留）

第二阶段接入用户体系后，所有接口需携带 `Authorization: Bearer <token>`，图集归属于用户，接口只返回当前用户可见的数据。
