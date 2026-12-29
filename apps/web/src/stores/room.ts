import { create } from 'zustand';
import type { PublicUser, RoomMessage, RoomRole, Seat } from '@/lib/types';
import { emitAck } from '@/lib/socket';
import { useAppStore } from './app';
import { useAuthStore } from './auth';

export interface RoomInfo {
  id: string;
  name: string;
  description: string;
  coverUrl: string | null;
  backgroundKey: string | null;
  isPrivate: boolean;
  announcement: string;
  maxMics: number;
  capacity: number;
  category: string | null;
  owner: PublicUser | null;
  listenerCount: number;
}

export interface EntryBanner {
  id: number;
  user: PublicUser;
  kind: 'vip' | 'host' | 'normal';
}

interface RoomState {
  roomId: string | null;
  info: RoomInfo | null;
  seats: Seat[];
  listeners: PublicUser[];
  moderators: PublicUser[];
  messages: RoomMessage[];
  role: RoomRole;
  mySeat: number | null;
  mySeatMuted: boolean;
  micQueue: PublicUser[];
  micQueueLength: number;
  micQueuePosition: number | null;
  speaking: Record<string, boolean>;
  voiceMode: 'mesh' | 'zego';
  joinedAt: number;
  entry: EntryBanner | null;
  joining: boolean;
  error: string | null;
  voiceStatus: 'idle' | 'requesting' | 'live' | 'listen-only' | 'error';
  voiceError: string | null;
  /** bumps when a full snapshot arrives (used by the voice engine to resync) */
  revision: number;

  join: (roomId: string, password?: string) => Promise<{ ok: boolean; error?: string }>;
  leave: () => Promise<void>;
  requestMic: () => Promise<{ ok: boolean; seated?: boolean; position?: number; error?: string }>;
  cancelRequest: () => Promise<void>;
  leaveSeat: () => Promise<void>;
  setMuted: (muted: boolean) => Promise<void>;
  approve: (userId: string) => Promise<void>;
  reject: (userId: string) => Promise<void>;
  removeSeat: (seatIndex: number) => Promise<void>;
  lockSeat: (seatIndex: number, locked: boolean) => Promise<void>;
  muteSeat: (seatIndex: number, muted: boolean) => Promise<void>;
  kick: (userId: string) => Promise<void>;
  ban: (userId: string) => Promise<void>;
  setMod: (userId: string, isMod: boolean) => Promise<void>;
  announce: (text: string) => Promise<void>;
  sendChat: (content: string) => Promise<boolean>;
  setSpeaking: (userId: string, speaking: boolean) => void;
  clearEntry: () => void;
  _reset: () => void;
}

let roomPassword: string | undefined;
const speakingTimers = new Map<string, number>();

