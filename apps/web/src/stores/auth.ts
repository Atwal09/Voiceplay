import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Me } from '@/lib/types';
import { get as apiGet, API_BASE } from '@/lib/api';
import { connectSocket, disconnectSocket } from '@/lib/socket';

export interface SessionPayload {
  user: Me;
  accessToken: string;
  refreshToken: string;
}

type Status = 'restoring' | 'authenticated' | 'guest';

let restoreInFlight: Promise<void> | null = null;

interface AuthState {
  user: Me | null;
  accessToken: string | null;
  refreshToken: string | null;
  status: Status;
  socketConnected: boolean;
  setSession: (payload: SessionPayload) => void;
  setTokens: (accessToken: string, refreshToken?: string) => void;
  setUser: (user: Me | null) => void;
  patchUser: (patch: Partial<Me>) => void;
  logoutLocal: () => void;
  logout: () => Promise<void>;
  restore: () => Promise<void>;
  refreshMe: () => Promise<Me | null>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      status: 'restoring',
      socketConnected: false,

      setSession: (payload) => {
        set({ user: payload.user, accessToken: payload.accessToken, refreshToken: payload.refreshToken, status: 'authenticated' });
        connectSocket();
      },
      setTokens: (accessToken, refreshToken) => {
        const current = get();
        if (refreshToken && refreshToken !== current.refreshToken) {
          // persist writes synchronously enough for the next page load
          set({ refreshToken });
        }
        set({ accessToken });
        if (useAuthStore.getState().status === 'authenticated') connectSocket();
      },
      setUser: (user) => set({ user }),
      patchUser: (patch) => {
        const user = get().user;
        if (user) set({ user: { ...user, ...patch } });
      },

      logoutLocal: () => {
        disconnectSocket();
        set({ user: null, accessToken: null, refreshToken: null, status: 'guest', socketConnected: false });
      },

      logout: async () => {
        const refreshToken = get().refreshToken;
        try {
          if (refreshToken) {
            await fetch(`${API_BASE}/auth/logout`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ refreshToken }),
            });
          }
        } catch {
          /* ignore */
        }
        get().logoutLocal();
      },

      restore: () => {
        // Single-flight: StrictMode and quick re-mounts call this more than once, and a second
        // refresh with the same token would trip the server's reuse detection.
        if (restoreInFlight) return restoreInFlight;
        restoreInFlight = (async () => {
          const refreshToken = get().refreshToken;
          if (!refreshToken) {
            set({ status: 'guest' });
            return;
          }
          // Transient failures (API restarting, flaky network) are retried; only a rejected
          // token ends the session.
          for (let attempt = 1; ; attempt++) {
            try {
              const res = await fetch(`${API_BASE}/auth/refresh`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ refreshToken }),
              });
              if (res.status === 401 || res.status === 403) throw new Error('expired');
              if (!res.ok) throw new Error('unavailable');
              const data = (await res.json()) as { accessToken: string; refreshToken: string };
              // Stay in "restoring" until the user object is loaded so route guards
              // never mistake a half-restored session for a guest.
              set({ accessToken: data.accessToken, refreshToken: data.refreshToken });
              const user = await apiGet<Me>('/auth/me');
              set({ user, status: 'authenticated' });
              connectSocket();
              return;
            } catch (e) {
              if ((e as Error).message !== 'expired' && attempt < 4) {
                await new Promise((r) => setTimeout(r, 900 * attempt));
                continue;
              }
              get().logoutLocal();
              return;
            }
          }
        })().finally(() => {
          restoreInFlight = null;
        });
        return restoreInFlight;
      },

      refreshMe: async () => {
        const user = await apiGet<Me>('/auth/me');
        set({ user });
        return user;
      },
    }),
    {
      name: 'vp-auth',
      partialize: (s) => ({ refreshToken: s.refreshToken }),
    },
  ),
);
