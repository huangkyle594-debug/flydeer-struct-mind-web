import { useAuthStore } from '../../stores/authStore';

/** 顶栏用户指示：仅已登录时展示头像 + 实名标识，无菜单/交互 */
export default function UserMenu() {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);

  if (status !== 'authenticated' || !user) return null;

  const initial = (Array.from(user.name.trim())[0] ?? '?').toUpperCase();

  return (
    <div
      className="relative inline-flex"
      aria-label={`用户 ${user.name}`}
      title={user.name}
    >
      <div className="flex size-9 items-center justify-center rounded-full bg-accent-deep font-display text-sm font-semibold text-white select-none">
        {initial}
      </div>
      {user.verified && (
        <span
          title="已实名"
          className="absolute -right-px -bottom-px z-10 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 ring-2 ring-surface-1"
        >
          <svg viewBox="0 0 12 12" className="size-2.5 text-white" aria-hidden>
            <path
              fill="currentColor"
              d="M4.7 8.4 2.3 6l.9-.9 1.5 1.5L8.8 3.5l.9.9z"
            />
          </svg>
        </span>
      )}
    </div>
  );
}
