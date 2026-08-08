import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  /** 选项自定义渲染；缺省显示 label */
  render?: ReactNode;
  disabled?: boolean;
}

export interface SelectGroup<T extends string = string> {
  label: string;
  options: SelectOption<T>[];
}

interface SelectProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options?: SelectOption<T>[];
  groups?: SelectGroup<T>[];
  disabled?: boolean;
  /** 触发器上显示的自定义内容；缺省为当前选项 label */
  display?: ReactNode;
  className?: string;
  triggerClassName?: string;
  'aria-label'?: string;
}

function flattenOptions<T extends string>(
  options: SelectOption<T>[] | undefined,
  groups: SelectGroup<T>[] | undefined,
): SelectOption<T>[] {
  if (groups?.length) return groups.flatMap((g) => g.options);
  return options ?? [];
}

/** 项目内自定义下拉，避免使用系统原生 select */
export default function Select<T extends string = string>({
  value,
  onChange,
  options,
  groups,
  disabled,
  display,
  className = '',
  triggerClassName = '',
  'aria-label': ariaLabel,
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const all = flattenOptions(options, groups);
  const current = all.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        onClick={() => {
          if (!disabled) setOpen((v) => !v);
        }}
        className={`flex w-full items-center gap-2 rounded-md border border-line-strong bg-surface-1 px-2 py-1.5 text-left text-sm text-fg outline-none hover:border-accent/50 focus:border-accent disabled:pointer-events-none disabled:opacity-40 ${triggerClassName}`}
      >
        <span className="min-w-0 flex-1 truncate">
          {display ?? current?.render ?? current?.label ?? '请选择'}
        </span>
        <svg
          viewBox="0 0 12 12"
          className={`size-3 shrink-0 text-fg-faint transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden
        >
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>

      {open && (
        <div
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 z-40 mt-1 max-h-56 overflow-y-auto rounded-lg border border-line-strong bg-surface-3 py-1 shadow-lg shadow-black/40"
        >
          {groups?.length
            ? groups.map((g) => (
                <div key={g.label}>
                  <p className="px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-fg-faint">
                    {g.label}
                  </p>
                  {g.options.map((o) => (
                    <OptionButton
                      key={o.value}
                      option={o}
                      selected={o.value === value}
                      onPick={() => {
                        onChange(o.value);
                        setOpen(false);
                      }}
                    />
                  ))}
                </div>
              ))
            : (options ?? []).map((o) => (
                <OptionButton
                  key={o.value}
                  option={o}
                  selected={o.value === value}
                  onPick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                />
              ))}
        </div>
      )}
    </div>
  );
}

function OptionButton<T extends string>({
  option,
  selected,
  onPick,
}: {
  option: SelectOption<T>;
  selected: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      disabled={option.disabled}
      onClick={onPick}
      className={`flex w-full items-center px-3 py-1.5 text-left text-sm transition-colors disabled:opacity-40 ${
        selected
          ? 'bg-accent/15 text-accent'
          : 'text-fg-mute hover:bg-white/5 hover:text-fg'
      }`}
    >
      {option.render ?? option.label}
    </button>
  );
}
