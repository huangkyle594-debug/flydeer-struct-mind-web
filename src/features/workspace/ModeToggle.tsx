import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useAuthStore } from '../../stores/authStore';
import { canEditAtlas } from '../../services/mockApi';
import type { WorkMode } from '../../types';

const modes: { value: WorkMode; label: string }[] = [
  { value: 'browse', label: '浏览' },
  { value: 'edit', label: '编辑' },
];

export default function ModeToggle() {
  const mode = useWorkspaceStore((s) => s.mode);
  const setMode = useWorkspaceStore((s) => s.setMode);
  const atlas = useWorkspaceStore((s) => s.atlas);
  const user = useAuthStore((s) => s.user);

  const editable = atlas !== null && canEditAtlas(atlas, user);

  return (
    <div role="radiogroup" aria-label="工作模式" className="flex rounded-lg border border-line bg-surface-0 p-0.5">
      {modes.map((m) => {
        const disabled = m.value === 'edit' && !editable;
        return (
          <button
            key={m.value}
            role="radio"
            aria-checked={mode === m.value}
            disabled={disabled}
            title={disabled ? '无编辑权限' : undefined}
            onClick={() => setMode(m.value)}
            className={`rounded-md px-3 py-1 text-sm transition-colors ${
              mode === m.value
                ? 'bg-surface-3 font-medium text-accent'
                : disabled
                  ? 'cursor-not-allowed text-fg-faint/60'
                  : 'text-fg-mute hover:text-fg'
            }`}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}
