# 体验打磨：接近 draw.io 原生手感

> 承接 `doc-plan/06-nodes.md`（节点体系设计）。该文档解决「画什么」——形状、端口、连线、容器的结构性能力；本文解决「怎么画得顺手」——对照 draw.io 原生编辑手感做差距分析，给出分期实施方案。
>
> 结论先行：**当前差距不在形状渲染，而在编辑器基础设施。** 形状库、浮动连接、航点这些「画得出来」的能力已经齐了；缺的是撤销、吸附、复制粘贴、右键菜单这些「画得顺手」的能力。draw.io 的「原生感」正是由后者构成的。

---

## 1. 现状盘点

### 1.1 已落地的结构性能力

对照 `06-nodes.md` 的分期表，一、二期的主体已实现：

| 领域 | 已实现 |
| ---- | ------ |
| 形状 | 14 种（rect / roundRect / ellipse / circle / diamond / triangle / parallelogram / step / cylinder / callout / table / tableCell / group / swimlane），注册表驱动（`src/flow/shapes/`） |
| 端口 | 固定端口 hover 钉点（`FOUR_WAY` / `CIRCLE_8` 等预设 + 参数化动态端口）；浮动连接全域 Handle（`__float` 环形热区） |
| perimeter | rectangle / ellipse / rhombus 三种落点算法，旋转感知 |
| 连线 | 自定义 `mind` edge：直角（sharp）/ 圆角 / 曲线三种路由；航点插入与拖拽；七种箭头；起止留白；端点改挂 |
| 连接交互 | 预览线吸附轮廓（`connectionRadius: 64`）、近端口 16px 内写入真实 handle、`SnapConnectionLine` 预览 |
| 节点交互 | NodeResizer（比例锁定）、橙色参数柄（arcSize / skew / startSize / callout 尾巴）、旋转与翻转、双击行内编辑标签 |
| 容器 | group / swimlane / table 容器化，拖入重挂（`findDropContainer` + `reparentNode`），树布局 |
| 面板 | 形状库（注册表驱动）、格式面板、文本面板、边格式面板 |

### 1.2 缺失矩阵：draw.io 基础编辑能力对照

| # | 能力 | draw.io | 本项目现状 | 判定 |
| - | ---- | ------- | ---------- | ---- |
| 1 | 撤销 / 重做 | 全量支持，任何误操作可回退 | **无任何历史栈** | 缺失 |
| 2 | 复制 / 粘贴 / 原地复制 | Cmd+C/V/D、Alt 拖拽副本 | 无 | 缺失 |
| 3 | 多选编辑 | 批量样式、对齐分布、编组 | store 仅 `selectedNodeId` 单选；RF 框选后面板只认一个 | 缺失 |
| 4 | 对齐参考线 | 拖拽时红/蓝色 helper line + 吸附 | 无，节点摆不齐只能目测 | 缺失 |
| 5 | 快捷键体系 | 覆盖全部高频操作 | 仅 Delete/Backspace 删除、Cmd+S 保存 | 缺失 |
| 6 | 右键菜单 | 节点/边/画布三套上下文 | 无 | 缺失 |
| 7 | hover 方向箭头 | 悬停节点四向蓝箭头，点击/拖出即建连接节点 | 无 | 缺失 |
| 8 | 拖线到空白建节点 | 松手弹形状选择器 | `onConnectEnd` 未命中节点即丢弃 | 缺失 |
| 9 | 边标签 | 双击边就地编辑 | 仅展示 `data.label`，无编辑入口 | 部分 |
| 10 | 行内编辑 | 双击节点/边 | 节点已支持 | 部分 |
| 11 | 网格吸附 | 可开关 | 背景点阵纯视觉，`snapToGrid` 未启用 | 缺失 |
| 12 | MiniMap / 全览 | Outline 面板 | 无 | 缺失 |
| 13 | 正交避障 / 跳线 | 支持 | 简单中点正交，无避障 | 缺失（拟不追） |

