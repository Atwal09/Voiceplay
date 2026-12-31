import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { many, one } from '../db/index.js';
import { ApiError, asyncHandler } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { parseAsync, uuidSchema, validate } from '../lib/validate.js';
import { PUBLIC_USER_SELECT, notify, toPublicUser, type UserRow } from '../lib/users.js';
import { bus, emitToUser, newId, isOnline } from '../lib/events.js';
import { getSetting } from '../lib/settings.js';
import { unlockAchievement } from '../lib/xp.js';
import { getLive, loadLive, occupancy } from '../realtime/rooms-live.js';

const router = Router();
router.use(requireAuth);

export const BACKGROUNDS = ['aurora', 'nebula', 'sunset', 'forest', 'ocean', 'gold'] as const;
export const MIN_ROOM_MICS = 3;
export const FREE_ROOM_MAX_MICS = 5;

const ROOM_SELECT = `
  r.id, r.owner_id, r.name, r.description, r.cover_url, r.background_key, r.category_id, r.tags, r.is_private,
  (r.password_hash is not null) as has_password, r.capacity, r.max_mics, r.status, r.is_live, r.listener_count,
  r.announcement, r.created_at, r.updated_at,
  c.name as category_name, c.slug as category_slug, c.color as category_color`;

interface RoomRow {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  cover_url: string | null;
  background_key: string | null;
  category_id: string | null;
  tags: string[];
  is_private: boolean;
  has_password: boolean;
  capacity: number;
  max_mics: number;
  status: string;
  is_live: boolean;
  listener_count: number;
  announcement: string;
  created_at: string;
  category_name: string | null;
  category_slug: string | null;
  category_color: string | null;
}

async function hydrateRooms(rows: RoomRow[], viewerId: string) {
  if (!rows.length) return [];
  const ownerIds = [...new Set(rows.map((r) => r.owner_id))];
  const owners = await many<UserRow>(`select ${PUBLIC_USER_SELECT} from users u where u.id = any($1)`, [ownerIds]);
  const byId = new Map(owners.map((o) => [o.id, o]));
  return rows.map((r) => {
    const live = occupancy(r.id);
    const seats = live ? live.seatsOccupied : null;
    return {
      id: r.id,
      name: r.name,
      description: r.description,
      coverUrl: r.cover_url,
      backgroundKey: r.background_key,
      categoryId: r.category_id,
      category: r.category_name ? { name: r.category_name, slug: r.category_slug, color: r.category_color } : null,
      tags: r.tags ?? [],
      isPrivate: r.is_private,
      hasPassword: r.has_password,
      capacity: r.capacity,
      maxMics: r.max_mics,
      isLive: live ? live.isLive : r.is_live,
      listenerCount: live ? live.listenerCount : r.listener_count,
      seatsOccupied: seats ?? 0,
      announcement: r.announcement,
      createdAt: r.created_at,
      isOwner: r.owner_id === viewerId,
      owner: byId.get(r.owner_id) ? toPublicUser(byId.get(r.owner_id)!) : null,
    };
  });
}

/* ----------------------------- categories -------------------------- */
router.get('/categories', asyncHandler(async (_req, res) => {
  const rows = await many('select id, name, slug, icon, color, sort_order from room_categories where is_active = true order by sort_order, name');
  res.json(rows);
}));

/* ------------------------------- list ------------------------------ */
const listSchema = z.object({
  category: z.string().max(40).optional(),
  search: z.string().max(60).optional(),
  sort: z.enum(['popular', 'newest', 'active', 'recommended']).default('recommended'),
  scope: z.enum(['all', 'friends', 'mine', 'following']).default('all'),
  limit: z.coerce.number().int().min(1).max(60).default(30),
});

