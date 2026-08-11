let measurer: HTMLDivElement | null = null;

/** 离屏测量多行文本在给定宽度下的渲染高度（autosize 用） */
export function measureLabelHeight(
  text: string,
  opts: {
    width: number;
    fontSize: number;
    fontFamily?: string;
    bold?: boolean;
    lineHeight?: number;
  },
): number {
  if (!measurer) {
    measurer = document.createElement('div');
    measurer.style.position = 'absolute';
    measurer.style.left = '-9999px';
    measurer.style.top = '0';
    measurer.style.visibility = 'hidden';
    measurer.style.whiteSpace = 'pre-wrap';
    measurer.style.wordBreak = 'break-word';
    measurer.style.pointerEvents = 'none';
    document.body.appendChild(measurer);
  }
  measurer.style.width = `${Math.max(8, opts.width)}px`;
  measurer.style.fontSize = `${opts.fontSize}px`;
  measurer.style.fontFamily = opts.fontFamily || 'inherit';
  measurer.style.fontWeight = opts.bold ? '600' : '500';
  measurer.style.lineHeight = String(opts.lineHeight ?? 1.4);
  measurer.textContent = text || ' ';
  return measurer.offsetHeight;
}
