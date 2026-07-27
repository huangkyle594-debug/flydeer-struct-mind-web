import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../../stores/authStore';

/** 顶栏用户登录管理：未登录显示登录按钮，已登录显示头像 + 菜单 */
export default function UserMenu() {
  const user = useAuthStore((s) => s.user);
  const openLogin = useAuthStore((s) => s.openLogin);
  const logout = useAuthStore((s) => s.logout);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [menuOpen]);

  if (!user) {
    return (
      <button
        onClick={openLogin}
        className="rounded-md border border-line-strong bg-surface-2 px-3.5 py-2 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg"
      >
        登录
      </button>
    );
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        onClick={() => setMenuOpen((v) => !v)}
        aria-label={`用户 ${user.name}`}
        title={user.name}
        className="flex size-9 items-center justify-center rounded-full bg-accent-deep font-display text-sm font-semibold text-white hover:bg-accent-hover"
      >
        {user.name.slice(0, 1).toUpperCase()}
      </button>
      {menuOpen && (
        <div className="absolute right-0 z-30 mt-1 w-36 overflow-hidden rounded-lg border border-line-strong bg-surface-3 py-1 shadow-lg shadow-black/40">
          <div className="border-b border-line px-3 py-2 text-sm font-medium text-fg">
            {user.name}
          </div>
          <button
            onClick={() => {
              setMenuOpen(false);
              logout();
            }}
            className="block w-full px-3 py-1.5 text-left text-sm text-fg-mute hover:bg-white/5 hover:text-fg"
          >
            退出登录
          </button>
        </div>
      )}
    </div>
  );
}
