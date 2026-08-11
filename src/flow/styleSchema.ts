import type { MindCell, StyleDict } from '../types';

/** 选中集合相对 styleSchema 的种类 */
export type StyleSelectionKind = 'vertex' | 'edge' | 'mixed';

export type StyleAppliesTo = 'vertex' | 'edge' | 'both';

export type StyleFieldGroup =
  | 'appearance'
  | 'stroke'
  | 'text'
  | 'edgeRouting'
  | 'capability'
  | 'transform';

export interface StyleFieldDef {
  key: string;
  label: string;
  appliesTo: StyleAppliesTo;
  group: StyleFieldGroup;
  /** 面板提示：同一 key 在 vertex/edge 语义不同时使用 */
  edgeLabel?: string;
}

/** 面板已编辑的 style key 声明表（未知 key 仍保留在 StyleDict，不驱动面板） */
export const STYLE_SCHEMA: StyleFieldDef[] = [
  // appearance (vertex)
  { key: 'arcSize', label: '圆角', appliesTo: 'vertex', group: 'appearance' },
  { key: 'fillColor', label: '填充', appliesTo: 'vertex', group: 'appearance' },
  { key: 'gradient', label: '渐变', appliesTo: 'vertex', group: 'appearance' },
  { key: 'gradientColor', label: '渐变色', appliesTo: 'vertex', group: 'appearance' },
  { key: 'gradientDirection', label: '渐变方向', appliesTo: 'vertex', group: 'appearance' },
  { key: 'shadow', label: '阴影', appliesTo: 'vertex', group: 'appearance' },
  { key: 'opacity', label: '透明度', appliesTo: 'both', group: 'appearance' },

  // stroke (both)
  { key: 'strokeColor', label: '描边颜色', appliesTo: 'both', group: 'stroke' },
  { key: 'strokeWidth', label: '线宽', appliesTo: 'both', group: 'stroke' },
  { key: 'strokeStyle', label: '线型', appliesTo: 'both', group: 'stroke' },
  { key: 'dashed', label: '虚线', appliesTo: 'both', group: 'stroke' },
  { key: 'dashPattern', label: '虚线图案', appliesTo: 'both', group: 'stroke' },

  // text (both — 边标签也用)
  { key: 'fontFamily', label: '字体', appliesTo: 'both', group: 'text' },
  { key: 'fontSize', label: '字号', appliesTo: 'both', group: 'text' },
  { key: 'bold', label: '粗体', appliesTo: 'both', group: 'text' },
  { key: 'italic', label: '斜体', appliesTo: 'both', group: 'text' },
  { key: 'underline', label: '下划线', appliesTo: 'both', group: 'text' },
  { key: 'align', label: '水平对齐', appliesTo: 'vertex', group: 'text' },
  { key: 'verticalAlign', label: '垂直对齐', appliesTo: 'vertex', group: 'text' },
  { key: 'whiteSpace', label: '换行', appliesTo: 'vertex', group: 'text' },
  { key: 'textDirection', label: '文字方向', appliesTo: 'vertex', group: 'text' },
  { key: 'textReverse', label: '反向', appliesTo: 'vertex', group: 'text' },
  { key: 'fontColor', label: '文字颜色', appliesTo: 'both', group: 'text' },
  { key: 'labelBackgroundColor', label: '标签背景', appliesTo: 'both', group: 'text' },
  { key: 'labelBorderColor', label: '标签边框', appliesTo: 'vertex', group: 'text' },
  { key: 'spacingTop', label: '上间距', appliesTo: 'vertex', group: 'text' },
  { key: 'spacingRight', label: '右间距', appliesTo: 'vertex', group: 'text' },
  { key: 'spacingBottom', label: '下间距', appliesTo: 'vertex', group: 'text' },
  { key: 'spacingLeft', label: '左间距', appliesTo: 'vertex', group: 'text' },

  // edge routing
  { key: 'edgeStyle', label: '折角', appliesTo: 'edge', group: 'edgeRouting' },
  { key: 'startArrow', label: '线始端', appliesTo: 'edge', group: 'edgeRouting' },
  { key: 'endArrow', label: '线末端', appliesTo: 'edge', group: 'edgeRouting' },
  {
    key: 'startSize',
    label: '标题栏高度',
    edgeLabel: '线始端大小',
    appliesTo: 'both',
    group: 'edgeRouting',
  },
  { key: 'endSize', label: '线末端大小', appliesTo: 'edge', group: 'edgeRouting' },
  { key: 'startSpacing', label: '线始端间距', appliesTo: 'edge', group: 'edgeRouting' },
  { key: 'endSpacing', label: '线末端间距', appliesTo: 'edge', group: 'edgeRouting' },

  // capability (vertex)
  { key: 'connectable', label: '可连接', appliesTo: 'vertex', group: 'capability' },
  { key: 'container', label: '容器', appliesTo: 'vertex', group: 'capability' },
  { key: 'childLayout', label: '子节点排布', appliesTo: 'vertex', group: 'capability' },
  { key: 'resizeParent', label: '随子扩展', appliesTo: 'vertex', group: 'capability' },
  { key: 'aspect', label: '锁定比例', appliesTo: 'vertex', group: 'transform' },
  { key: 'resizable', label: '可缩放', appliesTo: 'vertex', group: 'transform' },
  { key: 'movable', label: '可移动', appliesTo: 'vertex', group: 'transform' },
  { key: 'rotation', label: '旋转', appliesTo: 'vertex', group: 'transform' },
  { key: 'flipH', label: '水平翻转', appliesTo: 'vertex', group: 'transform' },
  { key: 'flipV', label: '垂直翻转', appliesTo: 'vertex', group: 'transform' },
];