前 5 项是「原生感」的决定性因素：**用户对编辑器手感的判断，几乎完全来自误操作能否撤销、节点能否摆齐、高频操作有没有快捷键。** 这三件事不解决，形状画得再像 draw.io 也是「中等体验」。

### 1.3 分层结构

```mermaid
flowchart TB
  subgraph t1 [T1 编辑基础设施 - 决定性差距]
    Undo[撤销重做] --- Clip[剪贴板体系] --- Multi[多选打通] --- Keys[快捷键]
  end
  subgraph t2 [T2 画布手感 - 辨识度最高]
    Guides[对齐参考线吸附] --- Menu[右键菜单] --- Select[框选与选中反馈]
  end
  subgraph t3 [T3 连线与创建增效]
    Arrows[hover方向箭头] --- DropNew[拖线建节点] --- ELabel[边标签编辑]
  end
  subgraph t4 [T4 渲染保真收尾]
    Perim[真实perimeter] --- Auto[autosize] --- Map[MiniMap]
  end
  t1 --> t2 --> t3 --> t4
```

T1 是其余各层的地基：右键菜单里一半菜单项（复制/粘贴/批量样式）依赖剪贴板与多选；hover 箭头建节点、对齐吸附产生的误操作都依赖撤销兜底。**顺序不能倒。**

---

## 2. T1 编辑基础设施

### 2.1 撤销 / 重做

#### 取向：图级快照栈，不做 command 模式

两条路线：

| 维度 | 快照栈（采用） | command 模式 |
| ---- | ------------- | ------------ |
| 实现 | 每次变更前存 `{ nodes, edges }` 引用 | 每个操作写 do/undo 两份逻辑 |
| 正确性 | 天然完备，回退即换引用 | 每个新操作都可能漏写 undo |
| 内存 | 结构共享下每条记录只多持有变更路径 | 最省 |
| 协同编辑 | 不友好（整图覆盖） | 友好 |

采用快照栈。理由：store 的变更全部收口在 `mutateActiveGraph`（`src/stores/workspaceStore.ts`），在这一个函数上加拦截就覆盖了全部节点/边变更，不存在漏网操作；`nodes` / `edges` 数组在 zustand 下本就按不可变方式更新，未变更的节点对象引用共享，快照的实际内存开销是数组本身而非深拷贝。协同编辑目前不在路线图上（`07-graph-api.md` 用 `rev` 乐观锁），不为它预付 command 模式的复杂度。

#### 数据结构

```ts
interface HistoryEntry {
  graphId: string;
  nodes: MindNode[];   // 变更前的引用快照
  edges: MindEdge[];
}

interface HistorySlice {
  undoStack: HistoryEntry[];   // 上限 100，超出丢最旧
  redoStack: HistoryEntry[];   // 任何新变更清空
  /** 归并批次标记：同一 batchId 的连续变更只在首次入栈 */
  historyBatch: string | null;
}
```

- **按图隔离**：条目带 `graphId`，undo 只作用于 `activeGraphId` 匹配的条目；切图不清栈，切回来还能撤。
- **归并**：一次拖拽产生几十次 `onNodesChange`（position 连续更新），必须归并为一条记录。做法是「批次括号」——`onNodeDragStart` / `NodeResizer` 的 `onResizeStart` / 航点 `pointerdown` 时调 `beginHistoryBatch()`，结束时 `endHistoryBatch()`；批次内 `mutateActiveGraph` 只在第一次变更入栈。行内编辑标签同理，提交时一条。
- **选中态不入栈**：`selectedNodeId` 等 UI 态不参与快照，undo 后若选中节点已不存在则清空选中。
- **草稿联动**：undo/redo 本身也是变更，走 `mutateActiveGraph` 的 touch 逻辑标脏，随防抖草稿与显式保存一起持久化，不需要额外处理。

#### 拦截点

```ts
function mutateActiveGraph(mutate, touch = true) {
  const graph = current();
  if (touch && !inSameBatch()) {
    pushUndo({ graphId: graph.id, nodes: graph.nodes, edges: graph.edges });
    clearRedo();
  }
  // ...现有逻辑不变
}
```