export const useRoomStore = create<RoomState>((set, get) => {
  const me = () => useRoomStore.getState();
  return {
    roomId: null,
    info: null,
    seats: [],
    listeners: [],
    moderators: [],
    messages: [],
    role: 'member',
    mySeat: null,
    mySeatMuted: false,
    micQueue: [],
    micQueueLength: 0,
    micQueuePosition: null,
    speaking: {},
    voiceMode: 'mesh',
    joinedAt: 0,
    entry: null,
    joining: false,
    error: null,
    voiceStatus: 'idle',
    voiceError: null,
    revision: 0,

    join: async (roomId, password) => {
      roomPassword = password;
      set({ joining: true, error: null });
      try {
        const res = await emitAck<any>('room:join', { roomId, password });
        if (!res?.ok) {
          set({ joining: false, error: res?.error ?? 'error' });
          return { ok: false, error: res?.error };
        }
        set({
          roomId,
          info: res.room,
          seats: res.seats,
          listeners: res.listeners,
          moderators: res.moderators,
          messages: res.messages ?? [],
          role: res.me.role,
          mySeat: res.me.seatIndex,
          mySeatMuted: res.me.muted,
          micQueue: res.micQueue ?? [],
          micQueueLength: res.micQueueLength,
          micQueuePosition: res.micQueuePosition >= 0 ? res.micQueuePosition + 1 : null,
          speaking: Object.fromEntries((res.speaking ?? []).map((id: string) => [id, true])),
          voiceMode: res.voice?.mode ?? 'mesh',
          joinedAt: Date.now(),
          joining: false,
          revision: me().revision + 1,
        });
        return { ok: true };
      } catch (e) {
        set({ joining: false, error: 'socket' });
        return { ok: false, error: 'socket' };
      }
    },

    leave: async () => {
      const roomId = get().roomId;
      if (roomId) {
        try {
          await emitAck('room:leave', { roomId }, 3000);
        } catch {
          /* socket may already be gone */
        }
      }
      get()._reset();
    },

    requestMic: async () => {
      const roomId = get().roomId;
      if (!roomId) return { ok: false };
      const res = await emitAck<any>('room:seat:request', { roomId });
      if (res?.ok) {
        if (res.seated) set({ micQueuePosition: null });
        else set({ micQueuePosition: res.position ?? null, micQueueLength: get().micQueueLength });
      }
      return res ?? { ok: false };
    },

    cancelRequest: async () => {
      const roomId = get().roomId;
      if (roomId) await emitAck('room:seat:cancel', { roomId }, 3000).catch(() => {});
      set({ micQueuePosition: null });
    },

    leaveSeat: async () => {
      const roomId = get().roomId;
      if (roomId) await emitAck('room:seat:leave', { roomId }, 3000).catch(() => {});
    },

    setMuted: async (muted) => {
      const { roomId, mySeat } = get();
      if (roomId && mySeat !== null) await emitAck('room:seat:mute', { roomId, seatIndex: mySeat, muted }, 3000).catch(() => {});
    },

    approve: async (userId) => {
      const roomId = get().roomId;
      if (!roomId) return;
      await emitAck('room:seat:approve', { roomId, userId });
      set({ micQueue: get().micQueue.filter((u) => u.id !== userId) });
    },

    reject: async (userId) => {
      const roomId = get().roomId;
      if (!roomId) return;
      await emitAck('room:seat:reject', { roomId, userId });
      set({ micQueue: get().micQueue.filter((u) => u.id !== userId) });
    },

    removeSeat: async (seatIndex) => {
      const roomId = get().roomId;
      if (roomId) await emitAck('room:seat:remove', { roomId, seatIndex });
    },

    lockSeat: async (seatIndex, locked) => {
      const roomId = get().roomId;
      if (roomId) await emitAck('room:seat:lock', { roomId, seatIndex, locked });
    },

    muteSeat: async (seatIndex, muted) => {
      const roomId = get().roomId;
      if (roomId) await emitAck('room:seat:mute', { roomId, seatIndex, muted });
    },

    kick: async (userId) => {
      const roomId = get().roomId;
      if (roomId) await emitAck('room:kick', { roomId, userId });
    },

    ban: async (userId) => {
      const roomId = get().roomId;
      if (roomId) await emitAck('room:ban', { roomId, userId });
    },

    setMod: async (userId, isMod) => {
      const roomId = get().roomId;
      if (roomId) await emitAck('room:mod:set', { roomId, userId, isMod });
    },

    announce: async (text) => {
      const roomId = get().roomId;
      if (roomId) await emitAck('room:announce', { roomId, text });
    },

    sendChat: async (content) => {
      const roomId = get().roomId;
      if (!roomId || !content.trim()) return false;
      const res = await emitAck<any>('room:chat', { roomId, content: content.trim().slice(0, 300) }).catch(() => ({ ok: false }));
      return !!res?.ok;
    },

    setSpeaking: (userId, speaking) => {
      const prev = get().speaking[userId];
      if (speaking) {
        const t = window.setTimeout(() => {
          if (useRoomStore.getState().speaking[userId]) useRoomStore.setState((s) => ({ speaking: { ...s.speaking, [userId]: false } }));
        }, 2000);
        const old = speakingTimers.get(userId);
        if (old) clearTimeout(old);
        speakingTimers.set(userId, t);
      }
      if (!!prev === speaking) return;
      set({ speaking: { ...get().speaking, [userId]: speaking } });
    },

    clearEntry: () => set({ entry: null }),
    _reset: () => set({
      roomId: null, info: null, seats: [], listeners: [], moderators: [], messages: [], role: 'member', mySeat: null, mySeatMuted: false,
      micQueue: [], micQueueLength: 0, micQueuePosition: null, speaking: {}, joinedAt: 0, entry: null, joining: false, error: null,
      voiceStatus: 'idle', voiceError: null,
    }),
  };
});

