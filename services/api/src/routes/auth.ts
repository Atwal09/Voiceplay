import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { many, one } from '../db/index.js';
import {
  ApiError,
  asyncHandler,
} from '../lib/http.js';
import {
  clientMeta,
  hashPassword,
  issueSession,
  loadAuthUser,
  requireAuth,
  revokeSession,
  rotateSession,
  verifyPassword,
  invalidateAuthUser,
} from '../lib/auth.js';
import { issueOtp, verifyOtp } from '../lib/otp.js';
import { RESERVED_USERNAMES, nicknameSchema, passwordSchema, phoneSchema, usernameSchema, validate } from '../lib/validate.js';
import { getMe, randomNickname, toMe, loadFullUser } from '../lib/users.js';
import { getSetting } from '../lib/settings.js';
import { newId, newPublicId } from '../lib/events.js';
import { notify } from '../lib/users.js';
import { unlockAchievement, awardXp } from '../lib/xp.js';

const router = Router();

const authLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false });
const otpLimiter = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false });
router.use(authLimiter);

type CreateUserInput = {
  email?: string | null;
  phone?: string | null;
  nickname?: string;
  passwordHash?: string | null;
  avatarUrl?: string | null;
  language?: string;
};

/** Create an account with a permanent server-generated public id. */
export async function createUser(input: CreateUserInput) {
  const blocked = ((await getSetting<{ blockedWords: string[] }>('moderation')).blockedWords ?? []).map((w) => w.toLowerCase());
  let nickname = input.nickname ?? randomNickname();
  if (blocked.some((w) => w && nickname.toLowerCase().includes(w))) nickname = randomNickname();

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const row = await one<{ id: string }>(
        `insert into users (id, public_id, email, phone, nickname, password_hash, avatar_url, language)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
        [newId(), newPublicId(), input.email ?? null, input.phone ?? null, nickname, input.passwordHash ?? null, input.avatarUrl ?? null, input.language ?? 'en'],
      );
      return row!.id;
    } catch (e) {
      if ((e as { code?: string }).code === '23505' && (e as { constraint?: string }).constraint === 'users_public_id_key') continue;
      throw e;
    }
  }
  throw ApiError.conflict('Could not create account, please try again', 'create_failed');
}

async function respondWithUser(res: import('express').Response, userId: string, req: import('express').Request, extra: Record<string, unknown> = {}) {
  const row = await loadFullUser(userId);
  if (!row) throw ApiError.notFound('Account not found', 'account_not_found');
  if (row.status !== 'active') throw new ApiError(403, 'This account has been suspended', 'account_suspended');
  const tokens = await issueSession(userId, clientMeta(req));
  await one('update users set last_seen_at = now() where id = $1', [userId]);
  res.json({ user: await toMe(row), ...tokens, ...extra });
}

/* ------------------------------ email ------------------------------ */
const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: passwordSchema,
  nickname: nicknameSchema.optional(),
});

router.post('/register', validate(registerSchema), asyncHandler(async (req, res) => {
  const { email, password, nickname } = req.body as z.infer<typeof registerSchema>;
  const existing = await one<{ id: string }>('select id from users where lower(email) = lower($1)', [email]);
  if (existing) throw ApiError.conflict('An account with this email already exists. Sign in instead.', 'email_taken');

  const passwordHash = await hashPassword(password);
  const userId = await createUser({ email, nickname, passwordHash });
  const otp = await issueOtp(email, 'email', 'verify_email');
  await notify(userId, 'system', 'Welcome to VoicePlay 👋', 'Complete your profile to start meeting people.');
  await respondWithUser(res, userId, req, { verification: otp });
}));

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

router.post('/login', validate(loginSchema), asyncHandler(async (req, res) => {
  const { email, password } = req.body as z.infer<typeof loginSchema>;
  const row = await one<{ id: string; password_hash: string | null; status: string }>(
    'select id, password_hash, status from users where lower(email) = lower($1)',
    [email],
  );
  // Same message for unknown email / wrong password so the endpoint cannot be used to enumerate accounts.
  if (!row || !(await verifyPassword(password, row.password_hash))) {
    throw ApiError.unauthorized('Incorrect email or password', 'invalid_credentials');
  }
  if (row.status !== 'active') throw new ApiError(403, 'This account has been suspended', 'account_suspended');
  await unlockAchievement(row.id, 'first_login');
  await respondWithUser(res, row.id, req);
}));

/* ------------------------------- phone ----------------------------- */
router.post('/otp/request', otpLimiter, validate(z.object({ phone: phoneSchema })), asyncHandler(async (req, res) => {
  const { phone } = req.body as { phone: string };
  const normalized = phone.startsWith('+') ? phone : `+${phone}`;
  const otp = await issueOtp(normalized, 'sms', 'login');
  const existing = await one<{ id: string }>('select id from users where phone = $1', [normalized]);
  res.json({ ...otp, exists: !!existing });
}));

const otpVerifySchema = z.object({ phone: phoneSchema, code: z.string().regex(/^\d{4,8}$/, 'Enter the code') });

router.post('/otp/verify', validate(otpVerifySchema), asyncHandler(async (req, res) => {
  const { phone, code } = req.body as z.infer<typeof otpVerifySchema>;
  const normalized = phone.startsWith('+') ? phone : `+${phone}`;
  await verifyOtp(normalized, 'sms', code, 'login');

  let user = await one<{ id: string; status: string }>('select id, status from users where phone = $1', [normalized]);
  let isNew = false;
  if (!user) {
    const id = await createUser({ phone: normalized });
    user = { id, status: 'active' };
    isNew = true;
    await notify(id, 'system', 'Welcome to VoicePlay 👋', 'Complete your profile to start meeting people.');
  }
  if (user.status !== 'active') throw new ApiError(403, 'This account has been suspended', 'account_suspended');
  await one('update users set phone_verified_at = now() where id = $1', [user.id]);
  await unlockAchievement(user.id, 'first_login');
  await respondWithUser(res, user.id, req, { isNew });
}));

/* ------------------------------- social ---------------------------- */
type SocialProfile = { providerId: string; email?: string | null; name?: string; picture?: string | null };

async function verifyGoogle(idToken: string): Promise<SocialProfile> {
  const url = new URL('https://oauth2.googleapis.com/tokeninfo');
  url.searchParams.set('id_token', idToken);
  const res = await fetch(url);
  if (!res.ok) throw ApiError.unauthorized('Google sign-in failed', 'social_invalid');
  const data = (await res.json()) as { sub?: string; email?: string; email_verified?: boolean; aud?: string; name?: string; picture?: string };
  if (!data.sub) throw ApiError.unauthorized('Google sign-in failed', 'social_invalid');
  if (config.social.googleClientId && data.aud !== config.social.googleClientId) {
    throw ApiError.unauthorized('Google sign-in failed (audience mismatch)', 'social_invalid');
  }
  return { providerId: data.sub, email: data.email_verified ? data.email : null, name: data.name, picture: data.picture };
}

async function verifyFacebook(accessToken: string): Promise<SocialProfile> {
  if (!config.social.facebookAppId || !config.social.facebookAppSecret) {
    throw new ApiError(503, 'Facebook login is not configured on the server', 'social_not_configured');
  }
  const debug = await fetch(
    `https://graph.facebook.com/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(
      `${config.social.facebookAppId}|${config.social.facebookAppSecret}`,
    )}`,
  );
  const data = (await debug.json()) as { data?: { is_valid?: boolean; user_id?: string; app_id?: string } };
  if (!data.data?.is_valid || !data.data.user_id) throw ApiError.unauthorized('Facebook sign-in failed', 'social_invalid');
  if (data.data.app_id && data.data.app_id !== config.social.facebookAppId) throw ApiError.unauthorized('Facebook sign-in failed', 'social_invalid');
  const me = await fetch(`https://graph.facebook.com/v19.0/me?fields=id,name,email,picture&access_token=${encodeURIComponent(accessToken)}`);
  const profile = (await me.json()) as { id?: string; email?: string; name?: string; picture?: { data?: { url?: string } } };
  return { providerId: data.data.user_id, email: profile.email ?? null, name: profile.name, picture: profile.picture?.data?.url ?? null };
}

