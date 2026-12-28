import { create } from 'zustand';
import type { Gift } from '@/lib/types';

export interface GiftAnimation {
  id: string;
  gift: Gift;
  quantity: number;
  mine: boolean;
  sender?: { id: string; nickname: string | null; avatarUrl: string | null };
  receiver?: { id: string; nickname: string | null; avatarUrl: string | null };
  conversationId?: string;
}

interface GiftsState {
  queue: GiftAnimation[];
  current: GiftAnimation | null;
  seen: Set<string>;
  enqueue: (item: GiftAnimation) => void;
  complete: () => void;
}

/** Full-screen gift animations play one at a time; everything else queues up. */
export const useGiftStore = create<GiftsState>((set, get) => ({
  queue: [],
  current: null,
  seen: new Set(),
  enqueue: (item) => {
    const seen = new Set(get().seen);
    if (seen.has(item.id)) return;
    seen.add(item.id);
    if (seen.size > 500) {
      const arr = [...seen];
      arr.splice(0, 250).forEach((k) => seen.delete(k));
    }
    if (get().current) set({ queue: [...get().queue, item], seen });
    else set({ current: item, seen });
  },
  complete: () => {
    const [next, ...rest] = get().queue;
    set({ current: next ?? null, queue: rest });
  },
}));

export const TIER_COLORS: Record<string, { from: string; to: string; glow: string }> = {
  common: { from: '#B66AFF', to: '#5269D9', glow: '#923BFF' },
  rare: { from: '#27D8E8', to: '#5269D9', glow: '#27D8E8' },
  epic: { from: '#B66AFF', to: '#F06472', glow: '#F06472' },
  legendary: { from: '#FFE29A', to: '#D8AD55', glow: '#F5C45E' },
};
