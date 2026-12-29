import { many, one, tx } from '../db/index.js';
import { ApiError } from './http.js';
import { emitToUser, newId } from './events.js';
import { awardXp, trackActivity, unlockAchievement } from './xp.js';
import { getSetting } from './settings.js';
import { PUBLIC_USER_SELECT, isBlockedBetween, notify, toPublicUser, type UserRow } from './users.js';
import { sendGift } from './gifts.js';

export interface ConversationRow {
  id: string;
  last_message_at: string | null;
  is_request: boolean;
  other_id: string;
  other_nickname: string;
  other_avatar: string | null;
  other_vip_level: number;
  other_level: number;
  last_content: string | null;
  last_type: string | null;
  last_sender_id: string | null;
  last_meta: Record<string, unknown>;
  unread: number;
}

export async function listConversations(userId: string): Promise<ConversationRow[]> {
  const rows = await many<ConversationRow & Record<string, unknown>>(
    `select c.id, c.last_message_at, m.is_request,
       o.user_id as other_id,
       u.nickname as other_nickname, u.avatar_url as other_avatar,
       coalesce((select max(level) from vip_subscriptions v where v.user_id = u.id and v.expires_at > now()), 0)::int as other_vip_level,
       u.level as other_level,
       lm.content as last_content, lm.type as last_type, lm.sender_id as last_sender_id, lm.meta as last_meta,
       (select count(*)::int from messages ms
          join conversation_members om on om.conversation_id = ms.conversation_id and om.user_id = $1
        where ms.conversation_id = c.id and ms.created_at > coalesce(om.last_read_at, to_timestamp(0)) and ms.sender_id <> $1)::int as unread
     from conversation_members m
     join conversation_members o on o.conversation_id = m.conversation_id and o.user_id <> m.user_id
     join conversations c on c.id = m.conversation_id
     join users u on u.id = o.user_id
     left join lateral (
       select content, type, sender_id, meta from messages where conversation_id = c.id order by created_at desc limit 1
     ) lm on true
     where m.user_id = $1 and m.deleted_at is null and c.last_message_at is not null
     order by c.last_message_at desc nulls last
     limit 100`,
    [userId],
  );
  return rows.map((r) => ({ ...r, last_meta: (r.last_meta ?? {}) as Record<string, unknown> })) as ConversationRow[];
}

/** Find the direct conversation between two users, or create one. */
export async function openConversation(me: string, other: string): Promise<{ id: string; created: boolean; isRequest: boolean }> {
  if (me === other) throw ApiError.badRequest('You cannot message yourself', 'self_conversation');
  if (await isBlockedBetween(me, other)) throw ApiError.forbidden('You cannot message this user', 'blocked');
  const target = await one<{ id: string }>('select id from users where id = $1 and status = \'active\'', [other]);
  if (!target) throw ApiError.notFound('User not found', 'user_not_found');

  const existing = await one<{ id: string }>(
    `select c.id from conversations c
     join conversation_members a on a.conversation_id = c.id and a.user_id = $1
     join conversation_members b on b.conversation_id = c.id and b.user_id = $2
     where (select count(*) from conversation_members m where m.conversation_id = c.id) = 2 limit 1`,
    [me, other],
  );
  if (existing) {
    await one('update conversation_members set is_request = false, deleted_at = null where conversation_id = $1 and user_id = $2', [existing.id, me]);
    return { id: existing.id, created: false, isRequest: false };
  }
  const friends = await one('select 1 from friendships where (user_a = $1 and user_b = $2) or (user_a = $2 and user_b = $1)', [me, other]);
  const id = await tx(async (t) => {
    const convId = newId();
    await t.query('insert into conversations (id) values ($1)', [convId]);
    await t.query('insert into conversation_members (conversation_id, user_id, is_request) values ($1, $2, false), ($1, $3, $4)', [convId, me, other, !friends]);
    return convId;
  });
  return { id, created: true, isRequest: !friends };
}

export async function canAccess(userId: string, conversationId: string) {
  const row = await one<{ user_id: string; is_request: boolean }>(
    'select user_id, is_request from conversation_members where conversation_id = $1 and user_id = $2 and deleted_at is null',
    [conversationId, userId],
  );
  return !!row;
}