router.get('/', validate(listSchema, 'query'), asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const { category, search, sort, scope, limit } = res.locals.query as z.infer<typeof listSchema>;
  const params: unknown[] = [me];
  const where: string[] = ["r.status = 'active'", "not exists (select 1 from room_bans b where b.room_id = r.id and b.user_id = $1)"];

  if (category && category !== 'all') {
    params.push(category);
    where.push('(c.slug = $' + params.length + ' or lower(c.name) = lower($' + params.length + '))');
  }
  if (search?.trim()) {
    params.push(`%${search.trim().toLowerCase()}%`);
    where.push(`(lower(r.name) like $${params.length} or lower(r.description) like $${params.length} or exists (
      select 1 from unnest(r.tags) t where lower(t) like $${params.length}) or exists (
      select 1 from users ou where ou.id = r.owner_id and lower(ou.nickname) like $${params.length}))`);
  }
  if (scope === 'friends' || scope === 'following') {
    const join = scope === 'friends'
      ? 'exists (select 1 from friendships f where (f.user_a = r.owner_id and f.user_b = $1) or (f.user_b = r.owner_id and f.user_a = $1))'
      : 'exists (select 1 from follows fo where fo.follower_id = $1 and fo.followee_id = r.owner_id)';
    where.push(join);
  }
  if (scope === 'mine') where.push('r.owner_id = $1');
  if (scope === 'all') {
    // Public rooms, plus private ones the viewer owns, moderates or was invited to.
    where.push(`(r.is_private = false or r.owner_id = $1 or exists (select 1 from room_moderators m where m.room_id = r.id and m.user_id = $1)
      or exists (select 1 from room_invites i where i.room_id = r.id and i.invitee_id = $1))`);
  }

  const order = {
    popular: 'r.listener_count desc, r.created_at desc',
    newest: 'r.created_at desc',
    active: 'r.is_live desc, r.listener_count desc',
    recommended: 'r.is_live desc, r.listener_count desc, r.created_at desc',
  }[sort];

  const rows = await many<RoomRow>(
    `select ${ROOM_SELECT} from rooms r left join room_categories c on c.id = r.category_id
     where ${where.join(' and ')} order by ${order} limit ${limit}`,
    params,
  );
  res.json(await hydrateRooms(rows, me));
}));

/* ------------------------------ create ----------------------------- */
const createSchema = z.object({
  name: z.string().trim().min(3, 'Room name must be at least 3 characters').max(40, 'Room name must be at most 40 characters'),
  description: z.string().trim().max(200, 'Description must be at most 200 characters').optional(),
  categoryId: uuidSchema.optional(),
  tags: z.array(z.string().trim().min(2).max(16)).max(5).optional(),
  isPrivate: z.boolean().optional(),
  password: z.string().min(4, 'Password must be at least 4 characters').max(32).optional(),
  coverUrl: z.string().max(400).optional(),
  backgroundKey: z.enum(BACKGROUNDS).optional(),
  maxMics: z.number().int().min(MIN_ROOM_MICS).max(5000).optional(),
  capacity: z.number().int().min(10, 'Max listeners must be at least 10').max(30, 'Max listeners must be at most 30').optional(),
  announcement: z.string().trim().max(160).optional(),
});

