# 节点体系：开发方案

> 承接 `doc-plan/04-drawio-nodes.md`（draw.io 调研）。调研解决「别人怎么做」，本文解决「我们怎么做」。
> 涵盖节点模型定义、形状与连接点实现、复杂节点、节点指向（内部节点 / 外部链接）、后端存储与交互设计。本阶段仅输出设计，实现分期进行。

---

## 1. 设计取向：从强类型枚举转向弱类型 cell

### 1.1 现状与问题

当前节点是强类型枚举（`src/types/index.ts`）：

```ts
export type BasicNode = Node<BasicNodeData, 'basic'>;
export type GraphRefNode = Node<GraphNodeData, 'graph'>;
export type MindNode = BasicNode | GraphRefNode;
```

每一种节点对应一个独立 React 组件，在 `src/flow/nodeTypes.ts` 注册。这个模式在两种类型时很清爽，但每加一种外观就要加一个 `type`、一个组件、一条注册项、一处 `addNode` 分支、一处详情面板分支、一处导入导出分支。外观与语义被绑死：想让某个节点画成菱形，就得造一个 `diamond` 类型，而它的业务含义和 `basic` 毫无区别。

### 1.2 取向

采纳 draw.io 的核心哲学：**一个统一的 cell 模型 + 开放的 style 字典 + 可插拔的形状注册表**。外观不再是类型，而是 `style.shape` 的取值；新增形状只需往注册表加一条，不碰数据模型、不碰存储、不碰 React Flow 注册项。

但本项目有两个 draw.io 没有的强语义绕不开：**子图入口**（图作为图内的一个节点）和**指向**（指向图集内的其他节点，或一个外部网址）。这两者不做成节点类型，而是做成**能力标记（capability flag）**——对应 draw.io 用 `container=1` 表达「可容纳子元素」、用 `UserObject.link` 表达「可跳转」的思路。节点只有一种，带不带这两个字段决定它多出什么行为。

好处是二者可以正交组合：一个子图入口节点同时可以带指向；一个菱形判断节点也可以是子图入口。强类型枚举下这些组合会导致类型爆炸。

### 1.3 模型分层

```mermaid
flowchart TB
  Cell["MindCell 统一节点"]
  Cell --> Struct["结构层: id / position / size / parentId / z"]
  Cell --> Content["内容层: label / description"]
  Cell --> Style["外观层: StyleDict 开放字典"]
  Cell --> Cap["能力层: subgraphId / ref / ports / locked"]
  Style --> Registry["ShapeRegistry 形状注册表"]
  Registry --> Path["path: 外形轮廓"]
  Registry --> Ports["ports: 固定端口"]
  Registry --> Perim["perimeter: 连线落点算法"]
  Cap --> Sub["子图入口: 双击进入"]
  Cap --> Ref["指向: 跳转节点 或 打开外链"]
```



四层对应 draw.io 的：结构层 ≈ `mxCell` + `mxGeometry`，外观层 ≈ style 串，能力层 ≈ `container` / `UserObject`，形状注册表 ≈ `registerShape` + Stencil。

---



## 2. 统一节点模型



### 2.1 类型定义

```ts
/** 统一节点数据。所有节点共用，差异由 style 与能力字段表达 */
export interface MindCellData extends Record<string, unknown> {
  /** 主标签 */
  label: string;
  /** 描述，详情面板编辑；部分形状（note）可直接渲染 */
  description?: string;

  /** 外观：开放字典，未知 key 忽略渲染但必须原样保留 */
  style: StyleDict;

  /** 能力：子图入口。有值即为「图节点」，双击进入该图 */
  subgraphId?: string;
  /** 能力：指向。最多一个，单向，不产生反向关系；内部节点与外部链接互斥 */
  ref?: NodeRef;
  /** 能力：端口覆写。缺省时由 shape.ports 提供 */
  ports?: PortConstraint[];
  /** 能力：锁定，禁止移动/缩放/删除 */
  locked?: boolean;
}

/** 开放样式字典。值域限定为标量，便于 JSON 存储与 diff */
export type StyleDict = Record<string, string | number | boolean>;

/** 指向：判别联合，两类互斥。详见第 6 章 */
export type NodeRef =
  | { kind: 'node'; graphId: string; nodeId: string; labelSnapshot?: string }
  | { kind: 'url'; href: string; labelSnapshot?: string };

/** 统一 cell 节点。React Flow type 固定为 'cell' */
export type MindCell = Node<MindCellData, 'cell'>;
export type MindNode = MindCell;
```

节点几何沿用 React Flow 顶层字段（`position` / `width` / `height` / `parentId` / `zIndex`），不搬进 `data`——React Flow 的交互（拖拽、缩放、`extent: 'parent'`）依赖这些顶层字段。

### 2.2 style 字典：为什么用 JSON object 而不是分号串

draw.io 用 `rounded=1;fillColor=#DAE8FC;strokeColor=#6C8EBF;` 这种分号串，是历史包袱（XML 属性只能放字符串）。我们的存储层本来就是 JSON，用 object 更合适：


| 维度   | 分号串                 | JSON object（采用）     |
| ---- | ------------------- | ------------------- |
| 解析   | 需自写 parse/serialize | 原生                  |
| 类型   | 全是 string，数字要转      | 保留 number / boolean |
| diff | 整串替换                | 逐 key，利于后续协同编辑      |
| 校验   | 无                   | 可按 key 白名单校验        |


保留 draw.io 的**开放哈希表哲学**：

1. **未知 key 忽略渲染**——老版本前端遇到新形状参数不报错，画出降级外观。
2. **未知 key 必须原样保留**——这条是硬约束。老前端读了图再存回去，不得删掉它不认识的 key，否则新前端的数据会被静默抹掉。实现上意味着渲染时读白名单、序列化时写全量。



### 2.3 style key 白名单

渲染层维护 `styleSchema`：key → 类型 → 目标（SVG 属性 / CSS 变量 / 布局参数）。不在表内的 key 存但不渲染。**禁止把 style 值直接拼进** `style` **属性或** `dangerouslySetInnerHTML`，只允许经白名单映射到具体属性，避免样式注入。


| 分类   | key                                     | 类型                                    | 说明                                                    |
| ---- | --------------------------------------- | ------------------------------------- | ----------------------------------------------------- |
| 形状   | `shape`                                 | string                                | 形状注册表键名，缺省 `roundRect`                                |
|      | `aspect`                                | `'variable' | 'fixed'`                | 覆写形状默认宽高比策略                                           |
|      | `arcSize`                               | number                                | 圆角半径（px）                                              |
|      | `direction`                             | `'east' | 'south' | 'west' | 'north'` | 形状朝向（三角、文档形等）                                         |
|      | `rotation`                              | number                                | 旋转角度（度）                                               |
| 填充描边 | `fillColor`                             | string                                | `none` / 语义 token 名 / `#RRGGBB`                       |
|      | `strokeColor`                           | string                                | 同上                                                    |
|      | `strokeWidth`                           | number                                |                                                       |
|      | `dashed`                                | boolean                               |                                                       |
|      | `dashPattern`                           | string                                | 如 `"8 4"`                                             |
|      | `opacity`                               | number                                | 0–100                                                 |
|      | `shadow`                                | boolean                               |                                                       |
| 文本   | `fontSize` / `fontFamily` / `fontColor` | number / string                       |                                                       |
|      | `bold` / `italic` / `underline`         | boolean                               | 拆成三个布尔，不用 draw.io 的位掩码                                |
|      | `align` / `verticalAlign`               | string                                | 框内对齐                                                  |
|      | `labelPosition`                         | string                                | 标签贴外侧（`top` / `bottom` / `left` / `right` / `center`） |
|      | `whiteSpace`                            | `'wrap' | 'nowrap'`                   |                                                       |
|      | `overflow`                              | `'visible' | 'hidden' | 'ellipsis'`   |                                                       |
| 布局   | `spacing`                               | number                                | 内边距                                                   |
|      | `container`                             | boolean                               | 可容纳子节点                                                |
|      | `startSize`                             | number                                | 泳道头高度                                                 |
| 行为   | `connectable` / `resizable` / `movable` | boolean                               | 缺省 true，受全局模式二次约束                                     |
|      | `floating`                              | boolean                               | 是否启用浮动连接（见第 4 节）                                      |


