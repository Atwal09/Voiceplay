import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config.js';
import { many, one } from '../db/index.js';
import { ApiError, asyncHandler } from '../lib/http.js';
import { invalidateAuthUser, requireAuth } from '../lib/auth.js';
import { bioSchema, nicknameSchema, parseAsync, uuidSchema, validate } from '../lib/validate.js';
import { PUBLIC_USER_SELECT, getMe, isBlockedBetween, loadFullUser, notify, profileCompletion, toMe, toPublicUser, type UserRow } from '../lib/users.js';
import { emitToUser, newId, onlineUserIds } from '../lib/events.js';
import { awardXp, trackActivity, unlockAchievement } from '../lib/xp.js';
import { getSetting } from '../lib/settings.js';

const router = Router();
router.use(requireAuth);

/* ------------------------------ helpers ---------------------------- */
const ALLOWED_GUIDES = new Set(['luna', 'zayn', 'noor', 'omar', 'ember']);

/** Resolve a uuid, public id (VP-123456) or username to a user row. */
export async function findUser(ref: string): Promise<UserRow | null> {
  const q = PUBLIC_USER_SELECT;
  const clean = ref.trim();
  if (uuidSchema.safeParse(clean).success) return one<UserRow>(`select ${q} from users u where u.id = $1`, [clean]);
  const upper = clean.toUpperCase();
  if (/^VP-\d{5,7}$/.test(upper)) return one<UserRow>(`select ${q} from users u where u.public_id = $1`, [upper]);
  const handle = clean.replace(/^@/, '').toLowerCase();
  return one<UserRow>(`select ${q} from users u where lower(u.username) = $1`, [handle]);
}

export async function relationship(viewerId: string, targetId: string) {
  const [follow, friend, request, block] = await Promise.all([
    one('select 1 from follows where follower_id = $1 and followee_id = $2', [viewerId, targetId]),
    one('select 1 from friendships where (user_a = $1 and user_b = $2) or (user_a = $2 and user_b = $1)', [viewerId, targetId]),
    one<{ sender_id: string; id: string }>('select sender_id, id from friend_requests where status = \'pending\' and ((sender_id = $1 and receiver_id = $2) or (sender_id = $2 and receiver_id = $1))', [viewerId, targetId]),
    one<{ blocker_id: string }>('select blocker_id from blocks where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1)', [viewerId, targetId]),
  ]);
  return {
    isSelf: viewerId === targetId,
    isFollowing: !!follow,
    isFriend: !!friend,
    friendRequest: request ? (request.sender_id === viewerId ? 'sent' : 'received') : 'none',
    friendRequestId: request?.id ?? null,
    isBlocked: !!block,
    blockedByMe: block?.blocker_id === viewerId,
    canMessage: !block,
  };
}

export type Relationship = Awaited<ReturnType<typeof relationship>>;

/* ------------------------------- me -------------------------------- */
router.get('/me', asyncHandler(async (req, res) => {
  const me = await getMe(req.user!.id);
  if (!me) throw ApiError.notFound('Account not found', 'account_not_found');
  res.json(me);
}));

const patchMeSchema = z
  .object({
    username: z.string().trim().toLowerCase().min(3).max(20).optional(),
    nickname: nicknameSchema.optional(),
    bio: bioSchema.optional(),
    country: z.string().trim().min(2).max(64).optional(),
    language: z.enum(['en', 'ar']).optional(),
    gender: z.enum(['male', 'female', 'private']).optional(),
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
      .optional(),
    guideKey: z.string().optional(),
    avatarUrl: z.string().max(400).optional(),
    coverUrl: z.string().max(400).optional(),
    privacy: z
      .object({
        onlineStatus: z.enum(['everyone', 'friends', 'nobody']).optional(),
        lastSeen: z.enum(['everyone', 'friends', 'nobody']).optional(),
      })
      .optional(),
    settings: z
      .object({
        notifications: z.boolean().optional(),
        reducedMotion: z.boolean().optional(),
      })
      .optional(),
  })
  .strict();

