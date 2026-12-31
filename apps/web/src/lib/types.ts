/* Shared API entity types (mirror the API's camelCase responses). */

export type Lang = 'en' | 'ar';
export type GuideKey = 'luna' | 'zayn' | 'noor' | 'omar' | 'ember';

export interface XpProgress {
  level: number;
  xp: number;
  levelStartXp: number;
  nextLevelXp: number;
  intoLevel: number;
  needed: number;
  progress: number;
}

export interface Me {
  id: string;
  publicId: string;
  email: string | null;
  phone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  hasPassword: boolean;
  identities: string[];
  username: string | null;
  nickname: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  dateOfBirth: string | null;
  gender: 'male' | 'female' | 'private';
  country: string | null;
  language: Lang;
  bio: string;
  guideKey: GuideKey | null;
  role: string;
  level: number;
  xp: number;
  xpProgress: XpProgress;
  coins: number;
  gems: number;
  isHost: boolean;
  vip: { level: number; expiresAt: string } | null;
  privacy: { onlineStatus: 'everyone' | 'friends' | 'nobody'; lastSeen: 'everyone' | 'friends' | 'nobody' };
  settings: { notifications?: boolean; reducedMotion?: boolean };
  onboardingCompleted: boolean;
  profileCompleted: boolean;
  completion: { percent: number; missing: string[]; complete: boolean };
  createdAt: string;
}

