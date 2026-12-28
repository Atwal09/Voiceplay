import { many, one, Tx, tx } from '../db/index.js';
import { ApiError } from './http.js';
import { emitToUser, newId } from './events.js';
import { awardXp, grantCurrency, trackActivity, unlockAchievement } from './xp.js';
import { getSetting } from './settings.js';
import { isBlockedBetween } from './users.js';

export interface GiftRow {
  id: string;
  name: string;
  price: number;
  kind: '2d' | '3d';
  tier: 'common' | 'rare' | 'epic' | 'legendary';
  model_key: string | null;
  color: string | null;
  icon: string | null;
  sound: string | null;
  is_vip_only: boolean;
  category_id: string | null;
  sort_order: number;
}

export const GIFT_SELECT = `g.id, g.name, g.price, g.kind, g.tier, g.model_key, g.color, g.icon, g.sound, g.is_vip_only, g.category_id, g.sort_order`;

export function giftActiveSql(alias = 'g') {
  return `(${alias}.is_active = true and (${alias}.start_at is null or ${alias}.start_at <= now()) and (${alias}.end_at is null or ${alias}.end_at > now()))`;
}

export function toGift(g: GiftRow) {
  return {
    id: g.id,
    name: g.name,
    price: Number(g.price),
    kind: g.kind,
    tier: g.tier,
    modelKey: g.model_key,
    color: g.color,
    icon: g.icon,
    sound: g.sound,
    isVipOnly: g.is_vip_only,
    categoryId: g.category_id,
    sortOrder: g.sort_order,
  };
}

export interface SendGiftInput {
  senderId: string;
  receiverId: string;
  giftId: string;
  quantity?: number;
  roomId?: string | null;
}

/** Mini profile attached to gift events so clients can render names without extra lookups. */
export interface GiftProfile {
  id: string;
  nickname: string;
  avatarUrl: string | null;
}

export interface SentGift {
  id: string;
  gift: ReturnType<typeof toGift>;
  senderId: string;
  receiverId: string;
  sender: GiftProfile;
  receiver: GiftProfile;
  roomId: string | null;
  quantity: number;
  coinsSpent: number;
  receiverEarn: number;
  platformFee: number;
  createdAt: string;
  senderBalance: number;
}

/**
 * Core gifting transaction: debits the sender atomically, credits the receiver's gem earnings
 * (minus the platform commission), writes the ledger and returns the record to broadcast.
 */
