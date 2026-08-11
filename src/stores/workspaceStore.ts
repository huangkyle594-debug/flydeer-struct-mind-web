import { create } from 'zustand';
import {
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  type NodeChange,
  type EdgeChange,
  type Connection,
  type Viewport,
  type XYPosition,
} from '@xyflow/react';
import type {
  Atlas,
  AtlasListEntry,
  EdgeFloatPoint,
  Graph,
  MindCell,
  MindCellData,
  MindEdge,
  MindEdgeData,
  MindNode,
  NodeRef,
  NodeTemplate,
  StyleDict,
  TableData,
  WorkMode,
  WorkspaceAtlas,
} from '../types';
import { storage } from '../services/storage';
import {
  fetchAtlasDetail,
  listGraphsForAtlas,
  loadGraphContent,
  saveGraphToServer,
  saveGraphsToServer,
} from '../services/mockApi';
import { ApiError } from '../lib/apiError';
import { DEFAULT_EDGE_STYLE } from '../flow/edgeStyle';
import {
  floatOnPerimeter,
  FLOAT_HANDLE_ID,
  isFloatHandleId,
  normalizeSourceHandle,
} from '../flow/edgeEndpoints';
import {
  createEdgeAnchorNode,
  edgeAnchorPosition,
  edgeIdForAnchor,
  isEdgeAnchorNode,
  pruneOrphanEdgeAnchors,
  rewriteAnchorSelection,
} from '../flow/edgeAnchor';
import {
  cellsToRf,
  normalizeGraph,
  rfToCells,
  syncRfFromCells,
  updateCellsStyle,
} from '../flow/cellModel';
import { genId } from '../utils/id';
import { clampShapeStyle, getShape } from '../flow/shapes';
import {
  absoluteToRelative,
  findDropContainer,
  getDescendantIds as getNodeDescendantIds,
  getAbsolutePosition,
  isContainerNode,
  nodeSize,
  topoSortNodes,
} from '../flow/containerUtils';
import { filterStylePatchForKind } from '../flow/styleSchema';
import {
  collectCells,
  getStyleClipboardPatch,
  readCellClipboard,
  remapCells,
  setStyleClipboard,
  writeCellClipboard,
  type CellClipboardPayload,
} from '../utils/clipboard';
import {
  buildInsertedColCells,
  buildInsertedRowCells,
  createNodesFromTemplate,
  defaultTableMeta,
  reflowTable,
} from '../flow/tableFactory';
import {
  cellCol,
  cellRow,
  normalizeTableMeta,
  scaleTableMetaHeights,
  tableContentHeight,
} from '../flow/tableUtils';
import {
  isTreeLayoutContainer,
  relatedTreeLayoutContainerIds,
  reflowAllTreeLayouts,
  reflowTreeLayout,
} from '../flow/treeLayout';
import { isSafeHref } from '../utils/url';

const NOTICE_MS = 2500;
let noticeTimer: ReturnType<typeof setTimeout> | null = null;

/** 关闭/离开前的保存确认请求 */
export interface PendingClose {
  /** close：关闭图（含子树）；leave：离开工作区（返回图集列表） */
  intent: 'close' | 'leave';
  /** 将被关闭的已打开图（leave 时为空） */
  graphIds: string[];
  /** 其中有未保存变更的图 */
  dirtyIds: string[];
}

/** 目录树 ×：删除图及其子孙的确认请求 */
export interface PendingDelete {
  /** 将被删除的图（含子树），首项为用户点击的目标 */
  graphIds: string[];
  dirtyIds: string[];
}

export interface NavHistoryEntry {
  graphId: string;
  nodeId: string | null;
}

/** 撤销/重做条目：变更前的领域 cells 快照 */
export interface HistoryEntry {
  graphId: string;
  cells: MindCell[];
}

/** 画布吸附模式：智能参考线 / 网格 / 关闭 */
export type SnapMode = 'guides' | 'grid' | 'off';

/** hover 方向箭头 / 快速建节点的方向 */
export type ArrowDirection = 'n' | 'e' | 's' | 'w';

interface WorkspaceState {
  atlas: WorkspaceAtlas | null;
  graphs: Record<string, Graph>;
  openGraphIds: string[];
  activeGraphId: string | null;
  mode: WorkMode;
  /** 当前选中的节点集合（与 React Flow 的 node.selected 同步） */
  selectedNodeIds: string[];
  /** 当前选中的连线集合 */
  selectedEdgeIds: string[];
  loading: boolean;

  /** 撤销 / 重做栈（跨图共存，undo 只作用于当前激活图的条目） */
  undoStack: HistoryEntry[];
  redoStack: HistoryEntry[];

  /** 画布吸附模式 */
  snapMode: SnapMode;
  /** 请求进入行内编辑的节点（F2 / 快速创建后聚焦） */
  labelEditNodeId: string | null;
  /** 请求进入行内编辑的连线标签 */
  labelEditEdgeId: string | null;

  /** 未推送后端的图（仅内存脏标；编辑过程不写 localStorage） */
  dirtyGraphIds: Record<string, true>;
  saving: boolean;
  /** 保存结果的轻量提示（toast），自动清除 */
  saveNotice: string | null;
  pendingClose: PendingClose | null;
  pendingDelete: PendingDelete | null;
  /** 指向跳转的浏览历史，用于「← 返回」 */
  navHistory: NavHistoryEntry[];
  /** 拖拽中以边框占位的节点（含被拖容器的子孙），减轻实时重绘 */
  dragGhostIds: ReadonlySet<string>;

  /** 打开工作区：拉取 atlases/detail 判定 editable；图内容仍走图服务/本地 */
  loadAtlas: (atlasId: string, meta?: Atlas | AtlasListEntry) => Promise<boolean>;
  reset: () => void;
  openGraph: (graphId: string) => void;
  setActiveGraph: (graphId: string) => void;
  setMode: (mode: WorkMode) => void;
  /** 单选节点（同步 node.selected 标志），null 清空 */
  selectNode: (nodeId: string | null) => void;
  /** 单选连线，null 清空 */
  selectEdge: (edgeId: string | null) => void;
  clearSelection: () => void;
  selectAll: () => void;

  /** 历史批次括号：批次内的连续变更只入一条撤销记录 */
  beginHistoryBatch: () => void;
  endHistoryBatch: () => void;
  undo: () => void;
  redo: () => void;

  setSnapMode: (mode: SnapMode) => void;
  requestLabelEdit: (nodeId: string | null) => void;
  requestEdgeLabelEdit: (edgeId: string | null) => void;

  /** 批量样式：写入全部指定节点 */
  updateNodesStyle: (nodeIds: string[], patch: StyleDict) => void;
  /** 统一 cell 样式写入（vertex / edge 均可） */
  updateCellStyle: (cellIds: string[], patch: StyleDict) => void;
  /** 对齐选中节点（按选区包围盒） */
  alignNodes: (
    nodeIds: string[],
    edge: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom',
  ) => void;
  /** 等距分布（首尾不动） */
  distributeNodes: (nodeIds: string[], direction: 'horizontal' | 'vertical') => void;
  /** 编组：创建 group 容器包裹选中集 */
  groupSelection: () => void;
  /** 解组：删除选中的 group 容器并释放子节点 */
  ungroupSelection: () => void;
  /** 复制选中集（原地或偏移），返回新节点 id */
  duplicateNodes: (
    nodeIds: string[],
    opts?: { offset?: XYPosition; select?: boolean },
  ) => string[];
  /** 方向键微移选中节点 */
  nudgeSelection: (dx: number, dy: number) => void;
  /** 删除全部选中（节点 + 连线） */
  deleteSelection: () => void;

  copySelection: () => void;
  cutSelection: () => void;
  pasteClipboard: (at?: XYPosition) => void;
  /** 格式刷：复制任意 cell 的 style 到槽位 */
  copyCellStyle: (cellId: string) => void;
  /** @deprecated 使用 copyCellStyle */
  copyNodeStyle: (nodeId: string) => void;
  /** 格式刷：粘贴到指定 cell（按 vertex/edge 过滤 schema） */
  pasteCellStyle: (cellIds: string[]) => void;
  /** @deprecated 使用 pasteCellStyle */
  pasteNodeStyle: (nodeIds: string[]) => void;

  /** hover 方向箭头：在某方向创建同形状节点并连线；若已有节点则只连线 */
  quickAddLinkedNode: (sourceId: string, direction: ArrowDirection) => void;
  /** 拖线到空白：按模板创建节点并从 source 连线 */
  createConnectedNode: (input: {
    sourceId: string;
    sourceHandle: string | null;
    position: XYPosition;
    template: NodeTemplate;
  }) => void;
  beginNodeDrag: (nodeIds: Iterable<string>) => void;
  endNodeDrag: () => void;
  /** 拖拽结束：一次性写回 position（拖拽过程中不写 store） */
  commitDragPositions: (nodes: MindNode[]) => void;
  updateEdgeStyle: (edgeId: string, patch: StyleDict) => void;
  /** 更新连线数据（标签等） */
  updateEdgeData: (edgeId: string, patch: Partial<MindEdgeData>) => void;
  /** 更新连线几何：航点 / 浮动挂点 / 固定端口 */
  updateEdgeGeometry: (
    edgeId: string,
    patch: {
      waypoints?: XYPosition[];
      sourceFloat?: EdgeFloatPoint | null;
      targetFloat?: EdgeFloatPoint | null;
      sourceHandle?: string | null;
      targetHandle?: string | null;
      source?: string;
      target?: string;
    },
  ) => void;
  deleteEdge: (edgeId: string) => void;
  /**
   * 改挂边端点：落到节点（固定/浮动）或空白（创建/移动 edgeAnchor，连线可脱离形状独立存在）
   */
  setEdgeEndpoint: (
    edgeId: string,
    which: 'source' | 'target',
    hit:
      | {
          kind: 'node';
          nodeId: string;
          handleId?: string | null;
          float?: EdgeFloatPoint | null;
        }
      | { kind: 'free'; point: XYPosition },
  ) => void;
  /** 在松手处创建浮动连线（未命中 Handle 时由 Canvas 调用） */
  connectFloating: (input: {
    source: string;
    target: string;
    sourceFloat?: EdgeFloatPoint;
    targetFloat?: EdgeFloatPoint;
    sourceHandle?: string | null;
    targetHandle?: string | null;
  }) => void;
  /** 从面板投放：两端均为 edgeAnchor 的独立连线 */
  addFreeEdge: (center: XYPosition) => void;

  /** 请求关闭图：级联收集已打开的子树，有脏则弹确认，否则直接关闭 */
  requestCloseGraph: (graphId: string) => void;
  /** 请求离开工作区：无脏图返回 true 可直接离开，否则弹确认并返回 false */
  requestLeave: () => boolean;
  confirmCloseSave: () => Promise<void>;
  confirmCloseDiscard: () => Promise<void>;
  cancelClose: () => void;

  /** 请求删除图及其子孙（目录树上的 ×） */
  requestDeleteGraph: (graphId: string) => void;
  confirmDelete: () => Promise<void>;
  cancelDelete: () => void;

  /** 保存当前图到后端（mock PUT /graphs/{id}） */
  saveActiveGraph: () => Promise<void>;
  /** 全部保存：推送所有脏图 */
  saveAllDirty: () => Promise<void>;

  createGraph: (name: string, parentGraphId: string | null) => Promise<Graph>;
  /** 导入的单图落库并加入当前图集 */
  addImportedGraph: (graph: Graph) => Promise<void>;