const socialSchema = z.object({
  provider: z.enum(['google', 'facebook']),
  token: z.string().min(10, 'Token is required'),
});

router.post('/social', validate(socialSchema), asyncHandler(async (req, res) => {
  const { provider, token } = req.body as z.infer<typeof socialSchema>;
  const profile = provider === 'google' ? await verifyGoogle(token) : await verifyFacebook(token);

  const identity = await one<{ user_id: string }>('select user_id from auth_identities where provider = $1 and provider_user_id = $2', [provider, profile.providerId]);
  let userId = identity?.user_id;
  let isNew = false;
  if (!userId) {
    // Link to an existing account only when the provider verified the same email; otherwise create a new one.
    const byEmail = profile.email ? await one<{ id: string }>('select id from users where lower(email) = lower($1)', [profile.email]) : null;
    userId = byEmail?.id ?? (await createUser({ email: profile.email ?? null, nickname: profile.name ?? undefined, avatarUrl: profile.picture ?? null }));
    isNew = !byEmail;
    if (!byEmail) await notify(userId, 'system', 'Welcome to VoicePlay 👋', 'Complete your profile to start meeting people.');
    await one('insert into auth_identities (id, user_id, provider, provider_user_id) values ($1, $2, $3, $4)', [newId(), userId, provider, profile.providerId]);
    if (profile.email) await one('update users set email_verified_at = coalesce(email_verified_at, now()) where id = $1 and lower(email) = lower($2)', [userId, profile.email]);
  }
  const status = await one<{ status: string }>('select status from users where id = $1', [userId]);
  if (status?.status !== 'active') throw new ApiError(403, 'This account has been suspended', 'account_suspended');
  await unlockAchievement(userId, 'first_login');
  await respondWithUser(res, userId, req, { isNew });
}));

