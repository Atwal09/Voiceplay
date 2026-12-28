import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { many, one, tx, Tx } from '../db/index.js';
import { ApiError, asyncHandler } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { uuidSchema, validate } from '../lib/validate.js';
import { emitToUser, newId } from '../lib/events.js';
import { getSetting } from '../lib/settings.js';
import { unlockAchievement } from '../lib/xp.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(async (req, res) => {
  const me = await one<{ coins: number; gems: number }>('select coins, gems from users where id = $1', [req.user!.id]);
  const pending = await many(
    "select id, kind, amount_usd, coins, status, provider, created_at from purchases where user_id = $1 and status = 'pending' order by created_at desc",
    [req.user!.id],
  );
  res.json({ coins: me?.coins ?? 0, gems: me?.gems ?? 0, pendingPurchases: pending });
}));

router.get('/transactions', asyncHandler(async (req, res) => {
  const limit = Math.min(100, Number(req.query.limit ?? 50) || 50);
  const offset = Math.max(0, Number(req.query.offset ?? 0) || 0);
  const filters: string[] = ['user_id = $1'];
  const params: unknown[] = [req.user!.id];
  if (req.query.type && String(req.query.type) !== 'all') {
    params.push(String(req.query.type));
    filters.push(`type = $${params.length}`);
  }
  if (req.query.currency) {
    params.push(String(req.query.currency));
    filters.push(`currency = $${params.length}`);
  }
  const rows = await many(
    `select id, type, amount, currency, balance_after, status, reference_type, reference_id, description, created_at
     from wallet_transactions where ${filters.join(' and ')} order by created_at desc limit $${params.length + 1} offset $${params.length + 2}`,
    [...params, limit, offset],
  );
  res.json(rows);
}));

router.get('/packages', asyncHandler(async (_req, res) => {
  const rows = await many(
    'select id, name, coins, bonus_coins, price_usd, is_promo, tag from coin_packages where is_active = true order by sort_order',
  );
  res.json(rows.map((r) => ({ ...r, priceUsd: Number(r.price_usd), totalCoins: r.coins + r.bonus_coins })));
}));

const purchaseSchema = z.object({
  packageId: uuidSchema,
  provider: z.enum(['mock', 'apple', 'google']).default('mock'),
  receipt: z.string().max(4000).optional(),
  idempotencyKey: z.string().min(8).max(80),
});

/**
 * Coin recharge. `mock` completes immediately for development; store purchases must
 * carry a receipt that is verified with Apple/Google before any coin is credited.
 */
router.post('/purchase', validate(purchaseSchema), asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const { packageId, provider, receipt, idempotencyKey } = req.body as z.infer<typeof purchaseSchema>;

  const existing = await one<{ id: string; status: string; coins: number }>(
    'select id, status, coins from purchases where user_id = $1 and idempotency_key = $2',
    [me, idempotencyKey],
  );
  if (existing) {
    if (existing.status === 'completed') return res.json({ status: 'completed', purchaseId: existing.id, coins: existing.coins, duplicated: true });
    throw ApiError.conflict('This purchase is still pending', 'purchase_pending');
  }

  const pkg = await one<{ id: string; coins: number; bonus_coins: number; price_usd: string }>(
    'select id, coins, bonus_coins, price_usd from coin_packages where id = $1 and is_active = true',
    [packageId],
  );
  if (!pkg) throw ApiError.notFound('Package not found', 'package_not_found');

  let verified = provider === 'mock';
  if (provider === 'apple' || provider === 'google') {
    if (!receipt) throw ApiError.badRequest('A store receipt is required', 'receipt_required');
    verified = await verifyStoreReceipt(provider, receipt, pkg.id);
  }
  if (!verified) throw ApiError.unauthorized('Payment could not be verified', 'payment_unverified');

  const total = pkg.coins + pkg.bonus_coins;
  const purchase = await tx(async (t: Tx) => {
    const row = await t.one<{ id: string }>(
      `insert into purchases (id, user_id, kind, package_id, amount_usd, coins, status, provider, provider_receipt, idempotency_key, completed_at)
       values ($1, $2, 'coins', $3, $4, $5, 'completed', $6, $7, $8, now())
       on conflict (user_id, idempotency_key) do nothing returning id`,
      [newId(), me, pkg.id, pkg.price_usd, total, provider, receipt ?? null, idempotencyKey],
    );
    if (!row) return null;
    const balance = await t.one<{ coins: number }>('update users set coins = coins + $2, updated_at = now() where id = $1 returning coins', [me, total]);
    await t.query(
      `insert into wallet_transactions (id, user_id, type, amount, currency, balance_after, reference_type, reference_id, description, status)
       values ($1, $2, 'purchase', $3, 'coins', $4, 'purchase', $5, $6, 'completed')`,
      [newId(), me, total, balance?.coins ?? 0, row.id, `Recharge: ${pkg.coins} coins${pkg.bonus_coins ? ` + ${pkg.bonus_coins} bonus` : ''}`],
    );
    return { id: row.id, coins: total };
  });
  if (!purchase) {
    const dup = await one<{ id: string; coins: number }>('select id, coins from purchases where user_id = $1 and idempotency_key = $2', [me, idempotencyKey]);
    return res.json({ status: 'completed', purchaseId: dup?.id, coins: dup?.coins ?? total, duplicated: true });
  }
  const balance = await one<{ coins: number; gems: number }>('select coins, gems from users where id = $1', [me]);
  emitToUser(me, 'user:wallet', { balance: { coins: balance?.coins, gems: balance?.gems } });
  res.json({ status: 'completed', purchaseId: purchase.id, coins: total, balance: balance?.coins });
}));

