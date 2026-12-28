import { one, pool } from '../db/index.js';

/* Default configuration – every value can be overridden later from the admin panel (app_settings). */
export const DEFAULT_SETTINGS: Record<string, unknown> = {
  platform: {
    name: 'VoicePlay',
    commission: 0.3, // share of a gift's value kept by the platform; the receiver earns the rest in gems
    minWithdrawGems: 1000,
  },
  daily_rewards: {
    resetHourUtc: 0,
    days: [
      { day: 1, rewards: [{ type: 'xp', amount: 5 }] },
      { day: 2, rewards: [{ type: 'coins', amount: 20 }] },
      { day: 3, rewards: [{ type: 'gems', amount: 2 }] },
      { day: 4, rewards: [{ type: 'coins', amount: 50 }] },
      { day: 5, rewards: [{ type: 'gems', amount: 5 }] },
      { day: 6, rewards: [{ type: 'xp', amount: 50 }] },
      { day: 7, rewards: [{ type: 'mystery', amount: 1 }] },
    ],
    mystery_pool: [
      { type: 'coins', amount: 100, weight: 50 },
      { type: 'gems', amount: 10, weight: 30 },
      { type: 'coins', amount: 500, weight: 15 },
      { type: 'gems', amount: 50, weight: 5 },
    ],
  },
  spin_wheel: {
    freeSpinsPerDay: 1,
    segments: [
      { key: 'coins_50', label: '+50 Coins', type: 'coins', amount: 50, weight: 28, color: '#7957F5' },
      { key: 'xp_20', label: '+20 XP', type: 'xp', amount: 20, weight: 20, color: '#5269D9' },
      { key: 'gems_2', label: '+2 Gems', type: 'gems', amount: 2, weight: 16, color: '#27D8E8' },
      { key: 'coins_150', label: '+150 Coins', type: 'coins', amount: 150, weight: 12, color: '#B66AFF' },
      { key: 'mystery', label: 'Mystery', type: 'mystery', amount: 1, weight: 10, color: '#F5C45E' },
      { key: 'gems_5', label: '+5 Gems', type: 'gems', amount: 5, weight: 7, color: '#39C98A' },
      { key: 'coins_500', label: '+500 Coins', type: 'coins', amount: 500, weight: 5, color: '#F06472' },
      { key: 'jackpot', label: 'JACKPOT 2000', type: 'coins', amount: 2000, weight: 2, color: '#D8AD55' },
    ],
  },
  missions: [
    { key: 'join_room', target: 1, rewards: { xp: 20, coins: 10 }, icon: 'mic' },
    { key: 'room_chat', target: 5, rewards: { xp: 15, coins: 10 }, icon: 'message' },
    { key: 'send_gift', target: 1, rewards: { xp: 30, gems: 1 }, icon: 'gift' },
    { key: 'play_game', target: 1, rewards: { xp: 25, coins: 15 }, icon: 'game' },
    { key: 'follow', target: 1, rewards: { xp: 10, coins: 5 }, icon: 'users' },
  ],
  xp_rules: {
    join_room: { xp: 20, dailyCap: 20 },
    room_chat: { xp: 2, dailyCap: 20 },
    send_gift: { xp: 10, dailyCap: 50 },
    receive_gift: { xp: 5, dailyCap: 50 },
    play_game: { xp: 15, dailyCap: 90 },
    win_game: { xp: 30, dailyCap: 120 },
    follow: { xp: 5, dailyCap: 25 },
    daily_claim: { xp: 5, dailyCap: 5 },
    spin: { xp: 5, dailyCap: 5 },
    send_dm: { xp: 1, dailyCap: 10 },
    profile_complete: { xp: 50, once: true },
  },
  rooms: {
    maxRoomsPerUser: 5,
    defaultCapacity: 500,
    maxMics: 21,
  },
  games: [
    { key: 'ttt', name: 'Tic-Tac-Toe', group: '1v1', description: 'Three in a row wins.', icon: 'grid', color: '#27D8E8', players: 2, active: true },
    { key: 'rps', name: 'Rock Paper Scissors', group: '1v1', description: 'Classic quick duel.', icon: 'hand', color: '#F06472', players: 2, active: true },
    { key: 'quiz', name: 'Quiz Battle', group: '1v1', description: '10 questions, fastest answer scores more.', icon: 'brain', color: '#B66AFF', players: 2, active: true },
    { key: 'word', name: 'Word Guess', group: '1v1', description: 'Reveal the hidden word before your rival.', icon: 'letter', color: '#F5C45E', players: 2, active: true },
    { key: 'ludo', name: 'Ludo', group: 'group', description: 'Race your tokens home.', icon: 'dice', color: '#39C98A', players: 4, active: false },
  ],
  moderation: {
    blockedWords: [],
    maxRoomMessagesPerMinute: 20,
    maxDmPerMinute: 15,
  },
};

const cache = new Map<string, { value: unknown; at: number }>();

export async function getSetting<T = unknown>(key: string): Promise<T> {
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < 15_000) return cached.value as T;
  const row = await one<{ value: T }>('select value from app_settings where key = $1', [key]);
  const value = row ? row.value : (DEFAULT_SETTINGS[key] as T);
  cache.set(key, { value, at: Date.now() });
  return value;
}

export async function setSetting(key: string, value: unknown) {
  await one(
    `insert into app_settings (key, value, updated_at) values ($1, $2, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(value)],
  );
  cache.delete(key);
}

export function clearSettingsCache() {
  cache.clear();
}

export async function ensureSettings() {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await pool.query(
      `insert into app_settings (key, value) values ($1, $2) on conflict (key) do nothing`,
      [key, JSON.stringify(value)],
    );
  }
}
