import { ViewportPortal } from '@xyflow/react';
import type { GuideLine } from '../../flow/alignmentGuides';

/** 拖拽对齐参考线：画布坐标系内的 1px 亮线 */
export default function GuideOverlay({ lines }: { lines: GuideLine[] }) {
  if (lines.length === 0) return null;
  return (
    <ViewportPortal>
      {lines.map((g, i) => (
        <div
          key={`${g.orientation}-${i}`}
          className="pointer-events-none absolute"
          style={{
            zIndex: 10_000,
            background: 'var(--color-accent)',
            boxShadow: '0 0 3px var(--color-accent)',
            ...(g.orientation === 'v'
              ? {
                  left: g.at,
                  top: g.from - 8,
                  width: 1,
                  height: g.to - g.from + 16,
                }
              : {
                  left: g.from - 8,
                  top: g.at,
                  width: g.to - g.from + 16,
                  height: 1,
                }),
          }}
        />
      ))}
    </ViewportPortal>
  );
}