`touch = false` 的调用（视口、加载回填）天然不入栈，语义正好对齐——**会标脏的变更才值得撤销**。

### 2.2 剪贴板体系

落实 `06-nodes.md` §8.6 的设计，本文补充实现细节：

- **载荷**：`ClipboardPayload = { kind: 'mind-cells', atlasId, graphId, nodes: MindNode[], edges: MindEdge[] }`。选区内两端都被选中的边一并带走；容器被选中时子节点级联带走（即使子节点未显式选中）。
- **写入**：优先 `navigator.clipboard.write` 双格式——`text/plain` 放 `JSON.stringify(payload)`（跨标签页可用），应用内存一份内存副本兜底（clipboard 权限被拒时降级）。
- **粘贴**：解析失败或 `kind` 不符则忽略。id 全部重生成，选区内部边的两端重映射；`ref` / `subgraphId` 按 §6.6 规则处理（同图集保留、跨图集清空并 toast）。位置策略：粘贴到鼠标位置（右键菜单粘贴）或原位置偏移 16px（快捷键粘贴）。
- **原地复制**（Cmd+D）：等价复制+粘贴但不经剪贴板，偏移 16px，新副本成为选中集。
- **Alt 拖拽副本**：`onNodeDragStart` 检测 `altKey`，先在原位克隆选中集（一个 history 批次内），随后拖动的是新副本——与 draw.io 行为一致。
- **格式刷**（Cmd+Alt+C/V）：复制当前节点 `style` 字典到内存槽位，粘贴时写入目标选中集，排除 `shape` 与几何参数 key（`startSize` / `base1` 等），只带外观类 key。

### 2.3 多选打通

现状是两套选中并存：React Flow 自己维护 `node.selected`（框选/多击可多选），store 只有单个 `selectedNodeId` / `selectedEdgeId`（`src/stores/workspaceStore.ts` 103–105 行），面板、删除确认、指向跳转全部只认后者。框选三个节点，格式面板只显示最后一个——这是当前多选「看起来能用、实际不能用」的根源。

#### 改造

```ts
// 替换
selectedNodeId: string | null;
selectedEdgeId: string | null;
// 为
selectedNodeIds: string[];
selectedEdgeIds: string[];
```

- **同步源**：`onNodesChange` / `onEdgesChange` 里的 select 变更是唯一写入口，RF 的选中态与 store 集合始终一致；点画布空白清空。
- **兼容读法**：现有单选消费方（详情面板、指向跳转、双击进图）读 `selectedNodeIds.length === 1` 时的唯一元素；多选时详情面板显示「已选 N 个节点」+ 批量操作区。
- **格式面板批量写**：`updateNodeStyle` 已按 nodeId 写入，扩展为 `updateNodesStyle(nodeIds, patch)`；面板取值时对选中集逐 key 比对，不一致的字段显示「混合」占位（placeholder，不显示任何具体值），用户一旦修改即批量覆盖——这是 draw.io 格式面板的标准行为。
- **多选配套操作**（右键菜单与快捷键复用同一批 store action）：
  - `alignNodes(ids, 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom')`——以选区包围盒为基准。
  - `distributeNodes(ids, 'horizontal' | 'vertical')`——首尾不动，中间等距。
  - `groupNodes(ids)`——创建 `group` 容器包裹选中集（复用现有容器机制），`ungroupNodes` 解散。
- **Shift 点选**：RF 默认 Cmd/Ctrl 多击，draw.io 用户习惯 Shift；两个修饰键都接受（`multiSelectionKeyCode={['Shift', 'Meta', 'Control']}`）。

### 2.4 快捷键体系

现状快捷键散在两处：`deleteKeyCode`（`CanvasArea.tsx` 314 行）与 `WorkspacePage` 的 Cmd+S 监听。继续散写会重复处理「焦点在输入框时跳过」「浏览模式禁用」这些前置判断。