router.post('/', validate(createSchema), asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const body = req.body as z.infer<typeof createSchema>;
  const rules = await getSetting<{ maxRoomsPerUser: number; defaultCapacity: number; maxMics: number }>('rooms');
  const membership = await one<{ level: number | null }>(
    'select max(level)::int as level from vip_subscriptions where user_id = $1 and expires_at > now()',
    [me],
  );
  const memberMaxMics = Math.max(20, rules.maxMics);
  const maxAllowedMics = membership?.level ? memberMaxMics : FREE_ROOM_MAX_MICS;
  const maxMics = body.maxMics ?? maxAllowedMics;
  if (maxMics > maxAllowedMics) {
    throw ApiError.unprocessable(`Your plan allows up to ${maxAllowedMics} mic seats`, 'room_mic_limit');
  }
  const count = await one<{ n: number }>("select count(*)::int as n from rooms where owner_id = $1 and status = 'active'", [me]);
  if ((count?.n ?? 0) >= rules.maxRoomsPerUser) throw ApiError.conflict(`You can host up to ${rules.maxRoomsPerUser} active rooms`, 'room_limit');

  if (body.isPrivate && !body.password) throw ApiError.unprocessable('Private rooms need a password', 'validation_error');
  if (body.coverUrl && !body.coverUrl.startsWith('/uploads/') && !body.coverUrl.startsWith('preset:')) {
    throw ApiError.unprocessable('Invalid cover image', 'validation_error');
  }
  const id = newId();
  await one(
    `insert into rooms (id, owner_id, name, description, cover_url, background_key, category_id, tags, is_private, password_hash, capacity, max_mics)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      id,
      me,
      body.name,
      body.description ?? '',
      body.coverUrl ?? null,
      body.backgroundKey ?? 'aurora',
      body.categoryId ?? null,
      body.tags ?? [],
      body.isPrivate ?? false,
      body.password ? await bcrypt.hash(body.password, 10) : null,
      body.capacity ?? rules.defaultCapacity,
      maxMics,
    ],
  );
  await one('update users set is_host = true where id = $1', [me]);
  await unlockAchievement(me, 'host_star');
  const row = await one<RoomRow>(`select ${ROOM_SELECT} from rooms r left join room_categories c on c.id = r.category_id where r.id = $1`, [id]);
  const hydrated = await hydrateRooms([row!], me);
  res.status(201).json(hydrated[0]);
}));

/* ------------------------------- mine ------------------------------ */
router.get('/mine', asyncHandler(async (req, res) => {
  const rows = await many<RoomRow>(
    `select ${ROOM_SELECT} from rooms r left join room_categories c on c.id = r.category_id
     where r.owner_id = $1 and r.status <> 'closed' order by r.created_at desc`,
    [req.user!.id],
  );
  res.json(await hydrateRooms(rows, req.user!.id));
}));

/* ------------------------------ detail ----------------------------- */
router.get('/:id', asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const room = await one<RoomRow>(`select ${ROOM_SELECT} from rooms r left join room_categories c on c.id = r.category_id where r.id = $1`, [String(req.params.id)]);
  if (!room || room.status === 'closed') throw ApiError.notFound('Room not found', 'room_not_found');
  const banned = await one('select 1 from room_bans where room_id = $1 and user_id = $2', [room.id, me]);
  if (banned) throw ApiError.forbidden('You are banned from this room', 'room_banned');

  const [owner, mods, invited] = await Promise.all([
    one<UserRow>(`select ${PUBLIC_USER_SELECT} from users u where u.id = $1`, [room.owner_id]),
    many<UserRow>(`select ${PUBLIC_USER_SELECT} from users u join room_moderators m on m.user_id = u.id where m.room_id = $1`, [room.id]),
    one('select 1 from room_invites where room_id = $1 and invitee_id = $2', [room.id, me]),
  ]);
  const state = await loadLive(room.id);
  if (!state) throw ApiError.notFound('Room not found', 'room_not_found');
  const seatUsers = state.seats.filter((s) => s.userId).map((s) => s.userId!);
  const seatRows = seatUsers.length ? await many<UserRow>(`select ${PUBLIC_USER_SELECT} from users u where u.id = any($1)`, [seatUsers]) : [];
  const byId = new Map(seatRows.map((u) => [u.id, u]));

  const isOwner = room.owner_id === me;
  const isMod = mods.some((m) => m.id === me);
  const canJoin = !room.is_private || isOwner || isMod || !!invited || room.has_password;

  res.json({
    ...(await hydrateRooms([room], me))[0],
    owner: owner ? toPublicUser(owner) : null,
    moderators: mods.map((m) => toPublicUser(m)),
    isModerator: isMod,
    invited: !!invited,
    canJoin,
    seats: state.seats.map((s) => ({
      index: s.index,
      locked: s.locked,
      muted: s.muted,
      user: s.userId && byId.get(s.userId) ? toPublicUser(byId.get(s.userId)!) : null,
    })),
    micQueueLength: state.micQueue.length,
    mySeat: state.seats.find((s) => s.userId === me)?.index ?? null,
    listenerCount: state.listeners.size,
  });
}));

/* ------------------------------ update ----------------------------- */
router.patch('/:id', validate(createSchema.partial()), asyncHandler(async (req, res) => {
  const room = await one<RoomRow>(`select ${ROOM_SELECT} from rooms r left join room_categories c on c.id = r.category_id where r.id = $1`, [String(req.params.id)]);
  if (!room) throw ApiError.notFound('Room not found', 'room_not_found');
  if (room.owner_id !== req.user!.id) throw ApiError.forbidden('Only the room owner can edit the room');
  const body = req.body as Partial<z.infer<typeof createSchema>>;
  const map: Record<string, string> = {
    name: 'name', description: 'description', categoryId: 'category_id', isPrivate: 'is_private', coverUrl: 'cover_url', backgroundKey: 'background_key', capacity: 'capacity',
  };
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [key, column] of Object.entries(map)) {
    const v = body[key as keyof typeof body];
    if (v === undefined) continue;
    params.push(Array.isArray(v) ? JSON.stringify(v) : v);
    sets.push(`${column} = $${params.length}`);
  }
  if (body.tags) {
    params.push(body.tags);
    sets.push(`tags = $${params.length}`);
  }
  if (body.password !== undefined) {
    params.push(body.password ? await bcrypt.hash(body.password, 10) : null);
    sets.push(`password_hash = $${params.length}`);
  }
  if (body.announcement !== undefined) {
    params.push(body.announcement.slice(0, 160));
    sets.push(`announcement = $${params.length}`);
  }
  if (!sets.length) throw ApiError.badRequest('Nothing to update');
  params.push(room.id);
  await one(`update rooms set ${sets.join(', ')}, updated_at = now() where id = $${params.length}`, params);
  const updated = await one<RoomRow>(`select ${ROOM_SELECT} from rooms r left join room_categories c on c.id = r.category_id where r.id = $1`, [room.id]);
  res.json((await hydrateRooms([updated!], req.user!.id))[0]);
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const room = await one<{ owner_id: string; role: string }>('select owner_id from rooms where id = $1', [String(req.params.id)]);
  if (!room) throw ApiError.notFound('Room not found', 'room_not_found');
  if (room.owner_id !== req.user!.id && !['admin', 'superadmin'].includes(req.user!.role)) throw ApiError.forbidden('Only the room owner can close the room');
  await one("update rooms set status = 'closed', is_live = false where id = $1", [String(req.params.id)]);
  bus.emit('rooms-changed');
  res.json({ ok: true });
}));

/* ---------------------------- password ----------------------------- */
router.post('/:id/verify-password', validate(z.object({ password: z.string().min(1).max(32) })), asyncHandler(async (req, res) => {
  const room = await one<{ password_hash: string | null; owner_id: string }>('select password_hash, owner_id from rooms where id = $1', [String(req.params.id)]);
  if (!room) throw ApiError.notFound('Room not found', 'room_not_found');
  if (!room.password_hash) return res.json({ ok: true });
  const ok = room.owner_id === req.user!.id || (await bcrypt.compare((req.body as { password: string }).password, room.password_hash));
  if (!ok) throw ApiError.unauthorized('Incorrect room password', 'wrong_password');
  res.json({ ok: true });
}));

/* ------------------------------ invite ----------------------------- */
router.post('/:id/invite', validate(z.object({ userId: uuidSchema })), asyncHandler(async (req, res) => {
  const { userId } = req.body as { userId: string };
  const room = await one<{ id: string; name: string; owner_id: string; is_private: boolean }>('select id, name, owner_id, is_private from rooms where id = $1', [String(req.params.id)]);
  if (!room) throw ApiError.notFound('Room not found', 'room_not_found');
  if (userId === req.user!.id) throw ApiError.badRequest('You are already in this room');
  await one(
    `insert into room_invites (id, room_id, inviter_id, invitee_id) values ($1, $2, $3, $4) on conflict (room_id, invitee_id) do nothing`,
    [newId(), room.id, req.user!.id, userId],
  );
  await notify(userId, 'room_invite', `${req.user!.nickname} invited you to ${room.name}`, 'Tap to join the room', { roomId: room.id });
  emitToUser(userId, 'room:invite', { roomId: room.id, roomName: room.name, from: { id: req.user!.id, nickname: req.user!.nickname } });
  res.json({ ok: true });
}));

/* ------------------------------ history ---------------------------- */
router.get('/:id/messages', asyncHandler(async (req, res) => {
  const limit = Math.min(60, Number(req.query.limit ?? 30) || 30);
  const rows = await many(
    `select m.id, m.user_id, m.content, m.type, m.created_at, u.nickname, u.avatar_url
     from room_messages m left join users u on u.id = m.user_id
     where m.room_id = $1 order by m.created_at desc limit $2`,
    [String(req.params.id), limit],
  );
  res.json(rows.reverse().map((r) => ({ id: r.id, userId: r.user_id, content: r.content, type: r.type, createdAt: r.created_at, user: r.nickname ? { nickname: r.nickname, avatarUrl: r.avatar_url, isOnline: isOnline(r.user_id) } : null })));
}));

export default router;
