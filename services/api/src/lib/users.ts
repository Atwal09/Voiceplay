import { one } from '../db/index.js';
import { emitToUser, isOnline, newId } from './events.js';
import { levelProgress } from './xp.js';

export const PUBLIC_USER_SELECT = `
  u.id, u.public_id, u.username, u.nickname, u.avatar_url, u.cover_url, u.bio, u.country, u.language, u.gender,
  u.level, u.xp, u.is_host, u.guide_key, u.created_at,
  coalesce((select max(level) from vip_subscriptions v where v.user_id = u.id and v.expires_at > now()), 0)::int as vip_level,
  (select max(expires_at) from vip_subscriptions v where v.user_id = u.id and v.expires_at > now()) as vip_expires_at`;

export interface UserRow {
  id: string;
  public_id: string;
  username: string | null;
  nickname: string;
  avatar_url: string | null;
  cover_url: string | null;
  bio: string;
  country: string | null;
  language: string;
  gender: 'male' | 'female' | 'private';
  level: number;
  xp: number;
  is_host: boolean;
  guide_key: string | null;
  created_at: string;
  vip_level: number;
  vip_expires_at: string | null;
}

export interface FullUserRow extends UserRow {
  email: string | null;
  phone: string | null;
  email_verified_at: string | null;
  phone_verified_at: string | null;
  password_hash: string | null;
  date_of_birth: string | null;
  role: string;
  status: string;
  coins: number;
  gems: number;
  privacy: Record<string, string>;
  settings: Record<string, unknown>;
  onboarding_completed_at: string | null;
  last_seen_at: string | null;
}

export function toPublicUser(row: UserRow, viewer?: { isSelf?: boolean; canSeeLastSeen?: boolean }) {
  return {
    id: row.id,
    publicId: row.public_id,
    username: row.username,
    nickname: row.nickname,
    avatarUrl: row.avatar_url,
    coverUrl: row.cover_url,
    bio: row.bio,
    country: row.country,
    language: row.language,
    gender: row.gender,
    level: row.level,
    xp: row.xp,
    isHost: row.is_host,
    guideKey: row.guide_key,
    vipLevel: row.vip_level,
    vipExpiresAt: row.vip_expires_at,
    isOnline: isOnline(row.id),
    lastSeenAt: viewer?.canSeeLastSeen ? (row as FullUserRow).last_seen_at ?? null : null,
    createdAt: row.created_at,
  };
}

export type PublicUser = ReturnType<typeof toPublicUser>;

const REQUIRED_PROFILE_FIELDS: Array<[key: keyof FullUserRow, label: string]> = [
  ['avatar_url', 'avatar'],
  ['username', 'username'],
  ['nickname', 'nickname'],
  ['date_of_birth', 'dateOfBirth'],
  ['country', 'country'],
  ['language', 'language'],
];

export function profileCompletion(row: FullUserRow) {
  const missing = REQUIRED_PROFILE_FIELDS.filter(([key]) => {
    const v = row[key];
    return v === null || v === undefined || v === '';
  }).map(([, label]) => label);
  const percent = Math.round(((REQUIRED_PROFILE_FIELDS.length - missing.length) / REQUIRED_PROFILE_FIELDS.length) * 100);
  return { percent, missing, complete: missing.length === 0 };
}

export async function loadFullUser(id: string): Promise<FullUserRow | null> {
  return one<FullUserRow>(`select ${PUBLIC_USER_SELECT}, u.email, u.phone, u.email_verified_at, u.phone_verified_at, u.password_hash,
      u.date_of_birth, u.role, u.status, u.coins, u.gems, u.privacy, u.settings, u.onboarding_completed_at, u.last_seen_at
    from users u where u.id = $1`, [id]);
}

export async function toMe(row: FullUserRow) {
  const identities = (await one<{ providers: string[] }>(
    `select coalesce(array_agg(provider), '{}') as providers from auth_identities where user_id = $1`,
    [row.id],
  ))?.providers;
  const completion = profileCompletion(row);
  return {
    id: row.id,
    publicId: row.public_id,
    email: row.email,
    phone: row.phone,
    emailVerified: !!row.email_verified_at,
    phoneVerified: !!row.phone_verified_at,
    hasPassword: !!row.password_hash,
    identities: [...(identities ?? []), ...(row.email ? ['email'] : []), ...(row.phone ? ['phone'] : [])],
    username: row.username,
    nickname: row.nickname,
    avatarUrl: row.avatar_url,
    coverUrl: row.cover_url,
    dateOfBirth: row.date_of_birth,
    gender: row.gender,
    country: row.country,
    language: row.language,
    bio: row.bio,
    guideKey: row.guide_key,
    role: row.role,
    level: row.level,
    xp: row.xp,
    xpProgress: levelProgress(row.xp),
    coins: row.coins,
    gems: row.gems,
    isHost: row.is_host,
    vip: row.vip_level > 0 ? { level: row.vip_level, expiresAt: row.vip_expires_at } : null,
    privacy: row.privacy,
    settings: row.settings,
    onboardingCompleted: !!row.onboarding_completed_at,
    profileCompleted: completion.complete,
    completion,
    createdAt: row.created_at,
  };
}

export type Me = Awaited<ReturnType<typeof toMe>>;

export async function getMe(id: string) {
  const row = await loadFullUser(id);
  if (!row) return null;
  return toMe(row);
}

const NICKNAME_ADJECTIVES = ['Lucky', 'Golden', 'Cosmic', 'Silver', 'Bright', 'Mystic', 'Happy', 'Royal', 'Swift', 'Gentle', 'Neon', 'Sunny'];
const NICKNAME_NOUNS = ['Star', 'Fox', 'Moon', 'Wolf', 'Comet', 'Tiger', 'Lotus', 'Falcon', 'Pearl', 'Panda', 'Phoenix', 'Dolphin'];

export function randomNickname() {
  const pick = <T>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
  return `${pick(NICKNAME_ADJECTIVES)}${pick(NICKNAME_NOUNS)}${Math.floor(100 + Math.random() * 900)}`;
}

export function suggestNicknames(seed?: string) {
  const base = (seed || '').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 10);
  const out = new Set<string>();
  for (let i = 0; i < 6; i++) out.add(`${base || randomNickname()}${i < 3 && base ? Math.floor(10 + Math.random() * 90) : ''}`);
  return [...out].slice(0, 4);
}

export async function isBlockedBetween(a: string, b: string) {
  const row = await one<{ n: number }>(
    'select count(*)::int as n from blocks where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1)',
    [a, b],
  );
  return (row?.n ?? 0) > 0;
}

export async function notify(userId: string, type: string, title: string, body: string, data: Record<string, unknown> = {}) {
  const row = await one<{ id: string }>(
    `insert into notifications (id, user_id, type, title, body, data) values ($1, $2, $3, $4, $5, $6) returning id`,
    [newId(), userId, type, title, body, JSON.stringify(data)],
  );
  const notification = { id: row?.id, type, title, body, data, createdAt: new Date().toISOString() };
  emitToUser(userId, 'notification:new', notification);
  return notification;
}

export async function followerIds(userId: string): Promise<string[]> {
  const rows = await one<{ ids: string[] }>(`select coalesce(array_agg(follower_id), '{}') as ids from follows where followee_id = $1`, [userId]);
  return rows?.ids ?? [];
}

export async function friendIds(userId: string): Promise<string[]> {
  const rows = await one<{ ids: string[] }>(
    `select coalesce(array_agg(case when user_a = $1 then user_b else user_a end), '{}') as ids from friendships where user_a = $1 or user_b = $1`,
    [userId],
  );
  return rows?.ids ?? [];
}