/* -------------------------- forgot password ------------------------ */
const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email address') });

router.post('/forgot', validate(forgotSchema), asyncHandler(async (req, res) => {
  const { email } = req.body as z.infer<typeof forgotSchema>;
  const user = await one<{ id: string; password_hash: string | null }>('select id, password_hash from users where lower(email) = lower($1)', [email]);
  // Always answer the same way so the endpoint cannot be used to discover registered emails.
  let otp;
  if (user?.password_hash) otp = await issueOtp(email, 'email', 'reset');
  res.json({ ok: true, ...(otp ? { verification: otp } : {}) });
}));

const resetSchema = z.object({ email: z.string().trim().toLowerCase().email(), code: z.string().regex(/^\d{4,8}$/), password: passwordSchema });

router.post('/reset', validate(resetSchema), asyncHandler(async (req, res) => {
  const { email, code, password } = req.body as z.infer<typeof resetSchema>;
  await verifyOtp(email, 'email', code, 'reset');
  const user = await one<{ id: string }>('select id from users where lower(email) = lower($1)', [email]);
  if (!user) throw ApiError.notFound('Account not found', 'account_not_found');
  await one('update users set password_hash = $2, updated_at = now() where id = $1', [user.id, await hashPassword(password)]);
  await one('update sessions set revoked_at = now() where user_id = $1 and revoked_at is null', [user.id]);
  invalidateAuthUser(user.id);
  await notify(user.id, 'security', 'Password changed', 'Your password was reset and all devices were signed out.');
  res.json({ ok: true });
}));

/* --------------------------- verify email -------------------------- */
const codeSchema = z.object({ code: z.string().regex(/^\d{4,8}$/, 'Enter the code') });

router.post('/verify-email', requireAuth, validate(codeSchema), asyncHandler(async (req, res) => {
  const email = await one<{ email: string | null; email_verified_at: string | null }>('select email, email_verified_at from users where id = $1', [req.user!.id]);
  if (!email?.email) throw ApiError.badRequest('This account has no email address', 'no_email');
  if (email.email_verified_at) return res.json({ ok: true });
  await verifyOtp(email.email, 'email', (req.body as { code: string }).code, 'verify_email');
  await one('update users set email_verified_at = now() where id = $1', [req.user!.id]);
  invalidateAuthUser(req.user!.id);
  res.json({ ok: true });
}));

router.post('/resend-verification', requireAuth, asyncHandler(async (req, res) => {
  const email = await one<{ email: string | null; email_verified_at: string | null }>('select email, email_verified_at from users where id = $1', [req.user!.id]);
  if (!email?.email) throw ApiError.badRequest('This account has no email address', 'no_email');
  if (email.email_verified_at) return res.json({ ok: true });
  const otp = await issueOtp(email.email, 'email', 'verify_email');
  res.json({ ok: true, verification: otp });
}));

/* ------------------------------ tokens ----------------------------- */
router.post('/refresh', asyncHandler(async (req, res) => {
  const { refreshToken } = (req.body ?? {}) as { refreshToken?: string };
  if (!refreshToken) throw ApiError.badRequest('refreshToken is required', 'missing_refresh');
  const tokens = await rotateSession(refreshToken, req.ip);
  const user = await getMe(tokens.sessionId ? (await one<{ user_id: string }>('select user_id from sessions where id = $1', [tokens.sessionId]))!.user_id : '');
  res.json({ ...tokens, user });
}));

router.post('/logout', asyncHandler(async (req, res) => {
  const { refreshToken } = (req.body ?? {}) as { refreshToken?: string };
  if (refreshToken) await revokeSession(refreshToken);
  res.json({ ok: true });
}));

router.post('/logout-all', requireAuth, asyncHandler(async (req, res) => {
  await one('update sessions set revoked_at = now() where user_id = $1 and revoked_at is null', [req.user!.id]);
  res.json({ ok: true });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const me = await getMe(req.user!.id);
  if (!me) throw ApiError.notFound('Account not found', 'account_not_found');
  res.json(me);
}));

