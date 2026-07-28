import type { Atlas, AtlasExportFile, AtlasListEntry, Graph, MindNode, User } from '../types';
import { storage } from './storage';
import { remapAtlasImport } from './importExport';
import { genId } from '../utils/id';
import { useAuthStore } from '../stores/authStore';

/**
 * 模拟后端接口层（对照 doc/02-api-design.md）。
 * 后端就绪后，本文件的函数替换为真实 HTTP 调用，签名保持不变。
 */

const PAGE_SIZE = 10;
const LATENCY_MS = 250;
/** mock 审核：提交审核超过该时长后，下一次列表请求时自动"审核通过" */
const REVIEW_PASS_MS = 8000;
const SEED_KEY = 'struct-mind:seeded:v1';

/** 标签由后端返回：预置 + 数据聚合 */
const PRESET_TAGS = [
  '流程', '系统', '架构', '鉴权', '入门', '进阶', '计算机',
  '调试', '机器学习', 'Web', '运维', '数据库', '网络', '安全',
];

const delay = (ms = LATENCY_MS) => new Promise((resolve) => setTimeout(resolve, ms));

/** 编辑权限（mock 后端鉴权）：作者本人可编辑；旧版本本地数据视为登录用户所有 */
export function canEditAtlas(atlas: Atlas, user: User | null): boolean {
  if (!user) return false;
  return atlas.authorId === user.id || atlas.authorId === 'usr_local';
}

function requireUser(): User {
  const user = useAuthStore.getState().user;
  if (!user) throw new Error('未登录');
  return user;
}

// ---------- seed 演示数据 ----------

interface SeedEntry {
  name: string;
  description: string;
  author: string;
  tags: string[];
  labels: string[];
}

const SEED_ENTRIES: SeedEntry[] = [
  { name: 'TCP/IP 网络分层', description: '从物理层到应用层的职责划分，以及各层典型协议之间的依赖关系。', author: '知远', tags: ['网络', '计算机', '入门'], labels: ['应用层', '传输层', '网络层', '链路层'] },
  { name: '微服务架构演进', description: '单体到微服务的拆分路径：边界划分、服务治理、数据一致性的取舍。', author: '白汀', tags: ['架构', '系统', '进阶'], labels: ['单体应用', '垂直拆分', '服务治理', '事件驱动'] },
  { name: 'OAuth2 鉴权流程', description: '四种授权模式的适用场景，授权码模式的完整交互时序。', author: '知远', tags: ['鉴权', '安全', 'Web'], labels: ['授权请求', '授权码', '换取令牌', '访问资源'] },
  { name: 'CI/CD 流水线设计', description: '从提交到上线的自动化链路：构建、测试、制品、部署与回滚策略。', author: '洲屿', tags: ['运维', '流程'], labels: ['代码提交', '构建测试', '制品仓库', '灰度发布'] },
  { name: '数据库索引原理', description: 'B+ 树的组织方式，聚簇/二级索引的区别，回表与覆盖索引。', author: '白汀', tags: ['数据库', '进阶'], labels: ['B+ 树', '聚簇索引', '二级索引', '覆盖索引'] },
  { name: 'React 渲染机制', description: '从触发更新到提交 DOM：调度、协调、双缓冲 Fiber 树。', author: '山泽', tags: ['Web', '进阶'], labels: ['触发更新', '调度', '协调 Diff', '提交阶段'] },
  { name: '机器学习入门路线', description: '数学基础、经典模型、深度学习框架的学习顺序与练手项目建议。', author: '洲屿', tags: ['机器学习', '入门'], labels: ['数学基础', '经典模型', '深度学习', '实战项目'] },
  { name: '线上故障排查手册', description: '按现象分类的排查决策树：CPU 飙高、内存泄漏、慢查询、网络抖动。', author: '山泽', tags: ['调试', '运维'], labels: ['现象定位', '指标核对', '根因分析', '复盘沉淀'] },
  { name: '操作系统进程调度', description: '进程状态机与常见调度算法的对比：FCFS、时间片轮转、多级反馈队列。', author: '知远', tags: ['计算机', '系统'], labels: ['进程状态', '就绪队列', '调度算法', '上下文切换'] },
  { name: 'Kubernetes 核心概念', description: 'Pod、Service、Deployment 的关系，控制器模式与声明式 API。', author: '洲屿', tags: ['运维', '架构', '系统'], labels: ['Pod', 'Deployment', 'Service', 'Ingress'] },
  { name: '前端性能优化清单', description: '加载、渲染、交互三阶段的优化手段与度量指标。', author: '白汀', tags: ['Web', '调试'], labels: ['资源加载', '首屏渲染', '交互响应', '度量监控'] },
  { name: '密码学基础脉络', description: '对称/非对称加密、散列、签名与证书体系如何环环相扣。', author: '山泽', tags: ['安全', '计算机'], labels: ['对称加密', '非对称加密', '散列签名', '证书体系'] },
];

