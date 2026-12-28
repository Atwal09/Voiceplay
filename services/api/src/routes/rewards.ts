import { Router } from 'express';
import { z } from 'zod';
import { many, one } from '../db/index.js';
import { ApiError, asyncHandler } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { validate } from '../lib/validate.js';
import { awardXp, grantRewards, levelProgress, normalizeRewards, trackActivity, unlockAchievement, weightedPick } from '../lib/xp.js';
import { getSetting } from '../lib/settings.js';
import { newId } from '../lib/events.js';

const router = Router();
router.use(requireAuth);

const todayUtc = () => new Date().toISOString().slice(0, 10);
const secondsUntilReset = () => {
  const resetHour = 0;
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, resetHour, 0, 0));
  return Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
};

/* ------------------------------- daily ----------------------------- */
router.get('/daily', asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const cfg = await getSetting<{ days: Array<{ day: number; rewards: Array<{ type: string; amount: number }> }> }>('daily_rewards');
  const last = await one<{ claimed_on: string; streak: number; day: number }>(
    'select claimed_on, streak, day from daily_claims where user_id = $1 order by claimed_on desc limit 1',
    [me],
  );
  const claimedToday = last?.claimed_on === todayUtc();
  const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
  const streakContinues = last?.claimed_on === yesterday;
  const currentStreak = claimedToday ? last!.streak : streakContinues ? last!.streak : 0;
  const nextDay = claimedToday ? last!.day : ((currentStreak % 7) + 1);
  res.json({
    claimedToday,
    streak: currentStreak,
    todayDay: nextDay,
    days: cfg.days,
    todayRewards: cfg.days.find((d) => d.day === nextDay)?.rewards ?? [],
    countdown: secondsUntilReset(),
  });
}));

router.post('/daily/claim', asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const cfg = await getSetting<{ days: Array<{ day: number; rewards: Array<{ type: string; amount: number }> }>; mystery_pool: Array<{ type: string; amount: number; weight: number }> }>('daily_rewards');
  const today = todayUtc();
  const dup = await one('select 1 from daily_claims where user_id = $1 and claimed_on = $2', [me, today]);
  if (dup) throw ApiError.conflict('Already claimed today', 'already_claimed');

  const last = await one<{ claimed_on: string; streak: number }>('select claimed_on, streak from daily_claims where user_id = $1 order by claimed_on desc limit 1', [me]);
  const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
  const streak = last?.claimed_on === yesterday ? last.streak + 1 : 1;
  const day = ((streak - 1) % 7) + 1;
  const entry = cfg.days.find((d) => d.day === day) ?? cfg.days[cfg.days.length - 1];

  const resolved: Array<{ type: string; amount: number }> = [];
  for (const r of entry.rewards) {
    if (r.type === 'mystery') {
      const pick = weightedPick(cfg.mystery_pool);
      resolved.push({ type: pick.type, amount: pick.amount });
    } else resolved.push(r);
  }
  const rewards = normalizeRewards(resolved);
  await one(
    `insert into daily_claims (user_id, claimed_on, streak, day, rewards) values ($1, $2, $3, $4, $5)
     on conflict (user_id, claimed_on) do nothing`,
    [me, today, streak, day, JSON.stringify(resolved)],
  );
  await grantRewards(me, rewards, 'daily_reward', null, `Daily reward day ${day}`);
  await awardXp(me, 'daily_claim');
  await trackActivity(me, 'daily_claim');
  if (day === 7) await unlockAchievement(me, 'streak_7');
  const balance = await one<{ coins: number; gems: number; level: number; xp: number }>('select coins, gems, level, xp from users where id = $1', [me]);
  res.json({ day, streak, rewards: resolved, balance });
}));

/* -------------------------------- spin ----------------------------- */
router.get('/spin', asyncHandler(async (req, res) => {
  const cfg = await getSetting<{ freeSpinsPerDay: number; segments: Array<{ key: string; weight: number }> }>('spin_wheel');
  const totalWeight = cfg.segments.reduce((s, x) => s + x.weight, 0);
  const today = await one<{ segment: string; rewards: unknown; created_at: string }>('select segment, rewards, created_at from spin_results where user_id = $1 and spun_on = $2', [req.user!.id, todayUtc()]);
  const spins = await one<{ n: number }>('select count(*)::int as n from spin_results where user_id = $1', [req.user!.id]);
  res.json({
    spunToday: !!today,
    todayResult: today ?? null,
    totalSpins: spins?.n ?? 0,
    freeSpinsLeft: today ? 0 : cfg.freeSpinsPerDay,
    countdown: secondsUntilReset(),
    segments: cfg.segments,
    odds: cfg.segments.map((s) => ({ key: s.key, probability: s.weight / totalWeight })),
  });
}));