router.get('/sessions', requireAuth, asyncHandler(async (req, res) => {
  const rows = await many(
    `select id, device_name, ip, created_at, expires_at,
       (expires_at > now() and revoked_at is null) as is_active
     from sessions where user_id = $1 and revoked_at is null and expires_at > now() order by created_at desc`,
    [req.user!.id],
  );
  res.json(rows.map((r) => ({ ...r, is_current: !!req.sessionId && r.id === req.sessionId })));
}));

router.delete('/sessions/:id', requireAuth, asyncHandler(async (req, res) => {
  await one('update sessions set revoked_at = now() where id = $1 and user_id = $2', [req.params.id, req.user!.id]);
  res.json({ ok: true });
}));

/* --------------------------- linking ------------------------------- */
router.post('/link/social', requireAuth, validate(socialSchema), asyncHandler(async (req, res) => {
  const { provider, token } = req.body as z.infer<typeof socialSchema>;
  const profile = provider === 'google' ? await verifyGoogle(token) : await verifyFacebook(token);
  const existing = await one<{ user_id: string }>('select user_id from auth_identities where provider = $1 and provider_user_id = $2', [provider, profile.providerId]);
  if (existing && existing.user_id !== req.user!.id) {
    throw ApiError.conflict('This account is already linked to another VoicePlay profile', 'identity_taken');
  }
  await one(
    `insert into auth_identities (id, user_id, provider, provider_user_id) values ($1, $2, $3, $4)
     on conflict (provider, provider_user_id) do nothing`,
    [newId(), req.user!.id, provider, profile.providerId],
  );
  if (profile.email) {
    const emailFree = !(await one('select 1 from users where lower(email) = lower($1) and id <> $2', [profile.email, req.user!.id]));
    if (emailFree) await one('update users set email = coalesce(email, $2), email_verified_at = case when email is null then now() else email_verified_at end where id = $1', [req.user!.id, profile.email]);
  }
  invalidateAuthUser(req.user!.id);
  res.json({ ok: true, me: await getMe(req.user!.id) });
}));

router.post('/link/phone/request', requireAuth, validate(z.object({ phone: phoneSchema })), asyncHandler(async (req, res) => {
  const phone = (req.body as { phone: string }).phone;
  const normalized = phone.startsWith('+') ? phone : `+${phone}`;
  const taken = await one('select id from users where phone = $1 and id <> $2', [normalized, req.user!.id]);
  if (taken) throw ApiError.conflict('This phone number is already used by another account', 'phone_taken');
  const otp = await issueOtp(normalized, 'sms', 'link');
  res.json(otp);
}));

router.post('/link/phone/verify', requireAuth, validate(otpVerifySchema), asyncHandler(async (req, res) => {
  const { phone, code } = req.body as z.infer<typeof otpVerifySchema>;
  const normalized = phone.startsWith('+') ? phone : `+${phone}`;
  await verifyOtp(normalized, 'sms', code, 'link');
  await one('update users set phone = $2, phone_verified_at = now(), updated_at = now() where id = $1', [req.user!.id, normalized]);
  invalidateAuthUser(req.user!.id);
  await awardXp(req.user!.id, 'profile_complete');
  res.json({ ok: true, me: await getMe(req.user!.id) });
}));

const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema });

router.post('/password', requireAuth, validate(changePasswordSchema), asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
  const row = await one<{ password_hash: string | null }>('select password_hash from users where id = $1', [req.user!.id]);
  if (!row?.password_hash || !(await verifyPassword(currentPassword, row.password_hash))) {
    throw ApiError.unauthorized('Current password is incorrect', 'invalid_credentials');
  }
  await one('update users set password_hash = $2, updated_at = now() where id = $1', [req.user!.id, await hashPassword(newPassword)]);
  await one('update sessions set revoked_at = now() where user_id = $1 and revoked_at is null and id <> $2', [req.user!.id, req.sessionId ?? '']);
  await notify(req.user!.id, 'security', 'Password changed', 'Your password was updated successfully.');
  res.json({ ok: true });
}));

/* --------------------------- username check ------------------------ */
router.get('/check-username', asyncHandler(async (req, res) => {
  const username = String(req.query.q ?? '').trim().toLowerCase();
  const parsed = usernameSchema.safeParse(username);
  if (!parsed.success) return res.json({ available: false, reason: parsed.error.issues[0]?.message ?? 'Invalid username' });
  if (RESERVED_USERNAMES.has(username)) return res.json({ available: false, reason: 'This username is reserved' });
  const blocked = ((await getSetting<{ blockedWords: string[] }>('moderation')).blockedWords ?? []).some((w) => w && username.includes(w.toLowerCase()));
  if (blocked) return res.json({ available: false, reason: 'This username is not allowed' });
  const exists = await one('select 1 from users where username = $1', [username]);
  res.json({ available: !exists, reason: exists ? 'This username is already taken' : undefined });
}));

export default router;
