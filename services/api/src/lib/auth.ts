import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import { one } from '../db/index.js';
import { ApiError } from './http.js';

const accessSecret = new TextEncoder().encode(config.jwt.accessSecret);
const refreshSecret = new TextEncoder().encode(config.jwt.refreshSecret);

export type TokenPayload = { sub: string; type: 'access' | 'refresh'; sid?: string };

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
export const verifyPassword = (pw: string, hash: string | null) => (hash ? bcrypt.compare(pw, hash) : Promise.resolve(false));

export async function signAccessToken(userId: string, sessionId?: string) {
  return new SignJWT({ type: 'access', sid: sessionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(config.jwt.accessTtl)
    .sign(accessSecret);
}

async function signRefreshToken(userId: string, sessionId: string) {
  return new SignJWT({ type: 'refresh', sid: sessionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${config.jwt.refreshTtlDays}d`)
    .sign(refreshSecret);
}

export async function verifyAccessToken(token: string): Promise<TokenPayload> {
  try {
    const { payload } = await jwtVerify<TokenPayload>(token, accessSecret);
    if (payload.type !== 'access') throw new Error('wrong type');
    return payload;
  } catch {
    throw ApiError.unauthorized('Invalid or expired session', 'token_invalid');
  }
}

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  expiresIn: number;
}

export async function issueSession(userId: string, meta: { deviceName?: string | null; ip?: string | null }): Promise<IssuedTokens> {
  const sessionId = crypto.randomUUID();
  const refreshToken = await signRefreshToken(userId, sessionId);
  const expiresAt = new Date(Date.now() + config.jwt.refreshTtlDays * 24 * 3600 * 1000);
  await one(
    `insert into sessions (id, user_id, refresh_hash, device_name, ip, expires_at)
     values ($1, $2, $3, $4, $5, $6)`,
    [sessionId, userId, sha256(refreshToken), meta.deviceName ?? null, meta.ip ?? null, expiresAt],
  );
  return {
    accessToken: await signAccessToken(userId, sessionId),
    refreshToken,
    sessionId,
    expiresIn: 30 * 60,
  };
}

/** Refreshes that arrive this close behind a rotation are treated as racing, not stolen. */
export const REFRESH_REUSE_GRACE_MS = 20_000;

/**
 * Validate a refresh token, rotate it, and return fresh credentials.
 *
 * Re-use detection: a token presented again after it was rotated may mean the first
 * copy was stolen, so the user is signed out everywhere. Two tabs restoring at the same
 * moment race each other, though, so replays within a short grace window simply get a
 * sibling session.
 */
export async function rotateSession(refreshToken: string, ip?: string): Promise<IssuedTokens> {
  let payload: TokenPayload;
  try {
    const res = await jwtVerify<TokenPayload>(refreshToken, refreshSecret);
    payload = res.payload;
  } catch {
    throw ApiError.unauthorized('Invalid refresh token', 'refresh_invalid');
  }
  if (payload.type !== 'refresh' || !payload.sid) throw ApiError.unauthorized('Invalid refresh token', 'refresh_invalid');

  const session = await one<{ id: string; user_id: string; refresh_hash: string; revoked_at: string | null; rotated_at: string | null; expires_at: string; device_name: string | null }>(
    'select id, user_id, refresh_hash, revoked_at, rotated_at, expires_at, device_name from sessions where id = $1',
    [payload.sid],
  );
  if (!session) throw ApiError.unauthorized('Session not found', 'refresh_invalid');
  if (sha256(refreshToken) !== session.refresh_hash) throw ApiError.unauthorized('Invalid refresh token', 'refresh_invalid');

  if (session.rotated_at) {
    const sinceRotation = Date.now() - new Date(session.rotated_at).getTime();
    if (sinceRotation >= REFRESH_REUSE_GRACE_MS) {
      await one('update sessions set revoked_at = now() where user_id = $1 and revoked_at is null', [session.user_id]);
      throw ApiError.unauthorized('Session expired, please sign in again', 'refresh_reused');
    }
    // Racing refresh: fall through and hand out a sibling session.
  } else {
    if (session.revoked_at) throw ApiError.unauthorized('Session expired, please sign in again', 'refresh_expired');
    if (new Date(session.expires_at) < new Date()) throw ApiError.unauthorized('Session expired', 'refresh_expired');
    await one("update sessions set revoked_at = now(), rotated_at = now() where id = $1", [session.id]);
  }

  return issueSession(session.user_id, { deviceName: session.device_name, ip });
}

export async function revokeSession(refreshToken: string) {
  try {
    const res = await jwtVerify<TokenPayload>(refreshToken, refreshSecret);
    if (res.payload.sid) await one('update sessions set revoked_at = now() where id = $1 and revoked_at is null', [res.payload.sid]);
  } catch {
    /* ignore invalid tokens on logout */
  }
}

export interface AuthUser {
  id: string;
  public_id: string;
  role: 'user' | 'admin' | 'superadmin';
  status: 'active' | 'suspended' | 'banned';
  level: number;
  xp: number;
  coins: number;
  gems: number;
  is_host: boolean;
  onboarding_completed_at: string | null;
  guide_key: string | null;
  language: string;
  settings: Record<string, unknown>;
  nickname: string;
}

const userCache = new Map<string, { user: AuthUser; at: number }>();

export async function loadAuthUser(id: string): Promise<AuthUser> {
  const cached = userCache.get(id);
  if (cached && Date.now() - cached.at < 5000) return cached.user;
  const row = await one<AuthUser>(
    `select id, public_id, role, status, level, xp, coins, gems, is_host, onboarding_completed_at, guide_key, language, settings, nickname
     from users where id = $1`,
    [id],
  );
  if (!row) throw ApiError.unauthorized('Account not found', 'account_not_found');
  userCache.set(id, { user: row, at: Date.now() });
  return row;
}

export function invalidateAuthUser(id: string) {
  userCache.delete(id);
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : (req.query.access_token as string | undefined);
    if (!token) throw ApiError.unauthorized();
    const payload = await verifyAccessToken(token);
    const user = await loadAuthUser(payload.sub);
    if (user.status !== 'active') throw new ApiError(403, 'This account has been suspended', 'account_suspended');
    req.user = user;
    // The session id travels inside the access token so "this device" is known without extra headers.
    req.sessionId = payload.sid;
    next();
  } catch (e) {
    next(e);
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) return next();
  verifyAccessToken(token)
    .then((p) => loadAuthUser(p.sub))
    .then((u) => {
      if (u.status === 'active') req.user = u;
      next();
    })
    .catch(() => next());
}

export const clientMeta = (req: Request) => ({
  deviceName: (req.headers['x-device-name'] as string | undefined)?.slice(0, 80) ?? (req.headers['user-agent'] as string | undefined)?.slice(0, 120),
  ip: req.ip,
});