新增 `src/hooks/useCanvasKeymap.ts`，集中声明：

| 快捷键 | 行为 | 依赖 |
| ------ | ---- | ---- |
| `Cmd/Ctrl + Z` / `+ Shift + Z` | 撤销 / 重做 | 2.1 |
| `Cmd/Ctrl + C / X / V` | 复制 / 剪切 / 粘贴 | 2.2 |
| `Cmd/Ctrl + D` | 原地复制 | 2.2 |
| `Cmd/Ctrl + Alt + C / V` | 复制格式 / 粘贴格式 | 2.2 |
| `Cmd/Ctrl + A` | 全选当前图节点与边 | 2.3 |
| `Cmd/Ctrl + G` / `+ Shift + G` | 编组 / 解组 | 2.3 |
| 方向键 / `Shift` + 方向键 | 微移 1px / 10px（一个 history 批次） | 2.1 / 2.3 |
| `F2` / `Enter` | 编辑选中节点标签（单选时） | 已有行内编辑 |
| `Escape` | 取消选中 / 退出编辑 | — |
| `Delete` / `Backspace` | 删除选中集 | 已有 |
| `Cmd/Ctrl + S` | 保存（迁入，维持现状） | 已有 |

统一前置判断：`mode === 'edit'`、事件目标不是 `input/textarea/contenteditable`、无弹窗打开。React Flow 自带的 `selectionKeyCode` / `multiSelectionKeyCode` / `deleteKeyCode` 继续用 RF 的，其余全部走这个 hook，`WorkspacePage` 的散装监听迁入。

---

## 3. T2 画布手感

### 3.1 对齐参考线与吸附

draw.io 辨识度最高的交互：拖拽时与邻近节点的边缘/中线对齐会出现参考线并轻微吸附。React Flow 无内置，自研，这是 T2 唯一有算法量的项。

#### 算法（`src/flow/alignmentGuides.ts`，纯函数）

```ts
export interface GuideResult {
  /** 吸附修正量，加到拖拽位置上 */
  dx: number; dy: number;
  /** 需要渲染的参考线（画布坐标） */
  lines: { orientation: 'h' | 'v'; at: number; from: number; to: number }[];
}

export function computeGuides(
  moving: Rect,            // 拖拽中的选区包围盒
  others: Rect[],          // 其余可见节点包围盒（同容器优先，含容器本身）
  threshold: number,       // 吸附阈值（画布坐标，按 zoom 换算自 8 屏幕像素）
): GuideResult;
```

- 候选线：每个参照节点贡献 x 方向三条（左、中、右）与 y 方向三条（上、中、下）；moving 的三条分别与之比对，取距离最小且 ≤ threshold 的一条吸附，x / y 独立。
- 参照集裁剪：只取当前视口内节点，且数量上限 50（超出取距离最近的），避免大图拖拽卡顿。
- 等间距参考（draw.io 的三节点等距提示）**不做**，收益低算法量大。

#### 接入

- `onNodeDrag`（而非 dragStop）中调用：对 RF 传来的坐标施加 `dx/dy` 修正后写回，参考线数组放进一个轻量 zustand slice（或 `useState` + context），由 `<GuideOverlay>` 在 `<ViewportPortal>` 里渲染 1px 线条。拖拽结束清空。
- NodeResizer 缩放时同样接入（对被拖拽的那条边做单向吸附）。
- **网格吸附**与参考线吸附互斥启用：工具栏加吸附开关（默认「智能参考线」，可切「网格 20px」「关闭」），网格模式直接启用 RF 的 `snapToGrid` + `snapGrid={[20, 20]}`，与背景点阵间距一致。
- 修饰键豁免：按住 `Cmd/Ctrl` 拖拽临时禁用吸附（draw.io 同款）。

### 3.2 右键菜单

菜单项清单沿用 `06-nodes.md` §8.5，本文定组件结构与接线：