const SCHEMA_BY_KEY = new Map(STYLE_SCHEMA.map((f) => [f.key, f]));

export function fieldApplies(field: StyleFieldDef, kind: StyleSelectionKind): boolean {
  if (kind === 'mixed') return field.appliesTo === 'both';
  if (kind === 'vertex') return field.appliesTo === 'vertex' || field.appliesTo === 'both';
  return field.appliesTo === 'edge' || field.appliesTo === 'both';
}

/** 按选中种类过滤可编辑字段 */
export function fieldsFor(
  kind: StyleSelectionKind,
  group?: StyleFieldGroup,
): StyleFieldDef[] {
  return STYLE_SCHEMA.filter(
    (f) => fieldApplies(f, kind) && (group === undefined || f.group === group),
  );
}

/** 格式刷粘贴：按目标种类过滤 schema 允许的 key（再叠加几何排除） */
export function filterStylePatchForKind(
  patch: StyleDict,
  kind: 'vertex' | 'edge',
): StyleDict {
  const out: StyleDict = {};
  for (const [k, v] of Object.entries(patch)) {
    const def = SCHEMA_BY_KEY.get(k);
    if (!def) {
      // 未知 key：vertex 可粘贴；edge 仅粘贴 both/edge
      if (kind === 'vertex') out[k] = v;
      continue;
    }
    if (kind === 'vertex' && (def.appliesTo === 'vertex' || def.appliesTo === 'both')) {
      out[k] = v;
    } else if (kind === 'edge' && (def.appliesTo === 'edge' || def.appliesTo === 'both')) {
      out[k] = v;
    }
  }
  return out;
}

export type MixedValue = string | number | boolean | undefined;

export type IntersectResult = Record<string, MixedValue | 'mixed'>;

/** 多选求交：值不一致为 'mixed' */
export function intersectValues(
  cells: MindCell[],
  keys: string[],
): IntersectResult {
  const out: IntersectResult = {};
  if (cells.length === 0) return out;
  for (const key of keys) {
    const first = cells[0].style[key];
    let mixed = false;
    for (let i = 1; i < cells.length; i++) {
      if (cells[i].style[key] !== first) {
        mixed = true;
        break;
      }
    }
    out[key] = mixed ? 'mixed' : first;
  }
  return out;
}

/** 从选中 id 列表在 cells 中解析种类与 cell 列表 */
export function resolveSelectionCells(
  cells: MindCell[] | undefined,
  nodeIds: string[],
  edgeIds: string[],
): { kind: StyleSelectionKind | null; cells: MindCell[]; ids: string[] } {
  if (!cells?.length) return { kind: null, cells: [], ids: [] };
  const idSet = new Set([...nodeIds, ...edgeIds]);
  if (idSet.size === 0) return { kind: null, cells: [], ids: [] };
  const selected = cells.filter((c) => idSet.has(c.id));
  if (selected.length === 0) return { kind: null, cells: [], ids: [] };
  const hasV = selected.some((c) => !c.edge);
  const hasE = selected.some((c) => c.edge);
  const kind: StyleSelectionKind = hasV && hasE ? 'mixed' : hasE ? 'edge' : 'vertex';
  return { kind, cells: selected, ids: selected.map((c) => c.id) };
}

export function fieldLabel(def: StyleFieldDef, kind: StyleSelectionKind): string {
  if (kind === 'edge' && def.edgeLabel) return def.edgeLabel;
  return def.label;
}
