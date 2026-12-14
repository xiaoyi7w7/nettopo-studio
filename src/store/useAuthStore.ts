import { create } from 'zustand';
import {
  apiFetchMe,
  apiLogin,
  apiRegister,
  AuthUser,
  getStoredToken,
  setStoredToken,
} from '../api/onlineApi';
import { sha256Hex } from '../utils/sha256';

interface AuthState {
  user: AuthUser | null;
  checking: boolean;

  checkSession: () => Promise<boolean>;
  login: (username: string, password: string) => Promise<AuthUser>;
  register: (username: string, password: string) => Promise<AuthUser>;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  checking: true,

  checkSession: async () => {
    const token = getStoredToken();
    if (!token) {
      set({ user: null, checking: false });
      return false;
    }
    try {
      const user = await apiFetchMe();
      set({ user, checking: false });
      return true;
    } catch {
      setStoredToken(null);
      set({ user: null, checking: false });
      return false;
    }
  },

  login: async (username, password) => {
    const hash = sha256Hex(password);
    const { token, user } = await apiLogin(username.trim(), hash);
    setStoredToken(token);
    set({ user, checking: false });
    return user;
  },

  register: async (username, password) => {
    const hash = sha256Hex(password);
    const { token, user } = await apiRegister(username.trim(), hash);
    setStoredToken(token);
    set({ user, checking: false });
    return user;
  },

  logout: () => {
    setStoredToken(null);
    set({ user: null, checking: false });
  },
}));
