import { one, pool } from '../db/index.js';
import { emitToUser, newId } from './events.js';
import { getSetting } from './settings.js';

/* --------------------------- level curve --------------------------- */
export function xpForLevel(level: number): number {
  const n = Math.max(0, level - 1);
  return 100 * n + 50 * n * n;
}

export function levelFromXp(xp: number): number {
  let level = 1;
  while (xpForLevel(level + 1) <= xp && level < 999) level++;
  return level;
}

export function levelProgress(xp: number) {
  const level = levelFromXp(xp);
  const start = xpForLevel(level);
  const end = xpForLevel(level + 1);
  return { level, xp, levelStartXp: start, nextLevelXp: end, intoLevel: xp - start, needed: end - start, progress: (xp - start) / (end - start) };
}

export interface XpRule {
  xp: number;
  dailyCap?: number;
  once?: boolean;
}

export interface XpResult {
  awarded: number;
  capped: boolean;
  leveledUp: boolean;
  level: number;
  xp: number;
}

/** Grant XP with no caps (used for explicit rewards such as missions, spins and achievements). */
export async function awardRawXp(userId: string, source: string, amount: number): Promise<XpResult> {
  if (amount <= 0) return { awarded: 0, capped: false, leveledUp: false, level: 0, xp: 0 };
  await one('insert into xp_events (id, user_id, source, xp) values ($1, $2, $3, $4)', [newId(), userId, source, amount]);
  const row = (await one<{ xp: number; level: number }>(
    'update users set xp = xp + $2, updated_at = now() where id = $1 returning xp, level',
    [userId, amount],
  ))!;
  const realLevel = levelFromXp(row.xp);
  const leveledUp = realLevel > row.level;
  if (leveledUp) {
    await one('update users set level = $2 where id = $1', [userId, realLevel]);
    const progress = levelProgress(row.xp);
    emitToUser(userId, 'user:levelup', { level: realLevel, xp: row.xp, nextLevelXp: progress.nextLevelXp, levelStartXp: progress.levelStartXp });
    if (realLevel >= 5) await unlockAchievement(userId, 'level_5');
    if (realLevel >= 10) await unlockAchievement(userId, 'level_10');
  }
  return { awarded: amount, capped: false, leveledUp, level: realLevel, xp: row.xp };
}

/**
 * Award XP for a rule key, enforcing a per-day cap per source so repetitive actions
 * can never be farmed indefinitely. Returns what was actually granted.
 */