**颜色取值优先语义 token**（`accent` / `line-strong` / `surface-2`，见 `doc-plan/02-ui-design.md`），而非硬编码十六进制。这样后续换主题时用户创建的节点跟着变，不会在深色主题上留一片刺眼的浅色卡片。仅当用户在格式面板显式取色时才写入十六进制。

### 2.4 尺寸从「内容自适应」改为「显式几何」

这是模型改造的一个隐性但影响很大的后果，需要提前明确。

现在的节点用 Tailwind 的 `min-w-32 max-w-56` 由内容撑开，没有明确宽高。形状化之后，SVG 轮廓必须知道 `w`/`h` 才能画路径，端口坐标也要按 `w`/`h` 换算，所以**节点必须携带显式** `width` **/** `height`。

处理方式：

- 创建节点时由 `shape.defaultSize` 写入显式宽高。
- 用 `<NodeResizer>` 提供手动调整；`aspect: 'fixed'` 的形状（圆、正菱形）锁定比例。
- 保留一个 `autosize` 能力：文本超出时按标签测量结果撑高（仅高度，不改宽度），对应 draw.io 的 `autosize`。默认关闭。
- 导入外部 JSON 时若缺 `width` / `height`，按 `shape.defaultSize` 补齐。

---



## 3. 形状注册表



### 3.1 接口

```ts
export interface ShapeDef {
  /** 注册键，即 style.shape 的取值 */
  name: string;
  /** 面板分组与展示名 */
  group: ShapeGroup;
  title: string;
  /** variable 随拉伸；fixed 锁定宽高比 */
  aspect: 'variable' | 'fixed';
  defaultSize: { w: number; h: number };
  /** 默认 style，实例化时与用户 style 合并 */
  defaultStyle?: StyleDict;

  /** 外形轮廓：返回 SVG path d，坐标系原点为节点左上角 */
  path: (w: number, h: number, style: StyleDict) => string;
  /** 前景装饰：内部线条、图标等，可选 */
  decor?: (w: number, h: number, style: StyleDict) => ReactNode;

  /** 固定端口，相对坐标 0–1 */
  ports: PortConstraint[];
  /** 连线落点算法，与外形配对 */
  perimeter: PerimeterFn;
  /** 标签安全区，避开非矩形的斜边 */
  labelArea?: (w: number, h: number) => Rect;
}

export type ShapeGroup = '通用' | '流程' | '容器' | '标注' | '数据';
```

`path` 与 `decor` 分离，对应 draw.io stencil 的 `background` / `foreground`：`path` 是参与填充、描边、阴影和命中测试的主轮廓，`decor` 是纯装饰，不影响连线与点击。

### 3.2 三档实现

对应调研文档 2.2 节的三种来源：

**① 内置几何**（第一期）——纯 path 函数，无额外参数：

`rect` / `roundRect` / `ellipse` / `circle` / `diamond` / `hexagon` / `parallelogram` / `triangle`

```ts
const diamond: ShapeDef = {
  name: 'diamond',
  group: '流程',
  title: '判断',
  aspect: 'variable',
  defaultSize: { w: 140, h: 90 },
  path: (w, h) => `M ${w / 2} 0 L ${w} ${h / 2} L ${w / 2} ${h} L 0 ${h / 2} Z`,
  ports: FOUR_WAY,
  perimeter: rhombusPerimeter,
  labelArea: (w, h) => ({ x: w * 0.25, y: h * 0.25, w: w * 0.5, h: h * 0.5 }),
};
```

**② 扩展几何**（第二期）——带专用参数的参数化 path：

`note`（折角便签）/ `document`（波浪底）/ `process`（双竖线）/ `step` / `callout`（气泡尾巴）/ `cylinder`（数据存储）/ `subprocess`（双边框，子图入口默认外形）

**③ Stencil**（第三期）——声明式模板，用于外部图标库：

不照抄 draw.io 的 XML DSL，改用等价的 JSON 结构（`{ w, h, aspect, connections[], background[], foreground[] }`，图元为 `rect` / `ellipse` / `path` / `text`），由通用解释器渲染成 ShapeDef。第一期只定义接口占位、不实现，避免过早引入解释器复杂度。

### 3.3 特殊形状：`text` 与 `group`

两个交互形态与普通节点差异过大的形状，单独在 React Flow 注册组件：


| 类型      | 说明                                           |
| ------- | -------------------------------------------- |
| `cell`  | 通用节点，承载全部注册表形状                               |
| `text`  | 纯文本标注，无填充无描边，点击区域仅文字，默认 `connectable: false` |
| `group` | 透明分组容器，`pointerEvents` 只在边框生效，避免遮挡内部子节点的点击   |


`nodeTypes` 从现在的 `{ basic, graph }` 变为 `{ cell, text, group }`，且**不再随形状增长**。

---



## 4. 连接点与 perimeter

这是整套方案技术难度最高、也最容易做砸的一环，单列一节。

### 4.1 问题

draw.io 的教训（调研 5.2 节）：**非矩形外形必须配对正确的 perimeter，否则连线吸附到包围盒而不是可见轮廓**。菱形节点的连线会停在外接矩形的边上，视觉上悬空一截。

React Flow 的 `<Handle>` 是绝对定位的 DOM 元素，边的端点就是 Handle 的中心。它天然只能做「固定端口」，做不到「按目标方向动态贴合轮廓」。两条路径，按形状复杂度分别采用。

### 4.2 路径一：固定端口（第一期，覆盖大多数场景）

```ts
export interface PortConstraint {
  /** 端口 id，同一节点内唯一。方位端口用 'n' / 'e' / 's' / 'w' */
  id: string;
  /** 相对 bounds 的比例坐标 */
  x: number;
  y: number;
  /** 像素级微调 */
  dx?: number;
  dy?: number;
  /** Handle 朝向，决定连线的出线方向与贝塞尔控制点 */
  side: Position;
  /** 是否既可作起点又可作终点，缺省 true */
  bidirectional?: boolean;
}

