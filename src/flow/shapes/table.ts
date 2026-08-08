import { baseStyle } from './builtin';
import { rectanglePerimeter } from './perimeter';
import { registerShape } from './registry';
import { buildTablePorts, defaultTableData } from '../tableUtils';

registerShape({
  name: 'table',
  group: '容器',
  title: '表格',
  aspect: 'variable',
  defaultSize: { w: 240, h: 160 },
  defaultStyle: {
    ...baseStyle,
    startSize: 28,
    align: 'left',
    verticalAlign: 'middle',
    spacingLeft: 6,
    spacingRight: 6,
  },
  defaultTable: defaultTableData(),
  renderMode: 'dom',
  path: (w, h) => `M 0 0 H ${w} V ${h} H 0 Z`,
  ports: (w, h, style, ctx) =>
    buildTablePorts(w, h, style, ctx?.table ?? defaultTableData()),
  perimeter: rectanglePerimeter,
});
