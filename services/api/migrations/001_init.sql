-- VoicePlay – initial schema
-- All primary keys are UUIDs; public-facing ids never expose database sequences.

/* ------------------------------ users ------------------------------ */
CREATE TABLE users (
  id                 uuid PRIMARY KEY,
  public_id          varchar(20) UNIQUE NOT NULL,
  email              text UNIQUE,
  email_verified_at  timestamptz,
  phone              text UNIQUE,
  phone_verified_at  timestamptz,
  password_hash      text,
  username           text UNIQUE,
  nickname           text NOT NULL,
  avatar_url         text,
  cover_url          text,
  date_of_birth      date,
  gender             text NOT NULL DEFAULT 'private' CHECK (gender IN ('male','female','private')),
  country            text,
  language           text NOT NULL DEFAULT 'en',
  bio                text NOT NULL DEFAULT '',
  guide_key          text,
  role               text NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin','superadmin')),
  status             text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','banned')),
  level              int  NOT NULL DEFAULT 1,
  xp                 int  NOT NULL DEFAULT 0,
  coins              int  NOT NULL DEFAULT 0 CHECK (coins >= 0),
  gems               int  NOT NULL DEFAULT 0 CHECK (gems >= 0),
  is_host            boolean NOT NULL DEFAULT false,
  agency_id          uuid,
  privacy            jsonb NOT NULL DEFAULT '{"onlineStatus":"everyone","lastSeen":"friends"}',
  settings           jsonb NOT NULL DEFAULT '{"notifications":true,"reducedMotion":false}',
  onboarding_completed_at timestamptz,
  last_seen_at       timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX users_created_idx ON users (created_at DESC);
CREATE INDEX users_username_trgm ON users (lower(username) text_pattern_ops);
CREATE INDEX users_nickname_trgm ON users (lower(nickname) text_pattern_ops);

CREATE TABLE auth_identities (
  id               uuid PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider         text NOT NULL,
  provider_user_id text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_user_id)
);
CREATE INDEX auth_identities_user_idx ON auth_identities (user_id);

CREATE TABLE sessions (
  id           uuid PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_hash text NOT NULL,
  device_name  text,
  ip           text,
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE otps (
  id          uuid PRIMARY KEY,
  destination text NOT NULL,
  channel     text NOT NULL CHECK (channel IN ('sms','email')),
  purpose     text NOT NULL,
  code_hash   text NOT NULL,
  attempts    int NOT NULL DEFAULT 0,
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX otps_destination_idx ON otps (destination, created_at DESC);

/* ------------------------------ social ----------------------------- */
CREATE TABLE follows (
  follower_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id)
);
CREATE INDEX follows_followee_idx ON follows (followee_id);

CREATE TABLE friend_requests (
  id          uuid PRIMARY KEY,
  sender_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  UNIQUE (sender_id, receiver_id)
);
CREATE INDEX friend_requests_inbox_idx ON friend_requests (receiver_id, status);

CREATE TABLE friendships (
  user_a     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_a, user_b),
  CHECK (user_a < user_b)
);

CREATE TABLE blocks (
  blocker_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason     text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id)
);

CREATE TABLE reports (
  id                uuid PRIMARY KEY,
  reporter_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_user_id  uuid REFERENCES users(id) ON DELETE SET NULL,
  room_id           uuid,
  reason            text NOT NULL,
  details           text,
  status            text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  created_at        timestamptz NOT NULL DEFAULT now(),
  resolved_at       timestamptz
);

/* ------------------------------ rooms ------------------------------ */
CREATE TABLE room_categories (
  id         uuid PRIMARY KEY,
  name       text NOT NULL,
  slug       text UNIQUE NOT NULL,
  icon       text,
  color      text,
  sort_order int NOT NULL DEFAULT 0,
  is_active  boolean NOT NULL DEFAULT true
);

CREATE TABLE rooms (
  id             uuid PRIMARY KEY,
  owner_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name           text NOT NULL,
  description    text NOT NULL DEFAULT '',
  cover_url      text,
  background_key text,
  category_id    uuid REFERENCES room_categories(id) ON DELETE SET NULL,
  tags           text[] NOT NULL DEFAULT '{}',
  is_private     boolean NOT NULL DEFAULT false,
  password_hash  text,
  capacity       int NOT NULL DEFAULT 500,
  max_mics       int NOT NULL DEFAULT 21 CHECK (max_mics >= 20),
  status         text NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed','suspended')),
  is_live        boolean NOT NULL DEFAULT false,
  listener_count int NOT NULL DEFAULT 0,
  announcement   text NOT NULL DEFAULT '',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rooms_live_idx ON rooms (status, is_live, listener_count DESC);

CREATE TABLE room_moderators (
  room_id  uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (room_id, user_id)
);

CREATE TABLE room_bans (
  room_id   uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  banned_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reason    text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);

CREATE TABLE room_invites (
  id         uuid PRIMARY KEY,
  room_id    uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  inviter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invitee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_id, invitee_id)
);

