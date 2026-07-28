# Flydeer Struct Mind Web

飞天小鹭 · 结构化思维导图的 Web 前端项目。

相较于传统的单张思维导图，支持**跨图节点链接**与**图与图的嵌套**（节点的类型可以是图），强调单张思维图在整套体系中的全局定位。部署于 `www.flydeer.com/struct-mind`。

## 技术栈

- React 19 + TypeScript + Vite（base 为 `/struct-mind/`）
- [@xyflow/react](https://reactflow.dev/)（React Flow）绘制画布
- Tailwind CSS 4 + zustand
- 第一阶段数据存储于浏览器 localStorage，支持 JSON 导入导出；后端接口设计见 [doc/02-api-design.md](doc/02-api-design.md)

## 开发

```bash
npm install

# 启动开发服务器，访问 http://localhost:5173/struct-mind/
npm run dev

# 类型检查 + 生产构建
npm run build

# 预览构建产物
npm run preview
```

## 目录结构

```
doc/          需求与接口文档
doc-plan/     对需求的理解与 UI 设计（与 doc 编号对齐）
src/
├── app/        入口路由（basename=/struct-mind）
├── pages/      首页、工作区页
├── features/   atlas（图集）与 workspace（工作区）业务组件
├── components/ 通用 UI 组件
├── flow/       React Flow 自定义节点与类型注册
├── stores/     zustand 状态（atlasStore / workspaceStore）
├── services/   StorageProvider 存储抽象与 JSON 导入导出
├── types/      数据模型类型定义
└── utils/
```

## 核心概念

- **图集（Atlas）**：思维导图的集合，独立工作区，关联关系的边界。
- **图（Graph）**：节点与连线构成，可通过「图节点」互相嵌套，形成类似文件路径的层级定位（工作区顶部面包屑）。
- **工作模式**：编辑模式（增删改节点连线）与浏览模式（只读浏览、双击图节点跳转子图）。

## 致谢

画布节点的设计哲学参考了 [draw.io](https://www.drawio.com/) / [diagrams.net](https://app.diagrams.net/)（[jgraph/drawio](https://github.com/jgraph/drawio)）在统一图元模型、样式与形状分离、以及连接点契约等方面的思路。我们从中受益良多，在此感谢 draw.io Ltd、draw.io AG 及贡献者们将相关设计以开源方式呈现。

本项目的画布基于 React Flow 独立实现，**并未内嵌或再分发** draw.io 源码。draw.io、diagrams.net 及相关标识归其权利人所有。

节点设计调研详见 [doc-plan/04-drawio-nodes.md](doc-plan/04-drawio-nodes.md)。

## 许可证

本项目基于 [MIT License](LICENSE) 开源。
