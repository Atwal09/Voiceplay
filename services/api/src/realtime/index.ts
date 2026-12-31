import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { many, one } from '../db/index.js';
import { loadAuthUser, verifyAccessToken, type AuthUser } from '../lib/auth.js';
import { bus, emitToUser, newId, setOnline } from '../lib/events.js';
import { awardXp, trackActivity, unlockAchievement } from '../lib/xp.js';
import { PUBLIC_USER_SELECT, followerIds, friendIds, toPublicUser, type UserRow } from '../lib/users.js';
import { sendDirectMessage } from '../lib/chat.js';
import { sendGiftAndNotify } from '../routes/gifts.js';
import {
  disposeIfEmpty,
  firstFreeSeat,
  getLive,
  isModerator,
  loadLive,
  persistSeat,
  seatOf,
  snapshot,
  startCounterFlush,
  type RoomLive,
} from './rooms-live.js';
import { attachGames } from './games.js';

interface SocketData {
  userId: string;
  user: AuthUser;
  rooms: Set<string>;
  chatTimestamps: number[];
}

type Sock = Socket<any, any, any, SocketData>;

const ROOM_ERRORS: Record<string, string> = {
  room_not_found: 'Room not found',
  room_closed: 'This room is closed',
  room_banned: 'You are banned from this room',
  room_full: 'Room full wait until anyone leaves',
  wrong_password: 'Incorrect room password',
  not_invited: 'This is a private room. You need an invite or the password.',
  no_free_seat: 'No microphone seat is free',
  not_allowed: 'You are not allowed to do that',
  not_in_room: 'You are not in this room',
  invalid_move: 'Invalid move',
};

