import { create } from 'zustand';
import type { User } from '../types';

const USER_KEY = 'struct-mind:user';

function readUser(): User | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

interface AuthState {
  user: User | null;
  loginOpen: boolean;
  openLogin: () => void;
  closeLogin: () => void;
  /** mock 登录：同名即同一用户，保证重新登录后仍拥有自己图集的编辑权限 */
  login: (name: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: readUser(),
  loginOpen: false,

  openLogin: () => set({ loginOpen: true }),
  closeLogin: () => set({ loginOpen: false }),

  login: (name) => {
    const user: User = { id: `usr_${name}`, name };
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    set({ user, loginOpen: false });
  },

  logout: () => {
    localStorage.removeItem(USER_KEY);
    set({ user: null });
  },
}));