- 新增 `src/features/workspace/CanvasContextMenu.tsx`：单组件四种上下文（node / multi / edge / pane），由触发时的命中对象决定菜单项集合。定位用画布容器内绝对定位（`clientX/Y` 相对容器），不引入 portal 库；点击外部 / Escape / 滚动关闭。
- 接线：`onNodeContextMenu` / `onEdgeContextMenu` / `onPaneContextMenu` / `onSelectionContextMenu` 四个 RF 回调统一 `preventDefault` 后写 `{ kind, x, y, targetId }` 到局部 state。
- 右键未选中目标时先选中它（draw.io 行为）；右键已在多选集内的节点保持多选，弹多选菜单。
- 菜单项全部复用 T1 的 store action（复制/粘贴/对齐/编组/锁定/置顶置底/删除），菜单本身不含业务逻辑。置顶置底 = 重排 `nodes[]` 数组序（RF 按数组序渲染），注意保持容器拓扑排序约束（父先于子）。
- 浏览模式下节点菜单退化为「跳转指向 / 复制文本」两项，画布菜单不弹。

### 3.3 框选与选中反馈

- `selectionOnDrag` + `panOnDrag={[1, 2]}`：左键空白拖拽即框选（draw.io 默认），中键/右键拖拽平移。当前「拖拽即平移、Shift 才框选」的模式在编辑态反过来；浏览模式维持拖拽平移。
- 选中样式：单选保留现有 ring；多选时给选区渲染整体包围盒虚线框（RF 的 `<NodesSelection>` 已提供，主要是样式对齐 `index.css` 主题）。
- hover 反馈：节点 hover 时描边轻微加深（现有端口显示逻辑之上补一层视觉），让「可交互」有预告。

---

## 4. T3 连线与创建增效

### 4.1 hover 方向箭头（draw.io 蓝箭头）

悬停节点四向出现方向箭头，是 draw.io 建图速度的核心来源。

- 渲染：`CellNode` 在 hover 且编辑态时，于四个方向外侧 12px 各渲染一个箭头按钮（与固定端口共存：端口在轮廓上，箭头在轮廓外，视觉不冲突）。仅 hover 稳定 300ms 后出现，避免扫过画布时闪烁。
- **点击**箭头：在该方向 80px 间距处创建同形状同样式的新节点（复制源节点 `style`，label 置空），自动以浮动连接相连，新节点进入行内编辑态。目标位置已有节点时改为只连线不建节点。
- **拖出**箭头：等价于从该侧固定端口拖出连线，走既有 `SnapConnectionLine` / `onConnectEnd` 流程。
- 整个「建节点 + 连线」是一个 history 批次，一次撤销全回退。

### 4.2 拖线到空白建节点

现有 `onConnectEnd`（`CanvasArea.tsx` 187 行）在未命中节点轮廓时直接丢弃连接。改为：

- 松手点无命中且拖拽距离 > 40px 时，弹出轻量形状选择器（最近使用的 6 种形状 + 「更多」入口进完整形状库），选定后在松手点创建节点并完成连接；Escape / 点击外部取消。
- 从 hover 箭头拖出的连线同样适用。
- 选择器组件 `src/features/workspace/QuickShapePicker.tsx`，「最近使用」存 localStorage。

### 4.3 边标签编辑

- 双击边（`onEdgeDoubleClick`）在路径中点弹行内输入框，写入 `edge.data.label` / 领域 `cell.value`。
- **已交付**：统一 `CellDetailDrawer` + `FormatPanel` / `TextStylePanel`；连线可选内容/样式/文本 Tab；字号、颜色、`labelBackgroundColor` 等写入 `StyleDict`，`MindEdge` 消费渲染。
- 标签可点击选中、可双击进编辑。

### 4.4 端点改挂实时预览

现状端点拖拽仅在 pointerup 时 `reattachEnd`，拖动过程无反馈。补两点，不改数据流：

