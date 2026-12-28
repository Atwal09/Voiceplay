import { Router } from 'express';
import { z } from 'zod';
import { many, one } from '../db/index.js';
import { asyncHandler } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { validate } from '../lib/validate.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(async (req, res) => {
  const limit = Math.min(100, Number(req.query.limit ?? 50) || 50);
  const offset = Math.max(0, Number(req.query.offset ?? 0) || 0);
  const rows = await many(
    `select id, type, title, body, data, is_read, created_at from notifications
     where user_id = $1 order by created_at desc limit $2 offset $3`,
    [req.user!.id, limit, offset],
  );
  const unread = await one<{ n: number }>('select count(*)::int as n from notifications where user_id = $1 and is_read = false', [req.user!.id]);
  res.json({ items: rows, unread: unread?.n ?? 0 });
}));

router.post('/read', validate(z.object({ ids: z.array(z.string().uuid()).optional(), all: z.boolean().optional() })), asyncHandler(async (req, res) => {
  const { ids, all } = req.body as { ids?: string[]; all?: boolean };
  if (all) await one('update notifications set is_read = true where user_id = $1 and is_read = false', [req.user!.id]);
  else if (ids?.length) await one('update notifications set is_read = true where user_id = $1 and id = any($2)', [req.user!.id, ids]);
  res.json({ ok: true });
}));

router.get('/unread-count', asyncHandler(async (req, res) => {
  const unread = await one<{ n: number }>('select count(*)::int as n from notifications where user_id = $1 and is_read = false', [req.user!.id]);
  res.json({ unread: unread?.n ?? 0 });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  await one('delete from notifications where id = $1 and user_id = $2', [String(req.params.id), req.user!.id]);
  res.json({ ok: true });
}));

export default router;
