import { Router } from 'express';
import { z } from 'zod';
import { many, one } from '../db/index.js';
import { ApiError, asyncHandler } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { uuidSchema, validate } from '../lib/validate.js';
import { canAccess, listConversations, openConversation, sendDirectMessage } from '../lib/chat.js';
import { isOnline } from '../lib/events.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(async (req, res) => {
  const rows = await listConversations(req.user!.id);
  res.json(
    rows.map((r) => ({
      id: r.id,
      lastMessageAt: r.last_message_at,
      isRequest: r.is_request,
      unread: r.unread,
      lastMessage: r.last_type
        ? { content: r.last_content, type: r.last_type, senderId: r.last_sender_id, meta: r.last_meta }
        : null,
      user: {
        id: r.other_id,
        nickname: r.other_nickname,
        avatarUrl: r.other_avatar,
        vipLevel: r.other_vip_level,
        level: r.other_level,
        isOnline: isOnline(r.other_id),
      },
    })),
  );
}));

router.post('/open', validate(z.object({ userId: uuidSchema })), asyncHandler(async (req, res) => {
  const { userId } = req.body as { userId: string };
  const conv = await openConversation(req.user!.id, userId);
  res.json(conv);
}));

router.get('/:id/messages', asyncHandler(async (req, res) => {
  if (!(await canAccess(req.user!.id, String(req.params.id)))) throw ApiError.forbidden('You are not part of this conversation');
  const before = typeof req.query.before === 'string' && !Number.isNaN(Date.parse(req.query.before)) ? new Date(req.query.before) : null;
  const limit = Math.min(80, Number(req.query.limit ?? 40) || 40);
  const rows = await many(
    `select m.id, m.sender_id, m.content, m.type, m.meta, m.created_at, u.nickname, u.avatar_url
     from messages m join users u on u.id = m.sender_id
     where m.conversation_id = $1 ${before ? 'and m.created_at < $3' : ''}
     order by m.created_at desc limit $2`,
    before ? [String(req.params.id), limit, before] : [String(req.params.id), limit],
  );
  res.json(
    rows.reverse().map((r) => ({
      id: r.id,
      senderId: r.sender_id,
      content: r.content,
      type: r.type,
      meta: r.meta,
      createdAt: r.created_at,
      user: { nickname: r.nickname, avatarUrl: r.avatar_url },
    })),
  );
}));

router.post('/:id/read', asyncHandler(async (req, res) => {
  if (!(await canAccess(req.user!.id, String(req.params.id)))) throw ApiError.forbidden('You are not part of this conversation');
  await one('update conversation_members set last_read_at = now(), is_request = false where conversation_id = $1 and user_id = $2', [String(req.params.id), req.user!.id]);
  res.json({ ok: true });
}));

router.post('/:id/accept', asyncHandler(async (req, res) => {
  if (!(await canAccess(req.user!.id, String(req.params.id)))) throw ApiError.forbidden('You are not part of this conversation');
  await one('update conversation_members set is_request = false where conversation_id = $1 and user_id = $2', [String(req.params.id), req.user!.id]);
  res.json({ ok: true });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  if (!(await canAccess(req.user!.id, String(req.params.id)))) throw ApiError.forbidden('You are not part of this conversation');
  await one('update conversation_members set deleted_at = now() where conversation_id = $1 and user_id = $2', [String(req.params.id), req.user!.id]);
  res.json({ ok: true });
}));

const sendSchema = z.object({
  content: z.string().max(1000).optional(),
  type: z.enum(['text', 'gift', 'room_invite']).optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
});

router.post('/:id/messages', validate(sendSchema), asyncHandler(async (req, res) => {
  if (!(await canAccess(req.user!.id, String(req.params.id)))) throw ApiError.forbidden('You are not part of this conversation');
  const message = await sendDirectMessage(req.user!.id, String(req.params.id), req.body as z.infer<typeof sendSchema>);
  res.status(201).json(message);
}));

export default router;