- 拖动中命中候选节点（半径 72px 内）时，给该节点轮廓加高亮描边（复用连线拖拽时的 hover 高亮）。
- 拖动中的虚拟端点渲染一条跟手虚线预览（源端固定、动端跟指针），松手才真正 `reattachEnd`——保持现有「不实时改数据避免抖动」的决定。

---

## 5. T4 渲染与保真收尾

| 项 | 方案 | 优先级 |
| -- | ---- | ------ |
| 扩展形状真实 perimeter | step / parallelogram / callout / triangle 当前用矩形近似，连线落在不可见的包围盒上。补通用**凸多边形 perimeter**（射线与顶点序列求交），形状定义处传顶点函数即可，覆盖全部直边形状；cylinder 维持椭圆+矩形近似 | T4 内最高，视觉瑕疵最明显 |
| 文本 autosize | 行内编辑提交时测量文本高度（离屏 measure），超出则仅撑高节点（不改宽），`style.autosize` 默认关。对齐 `06-nodes.md` §2.4 | 中 |
| MiniMap | 挂 RF `<MiniMap>`，形状用色块矩形即可，pannable + zoomable；工具栏开关，默认大图（>50 节点）自动显示 | 中 |
| 正交避障路由 / 跳线 | **明确不做**。避障需要全图碰撞检测与 A* 路由，是 draw.io 里 bug 最多的部分之一；本项目有航点手工改道，够用 | 不做 |
| 等间距参考线 | **不做**（3.1 已述） | 不做 |
| 页面/图层系统 | **不做**。本项目的「图集—图—子图」已是替代结构 | 不做 |

---

## 6. 分期与文件级改造清单

### 6.1 分期

| 期 | 内容 | 验收标准 |
| -- | ---- | -------- |
| 一（T1） | 撤销/重做、剪贴板（复制/粘贴/剪切/原地复制/Alt 拖拽/格式刷）、多选集合与批量样式/对齐/分布/编组、快捷键体系 | 任意误操作 Cmd+Z 可回退；框选 3 个节点改填充色三个都变；全部 §2.4 快捷键生效 |
| 二（T2） | 对齐参考线与吸附、网格吸附开关、右键菜单、框选交互反转 | 拖节点靠近另一节点中线出现参考线并吸附；右键任意对象出对应菜单 |
| 三（T3） | hover 方向箭头、拖线到空白建节点、边标签编辑、端点改挂预览 | 悬停节点点箭头 = 新节点+连线+进入编辑，一次撤销全回退 |
| 四（T4） | 凸多边形 perimeter、autosize、MiniMap | step 形状的浮动连线贴合斜边 |

### 6.2 文件级改造清单

