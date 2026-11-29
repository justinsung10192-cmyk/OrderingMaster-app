/**
 * 認證狀態：Zustand + SecureStore（敏感憑證獨立存放）。
 * 對應 ARCHITECTURE.md：SecureStore 存 Token，MMKV 存 Query 快取。
 */
import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import type { AuthUser } from '../types';

const TOKEN_KEY = 'auth.token';
const USER_KEY = 'auth.user';

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setSession: (token: string, user: AuthUser) => Promise<void>;
  updateUser: (partial: Partial<AuthUser>) => Promise<void>;
  clearSession: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  user: null,
  hydrated: false,

  hydrate: async () => {
    try {
      const [token, userJson] = await Promise.all([
        SecureStore.getItemAsync(TOKEN_KEY),
        SecureStore.getItemAsync(USER_KEY),
      ]);
      set({
        token,
        user: userJson ? (JSON.parse(userJson) as AuthUser) : null,
        hydrated: true,
      });
    } catch {
      set({ token: null, user: null, hydrated: true });
    }
  },

  setSession: async (token, user) => {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
    set({ token, user });
  },

  updateUser: async (partial) => {
    const user = get().user;
    if (!user) return;
    const next = { ...user, ...partial };
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(next));
    set({ user: next });
  },

  clearSession: async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(USER_KEY);
    set({ token: null, user: null });
  },
}));
