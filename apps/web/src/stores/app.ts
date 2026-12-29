import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import i18n from '@/i18n';
import type { Lang } from '@/lib/types';
import { sfx } from '@/lib/audio';

export type ToastKind = 'info' | 'success' | 'error' | 'reward' | 'achievement';
export interface Toast {
  id: string;
  kind: ToastKind;
  title: string;
  message?: string;
  icon?: string;
  duration?: number;
  /** Runs when the toast is tapped (e.g. open the conversation it is about). */
  onClick?: () => void;
}

interface AppState {
  lang: Lang;
  reducedMotion: boolean;
  sfxEnabled: boolean;
  toasts: Toast[];
  unreadNotifications: number;
  setLang: (lang: Lang, persistUser?: boolean) => void;
  setReducedMotion: (v: boolean) => void;
  setSfx: (v: boolean) => void;
  setUnread: (n: number) => void;
  toast: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: string) => void;
}

export function applyLanguage(lang: Lang) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  void i18n.changeLanguage(lang);
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      lang: (typeof navigator !== 'undefined' && /^ar/i.test(navigator.language) ? 'ar' : 'en') as Lang,
      reducedMotion: false,
      sfxEnabled: true,
      toasts: [],
      unreadNotifications: 0,

      setLang: (lang, syncUser) => {
        set({ lang });
        applyLanguage(lang);
        if (syncUser) {
          void import('@/lib/api').then(({ patch }) => patch('/users/me', { language: lang }).catch(() => {}));
        }
      },
      setReducedMotion: (v) => {
        set({ reducedMotion: v });
        document.documentElement.classList.toggle('reduce-motion', v);
      },
      setSfx: (v) => {
        set({ sfxEnabled: v });
        import('@/lib/audio').then((m) => m.setSfxMuted(!v));
      },
      setUnread: (n) => set({ unreadNotifications: n }),

      toast: (t) => {
        const id = Math.random().toString(36).slice(2, 10);
        const kind = t.kind ?? 'info';
        if (kind === 'success') sfx.success();
        else if (kind === 'error') sfx.error();
        else if (kind === 'reward' || kind === 'achievement') sfx.coin();
        else sfx.pop();
        set({ toasts: [...get().toasts.slice(-3), { ...t, kind, id }] });
        const duration = t.duration ?? (kind === 'error' ? 4500 : 3200);
        setTimeout(() => get().dismiss(id), duration);
      },
      dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
    }),
    {
      name: 'vp-app',
      partialize: (s) => ({ lang: s.lang, reducedMotion: s.reducedMotion, sfxEnabled: s.sfxEnabled }),
      onRehydrateStorage: () => (state) => {
        applyLanguage(state?.lang ?? 'en');
        document.documentElement.classList.toggle('reduce-motion', !!state?.reducedMotion);
        import('@/lib/audio').then((m) => m.setSfxMuted(!state?.sfxEnabled));
      },
    },
  ),
);

/** True when animations should be simplified (user setting or OS preference). */
export const useReducedMotion = () => useAppStore((s) => s.reducedMotion);