const FOUR_WAY: PortConstraint[] = [
  { id: 'n', x: 0.5, y: 0,   side: Position.Top },
  { id: 'e', x: 1,   y: 0.5, side: Position.Right },
  { id: 's', x: 0.5, y: 1,   side: Position.Bottom },
  { id: 'w', x: 0,   y: 0.5, side: Position.Left },
];
```

渲染：按 `x * width + (dx ?? 0)` 绝对定位。双向端口在同一坐标叠放 source 与 target 两个 Handle（React Flow 不支持单 Handle 双角色），target 置于下层且尺寸略大，便于连线时命中。

```tsx
{ports.map((p) => (
  <Fragment key={p.id}>
    <Handle
      id={p.id} type="target" position={p.side}
      style={{ left: p.x * width + (p.dx ?? 0), top: p.y * height + (p.dy ?? 0) }}
    />
    <Handle
      id={p.id} type="source" position={p.side}
      style={{ left: p.x * width + (p.dx ?? 0), top: p.y * height + (p.dy ?? 0) }}
    />
  </Fragment>
))}
```

注意端口 id 会写进边的 `sourceHandle` / `targetHandle`，属于**持久化数据**。因此端口 id 一经发布不可重命名，形状换端口布局时要保证旧 id 仍可解析（找不到时降级到最近的方位端口）。这也是端口 id 用 `n/e/s/w` 这类稳定语义名、而不是数组下标的原因。

**端口显隐**：默认隐藏，节点 hover 或连线拖拽进行中时显示（draw.io 的绿色固定连接点交互）。浏览模式下永不显示。

### 4.3 路径二：浮动连接（第二期，解决轮廓贴合）

对 `style.floating = true` 的节点启用：

1. 节点渲染一个覆盖全域的 Handle（`type="source"`，透明、`pointer-events` 仅在 hover 时开启），使得从形状任意位置都能拖出连线。
2. 配套自定义 edge。edge 内用 `useInternalNode(id)` 拿到两端的 `internals.positionAbsolute` 与 `measured` 尺寸，各自调用对端 shape 的 `perimeter` 求交点，再交给 `getBezierPath` / `getSmoothStepPath`。

```ts
export type PerimeterFn = (
  bounds: Rect,          // 节点绝对包围盒
  towards: XYPosition,   // 对端参考点（通常是对端中心）
  style: StyleDict,
) => XYPosition;         // 轮廓上的落点
```

内置三种即可覆盖绝大部分形状，其余形状复用最接近的一种：

- `rectanglePerimeter`——射线与矩形边求交
- `ellipsePerimeter`——射线与椭圆参数方程求交
- `rhombusPerimeter`——射线与四条斜边求交

**取舍**：浮动连接让菱形、椭圆的连线不穿帮，代价是边必须自定义组件、每帧参与计算，且边端点不再是稳定的端口 id（`sourceHandle` 为空）。因此**两种模式共存**：形状可声明默认模式，用户也可在格式面板切换。规则约定为——只要边的 `sourceHandle` / `targetHandle` 有值就走固定端口，否则走浮动计算。这条规则让两种模式在同一张图里混用不冲突。

### 4.4 旋转与端口

`style.rotation` 非零时，端口坐标必须绕节点中心做同样的旋转，否则连线接到旋转前的位置。实现上端口容器与形状 SVG 共用一个 `transform: rotate()` 的包裹层，让 DOM 自然带着 Handle 一起转；perimeter 计算则需要把 `towards` 逆旋转到形状本地坐标系求交、再正旋转回去。

---



## 5. 复杂节点实现



### 5.1 容器与分组

用 React Flow 原生的 `parentId` + `extent: 'parent'`，对应 draw.io 的 `container=1`：

- `style.container = true` 的节点接受子节点拖入；拖拽命中判定用「落点在容器 bounds 内且容器 z 序最靠上」。
- 子节点 `position` 变为相对父节点，这点与 draw.io 的 `mxGeometry` 一致。
- 序列化时子节点仍平铺在 `nodes[]` 里，靠 `parentId` 表达从属；**要求父节点在数组中先于子节点出现**，这是 React Flow 的硬性约束，保存前需做一次拓扑排序。
- 删除容器时询问：连同子节点删除，还是仅解除从属。

**容器与子图入口是两个正交概念，不要混用**（调研 6.1 节第 4 点）：容器是同画布的父子关系，子图入口是跨画布的引用。一个节点可以同时是容器和子图入口，但含义不同——前者管它框住的东西，后者管它指向的那张图。

### 5.2 泳道

容器的特化：`style.startSize` 定义头部高度，头部渲染标题栏并作为整体拖拽把手，主体区域接受子节点。`childLayout` 暂不做自动排布，第一期手动摆放。

### 5.3 子图入口节点

`subgraphId` 有值即为子图入口，默认外形 `subprocess`（双边框）。

- 卡片上显示目标图名与节点数（`graphs[subgraphId].nodes.length`），沿用现有 `GraphNode` 从 store 读取目标图的做法。
- 双击进入，逻辑保留现有 `CanvasArea` 的 `onNodeDoubleClick`。
- 目标图不存在时显示「未链接目标图」并加失效样式，不阻塞渲染。
- 与 `Graph.parentGraphId` 的关系维持现状：「新建子图」时写入 `parentGraphId`，「链接已有图」不改动目标图的 `parentGraphId`（一张图只能有一个目录位置，但可以被多处链接）。



### 5.4 富标签

支持受限 HTML 子集（draw.io 同样只支持子集）：`b` / `i` / `u` / `br` / `div` / `span` / `ul` / `ol` / `li` / `code`。

存储在 `data.label`，用 `style.html = true` 标记按 HTML 渲染。**渲染前必须经白名单 sanitize**（剥离所有属性、事件、`style`、`script`、`iframe`），因为图集内容可发布、会被其他用户浏览，这是 XSS 面。第一期只做纯文本，`html` 能力留到第二期随富文本编辑器一起上。

### 5.5 节点能力矩阵

各能力与形状正交，任意组合合法：


| 能力   | 字段                  | 视觉              | 交互                   |
| ---- | ------------------- | --------------- | -------------------- |
| 子图入口 | `subgraphId`        | 双边框 + 图标 + 目标图名 | 双击进入                 |
| 内部指向 | `ref.kind = 'node'` | 右上角标（节点图标）      | 点击按目录打开目标图并定位        |
| 外部链接 | `ref.kind = 'url'`  | 右上角标（外链 ↗ 图标）   | 点击新标签页打开；hover 显示主机名 |
| 容器   | `style.container`   | 虚线内边距区域         | 接受子节点拖入              |
| 锁定   | `locked`            | 角标锁形            | 禁止移动/缩放/删除           |
| 指向失效 | 不预先检测               | 与正常角标无异         | 点击时报错并提示重新指向         |


内部指向与外部链接**互斥**（同一个 `ref` 字段），角标最多出现一个；其余能力彼此正交，可任意叠加。

### 5.6 表格节点

表格是复杂节点的第一项。目标场景：ER 实体表、属性清单、简单矩阵。不照搬「可在单元格里再塞子图元」的完整 draw.io 矩阵（那依赖容器 + `tableLayout`，见 5.1），先用**单 cell 内嵌网格**落地，数据结构预留升级到父子层级。

#### 5.6.1 为何不直接抄 draw.io 三级父子

draw.io 结构是：

```
table (container, childLayout=tableLayout)
  └─ tableRow × N
       └─ partialRectangle / cell × M
