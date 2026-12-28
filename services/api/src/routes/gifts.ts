import { Router } from 'express';
import { z } from 'zod';
import { many, one } from '../db/index.js';
import { ApiError, asyncHandler } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { uuidSchema, validate } from '../lib/validate.js';
import { GIFT_SELECT, giftActiveSql, giftHistory, sendGift, toGift, type GiftRow } from '../lib/gifts.js';
import { bus, emitToUser, newId } from '../lib/events.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(async (_req, res) => {
  const categories = await many<{ id: string; name: string; slug: string; sort_order: number }>(
    'select id, name, slug, sort_order from gift_categories order by sort_order',
  );
  const gifts = await many<GiftRow & { category_id: string | null }>(
    `select ${GIFT_SELECT}, g.category_id from gifts g where ${giftActiveSql()} order by g.sort_order, g.price`,
  );
  res.json(
    categories.map((c) => ({
      ...c,
      gifts: gifts.filter((g) => g.category_id === c.id).map(toGift),
    })),
  );
}));

router.get('/history', asyncHandler(async (req, res) => {
  const direction = req.query.direction === 'received' ? 'received' : 'sent';
  const limit = Math.min(100, Number(req.query.limit ?? 50) || 50);
  res.json(await giftHistory(req.user!.id, direction, limit));
}));

const sendSchema = z.object({
  giftId: uuidSchema,
  toUserId: uuidSchema,
  quantity: z.number().int().min(1).max(99).optional(),
  roomId: uuidSchema.optional(),
});

/** Send a gift and, when it happens inside a room, announce it to everyone there. */
export async function sendGiftAndNotify(input: { senderId: string; receiverId: string; giftId: string; quantity: number; roomId?: string | null }) {
  const { roomId } = input;
  if (roomId) {
    const room = await one<{ id: string; status: string }>("select id from rooms where id = $1 and status = 'active'", [roomId]);
    if (!room) throw ApiError.notFound('Room not found', 'room_not_found');
  }
  const sent = await sendGift({ senderId: input.senderId, receiverId: input.receiverId, giftId: input.giftId, quantity: input.quantity, roomId });
  // The receiver gets the same record (with both profiles) whether or not this is a room gift.
  emitToUser(input.receiverId, 'gift:received', sent);
  if (!roomId) return sent;

  await one(
    "insert into room_messages (id, room_id, user_id, content, type, gift_id) values ($1, $2, $3, $4, 'gift', $5)",
    [newId(), roomId, input.senderId, JSON.stringify({ gift: sent.gift, quantity: sent.quantity, receiver: sent.receiver }), input.giftId],
  );
  bus.emit('room-broadcast', roomId, 'room:gift', sent);
  return sent;
}

router.post('/send', validate(sendSchema), asyncHandler(async (req, res) => {
  const { giftId, toUserId, quantity, roomId } = req.body as z.infer<typeof sendSchema>;
  const sent = await sendGiftAndNotify({ senderId: req.user!.id, receiverId: toUserId, giftId, quantity: quantity ?? 1, roomId });
  res.json(sent);
}));

export default router;
