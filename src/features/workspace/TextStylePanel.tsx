import type { ReactNode } from 'react';
import Select from '../../components/Select';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import ColorSwatch from './ColorSwatch';

const FONT_FAMILY_GROUPS: { group: string; fonts: { value: string; label: string }[] }[] = [
  {
    group: '推荐',
    fonts: [
      { value: '', label: '默认' },
      { value: 'Space Grotesk, "Noto Sans SC", ui-sans-serif, system-ui, sans-serif', label: 'Space Grotesk' },
      { value: 'Inter, "Noto Sans SC", ui-sans-serif, system-ui, sans-serif', label: 'Inter' },
      { value: '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif', label: 'Noto Sans SC' },
    ],
  },
  {
    group: '无衬线',
    fonts: [
      { value: 'DM Sans, "Noto Sans SC", ui-sans-serif, sans-serif', label: 'DM Sans' },
      { value: 'Outfit, "Noto Sans SC", ui-sans-serif, sans-serif', label: 'Outfit' },
      { value: '"IBM Plex Sans", "Noto Sans SC", ui-sans-serif, sans-serif', label: 'IBM Plex Sans' },
      {
        value: 'ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
        label: '系统无衬线',
      },
    ],
  },
  {
    group: '衬线',
    fonts: [
      { value: '"Source Serif 4", "Noto Serif SC", ui-serif, Georgia, serif', label: 'Source Serif 4' },
      { value: '"Noto Serif SC", "Songti SC", SimSun, serif', label: 'Noto Serif SC' },
      { value: '"ZCOOL XiaoWei", "Noto Serif SC", serif', label: '站酷小薇' },
      { value: 'ui-serif, Georgia, "Times New Roman", "Songti SC", serif', label: '系统衬线' },
    ],
  },
  {
    group: '等宽',
    fonts: [
      { value: '"JetBrains Mono", "Noto Sans SC", ui-monospace, monospace', label: 'JetBrains Mono' },
      { value: '"Fira Code", "Noto Sans SC", ui-monospace, monospace', label: 'Fira Code' },
      {
        value: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        label: '系统等宽',
      },
    ],
  },
];

const inputCls =
  'w-full rounded-md border border-line-strong bg-surface-1 px-2 py-1.5 text-sm text-fg outline-none focus:border-accent';

const iconBtn = (active: boolean) =>
  `flex size-8 items-center justify-center rounded-md border text-sm font-semibold transition-colors ${
    active
      ? 'border-accent bg-accent/15 text-accent'
      : 'border-line-strong text-fg-mute hover:bg-surface-3 hover:text-fg'
  }`;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2 border-b border-line pb-4 last:border-b-0 last:pb-0">
      <p className="text-xs font-medium text-fg-mute">{title}</p>
      {children}
    </section>
  );
}

function AlignIcon({ kind }: { kind: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' }) {
  if (kind === 'left') {
    return (
      <svg viewBox="0 0 16 16" className="size-5" fill="currentColor">
        <rect x="2" y="3" width="12" height="1.5" rx="0.5" />
        <rect x="2" y="7" width="8" height="1.5" rx="0.5" />
        <rect x="2" y="11" width="10" height="1.5" rx="0.5" />
      </svg>
    );
  }
  if (kind === 'center') {
    return (
      <svg viewBox="0 0 16 16" className="size-5" fill="currentColor">
        <rect x="2" y="3" width="12" height="1.5" rx="0.5" />
        <rect x="4" y="7" width="8" height="1.5" rx="0.5" />
        <rect x="3" y="11" width="10" height="1.5" rx="0.5" />
      </svg>
    );
  }
  if (kind === 'right') {
    return (
      <svg viewBox="0 0 16 16" className="size-5" fill="currentColor">
        <rect x="2" y="3" width="12" height="1.5" rx="0.5" />
        <rect x="6" y="7" width="8" height="1.5" rx="0.5" />
        <rect x="4" y="11" width="10" height="1.5" rx="0.5" />
      </svg>
    );
  }
  if (kind === 'top') {
    return (
      <svg viewBox="0 0 16 16" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2.5 3.5h11" strokeWidth="2" />
        <path d="M8 13.5V6.5M5.5 8.5 8 6l2.5 2.5" />
      </svg>
    );
  }
  if (kind === 'bottom') {
    return (
      <svg viewBox="0 0 16 16" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2.5 12.5h11" strokeWidth="2" />
        <path d="M8 2.5v7M5.5 7.5 8 10l2.5-2.5" />
      </svg>
    );
  }
  // middle
  return (
    <svg viewBox="0 0 16 16" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 8h11" strokeWidth="2" />
      <path d="M8 2.5v3.2M5.8 4.4 8 5.8l2.2-1.4" />
      <path d="M8 13.5v-3.2M5.8 11.6 8 10.2l2.2 1.4" />
    </svg>
  );
}

function DirectionIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-5" fill="currentColor">
      <rect x="4" y="2" width="1.5" height="12" rx="0.5" />
      <rect x="7.25" y="2" width="1.5" height="9" rx="0.5" />
      <rect x="10.5" y="2" width="1.5" height="11" rx="0.5" />
    </svg>
  );
}

function ReverseDirectionIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 5.5h8.5" />
      <path d="M10 3.5 12.5 5.5 10 7.5" />
      <path d="M12 10.5H3.5" />
      <path d="M6 8.5 3.5 10.5 6 12.5" />
    </svg>
  );
}

function WrapIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d="M2 4.5h10a2 2 0 0 1 0 4H7" strokeLinecap="round" />
      <path d="M8.5 7 7 8.5 8.5 10" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2 12.5h6" strokeLinecap="round" />
    </svg>
  );
}

/** 文本样式面板：字体 / 颜色 / 间距（透明度跟随节点样式） */
export default function TextStylePanel() {
  const graphs = useWorkspaceStore((s) => s.graphs);
  const activeGraphId = useWorkspaceStore((s) => s.activeGraphId);
  const selectedNodeId = useWorkspaceStore((s) => s.selectedNodeId);
  const updateNodeStyle = useWorkspaceStore((s) => s.updateNodeStyle);

  const graph = activeGraphId ? graphs[activeGraphId] : null;
  const node = graph?.nodes.find((n) => n.id === selectedNodeId);
  if (!node) return null;

  const style = node.data.style;
  const fontColorOn = style.fontColor !== 'none';
  const labelBgOn = Boolean(style.labelBackgroundColor) && style.labelBackgroundColor !== 'none';
  const labelBorderOn = Boolean(style.labelBorderColor) && style.labelBorderColor !== 'none';

  return (
    <div className="space-y-4 p-4">
      {(String(style.shape) === 'table' || style.container === true) && (
        <p className="rounded-md border border-line bg-surface-1 px-2.5 py-2 text-[11px] leading-relaxed text-fg-faint">
          当前选中的是容器/表格外框，文本样式作用于<strong className="text-fg-mute">标题栏</strong>
          。要改格子里的字，请先点选某个单元格。
        </p>
      )}
      {String(style.shape) === 'tableCell' && (
        <p className="rounded-md border border-line bg-surface-1 px-2.5 py-2 text-[11px] leading-relaxed text-fg-faint">
          当前为单元格，文本样式仅作用于本格。
        </p>
      )}
      <Section title="文本">
        <Select
          aria-label="字体"
          value={String(style.fontFamily ?? '')}
          onChange={(v) => updateNodeStyle(node.id, { fontFamily: v })}
          display={
            <span style={{ fontFamily: String(style.fontFamily || 'inherit') }}>
              {FONT_FAMILY_GROUPS.flatMap((g) => g.fonts).find(
                (f) => f.value === String(style.fontFamily ?? ''),
              )?.label ?? '默认'}
            </span>
          }
          groups={FONT_FAMILY_GROUPS.map((g) => ({
            label: g.group,
            options: g.fonts.map((f) => ({
              value: f.value,
              label: f.label,
              render: <span style={{ fontFamily: f.value || 'inherit' }}>{f.label}</span>,
            })),
          }))}
        />

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="粗体"
            className={iconBtn(Boolean(style.bold))}
            onClick={() => updateNodeStyle(node.id, { bold: !style.bold })}
          >
            <span className="text-lg leading-none font-bold">B</span>
          </button>
          <button
            type="button"
            title="斜体"
            className={iconBtn(Boolean(style.italic))}
            onClick={() => updateNodeStyle(node.id, { italic: !style.italic })}
          >
            <svg viewBox="0 0 16 16" className="size-5" aria-hidden>
              <text
                x="8"
                y="12.5"
                textAnchor="middle"
                fill="currentColor"
                fontFamily="Georgia, 'Times New Roman', 'Songti SC', serif"
                fontStyle="italic"
                fontWeight="600"
                fontSize="15"
              >
                I
              </text>
            </svg>
          </button>
          <button
            type="button"
            title="下划线"
            className={iconBtn(Boolean(style.underline))}
            onClick={() => updateNodeStyle(node.id, { underline: !style.underline })}
          >
            <span className="text-lg leading-none font-semibold underline">U</span>
          </button>
          <div className="relative ml-auto w-20">
            <input
              type="number"
              min={10}
              max={48}
              className={`${inputCls} pr-7`}
              value={Number(style.fontSize ?? 13)}
              onChange={(e) => updateNodeStyle(node.id, { fontSize: Number(e.target.value) })}
            />
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-fg-faint">
              px
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1">
            {(['left', 'center', 'right'] as const).map((a) => (
              <button
                key={a}
                type="button"
                title={a === 'left' ? '左对齐' : a === 'center' ? '水平居中' : '右对齐'}
                className={iconBtn((style.align ?? 'center') === a)}
                onClick={() => updateNodeStyle(node.id, { align: a })}
              >
                <AlignIcon kind={a} />
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            {(['top', 'middle', 'bottom'] as const).map((v) => (
              <button
                key={v}
                type="button"
                title={v === 'top' ? '顶对齐' : v === 'middle' ? '垂直居中' : '底对齐'}
                className={iconBtn((style.verticalAlign ?? 'middle') === v)}
                onClick={() => updateNodeStyle(node.id, { verticalAlign: v })}
              >
                <AlignIcon kind={v} />
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              title={(style.whiteSpace ?? 'wrap') === 'wrap' ? '换行（开）' : '换行（关）'}
              className={iconBtn((style.whiteSpace ?? 'wrap') === 'wrap')}
              onClick={() =>
                updateNodeStyle(node.id, {
                  whiteSpace: (style.whiteSpace ?? 'wrap') === 'wrap' ? 'nowrap' : 'wrap',
                })
              }
            >
              <WrapIcon />
            </button>
            <button
              type="button"
              title={
                String(style.textDirection) === 'vertical' ? '竖向书写（开）' : '竖向书写（关）'
              }
              className={iconBtn(String(style.textDirection) === 'vertical')}
              onClick={() =>
                updateNodeStyle(node.id, {
                  textDirection:
                    String(style.textDirection) === 'vertical' ? 'horizontal' : 'vertical',
                })
              }
            >
              <DirectionIcon />
            </button>
            <button
              type="button"
              title={style.textReverse ? '反向书写（开）' : '反向书写（关）'}
              className={iconBtn(Boolean(style.textReverse))}
              onClick={() =>
                updateNodeStyle(node.id, { textReverse: !style.textReverse })
              }
            >
              <ReverseDirectionIcon />
            </button>
          </div>
        </div>
      </Section>

      <Section title="颜色">
        <div className="flex items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-fg">
            <input
              type="checkbox"
              checked={fontColorOn}
              onChange={(e) =>
                updateNodeStyle(node.id, {
                  fontColor: e.target.checked
                    ? style.fontColor && style.fontColor !== 'none'
                      ? style.fontColor
                      : 'fg'
                    : 'none',
                })
              }
            />
            字体颜色
          </label>
          <ColorSwatch
            value={fontColorOn ? (style.fontColor ?? 'fg') : 'fg'}
            fallback="var(--color-fg)"
            disabled={!fontColorOn}
            onChange={(hex) => updateNodeStyle(node.id, { fontColor: hex })}
          />
        </div>

        <div className="flex items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-fg">
            <input
              type="checkbox"
              checked={labelBgOn}
              onChange={(e) =>
                updateNodeStyle(node.id, {
                  labelBackgroundColor: e.target.checked
                    ? style.labelBackgroundColor && style.labelBackgroundColor !== 'none'
                      ? style.labelBackgroundColor
                      : 'surface-3'
                    : 'none',
                })
              }
            />
            背景色
          </label>
          <ColorSwatch
            value={labelBgOn ? style.labelBackgroundColor : 'surface-3'}
            fallback="var(--color-surface-3)"
            disabled={!labelBgOn}
            onChange={(hex) => updateNodeStyle(node.id, { labelBackgroundColor: hex })}
          />
        </div>

        <div className="flex items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-fg">
            <input
              type="checkbox"
              checked={labelBorderOn}
              onChange={(e) =>
                updateNodeStyle(node.id, {
                  labelBorderColor: e.target.checked
                    ? style.labelBorderColor && style.labelBorderColor !== 'none'
                      ? style.labelBorderColor
                      : 'line-strong'
                    : 'none',
                })
              }
            />
            边框颜色
          </label>
          <ColorSwatch
            value={labelBorderOn ? style.labelBorderColor : 'line-strong'}
            fallback="var(--color-line-strong)"
            disabled={!labelBorderOn}
            onChange={(hex) => updateNodeStyle(node.id, { labelBorderColor: hex })}
          />
        </div>
      </Section>

      <Section title="间距">
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <input
              type="number"
              min={0}
              max={64}
              className={inputCls}
              value={Number(style.spacingTop ?? 0)}
              onChange={(e) => updateNodeStyle(node.id, { spacingTop: Number(e.target.value) })}
            />
            <span className="mt-0.5 block text-center text-[11px] text-fg-faint">上</span>
          </label>
          <label className="block">
            <input
              type="number"
              min={0}
              max={64}
              className={inputCls}
              value={Number(style.spacingBottom ?? 0)}
              onChange={(e) => updateNodeStyle(node.id, { spacingBottom: Number(e.target.value) })}
            />
            <span className="mt-0.5 block text-center text-[11px] text-fg-faint">下</span>
          </label>
          <label className="block">
            <input
              type="number"
              min={0}
              max={64}
              className={inputCls}
              value={Number(style.spacingLeft ?? 0)}
              onChange={(e) => updateNodeStyle(node.id, { spacingLeft: Number(e.target.value) })}
            />
            <span className="mt-0.5 block text-center text-[11px] text-fg-faint">左</span>
          </label>
          <label className="block">
            <input
              type="number"
              min={0}
              max={64}
              className={inputCls}
              value={Number(style.spacingRight ?? 0)}
              onChange={(e) => updateNodeStyle(node.id, { spacingRight: Number(e.target.value) })}
            />
            <span className="mt-0.5 block text-center text-[11px] text-fg-faint">右</span>
          </label>
        </div>
      </Section>
    </div>
  );
}