```

每一层都是独立 `mxCell`，靠 `parent` + 相对几何 + 布局器拼成网格。本项目尚未实现画布级 `parentId` 容器（5.1），若表格第一期就上三级父子，会被迫提前做：拖入命中、拓扑排序、子节点缩放联动、删除策略——成本过高。

另有硬约束：`StyleDict` **只允许标量**（2.2 节），网格的 `cells[]` 不能塞进 `style`。单元格内容必须落在 `MindCellData` 的专用字段上。

#### 5.6.2 取向：单 cell + `data.table`（第一期）

| 决策 | 选择 | 理由 |
| ---- | ---- | ---- |
| React Flow `type` | 仍为 `cell` | 不新增节点类型，符合弱类型 cell |
| 形状键 | `style.shape = 'table'` | 走注册表；`CellNode` 对 table 走 DOM 网格渲染而非 SVG path |
| 网格数据 | `data.table: TableData` | 数组无法进 StyleDict；与 label/ref 同属内容层 |
| 外观 | `style` 控制外框/标题栏/字色等 | 与普通节点格式面板一致 |
| 连线 | 表外框端口 + 可选行级左右端口 | ER 连线落到「行」足够；单元格级连线留第二期 |
| 升级路径 | 第二期容器就绪后，可把 `TableData` 展开为 row/cell 子节点 | 第一期导出格式保留 `data.table`，不强迫迁移 |

```ts
/** 挂在 MindCellData 上；缺省或 shape≠table 时忽略 */
export interface TableData {
  /** 列数 ≥ 1 */
  cols: number;
  /** 行数 ≥ 1（含表头行时也计入） */
  rows: number;
  /**
   * 列宽比例，长度 = cols，各项 > 0 且和为 1。
   * 缺省均分。拖列宽分隔条时改写。
   */
  colWidths?: number[];
  /**
   * 行高（px）。长度 = rows。缺省均分「表格内容区高度」。
   * 内容区高度 = node.height - startSize（标题栏）。
   */
  rowHeights?: number[];
  /** 行优先，长度必须 = rows * cols */
  cells: TableCellData[];
}

export interface TableCellData {
  /** 单元格文本；第一期纯文本，html 随 5.4 第二期 */
  text: string;
  /** 单元格级样式覆写（fillColor / align / font* 等），未知 key 保留 */
  style?: StyleDict;
}
```

`MindCellData` 增补：

```ts
export interface MindCellData {
  // ...现有字段
  /** 仅 shape=table 时有意义 */
  table?: TableData;
}
```

外框与标题栏仍用 style：

| key | 类型 | 说明 |
| --- | --- | --- |
| `shape` | `'table'` | |
| `startSize` | number | 标题栏高度；`0` 表示无标题栏，此时 `label` 可不展示 |
| `container` | boolean | 第一期固定 `false`（内嵌网格，不接子节点） |
| 填充/描边/字体 | 同通用节点 | 作用于外框与默认单元格；单元格 `style` 可覆写 |

`label` = 标题栏文案（`startSize > 0` 时）。单元格文本只存在 `table.cells[].text`，不占用 `label`。

#### 5.6.3 渲染

`ShapeDef` 为 table 增加渲染模式（或 `CellNode` 内按 shape 分支，效果等价）：

```
┌─────────────────────────────┐  ← 外框 stroke / 可选标题栏 (startSize)
│  label（标题）               │
├─────────┬─────────┬─────────┤
│  cell   │  cell   │  cell   │  ← DOM grid；行高/列宽来自 TableData
├─────────┴─────────┴─────────┤
│  ...                        │
└─────────────────────────────┘
```

- 外框可用 SVG rect 或 CSS border，与选中高亮、阴影走现有 `readStyle`。
- 网格用 CSS Grid / table，保证文本选中、双击编辑命中单元格。
- **不要**把整张表画成一条 SVG path——单元格交互会很难做。

默认模板（形状库拖入）：

| 模板 | 尺寸 | 结构 |
| ---- | ---- | ---- |
| 表格 | 240×160 | 3×3，无标题或短标题「表格」 |
| 实体表（可选） | 200×140 | `startSize=28`，1 列表头 + 3 行属性，行左右可连线 |

#### 5.6.4 连接点

```ts
function tablePorts(w, h, style, table: TableData): PortConstraint[]
```

1. **外框**：四向中点（`n/e/s/w`），与普通节点一致。
2. **行级（可选，默认开）**：每一内容行左右中点 `r{i}w` / `r{i}e`，`y` 由 `startSize + ΣrowHeights` 动态计算。用于 ER「字段行」连线。
3. 单元格四边端口：**不做**（第一期）。

端口 id 稳定规则：行增删时，被删行的 id 消失；既有边的 `sourceHandle` 若失效，连线时降级到外框 `e`/`w`（与 4.2 节「找不到端口则降级」一致）。

#### 5.6.5 交互

| 操作 | 行为 |
| ---- | ---- |
| 选中表格 | React Flow 选中该 cell；显示 NodeResizer；显示列宽分隔条（编辑模式） |
| 单击单元格 | UI 态 `editingCell: { nodeId, row, col }`（**不是** RF 多选）；高亮单元格 |
| 双击单元格 | 进入原地编辑 `cells[i].text`；Enter 确认，Esc 取消 |
| 双击标题栏 | 编辑 `label`（与普通节点一致） |
| 拖列宽分隔条 | 改写相邻两列的 `colWidths`，和保持 1 |
| 拖行高分隔条 | 改写 `rowHeights[i]`，同步调整 `node.height` 或压缩其它行（推荐：改总高） |
| 整体缩放 | NodeResizer 改 `width/height`；列宽比例不变，行高按比例缩放或保持 px（取**比例缩放行高**，避免裁切） |
| 增删行列 | 结构面板或右键：在选中行/列旁插入、删除；至少保留 1×1 |
| 删除表格节点 | 整节点删除；无子节点问题 |
| 锁定 | `locked` 禁止改几何与单元格编辑 |

浏览模式：单元格不可编辑，可选中表格整体，行端口可连线（若 `connectable`）。

#### 5.6.6 布局不变量

保存与渲染前规范化：

1. `cols ≥ 1`、`rows ≥ 1`；`cells.length === rows * cols`，不足补 `{ text: '' }`，多余截断。
2. `colWidths` 缺省或长度不对 → 均分并归一化和为 1。
3. `rowHeights` 缺省 → 均分内容区高度；若与 `node.height - startSize` 总和差 > 1px，按比例缩放行高以贴合。
4. `shape !== 'table'` 时忽略 `data.table`（保留字段不删，符合「未知/不用的数据原样保留」）。

#### 5.6.7 与容器模型的关系（第二期预留）

容器（5.1）落地后，可选升级：

```
table cell (container=true, childLayout=tableLayout)
  └─ 每行一个子 cell (shape=tableRow)
       └─ 每格一个子 cell (shape=tableCell)
```

第一期的 `data.table` **不强制迁移**：简单表继续用内嵌模型；需要「格子里再放节点」时再转为父子表。转换器作为显式操作（「转为容器表」），不做静默升级。

#### 5.6.8 实现清单（表格第一期）

| 项 | 说明 |
| -- | ---- |
| `src/types` | `TableData` / `TableCellData`；`MindCellData.table?` |
| `src/flow/shapes/table.ts` | 注册 `table`；`ports` 动态函数读 `table` |
| `src/flow/TableGrid.tsx` | 网格 DOM + 单元格编辑 + 列/行分隔条 |
| `CellNode.tsx` | `shape==='table'` 时渲染 `TableGrid`，隐藏普通 path 标签区 |
| `NodePalette` | 「表格」条目；可选「实体表」模板 |
| `workspaceStore` | `updateTableCell` / `insertTableRow` / `insertTableCol` / `removeTableRow` / `removeTableCol` / `setTableColWidths`；`addNode` 模板带默认 `table` |
| `StructurePanel` 或右键 | 增删行列入口 |
| `importExport` | `table` 随节点原样导入导出；id 重映射不涉及 table 内部 |

#### 5.6.9 非目标（本表第一期不做）

- 单元格合并 / 拆分
- 单元格内嵌子节点
- 富文本单元格（等 5.4）
- 表格与泳道混用的自动矩阵布局
- 从 Excel / CSV 粘贴导入（可后续加）

---



## 6. 节点指向



### 6.1 语义

为任意节点添加**一个**指向。指向有两类


| 类型       | 目标                         | 点击行为            |
| -------- | -------------------------- | --------------- |
| **内部指向** | 同图集内的任意节点（可以在别的图，也可以在同一张图） | 按目录打开目标图并定位到该节点 |
| **外部链接** | 任意 http/https 网址           | 新标签页打开          |


互斥不靠校验规则保证，而是**靠数据结构本身**：`data.ref` 只有一个，且是带 `kind` 判别的联合类型（6.2）。改成另一类就是整个替换掉，结构上不存在「同时有两个目标」的状态。

另外两条刻意简化的约束，对两类指向都适用：

1. **单向、无反向边**——数据里只有出边，删除目标不需要回写源节点，导入导出不需要维护双向一致性。
2. **不做有效性校验**——写入时不检查目标是否存在，加载时也不做批量体检。失败只在**用户点击的那一刻**暴露为一条错误提示（外部链接则交给浏览器）。

第 2 条是本节最重要的取舍，见 6.5。

### 6.2 数据

判别联合，`kind` 决定其余字段：

```ts
export type NodeRef = NodeRefToNode | NodeRefToUrl;

