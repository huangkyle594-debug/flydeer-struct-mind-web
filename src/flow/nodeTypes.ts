import type { NodeTypes } from '@xyflow/react';
import BasicNode from './BasicNode';
import GraphNode from './GraphNode';

// 必须定义在模块作用域，避免每次渲染生成新对象导致 React Flow 重挂载
export const nodeTypes: NodeTypes = {
  basic: BasicNode,
  graph: GraphNode,
};
