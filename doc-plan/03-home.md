# 首页改版：思考与调整方案

> 对 `doc/03-home.md` 与 `doc/assets/home.png` 示意图的理解与实施方案。文件编号与 doc 目录对齐。

## 1. 需求理解

首页从"个人图集入口"升级为**多用户内容门户**：

1. **用户体系**：系统支持登录，图集有归属（作者），编辑权限由后端根据登录态判定。本阶段无后端，登录与鉴权全部前端 mock。
2. **图集元数据扩展**：作者 ID/名称、创建时间、名称、简介、状态（草稿/待审核/已发布）、标签。
3. **首页 = 检索门户**：筛选区（关键词 + 可编辑开关 + 标签）+ 列表区（无限滚动分页），权限驱动行内操作的展示。

## 2. 数据模型调整

```ts
type AtlasStatus = 'draft' | 'pending' | 'published';

interface Atlas {
  // ...原有字段
  authorId: string;
  authorName: string;
  status: AtlasStatus;
  tags: string[];
}

interface User { id: string; name: string }
```

* **状态自动流转，不支持手动选择**：新建 = 草稿；草稿行内展示「发布」操作 → 点击后提示"已提交审核"、状态变为待审核 → 后端审核通过后变为已发布。mock 实现：提交审核后约 8 秒，下一次列表请求时自动"审核通过"。
* **作者由后端鉴权解析**：前端 UI 不传作者字段，mock 服务层（模拟后端）从登录态取当前用户写入。
* 存量本地数据缺少新字段，读取时补默认值（`authorId: 'usr_local'`），登录用户视为可编辑，避免旧数据无法管理。

## 3. mock 边界（将来切换真实后端的对照）

| 前端 mock 函数 | 对应未来接口 | 说明 |
|---|---|---|
| `login(name)` | `POST /auth/login` | 输入用户名即登录，持久化 localStorage |
| `fetchAtlasPage({keyword, editableOnly, tags, page})` | `GET /atlases` | 模拟延迟；返回 `items（含 editable 标记）+ hasMore`；可见范围 = 已发布 + 自己的全部 |
| `fetchTags()` | `GET /tags` | 预置标签 + 数据聚合，"标签值由后端返回" |
| `submitForReview(id)` | `POST /atlases/{id}/submit-review` | 草稿 → 待审核；审核为后端异步（mock 定时通过） |
| `createAtlas / updateAtlasInfo / removeAtlas / importAtlasFile` | 图集 CRUD / 导入 | 作者从登录态解析 |

## 4. 首页布局与交互（对齐 home.png）

```
┌────────────────────────────────────────────────────┐
│ [logo] 结构导图          [新建图集] [导入图集] [头像] │  顶栏
├────────────────────────────────────────────────────┤
│ 关键词 [支持搜索标题/描述/作者        ]              │
│ 可编辑 [是|否]（默认否）                             │  筛选区
│ 标签   (流程)(系统)(架构)(鉴权)...  ← 后端返回，多选  │
├────────────────────────────────────────────────────┤
│ ┌────────────────────┐ ┌────────────────────┐      │
│ │ 标题 [状态]    作者 │ │ ...                │      │  列表区
│ │ 简介省略…hover 全文 │ │                    │      │  1/2 列自适应
│ │ #标签   编辑│删除│⋯ │ │                    │      │
│ └────────────────────┘ └────────────────────┘      │
│              （滚动到底自动加载下一页）               │
└────────────────────────────────────────────────────┘
```

* **搜索触发时机**（按示意图标注）：关键词输入后回车、切换"可编辑"、点选标签——三者任一变化即重置到第一页重新请求。
* **可编辑开关**：默认"否"；未登录时切到"是"会先唤起登录弹窗。
* **列表行**：标题 + 状态徽标（草稿/待审核/已发布），作者右靠；简介超长省略、hover 展示全文；有编辑权限时展示「编辑」「删除」与 ⋯ 菜单（修改信息、导出 JSON），草稿另有「发布」。
* **行为**：点击行 = 浏览模式进入工作区；「编辑」= `?mode=edit` 进入编辑模式；「删除」二次确认。
* **无限滚动**：列表底部放哨兵元素（IntersectionObserver），进入视口且还有下一页时自动加载；到底显示"没有更多了"。
* **滚动条**：细条、悬浮式配色（macOS 原生即滚动时才显示，其他平台以细淡样式弱化）。

## 5. 工作区联动

* 进入工作区默认**浏览模式**；带 `?mode=edit` 且有编辑权限时进编辑模式。
* 无编辑权限（非作者）时模式切换的"编辑"档禁用。

## 6. 涉及文件

* 新增：`src/stores/authStore.ts`、`src/services/mockApi.ts`、`src/features/auth/LoginModal.tsx`、`src/features/auth/UserMenu.tsx`、`src/features/atlas/AtlasListItem.tsx`、`src/assets/logo.png`。
* 重写：`src/pages/HomePage.tsx`；调整：`types`、`storage`（旧数据兼容）、`AtlasFormModal`（标签输入）、`WorkspacePage`/`workspaceStore`/`ModeToggle`（模式与权限）。
* 移除：`atlasStore`（列表逻辑并入 mockApi + 页面状态）、`AtlasCard`（重构为列表行）。
* 文档：`doc/02-api-design.md` 同步新字段、列表查询参数、登录与提交审核接口。