CREATE TABLE room_seats (
  room_id    uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  seat_index int  NOT NULL,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  muted      boolean NOT NULL DEFAULT false,
  joined_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, seat_index)
);

CREATE TABLE room_mic_requests (
  room_id    uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);

CREATE TABLE room_messages (
  id         uuid PRIMARY KEY,
  room_id    uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  content    text NOT NULL,
  type       text NOT NULL DEFAULT 'text' CHECK (type IN ('text','system','gift')),
  gift_id    uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX room_messages_room_idx ON room_messages (room_id, created_at DESC);

/* --------------------------- private chat -------------------------- */
CREATE TABLE conversations (
  id              uuid PRIMARY KEY,
  last_message_at timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE conversation_members (
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at    timestamptz,
  is_request      boolean NOT NULL DEFAULT false,
  deleted_at      timestamptz,
  PRIMARY KEY (conversation_id, user_id)
);

CREATE TABLE messages (
  id              uuid PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content         text NOT NULL DEFAULT '',
  type            text NOT NULL DEFAULT 'text' CHECK (type IN ('text','gift','room_invite','system')),
  meta            jsonb NOT NULL DEFAULT '{}',
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_conv_idx ON messages (conversation_id, created_at DESC);

/* ------------------------------ gifts ------------------------------ */
CREATE TABLE gift_categories (
  id         uuid PRIMARY KEY,
  name       text NOT NULL,
  slug       text UNIQUE NOT NULL,
  sort_order int NOT NULL DEFAULT 0
);

CREATE TABLE gifts (
  id           uuid PRIMARY KEY,
  name         text NOT NULL UNIQUE,
  category_id  uuid REFERENCES gift_categories(id) ON DELETE SET NULL,
  price        int NOT NULL CHECK (price > 0),
  kind         text NOT NULL DEFAULT '2d' CHECK (kind IN ('2d','3d')),
  tier         text NOT NULL DEFAULT 'common' CHECK (tier IN ('common','rare','epic','legendary')),
  model_key    text,
  color        text,
  icon         text,
  sound        text,
  is_active    boolean NOT NULL DEFAULT true,
  is_vip_only  boolean NOT NULL DEFAULT false,
  is_seasonal  boolean NOT NULL DEFAULT false,
  start_at     timestamptz,
  end_at       timestamptz,
  sort_order   int NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE gift_transactions (
  id            uuid PRIMARY KEY,
  gift_id       uuid NOT NULL REFERENCES gifts(id),
  sender_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id       uuid REFERENCES rooms(id) ON DELETE SET NULL,
  quantity      int NOT NULL DEFAULT 1,
  coins_spent   int NOT NULL,
  receiver_earn int NOT NULL DEFAULT 0,
  platform_fee  int NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX gift_tx_receiver_idx ON gift_transactions (receiver_id, created_at DESC);
CREATE INDEX gift_tx_sender_idx   ON gift_transactions (sender_id, created_at DESC);

/* ----------------------------- wallet ------------------------------ */
CREATE TABLE wallet_transactions (
  id             uuid PRIMARY KEY,
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type           text NOT NULL,
  amount         int NOT NULL,
  currency       text NOT NULL DEFAULT 'coins' CHECK (currency IN ('coins','gems')),
  balance_after  int NOT NULL,
  status         text NOT NULL DEFAULT 'completed' CHECK (status IN ('pending','completed','failed','refunded')),
  reference_type text,
  reference_id   uuid,
  description    text,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wallet_tx_user_idx ON wallet_transactions (user_id, created_at DESC);

CREATE TABLE coin_packages (
  id          uuid PRIMARY KEY,
  name        text NOT NULL UNIQUE,
  coins       int NOT NULL,
  bonus_coins int NOT NULL DEFAULT 0,
  price_usd   numeric(10,2) NOT NULL,
  is_promo    boolean NOT NULL DEFAULT false,
  tag         text,
  sort_order  int NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true
);

CREATE TABLE purchases (
  id               uuid PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind             text NOT NULL CHECK (kind IN ('coins','vip')),
  package_id       uuid,
  amount_usd       numeric(10,2),
  coins            int NOT NULL DEFAULT 0,
  gems             int NOT NULL DEFAULT 0,
  status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','failed','refunded')),
  provider         text NOT NULL DEFAULT 'mock',
  provider_receipt text,
  idempotency_key  text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  completed_at     timestamptz,
  UNIQUE (user_id, idempotency_key)
);

/* ------------------------------ VIP -------------------------------- */
CREATE TABLE vip_plans (
  id            uuid PRIMARY KEY,
  level         int UNIQUE NOT NULL,
  name          text NOT NULL,
  duration_days int NOT NULL DEFAULT 30,
  price_coins   int NOT NULL,
  badge_color   text,
  frame_color   text,
  perks         jsonb NOT NULL DEFAULT '[]',
  is_active     boolean NOT NULL DEFAULT true,
  sort_order    int NOT NULL DEFAULT 0
);

CREATE TABLE vip_subscriptions (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id     uuid NOT NULL REFERENCES vip_plans(id),
  level       int NOT NULL,
  starts_at   timestamptz NOT NULL,
  expires_at  timestamptz NOT NULL,
  purchase_id uuid REFERENCES purchases(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vip_user_idx ON vip_subscriptions (user_id, expires_at DESC);

/* ----------------------------- rewards ----------------------------- */
CREATE TABLE daily_claims (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  claimed_on date NOT NULL,
  streak     int NOT NULL,
  day        int NOT NULL,
  rewards    jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, claimed_on)
);

CREATE TABLE spin_results (
  id         uuid PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  spun_on    date NOT NULL,
  segment    text NOT NULL,
  rewards    jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX spin_free_daily ON spin_results (user_id, spun_on);

CREATE TABLE user_daily_activities (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day        date NOT NULL,
  activity   text NOT NULL,
  count      int NOT NULL DEFAULT 0,
  xp_awarded int NOT NULL DEFAULT 0,
  claimed_at timestamptz,
  PRIMARY KEY (user_id, day, activity)
);

CREATE TABLE xp_events (
  id         uuid PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source     text NOT NULL,
  xp         int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX xp_events_user_day_idx ON xp_events (user_id, ((created_at at time zone 'UTC')::date), source);

CREATE TABLE achievements (
  id            uuid PRIMARY KEY,
  key           text UNIQUE NOT NULL,
  name          text NOT NULL,
  description   text NOT NULL,
  icon          text,
  xp_reward     int NOT NULL DEFAULT 0,
  coins_reward  int NOT NULL DEFAULT 0,
  gems_reward   int NOT NULL DEFAULT 0,
  sort_order    int NOT NULL DEFAULT 0
);

CREATE TABLE user_achievements (
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id uuid NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, achievement_id)
);

/* ------------------------------ games ------------------------------ */
CREATE TABLE game_matches (
  id         uuid PRIMARY KEY,
  game_key   text NOT NULL,
  player_a   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  player_b   uuid REFERENCES users(id) ON DELETE SET NULL,
  vs_ai      boolean NOT NULL DEFAULT false,
  winner_id  uuid,
  state      jsonb NOT NULL DEFAULT '{}',
  status     text NOT NULL DEFAULT 'playing' CHECK (status IN ('playing','finished','abandoned')),
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX game_matches_player_idx ON game_matches (player_a, created_at DESC);

CREATE TABLE quiz_questions (
  id           uuid PRIMARY KEY,
  category     text,
  question     text NOT NULL,
  options      jsonb NOT NULL,
  answer_index int NOT NULL,
  language     text NOT NULL DEFAULT 'en'
);

CREATE TABLE word_bank (
  id       uuid PRIMARY KEY,
  word     text NOT NULL,
  hint     text NOT NULL,
  language text NOT NULL DEFAULT 'en'
);

/* -------------------------- notifications -------------------------- */
CREATE TABLE notifications (
  id         uuid PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       text NOT NULL,
  title      text NOT NULL,
  body       text NOT NULL,
  data       jsonb NOT NULL DEFAULT '{}',
  is_read    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

/* ------------------------- agencies / hosts ------------------------ */
CREATE TABLE agencies (
  id             uuid PRIMARY KEY,
  owner_user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name           text NOT NULL,
  description    text NOT NULL DEFAULT '',
  status         text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','suspended')),
  commission_pct numeric(6,4) NOT NULL DEFAULT 0.10,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE agents (
  id             uuid PRIMARY KEY,
  agency_id      uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  commission_pct numeric(6,4) NOT NULL DEFAULT 0.05,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agency_id, user_id)
);

CREATE TABLE withdrawal_requests (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_gems int NOT NULL,
  method      text,
  account     text,
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  note        text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);

/* ----------------------------- system ------------------------------ */
CREATE TABLE app_settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE banners (
  id           uuid PRIMARY KEY,
  title        text NOT NULL UNIQUE,
  subtitle     text NOT NULL DEFAULT '',
  art_key      text NOT NULL,
  action_type  text,
  action_value text,
  sort_order   int NOT NULL DEFAULT 0,
  is_active    boolean NOT NULL DEFAULT true,
  start_at     timestamptz,
  end_at       timestamptz
);

CREATE TABLE audit_logs (
  id         uuid PRIMARY KEY,
  actor_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  action     text NOT NULL,
  target_type text,
  target_id  text,
  meta       jsonb NOT NULL DEFAULT '{}',
  ip         text,
  created_at timestamptz NOT NULL DEFAULT now()
);
