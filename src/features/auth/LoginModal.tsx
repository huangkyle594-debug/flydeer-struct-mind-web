import { useState } from 'react';
import Modal from '../../components/Modal';
import { useAuthStore } from '../../stores/authStore';

/** mock 登录：输入用户名即登录（后端就绪后替换为真实鉴权） */
export default function LoginModal() {
  const loginOpen = useAuthStore((s) => s.loginOpen);
  const closeLogin = useAuthStore((s) => s.closeLogin);
  const login = useAuthStore((s) => s.login);
  const [name, setName] = useState('');

  return (
    <Modal open={loginOpen} title="登录" onClose={closeLogin}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          login(name.trim());
          setName('');
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="login-name" className="mb-1 block text-sm text-fg-mute">
            用户名
          </label>
          <input
            id="login-name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="输入用户名即可登录（演示）"
            className="w-full rounded-md border border-line-strong bg-surface-1 px-3 py-2 text-sm text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
          <p className="mt-1.5 text-xs text-fg-faint">当前为演示登录，同名视为同一用户。</p>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={closeLogin}
            className="rounded-md px-3.5 py-2 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="rounded-md bg-accent-deep px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-40"
          >
            登录
          </button>
        </div>
      </form>
    </Modal>
  );
}