function seedGraph(atlasId: string, labels: string[], ts: number): Graph {
  const nodes: MindNode[] = labels.map((label, i) => ({
    id: genId('nod'),
    type: 'basic',
    position: { x: 60 + i * 230, y: 120 + (i % 2) * 150 },
    data: { label, description: '' },
  }));
  const edges = nodes.slice(1).map((node, i) => ({
    id: genId('edg'),
    source: nodes[i].id,
    target: node.id,
  }));
  return {
    id: genId('gph'),
    atlasId,
    name: '主图',
    parentGraphId: null,
    nodes,
    edges,
    createdAt: ts,
    updatedAt: ts,
  };
}

async function ensureSeed() {
  if (localStorage.getItem(SEED_KEY)) return;
  localStorage.setItem(SEED_KEY, '1');
  const base = Date.now() - SEED_ENTRIES.length * 86_400_000;
  for (const [i, entry] of SEED_ENTRIES.entries()) {
    const ts = base + i * 86_400_000;
    const atlasId = genId('atl');
    const graph = seedGraph(atlasId, entry.labels, ts);
    const atlas: Atlas = {
      id: atlasId,
      name: entry.name,
      description: entry.description,
      authorId: `usr_${entry.author}`,
      authorName: entry.author,
      status: 'published',
      tags: entry.tags,
      graphIds: [graph.id],
      rootGraphId: graph.id,
      createdAt: ts,
      updatedAt: ts,
    };
    await storage.saveGraph(graph);
    await storage.saveAtlas(atlas);
  }
}

/** mock 后端审核机制：待审核超时自动通过 */
async function reviewPending() {
  const atlases = await storage.listAtlases();
  const now = Date.now();
  for (const atlas of atlases) {
    if (atlas.status === 'pending' && now - atlas.updatedAt > REVIEW_PASS_MS) {
      await storage.saveAtlas({ ...atlas, status: 'published', updatedAt: now });
    }
  }
}

// ---------- 列表 / 标签（GET /atlases、GET /tags） ----------

export interface FetchAtlasParams {
  keyword: string;
  editableOnly: boolean;
  tags: string[];
  page: number;
}

export interface AtlasPage {
  items: AtlasListEntry[];
  hasMore: boolean;
  total: number;
}