export function createRealtime(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: { origin: config.webUrl === '*' ? true : [config.webUrl, 'http://localhost:5173', 'capacitor://localhost', 'http://localhost'], credentials: true },
    pingTimeout: 20000,
    pingInterval: 25000,
  });
  const roomClosingTimers = new Map<string, ReturnType<typeof setTimeout>>();

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('unauthorized'));
      const payload = await verifyAccessToken(token);
      const user = await loadAuthUser(payload.sub);
      if (user.status !== 'active') return next(new Error('account_suspended'));
      socket.data.user = user;
      socket.data.userId = user.id;
      socket.data.rooms = new Set();
      socket.data.chatTimestamps = [];
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  /* --------------------------- helpers ----------------------------- */
  const userRows = async (ids: string[]) => {
    if (!ids.length) return new Map<string, UserRow>();
    const rows = await many<UserRow>(`select ${PUBLIC_USER_SELECT} from users u where u.id = any($1)`, [ids]);
    return new Map(rows.map((r) => [r.id, r]));
  };
  const profile = async (id: string) => (await userRows([id])).get(id) ?? null;

  async function broadcastPresence(userId: string, online: boolean) {
    const ids = new Set([...(await followerIds(userId)), ...(await friendIds(userId))]);
    io.to(`user:${userId}`).emit('presence:self', { online });
    for (const id of ids) io.to(`user:${id}`).emit('presence', { userId, online, lastSeenAt: online ? null : new Date().toISOString() });
  }

  async function seatSnapshotWithUsers(roomId: string) {
    const state = getLive(roomId);
    if (!state) return [];
    const rows = await userRows(state.seats.filter((s) => s.userId).map((s) => s.userId as string));
    return state.seats.map((s) => ({ index: s.index, locked: s.locked, muted: s.muted, user: s.userId && rows.get(s.userId) ? toPublicUser(rows.get(s.userId)!) : null }));
  }

  async function broadcastSeats(roomId: string) {
    io.to(`room:${roomId}`).emit('room:seats', { seats: await seatSnapshotWithUsers(roomId), micQueueLength: getLive(roomId)?.micQueue.length ?? 0 });
  }

  async function roomInfo(roomId: string) {
    const row = await one<{ id: string; name: string; description: string; cover_url: string | null; background_key: string | null; is_private: boolean; announcement: string; owner_id: string; max_mics: number; capacity: number; category_name: string | null }>(
      `select r.id, r.name, r.description, r.cover_url, r.background_key, r.is_private, r.announcement, r.owner_id, r.max_mics, r.capacity, c.name as category_name
       from rooms r left join room_categories c on c.id = r.category_id where r.id = $1`,
      [roomId],
    );
    if (!row) return null;
    const owner = await profile(row.owner_id);
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      coverUrl: row.cover_url,
      backgroundKey: row.background_key,
      isPrivate: row.is_private,
      announcement: row.announcement,
      maxMics: row.max_mics,
      capacity: row.capacity,
      category: row.category_name,
      owner: owner ? toPublicUser(owner) : null,
    };
  }

  async function seatUser(roomId: string, state: RoomLive, userId: string, requestedIndex?: number) {
    if (seatOf(state, userId)) return seatOf(state, userId)!.index;
    const canUseRequested = requestedIndex !== undefined && requestedIndex !== null && state.seats[requestedIndex] && !state.seats[requestedIndex].userId && !state.seats[requestedIndex].locked;
    const index = canUseRequested ? (requestedIndex as number) : firstFreeSeat(state);
    if (index < 0) throw new Error('no_free_seat');
    state.seats[index] = { index, userId, locked: false, muted: false };
    state.micQueue = state.micQueue.filter((id) => id !== userId);
    await persistSeat(roomId, state.seats[index]);
    await broadcastSeats(roomId);
    return index;
  }

  async function freeSeat(roomId: string, state: RoomLive, userId: string) {
    const seat = seatOf(state, userId);
    if (!seat) return;
    state.seats[seat.index] = { index: seat.index, userId: null, locked: false, muted: false };
    state.speaking.delete(userId);
    await persistSeat(roomId, state.seats[seat.index]);
    await broadcastSeats(roomId);
  }

  async function removeUserFromRoom(roomId: string, state: RoomLive, userId: string, reason: 'left' | 'kicked' | 'banned' | 'disconnected', by?: string) {
    for (const s of io.sockets.sockets.values()) {
      if (s.data.userId === userId && s.data.rooms?.has(roomId)) {
        s.leave(`room:${roomId}`);
        s.data.rooms.delete(roomId);
      }
    }
    state.listeners.delete(userId);
    state.micQueue = state.micQueue.filter((id) => id !== userId);
    await freeSeat(roomId, state, userId);
    const user = await profile(userId);
    io.to(`room:${roomId}`).emit('room:member:left', { userId, reason });
    if (reason === 'kicked' || reason === 'banned') {
      emitToUser(userId, 'room:kicked', { roomId, reason, by });
    }
    if (user && (reason === 'left' || reason === 'disconnected')) {
      // keep chat light – only mention VIP/host departures
    }
    disposeIfEmpty(roomId);
  }

  /* --------------------------- connection -------------------------- */
  io.on('connection', (socket: Sock) => {
    const userId = socket.data.userId;
    socket.join(`user:${userId}`);
    const wasOnline = setOnline(userId, 1);
    one('update users set last_seen_at = now() where id = $1', [userId]).catch(() => {});
    if (!wasOnline) broadcastPresence(userId, true).catch(() => {});
    socket.emit('connected', { userId });

    /* ------------------------------ rooms --------------------------- */
    socket.on('room:join', async (payload: { roomId: string; password?: string }, ack?: (r: unknown) => void) => {
      const reply = (r: unknown) => ack && ack(r);
      try {
        const { roomId, password } = payload ?? {};
        if (!roomId) return reply({ ok: false, error: 'room_not_found' });
        if (socket.data.rooms.has(roomId)) {
          socket.leave(`room:${roomId}`);
          socket.data.rooms.delete(roomId);
          const prev = getLive(roomId);
          if (prev) {
            const info = prev.listeners.get(userId);
            if (info) {
              info.socketIds.delete(socket.id);
              if (info.socketIds.size === 0) await removeUserFromRoom(roomId, prev, userId, 'left');
            }
          }
        }
        const room = await one<{ id: string; owner_id: string; is_private: boolean; password_hash: string | null; status: string; capacity: number }>(
          'select id, owner_id, is_private, password_hash, status, capacity from rooms where id = $1',
          [roomId],
        );
        if (!room || room.status === 'closed') return reply({ ok: false, error: 'room_not_found' });
        if (room.status === 'suspended' && room.owner_id !== userId) return reply({ ok: false, error: 'room_closed' });
        const banned = await one('select 1 from room_bans where room_id = $1 and user_id = $2', [roomId, userId]);
        if (banned) return reply({ ok: false, error: 'room_banned' });

        const state = await loadLive(roomId);
        if (!state) return reply({ ok: false, error: 'room_not_found' });
        const isMod = isModerator(state, userId);
        if (room.is_private && !isMod) {
          const invited = await one('select 1 from room_invites where room_id = $1 and invitee_id = $2', [roomId, userId]);
          if (!invited) {
            if (!room.password_hash) return reply({ ok: false, error: 'not_invited' });
            if (!password || !(await bcrypt.compare(password, room.password_hash))) return reply({ ok: false, error: 'wrong_password' });
          }
        }
        if (state.listeners.size >= room.capacity && !state.listeners.has(userId)) return reply({ ok: false, error: 'room_full', message: ROOM_ERRORS.room_full });

        socket.join(`room:${roomId}`);
        socket.data.rooms.add(roomId);
        const info = state.listeners.get(userId);
        if (info) info.socketIds.add(socket.id);
        else {
          state.listeners.set(userId, { userId, socketIds: new Set([socket.id]), joinedAt: Date.now() });
          const me = await profile(userId);
          if (me) io.to(`room:${roomId}`).emit('room:member:joined', { user: toPublicUser(me), at: Date.now() });
          if (userId === state.ownerId && !state.seats[0].userId) await seatUser(roomId, state, userId, 0);
          await awardXp(userId, 'join_room');
          await trackActivity(userId, 'join_room');
          await unlockAchievement(userId, 'first_room');
        }

        const [info2, seats, listeners, messages, mods] = await Promise.all([
          roomInfo(roomId),
          seatSnapshotWithUsers(roomId),
          userRows([...state.listeners.keys()]),
          many(
            `select m.id, m.user_id, m.content, m.type, m.created_at, u.nickname, u.avatar_url
             from room_messages m left join users u on u.id = m.user_id where m.room_id = $1 order by m.created_at desc limit 25`,
            [roomId],
          ),
          userRows([...state.mods, state.ownerId]),
        ]);
        const mySeat = seatOf(state, userId);
        reply({
          ok: true,
          room: { ...info2, listenerCount: state.listeners.size },
          seats,
          micQueue: isMod ? await Promise.all(state.micQueue.map(async (id) => toPublicUser((await profile(id))!)).filter(Boolean)) : [],
          micQueueLength: state.micQueue.length,
          micQueuePosition: state.micQueue.indexOf(userId),
          listeners: [...listeners.values()].map((u) => toPublicUser(u)),
          moderators: [...mods.values()].map((u) => toPublicUser(u)),
          messages: messages.reverse().map((m) => ({ id: m.id, userId: m.user_id, content: m.content, type: m.type, createdAt: m.created_at, user: m.nickname ? { nickname: m.nickname, avatarUrl: m.avatar_url } : null })),
          me: { role: userId === state.ownerId ? 'owner' : isMod ? 'mod' : 'member', seatIndex: mySeat?.index ?? null, muted: mySeat?.muted ?? false },
          speaking: [...state.speaking],
          voice: { mode: config.zego.appId && config.zego.serverSecret ? 'zego' : 'mesh' },
        });
        io.to(`room:${roomId}`).emit('room:update', { listenerCount: state.listeners.size });
      } catch (e) {
        const code = (e as Error).message;
        reply({ ok: false, error: ROOM_ERRORS[code] ? code : 'not_allowed', message: ROOM_ERRORS[code] ?? 'Could not join the room' });
      }
    });

    socket.on('room:leave', async (payload: { roomId: string }, ack?: (r: unknown) => void) => {
      const roomId = payload?.roomId;
      const state = getLive(roomId);
      if (!roomId || !state || !socket.data.rooms.has(roomId)) return ack?.({ ok: true });
      socket.leave(`room:${roomId}`);
      socket.data.rooms.delete(roomId);
      const info = state.listeners.get(userId);
      if (info) {
        info.socketIds.delete(socket.id);
        if (info.socketIds.size === 0) await removeUserFromRoom(roomId, state, userId, 'left');
      }
      ack?.({ ok: true });
    });

    socket.on('room:close', async (payload: { roomId: string }, ack?: (r: unknown) => void) => {
      const { roomId } = payload ?? {};
      if (!roomId || !socket.data.rooms.has(roomId)) return ack?.({ ok: false, error: 'not_in_room' });
      const state = getLive(roomId);
      if (!state || !state.listeners.has(userId) || state.ownerId !== userId) return ack?.({ ok: false, error: 'not_allowed' });
      if (roomClosingTimers.has(roomId)) return ack?.({ ok: false, error: 'room_closed' });

      try {
        const closedRoom = await one<{ id: string }>(
          `update rooms set status = 'closed', is_live = false, updated_at = now()
           where id = $1 and status = 'active' returning id`,
          [roomId],
        );
        if (!closedRoom) return ack?.({ ok: false, error: 'room_closed' });

        const endsAt = Date.now() + 5000;
        bus.emit('rooms-changed');
        io.to(`room:${roomId}`).emit('room:closing', { roomId, endsAt });
        ack?.({ ok: true, endsAt });

        const timer = setTimeout(async () => {
          roomClosingTimers.delete(roomId);
          io.to(`room:${roomId}`).emit('room:closed', { roomId });
          const current = getLive(roomId);
          if (!current) return;
          for (const memberId of [...current.listeners.keys()]) {
            try {
              await removeUserFromRoom(roomId, current, memberId, 'left');
            } catch (error) {
              console.error('[rooms] close cleanup failed', error);
            }
          }
        }, 5000);
        roomClosingTimers.set(roomId, timer);
      } catch (error) {
        console.error('[rooms] close request failed', error);
        ack?.({ ok: false, error: 'server' });
      }
    });

    const requireRoom = (roomId: string): RoomLive => {
      const state = getLive(roomId);
      if (!state || !socket.data.rooms.has(roomId) || !state.listeners.has(userId)) throw new Error('not_in_room');
      return state;
    };

    socket.on('room:seat:request', async (payload: { roomId: string }, ack?: (r: unknown) => void) => {
      try {
        const state = requireRoom(payload.roomId);
        if (!seatOf(state, userId) && !state.micQueue.includes(userId) && firstFreeSeat(state) >= 0) {
          if (isModerator(state, userId)) {
            await seatUser(payload.roomId, state, userId);
            return ack?.({ ok: true, seated: true });
          }
          state.micQueue.push(userId);
          const me = await profile(userId);
          for (const modId of [state.ownerId, ...state.mods]) emitToUser(modId, 'room:seat:requested', { roomId: payload.roomId, user: me ? toPublicUser(me) : null, position: state.micQueue.length });
          io.to(`room:${payload.roomId}`).emit('room:seats', { seats: await seatSnapshotWithUsers(payload.roomId), micQueueLength: state.micQueue.length });
        }
        ack?.({ ok: true, position: state.micQueue.indexOf(userId) + 1, seated: !!seatOf(state, userId) });
      } catch (e) {
        ack?.({ ok: false, error: (e as Error).message });
      }
    });

    socket.on('room:seat:cancel', async (payload: { roomId: string }) => {
      const state = getLive(payload.roomId);
      if (state) {
        state.micQueue = state.micQueue.filter((id) => id !== userId);
        await broadcastSeats(payload.roomId);
      }
    });

    socket.on('room:seat:approve', async (payload: { roomId: string; userId: string; seatIndex?: number }, ack?: (r: unknown) => void) => {
      try {
        const state = requireRoom(payload.roomId);
        if (!isModerator(state, userId)) throw new Error('not_allowed');
        if (!state.micQueue.includes(payload.userId) && !state.listeners.has(payload.userId)) throw new Error('not_in_room');
        const index = await seatUser(payload.roomId, state, payload.userId, payload.seatIndex);
        emitToUser(payload.userId, 'room:seat:approved', { roomId: payload.roomId, seatIndex: index });
        ack?.({ ok: true, seatIndex: index });
      } catch (e) {
        ack?.({ ok: false, error: (e as Error).message });
      }
    });

    socket.on('room:seat:reject', async (payload: { roomId: string; userId: string }) => {
      const state = requireRoom(payload.roomId);
      if (state && isModerator(state, userId)) {
        state.micQueue = state.micQueue.filter((id) => id !== payload.userId);
        emitToUser(payload.userId, 'room:seat:rejected', { roomId: payload.roomId });
        await broadcastSeats(payload.roomId);
      }
    });

    socket.on('room:seat:leave', async (payload: { roomId: string }) => {
      const state = getLive(payload.roomId);
      if (state) await freeSeat(payload.roomId, state, userId);
    });

    socket.on('room:seat:remove', async (payload: { roomId: string; seatIndex: number }) => {
      const state = requireRoom(payload.roomId);
      if (!isModerator(state, userId) && state.seats[payload.seatIndex]?.userId !== userId) return;
      const target = state.seats[payload.seatIndex]?.userId;
      if (target) {
        await freeSeat(payload.roomId, state, target);
        emitToUser(target, 'room:seat:removed', { roomId: payload.roomId });
      }
    });

    socket.on('room:seat:lock', async (payload: { roomId: string; seatIndex: number; locked: boolean }) => {
      const state = requireRoom(payload.roomId);
      if (!isModerator(state, userId)) return;
      const seat = state.seats[payload.seatIndex];
      if (!seat || (seat.userId && payload.locked)) return;
      seat.locked = !!payload.locked;
      await persistSeat(payload.roomId, seat);
      await broadcastSeats(payload.roomId);
    });

    socket.on('room:seat:mute', async (payload: { roomId: string; seatIndex: number; muted?: boolean }) => {
      const state = requireRoom(payload.roomId);
      const seat = state.seats[payload.seatIndex];
      if (!seat?.userId) return;
      const self = seat.userId === userId;
      if (!self && !isModerator(state, userId)) return;
      seat.muted = payload.muted === undefined ? !seat.muted : !!payload.muted;
      await persistSeat(payload.roomId, seat);
      await broadcastSeats(payload.roomId);
      if (!self) emitToUser(seat.userId, 'room:seat:muted', { roomId: payload.roomId, muted: seat.muted, by: 'mod' });
    });

    socket.on('room:kick', async (payload: { roomId: string; userId: string }) => {
      const state = requireRoom(payload.roomId);
      if (!isModerator(state, userId) || payload.userId === state.ownerId || isModerator(state, payload.userId)) return;
      if (state.ownerId !== userId && state.mods.has(payload.userId)) return;
      await removeUserFromRoom(payload.roomId, state, payload.userId, 'kicked', userId);
    });

    socket.on('room:ban', async (payload: { roomId: string; userId: string; reason?: string }) => {
      const state = requireRoom(payload.roomId);
      if (!isModerator(state, userId) || payload.userId === state.ownerId || isModerator(state, payload.userId)) return;
      await one(
        `insert into room_bans (room_id, user_id, banned_by, reason) values ($1, $2, $3, $4) on conflict (room_id, user_id) do nothing`,
        [payload.roomId, payload.userId, userId, payload.reason?.slice(0, 200) ?? null],
      );
      await removeUserFromRoom(payload.roomId, state, payload.userId, 'banned', userId);
    });

    socket.on('room:mod:set', async (payload: { roomId: string; userId: string; isMod: boolean }) => {
      const state = requireRoom(payload.roomId);
      if (state.ownerId !== userId || payload.userId === userId) return;
      if (payload.isMod) {
        state.mods.add(payload.userId);
        await one('insert into room_moderators (room_id, user_id) values ($1, $2) on conflict do nothing', [payload.roomId, payload.userId]);
      } else {
        state.mods.delete(payload.userId);
        await one('delete from room_moderators where room_id = $1 and user_id = $2', [payload.roomId, payload.userId]);
      }
      const rows = await userRows([...state.mods, state.ownerId]);
      io.to(`room:${payload.roomId}`).emit('room:mods', { moderators: [...rows.values()].map((u) => toPublicUser(u)) });
    });

    socket.on('room:announce', async (payload: { roomId: string; text: string }) => {
      const state = requireRoom(payload.roomId);
      if (!isModerator(state, userId)) return;
      const text = String(payload.text ?? '').slice(0, 160);
      await one('update rooms set announcement = $2, updated_at = now() where id = $1', [payload.roomId, text]);
      io.to(`room:${payload.roomId}`).emit('room:update', { announcement: text });
    });

    socket.on('room:chat', async (payload: { roomId: string; content: string }, ack?: (r: unknown) => void) => {
      try {
        const state = requireRoom(payload.roomId);
        const now = Date.now();
        socket.data.chatTimestamps = socket.data.chatTimestamps.filter((t) => now - t < 60_000);
        if (socket.data.chatTimestamps.length >= 20) throw new Error('rate_limited');
        const content = String(payload.content ?? '').trim().slice(0, 300);
        if (!content) throw new Error('invalid_move');
        socket.data.chatTimestamps.push(now);
        const me = await profile(userId);
        if (!me) throw new Error('not_in_room');
        const row = await one<{ id: string; created_at: string }>(
          "insert into room_messages (id, room_id, user_id, content, type) values ($1, $2, $3, $4, 'text') returning id, created_at",
          [newId(), payload.roomId, userId, content],
        );
        io.to(`room:${payload.roomId}`).emit('room:chat:new', {
          id: row!.id,
          userId,
          content,
          type: 'text',
          createdAt: row!.created_at,
          user: { nickname: me.nickname, avatarUrl: me.avatar_url, level: me.level, vipLevel: me.vip_level },
        });
        void awardXp(userId, 'room_chat');
        void trackActivity(userId, 'room_chat');
        ack?.({ ok: true });
      } catch (e) {
        ack?.({ ok: false, error: (e as Error).message });
      }
    });

    socket.on('room:gift', async (payload: { roomId: string; giftId: string; toUserId: string; quantity?: number }, ack?: (r: unknown) => void) => {
      try {
        const state = requireRoom(payload.roomId);
        if (!state.listeners.has(payload.toUserId)) throw new Error('not_in_room');
        const sent = await sendGiftAndNotify({ senderId: userId, receiverId: payload.toUserId, giftId: payload.giftId, quantity: payload.quantity ?? 1, roomId: payload.roomId });
        ack?.({ ok: true, gift: sent });
      } catch (e) {
        ack?.({ ok: false, error: (e as Error).message, message: (e as { message?: string }).message });
      }
    });

    socket.on('room:speaking', (payload: { roomId: string; speaking: boolean }) => {
      const state = getLive(payload.roomId);
      if (!state || !seatOf(state, userId)) return;
      const has = state.speaking.has(userId);
      if (payload.speaking && !has) {
        state.speaking.add(userId);
        socket.to(`room:${payload.roomId}`).emit('room:speaking', { userId, speaking: true });
      } else if (!payload.speaking && has) {
        state.speaking.delete(userId);
        socket.to(`room:${payload.roomId}`).emit('room:speaking', { userId, speaking: false });
      }
    });

    /* ------------------------- voice signaling ---------------------- */
    socket.on('voice:peers', (payload: { roomId: string }, ack?: (r: unknown) => void) => {
      const state = getLive(payload.roomId);
      if (!state) return ack?.({ peers: [] });
      ack?.({ peers: state.seats.filter((s) => s.userId && s.userId !== userId && !s.muted).map((s) => ({ userId: s.userId, seatIndex: s.index })) });
    });
    const relay = (event: string) => (payload: { to: string; data: unknown }, ack?: (r: unknown) => void) => {
      io.to(`user:${payload.to}`).emit(event, { from: userId, data: payload.data });
      ack?.({ ok: true });
    };
    socket.on('voice:offer', relay('voice:offer'));
    socket.on('voice:answer', relay('voice:answer'));
    socket.on('voice:ice', relay('voice:ice'));
    socket.on('voice:bye', relay('voice:bye'));

    /* ------------------------------ DMs ----------------------------- */
    socket.on('dm:send', async (payload: { conversationId: string; content?: string; type?: 'text' | 'gift' | 'room_invite'; meta?: Record<string, unknown> }, ack?: (r: unknown) => void) => {
      try {
        const message = await sendDirectMessage(userId, payload.conversationId, { content: payload.content, type: payload.type, meta: payload.meta });
        ack?.({ ok: true, message });
      } catch (e) {
        ack?.({ ok: false, error: (e as Error).message, code: (e as { code?: string }).code });
      }
    });
    socket.on('dm:typing', async (payload: { conversationId: string }) => {
      const other = await one<{ user_id: string }>('select user_id from conversation_members where conversation_id = $1 and user_id <> $2', [payload.conversationId, userId]);
      if (other) io.to(`user:${other.user_id}`).emit('dm:typing', { conversationId: payload.conversationId, userId });
    });

    /* --------------------------- disconnect ------------------------- */
    socket.on('disconnecting', async () => {
      for (const roomId of socket.data.rooms) {
        const state = getLive(roomId);
        if (!state) continue;
        const info = state.listeners.get(userId);
        if (info) {
          info.socketIds.delete(socket.id);
          if (info.socketIds.size === 0) {
            // Give quick reconnects (network blips) a moment before dropping the mic seat.
            setTimeout(() => {
              const s = getLive(roomId);
              if (!s || s.listeners.has(userId)) return;
              void removeUserFromRoom(roomId, s, userId, 'disconnected');
            }, 4000);
          }
        }
      }
    });

    socket.on('disconnect', async () => {
      const stillOnline = setOnline(userId, -1);
      if (!stillOnline) {
        await one('update users set last_seen_at = now() where id = $1', [userId]).catch(() => {});
        broadcastPresence(userId, false).catch(() => {});
      }
      games.onDisconnect(userId);
    });
  });

  /* ------------------------- domain events ------------------------- */
  bus.on('to-user', (userId: string, evt: { event: string; data: unknown }) => io.to(`user:${userId}`).emit(evt.event, evt.data));
  bus.on('room-broadcast', (roomId: string, event: string, data: unknown) => io.to(`room:${roomId}`).emit(event, data));
  bus.on('rooms-changed', () => io.emit('rooms:changed'));

  const games = attachGames(io, async (id) => {
    const row = await profile(id);
    return row ? toPublicUser(row) : null;
  });

  const stopFlush = startCounterFlush();
  return {
    io,
    close: () => {
      stopFlush();
      io.close();
    },
  };
}
