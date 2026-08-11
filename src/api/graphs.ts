import { apiPost } from '../lib/http';
import type {
  GraphBatchSaveVO,
  GraphMetaVO,
  GraphVO,
} from '../types/api';
import type { Graph, GraphMeta, MindEdge, MindNode } from '../types';
import type { Viewport } from '@xyflow/react';
import { getShape } from '../flow/shapes';
import { graphForPersist, normalizeGraph } from '../flow/cellModel';
import { isEdgeAnchorNode } from '../flow/edgeAnchor';

/** 与 doc-plan/07-graph-api.md 对齐 */
const BASE = '/api/v1/struct-mind/graphs';

function atlasIdBody(atlasId: string): number {
  const n = Number(atlasId);
  if (!Number.isFinite(n)) throw new Error(`无效的图集 ID：${atlasId}`);
  return n;
}

function normalizeNode(raw: unknown): MindNode {
  const n = raw as MindNode;
  const shape = getShape(String(n.data?.style?.shape ?? 'roundRect'));
  return {
    ...n,
    type: 'cell',
    width: n.width ?? shape.defaultSize.w,
    height: n.height ?? shape.defaultSize.h,
    data: {
      label: n.data?.label ?? '',
      description: n.data?.description ?? '',
      style: n.data?.style ?? { shape: shape.name },
      ...(n.data?.subgraphId ? { subgraphId: n.data.subgraphId } : {}),
      ...(n.data?.ref ? { ref: n.data.ref } : {}),
      ...(n.data?.ports ? { ports: n.data.ports } : {}),
      ...(n.data?.locked ? { locked: n.data.locked } : {}),
    },
  };
}

export function metaFromVO(vo: GraphMetaVO): GraphMeta {
  return {
    id: vo.graphId,
    atlasId: String(vo.atlasId),
    name: vo.name,
    // 后端省略字段时为 undefined；根图语义统一为 null（选择器按 === null 过滤）
    parentGraphId: vo.parentGraphId ?? null,
    nodeCount: vo.nodeCount,
    rev: vo.rev,
    loaded: false,
    createdAt: vo.createdAt,
    updatedAt: vo.updatedAt,
  };
}

export function graphFromVO(vo: GraphVO): Graph {
  const meta = metaFromVO(vo);
  const content = vo.content as {
    nodes?: unknown[];
    edges?: MindEdge[];
    cells?: Graph['cells'];
    cellModel?: 1;
    viewport?: Viewport;
  };
  return normalizeGraph({
    ...meta,
    loaded: true,
    cells: content.cells ?? [],
    cellModel: content.cellModel,
    nodes: (content.nodes ?? []).map(normalizeNode),
    edges: (content.edges ?? []) as MindEdge[],
    viewport: content.viewport,
  });
}

export function graphToSaveBody(graph: Graph) {
  const g = graphForPersist(graph);
  return {
    graphId: g.id,
    atlasId: atlasIdBody(g.atlasId),
    name: g.name,
    parentGraphId: g.parentGraphId,
    rev: g.rev ?? 0,
    content: {
      cellModel: 1 as const,
      cells: g.cells,
      // 兼容旧读端：不含合成锚点
      nodes: g.nodes.filter((n) => !isEdgeAnchorNode(n)),
      edges: g.edges,
      viewport: g.viewport,
    },
  };
}

/** POST .../graphs/list */
export async function listGraphs(atlasId: string, keyword?: string): Promise<GraphMeta[]> {
  const data = await apiPost<GraphMetaVO[]>(`${BASE}/list`, {
    atlasId: atlasIdBody(atlasId),
    ...(keyword ? { keyword } : {}),
  });
  return (data ?? []).map(metaFromVO);
}

/** POST .../graphs/detail */
export async function fetchGraphDetail(graphId: string): Promise<Graph> {
  const vo = await apiPost<GraphVO>(`${BASE}/detail`, { graphId });
  return graphFromVO(vo);
}

/** POST .../graphs/save — Upsert */
export async function saveGraph(graph: Graph): Promise<GraphMeta> {
  const vo = await apiPost<GraphMetaVO>(`${BASE}/save`, graphToSaveBody(graph));
  return metaFromVO(vo);
}

/** POST .../graphs/batch-save */
export async function batchSaveGraphs(
  atlasId: string,
  graphs: Graph[],
): Promise<GraphBatchSaveVO> {
  return apiPost<GraphBatchSaveVO>(`${BASE}/batch-save`, {
    atlasId: atlasIdBody(atlasId),
    graphs: graphs.map((g) => {
      const body = graphToSaveBody(g);
      const { atlasId: _a, ...rest } = body;
      void _a;
      return rest;
    }),
  });
}

/** POST .../graphs/rename */
export async function renameGraph(graphId: string, name: string): Promise<GraphMeta> {
  const vo = await apiPost<GraphMetaVO>(`${BASE}/rename`, { graphId, name });
  return metaFromVO(vo);
}

/** POST .../graphs/move */
export async function moveGraph(
  graphId: string,
  parentGraphId: string | null,
): Promise<GraphMeta> {
  const vo = await apiPost<GraphMetaVO>(`${BASE}/move`, { graphId, parentGraphId });
  return metaFromVO(vo);
}

/** POST .../graphs/delete */
export function deleteGraph(graphId: string): Promise<null> {
  return apiPost<null>(`${BASE}/delete`, { graphId });
}

/** POST .../graphs/list-content — 导出用 */
export async function listGraphContents(atlasId: string): Promise<Graph[]> {
  const data = await apiPost<GraphVO[]>(`${BASE}/list-content`, {
    atlasId: atlasIdBody(atlasId),
  });
  return (data ?? []).map(graphFromVO);
}
