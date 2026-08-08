import { resolveColor, toColorInputValue } from '../../flow/styleResolve';

/** 色块 + 取色器 */
export default function ColorSwatch({
  value,
  fallback,
  disabled,
  onChange,
}: {
  value: string | number | boolean | undefined;
  fallback: string;
  disabled?: boolean;
  onChange: (hex: string) => void;
}) {
  const resolved = resolveColor(value, fallback);
  const inputValue = toColorInputValue(value, toColorInputValue(fallback));

  return (
    <label
      className={`relative flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-line-strong bg-surface-1 px-1.5 ${
        disabled ? 'pointer-events-none opacity-40' : 'hover:border-accent/50'
      }`}
      title="取色"
    >
      <span
        className="size-4 rounded-sm border border-line"
        style={{
          background:
            resolved === 'transparent'
              ? 'repeating-conic-gradient(#5c6873 0% 25%, #233039 0% 50%) 50% / 8px 8px'
              : resolved,
        }}
      />
      <svg
        viewBox="0 0 16 16"
        className="size-3.5 text-fg-mute"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        aria-hidden
      >
        <path d="M10.5 2.5 13.5 5.5 6 13H3v-3L10.5 2.5Z" />
        <path d="M9 4l3 3" />
      </svg>
      <input
        type="color"
        disabled={disabled}
        className="absolute inset-0 cursor-pointer opacity-0"
        value={inputValue}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