router.post('/spin', asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const cfg = await getSetting<{ segments: Array<{ key: string; type: string; amount: number; weight: number }>; mystery_pool?: Array<{ type: string; amount: number; weight: number }> }>('spin_wheel');
  const daily = await getSetting<{ mystery_pool: Array<{ type: string; amount: number; weight: number }> }>('daily_rewards');
  const today = todayUtc();

  const existing = await one<{ segment: string }>('select segment from spin_results where user_id = $1 and spun_on = $2', [me, today]);
  if (existing) throw ApiError.conflict('You already used your free spin today', 'already_spun');

  const segment = weightedPick(cfg.segments);
  const rewards =
    segment.type === 'mystery'
      ? normalizeRewards([weightedPick(cfg.mystery_pool ?? daily.mystery_pool)])
      : { [segment.type]: segment.amount };

  // The unique (user, day) index is the final guard against double claims even under races.
  await one(
    `insert into spin_results (id, user_id, spun_on, segment, rewards) values ($1, $2, $3, $4, $5)
     on conflict (user_id, spun_on) do nothing`,
    [newId(), me, today, segment.key, JSON.stringify(rewards)],
  );
  const saved = await one<{ segment: string; rewards: Record<string, number>; created_at: string }>('select segment, rewards, created_at from spin_results where user_id = $1 and spun_on = $2', [me, today]);
  if (saved?.segment !== segment.key) throw ApiError.conflict('You already used your free spin today', 'already_spun');

  await grantRewards(me, rewards, 'spin', null, 'Daily spin');
  await awardXp(me, 'spin');
  await trackActivity(me, 'spin');
  const count = await one<{ n: number }>('select count(*)::int as n from spin_results where user_id = $1', [me]);
  if ((count?.n ?? 0) >= 5) await unlockAchievement(me, 'lucky_5');
  const balance = await one<{ coins: number; gems: number }>('select coins, gems from users where id = $1', [me]);
  res.json({ segment: segment.key, rewards, balance });
}));

/* ------------------------------ missions --------------------------- */
router.get('/missions', asyncHandler(async (req, res) => {
  const missions = await getSetting<Array<{ key: string; target: number; rewards: Record<string, number>; icon: string }>>('missions');
  const rows = await many<{ activity: string; count: number; claimed_at: string | null }>(
    'select activity, count, claimed_at from user_daily_activities where user_id = $1 and day = $2',
    [req.user!.id, todayUtc()],
  );
  const byKey = new Map(rows.map((r) => [r.activity, r]));
  res.json(
    missions.map((m) => {
      const progress = byKey.get(m.key);
      return { ...m, progress: Math.min(m.target, progress?.count ?? 0), complete: (progress?.count ?? 0) >= m.target, claimed: !!progress?.claimed_at };
    }),
  );
}));

router.post('/missions/:key/claim', validate(z.object({ key: z.string().max(40) }), 'params'), asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const key = req.params.key;
  const missions = await getSetting<Array<{ key: string; target: number; rewards: Record<string, number> }>>('missions');
  const mission = missions.find((m) => m.key === key);
  if (!mission) throw ApiError.notFound('Mission not found', 'mission_not_found');
  const row = await one<{ count: number; claimed_at: string | null }>(
    'select count, claimed_at from user_daily_activities where user_id = $1 and day = $2 and activity = $3 for update',
    [me, todayUtc(), key],
  ).catch(() => null);
  if (!row || row.count < mission.target) throw ApiError.badRequest('Mission is not complete yet', 'mission_incomplete');
  if (row.claimed_at) throw ApiError.conflict('Reward already claimed', 'already_claimed');
  await one('update user_daily_activities set claimed_at = now() where user_id = $1 and day = $2 and activity = $3', [me, todayUtc(), key]);
  await grantRewards(me, mission.rewards, 'mission', null, 'Daily mission completed');
  const balance = await one<{ coins: number; gems: number }>('select coins, gems from users where id = $1', [me]);
  res.json({ rewards: mission.rewards, balance });
}));

/* ---------------------------- achievements ------------------------- */
router.get('/achievements', asyncHandler(async (req, res) => {
  const rows = await many<{
    id: string;
    key: string;
    name: string;
    description: string;
    icon: string | null;
    xp_reward: number;
    coins_reward: number;
    gems_reward: number;
    sort_order: number;
    unlocked_at: string | null;
  }>(
    `select a.*, ua.unlocked_at from achievements a
     left join user_achievements ua on ua.achievement_id = a.id and ua.user_id = $1
     order by a.sort_order, a.key`,
    [req.user!.id],
  );
  res.json(rows);
}));

router.get('/level', asyncHandler(async (req, res) => {
  const row = await one<{ level: number; xp: number }>('select level, xp from users where id = $1', [req.user!.id]);
  res.json({ ...row!, ...levelProgress(row!.xp) });
}));

export default router;
