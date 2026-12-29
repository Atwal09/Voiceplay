import { many, one } from '../db/index.js';

/**
 * In-memory live state for every room that currently has participants.
 * Seats are also persisted in room_seats so listings and restarts stay consistent.
 */
export interface LiveSeat {
  index: number;
  userId: string | null;
  locked: boolean;
  muted: boolean;
}

export interface ListenerInfo {
  userId: string;
  socketIds: Set<string>;
  joinedAt: number;
}

export interface RoomLive {
  roomId: string;
  ownerId: string;
  mods: Set<string>;
  seats: LiveSeat[];
  listeners: Map<string, ListenerInfo>;
  /** user ids waiting for a microphone, in request order */
  micQueue: string[];
  speaking: Set<string>;
  loadedAt: number;
}

const live = new Map<string, RoomLive>();

export function getLive(roomId: string): RoomLive | undefined {
  return live.get(roomId);
}

export async function loadLive(roomId: string): Promise<RoomLive | null> {
  const existing = live.get(roomId);
  if (existing) return existing;
  const room = await one<{ id: string; owner_id: string; max_mics: number; status: string }>(
    'select id, owner_id, max_mics, status from rooms where id = $1',
    [roomId],
  );
  if (!room) return null;
  const [seats, mods] = await Promise.all([
    many<{ seat_index: number; user_id: string; muted: boolean }>('select seat_index, user_id, muted from room_seats where room_id = $1', [roomId]),
    many<{ user_id: string }>('select user_id from room_moderators where room_id = $1', [roomId]),
  ]);
  const state: RoomLive = {
    roomId,
    ownerId: room.owner_id,
    mods: new Set(mods.map((m) => m.user_id)),
    seats: Array.from({ length: room.max_mics }, (_, i) => ({ index: i, userId: null, locked: false, muted: false })),
    listeners: new Map(),
    micQueue: [],
    speaking: new Set(),
    loadedAt: Date.now(),
  };
  for (const s of seats) if (state.seats[s.seat_index]) state.seats[s.seat_index] = { index: s.seat_index, userId: s.user_id, locked: false, muted: s.muted };
  live.set(roomId, state);
  return state;
}

export async function persistSeat(roomId: string, seat: LiveSeat) {
  if (seat.userId) {
    await one(
      `insert into room_seats (room_id, seat_index, user_id, muted) values ($1, $2, $3, $4)
       on conflict (room_id, seat_index) do update set user_id = excluded.user_id, muted = excluded.muted, joined_at = now()`,
      [roomId, seat.index, seat.userId, seat.muted],
    );
  } else {
    await one('delete from room_seats where room_id = $1 and seat_index = $2', [roomId, seat.index]);
  }
}

export function disposeIfEmpty(roomId: string) {
  const state = live.get(roomId);
  if (!state) return;
  if (state.listeners.size === 0 && !state.seats.some((s) => s.userId)) {
    live.delete(roomId);
  }
}

export function occupancy(roomId: string) {
  const state = live.get(roomId);
  if (state) {
    return {
      listenerCount: state.listeners.size,
      seatsOccupied: state.seats.filter((s) => s.userId).length,
      isLive: state.listeners.size > 0,
    };
  }
  return null;
}

export function firstFreeSeat(state: RoomLive, from = 1): number {
  for (let i = from; i < state.seats.length; i++) if (!state.seats[i].userId && !state.seats[i].locked) return i;
  return -1;
}

export function seatOf(state: RoomLive, userId: string): LiveSeat | null {
  return state.seats.find((s) => s.userId === userId) ?? null;
}

export function isModerator(state: RoomLive, userId: string) {
  return state.ownerId === userId || state.mods.has(userId);
}

/** Periodically flush live counters so listings/leaderboards stay accurate after a restart. */
export function startCounterFlush() {
  const timer = setInterval(async () => {
    for (const state of live.values()) {
      try {
        await one(
          `update rooms set listener_count = $2,
           is_live = case when status = 'active' then $3 else false end,
           updated_at = now() where id = $1`,
          [state.roomId, state.listeners.size, state.listeners.size > 0],
        );
      } catch (e) {
        console.error('[rooms] counter flush failed', e);
      }
    }
  }, 10_000);
  timer.unref();
  return () => clearInterval(timer);
}

export function snapshot(state: RoomLive) {
  return {
    seats: state.seats.map((s) => ({ index: s.index, userId: s.userId, locked: s.locked, muted: s.muted })),
    micQueue: [...state.micQueue],
    listenerCount: state.listeners.size,
  };
}
