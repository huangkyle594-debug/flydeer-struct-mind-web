import { create } from 'zustand';
import type { User } from '../types';
import type { UserProfileVO } from '../types/api';
import { getMe } from '../api/user';
import { tokenStore } from '../lib/tokenStore';

export type AuthStatus = 'initializing' | 'anonymous' | 'authenticated';

function toUser(profile: UserProfileVO): User {
  return {
    id: String(profile.userId),
    name: profile.name,
    verified: profile.verified,
    channel: profile.channel,
  };
}

interface AuthState {
  status: AuthStatus;
  user: User | null;
  /** 有 token 则静默拉 me；无 token → anonymous。幂等。 */
  bootstrap: () => Promise<void>;
}

let bootstrapped = false;
let unsubToken: (() => void) | null = null;

export const useAuthStore = create<AuthState>((set) => ({
  status: 'initializing',
  user: null,

  bootstrap: async () => {
    if (bootstrapped) return;
    bootstrapped = true;

    if (!unsubToken) {
      unsubToken = tokenStore.subscribe((token) => {
        if (token === null) {
          set({ user: null, status: 'anonymous' });
        }
      });
    }

    if (!tokenStore.get()) {
      set({ user: null, status: 'anonymous' });
      return;
    }

    try {
      const profile = await getMe({ silent: true });
      set({ user: toUser(profile), status: 'authenticated' });
    } catch {
      // 拦截器已在刷新失败时清 token
      set({ user: null, status: 'anonymous' });
    }
  },
}));
