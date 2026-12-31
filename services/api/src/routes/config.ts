import { Router } from 'express';
import { many } from '../db/index.js';
import { asyncHandler } from '../lib/http.js';
import { optionalAuth } from '../lib/auth.js';
import { GIFT_SELECT, giftActiveSql, toGift, type GiftRow } from '../lib/gifts.js';
import { getSetting } from '../lib/settings.js';
import { BACKGROUNDS, FREE_ROOM_MAX_MICS, MIN_ROOM_MICS } from './rooms.js';

const router = Router();
router.use(optionalAuth);

let cache: { at: number; data: unknown } | null = null;

export const GUIDES = [
  { key: 'luna', name: 'Luna', title: 'Star Guide', suggestedFor: ['en'], description: 'A dreamy stargazer who knows every corner of VoicePlay.' },
  { key: 'zayn', name: 'Zayn', title: 'Game Buddy', suggestedFor: ['en'], description: 'A chill gamer who loves a good challenge.' },
  { key: 'noor', name: 'Noor', title: 'Desert Rose', suggestedFor: ['ar'], description: 'A warm guide who lights up every room.' },
  { key: 'omar', name: 'Omar', title: 'Desert Host', suggestedFor: ['ar'], description: 'A generous host with the best stories.' },
  { key: 'ember', name: 'Ember', title: 'Fire Spirit', suggestedFor: ['en', 'ar'], description: 'A playful spirit who never sits still.' },
];

/** Everything the app needs at boot: catalogues, configs and CMS content. */
router.get('/', asyncHandler(async (_req, res) => {
  if (cache && Date.now() - cache.at < 15_000) return res.json(cache.data);
  const [platform, daily, spin, missions, games, roomCategories, banners, packages, vipPlans, achievements, giftCategories, giftRows, roomRules] = await Promise.all([
    getSetting('platform'),
    getSetting('daily_rewards'),
    getSetting('spin_wheel'),
    getSetting('missions'),
    getSetting('games'),
    many('select id, name, slug, icon, color, sort_order from room_categories where is_active = true order by sort_order, name'),
    many(
      `select id, title, subtitle, image_url, action_type, action_value, sort_order from banners
       where is_active = true and image_url is not null
         and (start_at is null or start_at <= now()) and (end_at is null or end_at > now())
       order by sort_order`,
    ),
    many('select id, name, coins, bonus_coins, price_usd, is_promo, tag from coin_packages where is_active = true order by sort_order'),
    many('select id, level, name, duration_days, price_coins, badge_color, frame_color, perks from vip_plans where is_active = true order by level'),
    many('select key, name, description, icon, xp_reward, coins_reward, gems_reward, sort_order from achievements order by sort_order'),
    many('select id, name, slug, sort_order from gift_categories order by sort_order'),
    many<GiftRow & { category_id: string | null }>(`select ${GIFT_SELECT}, g.category_id from gifts g where ${giftActiveSql()} order by g.sort_order, g.price`),
    getSetting<{ maxMics: number }>('rooms'),
  ]);

  const data = {
    platform,
    roomMicLimits: {
      min: MIN_ROOM_MICS,
      freeMax: FREE_ROOM_MAX_MICS,
      memberMax: Math.max(20, roomRules.maxMics),
    },
    guides: GUIDES,
    backgrounds: BACKGROUNDS,
    dailyRewards: daily,
    spinWheel: spin,
    missions,
    games,
    roomCategories,
    banners: banners.map((b) => ({ id: b.id, title: b.title, subtitle: b.subtitle, imageUrl: b.image_url, actionType: b.action_type, actionValue: b.action_value, sortOrder: b.sort_order })),
    packages: packages.map((p) => ({ id: p.id, name: p.name, coins: p.coins, bonusCoins: p.bonus_coins, priceUsd: Number(p.price_usd), isPromo: p.is_promo, tag: p.tag, totalCoins: p.coins + p.bonus_coins })),
    vipPlans: vipPlans.map((p) => ({ ...p, perks: Array.isArray(p.perks) ? p.perks : [] })),
    achievements,
    giftCategories: giftCategories.map((c) => ({ id: c.id, name: c.name, slug: c.slug, sortOrder: c.sort_order, gifts: (giftRows as Array<GiftRow & { category_id: string | null }>).filter((g) => g.category_id === c.id).map(toGift) })),
  };
  cache = { at: Date.now(), data };
  res.json(data);
}));

export function clearConfigCache() {
  cache = null;
}

export default router;