/** Wire realtime room events once at app start. */
export function bindRoomEvents(socket: any, t: (k: string, v?: Record<string, unknown>) => string) {
  const S = () => useRoomStore.getState();
  const sameRoom = (roomId: string) => S().roomId === roomId;

  socket.on('room:seats', (p: { seats: Seat[]; micQueueLength: number }) => {
    const myId = useAuthStore.getState().user?.id;
    const mine = p.seats.find((s) => s.user?.id === myId) ?? null;
    useRoomStore.setState((s) => ({
      seats: p.seats,
      micQueueLength: p.micQueueLength,
      revision: s.revision + 1,
      mySeat: mine ? mine.index : s.mySeat,
      mySeatMuted: mine ? mine.muted : s.mySeatMuted,
    }));
  });

  socket.on('room:seat:requested', (p: { roomId: string; user: PublicUser | null; position: number }) => {
    if (!sameRoom(p.roomId) || !p.user) return;
    if (S().role === 'owner' || S().role === 'mod') {
      useRoomStore.setState((s) => ({ micQueue: [...s.micQueue.filter((u) => u.id !== p.user!.id), p.user!], micQueueLength: p.position }));
      useAppStore.getState().toast({ kind: 'info', title: t('room.requests'), message: `${p.user.nickname} · #${p.position}` });
    }
  });

  socket.on('room:seat:approved', (p: { roomId: string; seatIndex: number }) => {
    if (!sameRoom(p.roomId)) return;
    useRoomStore.setState({ mySeat: p.seatIndex, micQueuePosition: null });
    useAppStore.getState().toast({ kind: 'success', title: t('room.seatApproved') });
  });
  socket.on('room:seat:rejected', (p: { roomId: string }) => {
    if (!sameRoom(p.roomId)) return;
    useRoomStore.setState({ micQueuePosition: null });
    useAppStore.getState().toast({ kind: 'info', title: t('room.seatRejected') });
  });
  socket.on('room:seat:removed', (p: { roomId: string }) => {
    if (!sameRoom(p.roomId)) return;
    useRoomStore.setState({ mySeat: null });
    useAppStore.getState().toast({ kind: 'info', title: t('room.seatRemoved') });
  });
  socket.on('room:seat:muted', (p: { roomId: string; muted: boolean }) => {
    if (!sameRoom(p.roomId)) return;
    useRoomStore.setState({ mySeatMuted: p.muted });
    if (p.muted) useAppStore.getState().toast({ kind: 'info', title: t('room.seatMuted') });
  });

  socket.on('room:member:joined', (p: { user: PublicUser }) => {
    if (!p.user) return;
    const s = S();
    if (s.roomId === null) return;
    if (s.listeners.some((u) => u.id === p.user.id)) return;
    useRoomStore.setState((st) => ({ listeners: [...st.listeners, p.user], info: st.info ? { ...st.info, listenerCount: st.info.listenerCount + 1 } : null }));
    useRoomStore.setState({ entry: { id: Date.now(), user: p.user, kind: p.user.vipLevel > 0 ? 'vip' : p.user.id === s.info?.owner?.id ? 'host' : 'normal' } });
  });
  socket.on('room:member:left', (p: { userId: string }) => {
    useRoomStore.setState((st) => ({
      listeners: st.listeners.filter((u) => u.id !== p.userId),
      micQueue: st.micQueue.filter((u) => u.id !== p.userId),
      info: st.info ? { ...st.info, listenerCount: Math.max(0, st.info.listenerCount - 1) } : null,
    }));
  });

  socket.on('room:chat:new', (m: RoomMessage) => {
    useRoomStore.setState((s) => ({ messages: [...s.messages.slice(-200), m] }));
  });

  socket.on('room:update', (p: { listenerCount?: number; announcement?: string }) => {
    useRoomStore.setState((s) => ({ info: s.info ? { ...s.info, ...(p.listenerCount !== undefined ? { listenerCount: p.listenerCount } : {}), ...(p.announcement !== undefined ? { announcement: p.announcement } : {}) } : null }));
  });
  socket.on('room:mods', (p: { moderators: PublicUser[] }) => useRoomStore.setState({ moderators: p.moderators ?? [] }));

  socket.on('room:speaking', (p: { userId: string; speaking: boolean }) => S().setSpeaking(p.userId, p.speaking));

  socket.on('room:kicked', (p: { roomId: string; reason: string }) => {
    if (!sameRoom(p.roomId)) return;
    S()._reset();
    useAppStore.getState().toast({ kind: 'error', title: t(p.reason === 'banned' ? 'room.banned' : 'room.kicked') });
  });

  socket.on('connect', () => {
    const s = S();
    if (s.roomId && s.joinedAt) {
      // Rejoin after a reconnect so seats and chat resume seamlessly.
      const roomId = s.roomId;
      s._reset();
      void useRoomStore.getState().join(roomId, roomPassword);
    }
  });
}