router.patch('/me', validate(patchMeSchema), asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const body = req.body as z.infer<typeof patchMeSchema>;
  const current = await loadFullUser(userId);
  if (!current) throw ApiError.notFound();

  const fields: Record<string, unknown> = {};
  const columns: Record<string, string> = {
    username: 'username',
    nickname: 'nickname',
    bio: 'bio',
    country: 'country',
    language: 'language',
    gender: 'gender',
    dateOfBirth: 'date_of_birth',
    guideKey: 'guide_key',
    avatarUrl: 'avatar_url',
    coverUrl: 'cover_url',
  };

  const blocked = ((await getSetting<{ blockedWords: string[] }>('moderation')).blockedWords ?? []).map((w) => w.toLowerCase());
  for (const [key, column] of Object.entries(columns)) {
    const value = (body as Record<string, unknown>)[key];
    if (value === undefined) continue;
    if (key === 'guideKey' && !ALLOWED_GUIDES.has(value as string)) throw ApiError.unprocessable('Unknown guide character', 'validation_error');
    const imageValue = value as string;
    const isUploadedImage = imageValue.startsWith(`${config.publicUrl}/uploads/`);
    const isGuidePreset = imageValue.startsWith('preset:');
    const isStaticAvatar = key === 'avatarUrl' && /^avatar:(male|female)-[1-4]$/.test(imageValue);
    const isCataloguePortrait = key === 'avatarUrl' && /^photo:p(0[1-9]|1[0-4])$/.test(imageValue);
    if ((key === 'avatarUrl' || key === 'coverUrl') && !isUploadedImage && !isGuidePreset && !isStaticAvatar && !isCataloguePortrait) {
      throw ApiError.unprocessable('Invalid image', 'validation_error');
    }
    if ((key === 'dateOfBirth') && value) {
      const age = (Date.now() - new Date(value as string).getTime()) / (365.25 * 24 * 3600 * 1000);
      if (age < 13 || age > 120) throw ApiError.unprocessable('You must be at least 13 years old', 'validation_error');
    }
    if ((key === 'nickname' || key === 'username') && blocked.some((w) => w && (value as string).toLowerCase().includes(w))) {
      throw ApiError.unprocessable('That name is not allowed', 'validation_error');
    }
    fields[column] = value;
  }
  if (body.privacy) fields.privacy = { ...current.privacy, ...body.privacy };
  if (body.settings) fields.settings = { ...current.settings, ...body.settings };

  if (Object.keys(fields).length) {
    const sets = Object.keys(fields).map((k, i) => `${k} = $${i + 1}`).join(', ');
    await one(`update users set ${sets}, updated_at = now() where id = $${Object.keys(fields).length + 1}`, [
      ...Object.values(fields).map((v) => (typeof v === 'object' && v !== null ? JSON.stringify(v) : v)),
      userId,
    ]);
  }
  invalidateAuthUser(userId);
  emitToUser(userId, 'user:update', { reason: 'profile' });

  const me = await getMe(userId);
  if (body.dateOfBirth && me?.profileCompleted && !current.onboarding_completed_at) {
    await awardXp(userId, 'profile_complete');
  }
  res.json(me);
}));

router.post('/me/onboarding', asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const row = await one<{ onboarding_completed_at: string | null }>('select onboarding_completed_at from users where id = $1', [userId]);
  if (row?.onboarding_completed_at) return res.json({ ok: true, alreadyCompleted: true });
  await one('update users set onboarding_completed_at = now(), updated_at = now() where id = $1', [userId]);
  await unlockAchievement(userId, 'tutorial_done');
  res.json({ ok: true, alreadyCompleted: false });
}));

/* ------------------------------ uploads ---------------------------- */
const imageStorage = multer.memoryStorage();
const upload = multer({
  storage: imageStorage,
  limits: { fileSize: 6 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
    if (!ok) {
      cb(ApiError.unprocessable('Only JPG, PNG or WebP images are allowed'));
      return;
    }
    cb(null, true);
  },
});

const MIME_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

type UploadedImage = { buffer: Buffer; mimetype: string };