/** 内部指向：图集内的某个节点 */
export interface NodeRefToNode {
  kind: 'node';
  graphId: string;
  nodeId: string;
  labelSnapshot?: string;
}

/** 外部链接：仅允许 http / https */
export interface NodeRefToUrl {
  kind: 'url';
  href: string;
  labelSnapshot?: string;
}
```

字段分工：

- `nodeId` 是**权威标识**。节点 id 由 `genId('nod')` 生成（uuid 前 12 位十六进制，48 位熵），在图集范围内可视作唯一。
- `graphId` 是**定位字段**。有了它跳转时只需加载目标图这一张，不必把整个图集拉进内存。
- `href` 是**外链地址**，写入与渲染两侧都要过协议白名单（6.3）。
- `labelSnapshot` 两类共用，是**展示用的降级文案**：内部指向存目标节点名，外部链接存用户填的备注或域名。它是快照、允许过期，**不参与任何判断**。

用 `kind` 判别而不是「哪个字段有值就是哪类」，是为了让渲染与跳转都能写成穷尽的 `switch`，将来加第三类（比如指向图集内的一整张图）也不会破坏现有分支。

### 6.3 点击行为与模式差异

角标点击先按 `kind` 分发：

```
点击节点右上角指向角标
  ├─ kind === 'url'   ──> 新标签页打开 href（本节）
  └─ kind === 'node'  ──> 按目录打开目标图并定位（6.4 节）
```



#### 模式差异

**浏览模式是主场景**：画布只读，点击角标即跳转 / 打开，无需任何修饰键。这是外部链接最主要的使用场景——读者浏览一张已发布的图集，顺着节点上的链接跳到外部资料或图集内的相关节点。

**编辑模式需要** `Cmd/Ctrl + 点击`，或走详情面板的「跳转」按钮。编辑时用户在频繁拖拽节点，一个裸露的点击热区很容易误触，把人从正在编辑的图上弹走（更糟的是弹到浏览器新标签页）。draw.io 也是这个处理。

#### 外部链接的打开方式与安全

外链的目标不受我们控制，而图集是**可发布、会被陌生人浏览**的，所以这里是一个真实的攻击面，三条都必须做：

1. **协议白名单**。只允许 `http:` 与 `https:`。必须拦掉 `javascript:` / `data:` / `vbscript:`——否则一个精心构造的 `href` 就是存储型 XSS。
2. **写入与渲染双重校验**。写入时用 `new URL(href)` 解析并检查协议，非法则拒绝保存；**渲染时再查一次**。第二次不是多余的：`content` 是后端原样透传的不透明 JSON（`07-graph-api.md` 2.5），后端不校验，任何客户端都可能写进非法值，前端不能假设读到的数据是自己写的。
3. **新标签页必须切断 opener**：走 `<a>` 时 `target="_blank"` 配 `rel="noopener noreferrer"`，走 JS 时 `window.open(href, '_blank', 'noopener,noreferrer')`。缺 `noopener` 时目标页可以通过 `window.opener` 把原页面导航走（tabnabbing 钓鱼）。现代浏览器对 `target="_blank"` 已默认隐含 `noopener`，但显式写出来不依赖浏览器版本。

另外加一条轻量的防钓鱼措施：**hover 角标时显示目标主机名**，让读者点之前知道自己要去哪，而不是只看到一个 `labelSnapshot` 写的「官方文档」。

链接是否可达不校验——死链交给浏览器报错，这与内部指向「不做校验」的立场一致（6.5）。

### 6.4 内部指向：按目录打开目标图

跳转不是「把画布换成另一张图」那么简单。工作区的**标签栏只承载根图**，内嵌图不产生独立标签（`04-workplace-up.md` 2.3）。所以指向一个深层内嵌图里的节点时，必须先把目标图在目录树中的位置解出来，再逐层落位：打开它所属的**根图标签** → 把目录树切到那棵树并高亮到目标图 → 画布切到目标图 → 最后才定位节点。

#### 完整流程

```
followRef(ref)  // ref.kind === 'node' 分支；'url' 分支见 6.3

1. 解析目标图
   graphs[ref.graphId] 不存在        ──> toast「目标图不存在」，中止
   目标图 atlasId ≠ 当前图集          ──> toast「目标不在当前图集」，中止

2. 确保内容已加载
   只有元信息（懒加载下的常态）      ──> await 拉取图内容
   拉取失败                          ──> toast「目标图不存在」，中止

3. 按目录落位  ← 本节重点
   path   = getGraphPath(graphs, ref.graphId)   // 根图在前的完整路径
   rootId = path[0].id
   rootId ∉ openGraphIds             ──> 追加为新标签
   activeGraphId = ref.graphId                  // 激活图是内嵌图本身，不是根图
   目录树面板切到 rootId 的树、高亮 ref.graphId；收起态则面包屑渲染 path

4. 定位节点
   nodes 里找不到 ref.nodeId         ──> toast「目标节点不存在」，停在目标图不再定位
   fitView 到该节点（保持当前 zoom，仅平移）
   selectedNodeId = ref.nodeId，高亮闪烁 1.2s