  onNodesChange: (changes: NodeChange<MindNode>[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  addNode: (template: NodeTemplate, position: XYPosition, parentId?: string) => void;
  /** 拖入/拖出容器后改写 parentId，并转换坐标 */
  reparentNode: (nodeId: string, parentId: string | null, absolutePosition: XYPosition) => void;
  updateNodeData: (nodeId: string, patch: Partial<MindCellData>) => void;
  updateNodeStyle: (nodeId: string, patch: StyleDict) => void;
  /** 更新显式几何（宽高 / 位置）；缩放后自动钳制 arcSize */
  updateNodeGeometry: (
    nodeId: string,
    patch: { width?: number; height?: number; position?: XYPosition },
  ) => void;
  /** 调整节点层级：最前 / 最后 / 上移 / 下移 */
  reorderNode: (nodeId: string, action: 'front' | 'back' | 'up' | 'down') => void;
  setTableColWidths: (nodeId: string, colWidths: number[]) => void;
  setTableRowHeights: (nodeId: string, rowHeights: number[], nodeHeight?: number) => void;
  insertTableRow: (nodeId: string, at: number) => void;
  insertTableCol: (nodeId: string, at: number) => void;
  removeTableRow: (nodeId: string, at: number) => void;
  removeTableCol: (nodeId: string, at: number) => void;
  /** 对指定容器（或全部 treeLayout 容器）重跑子树排布 */
  reflowChildLayout: (containerId?: string) => void;
  setNodeRef: (nodeId: string, ref: NodeRef) => void;
  clearNodeRef: (nodeId: string) => void;
  followRef: (ref: NodeRef) => Promise<void>;
  goBackNav: () => void;
  deleteNode: (nodeId: string) => void;
  setViewport: (viewport: Viewport) => void;
}

function isServerAtlasId(atlasId: string): boolean {
  return Number.isFinite(Number(atlasId));
}

/** detail 明确表示不可见 / 不存在 */
function isAtlasDetailDenied(err: unknown): boolean {
  if (!(err instanceof ApiError)) return false;
  return (
    err.httpStatus === 403 ||
    err.httpStatus === 404 ||
    err.code === 40300 ||
    err.code === 40400
  );
}

function omitKeys(record: Record<string, true>, keys: string[]): Record<string, true> {
  const next = { ...record };
  for (const key of keys) delete next[key];
  return next;
}

function clampNodeShapeParams(node: MindNode): MindNode {
  const shapeName = String(node.data.style?.shape ?? 'roundRect');
  const shape = getShape(shapeName);
  if (!shape.params?.length) return node;
  const w = node.width ?? shape.defaultSize.w;
  const h = node.height ?? shape.defaultSize.h;
  const nextStyle = clampShapeStyle(shape, w, h, node.data.style);
  if (nextStyle === node.data.style) return node;
  return {
    ...node,
    data: { ...node.data, style: nextStyle },
  };
}

function persistGraphNodes(nodes: MindNode[]): MindNode[] {
  return topoSortNodes(nodes);
}

const EMPTY_DRAG_GHOST_IDS: ReadonlySet<string> = new Set();

const HISTORY_LIMIT = 100;

function stripNodeSelection(nodes: MindNode[]): MindNode[] {
  return nodes.map((n) => (n.selected ? { ...n, selected: false } : n));
}

function stripEdgeSelection(edges: MindEdge[]): MindEdge[] {
  return edges.map((e) => (e.selected ? { ...e, selected: false } : e));
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => {
  /** 历史批次：>0 时批次内只入栈一次（拖拽/缩放/航点/连续微移归并为一条） */
  let historyBatchDepth = 0;
  let historyBatchPushed = false;
  /** NodeResizer 缩放自动批次标记 */
  let resizeBatchActive = false;

  /** 变更前快照入撤销栈；批次内只入首条；任何新变更清空重做栈 */
  function pushHistory(graph: Graph) {
    if (historyBatchDepth > 0) {
      if (historyBatchPushed) return;
      historyBatchPushed = true;
    }
    const cells = graph.cells ?? rfToCells(graph.nodes ?? [], graph.edges ?? []);
    const entry: HistoryEntry = {
      graphId: graph.id,
      cells,
    };
    const undoStack = [...get().undoStack, entry].slice(-HISTORY_LIMIT);
    set({ undoStack, redoStack: [] });
  }

  /** 修改当前激活的图；touch 的变更标脏并入撤销栈。不自动写 localStorage（显式保存才持久化）。 */
  function mutateActiveGraph(mutate: (graph: Graph) => Partial<Graph>, touch = true) {
    const { activeGraphId, graphs, dirtyGraphIds, dragGhostIds } = get();
    if (!activeGraphId) return;
    const graph = graphs[activeGraphId];
    if (!graph) return;
    const dragging = dragGhostIds.size > 0;
    const patch = mutate(graph);
    const contentChanged =
      (patch.nodes !== undefined && patch.nodes !== graph.nodes) ||
      (patch.edges !== undefined && patch.edges !== graph.edges) ||
      (patch.cells !== undefined && patch.cells !== graph.cells);
    if (touch && !dragging && contentChanged) {
      pushHistory(graph);
    }
    let next: Graph = {
      ...graph,
      ...patch,
      ...(touch && !dragging ? { updatedAt: Date.now() } : {}),
    };

    // cells 真源：写 cells → 派生 RF；写 RF → 回写 cells（保留本次 RF 视图，避免拖拽中重锚）
    if (patch.cells !== undefined) {
      next = syncRfFromCells({ ...next, cells: patch.cells, cellModel: 1 });
      const { selectedNodeIds, selectedEdgeIds } = get();
      const nodeSet = new Set(selectedNodeIds);
      const edgeSet = new Set(selectedEdgeIds);
      next.nodes = next.nodes.map((n) => {
        const selected = nodeSet.has(n.id);
        return Boolean(n.selected) === selected ? n : { ...n, selected };
      });
      next.edges = next.edges.map((e) => {
        const selected = edgeSet.has(e.id);
        return Boolean(e.selected) === selected ? e : { ...e, selected };
      });
    } else if (patch.nodes !== undefined || patch.edges !== undefined) {
      next.cells = rfToCells(next.nodes, next.edges);
      next.cellModel = 1;
    } else if (!next.cells) {
      next = normalizeGraph(next);
    }

    // 拖拽过程中跳过 topoSort，避免每帧 O(n) 重排
    if (next.nodes !== graph.nodes && !dragging) {
      next.nodes = persistGraphNodes(next.nodes);
      next.cells = rfToCells(next.nodes, next.edges);
    }
    set({
      graphs: { ...graphs, [activeGraphId]: next },
      ...(touch && !dragging
        ? { dirtyGraphIds: { ...dirtyGraphIds, [activeGraphId]: true as const } }
        : {}),
    });
  }

  /** 重写选中标志（节点 + 连线），并同步选中集合；不入历史 */
  function setSelectionFlags(nodeIds: string[], edgeIds: string[]) {
    const graph = get().graphs[get().activeGraphId ?? ''];
    const rewritten = graph
      ? rewriteAnchorSelection(graph.nodes, graph.edges, nodeIds, edgeIds)
      : { nodeIds, edgeIds };
    const nodeSet = new Set(rewritten.nodeIds);
    const edgeSet = new Set(rewritten.edgeIds);
    mutateActiveGraph(
      (g) => ({
        nodes: g.nodes.map((n) => {
          // 锚点永不带 selected
          if (isEdgeAnchorNode(n)) {
            return n.selected ? { ...n, selected: false } : n;
          }
          return Boolean(n.selected) === nodeSet.has(n.id)
            ? n
            : { ...n, selected: nodeSet.has(n.id) };
        }),
        edges: g.edges.map((e) =>
          Boolean(e.selected) === edgeSet.has(e.id) ? e : { ...e, selected: edgeSet.has(e.id) },
        ),
      }),
      false,
    );
    set({ selectedNodeIds: rewritten.nodeIds, selectedEdgeIds: rewritten.edgeIds });
  }

  /** 对单个节点应用样式补丁（shape 不可改）；处理容器关闭 / 表格 / 树布局联动 */
  function applyStylePatch(
    nodes: MindNode[],
    edges: MindEdge[],
    nodeId: string,
    patch: StyleDict,
  ): MindNode[] {
    const prev = nodes.find((n) => n.id === nodeId);
    if (!prev) return nodes;
    let out = nodes.map((n) => {
      if (n.id !== nodeId) return n;
      const { shape: _ignored, ...rest } = patch;
      void _ignored;
      return clampNodeShapeParams({
        ...n,
        data: { ...n.data, style: { ...n.data.style, ...rest } },
      });
    });
    const node = out.find((n) => n.id === nodeId)!;
    // 关闭容器：解除直接子节点从属，坐标改回绝对
    if (
      prev.data.style?.container === true &&
      patch.container === false &&
      String(prev.data.style?.shape) !== 'table'
    ) {
      out = out.map((n) => {
        if (n.parentId !== nodeId) return n;
        const abs = getAbsolutePosition(nodes, n.id);
        const { parentId: _p, extent: _e, ...rest } = n;
        void _p;
        void _e;
        return { ...rest, position: abs } as MindNode;
      });
    }
    if (String(node.data.style?.shape) === 'table') {
      if (patch.startSize !== undefined) {
        const prevContent = tableContentHeight(prev);
        const nextContent = tableContentHeight(node);
        out = out.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                data: {
                  ...n.data,
                  table: scaleTableMetaHeights(
                    n.data.table ?? defaultTableMeta(),
                    prevContent,
                    nextContent,
                  ),
                },
              }
            : n,
        );
      }
      out = reflowTable(out, nodeId);
    } else if (
      (patch.childLayout !== undefined ||
        patch.nodeSpacing !== undefined ||
        patch.levelSpacing !== undefined ||
        patch.startSize !== undefined ||
        patch.resizeParent !== undefined) &&
      isTreeLayoutContainer(node)
    ) {
      out = reflowTreeLayout(out, edges, nodeId);
    }
    return out;
  }

  /** 批量移除节点（连同子孙，跳过锁定/单元格）与连线；不弹确认 */
  function removeCells(nodeIds: string[], edgeIds: string[] = []) {
    mutateActiveGraph((graph) => {
      const removeIds = new Set<string>();
      for (const id of nodeIds) {
        const node = graph.nodes.find((n) => n.id === id);
        if (!node || node.data.locked) continue;
        if (String(node.data.style?.shape) === 'tableCell') continue;
        removeIds.add(id);
        for (const d of getNodeDescendantIds(graph.nodes, id)) removeIds.add(d);
      }
      const edgeRemove = new Set(edgeIds);
      if (removeIds.size === 0 && edgeRemove.size === 0) return {};
      let nodes = graph.nodes.filter((n) => !removeIds.has(n.id));
      const edges = graph.edges.filter(
        (e) =>
          !removeIds.has(e.source) && !removeIds.has(e.target) && !edgeRemove.has(e.id),
      );
      nodes = reflowAllTreeLayouts(nodes, edges);
      return { nodes, edges };
    });
    set({ selectedNodeIds: [], selectedEdgeIds: [] });
  }

  /** 从打开列表移除一组根图标签；若激活图所属根图被关闭则切换激活图 */
  function closeGraphs(rootIds: string[]) {
    const { openGraphIds, activeGraphId, graphs } = get();
    const closing = new Set(rootIds);
    const next = openGraphIds.filter((id) => !closing.has(id));
    let nextActive = activeGraphId;
    const activeRoot = activeGraphId ? getGraphPath(graphs, activeGraphId)[0]?.id : null;
    if (activeRoot && closing.has(activeRoot)) {
      const idx = openGraphIds.indexOf(activeRoot);
      nextActive = next[Math.min(idx, next.length - 1)] ?? null;
    }
    set({
      openGraphIds: next,
      activeGraphId: nextActive,
      selectedNodeIds: [],
      selectedEdgeIds: [],
    });
  }

  function showNotice(text: string) {
    if (noticeTimer) clearTimeout(noticeTimer);
    set({ saveNotice: text });
    noticeTimer = setTimeout(() => set({ saveNotice: null }), NOTICE_MS);
  }

  /** 按目录打开目标图并定位节点（内部指向） */
  async function ensureGraphLoaded(graphId: string): Promise<Graph | null> {
    const current = get().graphs[graphId];
    if (!current) return null;
    if (current.loaded !== false) return current;
    const full = await loadGraphContent(graphId);
    if (!full) return null;
    const next = normalizeGraph({ ...full, loaded: true });
    set({ graphs: { ...get().graphs, [graphId]: next } });
    return next;
  }

  async function jumpToNodeRef(ref: Extract<NodeRef, { kind: 'node' }>, pushNav: boolean) {
    const { graphs, atlas, activeGraphId, selectedNodeIds, navHistory } = get();

    if (pushNav && activeGraphId) {
      set({
        navHistory: [
          ...navHistory,
          { graphId: activeGraphId, nodeId: selectedNodeIds[0] ?? null },
        ],
      });
    }

    const targetMeta = graphs[ref.graphId];
    if (!targetMeta) {
      showNotice('目标图不存在');
      return;
    }
    if (atlas && targetMeta.atlasId !== atlas.id) {
      showNotice('目标不在当前图集');
      return;
    }

    const target = await ensureGraphLoaded(ref.graphId);
    if (!target) {
      showNotice('目标图不存在');
      return;
    }

    const path = getGraphPath(get().graphs, ref.graphId);
    const rootId = path[0]?.id ?? ref.graphId;
    const nextOpen = get().openGraphIds.includes(rootId)
      ? get().openGraphIds
      : [...get().openGraphIds, rootId];

    const nodeExists = Boolean(ref.nodeId) && target.nodes.some((n) => n.id === ref.nodeId);
    set({
      openGraphIds: nextOpen,
      activeGraphId: ref.graphId,
      selectedNodeIds: nodeExists ? [ref.nodeId] : [],
      selectedEdgeIds: [],
    });

    if (ref.nodeId && !nodeExists) {
      showNotice('目标节点不存在');
    }
  }

  return {
    atlas: null,
    graphs: {},
    openGraphIds: [],
    activeGraphId: null,
    mode: 'browse',
    selectedNodeIds: [],
    selectedEdgeIds: [],
    loading: true,

    undoStack: [],
    redoStack: [],
    snapMode: 'guides',
    labelEditNodeId: null,
    labelEditEdgeId: null,

    dirtyGraphIds: {},
    saving: false,
    saveNotice: null,
    pendingClose: null,
    pendingDelete: null,
    navHistory: [],
    dragGhostIds: EMPTY_DRAG_GHOST_IDS,

    loadAtlas: async (atlasId, meta) => {
      set({ loading: true });

      const local = await storage.getLocalAtlas(atlasId);

      let detail: AtlasListEntry | null = null;
      if (isServerAtlasId(atlasId)) {
        try {
          detail = await fetchAtlasDetail(atlasId);
        } catch (err) {
          if (isAtlasDetailDenied(err)) {
            set({ loading: false });
            return false;
          }
          // 网络等异常：回退导航态 / 本地缓存，editable 偏保守
        }
      }

      const navEntry = meta && 'editable' in meta ? (meta as AtlasListEntry) : null;
      const baseMeta: Atlas = detail ??
        meta ??
        (local
          ? {
              id: local.id,
              name: local.name,
              description: local.description,
              authorId: local.authorId,
              authorName: local.authorName,
              status: local.status,
              tags: local.tags,
              createdAt: local.createdAt,
              updatedAt: local.updatedAt,
            }
          : {
              id: atlasId,
              name: '',
              description: '',
              authorId: '',
              authorName: '',
              status: 'DRAFT',
              tags: [],
              createdAt: Date.now(),
              updatedAt: Date.now(),
            });

      // 权限以 detail 为准；无 detail 时用列表带入的 editable；本地纯导入图集用本地侧车
      const editable =
        detail?.editable ?? navEntry?.editable ?? local?.editable ?? false;

      const graphs: Record<string, Graph> = {};
      // 优先图服务元信息；失败时 listGraphsForAtlas 会回退本地
      const listed = await listGraphsForAtlas(atlasId);
      for (const graph of listed) {
        graphs[graph.id] = graph;
      }
      // 本地草稿覆盖同 id 的服务端元信息占位
      const localGraphs = await storage.listGraphsByAtlas(atlasId);
      for (const graph of localGraphs) {
        const existing = graphs[graph.id];
        if (!existing || existing.loaded === false) {
          graphs[graph.id] = normalizeGraph({
            ...graph,
            loaded: true,
            rev: graph.rev ?? existing?.rev ?? 0,
          });
        }
      }

      const graphIds = local?.graphIds.filter((id) => graphs[id]) ?? Object.keys(graphs);
      // 无「主图」概念：不自动建图；由用户自行新建
      const rootGraphId =
        (local?.rootGraphId && graphs[local.rootGraphId] ? local.rootGraphId : undefined) ??
        graphIds.find((id) => graphs[id]?.parentGraphId === null) ??
        graphIds[0] ??
        '';

      const atlas: WorkspaceAtlas = {
        ...baseMeta,
        id: atlasId,
        graphIds,
        rootGraphId,
        editable,
      };
      await storage.saveLocalAtlas(atlas);

      set({
        atlas,
        graphs,
        openGraphIds: [],
        activeGraphId: null,
        selectedNodeIds: [],
        selectedEdgeIds: [],
        undoStack: [],
        redoStack: [],
        dirtyGraphIds: {},
        pendingClose: null,
        pendingDelete: null,
        navHistory: [],
        loading: false,
      });
      return true;
    },

    reset: () =>
      set({
        atlas: null,
        graphs: {},
        openGraphIds: [],
        activeGraphId: null,
        selectedNodeIds: [],
        selectedEdgeIds: [],
        undoStack: [],
        redoStack: [],
        labelEditNodeId: null,
        labelEditEdgeId: null,
        mode: 'browse',
        dirtyGraphIds: {},
        saving: false,
        saveNotice: null,
        pendingClose: null,
        pendingDelete: null,
        navHistory: [],
        dragGhostIds: EMPTY_DRAG_GHOST_IDS,
        loading: true,
      }),

    openGraph: (graphId) => {
      const { graphs, openGraphIds } = get();
      if (!graphs[graphId]) return;
      const rootId = getGraphPath(graphs, graphId)[0]?.id ?? graphId;
      let nextGraphs = graphs;
      const g = graphs[graphId];
      if (g.loaded !== false && (g.cellModel !== 1 || !g.cells)) {
        nextGraphs = { ...graphs, [graphId]: normalizeGraph(g) };
      }
      set({
        graphs: nextGraphs,
        openGraphIds: openGraphIds.includes(rootId) ? openGraphIds : [...openGraphIds, rootId],
        activeGraphId: graphId,
        selectedNodeIds: [],
        selectedEdgeIds: [],
      });
      if (nextGraphs[graphId]?.loaded === false) {
        void ensureGraphLoaded(graphId);
      }
    },

    setActiveGraph: (graphId) => {
      if (get().openGraphIds.includes(graphId)) {
        set({ activeGraphId: graphId, selectedNodeIds: [], selectedEdgeIds: [] });
      }
    },

    setMode: (mode) => set({ mode, selectedNodeIds: [], selectedEdgeIds: [] }),

    selectNode: (nodeId) => setSelectionFlags(nodeId ? [nodeId] : [], []),

    selectEdge: (edgeId) => setSelectionFlags([], edgeId ? [edgeId] : []),

    clearSelection: () => setSelectionFlags([], []),

    selectAll: () => {
      const graph = get().graphs[get().activeGraphId ?? ''];
      if (!graph) return;
      setSelectionFlags(
        graph.nodes.filter((n) => !isEdgeAnchorNode(n)).map((n) => n.id),
        graph.edges.map((e) => e.id),
      );
    },

    beginHistoryBatch: () => {
      historyBatchDepth += 1;
    },

    endHistoryBatch: () => {
      historyBatchDepth = Math.max(0, historyBatchDepth - 1);
      if (historyBatchDepth === 0) historyBatchPushed = false;
    },

    undo: () => {
      const { activeGraphId, graphs, undoStack, redoStack } = get();
      if (!activeGraphId) return;
      let idx = -1;
      for (let i = undoStack.length - 1; i >= 0; i--) {
        if (undoStack[i].graphId === activeGraphId) {
          idx = i;
          break;
        }
      }
      if (idx < 0) return;
      const graph = graphs[activeGraphId];
      if (!graph) return;
      const entry = undoStack[idx];
      const current: HistoryEntry = {
        graphId: activeGraphId,
        cells: graph.cells ?? rfToCells(graph.nodes, graph.edges),
      };
      const restored = syncRfFromCells({
        ...graph,
        cells: entry.cells,
        cellModel: 1,
        updatedAt: Date.now(),
      });
      set({
        undoStack: [...undoStack.slice(0, idx), ...undoStack.slice(idx + 1)],
        redoStack: [...redoStack, current].slice(-HISTORY_LIMIT),
        graphs: {
          ...graphs,
          [activeGraphId]: {
            ...restored,
            nodes: stripNodeSelection(restored.nodes),
            edges: stripEdgeSelection(restored.edges),
          },
        },
        dirtyGraphIds: { ...get().dirtyGraphIds, [activeGraphId]: true },
        selectedNodeIds: [],
        selectedEdgeIds: [],
      });
    },

    redo: () => {
      const { activeGraphId, graphs, undoStack, redoStack } = get();
      if (!activeGraphId) return;
      let idx = -1;
      for (let i = redoStack.length - 1; i >= 0; i--) {
        if (redoStack[i].graphId === activeGraphId) {
          idx = i;
          break;
        }
      }
      if (idx < 0) return;
      const graph = graphs[activeGraphId];
      if (!graph) return;
      const entry = redoStack[idx];
      const current: HistoryEntry = {
        graphId: activeGraphId,
        cells: graph.cells ?? rfToCells(graph.nodes, graph.edges),
      };
      const restored = syncRfFromCells({
        ...graph,
        cells: entry.cells,
        cellModel: 1,
        updatedAt: Date.now(),
      });
      set({
        redoStack: [...redoStack.slice(0, idx), ...redoStack.slice(idx + 1)],
        undoStack: [...undoStack, current].slice(-HISTORY_LIMIT),
        graphs: {
          ...graphs,
          [activeGraphId]: {
            ...restored,
            nodes: stripNodeSelection(restored.nodes),
            edges: stripEdgeSelection(restored.edges),
          },
        },
        dirtyGraphIds: { ...get().dirtyGraphIds, [activeGraphId]: true },
        selectedNodeIds: [],
        selectedEdgeIds: [],
      });
    },

    setSnapMode: (mode) => set({ snapMode: mode }),

    requestLabelEdit: (nodeId) => set({ labelEditNodeId: nodeId }),

    requestEdgeLabelEdit: (edgeId) => set({ labelEditEdgeId: edgeId }),

    updateEdgeStyle: (edgeId, patch) => get().updateCellStyle([edgeId], patch),

    updateCellStyle: (cellIds, patch) =>
      mutateActiveGraph((graph) => {
        let cells = graph.cells ?? rfToCells(graph.nodes, graph.edges);
        const byId = new Map(cells.map((c) => [c.id, c]));
        const edgeIds: string[] = [];
        const vertexIds: string[] = [];
        for (const id of cellIds) {
          const c = byId.get(id);
          if (!c) continue;
          if (c.edge) edgeIds.push(id);
          else vertexIds.push(id);
        }
        if (edgeIds.length) {
          cells = updateCellsStyle(cells, edgeIds, patch);
        }
        if (vertexIds.length) {
          let { nodes, edges } = cellsToRf(cells);
          for (const id of vertexIds) {
            nodes = applyStylePatch(nodes, edges, id, patch);
          }
          cells = rfToCells(nodes, edges);
        }
        return { cells };
      }),

    updateEdgeData: (edgeId, patch) =>
      mutateActiveGraph((graph) => {
        const base = graph.cells ?? rfToCells(graph.nodes, graph.edges);
        const cells = base.map((c) => {
          if (c.id !== edgeId || !c.edge) return c;
          const next = { ...c };
          if ('label' in patch) {
            next.value = String(patch.label ?? '');
          }
          return next;
        });
        return { cells };
      }),

    updateEdgeGeometry: (edgeId, patch) =>
      mutateActiveGraph((graph) => ({
        edges: graph.edges.map((e) => {
          if (e.id !== edgeId) return e;
          const data: MindEdgeData = { ...e.data };
          if (patch.waypoints !== undefined) data.waypoints = patch.waypoints;
          if (patch.sourceFloat === null) delete data.sourceFloat;
          else if (patch.sourceFloat) data.sourceFloat = patch.sourceFloat;
          if (patch.targetFloat === null) delete data.targetFloat;
          else if (patch.targetFloat) data.targetFloat = patch.targetFloat;

          let sourceHandle = e.sourceHandle;
          let targetHandle = e.targetHandle;
          if (patch.sourceHandle === null) sourceHandle = undefined;
          else if (patch.sourceHandle !== undefined) {
            sourceHandle = isFloatHandleId(patch.sourceHandle)
              ? undefined
              : patch.sourceHandle;
          }
          if (patch.targetHandle === null) targetHandle = undefined;
          else if (patch.targetHandle !== undefined) {
            targetHandle = isFloatHandleId(patch.targetHandle)
              ? undefined
              : patch.targetHandle;
          }

          // 钉死固定端口时清对应 float
          if (sourceHandle) delete data.sourceFloat;
          if (targetHandle) delete data.targetFloat;

          return {
            ...e,
            type: e.type ?? 'mind',
            source: patch.source ?? e.source,
            target: patch.target ?? e.target,
            sourceHandle,
            targetHandle,
            data,
          } as MindEdge;
        }),
      })),

    deleteEdge: (edgeId) => {
      mutateActiveGraph((graph) => {
        const edges = graph.edges.filter((e) => e.id !== edgeId);
        const nodes = reflowAllTreeLayouts(
          pruneOrphanEdgeAnchors(graph.nodes, edges),
          edges,
        );
        return { edges, nodes };
      });
      if (get().selectedEdgeIds.includes(edgeId)) {
        set({ selectedEdgeIds: get().selectedEdgeIds.filter((id) => id !== edgeId) });
      }
    },

    setEdgeEndpoint: (edgeId, which, hit) => {
      mutateActiveGraph((graph) => {
        const edge = graph.edges.find((e) => e.id === edgeId);
        if (!edge) return {};

        let nodes = graph.nodes;
        const data: MindEdgeData = { ...edge.data };
        let source = edge.source;
        let target = edge.target;
        let sourceHandle = edge.sourceHandle;
        let targetHandle = edge.targetHandle;

        const applyNodeHit = (
          nodeId: string,
          handleId: string | null | undefined,
          float: EdgeFloatPoint | null | undefined,
          end: 'source' | 'target',
          freePoint?: XYPosition | null,
        ) => {
          if (end === 'source') {
            source = nodeId;
            if (freePoint) {
              data.sourceFree = freePoint;
              sourceHandle = undefined;
              delete data.sourceFloat;
              return;
            }
            delete data.sourceFree;
            if (handleId && !isFloatHandleId(handleId)) {
              sourceHandle = handleId;
              delete data.sourceFloat;
            } else {
              sourceHandle = undefined;
              if (float) data.sourceFloat = float;
              else delete data.sourceFloat;
            }
          } else {
            target = nodeId;
            if (freePoint) {
              data.targetFree = freePoint;
              targetHandle = undefined;
              delete data.targetFloat;
              return;
            }
            delete data.targetFree;
            if (handleId && !isFloatHandleId(handleId)) {
              targetHandle = handleId;
              delete data.targetFloat;
            } else {
              targetHandle = undefined;
              if (float) data.targetFloat = float;
              else delete data.targetFloat;
            }
          }
        };

        if (hit.kind === 'free') {
          const currentId = which === 'source' ? edge.source : edge.target;
          const current = nodes.find((n) => n.id === currentId);
          if (isEdgeAnchorNode(current)) {
            nodes = nodes.map((n) =>
              n.id === currentId
                ? {
                    ...n,
                    position: edgeAnchorPosition(hit.point),
                    style: { ...n.style, width: n.width, height: n.height },
                  }
                : n,
            );
            applyNodeHit(currentId, null, null, which, hit.point);
          } else {
            const anchor = createEdgeAnchorNode(hit.point);
            nodes = [...nodes, anchor];
            applyNodeHit(anchor.id, null, null, which, hit.point);
          }
        } else {
          applyNodeHit(hit.nodeId, hit.handleId, hit.float, which, null);
        }

        const nextEdge: MindEdge = {
          ...edge,
          type: edge.type ?? 'mind',
          source,
          target,
          sourceHandle,
          targetHandle,
          zIndex: edge.zIndex ?? 1,
          data,
        };
        const edges = graph.edges.map((e) => (e.id === edgeId ? nextEdge : e));
        nodes = pruneOrphanEdgeAnchors(nodes, edges);
        return { nodes, edges };
      });
    },

    connectFloating: (input) => {
      mutateActiveGraph((graph) => {
        const normSource = normalizeSourceHandle(graph.nodes, input.source, input.sourceHandle);
        const sourceHandle = normSource.handleId ?? undefined;
        const targetHandle =
          input.targetHandle && !isFloatHandleId(input.targetHandle)
            ? input.targetHandle
            : undefined;
        const data: MindEdgeData = { style: { ...DEFAULT_EDGE_STYLE } };
        if (!sourceHandle) {
          const float = normSource.float ?? input.sourceFloat;
          if (float) data.sourceFloat = float;
        }
        if (!targetHandle && input.targetFloat) data.targetFloat = input.targetFloat;
        const edge: MindEdge = {
          id: genId('edg'),
          type: 'mind',
          source: input.source,
          target: input.target,
          sourceHandle,
          targetHandle,
          data,
        };
        const edges = addEdge(edge, graph.edges);
        const touchIds = [input.source, input.target];
        let nodes = graph.nodes;
        for (const cid of relatedTreeLayoutContainerIds(nodes, touchIds)) {
          nodes = reflowTreeLayout(nodes, edges, cid);
        }
        return { edges, nodes };
      });
    },

    addFreeEdge: (center) => {
      // 独立连线 = 领域 edge cell；RF 锚点仅由 cellsToRf 合成
      const half = 80;
      const sourcePt = { x: center.x - half, y: center.y };
      const targetPt = { x: center.x + half, y: center.y };
      const edgeId = genId('edg');
      mutateActiveGraph((graph) => {
        const base = graph.cells ?? rfToCells(graph.nodes, graph.edges);
        const cell: MindCell = {
          id: edgeId,
          edge: true,
          x: 0,
          y: 0,
          source: null,
          target: null,
          sourceHandle: FLOAT_HANDLE_ID,
          targetHandle: FLOAT_HANDLE_ID,
          sourcePoint: sourcePt,
          targetPoint: targetPt,
          value: '',
          style: { ...DEFAULT_EDGE_STYLE },
          zIndex: 2,
        };
        return { cells: [...base, cell] };
      });
      setSelectionFlags([], [edgeId]);
    },

    beginNodeDrag: (nodeIds) => {
      const next = new Set<string>();
      for (const id of nodeIds) next.add(id);
      if (next.size === 0) return;
      set({ dragGhostIds: next });
    },

    endNodeDrag: () => {
      if (get().dragGhostIds.size === 0) return;
      set({ dragGhostIds: EMPTY_DRAG_GHOST_IDS });
    },

    commitDragPositions: (dragged) => {
      const pos = new Map(dragged.map((n) => [n.id, n.position]));
      mutateActiveGraph((graph) => {
        let changed = false;
        const nodes = graph.nodes.map((n) => {
          const p = pos.get(n.id);
          if (!p || (p.x === n.position.x && p.y === n.position.y)) return n;
          changed = true;
          return { ...n, position: { x: p.x, y: p.y } };
        });
        return changed ? { nodes } : {};
      });
    },

    requestCloseGraph: (graphId) => {
      const { graphs, openGraphIds, dirtyGraphIds } = get();
      // 图 = 文件夹：关闭根图标签即关闭整棵目录树，脏检查覆盖全部子孙图
      const subtree = new Set([graphId, ...getDescendantIds(graphs, graphId)]);
      const closingIds = openGraphIds.filter((id) => subtree.has(id));
      if (closingIds.length === 0) return;
      const dirtyIds = [...subtree].filter((id) => dirtyGraphIds[id]);
      if (dirtyIds.length === 0) {
        closeGraphs(closingIds);
      } else {
        set({ pendingClose: { intent: 'close', graphIds: closingIds, dirtyIds } });
      }
    },

    requestLeave: () => {
      const dirtyIds = Object.keys(get().dirtyGraphIds);
      if (dirtyIds.length === 0) return true;
      set({ pendingClose: { intent: 'leave', graphIds: [], dirtyIds } });
      return false;
    },

    confirmCloseSave: async () => {
      const { pendingClose, graphs } = get();
      if (!pendingClose) return;
      const toSave = pendingClose.dirtyIds
        .map((id) => graphs[id])
        .filter((g): g is Graph => Boolean(g));
      set({ saving: true });
      try {
        const savedList = await saveGraphsToServer(toSave);
        const nextGraphs = { ...get().graphs };
        for (const saved of savedList) {
          nextGraphs[saved.id] = { ...saved, loaded: true };
        }
        set({
          graphs: nextGraphs,
          dirtyGraphIds: omitKeys(get().dirtyGraphIds, pendingClose.dirtyIds),
          pendingClose: null,
        });
        closeGraphs(pendingClose.graphIds);
        showNotice(`已保存 ${savedList.length} 张图`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : '保存失败');
        set({ pendingClose: null });
      } finally {
        set({ saving: false });
      }
    },

    confirmCloseDiscard: async () => {
      const { pendingClose, dirtyGraphIds, graphs } = get();
      if (!pendingClose) return;
      // 不保存：从上次显式/加载落盘的内容恢复内存，放弃未保存编辑
      const nextGraphs = { ...graphs };
      for (const id of pendingClose.dirtyIds) {
        const stored = await storage.getGraph(id);
        if (stored) {
          nextGraphs[id] = normalizeGraph({ ...stored, loaded: true });
        }
      }
      set({
        graphs: nextGraphs,
        dirtyGraphIds: omitKeys(dirtyGraphIds, pendingClose.dirtyIds),
        pendingClose: null,
        selectedNodeIds: [],
        selectedEdgeIds: [],
      });
      closeGraphs(pendingClose.graphIds);
    },

    cancelClose: () => set({ pendingClose: null }),

    requestDeleteGraph: (graphId) => {
      const { graphs, dirtyGraphIds } = get();
      if (!graphs[graphId]) return;
      const graphIds = [graphId, ...getDescendantIds(graphs, graphId)];
      set({
        pendingDelete: {
          graphIds,
          dirtyIds: graphIds.filter((id) => dirtyGraphIds[id]),
        },
      });
    },

    confirmDelete: async () => {
      const { pendingDelete, atlas, graphs, openGraphIds, activeGraphId, dirtyGraphIds } = get();
      if (!pendingDelete || !atlas) return;
      const removing = new Set(pendingDelete.graphIds);
      const targetId = pendingDelete.graphIds[0];
      const parentId = graphs[targetId]?.parentGraphId ?? null;

      // 清理其它图中指向被删图的子图入口节点
      const nextGraphs: Record<string, Graph> = {};
      const touchedIds: string[] = [];
      for (const [id, graph] of Object.entries(graphs)) {
        if (removing.has(id)) continue;
        const cleanedNodes = graph.nodes.filter(
          (n) => !(n.data.subgraphId && removing.has(n.data.subgraphId)),
        );
        if (cleanedNodes.length === graph.nodes.length) {
          nextGraphs[id] = graph;
          continue;
        }
        const nodeIds = new Set(cleanedNodes.map((n) => n.id));
        const cleanedEdges = graph.edges.filter(
          (e) => nodeIds.has(e.source) && nodeIds.has(e.target),
        );
        nextGraphs[id] = {
          ...graph,
          nodes: cleanedNodes,
          edges: cleanedEdges,
          updatedAt: Date.now(),
        };
        touchedIds.push(id);
      }

      for (const id of pendingDelete.graphIds) {
        await storage.deleteGraph(id);
      }
      for (const id of touchedIds) {
        await storage.saveGraph(nextGraphs[id]);
      }

      const remainingIds = atlas.graphIds.filter((id) => !removing.has(id));
      let rootGraphId = atlas.rootGraphId;
      if (removing.has(rootGraphId)) {
        rootGraphId =
          remainingIds.find((id) => nextGraphs[id]?.parentGraphId === null) ??
          remainingIds[0] ??
          '';
      }
      const nextAtlas: WorkspaceAtlas = {
        ...atlas,
        graphIds: remainingIds,
        rootGraphId,
        updatedAt: Date.now(),
      };
      await storage.saveLocalAtlas(nextAtlas);

      const nextOpen = openGraphIds.filter((id) => !removing.has(id));
      let nextActive = activeGraphId;
      if (activeGraphId && removing.has(activeGraphId)) {
        if (parentId && nextGraphs[parentId]) nextActive = parentId;
        else if (nextOpen[0]) nextActive = nextOpen[0];
        else if (rootGraphId && nextGraphs[rootGraphId]) nextActive = rootGraphId;
        else nextActive = null;

        if (nextActive && nextGraphs[nextActive]) {
          const activeRoot = getGraphPath(nextGraphs, nextActive)[0]?.id;
          if (activeRoot && !nextOpen.includes(activeRoot)) nextOpen.push(activeRoot);
        }
      }

      set({
        atlas: nextAtlas,
        graphs: nextGraphs,
        openGraphIds: nextOpen,
        activeGraphId: nextActive && nextGraphs[nextActive] ? nextActive : null,
        selectedNodeIds: [],
        dirtyGraphIds: omitKeys(dirtyGraphIds, pendingDelete.graphIds),
        pendingDelete: null,
      });
      showNotice(
        pendingDelete.graphIds.length > 1
          ? `已删除 ${pendingDelete.graphIds.length} 张图`
          : `已删除「${graphs[targetId]?.name ?? ''}」`,
      );
    },

    cancelDelete: () => set({ pendingDelete: null }),

    saveActiveGraph: async () => {
      const { activeGraphId, graphs, saving } = get();
      if (!activeGraphId || saving) return;
      const graph = graphs[activeGraphId];
      if (!graph) return;
      set({ saving: true });
      try {
        const saved = await saveGraphToServer(graph);
        if (saved) {
          set({
            graphs: { ...get().graphs, [saved.id]: { ...saved, loaded: true } },
            dirtyGraphIds: omitKeys(get().dirtyGraphIds, [activeGraphId]),
          });
        } else {
          set({ dirtyGraphIds: omitKeys(get().dirtyGraphIds, [activeGraphId]) });
        }
        showNotice(`已保存「${graph.name}」`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : '保存失败');
      } finally {
        set({ saving: false });
      }
    },

    saveAllDirty: async () => {
      const { graphs, dirtyGraphIds, saving } = get();
      if (saving) return;
      const ids = Object.keys(dirtyGraphIds);
      const toSave = ids.map((id) => graphs[id]).filter((g): g is Graph => Boolean(g));
      if (toSave.length === 0) return;
      set({ saving: true });
      try {
        const savedList = await saveGraphsToServer(toSave);
        const nextGraphs = { ...get().graphs };
        for (const saved of savedList) {
          nextGraphs[saved.id] = { ...saved, loaded: true };
        }
        set({
          graphs: nextGraphs,
          dirtyGraphIds: omitKeys(get().dirtyGraphIds, ids),
        });
        showNotice(`已保存 ${toSave.length} 张图`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : '保存失败');
      } finally {
        set({ saving: false });
      }
    },

    createGraph: async (name, parentGraphId) => {
      const { atlas, graphs, dirtyGraphIds } = get();
      if (!atlas) throw new Error('图集未加载');
      const now = Date.now();
      const graph: Graph = {
        id: genId('gph'),
        atlasId: atlas.id,
        name,
        parentGraphId,
        cells: [],
        cellModel: 1,
        nodes: [],
        edges: [],
        rev: 0,
        loaded: true,
        createdAt: now,
        updatedAt: now,
      };
      const nextAtlas: WorkspaceAtlas = {
        ...atlas,
        graphIds: [...atlas.graphIds, graph.id],
        updatedAt: now,
      };
      // 本地草稿落库；尚未显式「保存到后端」，故标脏
      await storage.saveGraph(graph);
      await storage.saveLocalAtlas(nextAtlas);
      set({
        atlas: nextAtlas,
        graphs: { ...graphs, [graph.id]: graph },
        dirtyGraphIds: { ...dirtyGraphIds, [graph.id]: true },
      });
      return graph;
    },

    addImportedGraph: async (graph) => {
      const { atlas, graphs, openGraphIds, dirtyGraphIds } = get();
      if (!atlas) return;
      const nextAtlas: WorkspaceAtlas = {
        ...atlas,
        graphIds: [...atlas.graphIds, graph.id],
        updatedAt: Date.now(),
      };
      const withFlags: Graph = normalizeGraph({
        ...graph,
        loaded: true,
        rev: graph.rev ?? 0,
      });
      await storage.saveGraph(withFlags);
      await storage.saveLocalAtlas(nextAtlas);
      set({
        atlas: nextAtlas,
        graphs: { ...graphs, [graph.id]: withFlags },
        openGraphIds: [...openGraphIds, graph.id],
        activeGraphId: graph.id,
        selectedNodeIds: [],
        dirtyGraphIds: { ...dirtyGraphIds, [graph.id]: true },
      });
    },

    onNodesChange: (changes) => {
      // 同步选中集合（node.selected 标志由 applyNodeChanges 写入）
      const selChanges = changes.filter(
        (c): c is NodeChange<MindNode> & { type: 'select'; id: string; selected: boolean } =>
          c.type === 'select' && 'id' in c && Boolean(c.id),
      );
      if (selChanges.length > 0) {
        let next = get().selectedNodeIds;
        let nextEdges = get().selectedEdgeIds;
        const graph = get().graphs[get().activeGraphId ?? ''];
        for (const c of selChanges) {
          const node = graph?.nodes.find((n) => n.id === c.id);
          if (isEdgeAnchorNode(node)) {
            // 框选到锚点 → 选中所属连线，永不选中锚点本身
            const eid = graph ? edgeIdForAnchor(graph.edges, c.id) : undefined;
            if (c.selected && eid) {
              if (!nextEdges.includes(eid)) nextEdges = [...nextEdges, eid];
            }
            continue;
          }
          if (c.selected) {
            if (!next.includes(c.id)) next = [...next, c.id];
          } else {
            next = next.filter((id) => id !== c.id);
          }
        }
        if (
          next !== get().selectedNodeIds ||
          nextEdges !== get().selectedEdgeIds
        ) {
          setSelectionFlags(next, nextEdges);
          // 已通过 setSelectionFlags 写回 selected；后续跳过对锚点的 select change
        }
      }
      const removes = changes.filter((c): c is NodeChange<MindNode> & { type: 'remove'; id: string } => c.type === 'remove' && 'id' in c && Boolean(c.id));
      const rest = changes.filter((c) => {
        if (c.type === 'remove') return false;
        if (c.type === 'select' && 'id' in c && c.id) {
          const graph = get().graphs[get().activeGraphId ?? ''];
          const node = graph?.nodes.find((n) => n.id === c.id);
          if (isEdgeAnchorNode(node)) return false;
          // 已由 setSelectionFlags 处理过选中
          if (selChanges.length > 0) return false;
        }
        return true;
      });
      if (removes.length) {
        for (const r of removes) get().deleteNode(r.id);
      }
      if (rest.length === 0) return;
      const touch = rest.some((c) => c.type !== 'select');
      // NodeResizer 连续缩放：自动开批次，缩放结束（resizing=false）时收口
      const resizingNow = rest.some((c) => c.type === 'dimensions' && c.resizing === true);
      if (resizingNow && !resizeBatchActive) {
        resizeBatchActive = true;
        get().beginHistoryBatch();
      }
      mutateActiveGraph((graph) => {
        const byId = new Map(graph.nodes.map((n) => [n.id, n]));
        const filtered = rest.filter((c) => {
          if (!('id' in c) || !c.id) return true;
          const node = byId.get(c.id);
          if (!node) return true;
          const locked = Boolean(node.data.locked);
          const movable = node.data.style?.movable !== false;
          if (locked && (c.type === 'position' || c.type === 'dimensions')) return false;
          if (!movable && c.type === 'position') return false;
          if (node.data.style?.resizable === false && c.type === 'dimensions') return false;
          return true;
        });
        let nodes = applyNodeChanges(filtered, graph.nodes);
        const dimChanged = new Set(
          filtered.filter((c) => c.type === 'dimensions').map((c) => ('id' in c ? c.id : '')).filter(Boolean),
        );
        if (dimChanged.size > 0) {
          const prevById = new Map(graph.nodes.map((n) => [n.id, n]));
          for (const id of dimChanged) {
            const prev = prevById.get(id);
            const cur = nodes.find((n) => n.id === id);
            if (!cur) continue;
            let next = clampNodeShapeParams(cur);
            if (String(next.data.style?.shape) === 'table') {
              const prevH = prev?.height ?? next.height ?? 160;
              const prevContent = tableContentHeight({ ...next, height: prevH });
              const nextContent = tableContentHeight(next);
              next = {
                ...next,
                data: {
                  ...next.data,
                  table: scaleTableMetaHeights(
                    next.data.table ?? defaultTableMeta(),
                    prevContent,
                    nextContent,
                  ),
                  style: { ...next.data.style, container: true },
                },
              };
              nodes = reflowTable(
                nodes.map((n) => (n.id === id ? next : n)),
                id,
              );
            } else {
              nodes = nodes.map((n) => (n.id === id ? next : n));
            }
          }
        }
        return { nodes };
      }, touch);
      if (
        resizeBatchActive &&
        rest.some((c) => c.type === 'dimensions' && c.resizing === false)
      ) {
        resizeBatchActive = false;
        get().endHistoryBatch();
      }
    },

    onEdgesChange: (changes) => {
      const selChanges = changes.filter(
        (c): c is EdgeChange & { type: 'select'; id: string; selected: boolean } =>
          c.type === 'select' && 'id' in c && Boolean(c.id),
      );
      if (selChanges.length > 0) {
        let next = get().selectedEdgeIds;
        for (const c of selChanges) {
          if (c.selected) {
            if (!next.includes(c.id)) next = [...next, c.id];
          } else {
            next = next.filter((id) => id !== c.id);
          }
        }
        if (next !== get().selectedEdgeIds) set({ selectedEdgeIds: next });
      }
      mutateActiveGraph((graph) => {
        const edges = applyEdgeChanges(changes, graph.edges) as MindEdge[];
        const removed = changes.filter((c) => c.type === 'remove');
        let nodes = graph.nodes;
        if (removed.length > 0) {
          nodes = pruneOrphanEdgeAnchors(nodes, edges);
          nodes = reflowAllTreeLayouts(nodes, edges);
          const removedIds = new Set(
            removed.map((c) => ('id' in c ? c.id : '')).filter(Boolean),
          );
          const remaining = get().selectedEdgeIds.filter((id) => !removedIds.has(id));
          if (remaining.length !== get().selectedEdgeIds.length) {
            set({ selectedEdgeIds: remaining });
          }
        }
        return { edges, nodes };
      }, changes.some((c) => c.type !== 'select'));
    },

    reflowChildLayout: (containerId) => {
      mutateActiveGraph((graph) => {
        if (containerId) {
          return { nodes: reflowTreeLayout(graph.nodes, graph.edges, containerId) };
        }
        return { nodes: reflowAllTreeLayouts(graph.nodes, graph.edges) };
      });
    },

    onConnect: (connection) =>
      mutateActiveGraph((graph) => {
        if (!connection.source || !connection.target) return {};
        const sourceNode = graph.nodes.find((n) => n.id === connection.source);
        const targetNode = graph.nodes.find((n) => n.id === connection.target);
        if (!sourceNode || !targetNode) return {};

        const normSource = normalizeSourceHandle(
          graph.nodes,
          connection.source,
          connection.sourceHandle,
        );
        const sourceHandle = normSource.handleId ?? undefined;
        const targetHandle = isFloatHandleId(connection.targetHandle)
          ? undefined
          : connection.targetHandle ?? undefined;

        const data: MindEdgeData = { style: { ...DEFAULT_EDGE_STYLE } };
        if (!sourceHandle && normSource.float) {
          data.sourceFloat = normSource.float;
        } else if (!sourceHandle) {
          const towards = getAbsolutePosition(graph.nodes, targetNode.id);
          const { w, h } = {
            w: targetNode.width ?? 160,
            h: targetNode.height ?? 80,
          };
          data.sourceFloat = floatOnPerimeter(graph.nodes, sourceNode, {
            x: towards.x + w / 2,
            y: towards.y + h / 2,
          });
        }
        if (!targetHandle) {
          const towards = getAbsolutePosition(graph.nodes, sourceNode.id);
          const { w, h } = {
            w: sourceNode.width ?? 160,
            h: sourceNode.height ?? 80,
          };
          data.targetFloat = floatOnPerimeter(graph.nodes, targetNode, {
            x: towards.x + w / 2,
            y: towards.y + h / 2,
          });
        }

        const edge: MindEdge = {
          id: genId('edg'),
          type: 'mind',
          source: connection.source,
          target: connection.target,
          sourceHandle,
          targetHandle,
          data,
        };
        const edges = addEdge(edge, graph.edges);
        const touchIds = [connection.source, connection.target];
        let nodes = graph.nodes;
        for (const cid of relatedTreeLayoutContainerIds(nodes, touchIds)) {
          nodes = reflowTreeLayout(nodes, edges, cid);
        }
        return { edges, nodes };
      }),

    addNode: (template, position, parentId) => {
      let abs = position;
      let parent = parentId;
      let nodesToAdd = createNodesFromTemplate(template, abs, parent);
      if (parent) {
        const graph = get().graphs[get().activeGraphId ?? ''];
        if (graph) {
          const rel = absoluteToRelative(graph.nodes, parent, abs);
          nodesToAdd = createNodesFromTemplate(template, rel, parent);
        }
      }
      mutateActiveGraph((graph) => {
        let nodes = [...graph.nodes, ...nodesToAdd];
        if (parent) {
          for (const cid of relatedTreeLayoutContainerIds(nodes, [parent])) {
            nodes = reflowTreeLayout(nodes, graph.edges, cid);
          }
        }
        return { nodes };
      });
      if (nodesToAdd[0]) setSelectionFlags([nodesToAdd[0].id], []);
    },

    reparentNode: (nodeId, parentId, absolutePosition) => {
      mutateActiveGraph((graph) => {
        const node = graph.nodes.find((n) => n.id === nodeId);
        if (!node || node.data.locked) return {};
        // 表格单元格由布局器管理，禁止改父级
        if (String(node.data.style?.shape) === 'tableCell') return {};
        const prevParent = node.parentId ?? null;
        if (parentId) {
          const descendants = getNodeDescendantIds(graph.nodes, nodeId);
          if (descendants.has(parentId) || parentId === nodeId) return {};
          const parent = graph.nodes.find((n) => n.id === parentId);
          // 表格只托管布局单元格子节点，不接受自由拖入
          if (!parent || !isContainerNode(parent)) return {};
          if (String(parent.data.style?.shape) === 'table') return {};
        }
        const nextPos = parentId
          ? absoluteToRelative(graph.nodes, parentId, absolutePosition)
          : absolutePosition;
        let nodes = graph.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          if (!parentId) {
            const { parentId: _p, extent: _e, ...rest } = n;
            void _p;
            void _e;
            return { ...rest, position: nextPos } as MindNode;
          }
          return {
            ...n,
            parentId,
            extent: 'parent' as const,
            position: nextPos,
          };
        });
        const touch = [nodeId, parentId, prevParent].filter(Boolean) as string[];
        for (const cid of relatedTreeLayoutContainerIds(nodes, touch)) {
          nodes = reflowTreeLayout(nodes, graph.edges, cid);
        }
        return { nodes };
      });
    },

