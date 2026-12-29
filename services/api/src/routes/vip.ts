import { Router } from 'express';
import { z } from 'zod';
import { many, one, Tx, tx } from '../db/index.js';
import { ApiError, asyncHandler } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { uuidSchema, validate } from '../lib/validate.js';
import { emitToUser, newId } from '../lib/events.js';
import { notify } from '../lib/users.js';
import { unlockAchievement } from '../lib/xp.js';

const router = Router();
router.use(requireAuth);

router.get('/plans', asyncHandler(async (_req, res) => {
  const rows = await many(
    'select id, level, name, duration_days, price_coins, badge_color, frame_color, perks, is_active from vip_plans where is_active = true order by level',
  );
  res.json(rows.map((r) => ({ ...r, perks: Array.isArray(r.perks) ? r.perks : [] })));
}));

router.get('/me', asyncHandler(async (req, res) => {
  const sub = await one(
    `select s.id, s.level, s.starts_at, s.expires_at, p.name as plan_name, p.badge_color, p.frame_color, p.perks
     from vip_subscriptions s join vip_plans p on p.id = s.plan_id
     where s.user_id = $1 and s.expires_at > now() order by s.expires_at desc limit 1`,
    [req.user!.id],
  );
  const history = await many(
    `select s.id, s.level, p.name as plan_name, s.price, s.starts_at, s.expires_at, s.created_at
     from (select sub.*, coalesce((select coins from purchases pu where pu.id = sub.purchase_id), 0) as price from vip_subscriptions sub) s
     join vip_plans p on p.id = s.plan_id where s.user_id = $1 order by s.created_at desc limit 20`,
    [req.user!.id],
  );
  res.json({ active: sub ?? null, history });
}));

router.post('/purchase', validate(z.object({ planId: uuidSchema })), asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const plan = await one<{ id: string; level: number; name: string; duration_days: number; price_coins: number }>(
    'select id, level, name, duration_days, price_coins from vip_plans where id = $1 and is_active = true',
    [(req.body as { planId: string }).planId],
  );
  if (!plan) throw ApiError.notFound('Plan not found', 'plan_not_found');

  const result = await tx(async (t: Tx) => {
    const balance = await t.one<{ coins: number }>(
      'update users set coins = coins - $2, updated_at = now() where id = $1 and coins >= $2 returning coins',
      [me, plan.price_coins],
    );
    if (!balance) throw ApiError.badRequest(`You need ${plan.price_coins} coins for ${plan.name}`, 'insufficient_balance');

    const purchaseId = newId();
    await t.query(
      `insert into purchases (id, user_id, kind, package_id, coins, status, provider, idempotency_key, completed_at)
       values ($1, $2, 'vip', $3, $4, 'completed', 'coins', $5, now())`,
      [purchaseId, me, plan.id, -plan.price_coins, `vip:${plan.id}:${Date.now()}`],
    );
    await t.query(
      `insert into wallet_transactions (id, user_id, type, amount, currency, balance_after, reference_type, reference_id, description)
       values ($1, $2, 'vip_purchase', $3, 'coins', $4, 'purchase', $5, $6)`,
      [newId(), me, -plan.price_coins, balance.coins, purchaseId, `VIP ${plan.level}: ${plan.name}`],
    );

    // Renewing the same (or a lower) level extends the current membership; upgrading starts now.
    const current = await t.one<{ expires_at: string; level: number }>(
      'select expires_at, level from vip_subscriptions where user_id = $1 and expires_at > now() order by expires_at desc limit 1',
      [me],
    );
    const startsAt = current && current.level >= plan.level ? new Date(current.expires_at) : new Date();
    const expiresAt = new Date(startsAt.getTime() + plan.duration_days * 24 * 3600 * 1000);
    await t.query(
      `insert into vip_subscriptions (id, user_id, plan_id, level, starts_at, expires_at, purchase_id) values ($1, $2, $3, $4, $5, $6, $7)`,
      [newId(), me, plan.id, plan.level, startsAt, expiresAt, purchaseId],
    );
    return { expiresAt, coins: balance.coins };
  });

  await unlockAchievement(me, 'vip_member');
  await notify(me, 'vip', `Welcome to VIP ${plan.level} ✨`, `Your ${plan.name} membership is active. Enjoy your exclusive privileges.`, { level: plan.level });
  emitToUser(me, 'user:wallet', { balance: { coins: result.coins } });
  emitToUser(me, 'user:update', { reason: 'vip' });
  res.json({ ok: true, level: plan.level, name: plan.name, expiresAt: result.expiresAt, coins: result.coins });
}));

export default router;
