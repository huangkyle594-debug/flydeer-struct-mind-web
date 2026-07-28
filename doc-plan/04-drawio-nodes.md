# draw.io（diagrams.net）节点体系调研

> 调研对象：[https://app.diagrams.net/](https://app.diagrams.net/)（draw.io）  
> 目的：理解其节点的定义、属性、分类与设计方法，作为本项目（React Flow 结构化思维导图）扩展节点类型时的参考。  
> 文件编号与 `doc/` / `doc-plan/` 对齐。

---

## 1. 核心结论（先看这节）

draw.io 里的「节点」不是独立的 React 组件，而是统一的图元模型 `mxCell`：

| 角色 | 判定 | 对应概念 |
|------|------|----------|
| Vertex（顶点 / 形状） | `vertex="1"` | 我们说的「节点」 |
| Edge（边 / 连接线） | `edge="1"` | 连线 |
| Group / Container | `vertex="1"` + 子 cell 的 `parent` 指向它 | 容器 / 分组 |
| Layer | `parent="0"`，无 vertex/edge | 图层 |

**设计哲学可以概括为三层分离：**

1. **结构层（Cell）**：id、父子、几何、标签、是否可连接  
2. **外观层（Style string）**：`shape=`、颜色、圆角、字体等，分号分隔的 `key=value`  
3. **几何模板层（Stencil XML / Shape 注册）**：复杂外形的路径、连接点、绘制指令

对本项目的启示：React Flow 的 `type` + `data` + 自定义组件，大致对应 draw.io 的「注册形状」+「cell 数据」+「style」；扩展节点时宜先定 **类型语义**，再定 **几何/外观**，最后定 **连接点（Handle）**。

---

## 2. 节点如何被定义

### 2.1 文件 / 运行时模型

最小图结构（每个「节点」都是一个 `mxCell`）：

```xml
<mxGraphModel>
  <root>
    <mxCell id="0" />                          <!-- 根 -->
    <mxCell id="1" parent="0" />               <!-- 默认图层 -->
    <mxCell id="2" value="Hello"
            style="rounded=1;whiteSpace=wrap;html=1;fillColor=#DAE8FC;strokeColor=#6C8EBF;"
            vertex="1" parent="1">
      <mxGeometry x="100" y="100" width="120" height="60" as="geometry" />
    </mxCell>
  </root>
</mxGraphModel>
```

关键字段：

| 字段 | 含义 |
|------|------|
| `id` | 图内唯一标识 |
| `value` | 标签文本；`html=1` 时可含 HTML |
| `style` | 外观与行为的样式串 |
| `vertex` / `edge` | 互斥：节点 vs 连线 |
| `parent` | 所属图层或容器 |
| `mxGeometry` | `x/y/width/height`（边还可有控制点） |
| `source` / `target` | 仅边：连接两端 cell id |

可选元数据包装（`UserObject`）：超链接、tooltip、tags、占位符属性（`%name%`）等，业务属性可挂在标签外层，而不污染几何。

### 2.2 形状的三种实现路径

draw.io 用**同一套 cell 模型**，但「外形」有三种来源：

```
┌─────────────────────────────────────────────────────────┐
│  mxCell (vertex)                                        │
│    ├── style: shape=xxx; fillColor=...; perimeter=...   │
│    └── 外形解析：                                        │
│          ① 内置 JS Shape（rectangle / ellipse / ...）    │
│          ② 扩展 Shape（Shapes.js 注册：cube / note / …） │
│          ③ Stencil XML（库图标 / 自定义 shape）          │
└─────────────────────────────────────────────────────────┘
```

#### ① 内置几何形状（mxGraph core）

通过 style 中的形状名指定，例如 `ellipse`、`rhombus`、`shape=cylinder`。  
渲染器按注册的 Shape 类画边框；`perimeter` 决定连线落点如何贴合轮廓。

#### ② 扩展形状（`mxCellRenderer.registerShape`）

draw.io 在核心之外注册了大量业务几何：`note`、`document`、`process`、`step`、`callout`、`parallelogram`、UML/泳道等。  
仍是 **代码形状**：有固定几何参数，用 cell style 调颜色与尺寸。

#### ③ Stencil（XML 模板）——真正的「自定义节点定义」

复杂图标与自定义外形用 XML `shape` 描述（类似「形状 DSL」）。官方文档：[Create custom shapes](https://www.drawio.com/docs/tutorials/custom-shapes/)、[Create and edit complex custom shapes](https://www.drawio.com/docs/manual/shapes/shape-complex-create-edit/)。

顶层结构：

```xml
<shape name="stencilName" w="100" h="50" aspect="variable" strokewidth="inherit">
  <connections>
    <constraint x="0.5" y="0" perimeter="0" name="N"/>
    <constraint x="0.5" y="1" perimeter="0" name="S"/>
    <!-- ... -->
  </connections>
  <background>
    <!-- 外轮廓；阴影通常基于 background -->
    <path>...</path>
  </background>
  <foreground>
    <fillstroke/>
    <!-- 内部装饰线、文字、图片、子 shape -->
  </foreground>
</shape>
```

| `shape` 属性 | 含义 |
|--------------|------|
| `name` | 形状唯一名（库内引用） |
| `w` / `h` | 设计坐标系（默认 100×100） |
| `aspect` | `variable`：随 cell 拉伸；`fixed`：锁定 w/h 比例 |
| `strokewidth` | 数值倍率，或 `inherit`（随缩放变、不随拉伸变） |

子结构顺序固定：`connections` → `background` → `foreground`。

**几何原语：** `rect` / `roundrect` / `ellipse` / `path`（`move` `line` `quad` `curve` `arc` `close`）。  
**绘制命令：** `stroke` / `fill` / `fillstroke`（先建路径，再声明如何上色）。  
**状态栈：** `save` / `restore`（与 Canvas 类似，用于局部改色后恢复）。  
**其它：** `text`、`image`、`include-shape`（引用子 stencil）。

库引用写法示例：

- `shape=mxgraph.flowchart.document`
- `shape=mxgraph.aws4.ec2`
- `shape=stencil(...)`（内嵌/编码后的 stencil）

### 2.3 与「形状库」（Shape Library）的关系

左侧面板的库 = **预配置的 cell 模板列表**：

- 每一项 = 默认 `style` + 默认 `geometry` +（可选）预览图 / stencil 引用  
- 拖到画布 = clone 出一个新的 `mxCell`  
- 「More Shapes」开关库；自定义库 / Scratchpad 可收藏用户形状  

因此 draw.io 的「节点类型」在产品层是 **库条目**，在数据层是 **style + geometry + value**，在渲染层才是 Shape/Stencil 实现。

---

## 3. 节点属性体系

属性分散在 **Cell 结构字段** 与 **Style 串** 两处；Style 是扩展点最多的一层。

### 3.1 结构属性（Cell / Geometry）

| 属性 | 说明 |
|------|------|
| `id` | 唯一 ID |
| `value` / label | 显示文本或 HTML |
| `parent` | 图层或容器 |
| `x, y, width, height` | 位置与尺寸 |
| `vertex` | 标记为节点 |
| `connectable` 等 | 也可落在 style 里（见行为属性） |
| UserObject 扩展 | `link`、`tooltip`、`tags`、业务键值、`placeholders` |

### 3.2 外观属性（Style · Fill / Stroke）

| 属性 | 典型值 | 说明 |
|------|--------|------|
| `fillColor` | `#RRGGBB` / `none` / `default` | 填充 |
| `gradientColor` + `gradientDirection` | 颜色 + N/S/E/W | 渐变 |
| `strokeColor` | 同上 | 描边 |
| `strokeWidth` | number | 线宽 |
| `dashed` / `dashPattern` | `0\|1` / `"8 8"` | 虚线 |
| `opacity` / `fillOpacity` / `strokeOpacity` | 0–100 | 透明度 |
| `shadow` / `glass` | `0\|1` | 阴影 / 玻璃高光 |

### 3.3 几何与外形属性

| 属性 | 说明 |
|------|------|
| `shape` | 形状类型（核心 / 扩展 / stencil 路径） |
| `perimeter` | 连接落点算法，须与外形匹配（如椭圆用 `ellipsePerimeter`） |
| `rounded` / `arcSize` | 圆角矩形 |
| `aspect` | `fixed` 保持比例（圆常用） |
| `rotation` / `direction` / `flipH` / `flipV` | 旋转与翻转 |
| `fixedSize` | 尺寸不随标签撑开 |

**设计要点：** 非矩形外形必须配对正确的 `perimeter`，否则连线会吸附到包围盒而不是可见轮廓。

### 3.4 文本与标签属性

| 属性 | 说明 |
|------|------|
| `html` | 是否 HTML 标签 |
| `whiteSpace` | `wrap` / `nowrap` |
| `fontSize` / `fontFamily` / `fontColor` / `fontStyle` | 字体（`fontStyle` 为位掩码：1 粗、2 斜、4 下划） |
| `align` / `verticalAlign` | 框内对齐 |
| `labelPosition` / `verticalLabelPosition` | 标签相对形状的位置（可贴外侧） |
| `spacing*` | 内边距 |
| `overflow` | `visible` / `hidden` / `fill` / `width` |

### 3.5 连接点属性

**全局 / 边侧：**

| 属性 | 说明 |
|------|------|
| `exitX/Y`、`entryX/Y` | 相对坐标 0–1，出/入点 |
| `exitDx/Dy`、`entryDx/Dy` | 像素偏移 |
| `exitPerimeter` / `entryPerimeter` | 是否投影到周界 |
| `portConstraint` | 限制可连接方位 |

**Stencil 固定端口：** `<constraint x y perimeter name/>`  
相对 bounds；`perimeter=1` 时从中心经 (x,y) 外推到轮廓交点。悬停显示绿色固定连接点。

### 3.6 容器属性

| 属性 | 说明 |
|------|------|
| `container=1` | 可作为父节点容纳子 cell |
| `swimlane` + `startSize` | 泳道头高度 |
| `collapsible` / `foldable` | 折叠 |
| `childLayout` | `stackLayout` / `treeLayout` / `flowLayout` |
| `resizeParent` 等 | 父子尺寸联动 |
| `group` 样式类 | 透明分组容器（常配 `pointerEvents=0`） |

### 3.7 行为属性

| 属性 | 默认倾向 | 说明 |
|------|----------|------|
| `movable` / `resizable` / `rotatable` | 1 | 交互能力 |
| `editable` / `deletable` / `cloneable` | 1 | 编辑能力 |
| `connectable` | 1 | 是否可连线 |
| `autosize` | 0 | 按内容自适应 |
| `pointerEvents` | 1 | 是否接收指针 |

### 3.8 样式类（Style Class）

Style 串可带**无 `=` 的裸 token**，一次套用多组属性，例如：

- 形状类：`ellipse`、`rhombus`、`swimlane`、`text`、`image`、`group`
- 主题色类：`blue` / `green` / `red` …（预设 fill + stroke + 可选 shadow/glass）

示例：`ellipse;whiteSpace=wrap;html=1;fillColor=#F8CECC;strokeColor=#B85450;`

完整 Style 参考：[Style reference for AI diagram generation](https://www.drawio.com/docs/reference/diagram-generation/style-reference/)。

---

## 4. 节点分类

draw.io 的分类是 **产品库维度** 与 **技术实现维度** 两套，互相交叉。

### 4.1 按产品形状库（用户可见）

左侧「More Shapes」大致分组（随版本增减）：

| 大类 | 代表库 | 用途 |
|------|--------|------|
| 通用 | General、Advanced | 矩形、椭圆、文本、箭头、基础流程图 |
| 流程 | Flowchart、BPMN / BPMN 2.0 | 流程、网关、事件、活动 |
| 软件 | UML、UML 2.5、ER、Mockup、EIP | 结构/行为建模、线框 |
| 云与网络 | AWS、Azure、GCP、Cisco、Kubernetes、Network | 架构图图标 |
| 工程 | Electrical、PID、Floorplan | 专业符号 |
| 其它 | Lean Mapping、Salesforce、iOS/Android 等 | 领域专用 |

库条目本质是 **领域语义 + 默认 style 模板**，不是另一套数据模型。

### 4.2 按技术实现

| 类别 | 例子 | 特点 |
|------|------|------|
| 基础几何 | rectangle、ellipse、rhombus、hexagon | 参数少，靠 style 调色 |
| 扩展几何 | note、document、process、step、callout、cylinder3 | JS Shape，有专用几何参数 |
| 容器型 | swimlane、table、group、`container=1` | 有父子与布局语义 |
| 图标型 Stencil | `mxgraph.aws4.*`、`mxgraph.azure.*` | XML 路径 + 固定连接点，多色可配置 |
| 文本型 | `text`、纯 label | 无填充/描边，偏标注 |
| 图片型 | `shape=image;image=...` | 外链或 data URI |

### 4.3 按图论 / 交互角色

| 角色 | 特征 |
|------|------|
| 普通顶点 | 可连线、可移动、带标签 |
| 容器 / 泳道 | 子节点相对坐标；可折叠 |
| 分组 | 逻辑聚合，常不捕获连线事件 |
| 端口节点 | 子 cell 作为固定连接口（高级用法） |
| 边（对照） | `edge=1`，路由与箭头样式独立一套 |

### 4.4 流程图语义分类（领域约定，非强制类型系统）

General / Flowchart 库里的约定（产品语义，而非单独 schema）：

| 外形 | 常见语义 |
|------|----------|
| 圆角矩形 | 处理 / 步骤 |
| 菱形 | 判断 |
| 椭圆 / 圆 | 起止 |
| 平行四边形 | 输入输出 |
| 圆柱 | 数据存储 |
| 文档形 | 文档 |
| 六边形 | 准备 |
| 子过程（双边框） | 引用另一流程 |

**重要：** draw.io **没有**强制的「节点业务类型枚举」；语义靠外形约定 + 用户标签表达。这与本项目已有的显式 `type: 'basic' | 'graph'` 不同——我们更接近「强类型节点」，draw.io 更接近「弱类型 + 形状皮肤」。

---

## 5. 设计方法与交互设计

### 5.1 统一模型 + 可插拔渲染

- 所有图元共用 `mxCell`，避免节点/边/容器分裂成多套存储。  
- 新形状 = 注册 Shape 或加 Stencil，不改图模型。  
- Style 串是开放哈希表：未知 key 忽略，利于前后兼容与库扩展。

### 5.2 外形与连接解耦

- **画什么**：Shape / Stencil 路径。  
- **线落在哪**：`perimeter` 或 stencil `constraint`。  
- 非矩形必须显式配对 perimeter，否则连线「穿帮」。

### 5.3 背景 / 前景分层（Stencil）

- `background`：外轮廓，参与阴影。  
- `foreground`：内部装饰；且 background 的 fill/stroke 声明放在 foreground 开头（引擎约定）。  
- 用 `save`/`restore` 做局部样式，避免全局污染。

### 5.4 库驱动的创作体验

- 拖拽库条目 → 实例化默认 cell。  
- Scratchpad / 自定义库 = 用户沉淀的模板。  
- 格式面板改的是 **当前 cell 的 style**，不是改「类定义」（除非 Edit Shape 改 stencil）。

### 5.5 容器与层级

- 父子 `parent` + 相对几何 = 分组/泳道。  
- `childLayout` 提供简易自动排布。  
- 与本项目「图节点嵌套进另一张图」不同：draw.io 的嵌套是 **同画布父子**；我们的 `graph` 节点是 **跨画布引用**。

### 5.6 标签与数据

- 默认标签即 `value`。  
- 需要结构化字段时用 `UserObject` + placeholders（`%field%`）。  
- HTML 标签支持有限子集（b/i/u/br/div/table/font/span…）。

### 5.7 主题与多色 Stencil

- 主题色类快速统一配色。  
- 复杂 stencil 可通过 `fillColorStyles` / `strokeColorStyles` 暴露多个可编辑色槽，格式面板分别取色。

---

## 6. 与本项目（React Flow）的对照

当前本项目（见 `doc-plan/01-introduce.md`、`src/types/index.ts`）：

| 维度 | draw.io | 本项目现状 |
|------|---------|------------|
| 节点身份 | `mxCell` + style.shape | `Node.type`：`basic` \| `graph` |
| 业务数据 | value + UserObject | `data.label` / `description` / `graphId` |
| 外观 | style 串 | Tailwind 卡片组件 |
| 连接点 | perimeter / constraint | 左右 Handle |
| 形状扩展 | 注册 Shape / Stencil 库 | 新 `type` + 新组件 + `nodeTypes` 注册 |
| 嵌套 | 同画布 parent | 跨图画布的 `graph` 引用 |
| 类型系统 | 弱类型（外形即语义） | 强类型（显式 type） |

### 6.1 可借鉴的设计原则

1. **类型（语义）与皮肤（外形）分离**  
   - 例如：`type: 'process'` 固定业务字段；`shape: 'roundedRect' | 'diamond'` 或主题 token 可换肤。  
   - draw.io 把二者揉在 style 里；我们建议在 `data` 里显式拆开，便于结构化思维导图的检索与校验。

2. **连接点作为节点契约的一部分**  
   - 定义节点时同时定义 Handle 布局（四向 / 固定端口 / 随形状 perimeter）。  
   - 复杂外形不要只改 CSS，要明确「边接到哪」。

3. **库面板 = 节点模板，不是运行时类型全集**  
   - 面板条目可带默认 `data` + 默认尺寸 + 预览；真正持久化的是 type + data + position。

4. **容器 vs 图引用分开建模**  
   - 同画布分组（若以后要做）≈ draw.io container。  
   - 已有 `graph` 节点保持「进入子图」，不要用 parent 冒充跨图嵌套。

5. **Style 开放扩展，Schema 收敛核心字段**  
   - 核心：`label`、`description`、引用 id、状态等进 TypeScript 接口。  
   - 纯展示：颜色、圆角、图标进 `style` 或 `data.ui`，避免每个皮肤加一个 type。

### 6.2 建议的本项目节点扩展分层（后续开发可直接用）

```
NodeType（业务语义，有限枚举）
  ├── basic / graph / …（行为与 data schema）
  │
NodeSkin / shape（可选，外观）
  ├── card | diamond | circle | note | …
  │
NodePorts（连接契约）
  ├── left-right | four-way | custom handles
  │
NodeTemplate（左侧面板）
  └── { type, defaultData, defaultSize, preview }
```

对应 draw.io 的映射：

- NodeType ≈ 强类型化的「库语义」  
- NodeSkin ≈ `shape=` + 部分 style  
- NodePorts ≈ `perimeter` / `constraint`  
- NodeTemplate ≈ Shape Library 条目  

---

## 7. 参考资料

- 在线编辑器：[https://app.diagrams.net/](https://app.diagrams.net/)  
- 自定义形状教程：[Create custom shapes](https://www.drawio.com/docs/tutorials/custom-shapes/)  
- 复杂 Stencil 手册：[Create and edit complex custom shapes](https://www.drawio.com/docs/manual/shapes/shape-complex-create-edit/)  
- Style / 形状参考：[Style reference for AI diagram generation](https://www.drawio.com/docs/reference/diagram-generation/style-reference/)  
- mxStencil API：[mxStencil](https://jgraph.github.io/mxgraph/docs/js-api/files/shape/mxStencil-js.html)  
- Stencil XSD：[stencils.xsd](https://github.com/jgraph/mxgraph/blob/master/docs/stencils.xsd)  

---

## 8. 小结

draw.io 的节点设计是：**一个 cell 模型 + 开放 style 字典 + 可插拔 Shape/Stencil 渲染 + 形状库模板化投放**。  
它几乎不强制业务类型，而用外形约定表达语义；连接通过 perimeter/固定 constraint 与外形对齐；容器通过父子几何表达同画布层级。

对本项目下一阶段「丰富节点类型」：应保留我们已有的 **显式 NodeType**（利于结构化与跨图引用），同时吸收 draw.io 的 **皮肤可换、连接点契约、库模板化**，避免每加一种外观就注册一个全新业务 type。