    updateNodeData: (nodeId, patch) =>
      mutateActiveGraph((graph) => ({
        nodes: graph.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          const next = { ...n.data, ...patch };
          if ('subgraphId' in patch && patch.subgraphId === undefined) delete next.subgraphId;
          if ('ref' in patch && patch.ref === undefined) delete next.ref;
          if ('locked' in patch && patch.locked === undefined) delete next.locked;
          return { ...n, data: next };
        }),
      })),

    updateNodeStyle: (nodeId, patch) => get().updateCellStyle([nodeId], patch),

    updateNodesStyle: (nodeIds, patch) => get().updateCellStyle(nodeIds, patch),

    updateNodeGeometry: (nodeId, patch) =>
      mutateActiveGraph((graph) => {
        const prev = graph.nodes.find((n) => n.id === nodeId);
        if (!prev || prev.data.locked) return {};
        let nodes = graph.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          return clampNodeShapeParams({
            ...n,
            ...(patch.width !== undefined ? { width: patch.width } : {}),
            ...(patch.height !== undefined ? { height: patch.height } : {}),
            ...(patch.position !== undefined ? { position: patch.position } : {}),
          });
        });
        const next = nodes.find((n) => n.id === nodeId)!;
        if (String(next.data.style?.shape) === 'table' && patch.height !== undefined) {
          const prevContent = tableContentHeight(prev);
          const nextContent = tableContentHeight(next);
          nodes = nodes.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    table: scaleTableMetaHeights(
                      n.data.table ?? defaultTableMeta(),
                      prevContent,
                      nextContent,
                    ),
                  },
                }
              : n,
          );
          nodes = reflowTable(nodes, nodeId);
        } else if (String(next.data.style?.shape) === 'table' && patch.width !== undefined) {
          nodes = reflowTable(nodes, nodeId);
        }
        return { nodes };
      }),

    setTableColWidths: (nodeId, colWidths) =>
      mutateActiveGraph((graph) => {
        let nodes = graph.nodes.map((n) => {
          if (n.id !== nodeId || String(n.data.style?.shape) !== 'table') return n;
          const meta = normalizeTableMeta(
            { ...(n.data.table ?? defaultTableMeta()), colWidths },
            tableContentHeight(n),
          );
          return { ...n, data: { ...n.data, table: meta } };
        });
        nodes = reflowTable(nodes, nodeId);
        return { nodes };
      }),

    setTableRowHeights: (nodeId, rowHeights, nodeHeight) =>
      mutateActiveGraph((graph) => {
        let nodes = graph.nodes.map((n) => {
          if (n.id !== nodeId || String(n.data.style?.shape) !== 'table') return n;
          const h = nodeHeight ?? n.height ?? getShape('table').defaultSize.h;
          const meta = normalizeTableMeta(
            { ...(n.data.table ?? defaultTableMeta()), rowHeights },
            Math.max(1, h - Number(n.data.style?.startSize ?? 0)),
          );
          return {
            ...n,
            height: h,
            data: { ...n.data, table: meta },
          };
        });
        nodes = reflowTable(nodes, nodeId);
        return { nodes };
      }),

    insertTableRow: (nodeId, at) =>
      mutateActiveGraph((graph) => {
        const table = graph.nodes.find((n) => n.id === nodeId);
        if (!table || String(table.data.style?.shape) !== 'table' || table.data.locked) return {};
        const contentH = tableContentHeight(table);
        const meta = normalizeTableMeta(table.data.table, contentH);
        const row = Math.max(0, Math.min(meta.rows, at));
        const addH = Math.max(24, contentH / meta.rows);
        const heights = (meta.rowHeights ?? []).slice();
        heights.splice(row, 0, addH);
        const nextMeta: TableData = {
          ...meta,
          rows: meta.rows + 1,
          rowHeights: heights,
        };
        let nodes = graph.nodes.map((n) => {
          if (n.parentId === nodeId && String(n.data.style?.shape) === 'tableCell') {
            const r = cellRow(n.data.style);
            if (r >= row) {
              return {
                ...n,
                data: {
                  ...n.data,
                  style: { ...n.data.style, cellRow: r + 1 },
                },
              };
            }
          }
          if (n.id === nodeId) {
            return {
              ...n,
              height: (n.height ?? 160) + addH,
              data: { ...n.data, table: nextMeta },
            };
          }
          return n;
        });
        const created = buildInsertedRowCells(
          nodes.find((n) => n.id === nodeId)!,
          nextMeta,
          row,
        );
        nodes = reflowTable([...nodes, ...created], nodeId);
        return { nodes };
      }),

    insertTableCol: (nodeId, at) =>
      mutateActiveGraph((graph) => {
        const table = graph.nodes.find((n) => n.id === nodeId);
        if (!table || String(table.data.style?.shape) !== 'table' || table.data.locked) return {};
        const meta = normalizeTableMeta(table.data.table, tableContentHeight(table));
        const col = Math.max(0, Math.min(meta.cols, at));
        const widths = (meta.colWidths ?? Array.from({ length: meta.cols }, () => 1 / meta.cols)).slice();
        const scaled = widths.map((w) => w * (meta.cols / (meta.cols + 1)));
        scaled.splice(col, 0, 1 / (meta.cols + 1));
        const nextMeta: TableData = {
          ...meta,
          cols: meta.cols + 1,
          colWidths: scaled,
        };
        let nodes = graph.nodes.map((n) => {
          if (n.parentId === nodeId && String(n.data.style?.shape) === 'tableCell') {
            const c = cellCol(n.data.style);
            if (c >= col) {
              return {
                ...n,
                data: {
                  ...n.data,
                  style: { ...n.data.style, cellCol: c + 1 },
                },
              };
            }
          }
          if (n.id === nodeId) {
            return { ...n, data: { ...n.data, table: nextMeta } };
          }
          return n;
        });
        const created = buildInsertedColCells(
          nodes.find((n) => n.id === nodeId)!,
          nextMeta,
          col,
        );
        nodes = reflowTable([...nodes, ...created], nodeId);
        return { nodes };
      }),

    removeTableRow: (nodeId, at) =>
      mutateActiveGraph((graph) => {
        const table = graph.nodes.find((n) => n.id === nodeId);
        if (!table || String(table.data.style?.shape) !== 'table' || table.data.locked) return {};
        const meta = normalizeTableMeta(table.data.table, tableContentHeight(table));
        if (meta.rows <= 1) return {};
        const row = Math.max(0, Math.min(meta.rows - 1, at));
        const removeH = meta.rowHeights?.[row] ?? tableContentHeight(table) / meta.rows;
        const heights = (meta.rowHeights ?? []).slice();
        heights.splice(row, 1);
        const nextMeta: TableData = {
          ...meta,
          rows: meta.rows - 1,
          rowHeights: heights,
        };
        const start = Number(table.data.style?.startSize ?? 0);
        const removeIds = new Set(
          graph.nodes
            .filter(
              (n) =>
                n.parentId === nodeId &&
                String(n.data.style?.shape) === 'tableCell' &&
                cellRow(n.data.style) === row,
            )
            .map((n) => n.id),
        );
        let nodes = graph.nodes
          .filter((n) => !removeIds.has(n.id))
          .map((n) => {
            if (n.parentId === nodeId && String(n.data.style?.shape) === 'tableCell') {
              const r = cellRow(n.data.style);
              if (r > row) {
                return {
                  ...n,
                  data: { ...n.data, style: { ...n.data.style, cellRow: r - 1 } },
                };
              }
            }
            if (n.id === nodeId) {
              return {
                ...n,
                height: Math.max(48 + start, (n.height ?? 160) - removeH),
                data: { ...n.data, table: nextMeta },
              };
            }
            return n;
          });
        nodes = reflowTable(nodes, nodeId);
        return {
          nodes,
          edges: graph.edges.filter((e) => !removeIds.has(e.source) && !removeIds.has(e.target)),
        };
      }),

    removeTableCol: (nodeId, at) =>
      mutateActiveGraph((graph) => {
        const table = graph.nodes.find((n) => n.id === nodeId);
        if (!table || String(table.data.style?.shape) !== 'table' || table.data.locked) return {};
        const meta = normalizeTableMeta(table.data.table, tableContentHeight(table));
        if (meta.cols <= 1) return {};
        const col = Math.max(0, Math.min(meta.cols - 1, at));
        const widths = (meta.colWidths ?? []).slice();
        widths.splice(col, 1);
        const sum = widths.reduce((a, b) => a + b, 0) || 1;
        const nextMeta: TableData = {
          ...meta,
          cols: meta.cols - 1,
          colWidths: widths.map((w) => w / sum),
        };
        const removeIds = new Set(
          graph.nodes
            .filter(
              (n) =>
                n.parentId === nodeId &&
                String(n.data.style?.shape) === 'tableCell' &&
                cellCol(n.data.style) === col,
            )
            .map((n) => n.id),
        );
        let nodes = graph.nodes
          .filter((n) => !removeIds.has(n.id))
          .map((n) => {
            if (n.parentId === nodeId && String(n.data.style?.shape) === 'tableCell') {
              const c = cellCol(n.data.style);
              if (c > col) {
                return {
                  ...n,
                  data: { ...n.data, style: { ...n.data.style, cellCol: c - 1 } },
                };
              }
            }
            if (n.id === nodeId) {
              return { ...n, data: { ...n.data, table: nextMeta } };
            }
            return n;
          });
        nodes = reflowTable(nodes, nodeId);
        return {
          nodes,
          edges: graph.edges.filter((e) => !removeIds.has(e.source) && !removeIds.has(e.target)),
        };
      }),

    reorderNode: (nodeId, action) =>
      mutateActiveGraph((graph) => {
        const target = graph.nodes.find((n) => n.id === nodeId);
        if (!target || target.data.locked) return {};

        // 按当前 z（缺省用数组序）得到从底到顶的栈，移动后再写回连续 zIndex
        const ranked = graph.nodes
          .map((n, index) => ({
            id: n.id,
            z: n.zIndex ?? 0,
            index,
          }))
          .sort((a, b) => a.z - b.z || a.index - b.index);

        const pos = ranked.findIndex((r) => r.id === nodeId);
        if (pos < 0) return {};

        const next = [...ranked];
        if (action === 'front') {
          if (pos >= next.length - 1) return {};
          const [item] = next.splice(pos, 1);
          next.push(item);
        } else if (action === 'back') {
          if (pos <= 0) return {};
          const [item] = next.splice(pos, 1);
          next.unshift(item);
        } else if (action === 'up') {
          if (pos >= next.length - 1) return {};
          [next[pos], next[pos + 1]] = [next[pos + 1], next[pos]];
        } else if (action === 'down') {
          if (pos <= 0) return {};
          [next[pos], next[pos - 1]] = [next[pos - 1], next[pos]];
        }

        const zById = new Map(next.map((r, i) => [r.id, i]));
        return {
          nodes: graph.nodes.map((n) => ({
            ...n,
            zIndex: zById.get(n.id) ?? 0,
          })),
        };
      }),

    setNodeRef: (nodeId, ref) =>
      mutateActiveGraph((graph) => ({
        nodes: graph.nodes.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, ref } } : n,
        ),
      })),

    clearNodeRef: (nodeId) =>
      mutateActiveGraph((graph) => ({
        nodes: graph.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          const { ref: _removed, ...rest } = n.data;
          void _removed;
          return { ...n, data: rest };
        }),
      })),

    followRef: async (ref) => {
      if (ref.kind === 'url') {
        if (!isSafeHref(ref.href)) {
          showNotice('不安全的链接，已拦截');
          return;
        }
        window.open(ref.href, '_blank', 'noopener,noreferrer');
        return;
      }
      await jumpToNodeRef(ref, true);
    },

    goBackNav: () => {
      const { navHistory } = get();
      if (navHistory.length === 0) return;
      const prev = navHistory[navHistory.length - 1];
      set({ navHistory: navHistory.slice(0, -1) });
      void jumpToNodeRef(
        { kind: 'node', graphId: prev.graphId, nodeId: prev.nodeId ?? '' },
        false,
      ).then(() => {
        if (prev.nodeId) set({ selectedNodeIds: [prev.nodeId] });
      });
    },

    deleteNode: (nodeId) => {
      const { graphs, activeGraphId, selectedNodeIds } = get();
      const graph = activeGraphId ? graphs[activeGraphId] : undefined;
      const node = graph?.nodes.find((n) => n.id === nodeId);
      if (!node || !graph) return;
      if (node.data.locked) {
        showNotice('节点已锁定，无法删除');
        return;
      }
      if (String(node.data.style?.shape) === 'tableCell') {
        showNotice('请在结构面板通过删行/删列调整表格');
        return;
      }

      const descendantIds = getNodeDescendantIds(graph.nodes, nodeId);
      const removeIds = new Set<string>([nodeId]);
      let detachChildren = false;

      if (descendantIds.size > 0) {
        const cascade = window.confirm(
          `该节点包含 ${descendantIds.size} 个子节点。\n\n确定：连同子节点一起删除\n取消：仅删除本节点并解除子节点从属`,
        );
        if (cascade) {
          for (const id of descendantIds) removeIds.add(id);
        } else {
          detachChildren = true;
        }
      }

      mutateActiveGraph((g) => {
        const prevParent = node.parentId;
        let nodes = g.nodes;
        if (detachChildren) {
          nodes = nodes.map((n) => {
            if (n.parentId !== nodeId) return n;
            const abs = getAbsolutePosition(g.nodes, n.id);
            const { parentId: _p, extent: _e, ...rest } = n;
            void _p;
            void _e;
            return { ...rest, position: abs } as MindNode;
          });
        }
        nodes = nodes.filter((n) => !removeIds.has(n.id));
        const edges = g.edges.filter((e) => !removeIds.has(e.source) && !removeIds.has(e.target));
        if (prevParent) {
          for (const cid of relatedTreeLayoutContainerIds(nodes, [prevParent])) {
            nodes = reflowTreeLayout(nodes, edges, cid);
          }
        }
        return { nodes, edges };
      });

      const remaining = selectedNodeIds.filter((id) => !removeIds.has(id));
      if (remaining.length !== selectedNodeIds.length) {
        set({ selectedNodeIds: remaining });
      }
    },

    alignNodes: (nodeIds, edge) => {
      mutateActiveGraph((graph) => {
        const idSet = new Set(nodeIds);
        const targets = graph.nodes.filter(
          (n) =>
            idSet.has(n.id) &&
            !n.data.locked &&
            n.data.style?.movable !== false &&
            String(n.data.style?.shape) !== 'tableCell' &&
            !(n.parentId && idSet.has(n.parentId)),
        );
        if (targets.length < 2) return {};
        const rects = targets.map((n) => {
          const abs = getAbsolutePosition(graph.nodes, n.id);
          const { w, h } = nodeSize(n);
          return { id: n.id, x: abs.x, y: abs.y, w, h };
        });
        const minX = Math.min(...rects.map((r) => r.x));
        const maxX = Math.max(...rects.map((r) => r.x + r.w));
        const minY = Math.min(...rects.map((r) => r.y));
        const maxY = Math.max(...rects.map((r) => r.y + r.h));
        const byId = new Map(rects.map((r) => [r.id, r]));
        const nodes = graph.nodes.map((n) => {
          const r = byId.get(n.id);
          if (!r) return n;
          let dx = 0;
          let dy = 0;
          if (edge === 'left') dx = minX - r.x;
          else if (edge === 'centerX') dx = (minX + maxX) / 2 - (r.x + r.w / 2);
          else if (edge === 'right') dx = maxX - (r.x + r.w);
          else if (edge === 'top') dy = minY - r.y;
          else if (edge === 'centerY') dy = (minY + maxY) / 2 - (r.y + r.h / 2);
          else if (edge === 'bottom') dy = maxY - (r.y + r.h);
          if (dx === 0 && dy === 0) return n;
          return { ...n, position: { x: n.position.x + dx, y: n.position.y + dy } };
        });
        return { nodes };
      });
    },

    distributeNodes: (nodeIds, direction) => {
      mutateActiveGraph((graph) => {
        const idSet = new Set(nodeIds);
        const targets = graph.nodes.filter(
          (n) =>
            idSet.has(n.id) &&
            !n.data.locked &&
            n.data.style?.movable !== false &&
            String(n.data.style?.shape) !== 'tableCell' &&
            !(n.parentId && idSet.has(n.parentId)),
        );
        if (targets.length < 3) return {};
        const rects = targets
          .map((n) => {
            const abs = getAbsolutePosition(graph.nodes, n.id);
            const { w, h } = nodeSize(n);
            return { id: n.id, x: abs.x, y: abs.y, w, h };
          })
          .sort((a, b) =>
            direction === 'horizontal'
              ? a.x + a.w / 2 - (b.x + b.w / 2)
              : a.y + a.h / 2 - (b.y + b.h / 2),
          );
        const first = rects[0];
        const last = rects[rects.length - 1];
        const span =
          direction === 'horizontal' ? last.x + last.w - first.x : last.y + last.h - first.y;
        const sizes = rects.reduce(
          (acc, r) => acc + (direction === 'horizontal' ? r.w : r.h),
          0,
        );
        const gap = (span - sizes) / (rects.length - 1);
        const delta = new Map<string, number>();
        let cursor = direction === 'horizontal' ? first.x : first.y;
        for (const r of rects) {
          delta.set(r.id, cursor - (direction === 'horizontal' ? r.x : r.y));
          cursor += (direction === 'horizontal' ? r.w : r.h) + gap;
        }
        const nodes = graph.nodes.map((n) => {
          const d = delta.get(n.id);
          if (d === undefined || d === 0) return n;
          return {
            ...n,
            position:
              direction === 'horizontal'
                ? { x: n.position.x + d, y: n.position.y }
                : { x: n.position.x, y: n.position.y + d },
          };
        });
        return { nodes };
      });
    },

    groupSelection: () => {
      const ids = get().selectedNodeIds;
      if (ids.length < 2) return;
      let newGroupId: string | null = null;
      mutateActiveGraph((graph) => {
        const idSet = new Set(ids);
        const members = graph.nodes.filter(
          (n) =>
            idSet.has(n.id) &&
            !(n.parentId && idSet.has(n.parentId)) &&
            !n.data.locked &&
            String(n.data.style?.shape) !== 'tableCell',
        );
        if (members.length < 2) return {};
        const rects = members.map((n) => {
          const abs = getAbsolutePosition(graph.nodes, n.id);
          const { w, h } = nodeSize(n);
          return { id: n.id, x: abs.x, y: abs.y, w, h };
        });
        const pad = 24;
        const minX = Math.min(...rects.map((r) => r.x)) - pad;
        const minY = Math.min(...rects.map((r) => r.y)) - pad;
        const maxX = Math.max(...rects.map((r) => r.x + r.w)) + pad;
        const maxY = Math.max(...rects.map((r) => r.y + r.h)) + pad;
        const groupShape = getShape('group');
        const group: MindNode = {
          id: genId('nod'),
          type: 'cell',
          position: { x: minX, y: minY },
          width: maxX - minX,
          height: maxY - minY,
          data: {
            label: '',
            style: { ...groupShape.defaultStyle, shape: 'group' },
          },
        };
        newGroupId = group.id;
        const memberIds = new Set(members.map((m) => m.id));
        const nodes = [
          ...graph.nodes.map((n) => {
            if (!memberIds.has(n.id)) return n;
            const abs = getAbsolutePosition(graph.nodes, n.id);
            return {
              ...n,
              parentId: group.id,
              extent: 'parent' as const,
              position: { x: abs.x - minX, y: abs.y - minY },
            };
          }),
          group,
        ];
        return { nodes };
      });
      if (newGroupId) setSelectionFlags([newGroupId], []);
    },

    ungroupSelection: () => {
      const ids = get().selectedNodeIds;
      const graph = get().graphs[get().activeGraphId ?? ''];
      if (!graph || ids.length === 0) return;
      const groups = graph.nodes.filter(
        (n) =>
          ids.includes(n.id) &&
          n.data.style?.container === true &&
          String(n.data.style?.shape) === 'group' &&
          !n.data.locked,
      );
      if (groups.length === 0) return;
      const removeIds = new Set(groups.map((g) => g.id));
      const childIds = graph.nodes
        .filter((n) => n.parentId && removeIds.has(n.parentId))
        .map((n) => n.id);
      mutateActiveGraph((g) => {
        let nodes = g.nodes.map((n) => {
          if (!n.parentId || !removeIds.has(n.parentId)) return n;
          const abs = getAbsolutePosition(g.nodes, n.id);
          const { parentId: _p, extent: _e, ...rest } = n;
          void _p;
          void _e;
          return { ...rest, position: abs } as MindNode;
        });
        nodes = nodes.filter((n) => !removeIds.has(n.id));
        const edges = g.edges.filter(
          (e) => !removeIds.has(e.source) && !removeIds.has(e.target),
        );
        return { nodes, edges };
      });
      setSelectionFlags(childIds, []);
    },

    duplicateNodes: (nodeIds, opts) => {
      const graph = get().graphs[get().activeGraphId ?? ''];
      if (!graph || nodeIds.length === 0) return [];
      const collected = collectCells(graph.nodes, graph.edges, nodeIds);
      if (collected.cells.length === 0) return [];
      const { cells, idMap } = remapCells(collected, {
        sameAtlas: true,
        offset: opts?.offset ?? { x: 16, y: 16 },
      });
      mutateActiveGraph((g) => ({
        cells: [...(g.cells ?? rfToCells(g.nodes, g.edges)), ...cells],
      }));
      const newIds = nodeIds
        .map((id) => idMap.get(id))
        .filter((id): id is string => Boolean(id));
      if (opts?.select) setSelectionFlags(newIds, []);
      return newIds;
    },

    nudgeSelection: (dx, dy) => {
      const ids = get().selectedNodeIds;
      if (ids.length === 0) return;
      mutateActiveGraph((graph) => {
        const idSet = new Set(ids);
        let changed = false;
        const nodes = graph.nodes.map((n) => {
          if (!idSet.has(n.id)) return n;
          if (n.data.locked || n.data.style?.movable === false) return n;
          if (String(n.data.style?.shape) === 'tableCell') return n;
          // 父节点也被选中时随父移动，避免二次位移
          if (n.parentId && idSet.has(n.parentId)) return n;
          changed = true;
          return { ...n, position: { x: n.position.x + dx, y: n.position.y + dy } };
        });
        return changed ? { nodes } : {};
      });
    },

    deleteSelection: () => {
      const { selectedNodeIds, selectedEdgeIds } = get();
      if (selectedNodeIds.length === 0 && selectedEdgeIds.length === 0) return;
      removeCells(selectedNodeIds, selectedEdgeIds);
    },

    copySelection: () => {
      const { graphs, activeGraphId, atlas, selectedNodeIds } = get();
      const graph = activeGraphId ? graphs[activeGraphId] : null;
      if (!graph || !atlas || selectedNodeIds.length === 0) return;
      const { nodes, edges, cells } = collectCells(graph.nodes, graph.edges, selectedNodeIds);
      if (cells.length === 0) return;
      const payload: CellClipboardPayload = {
        kind: 'struct-mind/cells',
        version: 2,
        atlasId: atlas.id,
        graphId: graph.id,
        cells,
        // 兼容旧读端
        nodes,
        edges,
      };
      void writeCellClipboard(payload);
      const vCount = cells.filter((c) => !c.edge).length;
      showNotice(`已复制 ${vCount} 个节点`);
    },

    cutSelection: () => {
      const { selectedNodeIds, selectedEdgeIds } = get();
      if (selectedNodeIds.length === 0) return;
      get().copySelection();
      removeCells(selectedNodeIds, selectedEdgeIds);
    },

    pasteClipboard: (at) => {
      void (async () => {
        const payload = await readCellClipboard();
        const { graphs, activeGraphId, atlas, mode } = get();
        const graph = activeGraphId ? graphs[activeGraphId] : null;
        if (!payload || !graph || !atlas || mode !== 'edit') return;
        const sameAtlas = payload.atlasId === atlas.id;
        const { cells, clearedRefs } = remapCells(
          {
            cells: payload.cells,
            nodes: payload.nodes ?? [],
            edges: payload.edges ?? [],
          },
          {
            sameAtlas,
            offset:
              payload.graphId === graph.id && !at ? { x: 16, y: 16 } : { x: 0, y: 0 },
            at,
          },
        );
        if (cells.length === 0) return;
        mutateActiveGraph((g) => ({
          cells: [...(g.cells ?? rfToCells(g.nodes, g.edges)), ...cells],
        }));
        const topIds = cells.filter((c) => !c.edge && !c.parent).map((c) => c.id);
        setSelectionFlags(topIds, []);
        if (clearedRefs > 0) {
          showNotice(`跨图集粘贴：已清除 ${clearedRefs} 个内部指向/子图入口`);
        }
      })();
    },

    copyCellStyle: (cellId) => {
      const graph = get().graphs[get().activeGraphId ?? ''];
      const cell = graph?.cells?.find((c) => c.id === cellId);
      if (!cell) {
        const node = graph?.nodes.find((n) => n.id === cellId);
        const edge = graph?.edges.find((e) => e.id === cellId);
        const style = node?.data.style ?? edge?.data?.style;
        if (!style) return;
        setStyleClipboard(style);
        showNotice('已复制格式');
        return;
      }
      setStyleClipboard(cell.style ?? {});
      showNotice('已复制格式');
    },

    copyNodeStyle: (nodeId) => get().copyCellStyle(nodeId),

    pasteCellStyle: (cellIds) => {
      if (cellIds.length === 0) return;
      const raw = getStyleClipboardPatch();
      if (!raw) {
        showNotice('格式刷为空：先复制格式');
        return;
      }
      const graph = get().graphs[get().activeGraphId ?? ''];
      if (!graph?.cells) {
        get().updateCellStyle(cellIds, raw);
        return;
      }
      const byId = new Map(graph.cells.map((c) => [c.id, c]));
      const vertexIds: string[] = [];
      const edgeIds: string[] = [];
      for (const id of cellIds) {
        const c = byId.get(id);
        if (!c) continue;
        if (c.edge) edgeIds.push(id);
        else vertexIds.push(id);
      }
      if (vertexIds.length) {
        get().updateCellStyle(vertexIds, filterStylePatchForKind(raw, 'vertex'));
      }
      if (edgeIds.length) {
        get().updateCellStyle(edgeIds, filterStylePatchForKind(raw, 'edge'));
      }
      // 兼容：id 不在 cells 时按节点处理
      const known = new Set([...vertexIds, ...edgeIds]);
      const orphan = cellIds.filter((id) => !known.has(id));
      if (orphan.length) get().updateCellStyle(orphan, filterStylePatchForKind(raw, 'vertex'));
    },

    pasteNodeStyle: (nodeIds) => get().pasteCellStyle(nodeIds),

    quickAddLinkedNode: (sourceId, direction) => {
      const graph = get().graphs[get().activeGraphId ?? ''];
      if (!graph) return;
      const source = graph.nodes.find((n) => n.id === sourceId);
      if (!source || source.data.locked) return;
      const abs = getAbsolutePosition(graph.nodes, sourceId);
      const { w, h } = nodeSize(source);
      const gap = 60;
      const pos: XYPosition =
        direction === 'n'
          ? { x: abs.x, y: abs.y - gap - h }
          : direction === 's'
            ? { x: abs.x, y: abs.y + h + gap }
            : direction === 'e'
              ? { x: abs.x + w + gap, y: abs.y }
              : { x: abs.x - gap - w, y: abs.y };
      const center = { x: pos.x + w / 2, y: pos.y + h / 2 };

      const sideFloat: Record<ArrowDirection, EdgeFloatPoint> = {
        n: { x: 0.5, y: 0 },
        e: { x: 1, y: 0.5 },
        s: { x: 0.5, y: 1 },
        w: { x: 0, y: 0.5 },
      };
      const opposite: Record<ArrowDirection, EdgeFloatPoint> = {
        n: { x: 0.5, y: 1 },
        e: { x: 0, y: 0.5 },
        s: { x: 0.5, y: 0 },
        w: { x: 1, y: 0.5 },
      };

      // 目标位置已被占据：只连线，不建节点
      const hit = graph.nodes.find((n) => {
        if (n.id === sourceId) return false;
        if (n.data.style?.connectable === false) return false;
        const nAbs = getAbsolutePosition(graph.nodes, n.id);
        const s = nodeSize(n);
        return (
          center.x >= nAbs.x &&
          center.x <= nAbs.x + s.w &&
          center.y >= nAbs.y &&
          center.y <= nAbs.y + s.h
        );
      });
      if (hit) {
        get().connectFloating({
          source: sourceId,
          target: hit.id,
          sourceFloat: sideFloat[direction],
          targetFloat: floatOnPerimeter(graph.nodes, hit, {
            x: abs.x + w / 2,
            y: abs.y + h / 2,
          }),
        });
        return;
      }

      const container = findDropContainer(graph.nodes, center, sourceId);
      const newId = genId('nod');
      const newNode: MindNode = {
        id: newId,
        type: 'cell',
        position: container
          ? absoluteToRelative(graph.nodes, container.id, pos)
          : pos,
        ...(container ? { parentId: container.id, extent: 'parent' as const } : {}),
        width: w,
        height: h,
        data: { label: '', style: { ...source.data.style } },
      };
      const edge: MindEdge = {
        id: genId('edg'),
        type: 'mind',
        source: sourceId,
        target: newId,
        data: {
          style: { ...DEFAULT_EDGE_STYLE },
          sourceFloat: sideFloat[direction],
          targetFloat: opposite[direction],
        },
      };
      mutateActiveGraph((g) => ({
        nodes: [...g.nodes, newNode],
        edges: addEdge(edge, g.edges),
      }));
      setSelectionFlags([newId], []);
      set({ labelEditNodeId: newId });
    },

    createConnectedNode: ({ sourceId, sourceHandle, position, template }) => {
      const graph = get().graphs[get().activeGraphId ?? ''];
      if (!graph) return;
      const source = graph.nodes.find((n) => n.id === sourceId);
      if (!source) return;
      const shape = getShape(template.shape);
      const size = template.defaultSize ?? shape.defaultSize;
      const topLeft = { x: position.x - size.w / 2, y: position.y - size.h / 2 };
      const container = findDropContainer(graph.nodes, position, sourceId);
      const created = createNodesFromTemplate(
        template,
        container ? absoluteToRelative(graph.nodes, container.id, topLeft) : topLeft,
        container?.id,
      );
      if (created.length === 0) return;
      const newId = created[0].id;

      const srcAbs = getAbsolutePosition(graph.nodes, sourceId);
      const srcSize = nodeSize(source);
      const srcCenter = { x: srcAbs.x + srcSize.w / 2, y: srcAbs.y + srcSize.h / 2 };
      const nextNodes = [...graph.nodes, ...created];
      const norm = normalizeSourceHandle(graph.nodes, sourceId, sourceHandle);

      const data: MindEdgeData = { style: { ...DEFAULT_EDGE_STYLE } };
      if (!norm.handleId) {
        data.sourceFloat =
          norm.float ?? floatOnPerimeter(graph.nodes, source, position);
      }
      data.targetFloat = floatOnPerimeter(nextNodes, created[0], srcCenter);

      const edge: MindEdge = {
        id: genId('edg'),
        type: 'mind',
        source: sourceId,
        target: newId,
        sourceHandle: norm.handleId ?? undefined,
        data,
      };
      mutateActiveGraph((g) => ({
        nodes: [...g.nodes, ...created],
        edges: addEdge(edge, g.edges),
      }));
      setSelectionFlags([newId], []);
      set({ labelEditNodeId: newId });
    },

    setViewport: (viewport) => mutateActiveGraph(() => ({ viewport }), false),
  };
});