export async function fetchAtlasPage(params: FetchAtlasParams): Promise<AtlasPage> {
  await ensureSeed();
  await reviewPending();
  await delay();

  const user = useAuthStore.getState().user;
  const kw = params.keyword.trim().toLowerCase();

  let list: AtlasListEntry[] = (await storage.listAtlases()).map((atlas) => ({
    ...atlas,
    editable: canEditAtlas(atlas, user),
  }));

  // 可见范围：已发布 + 自己的全部（含草稿/待审核）
  list = list.filter((a) => a.status === 'published' || a.editable);
  if (params.editableOnly) list = list.filter((a) => a.editable);
  if (kw) {
    list = list.filter(
      (a) =>
        a.name.toLowerCase().includes(kw) ||
        a.description.toLowerCase().includes(kw) ||
        a.authorName.toLowerCase().includes(kw),
    );
  }
  if (params.tags.length > 0) {
    list = list.filter((a) => a.tags.some((t) => params.tags.includes(t)));
  }
  list.sort((a, b) => b.updatedAt - a.updatedAt);

  const start = (params.page - 1) * PAGE_SIZE;
  return {
    items: list.slice(start, start + PAGE_SIZE),
    hasMore: start + PAGE_SIZE < list.length,
    total: list.length,
  };
}

export async function fetchTags(): Promise<string[]> {
  await ensureSeed();
  const atlases = await storage.listAtlases();
  const tags = new Set<string>(PRESET_TAGS);
  for (const atlas of atlases) for (const tag of atlas.tags) tags.add(tag);
  return [...tags];
}

// ---------- 图集操作（作者由鉴权解析，前端不传） ----------

export async function createAtlas(input: {
  name: string;
  description: string;
  tags: string[];
}): Promise<Atlas> {
  const user = requireUser();
  await delay();
  const now = Date.now();
  const atlasId = genId('atl');
  const rootGraph: Graph = {
    id: genId('gph'),
    atlasId,
    name: '主图',
    parentGraphId: null,
    nodes: [],
    edges: [],
    createdAt: now,
    updatedAt: now,
  };
  const atlas: Atlas = {
    id: atlasId,
    name: input.name,
    description: input.description,
    authorId: user.id,
    authorName: user.name,
    status: 'draft',
    tags: input.tags,
    graphIds: [rootGraph.id],
    rootGraphId: rootGraph.id,
    createdAt: now,
    updatedAt: now,
  };
  await storage.saveGraph(rootGraph);
  await storage.saveAtlas(atlas);
  return atlas;
}

export async function updateAtlasInfo(
  atlasId: string,
  patch: Partial<Pick<Atlas, 'name' | 'description' | 'tags'>>,
): Promise<void> {
  const atlas = await storage.getAtlas(atlasId);
  if (!atlas) return;
  await delay();
  await storage.saveAtlas({ ...atlas, ...patch, updatedAt: Date.now() });
}

/** 草稿提交审核（POST /atlases/{id}/submit-review），审核由后端异步完成 */
export async function submitForReview(atlasId: string): Promise<void> {
  const atlas = await storage.getAtlas(atlasId);
  if (!atlas || atlas.status !== 'draft') return;
  await delay();
  await storage.saveAtlas({ ...atlas, status: 'pending', updatedAt: Date.now() });
}

export async function removeAtlas(atlasId: string): Promise<void> {
  await delay();
  await storage.deleteAtlas(atlasId);
}

// ---------- 图的保存（PUT /graphs/{graphId}） ----------

/** 保存单张图到后端（mock：模拟网络延迟后落库） */
export async function saveGraphToServer(graph: Graph): Promise<void> {
  await delay();
  await storage.saveGraph(graph);
}

/** 全部保存：第一阶段实现为逐张 PUT（见 doc/02-api-design.md 说明） */
export async function saveGraphsToServer(graphs: Graph[]): Promise<void> {
  await delay();
  for (const graph of graphs) await storage.saveGraph(graph);
}

/** 导入图集：重映射 id，作者归当前登录用户，状态重置为草稿 */
export async function importAtlas(file: AtlasExportFile): Promise<Atlas> {
  const user = requireUser();
  await delay();
  const { atlas, graphs } = remapAtlasImport(file);
  const owned: Atlas = {
    ...atlas,
    authorId: user.id,
    authorName: user.name,
    status: 'draft',
  };
  for (const graph of graphs) await storage.saveGraph(graph);
  await storage.saveAtlas(owned);
  return owned;
}