5. navHistory 压入来源 { graphId, nodeId }
```

第 3 步**直接复用现有的** `openGraph(graphId)`，它已经实现了这套语义：

```555:565:src/stores/workspaceStore.ts
/** 由 parentGraphId 链推导当前图的路径（根图在前），用于面包屑 */
export function getGraphPath(graphs: Record<string, Graph>, graphId: string): Graph[] {
```

```251:261:src/stores/workspaceStore.ts
    openGraph: (graphId) => {
      const { graphs, openGraphIds } = get();
      if (!graphs[graphId]) return;
      // 标签栏只承载根图：打开内嵌图时把其所属根图加入标签，激活图指向内嵌图本身
      const rootId = getGraphPath(graphs, graphId)[0]?.id ?? graphId;
```

复用而不是另写一条跳转路径，好处是**跳转与「用户在目录树上点一个节点」走的是同一个入口**，标签栏、目录树、面包屑三处的状态天然一致，不需要为跳转单独维护一套同步逻辑。

#### 四种落位情形


| 目标位置             | 标签栏      | 目录树       | 画布            |
| ---------------- | -------- | --------- | ------------- |
| 就是当前图            | 不变       | 不变        | 不切换，直接定位 + 高亮 |
| 当前根图子树内的另一张图     | 不变       | 高亮移到目标图   | 切换            |
| 另一个**已打开**根图的子树内 | 激活该标签    | 整棵树换成该根图的 | 切换            |
| 另一个**未打开**根图的子树内 | 追加新标签并激活 | 同上        | 切换            |




#### 一个硬前提：元信息必须全量在内存

`getGraphPath` 沿 `parentGraphId` 链向上走，**中间任何一环缺失，路径就断在那里**，`path[0]` 会退化成一个中途的内嵌图，被误当成根图塞进标签栏。

所以 store 的 `graphs` 必须持有图集内**全部图的元信息**（`id` / `name` / `parentGraphId` / `nodeCount`），哪怕它们的 `nodes` / `edges` 还没加载。落到接口上就是：进入工作区时先 `graphs/list` 拉全量元信息建树，打开哪张图再 `graphs/detail` 拉哪张的内容（见 `07-graph-api.md` 7.1）。跳转到一张从未打开过的深层图之所以能正确落位，全靠这份元信息。

实现上 `graphs: Record<string, Graph>` 里会同时存在「元信息占位」与「已加载完整内容」两种条目，需要一个 `loaded: boolean` 或 `nodes === undefined` 之类的标记来区分，避免把未加载的图当成空图渲染。

#### 返回

「返回」用**浏览历史栈**实现，而不是在数据里造反向关系：store 维护 `navHistory: { graphId, nodeId }[]`，跳转时压入来源位置，工作区提供「← 返回」按钮出栈并按同一套流程落位回去。这与浏览器前进后退是一个模型——用户需要的是「回到我刚才在的地方」，不是「这个节点的反向链接」，二者不该混为一谈。

创建交互见第 8.4 节。

### 6.5 不做校验：失败只在点击时暴露

指向的目标可能失效（目标节点被删、目标图被删、用户手填了错 id、外链变死链）。本方案**放弃一切主动校验**：


| 不做的事                  | 原本要付出的代价                    |
| --------------------- | --------------------------- |
| 写入时校验目标存在             | 保存 A 图要跨图读 B 图，破坏「图为单位」的写模型 |
| 加载图集时批量体检             | 必须一次性加载图集全部图，与按需加载互斥        |
| 维护反向索引                | 前端内存倒排表或后端派生表 + 保存时重算       |
| 删除节点时提示「有 N 处指向此节点」   | 依赖上面的反向索引                   |
| 目标跨图移动后自动修正 `graphId` | 依赖全图集扫描                     |


换来的是：**`ref` 只是节点 data 里的几个字符串，对存储层完全透明。**图服务不需要知道 ref 存在，不需要索引表，不需要跨图查询接口，也不需要任何跨图一致性逻辑（详见 7.3）。外部链接更是如此——一个 `href` 字符串，后端连它是不是 URL 都不必知道。

代价是失效指向不会被提前发现，用户点了才知道。这在本产品里是可接受的——指向是作者自己在自己的图集里建立的，规模有限，且失败的后果只是一次无效点击。补偿措施只做最轻的两条：

1. **失败提示明确**：toast 区分「目标图不存在」与「目标节点不存在」，并在详情面板高亮 ref 区域，提供「清除指向」「重新指向」。
2. **优先走选择器**：创建内部指向时默认用节点选择器（8.4 节）挑目标，而不是手填 id。选择器只从**已加载的图**里选，选中那一刻目标必然存在。手填 id 作为兜底入口保留，填错就是点击时报错。

唯一的例外是**外部链接的协议白名单**——那不是「目标是否存在」的校验，而是安全边界，必须做，且写入与渲染各做一次（6.3）。

### 6.6 导入导出与复制粘贴

两类指向在可移植性上差别很大：外部链接是**自包含**的，换到任何地方都仍然有效；内部指向依赖图集内的 id，一离开原图集就失去意义。


| 场景        | `kind: 'node'`                                           | `kind: 'url'` |
| --------- | -------------------------------------------------------- | ------------- |
| 图集导出 / 导入 | 随全部 graphId / nodeId 一并重映射（扩展现有 `remapAtlasImport`）      | 原样保留          |
| 单图导出 / 导入 | 目标不在文件内，**清空**（对齐现有 `remapGraphImport` 清空 `graphId` 的做法） | 原样保留          |
| 同图集内复制粘贴  | 保留（目标仍然有效）                                               | 原样保留          |
| 跨图集复制粘贴   | 清空，粘贴后 toast 提示「已清除 N 个跨图集指向」                            | 原样保留          |


也就是说：**所有清空 / 重映射规则只作用于** `kind === 'node'`**，**`kind === 'url'` **一律原样带走。** 实现时先按 `kind` 分支再处理，不要写成「无脑清空 `ref` 字段」。

`subgraphId` 的处理规则与 `kind: 'node'` 一致。

---



## 7. 后端存储



### 7.1 主存维持现状：图为单位的 JSON 文档

节点**不单独建表**，作为 `Graph.nodes[]` 随 `PUT /graphs/{graphId}` 全量保存。这个决定不变，理由：

- 一次编辑会话通常修改一张图里的多个节点，图粒度的全量写比节点粒度的增量写简单得多，也不需要事务。
- 节点 schema 是开放的（style 字典），关系表存不下，存成 JSON 列等于没建表。
- 现有前端（`mutateActiveGraph` → 防抖本地草稿 → 显式 `PUT`）已经是这个模型，不需要改造。

节点在图文档里的形态：

```json
{
  "id": "nod_a1b2c3d4e5f6",
  "type": "cell",
  "position": { "x": 240, "y": 120 },
  "width": 160,
  "height": 80,
  "parentId": "nod_9f8e7d6c5b4a",
  "data": {
    "label": "鉴权中心",
    "description": "",
    "style": { "shape": "roundRect", "fillColor": "surface-2", "strokeColor": "line-strong" },
    "subgraphId": "gph_1122334455aa",
    "ref": { "graphId": "gph_66778899bbcc", "nodeId": "nod_ffeeddccbbaa", "labelSnapshot": "Token 校验" }
  }
}
```



### 7.2 style 前后兼容契约（写进接口文档）

1. 后端**不校验、不裁剪** `data.style` 的内容，作为不透明 JSON 原样透传与存储。
2. 前端读取时忽略不认识的 key，**序列化时必须原样写回**。老版本前端不得删除新版本写入的 key。
3. 新增 style key 不算破坏性变更，不需要版本号；只有改变已有 key 的语义才需要。

这三条是弱类型模型能长期演进的前提，属于协议层约定，需要在 `doc/02-api-design.md` 里明文写死。

### 7.3 跨图指向对后端零新增要求

这是 6.5 节「不做校验」的直接收益，值得单独记一笔。

如果要校验指向，后端就得知道 ref 的存在：保存 A 图时跨图去查 B 图的节点、维护一张 `atlas_node_ref` 派生索引表、在保存的同一事务里重算出边、再开放「谁指向我」和「失效引用体检」两个查询接口。这些全部与「图为单位存取」的模型相冲突，是整套方案里对后端侵入最深的部分。

放弃校验之后，这些统统不需要：

- **不建索引表**，`ref` 只是 `data` JSON 里的两个字符串。
- **不需要跨图查询接口**，跳转靠已有的 `GET /graphs/{graphId}` 拉目标图，前端在返回的 `nodes[]` 里找 `nodeId`，找不到就报错。
- **不需要级联逻辑**，删除节点或图时不必回头找谁指向它。

也就是说，图服务可以当作**完全不知道 ref 存在**来实现——它只是图文档里一段不透明的 JSON，走 7.2 的透传契约即可。后端接口设计见 `doc-plan/07-graph-api.md`。

### 7.4 并发控制：新增乐观锁

现有接口设计（`doc/02-api-design.md`）没有任何并发控制，是 last-write-wins。多标签页或多设备编辑同一张图时，后保存的一方会静默覆盖前一方的全部改动——因为保存是整图全量 `PUT`，覆盖的粒度是一整张图，不是一个字段。

建议 `Graph` 增加 `rev` 整数字段：

- `GET /graphs/{graphId}` 返回当前 `rev`。
- 保存时带上读到的 `rev`，服务端比对通过后 `rev + 1`。
- 不匹配返回冲突错误，前端提示「此图已被其他地方修改」，提供「覆盖保存 / 放弃本地」。

这与跨图指向无关，是全量 `PUT` 模型本身的固有风险。具体接口形式见 `doc-plan/07-graph-api.md`。

### 7.5 形状模板的存放

面板里的模板条目（draw.io 的形状库条目）= `{ shape, defaultStyle, defaultSize, preview }`，分两级：


| 级别               | 存放            | 阶段               |
| ---------------- | ------------- | ---------------- |
| 内置模板             | 前端代码常量，随版本发布  | 第一期              |
| 用户收藏（Scratchpad） | localStorage  | 第一期              |
| 用户自定义模板库         | 后端 per-user 表 | 第三期，随 Stencil 一起 |


模板是**创作期的便利**，不是运行时类型。持久化的永远只有 `style` + 几何 + `data`（调研 6.1 节第 3 点）。

### 7.6 导出格式版本

项目未上线，不存在按旧 schema 导出的文件，因此**不做版本升级、不写兼容分支**，`version` 保持 `1`，内容直接采用本文的节点模型：

```json
{ "format": "struct-mind/atlas", "version": 1, "atlas": {}, "graphs": [] }
```

`version` 字段本身保留，供**将来**真正发生破坏性变更时使用；导入侧只需校验 `format` 与 `version` 是否为已知值，不匹配直接拒绝。

---



## 8. 交互方案



### 8.1 形状库面板

重构 `src/features/workspace/NodePalette.tsx`（现在是硬编码两个按钮）：

```
┌──────────────────┐
│ [搜索形状…]        │
├──────────────────┤
│ ★ 收藏            │  Scratchpad，右键节点可「收藏为模板」
├──────────────────┤
│ ▾ 通用            │
│   □ ○ ◇ ⬡ ▱      │  网格化预览，非列表
│ ▾ 流程            │
│   ▭ ⬓ ⌸ ⬗        │
│ ▾ 容器            │
│   分组  泳道       │
│ ▾ 结构（本项目特有）│
│   子图入口         │
└──────────────────┘
```

- 分组来自 `ShapeDef.group`，**面板由注册表驱动**，加形状不改面板代码。
- 预览用真实 `path` 函数按缩略尺寸渲染，保证所见即所得。
- 拖拽沿用现有 `NODE_DRAG_MIME`，但载荷从 `type` 字符串改为模板 JSON（`{ shape, defaultStyle, defaultSize }`）。
- 「子图入口」单独成组，拖入时仍弹现有 `GraphLinkModal` 选择目标图。



### 8.2 格式面板

新增右侧格式面板，与现有 `NodeDetailDrawer` 并列为两个 Tab：


| Tab | 内容                                             |
| --- | ---------------------------------------------- |
| 内容  | label、description、子图入口、指向（现有 NodeDetailDrawer） |
| 格式  | 形状切换、填充、描边、字体、对齐、端口模式、旋转、锁定                    |


**核心约定（draw.io 的关键 UX）：格式面板改的是当前选中 cell 的** `style`**，不是改「形状定义」。** 换句话说改颜色只影响这一个节点，不会影响同形状的其他节点。多选时改样式批量写入所有选中节点；值不一致的字段显示为「混合」。

配套「复制格式 / 粘贴格式」（格式刷）：复制 style 字典，粘贴时排除 `shape` 之外的全部 key 或包含 `shape`（两个菜单项）。

### 8.3 双击语义

弱类型模型下双击的含义要按能力判定，规则明确如下（先匹配先生效）：


| 条件                    | 双击行为                                           |
| --------------------- | ---------------------------------------------- |
| 有 `subgraphId`        | 进入子图                                           |
| 其余                    | 就地编辑 label（画布内 inline 编辑，Esc 取消 / Enter 或失焦提交） |
| 浏览模式 + 有 `subgraphId` | 进入子图                                           |
| 浏览模式 + 其余             | 无操作                                            |


子图入口优先于文本编辑，是因为「进入」是它的主要用途；它的 label 通过详情面板改。

### 8.4 指向的创建

两种入口，都落到同一个选择器：

1. 详情面板 →「添加指向」按钮。
2. 右键节点 →「设为指向目标」（两步式：先在目标节点上执行此项记为待选，再在源节点上「粘贴为指向」）。适合目标已经在眼前的场景，仅用于内部指向。

选择器（新增 `NodeRefPicker`）分两个 Tab，对应两类指向。**Tab 之间是替换关系不是叠加**——切到另一个 Tab 并确认，就把原来的 `ref` 整个换掉，这在 UI 上直接体现了 6.1 的互斥语义。已有指向时，打开选择器默认停在当前 `kind` 对应的 Tab。

**Tab 一：图集内节点**

```
┌────────────────────────────────┐
│ [搜索图集内节点…]                │
├────────────────────────────────┤
│ 根图 / 架构 / 服务层             │
│   ● 鉴权中心                    │
│   ● 网关                       │
│ 根图 / 数据模型                  │
│   ● 用户表                      │
└────────────────────────────────┘
```

- 按图分组、显示图的完整路径（复用 `getGraphPath`），因为同名节点在不同图里很常见。
- 搜索匹配 label 与 description。
- 排除源节点自身。
- 选定后写入 `{ kind: 'node', graphId, nodeId }`，同时把目标 label 写进 `labelSnapshot`。
- **候选范围仅限已加载的图**。走选择器选出来的目标，在选中那一刻必然存在，这是让「不做校验」在日常使用中不出问题的关键。
- 底部提供「手动输入 id」兜底入口（填 `graphId` + `nodeId`），用于目标图尚未加载、或从别处复制来 id 的场景。**手填不做任何校验**，填错就是点击时报错。

**Tab 二：外部链接**

```
┌────────────────────────────────┐
│ 网址  [https://…            ]  │
│ 备注  [可选，显示在角标提示上  ]  │
│                                │
│ ⚠ 仅支持 http / https           │
└────────────────────────────────┘
```

- 确认时用 `new URL()` 解析并校验协议属于 `http:` / `https:`，非法则就地报错、不写入（6.3 安全三条的第一道）。
- 用户只填 `example.com` 这种无协议的写法时，**自动补** `https://` **再校验**，不要直接判失败——这是最常见的输入形态。
- 写入 `{ kind: 'url', href, labelSnapshot }`。`labelSnapshot` 取用户填的备注；留空则取主机名，保证角标提示上总有可读文案。



### 8.5 右键菜单

新增画布右键菜单（现在没有）：


| 上下文 | 菜单项                                                |
| --- | -------------------------------------------------- |
| 节点  | 编辑标签 / 复制 / 复制格式 / 删除 / 锁定 / 设为指向目标 / 收藏为模板 / 置顶置底 |
| 多选  | 对齐（左中右上中下）/ 等距分布 / 编组 / 批量样式 / 批量删除                |
| 空白  | 粘贴 / 全选 / 适配视图                                     |




### 8.6 复制粘贴

cell 序列化为 JSON 放进剪贴板（`text/plain` 存人类可读摘要，自定义 MIME 存完整数据，便于跨标签页粘贴）。id 一律重新生成；选区内部的边一并复制并重映射两端；`ref` / `subgraphId` 按 6.5 的规则处理。

### 8.7 快捷键


| 快捷键                      | 行为                      |
| ------------------------ | ----------------------- |
| `Cmd/Ctrl + C / V / X`   | 复制 / 粘贴 / 剪切            |
| `Cmd/Ctrl + D`           | 原地复制（偏移 16px）           |
| `Cmd/Ctrl + Alt + C / V` | 复制格式 / 粘贴格式             |
| `F2` / `Enter`           | 编辑选中节点标签                |
| `Delete` / `Backspace`   | 删除（现有）                  |
| `Cmd/Ctrl + A`           | 全选                      |
| `Cmd/Ctrl + G`           | 编组                      |
| 方向键                      | 移动 1px，`Shift` 加速到 10px |
| `Alt` + 拖拽               | 拖出副本                    |
| `Shift` + 拖拽             | 约束单轴移动                  |


---



## 9. 分期与改造清单



### 9.1 分期


| 期   | 目标        | 内容                                                                                                            |
| --- | --------- | ------------------------------------------------------------------------------------------------------------- |
| 一   | 模型落地，能力对齐 | 统一 cell 模型；内置几何形状（8 种）；固定端口（四向）；形状库面板；格式面板基础项（填充/描边/字体）；**指向全链路**（两类数据、角标、双 Tab 选择器、跳转与开链、协议白名单、失败提示）         |
| 二   | 表达力       | 扩展几何形状（note/document/cylinder/callout/subprocess）；浮动连接 + perimeter；**表格节点（内嵌网格 `data.table`）**；容器与分组；泳道；富文本标签 + sanitize；右键菜单；复制粘贴与格式刷；旋转 |
| 三   | 可扩展与规模    | Stencil JSON 解释器；用户自定义形状库（后端）；乐观锁 `rev`；自定义边样式与路由；可选「内嵌表 → 容器表」升级 |


指向放在第一期，是因为它是本项目的产品差异点；放弃校验之后它的实现成本也不高——数据、一个角标、一个选择器、一次跳转，没有索引与一致性维护。外部链接与内部指向共用这套壳，增量只有一个 Tab、一次 URL 校验和一次 `window.open`。

### 9.2 第一期文件级改造清单

项目尚未上线，**没有存量数据需要迁移**：现有 `basic` / `graph` 两个类型直接删掉重写，不保留读取兼容层，不做导出格式版本升级。


| 文件                                             | 改动                                                                                                                                                                                                             |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/types/index.ts`                           | `MindCellData` / `StyleDict` / `NodeRef`（`node` | `url` 判别联合）/ `PortConstraint`；`MindNode` 收敛为 `MindCell`；移除 `BasicNodeData` / `GraphNodeData` / `MindNodeType`                                                |
| `src/flow/shapes/`（新增）                         | `registry.ts` 注册表；`builtin.ts` 内置几何；`ports.ts` 端口预设；`perimeter.ts` 落点算法                                                                                                                                        |
| `src/flow/CellNode.tsx`（新增）                    | 通用节点组件：SVG 轮廓 + 标签区 + 端口 + 能力角标                                                                                                                                                                                |
| `src/flow/nodeTypes.ts`                        | 改为 `{ cell, text, group }`，不再随形状增长                                                                                                                                                                             |
| `src/flow/BasicNode.tsx` / `GraphNode.tsx`     | 删除，能力并入 `CellNode`                                                                                                                                                                                             |
| `src/features/workspace/NodePalette.tsx`       | 重构为注册表驱动的形状库面板（分组、搜索、收藏）                                                                                                                                                                                       |
| `src/features/workspace/FormatPanel.tsx`（新增）   | 样式编辑面板，与详情面板并列 Tab                                                                                                                                                                                             |
| `src/features/workspace/NodeRefPicker.tsx`（新增） | 双 Tab 选择器：图集内节点（含手填 id 兜底）/ 外部链接（URL 输入 + 协议校验）                                                                                                                                                                |
| `src/features/workspace/NodeDetailDrawer.tsx`  | 增加指向区块（添加/清除/跳转），按 `kind` 分别展示目标路径或链接地址；子图入口改读 `subgraphId`                                                                                                                                                    |
| `src/utils/url.ts`（新增）                         | `normalizeHref`（缺协议补 `https://`）与 `isSafeHref`（`http:` / `https:` 白名单），写入与渲染共用                                                                                                                                 |
| `src/features/workspace/CanvasArea.tsx`        | 双击语义按能力分派；角标点击按 `kind` 分派（浏览模式直接触发，编辑模式需 `Cmd/Ctrl`）；拖拽载荷改为模板 JSON；接入 `NodeResizer`                                                                                                                            |
| `src/stores/workspaceStore.ts`                 | `addNode` 改为按模板实例化；新增 `updateNodeStyle` / `setNodeRef` / `clearNodeRef`；新增 `followRef`（按 `kind` 分派：内部按目录落位复用 `openGraph`，外部经白名单后 `window.open(href, '_blank', 'noopener,noreferrer')`）；新增 `navHistory` 与「← 返回」 |
| `src/services/importExport.ts`                 | 仅 `kind === 'node'` 的 `ref` 随 id 重映射（图集）/ 清空（单图）；`kind === 'url'` 原样保留                                                                                                                                         |
| `doc/02-api-design.md`                         | 补充节点 schema 与 style 透传契约                                                                                                                                                                                       |


开发期本地 localStorage 里的旧数据不做兼容，清掉重建即可。

---



## 10. 关键决策回顾


| 决策          | 选择                              | 理由                                                     |
| ----------- | ------------------------------- | ------------------------------------------------------ |
| 类型系统        | 弱类型 cell + 形状注册表                | 加形状不动数据模型；外观与语义解耦                                      |
| 子图入口 / 指向   | 能力标记而非节点类型                      | 二者可与任意形状正交组合，避免类型爆炸                                    |
| style 载体    | JSON object                     | 存储层本就是 JSON；保留类型；利于 diff                               |
| style 兼容    | 未知 key 忽略渲染但原样保留                | 弱类型模型长期演进的前提                                           |
| 节点尺寸        | 显式几何 + NodeResizer              | 形状路径与端口坐标都依赖明确宽高                                       |
| 连接点         | 固定端口为主，浮动连接为辅                   | 固定端口简单稳定；浮动解决非矩形穿帮                                     |
| 指向基数        | 单向、最多一个                         | 无反向边、无级联、无双向一致性维护                                      |
| 内部指向 / 外部链接 | 同一 `ref` 字段上的判别联合               | 互斥由结构保证而非校验规则；渲染与跳转都是穷尽 switch，可扩展第三类                  |
| 指向目标校验      | 不校验，点击时报错                       | 后端零改动：无索引表、无跨图查询、无级联                                   |
| 外链协议        | 白名单 `http` / `https`，写入与渲染各校验一次 | 图集可发布给陌生人浏览，`javascript:` 即存储型 XSS；后端透传不校验，前端不能信任读到的数据 |
| 节点存储粒度      | 图为单位全量 JSON                     | 与现有编辑与保存模型一致；开放 schema 存不进关系表                          |
| 表格第一期       | 单 cell + `data.table` 内嵌网格         | StyleDict 不能存数组；容器未就绪前避免三级父子；预留升级到 tableRow/cell     |


后端接口设计见 [07-graph-api.md](./07-graph-api.md)。