/** 由 parentGraphId 链推导当前图的路径（根图在前），用于面包屑 */
export function getGraphPath(graphs: Record<string, Graph>, graphId: string): Graph[] {
  const path: Graph[] = [];
  const visited = new Set<string>();
  let current: Graph | undefined = graphs[graphId];
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    path.unshift(current);
    current = current.parentGraphId ? graphs[current.parentGraphId] : undefined;
  }
  return path;
}

/** 收集某图目录树下的全部子孙图 id */
export function getDescendantIds(graphs: Record<string, Graph>, graphId: string): string[] {
  const result: string[] = [];
  const visited = new Set<string>([graphId]);
  const queue = [graphId];
  while (queue.length > 0) {
    const parent = queue.shift()!;
    for (const graph of Object.values(graphs)) {
      if (graph.parentGraphId === parent && !visited.has(graph.id)) {
        visited.add(graph.id);
        result.push(graph.id);
        queue.push(graph.id);
      }
    }
  }
  return result;
}

/** 图目录树节点（文件夹语义），由 parentGraphId 推导 */
export interface GraphTreeNode {
  graph: Graph;
  children: GraphTreeNode[];
}

/** 构建某根图的目录树（带环防御），子图按创建时间排序 */
export function buildGraphTree(
  graphs: Record<string, Graph>,
  rootId: string,
): GraphTreeNode | null {
  const root = graphs[rootId];
  if (!root) return null;
  const byParent = new Map<string, Graph[]>();
  for (const graph of Object.values(graphs)) {
    if (!graph.parentGraphId) continue;
    const list = byParent.get(graph.parentGraphId) ?? [];
    list.push(graph);
    byParent.set(graph.parentGraphId, list);
  }
  const visited = new Set<string>();
  function build(graph: Graph): GraphTreeNode {
    visited.add(graph.id);
    const children = (byParent.get(graph.id) ?? [])
      .filter((g) => !visited.has(g.id))
      .sort((a, b) => a.createdAt - b.createdAt)
      .map(build);
    return { graph, children };
  }
  return build(root);
}