async function saveImage(file: UploadedImage | undefined, folder: 'avatars' | 'covers', column: 'avatar_url' | 'cover_url', userId: string) {
  if (!file) throw ApiError.unprocessable('Please choose an image', 'validation_error');
  const ext = MIME_EXT[file.mimetype] ?? 'bin';
  // Verify the magic bytes so a renamed non-image cannot be stored and served back.
  const isImage =
    (ext === 'jpg' && file.buffer[0] === 0xff && file.buffer[1] === 0xd8) ||
    (ext === 'png' && file.buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) ||
    (ext === 'webp' && file.buffer.subarray(0, 4).toString('ascii') === 'RIFF');
  if (!isImage) throw ApiError.unprocessable('The file is not a valid image', 'validation_error');
  const dir = path.join(config.uploadsDir, folder);
  fs.mkdirSync(dir, { recursive: true });
  const name = `${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(dir, name), file.buffer);
  const url = `${config.publicUrl}/uploads/${folder}/${name}`;
  await one(`update users set ${column} = $2, updated_at = now() where id = $1`, [userId, url]);
  invalidateAuthUser(userId);
  emitToUser(userId, 'user:update', { reason: 'profile' });
  return url;
}

router.post('/me/avatar', upload.single('file'), asyncHandler(async (req, res) => {
  const url = await saveImage(req.file, 'avatars', 'avatar_url', req.user!.id);
  const me = await getMe(req.user!.id);
  if (me?.profileCompleted) await awardXp(req.user!.id, 'profile_complete');
  res.json({ url, me });
}));

router.post('/me/cover', upload.single('file'), asyncHandler(async (req, res) => {
  const url = await saveImage(req.file, 'covers', 'cover_url', req.user!.id);
  res.json({ url });
}));

/* ---------------------------- discovery ---------------------------- */
router.get('/search', asyncHandler(async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  if (q.length < 2) return res.json([]);
  const like = `%${q.toLowerCase().replace(/[%_]/g, '\\$&')}%`;
  const rows = await many<UserRow>(
    `select ${PUBLIC_USER_SELECT} from users u
     where u.id <> $1 and u.status = 'active'
       and (lower(u.username) like $2 or lower(u.nickname) like $2 or upper(u.public_id) like upper($3))
       and not exists (select 1 from blocks b where (b.blocker_id = u.id and b.blocked_id = $1) or (b.blocker_id = $1 and b.blocked_id = u.id))
     order by (u.last_seen_at is not null) desc, u.last_seen_at desc nulls last, u.created_at desc limit 20`,
    [req.user!.id, like, `${q.toUpperCase()}%`],
  );
  res.json(rows.map((r) => toPublicUser(r)));
}));

router.get('/suggest', asyncHandler(async (req, res) => {
  const rows = await many<UserRow>(
    `select ${PUBLIC_USER_SELECT} from users u
     where u.id <> $1 and u.status = 'active'
       and not exists (select 1 from follows f where f.follower_id = $1 and f.followee_id = u.id)
       and not exists (select 1 from blocks b where (b.blocker_id = u.id and b.blocked_id = $1) or (b.blocker_id = $1 and b.blocked_id = u.id))
     order by u.level desc, u.created_at desc limit 12`,
    [req.user!.id],
  );
  res.json(rows.map((r) => toPublicUser(r)));
}));

router.get('/online', asyncHandler(async (req, res) => {
  const ids = onlineUserIds().filter((id) => id !== req.user!.id);
  if (!ids.length) return res.json([]);
  const rows = await many<UserRow>(`select ${PUBLIC_USER_SELECT} from users u where u.id = any($1)`, [ids]);
  res.json(rows.map((r) => toPublicUser(r)));
}));

/* --------------------------- static lists first -------------------- */
router.get('/friends/requests', asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const rows = await many<UserRow & { request_id: string; sender_id: string; created_at: string }>(
    `select ${PUBLIC_USER_SELECT}, fr.id as request_id, fr.sender_id, fr.created_at
     from friend_requests fr join users u on u.id = fr.sender_id
     where fr.receiver_id = $1 and fr.status = 'pending' order by fr.created_at desc limit 50`,
    [me],
  );
  res.json(rows.map((r) => ({ ...toPublicUser(r), requestId: r.request_id, createdAt: r.created_at })));
}));

router.get('/friends', asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const rows = await many<UserRow>(
    `select ${PUBLIC_USER_SELECT} from users u
     where exists (select 1 from friendships f where (f.user_a = u.id and f.user_b = $1) or (f.user_b = u.id and f.user_a = $1))
     order by u.nickname limit 200`,
    [me],
  );
  res.json(rows.map((r) => toPublicUser(r)));
}));

router.get('/blocks/list', asyncHandler(async (req, res) => {
  const rows = await many<UserRow>(
    `select ${PUBLIC_USER_SELECT} from users u join blocks b on b.blocked_id = u.id where b.blocker_id = $1 order by b.created_at desc`,
    [req.user!.id],
  );
  res.json(rows.map((r) => toPublicUser(r)));
}));

/* --------------------------- other profiles ------------------------ */
router.get('/:ref', asyncHandler(async (req, res) => {
  const user = await findUser(String(req.params.ref));
  if (!user) throw ApiError.notFound('User not found', 'user_not_found');
  const [rel, counts, gifts, achievements, isOnline] = await Promise.all([
    relationship(req.user!.id, user.id),
    one<{ followers: number; following: number; friends: number }>(
      `select
        (select count(*)::int from follows where followee_id = $1) as followers,
        (select count(*)::int from follows where follower_id = $1) as following,
        (select count(*)::int from friendships where user_a = $1 or user_b = $1) as friends`,
      [user.id],
    ),
    many<{ gift_id: string; name: string; icon: string | null; model_key: string | null; color: string | null; kind: string; total: number }>(
      `select g.id as gift_id, g.name, g.icon, g.model_key, g.color, g.kind, sum(t.quantity)::int as total
       from gift_transactions t join gifts g on g.id = t.gift_id
       where t.receiver_id = $1 group by g.id order by total desc limit 12`,
      [user.id],
    ),
    one<{ unlocked: number; total: number }>(
      `select (select count(*)::int from user_achievements where user_id = $1) as unlocked, (select count(*)::int from achievements) as total`,
      [user.id],
    ),
    Promise.resolve(true),
  ]);
  const full = await loadFullUser(user.id);
  const canSeeLastSeen =
    !!full && (full.privacy.lastSeen === 'everyone' || (full.privacy.lastSeen === 'friends' && rel.isFriend) || rel.isSelf);
  res.json({
    ...toPublicUser(user),
    lastSeenAt: canSeeLastSeen ? full?.last_seen_at ?? null : null,
    counts,
    gifts: gifts.map((g) => ({ ...g, total: Number(g.total) })),
    achievements: { unlocked: achievements?.unlocked ?? 0, total: achievements?.total ?? 0 },
    relationship: rel,
  });
}));

router.get('/:ref/followers', asyncHandler(async (req, res) => {
  const user = await findUser(String(req.params.ref));
  if (!user) throw ApiError.notFound('User not found', 'user_not_found');
  const rows = await many<UserRow>(
    `select ${PUBLIC_USER_SELECT} from users u join follows f on f.follower_id = u.id where f.followee_id = $1 order by f.created_at desc limit 100`,
    [user.id],
  );
  res.json(rows.map((r) => toPublicUser(r)));
}));

router.get('/:ref/following', asyncHandler(async (req, res) => {
  const user = await findUser(String(req.params.ref));
  if (!user) throw ApiError.notFound('User not found', 'user_not_found');
  const rows = await many<UserRow>(
    `select ${PUBLIC_USER_SELECT} from users u join follows f on f.followee_id = u.id where f.follower_id = $1 order by f.created_at desc limit 100`,
    [user.id],
  );
  res.json(rows.map((r) => toPublicUser(r)));
}));

router.get('/:ref/rooms', asyncHandler(async (req, res) => {
  const user = await findUser(String(req.params.ref));
  if (!user) throw ApiError.notFound('User not found', 'user_not_found');
  const rows = await many<{
    id: string;
    name: string;
    description: string;
    cover_url: string | null;
    background_key: string | null;
    category_id: string | null;
    tags: string[] | null;
    is_private: boolean;
    has_password: boolean;
    capacity: number;
    max_mics: number;
    is_live: boolean;
    listener_count: number;
    announcement: string;
    created_at: string;
    category_name: string | null;
    category_slug: string | null;
    category_color: string | null;
    seats_occupied: number;
  }>(
    `select r.id, r.name, r.description, r.cover_url, r.background_key, r.category_id, r.tags, r.is_private,
       (r.password_hash is not null) as has_password, r.capacity, r.max_mics, r.is_live, r.listener_count, r.announcement, r.created_at,
       c.name as category_name, c.slug as category_slug, c.color as category_color,
       (select count(*)::int from room_seats s where s.room_id = r.id) as seats_occupied
     from rooms r left join room_categories c on c.id = r.category_id
     where r.owner_id = $1 and r.status = 'active' order by r.is_live desc, r.created_at desc limit 10`,
    [user.id],
  );
  // Same camelCase shape as GET /rooms so clients can reuse their Room type.
  const owner = toPublicUser(user);
  res.json(
    rows.map((r) => ({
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
      isLive: r.is_live,
      listenerCount: r.listener_count,
      seatsOccupied: r.seats_occupied ?? 0,
      announcement: r.announcement,
      createdAt: r.created_at,
      isOwner: req.user!.id === user.id,
      owner,
    })),
  );
}));

/* ------------------------------- follow ---------------------------- */
router.post('/:ref/follow', asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const target = await findUser(String(req.params.ref));
  if (!target) throw ApiError.notFound('User not found', 'user_not_found');
  if (target.id === me) throw ApiError.badRequest('You cannot follow yourself', 'self_follow');
  if (await isBlockedBetween(me, target.id)) throw ApiError.forbidden('You cannot follow this user', 'blocked');

  const inserted = await one(
    `insert into follows (follower_id, followee_id) values ($1, $2) on conflict do nothing returning 1`,
    [me, target.id],
  );
  if (inserted) {
    await notify(target.id, 'follow', `${req.user!.nickname} started following you`, 'Tap to view their profile', { userId: me });
    await trackActivity(me, 'follow');
    await awardXp(me, 'follow');
    const count = await one<{ n: number }>('select count(*)::int as n from follows where follower_id = $1', [me]);
    if ((count?.n ?? 0) >= 10) await unlockAchievement(me, 'social_10');
  }
  res.json({ ok: true, following: true });
}));

router.delete('/:ref/follow', asyncHandler(async (req, res) => {
  const target = await findUser(String(req.params.ref));
  if (!target) throw ApiError.notFound('User not found', 'user_not_found');
  await one('delete from follows where follower_id = $1 and followee_id = $2', [req.user!.id, target.id]);
  res.json({ ok: true, following: false });
}));

/* --------------------------- friend requests ----------------------- */
router.post('/:ref/friend-request', asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const target = await findUser(String(req.params.ref));
  if (!target) throw ApiError.notFound('User not found', 'user_not_found');
  if (target.id === me) throw ApiError.badRequest('You cannot add yourself', 'self_request');
  if (await isBlockedBetween(me, target.id)) throw ApiError.forbidden('You cannot send a request to this user', 'blocked');
  const friends = await one('select 1 from friendships where (user_a = $1 and user_b = $2) or (user_a = $2 and user_b = $1)', [me, target.id]);
  if (friends) throw ApiError.conflict('You are already friends', 'already_friends');

  const reverse = await one<{ id: string }>(
    `select id from friend_requests where status = 'pending' and sender_id = $1 and receiver_id = $2`,
    [target.id, me],
  );
  if (reverse) {
    // They already asked us – treat this as accepting their request.
    await one("update friend_requests set status = 'accepted', responded_at = now() where id = $1", [reverse.id]);
    await one('insert into friendships (user_a, user_b) values (least($1,$2), greatest($1,$2)) on conflict do nothing', [me, target.id]);
    await emitToUser(target.id, 'friend:accepted', { userId: me });
    await notify(target.id, 'friend', `${req.user!.nickname} accepted your friend request`, 'You are now friends', { userId: me });
    await unlockAchievement(me, 'first_friend');
    return res.json({ ok: true, status: 'friends' });
  }

  await one(
    `insert into friend_requests (id, sender_id, receiver_id) values ($1, $2, $3)
     on conflict (sender_id, receiver_id) do update set status = 'pending', created_at = now(), responded_at = null`,
    [newId(), me, target.id],
  );
  await notify(target.id, 'friend_request', `${req.user!.nickname} sent you a friend request`, 'Accept to start chatting', { userId: me });
  await emitToUser(target.id, 'friend:request', { userId: me, direction: 'incoming' });
  res.json({ ok: true, status: 'sent' });
}));

router.delete('/:ref/friend-request', asyncHandler(async (req, res) => {
  const target = await findUser(String(req.params.ref));
  if (!target) throw ApiError.notFound('User not found', 'user_not_found');
  await one('delete from friend_requests where sender_id = $1 and receiver_id = $2 and status = \'pending\'', [req.user!.id, target.id]);
  res.json({ ok: true, status: 'none' });
}));

const requestAction = (action: 'accept' | 'decline') =>
  asyncHandler(async (req, res) => {
    const me = req.user!.id;
    const row = await one<{ id: string; sender_id: string; receiver_id: string }>(
      "select id, sender_id, receiver_id from friend_requests where id = $1 and receiver_id = $2 and status = 'pending'",
      [String(req.params.id), me],
    );
    if (!row) throw ApiError.notFound('Friend request not found', 'request_not_found');
    await one(`update friend_requests set status = $2, responded_at = now() where id = $1`, [row.id, action === 'accept' ? 'accepted' : 'declined']);
    if (action === 'accept') {
      await one('insert into friendships (user_a, user_b) values (least($1,$2), greatest($1,$2)) on conflict do nothing', [row.sender_id, me]);
      await notify(row.sender_id, 'friend', `${req.user!.nickname} accepted your friend request`, 'You are now friends', { userId: me });
      await emitToUser(row.sender_id, 'friend:accepted', { userId: me });
      await unlockAchievement(me, 'first_friend');
    }
    res.json({ ok: true });
  });

router.post('/requests/:id/accept', requestAction('accept'));
router.post('/requests/:id/decline', requestAction('decline'));

/* ------------------------------- blocks ---------------------------- */
router.post('/:ref/block', asyncHandler(async (req, res) => {
  const target = await findUser(String(req.params.ref));
  if (!target) throw ApiError.notFound('User not found', 'user_not_found');
  if (target.id === req.user!.id) throw ApiError.badRequest('You cannot block yourself', 'self_block');
  await parseAsync(z.object({ reason: z.string().max(200).optional() }), req.body ?? {}).catch(() => ({}));
  const reason = typeof (req.body as { reason?: unknown })?.reason === 'string' ? (req.body as { reason: string }).reason.slice(0, 200) : null;
  await one(
    `insert into blocks (blocker_id, blocked_id, reason) values ($1, $2, $3) on conflict (blocker_id, blocked_id) do update set reason = excluded.reason`,
    [req.user!.id, target.id, reason],
  );
  await one('delete from follows where (follower_id = $1 and followee_id = $2) or (follower_id = $2 and followee_id = $1)', [req.user!.id, target.id]);
  await one('delete from friend_requests where (sender_id = $1 and receiver_id = $2) or (sender_id = $2 and receiver_id = $1)', [req.user!.id, target.id]);
  res.json({ ok: true, blocked: true });
}));

router.delete('/:ref/block', asyncHandler(async (req, res) => {
  const target = await findUser(String(req.params.ref));
  if (!target) throw ApiError.notFound('User not found', 'user_not_found');
  await one('delete from blocks where blocker_id = $1 and blocked_id = $2', [req.user!.id, target.id]);
  res.json({ ok: true, blocked: false });
}));

/* ------------------------------- reports --------------------------- */
const REPORT_REASONS = ['harassment', 'impersonation', 'inappropriate_content', 'spam', 'scam', 'underage', 'other'] as const;

router.post('/reports', validate(z.object({ userId: uuidSchema, reason: z.enum(REPORT_REASONS), details: z.string().max(500).optional(), roomId: uuidSchema.optional() })), asyncHandler(async (req, res) => {
  const { userId, reason, details, roomId } = req.body as { userId: string; reason: string; details?: string; roomId?: string };
  if (userId === req.user!.id) throw ApiError.badRequest('You cannot report yourself', 'self_report');
  const target = await one('select 1 from users where id = $1', [userId]);
  if (!target) throw ApiError.notFound('User not found', 'user_not_found');
  const dup = await one("select 1 from reports where reporter_id = $1 and reported_user_id = $2 and status in ('open','reviewing')", [req.user!.id, userId]);
  if (dup) throw ApiError.conflict('You have already reported this user. Our team is reviewing it.', 'already_reported');
  await one(
    `insert into reports (id, reporter_id, reported_user_id, room_id, reason, details) values ($1, $2, $3, $4, $5, $6)`,
    [newId(), req.user!.id, userId, roomId ?? null, reason, details?.slice(0, 500) ?? null],
  );
  res.json({ ok: true, message: 'Thanks for reporting. Our moderation team will review it shortly.' });
}));

/* ------------------------------- settings -------------------------- */
router.put('/me/settings', asyncHandler(async (req, res) => {
  const body = await parseAsync(
    z.object({
      privacy: z.object({ onlineStatus: z.enum(['everyone', 'friends', 'nobody']).optional(), lastSeen: z.enum(['everyone', 'friends', 'nobody']).optional() }).optional(),
      settings: z.object({ notifications: z.boolean().optional(), reducedMotion: z.boolean().optional() }).optional(),
    }),
    req.body,
  );
  const current = await loadFullUser(req.user!.id);
  if (!current) throw ApiError.notFound();
  const privacy = body.privacy ? { ...current.privacy, ...body.privacy } : current.privacy;
  const settings = body.settings ? { ...current.settings, ...body.settings } : current.settings;
  await one('update users set privacy = $2, settings = $3, updated_at = now() where id = $1', [req.user!.id, JSON.stringify(privacy), JSON.stringify(settings)]);
  invalidateAuthUser(req.user!.id);
  res.json({ privacy, settings });
}));

export default router;