export interface PublicUser {
  id: string;
  publicId: string;
  username: string | null;
  nickname: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  bio: string;
  country: string | null;
  language: Lang;
  gender: 'male' | 'female' | 'private';
  level: number;
  xp: number;
  isHost: boolean;
  guideKey: GuideKey | null;
  vipLevel: number;
  vipExpiresAt: string | null;
  isOnline: boolean;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface Relationship {
  isSelf: boolean;
  isFollowing: boolean;
  isFriend: boolean;
  friendRequest: 'none' | 'sent' | 'received';
  friendRequestId: string | null;
  isBlocked: boolean;
  blockedByMe: boolean;
  canMessage: boolean;
}

export interface RoomCategory {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  color: string | null;
}

export interface Room {
  id: string;
  name: string;
  description: string;
  coverUrl: string | null;
  backgroundKey: string | null;
  categoryId: string | null;
  category: { name: string; slug: string; color: string | null } | null;
  tags: string[];
  isPrivate: boolean;
  hasPassword: boolean;
  capacity: number;
  maxMics: number;
  isLive: boolean;
  listenerCount: number;
  seatsOccupied: number;
  announcement: string;
  createdAt: string;
  isOwner: boolean;
  owner: PublicUser | null;
}

export interface Seat {
  index: number;
  locked: boolean;
  muted: boolean;
  user: PublicUser | null;
}

export type RoomRole = 'owner' | 'mod' | 'member';

export interface RoomState {
  room: {
    id: string;
    name: string;
    description: string;
    coverUrl: string | null;
    backgroundKey: string | null;
    isPrivate: boolean;
    announcement: string;
    maxMics: number;
    capacity: number;
    category: string | null;
    owner: PublicUser | null;
    listenerCount: number;
  };
  seats: Seat[];
  micQueue: PublicUser[];
  micQueueLength: number;
  micQueuePosition: number;
  listeners: PublicUser[];
  moderators: PublicUser[];
  messages: RoomMessage[];
  me: { role: RoomRole; seatIndex: number | null; muted: boolean };
  speaking: string[];
  voice: { mode: 'mesh' | 'zego' };
}

export interface RoomMessage {
  id: string;
  userId: string | null;
  content: string;
  type: 'text' | 'system' | 'gift';
  createdAt: string;
  user: { nickname: string; avatarUrl: string | null; level?: number; vipLevel?: number } | null;
}

export interface Gift {
  id: string;
  name: string;
  price: number;
  kind: '2d' | '3d';
  tier: 'common' | 'rare' | 'epic' | 'legendary';
  modelKey: string | null;
  color: string | null;
  icon: string | null;
  sound: string | null;
  isVipOnly: boolean;
  categoryId: string | null;
  sortOrder: number;
}

export interface GiftCategory {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  gifts: Gift[];
}

export interface SentGift {
  id: string;
  gift: Gift;
  senderId: string;
  receiverId: string;
  roomId: string | null;
  quantity: number;
  coinsSpent: number;
  receiverEarn: number;
  createdAt: string;
  sender?: { id: string; nickname: string | null; avatarUrl: string | null };
  receiver?: { id: string; nickname: string | null; avatarUrl: string | null };
  conversationId?: string;
}

export interface VipPlan {
  id: string;
  level: number;
  name: string;
  duration_days: number;
  price_coins: number;
  badge_color: string;
  frame_color: string;
  perks: string[];
}

export interface CoinPackage {
  id: string;
  name: string;
  coins: number;
  bonusCoins: number;
  priceUsd: number;
  isPromo: boolean;
  tag: string | null;
  totalCoins: number;
}

export interface Transaction {
  id: string;
  type: string;
  amount: number;
  currency: 'coins' | 'gems';
  balance_after: number;
  status: string;
  reference_type: string | null;
  reference_id: string | null;
  description: string;
  created_at: string;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  actionType: string | null;
  actionValue: string | null;
  sortOrder: number;
}

export interface GameInfo {
  key: string;
  name: string;
  group: '1v1' | 'group';
  description: string;
  icon: string;
  color: string;
  players: number;
  active: boolean;
}

export interface SpinSegment {
  key: string;
  label: string;
  type: 'coins' | 'gems' | 'xp' | 'mystery';
  amount: number;
  weight: number;
  color: string;
}

export interface DailyRewardDay {
  day: number;
  rewards: Array<{ type: string; amount: number }>;
}

export interface Mission {
  key: string;
  target: number;
  rewards: Record<string, number>;
  icon: string;
  progress: number;
  complete: boolean;
  claimed: boolean;
}

export interface Achievement {
  id: string;
  key: string;
  name: string;
  description: string;
  icon: string | null;
  xp_reward: number;
  coins_reward: number;
  gems_reward: number;
  sort_order: number;
  unlocked_at: string | null;
}

export interface AppConfig {
  platform: { name: string; commission: number; minWithdrawGems: number };
  roomMicLimits: { min: number; freeMax: number; memberMax: number };
  guides: Array<{ key: GuideKey; name: string; title: string; suggestedFor: Lang[]; description: string }>;
  backgrounds: string[];
  dailyRewards: { days: DailyRewardDay[] };
  spinWheel: { freeSpinsPerDay: number; segments: SpinSegment[] };
  missions: Array<{ key: string; target: number; rewards: Record<string, number>; icon: string }>;
  games: GameInfo[];
  roomCategories: RoomCategory[];
  banners: Banner[];
  packages: CoinPackage[];
  vipPlans: VipPlan[];
  achievements: Achievement[];
  giftCategories: GiftCategory[];
}

export interface Conversation {
  id: string;
  lastMessageAt: string | null;
  isRequest: boolean;
  unread: number;
  lastMessage: { content: string | null; type: string; senderId: string | null; meta: Record<string, unknown> } | null;
  user: Pick<PublicUser, 'id' | 'nickname' | 'avatarUrl' | 'vipLevel' | 'level' | 'isOnline'>;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  type: 'text' | 'gift' | 'room_invite' | 'system';
  meta: Record<string, unknown>;
  createdAt: string;
  user?: { nickname: string; avatarUrl: string | null };
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface LeaderboardEntry {
  rank: number;
  user: PublicUser;
  value: number;
  extra?: Record<string, unknown>;
}

export interface Leaderboard {
  type: string;
  period: string;
  entries: LeaderboardEntry[];
  myRank: { rank: number; value: number } | null;
}
