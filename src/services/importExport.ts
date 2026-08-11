import type {
  AtlasExportFile,
  AtlasListEntry,
  Graph,
  GraphExportFile,
  MindCell,
  MindNode,
  NodeRef,
  User,
  WorkspaceAtlas,
} from '../types';
import { storage } from './storage';
import { genId } from '../utils/id';
import { getShape } from '../flow/shapes';
import { graphForPersist, normalizeGraph } from '../flow/cellModel';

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
  const file: GraphExportFile = {
    format: 'struct-mind/graph',
    version: 2,
    graph: graphForPersist(graph),
  };
  downloadJson(`${graph.name}.graph.json`, file);
}

export function exportAtlasFile(atlas: WorkspaceAtlas, graphs: Graph[]) {
  const file: AtlasExportFile = {
    format: 'struct-mind/atlas',
    version: 2,
    atlas,
    graphs: graphs.map((g) => graphForPersist(g)),
  };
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

function remapNodeRef(ref: NodeRef | undefined, idMap: Map<string, string>): NodeRef | undefined {
  if (!ref) return undefined;
  if (ref.kind === 'url') return ref;
  const graphId = idMap.get(ref.graphId);
  if (!graphId) return undefined;
  return { ...ref, graphId };
}

function ensureNodeGeometry(node: MindNode): MindNode {
  if (node.width && node.height) return node;
  const shape = getShape(String(node.data.style?.shape ?? 'roundRect'));
  return {
    ...node,
    width: node.width ?? shape.defaultSize.w,
    height: node.height ?? shape.defaultSize.h,
  };
}

function remapNode(
  node: MindNode,
  idMap: Map<string, string>,
  opts: { clearMissingSubgraph: boolean; clearMissingNodeRef: boolean },
): MindNode {
  const subgraphId = node.data.subgraphId
    ? idMap.get(node.data.subgraphId) ?? (opts.clearMissingSubgraph ? undefined : node.data.subgraphId)
    : undefined;

  let ref = node.data.ref;
  if (ref?.kind === 'node') {
    const mapped = remapNodeRef(ref, idMap);
    ref = mapped ?? (opts.clearMissingNodeRef ? undefined : ref);
  }

  const { ref: _oldRef, subgraphId: _oldSub, ...rest } = node.data;
  void _oldRef;
  void _oldSub;

  return ensureNodeGeometry({
    ...node,
    type: 'cell',
    data: {
      ...rest,
      style: node.data.style ?? { shape: 'roundRect' },
      ...(subgraphId ? { subgraphId } : {}),
      ...(ref ? { ref } : {}),
    },
  });
}

/** 重映射领域 cell 上的跨图引用（与 remapNode 对齐） */
function remapCell(
  cell: MindCell,
  idMap: Map<string, string>,
  opts: { clearMissingSubgraph: boolean; clearMissingNodeRef: boolean },
): MindCell {
  const subgraphId = cell.subgraphId
    ? idMap.get(cell.subgraphId) ?? (opts.clearMissingSubgraph ? undefined : cell.subgraphId)
    : undefined;

  let ref = cell.ref;
  if (ref?.kind === 'node') {
    const mapped = remapNodeRef(ref, idMap);
    ref = mapped ?? (opts.clearMissingNodeRef ? undefined : ref);
  }

  return {
    ...cell,
    style: { ...cell.style },
    subgraphId,
    ref,
  };
}

function remapGraphPayload(
  g: Graph,
  idMap: Map<string, string>,
  extras: Partial<Graph>,
  opts: { clearMissingSubgraph: boolean; clearMissingNodeRef: boolean },
): Graph {
  const nodes = (g.nodes ?? []).map((n) => remapNode(n, idMap, opts));
  const edges = g.edges ?? [];
  const hasCells = Array.isArray(g.cells) && g.cells.length > 0;
  const cells = hasCells
    ? g.cells!.map((c) => remapCell(c, idMap, opts))
    : undefined;
  return normalizeGraph({
    ...g,
    ...extras,
    nodes,
    edges,
    ...(cells ? { cells, cellModel: 1 as const } : {}),
  });
}

/** 导入图集：重新生成全部 id 并重映射引用关系，避免与本地已有数据冲突 */
export function remapAtlasImport(file: AtlasExportFile): { atlas: WorkspaceAtlas; graphs: Graph[] } {
  const now = Date.now();
  const atlasId = genId('atl');
  const idMap = new Map<string, string>();
  for (const g of file.graphs) idMap.set(g.id, genId('gph'));

  const graphs: Graph[] = file.graphs.map((g) =>
    remapGraphPayload(
      g,
      idMap,
      {
        id: idMap.get(g.id)!,
        atlasId,
        parentGraphId: g.parentGraphId ? (idMap.get(g.parentGraphId) ?? null) : null,
        rev: 0,
        loaded: true,
        updatedAt: now,
      },
      { clearMissingSubgraph: true, clearMissingNodeRef: true },
    ),
  );

  const prevRoot = file.atlas.rootGraphId;
  const atlas: WorkspaceAtlas = {
    id: atlasId,
    name: file.atlas.name,
    description: file.atlas.description ?? '',
    authorId: file.atlas.authorId,
    authorName: file.atlas.authorName,
    status: 'DRAFT',
    tags: file.atlas.tags ?? [],
    graphIds: graphs.map((g) => g.id),
    rootGraphId: (prevRoot ? idMap.get(prevRoot) : undefined) ?? graphs[0]?.id ?? '',
    editable: true,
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
    status: 'DRAFT',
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

/** 导入单图到指定图集：生成新 id，作为图集内的顶层图（无父图） */
export function remapGraphImport(file: GraphExportFile, atlasId: string): Graph {
  const now = Date.now();
  const emptyMap = new Map<string, string>();
  return remapGraphPayload(
    file.graph,
    emptyMap,
    {
      id: genId('gph'),
      atlasId,
      parentGraphId: null,
      rev: 0,
      loaded: true,
      createdAt: now,
      updatedAt: now,
    },
    { clearMissingSubgraph: true, clearMissingNodeRef: true },
  );
}