export interface DmPayload {
  content?: string;
  type?: 'text' | 'gift' | 'room_invite';
  meta?: Record<string, unknown>;
}

/** Persist a direct message and notify the recipient. Shared by REST and sockets. */
export async function sendDirectMessage(senderId: string, conversationId: string, payload: DmPayload) {
  const type = payload.type ?? 'text';
  const content = (payload.content ?? '').trim();
  if (type === 'text' && (!content || content.length > 1000)) throw ApiError.unprocessable('Message must be between 1 and 1000 characters', 'validation_error');
  const blocked = ((await getSetting<{ blockedWords: string[] }>('moderation')).blockedWords ?? []).filter(Boolean);
  if (type === 'text' && blocked.some((w) => content.toLowerCase().includes(w.toLowerCase()))) {
    throw ApiError.unprocessable('Your message contains words that are not allowed', 'content_blocked');
  }

  const members = await many<{ user_id: string; is_request: boolean }>(
    'select user_id, is_request from conversation_members where conversation_id = $1',
    [conversationId],
  );
  const me = members.find((m) => m.user_id === senderId);
  const other = members.find((m) => m.user_id !== senderId);
  if (!me || !other) throw ApiError.forbidden('You are not part of this conversation', 'not_member');
  if (await isBlockedBetween(senderId, other.user_id)) throw ApiError.forbidden('You cannot message this user', 'blocked');

  let meta = payload.meta ?? {};
  if (type === 'gift') {
    const giftId = String((payload.meta as { giftId?: string } | undefined)?.giftId ?? '');
    const sent = await sendGift({ senderId, receiverId: other.user_id, giftId, quantity: Number((payload.meta as { quantity?: number })?.quantity ?? 1) });
    meta = { ...meta, gift: sent.gift, quantity: sent.quantity, transactionId: sent.id };
    emitToUser(other.user_id, 'gift:received', { ...sent, conversationId });
  }
  if (type === 'room_invite') {
    const roomId = String((payload.meta as { roomId?: string })?.roomId ?? '');
    const room = await one<{ id: string; name: string; is_private: boolean }>('select id, name, is_private from rooms where id = $1 and status = \'active\'', [roomId]);
    if (!room) throw ApiError.notFound('Room not found', 'room_not_found');
    meta = { ...meta, roomName: room.name };
    if (room.is_private) {
      await one(
        `insert into room_invites (id, room_id, inviter_id, invitee_id) values ($1, $2, $3, $4) on conflict (room_id, invitee_id) do nothing`,
        [newId(), room.id, senderId, other.user_id],
      );
    }
  }

  const msgId = newId();
  const message = await one<{ id: string; created_at: string }>(
    'insert into messages (id, conversation_id, sender_id, content, type, meta) values ($1, $2, $3, $4, $5, $6) returning id, created_at',
    [msgId, conversationId, senderId, type === 'text' ? content : '', type, JSON.stringify(meta)],
  );
  await tx(async (t) => {
    await t.query('update conversations set last_message_at = now() where id = $1', [conversationId]);
    await t.query('update conversation_members set last_read_at = now() where conversation_id = $1 and user_id = $2', [conversationId, senderId]);
    await t.query('update conversation_members set is_request = false where conversation_id = $1 and user_id = $2', [conversationId, other.user_id]);
  });
  await awardXp(senderId, 'send_dm');
  await trackActivity(senderId, 'dm');
  const sentCount = await one<{ n: number }>("select count(*)::int as n from messages where sender_id = $1 and type = 'text'", [senderId]);
  if ((sentCount?.n ?? 0) >= 50) await unlockAchievement(senderId, 'chatty_50');

  // The recipient's inbox row and toast show the sender, so the profile ships with the event.
  const sender = await one<UserRow>(`select ${PUBLIC_USER_SELECT} from users u where u.id = $1`, [senderId]);
  const out = {
    id: msgId,
    conversationId,
    senderId,
    content: type === 'text' ? content : '',
    type,
    meta,
    createdAt: message!.created_at,
    user: sender ? toPublicUser(sender) : undefined,
  };
  emitToUser(other.user_id, 'dm:new', out);
  if (type === 'text') {
    await notify(other.user_id, 'message', sender?.nickname ?? 'New message', content.slice(0, 80), { conversationId, userId: senderId });
  }
  return out;
}