export async function awardXp(userId: string, ruleKey: string): Promise<XpResult> {
  const rules = await getSetting<Record<string, XpRule>>('xp_rules');
  const rule = rules[ruleKey];
  if (!rule) return { awarded: 0, capped: false, leveledUp: false, level: 0, xp: 0 };

  const client = await pool.connect();
  let amount = rule.xp;
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock(hashtext($1 || $2))', [userId, ruleKey]);
    const used = await client.query<{ total: number; cnt: number }>(
      `select coalesce(sum(xp), 0)::int as total, count(*)::int as cnt from xp_events
       where user_id = $1 and source = $2 and created_at::date = (now() at time zone 'utc')::date`,
      [userId, ruleKey],
    );
    const already = used.rows[0]?.total ?? 0;
    const times = used.rows[0]?.cnt ?? 0;
    if ((rule.once && times > 0) || already >= (rule.dailyCap ?? Infinity)) {
      await client.query('rollback');
      return { awarded: 0, capped: true, leveledUp: false, level: 0, xp: 0 };
    }
    amount = Math.min(amount, (rule.dailyCap ?? Infinity) - already);
    await client.query('insert into xp_events (id, user_id, source, xp) values ($1, $2, $3, $4)', [newId(), userId, ruleKey, amount]);
    const updated = await client.query<{ xp: number; level: number }>(
      'update users set xp = xp + $2, updated_at = now() where id = $1 returning xp, level',
      [userId, amount],
    );
    await client.query('commit');
    const row = updated.rows[0];
    const realLevel = levelFromXp(row.xp);
    const leveledUp = realLevel > row.level;
    if (leveledUp) {
      await one('update users set level = $2 where id = $1', [userId, realLevel]);
      const progress = levelProgress(row.xp);
      emitToUser(userId, 'user:levelup', { level: realLevel, xp: row.xp, nextLevelXp: progress.nextLevelXp, levelStartXp: progress.levelStartXp });
      if (realLevel >= 5) await unlockAchievement(userId, 'level_5');
      if (realLevel >= 10) await unlockAchievement(userId, 'level_10');
    }
    return { awarded: amount, capped: false, leveledUp, level: realLevel, xp: row.xp };
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Increment a daily mission counter, e.g. room_chat. */
export async function trackActivity(userId: string, activity: string, inc = 1) {
  await one(
    `insert into user_daily_activities (user_id, day, activity, count)
     values ($1, (now() at time zone 'utc')::date, $2, $3)
     on conflict (user_id, day, activity) do update set count = user_daily_activities.count + excluded.count`,
    [userId, activity, inc],
  );
}

/* -------------------------- achievements --------------------------- */
type AchievementRow = { id: string; key: string; name: string; coins_reward: number; gems_reward: number; xp_reward: number };
const achievementCache: { at: number; byKey: Map<string, AchievementRow> } = { at: 0, byKey: new Map() };

async function achievementByKey(key: string) {
  if (Date.now() - achievementCache.at > 60_000) {
    const rows = await pool.query<AchievementRow>('select id, key, name, coins_reward, gems_reward, xp_reward from achievements');
    achievementCache.byKey = new Map(rows.rows.map((r) => [r.key, r]));
    achievementCache.at = Date.now();
  }
  return achievementCache.byKey.get(key);
}

export function clearAchievementCache() {
  achievementCache.at = 0;
}

export async function unlockAchievement(userId: string, key: string): Promise<boolean> {
  const achievement = await achievementByKey(key);
  if (!achievement) return false;
  const inserted = await one<{ unlocked_at: string }>(
    `insert into user_achievements (user_id, achievement_id) values ($1, $2)
     on conflict (user_id, achievement_id) do nothing returning unlocked_at`,
    [userId, achievement.id],
  );
  if (!inserted) return false;
  const rewards: Record<string, number> = {};
  if (achievement.coins_reward) rewards.coins = achievement.coins_reward;
  if (achievement.gems_reward) rewards.gems = achievement.gems_reward;
  await grantCurrency(userId, rewards, 'achievement', achievement.id, `Achievement: ${achievement.name}`);
  emitToUser(userId, 'user:achievement', { key, name: achievement.name, rewards: { ...rewards, xp: achievement.xp_reward } });
  if (achievement.xp_reward) await awardRawXp(userId, 'achievement', achievement.xp_reward);
  return true;
}

/* ---------------------------- rewards ------------------------------ */
/**
 * Credit coins/gems atomically: the balance update and the ledger row are written together,
 * so the wallet history can always be reconciled against the balance.
 */
export async function grantCurrency(
  userId: string,
  rewards: Record<string, number>,
  referenceType: string,
  referenceId: string | null,
  description: string,
): Promise<void> {
  for (const currency of ['coins', 'gems'] as const) {
    const amount = rewards[currency] ?? 0;
    if (!amount) continue;
    await pool.query(
      `with upd as (
         update users set ${currency} = ${currency} + $2, updated_at = now() where id = $1 returning ${currency} as balance
       )
       insert into wallet_transactions (id, user_id, type, amount, currency, balance_after, reference_type, reference_id, description)
       select $3, $1, $4, $2, $5, balance, $6, $7::uuid, $8 from upd`,
      [userId, amount, newId(), referenceType, currency, referenceType, referenceId, description],
    );
  }
  emitToUser(userId, 'user:wallet', { delta: { coins: rewards.coins ?? 0, gems: rewards.gems ?? 0 } });
}

/** Apply a {coins,gems,xp} reward bundle. */
export async function grantRewards(
  userId: string,
  rewards: Record<string, number>,
  referenceType: string,
  referenceId: string | null,
  description: string,
) {
  await grantCurrency(userId, rewards, referenceType, referenceId, description);
  if (rewards.xp) await awardRawXp(userId, referenceType, rewards.xp);
}

/** Weighted pick from a pool. */
export function weightedPick<T extends { weight: number }>(items: T[]): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = Math.random() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

export function normalizeRewards(list: Array<{ type: string; amount: number }>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of list) if (r.type === 'coins' || r.type === 'gems' || r.type === 'xp') out[r.type] = (out[r.type] ?? 0) + r.amount;
  return out;
}