export async function sendGift(input: SendGiftInput): Promise<SentGift> {
  const quantity = Math.min(Math.max(1, Math.floor(input.quantity ?? 1)), 99);
  if (input.senderId === input.receiverId) throw ApiError.badRequest('You cannot send a gift to yourself', 'self_gift');
  if (await isBlockedBetween(input.senderId, input.receiverId)) throw ApiError.forbidden('You cannot send a gift to this user', 'blocked');

  const gift = await one<GiftRow>(`select ${GIFT_SELECT} from gifts g where g.id = $1 and ${giftActiveSql()}`, [input.giftId]);
  if (!gift) throw ApiError.notFound('This gift is not available', 'gift_not_found');

  const cost = Number(gift.price) * quantity;
  const commission = (await getSetting<{ commission: number }>('platform')).commission;
  const earnPerUnit = Math.round(Number(gift.price) * (1 - commission));
  const receiverEarn = earnPerUnit * quantity;
  const platformFee = cost - receiverEarn;

  const result = await tx(async (t: Tx) => {
    const sender = await t.one<{ coins: number; vip_level: number }>(
      `update users set coins = coins - $2, updated_at = now() where id = $1 and coins >= $2
       returning coins,
         coalesce((select max(level) from vip_subscriptions v where v.user_id = users.id and v.expires_at > now()), 0)::int as vip_level`,
      [input.senderId, cost],
    );
    if (!sender) throw ApiError.badRequest(`You need ${cost} coins for this gift`, 'insufficient_balance');
    if (gift.is_vip_only && sender.vip_level === 0) throw ApiError.forbidden('This gift is reserved for VIP members', 'vip_only_gift');

    const receiver = await t.one<{ gems: number }>('update users set gems = gems + $2, updated_at = now() where id = $1 returning gems', [input.receiverId, receiverEarn]);

    const txId = newId();
    await t.query(
      `insert into wallet_transactions (id, user_id, type, amount, currency, balance_after, reference_type, reference_id, description)
       values ($1, $2, 'gift_sent', $3, 'coins', $4, 'gift', $5, $6)`,
      [newId(), input.senderId, -cost, sender.coins, txId, `Gift: ${gift.name} ×${quantity}`],
    );
    if (receiverEarn > 0) {
      await t.query(
        `insert into wallet_transactions (id, user_id, type, amount, currency, balance_after, reference_type, reference_id, description)
         values ($1, $2, 'gift_received', $3, 'gems', $4, 'gift', $5, $6)`,
        [newId(), input.receiverId, receiverEarn, receiver?.gems ?? 0, txId, `Received: ${gift.name} ×${quantity}`],
      );
    }
    const txRow = await t.one<{ id: string; created_at: string }>(
      `insert into gift_transactions (id, gift_id, sender_id, receiver_id, room_id, quantity, coins_spent, receiver_earn, platform_fee)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id, created_at`,
      [txId, gift.id, input.senderId, input.receiverId, input.roomId ?? null, quantity, cost, receiverEarn, platformFee],
    );
    return { txRow: txRow!, senderCoins: sender.coins };
  });

  // Post-transaction side effects (never block the gift itself).
  await Promise.all([
    awardXp(input.senderId, 'send_gift'),
    awardXp(input.receiverId, 'receive_gift'),
    trackActivity(input.senderId, 'send_gift'),
    unlockAchievement(input.senderId, 'first_gift_sent'),
    unlockAchievement(input.receiverId, 'first_gift_received'),
    emitToUser(input.senderId, 'user:wallet', { balance: { coins: result.senderCoins } }),
    emitToUser(input.receiverId, 'user:wallet', { delta: { gems: receiverEarn } }),
  ]);
  const sentTotal = await one<{ total: number }>('select coalesce(sum(coins_spent),0)::int as total from gift_transactions where sender_id = $1', [input.senderId]);
  if ((sentTotal?.total ?? 0) >= 10_000) await unlockAchievement(input.senderId, 'high_roller');

  const profiles = await many<GiftProfile>('select id, nickname, avatar_url as "avatarUrl" from users where id = any($1)', [[input.senderId, input.receiverId]]);
  const profile = (id: string): GiftProfile => profiles.find((p) => p.id === id) ?? { id, nickname: '', avatarUrl: null };

  return {
    id: result.txRow.id,
    gift: toGift(gift),
    senderId: input.senderId,
    receiverId: input.receiverId,
    sender: profile(input.senderId),
    receiver: profile(input.receiverId),
    roomId: input.roomId ?? null,
    quantity,
    coinsSpent: cost,
    receiverEarn,
    platformFee,
    createdAt: result.txRow.created_at,
    senderBalance: result.senderCoins,
  };
}

export async function giftHistory(userId: string, direction: 'sent' | 'received', limit = 50) {
  const col = direction === 'sent' ? 'sender_id' : 'receiver_id';
  const rows = await many<{
    id: string;
    quantity: number;
    coins_spent: number;
    receiver_earn: number;
    created_at: string;
    room_id: string | null;
    gift_name: string;
    gift_icon: string | null;
    gift_model: string | null;
    gift_kind: string;
    gift_color: string | null;
    other_id: string;
    other_nickname: string;
    other_avatar: string | null;
  }>(
    `select t.id, t.quantity, t.coins_spent, t.receiver_earn, t.created_at, t.room_id,
       g.name as gift_name, g.icon as gift_icon, g.model_key as gift_model, g.kind as gift_kind, g.color as gift_color,
       (case when $2 = 'sent' then t.receiver_id else t.sender_id end) as other_id,
       u.nickname as other_nickname, u.avatar_url as other_avatar
     from gift_transactions t
     join gifts g on g.id = t.gift_id
     join users u on u.id = (case when $2 = 'sent' then t.receiver_id else t.sender_id end)
     where t.${col} = $1 order by t.created_at desc limit $3`,
    [userId, direction, limit],
  );
  return rows.map((r) => ({
    id: r.id,
    quantity: r.quantity,
    coinsSpent: r.coins_spent,
    receiverEarn: r.receiver_earn,
    createdAt: r.created_at,
    roomId: r.room_id,
    gift: { name: r.gift_name, icon: r.gift_icon, modelKey: r.gift_model, kind: r.gift_kind, color: r.gift_color },
    user: { id: r.other_id, nickname: r.other_nickname, avatarUrl: r.other_avatar },
  }));
}