| 文件 | 期 | 改动 |
| ---- | -- | ---- |
| `src/stores/workspaceStore.ts` | 一 | `mutateActiveGraph` 加历史拦截；`HistorySlice`（undo/redo/批次）；`selectedNodeId/EdgeId` 改集合；`updateNodesStyle` / `alignNodes` / `distributeNodes` / `groupNodes` / `ungroupNodes` / `duplicateNodes` / 剪贴板 action |
| `src/utils/clipboard.ts`（新增） | 一 | 载荷序列化/解析、id 重映射（复用 `importExport` 的 remap 逻辑）、`ref`/`subgraphId` 规则 |
| `src/hooks/useCanvasKeymap.ts`（新增） | 一 | 集中 keymap，含焦点/模式前置判断；`WorkspacePage` 的 Cmd+S 迁入 |
| `src/features/workspace/FormatPanel.tsx` 等面板 | 一 | 统一 Format/Text：按 `styleSchema.appliesTo` 显隐；选中集合批量写入 `updateCellStyle` |
| `src/features/workspace/CellDetailDrawer.tsx` | 一 | 单一抽屉：vertex / edge / mixed；取代独立 EdgeDetailDrawer |
| `src/flow/styleSchema.ts` | 一 | 声明式 style 字段表 + 混合值求交 / 格式刷过滤 |
| `src/flow/alignmentGuides.ts`（新增） | 二 | `computeGuides` 纯函数 + 单测 |
| `src/features/workspace/GuideOverlay.tsx`（新增） | 二 | `ViewportPortal` 内渲染参考线 |
| `src/features/workspace/CanvasArea.tsx` | 二/三 | `onNodeDrag` 接吸附修正；`selectionOnDrag` / `panOnDrag` / `multiSelectionKeyCode`；四个 contextMenu 回调；`onConnectEnd` 空白分支弹选择器；`onEdgeDoubleClick`；吸附开关状态 |
| `src/features/workspace/CanvasContextMenu.tsx`（新增） | 二 | 四上下文菜单，复用 store action |
| `src/flow/CellNode.tsx` | 三 | hover 方向箭头（点击建节点 / 拖出连线）；hover 描边反馈 |
| `src/features/workspace/QuickShapePicker.tsx`（新增） | 三 | 拖线松手的轻量形状选择器，最近使用存 localStorage |
| `src/flow/MindEdge.tsx` | 三 | 边标签可选中/双击行内编辑；消费 fontSize/fontColor/labelBackgroundColor；端点拖拽预览 |
| `src/features/workspace/FormatPanel.tsx` | 三 | 已合并原 EdgeFormatPanel（折角/箭头/航点） |
| `src/flow/shapes/perimeter.ts` | 四 | 通用凸多边形 perimeter；`builtin` / `extended` 各形状传顶点函数 |
| `src/flow/CellNode.tsx` / `styleResolve.ts` | 四 | autosize 测量与 `style.autosize` |
| `src/pages/WorkspacePage.tsx` / `CanvasArea.tsx` | 四 | MiniMap 挂载与开关 |

### 6.3 依赖关系提示

- 右键菜单（二期）的菜单项大量调用一期 action，**一期未完成前不要开工二期**。
- hover 箭头（三期）的「一次撤销全回退」依赖一期的历史批次机制。
- 多选改造是一期里改动面最大的一项（三个面板 + drawer + store 全部消费方），建议一期内部先做撤销（独立、收益最大），再做多选，最后剪贴板与快捷键收口。

---

## 7. 关键决策回顾

| 决策 | 选择 | 理由 |
| ---- | ---- | ---- |
| 撤销粒度 | 图级快照栈，`mutateActiveGraph` 单点拦截 | 变更已收口，不存在漏网操作；结构共享下内存可控；不为未上路线图的协同预付 command 成本 |
| 拖拽等连续操作 | 批次括号归并为单条历史 | 一次拖拽几十条 change，不归并则 undo 不可用 |
| 对齐参考线 | 自研纯函数 + overlay，不引库 | 算法量小（候选线比对），引库反而受制于 RF 版本耦合 |
| 吸附模式 | 智能参考线默认，网格吸附可切换，二者互斥 | 同时启用会互相拉扯；draw.io 同为二选一 |
| 多选 | store 改集合，RF select 变更为唯一写入口 | 消灭两套选中态并存；单选消费方按 `length === 1` 平滑兼容 |
| 快捷键 | 集中 keymap hook | 前置判断（焦点/模式/弹窗）只写一次 |
| 剪贴板 | `text/plain` 放 JSON + 内存兜底 | 跨标签页可用；权限被拒不致功能全失 |
| 拖线到空白 | 弹轻量选择器而非直接建默认形状 | draw.io 同款；直接建默认形状会制造大量待改形状的节点 |
| 端点改挂 | 保持 pointerup 生效，仅补预览 | 实时改数据会与 RF 内部拖拽状态互相抖动，现有决定正确 |
| 正交避障 / 跳线 | 不做 | 算法复杂且 draw.io 自身该功能瑕疵频出；航点手工改道已覆盖需求 |
| 等间距参考线 / 页面系统 | 不做 | 收益/成本比过低；图集结构已替代页面 |

---

实施顺序与 `06-nodes.md` §9 分期的关系：本文一期（T1）应插在 06 文档三期（Stencil / 自定义形状库）**之前**——编辑基础设施对日常使用的收益远大于形状扩展。
