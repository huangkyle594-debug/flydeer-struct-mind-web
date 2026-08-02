import type {
  AtlasExportFile,
  AtlasListEntry,
  Graph,
  GraphExportFile,
  User,
  WorkspaceAtlas,
} from '../types';
import { storage } from './storage';
import { genId } from '../utils/id';

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportGraphFile(graph: Graph) {
  const file: GraphExportFile = { format: 'struct-mind/graph', version: 1, graph };
  downloadJson(`${graph.name}.graph.json`, file);
}

export function exportAtlasFile(atlas: WorkspaceAtlas, graphs: Graph[]) {
  const file: AtlasExportFile = { format: 'struct-mind/atlas', version: 1, atlas, graphs };
  downloadJson(`${atlas.name}.atlas.json`, file);
}

export async function readJsonFile(file: File): Promise<unknown> {
  const text = await file.text();
  return JSON.parse(text) as unknown;
}

export function isAtlasFile(data: unknown): data is AtlasExportFile {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as AtlasExportFile).format === 'struct-mind/atlas' &&
    Array.isArray((data as AtlasExportFile).graphs)
  );
}

export function isGraphFile(data: unknown): data is GraphExportFile {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as GraphExportFile).format === 'struct-mind/graph' &&
    typeof (data as GraphExportFile).graph === 'object'
  );
}

/** 导入图集：重新生成全部 id 并重映射引用关系，避免与本地已有数据冲突 */
export function remapAtlasImport(file: AtlasExportFile): { atlas: WorkspaceAtlas; graphs: Graph[] } {
  const now = Date.now();
  const atlasId = genId('atl');
  const idMap = new Map<string, string>();
  for (const g of file.graphs) idMap.set(g.id, genId('gph'));

  const graphs: Graph[] = file.graphs.map((g) => ({
    ...g,
    id: idMap.get(g.id)!,
    atlasId,
    parentGraphId: g.parentGraphId ? (idMap.get(g.parentGraphId) ?? null) : null,
    nodes: g.nodes.map((n) =>
      n.type === 'graph'
        ? { ...n, data: { ...n.data, graphId: idMap.get(n.data.graphId) ?? '' } }
        : n,
    ),
    updatedAt: now,
  }));

  const prevRoot = file.atlas.rootGraphId;
  const atlas: WorkspaceAtlas = {
    id: atlasId,
    name: file.atlas.name,
    description: file.atlas.description ?? '',
    authorId: file.atlas.authorId,
    authorName: file.atlas.authorName,
    status: 'draft',
    tags: file.atlas.tags ?? [],
    graphIds: graphs.map((g) => g.id),
    rootGraphId: (prevRoot ? idMap.get(prevRoot) : undefined) ?? graphs[0]?.id ?? '',
    createdAt: now,
    updatedAt: now,
  };

  return { atlas, graphs };
}

/** 纯前端导入：重映射 ID 后写入 localStorage，不调用任何后端接口 */
export async function importAtlasLocal(
  file: AtlasExportFile,
  user: User,
): Promise<AtlasListEntry> {
  const { atlas, graphs } = remapAtlasImport(file);
  const owned: WorkspaceAtlas = {
    ...atlas,
    authorId: user.id,
    authorName: user.name,
    status: 'draft',
  };

  for (const graph of graphs) await storage.saveGraph(graph);
  await storage.saveLocalAtlas(owned);
  return {
    id: owned.id,
    name: owned.name,
    description: owned.description,
    authorId: owned.authorId,
    authorName: owned.authorName,
    status: owned.status,
    tags: owned.tags,
    createdAt: owned.createdAt,
    updatedAt: owned.updatedAt,
    editable: true,
  };
}

/** 是否为纯前端导入的本地图集（未上云） */
export function isLocalImportedAtlasId(atlasId: string): boolean {
  return atlasId.startsWith('atl_');
}

/** 导入单图到指定图集：生成新 id，作为图集内的顶层图（无父图） */
export function remapGraphImport(file: GraphExportFile, atlasId: string): Graph {
  const now = Date.now();
  return {
    ...file.graph,
    id: genId('gph'),
    atlasId,
    parentGraphId: null,
    // 单图导入时图节点指向的原图不存在，引用置空，由 UI 提示重新链接
    nodes: file.graph.nodes.map((n) =>
      n.type === 'graph' ? { ...n, data: { ...n.data, graphId: '' } } : n,
    ),
    createdAt: now,
    updatedAt: now,
  };
}