async function verifyStoreReceipt(provider: 'apple' | 'google', receipt: string, _productId: string): Promise<boolean> {
  try {
    if (provider === 'apple') {
      const res = await fetch('https://buy.itunes.apple.com/verifyReceipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 'receipt-data': receipt, 'exclude-old-transactions': true }),
      });
      const data = (await res.json()) as { status?: number };
      return data.status === 0;
    }
    const token = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_TOKEN;
    if (!token) return false;
    const res = await fetch(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${process.env.ANDROID_PACKAGE_NAME}/purchases/products/${_productId}/tokens/${receipt}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { purchaseState?: number; consumptionState?: number };
    return data.purchaseState === 0;
  } catch (e) {
    console.error('[wallet] receipt verification failed', e);
    return false;
  }
}

router.get('/purchases', asyncHandler(async (req, res) => {
  const rows = await many(
    'select id, kind, amount_usd, coins, status, provider, created_at, completed_at from purchases where user_id = $1 order by created_at desc limit 100',
    [req.user!.id],
  );
  res.json(rows.map((r) => ({ ...r, amountUsd: r.amount_usd === null ? null : Number(r.amount_usd) })));
}));

const withdrawSchema = z.object({
  amountGems: z.number().int().positive(),
  method: z.enum(['bank', 'paypal', 'crypto', 'mobile']),
  account: z.string().trim().min(3).max(120),
});

router.post('/withdraw', validate(withdrawSchema), asyncHandler(async (req, res) => {
  const me = req.user!.id;
  const { amountGems, method, account } = req.body as z.infer<typeof withdrawSchema>;
  const platform = await getSetting<{ minWithdrawGems: number }>('platform');
  if (amountGems < platform.minWithdrawGems) throw ApiError.unprocessable(`Minimum withdrawal is ${platform.minWithdrawGems} gems`, 'validation_error');
  const pending = await one<{ total: number }>("select coalesce(sum(amount_gems),0)::int as total from withdrawal_requests where user_id = $1 and status = 'pending'", [me]);
  const gems = await one<{ gems: number }>('select gems from users where id = $1', [me]);
  if ((pending?.total ?? 0) + amountGems > (gems?.gems ?? 0)) throw ApiError.badRequest('You do not have enough gems available', 'insufficient_gems');
  const row = await one<{ id: string }>(
    `insert into withdrawal_requests (id, user_id, amount_gems, method, account) values ($1, $2, $3, $4, $5) returning id`,
    [newId(), me, amountGems, method, account],
  );
  res.status(201).json({ id: row!.id, status: 'pending', message: 'Withdrawal request submitted for review' });
}));

router.get('/withdrawals', asyncHandler(async (req, res) => {
  const rows = await many(
    'select id, amount_gems, method, status, note, created_at, reviewed_at from withdrawal_requests where user_id = $1 order by created_at desc limit 50',
    [req.user!.id],
  );
  res.json(rows);
}));

export default router;
