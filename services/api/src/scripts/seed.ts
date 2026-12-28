
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { createPool, shutdownDb } from '../db/embedded.js';
import { setPool, runMigrations, pool, many, one } from '../db/index.js';
import { ensureSettings, setSetting } from '../lib/settings.js';
import { hashPassword } from '../lib/auth.js';
import { newId, newPublicId } from '../lib/events.js';

/* ------------------------- artwork generators ----------------------- */
function avatarSvg(c1: string, c2: string, skin: string, hair: string, initial: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
  <rect width="200" height="200" fill="url(#g)"/>
  <circle cx="100" cy="150" r="58" fill="#1d1830" opacity="0.35"/>
  <circle cx="100" cy="86" r="40" fill="${skin}"/>
  <path d="M60 86c0-30 18-46 40-46s40 16 40 46c0-6-10-26-40-26s-40 20-40 26z" fill="${hair}"/>
  <circle cx="86" cy="90" r="4" fill="#1b1430"/><circle cx="114" cy="90" r="4" fill="#1b1430"/>
  <path d="M90 106q10 8 20 0" stroke="#1b1430" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  <circle cx="160" cy="40" r="2" fill="#fff" opacity="0.8"/><circle cx="36" cy="60" r="1.5" fill="#fff" opacity="0.7"/><circle cx="150" cy="150" r="1.5" fill="#fff" opacity="0.6"/>
  <text x="100" y="196" text-anchor="middle" font-family="sans-serif" font-size="9" fill="#fff" opacity="0.0">${initial}</text>
</svg>`;
}

function coverSvg(c1: string, c2: string, accent: string, label: string) {
  const stars = Array.from({ length: 18 }, () => `<circle cx="${Math.floor(Math.random() * 800)}" cy="${Math.floor(Math.random() * 400)}" r="${(Math.random() * 2 + 0.6).toFixed(1)}" fill="#fff" opacity="${(Math.random() * 0.6 + 0.3).toFixed(2)}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400" width="800" height="400">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
  <radialGradient id="r" cx="0.8" cy="0.2" r="0.6"><stop offset="0" stop-color="${accent}" stop-opacity="0.55"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient></defs>
  <rect width="800" height="400" fill="url(#g)"/><rect width="800" height="400" fill="url(#r)"/>${stars}
  <path d="M0 300q100-60 200-20t200-10 200 30 200-40v140H0z" fill="#0b0816" opacity="0.35"/>
  <path d="M0 330q120-50 240-10t220 10 180-20 160 20v70H0z" fill="#0b0816" opacity="0.5"/>
  <circle cx="620" cy="120" r="46" fill="${accent}" opacity="0.25"/><circle cx="620" cy="120" r="30" fill="${accent}" opacity="0.35"/>
</svg>`;
}

/* ------------------------------ data -------------------------------- */
const ROOM_CATEGORIES = [
  ['Music', 'music', '🎵', '#923BFF'],
  ['Gaming', 'gaming', '🎮', '#27D8E8'],
  ['Casual Talk', 'casual', '💬', '#B66AFF'],
  ['Language Exchange', 'language', '🌍', '#39C98A'],
  ['Karaoke', 'karaoke', '🎤', '#F06472'],
  ['Storytelling', 'story', '📖', '#F5C45E'],
  ['Poetry & Quotes', 'poetry', '🌙', '#5269D9'],
  ['Sports', 'sports', '⚽', '#D8AD55'],
  ['Movies & Series', 'movies', '🎬', '#F06472'],
];

const GIFT_CATEGORIES = [
  ['Popular', 'popular'],
  ['Romantic', 'romantic'],
  ['Luxury', 'luxury'],
  ['Seasonal', 'seasonal'],
];

type GiftSeed = [name: string, cat: string, price: number, kind: '2d' | '3d', tier: 'common' | 'rare' | 'epic' | 'legendary', model: string | null, color: string, icon: string, sort: number];
const GIFTS: GiftSeed[] = [
  ['Rose', 'romantic', 10, '2d', 'common', null, '#F06472', '🌹', 1],
  ['Heart', 'romantic', 20, '2d', 'common', null, '#F06472', '💖', 2],
  ['Star', 'popular', 50, '2d', 'common', null, '#F5C45E', '⭐', 3],
  ['Coffee', 'popular', 80, '2d', 'common', null, '#D8AD55', '☕', 4],
  ['Ice Cream', 'popular', 99, '2d', 'common', null, '#B66AFF', '🍦', 5],
  ['Teddy', 'romantic', 199, '2d', 'rare', null, '#D8AD55', '🧸', 6],
  ['Gem', 'popular', 299, '3d', 'rare', 'gem', '#27D8E8', '💎', 7],
  ['Ring', 'romantic', 520, '3d', 'rare', 'ring', '#F5C45E', '💍', 8],
  ['Snowflake', 'seasonal', 666, '3d', 'rare', 'snowflake', '#BFEFFF', '❄️', 9],
  ['Rose Bouquet', 'romantic', 999, '3d', 'epic', 'rose', '#F06472', '💐', 10],
  ['Love Balloon', 'romantic', 1314, '2d', 'epic', null, '#F06472', '🎈', 11],
  ['Rocket', 'popular', 1999, '3d', 'epic', 'rocket', '#F06472', '🚀', 12],
  ['Crown', 'luxury', 4999, '3d', 'epic', 'crown', '#F5C45E', '👑', 13],
  ['Trophy', 'luxury', 9999, '3d', 'legendary', 'trophy', '#F5C45E', '🏆', 14],
  ['Castle', 'luxury', 49999, '3d', 'legendary', 'castle', '#B66AFF', '🏰', 15],
];

const PACKAGES: Array<[name: string, coins: number, bonus: number, price: string, promo: boolean, tag: string | null, sort: number]> = [
  ['Starter', 100, 0, '0.99', false, null, 1],
  ['Pocket', 550, 50, '4.99', false, null, 2],
  ['Bag', 1200, 200, '9.99', false, 'Popular', 3],
  ['Chest', 3200, 600, '24.99', false, null, 4],
  ['Vault', 7500, 1500, '49.99', false, 'Best value', 5],
  ['Dragon Hoard', 20000, 5000, '99.99', true, 'Promo', 6],
];

const VIP_PLANS = [
  { level: 1, name: 'Silver', price: 990, badge: '#C9D1E3', frame: '#AAB4C8', perks: ['Silver profile frame', 'VIP badge', 'VIP-only gifts', 'Colored username in rooms'] },
  { level: 2, name: 'Gold', price: 2990, badge: '#F5C45E', frame: '#D8AD55', perks: ['Gold profile frame', 'VIP badge', 'VIP-only gifts', 'Special room entry effect', 'Priority mic requests'] },
  { level: 3, name: 'Platinum', price: 6990, badge: '#8FE3EC', frame: '#27D8E8', perks: ['Platinum animated frame', 'Exclusive entry animation', 'VIP-only gifts', 'Priority mic requests', 'Monthly gift drop'] },
  { level: 4, name: 'Diamond', price: 14990, badge: '#B66AFF', frame: '#923BFF', perks: ['Diamond animated frame', 'Legendary entry animation', 'All VIP gifts', 'VIP room creation privileges', 'Exclusive monthly rewards'] },
];

const BANNERS = [
  ['Midnight Party', 'Live rooms are buzzing tonight — join the fun', 'party', 'tab', 'rooms', 1],
  ['Weekend Game Cup', 'Play Tic-Tac-Toe, Quiz and more to climb the board', 'games', 'tab', 'games', 2],
  ['Become VIP', 'Exclusive frames, entry effects and legendary gifts', 'vip', 'tab', 'vip', 3],
];

const ACHIEVEMENTS: Array<[key: string, name: string, description: string, icon: string, xp: number, coins: number, gems: number, sort: number]> = [
  ['first_login', 'Hello World', 'Sign in for the first time', '👋', 10, 0, 0, 1],
  ['tutorial_done', 'Fast Learner', 'Finish the guided tour', '🎓', 20, 0, 0, 2],
  ['first_room', 'First Steps', 'Join your first voice room', '🎙️', 20, 20, 0, 3],
  ['first_gift_sent', 'Generous Soul', 'Send your first gift', '🎁', 30, 0, 1, 4],
  ['first_gift_received', 'Star of the Room', 'Receive your first gift', '🌟', 30, 0, 1, 5],
  ['first_friend', 'New Friend', 'Make your first friend', '🤝', 20, 20, 0, 6],
  ['social_10', 'Social Butterfly', 'Follow 10 people', '🦋', 50, 50, 0, 7],
  ['chatty_50', 'Chatterbox', 'Send 50 private messages', '💬', 50, 0, 0, 8],
  ['high_roller', 'High Roller', 'Send 10,000 coins in gifts', '💸', 100, 0, 20, 9],
  ['vip_member', 'VIP Club', 'Activate a VIP membership', '👑', 50, 0, 0, 10],
  ['level_5', 'Rising Star', 'Reach level 5', '⭐', 50, 100, 0, 11],
  ['level_10', 'Constellation', 'Reach level 10', '🌌', 150, 250, 10, 12],
  ['lucky_5', 'Lucky One', 'Spin the wheel 5 times', '🎡', 40, 50, 0, 13],
  ['gamer_5', 'Champion', 'Win 5 games', '🏆', 100, 100, 0, 14],
  ['host_star', 'Host with the Most', 'Create your first room', '🏅', 30, 50, 0, 15],
  ['streak_7', 'Devoted', 'Claim 7 daily rewards in a row', '🔥', 100, 200, 5, 16],
];

const QUIZ: Array<[category: string, q: string, options: string[], answer: number]> = [
  ['General', 'What is the capital of Japan?', ['Seoul', 'Tokyo', 'Beijing', 'Bangkok'], 1],
  ['General', 'How many continents are there on Earth?', ['5', '6', '7', '8'], 2],
  ['General', 'Which planet is known as the Red Planet?', ['Venus', 'Mars', 'Jupiter', 'Mercury'], 1],
  ['General', 'What is the largest ocean in the world?', ['Atlantic', 'Indian', 'Arctic', 'Pacific'], 3],
  ['General', 'How many minutes are in an hour?', ['30', '60', '90', '100'], 1],
  ['Science', 'What gas do plants absorb from the atmosphere?', ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Helium'], 2],
  ['Science', 'What is the chemical symbol for gold?', ['Go', 'Gd', 'Au', 'Ag'], 2],
  ['Science', 'How many bones are in the adult human body?', ['186', '206', '226', '246'], 1],
  ['Science', 'What is the speed of light (approximately)?', ['300,000 km/s', '150,000 km/s', '500,000 km/s', '1,000,000 km/s'], 0],
  ['Geography', 'Which country has the most pyramids?', ['Egypt', 'Mexico', 'Sudan', 'Peru'], 2],
  ['Geography', 'What is the longest river in the world?', ['Amazon', 'Nile', 'Yangtze', 'Mississippi'], 1],
  ['Geography', 'Mount Everest lies on the border of Nepal and which country?', ['India', 'China', 'Bhutan', 'Pakistan'], 1],
  ['Geography', 'Which desert is the largest hot desert in the world?', ['Gobi', 'Kalahari', 'Sahara', 'Thar'], 2],
  ['History', 'Who was the first person to walk on the Moon?', ['Yuri Gagarin', 'Neil Armstrong', 'Buzz Aldrin', 'Michael Collins'], 1],
  ['History', 'In which year did World War II end?', ['1943', '1944', '1945', '1946'], 2],
  ['History', 'The Great Wall is located in which country?', ['Japan', 'India', 'China', 'Korea'], 2],
  ['Culture', 'Who wrote "Romeo and Juliet"?', ['Charles Dickens', 'William Shakespeare', 'Jane Austen', 'Mark Twain'], 1],
  ['Culture', 'Which instrument has 88 keys?', ['Guitar', 'Violin', 'Piano', 'Flute'], 2],
  ['Culture', 'What is the traditional Japanese art of paper folding called?', ['Ikebana', 'Origami', 'Calligraphy', 'Bonsai'], 1],
  ['Culture', 'Which language has the most native speakers worldwide?', ['English', 'Spanish', 'Mandarin Chinese', 'Hindi'], 2],
  ['Sports', 'How many players are on a football (soccer) team on the field?', ['9', '10', '11', '12'], 2],
  ['Sports', 'In which sport would you perform a slam dunk?', ['Tennis', 'Basketball', 'Volleyball', 'Golf'], 1],
  ['Sports', 'How many rings are on the Olympic flag?', ['4', '5', '6', '7'], 1],
  ['Tech', 'What does "WWW" stand for?', ['World Wide Web', 'Wide Web World', 'Web World Wide', 'World Web Window'], 0],
  ['Tech', 'Which company created the Android operating system?', ['Apple', 'Microsoft', 'Google', 'Samsung'], 2],
  ['Music', 'How many strings does a standard guitar have?', ['4', '5', '6', '7'], 2],
  ['Music', 'Which artist released the album "Thriller"?', ['Prince', 'Michael Jackson', 'Madonna', 'Whitney Houston'], 1],
  ['Nature', 'What is a group of lions called?', ['Pack', 'Herd', 'Pride', 'Flock'], 2],
  ['Nature', 'Which is the fastest land animal?', ['Cheetah', 'Lion', 'Horse', 'Leopard'], 0],
  ['Nature', 'What is the tallest animal in the world?', ['Elephant', 'Giraffe', 'Ostrich', 'Polar bear'], 1],
  ['Food', 'Which country is the birthplace of pizza?', ['France', 'Greece', 'Italy', 'Spain'], 2],
  ['Food', 'What is the main ingredient in guacamole?', ['Tomato', 'Avocado', 'Cucumber', 'Pepper'], 1],
];

const WORDS: Array<[word: string, hint: string]> = [
  ['voice', 'Sound produced by speaking'], ['music', 'Organized sound that pleases the ear'], ['friend', 'Someone you trust and enjoy'], ['planet', 'Orbits a star'], ['ocean', 'Vast salt water body'], ['rocket', 'Flies to space'], ['dragon', 'Fire-breathing legend'], ['castle', 'Fortress with towers'], ['guitar', 'Six-string instrument'], ['wizard', 'Casts spells'], ['summer', 'Warmest season'], ['winter', 'Coldest season'], ['camera', 'Captures photos'], ['bicycle', 'Two wheels, no engine'], ['chocolate', 'Sweet brown treat'], ['diamond', 'Hardest natural gem'], ['elephant', 'Largest land animal'], ['festival', 'Celebration with music and lights'], ['galaxy', 'Billions of stars'], ['harvest', 'Gathering crops'], ['island', 'Land surrounded by water'], ['jungle', 'Dense tropical forest'], ['kitchen', 'Where food is cooked'], ['lantern', 'Holds a light'], ['meadow', 'Grassy field'], ['notebook', 'You write in it'], ['octopus', 'Eight arms'], ['penguin', 'Flightless bird from the ice'], ['quartz', 'Common crystal'], ['rainbow', 'Colors after rain'], ['sandwich', 'Food between slices of bread'], ['telescope', 'Looks at stars'], ['umbrella', 'Keeps you dry'], ['volcano', 'Erupts with lava'], ['waterfall', 'Falling river'], ['yogurt', 'Creamy dairy food'], ['zebra', 'Striped horse'], ['anchor', 'Stops a boat'], ['butterfly', 'Colorful flying insect'], ['candle', 'Wax with a flame'], ['dolphin', 'Smart sea mammal'], ['engine', 'Makes a car move'], ['feather', 'Light and found on birds'], ['glacier', 'Slow-moving ice'], ['helmet', 'Protects your head'], ['invoice', 'Bill to be paid'], ['jacket', 'Worn on top'], ['kangaroo', 'Hopping Australian'], ['ladder', 'Helps you climb'], ['magnet', 'Attracts metal'], ['necklace', 'Worn around the neck'], ['orchard', 'Where fruit trees grow'], ['pirate', 'Sails the seas for treasure'], ['quiver', 'Holds arrows'], ['rabbit', 'Long-eared hopper'], ['sailboat', 'Powered by wind'], ['treasure', 'Hidden riches'], ['unicorn', 'Horned mythical horse'], ['village', 'Small town'], ['windmill', 'Turns wind into power'],
];

type DemoUser = { key: string; nickname: string; username: string; c1: string; c2: string; skin: string; hair: string; country: string; language: string; gender: 'male' | 'female'; bio: string; guide: string };
const DEMO_USERS: DemoUser[] = [
  { key: 'layla', nickname: 'Layla', username: 'layla', c1: '#923BFF', c2: '#F06472', skin: '#F6CFB3', hair: '#3A2440', country: 'Egypt', language: 'ar', gender: 'female', bio: 'Singing under the stars 🎶 Join my room!', guide: 'noor' },
  { key: 'omar', nickname: 'Omar', username: 'omar', c1: '#27D8E8', c2: '#5269D9', skin: '#D9A27A', hair: '#1F1A2E', country: 'Saudi Arabia', language: 'ar', gender: 'male', bio: 'Hosting stories & late-night talks', guide: 'omar' },
  { key: 'zayn', nickname: 'Zayn', username: 'zayn', c1: '#F5C45E', c2: '#F06472', skin: '#E8B58C', hair: '#2B2140', country: 'United Arab Emirates', language: 'en', gender: 'male', bio: 'Gamer. Coffee. Chaos.', guide: 'zayn' },
  { key: 'sara', nickname: 'Sara', username: 'sara', c1: '#B66AFF', c2: '#27D8E8', skin: '#FFD9C0', hair: '#7C4DFF', country: 'Jordan', language: 'ar', gender: 'female', bio: 'Language exchange every evening 🌍', guide: 'luna' },
  { key: 'adam', nickname: 'Adam', username: 'adam', c1: '#39C98A', c2: '#27D8E8', skin: '#E8B58C', hair: '#4A3320', country: 'Morocco', language: 'ar', gender: 'male', bio: 'Quiz master. Beat me if you can.', guide: 'ember' },
  { key: 'nour', nickname: 'Nour', username: 'nour', c1: '#F06472', c2: '#F5C45E', skin: '#F6CFB3', hair: '#2B2140', country: 'Qatar', language: 'ar', gender: 'female', bio: 'Poetry, calm voices and good company', guide: 'noor' },
  { key: 'leo', nickname: 'Leo', username: 'leo', c1: '#5269D9', c2: '#923BFF', skin: '#E8B58C', hair: '#C9A0FF', country: 'United Kingdom', language: 'en', gender: 'male', bio: 'Movies, music and long conversations', guide: 'zayn' },
  { key: 'mira', nickname: 'Mira', username: 'mira', c1: '#D8AD55', c2: '#B66AFF', skin: '#FFD9C0', hair: '#F5C45E', country: 'Kuwait', language: 'ar', gender: 'female', bio: 'Karaoke nights ✨ come sing with me', guide: 'luna' },
];

const DEMO_ROOMS: Array<[owner: string, name: string, description: string, category: string, c1: string, c2: string, accent: string, tags: string[], bg: string]> = [
  ['layla', 'Midnight Melodies 🎶', 'Layla sings your favourite Arabic and English songs. Mic is open for everyone.', 'music', '#3b1d6e', '#1a1240', '#923BFF', ['singing', 'chill'], 'nebula'],
  ['omar', 'Omar\'s Majlis', 'Stories, poetry and late-night conversation. Everyone is welcome.', 'story', '#1f3b5e', '#141a40', '#27D8E8', ['stories', 'arabic'], 'ocean'],
  ['zayn', 'Game On 🎮', 'Quiz battles and challenges while we hang out in voice.', 'gaming', '#5e1f3b', '#2a1240', '#F06472', ['games', 'quiz'], 'sunset'],
  ['sara', 'Language Exchange 🌍', 'Practice English and Arabic with friendly people.', 'language', '#1f5e4a', '#12402e', '#39C98A', ['english', 'arabic'], 'forest'],
  ['mira', 'Karaoke Night ✨', 'Grab the mic and sing your heart out.', 'karaoke', '#5e4a1f', '#3a2a12', '#F5C45E', ['singing'], 'gold'],
  ['adam', 'Quiz Arena 🧠', 'Daily quiz battles. Winner takes the glory.', 'gaming', '#3b1d6e', '#0f1a3a', '#5269D9', ['quiz', 'trivia'], 'aurora'],
];

async function seed() {
  const db = await createPool();
  setPool(db);
  await runMigrations(db);
  await ensureSettings();

  fs.mkdirSync(path.join(config.uploadsDir, 'avatars'), { recursive: true });
  fs.mkdirSync(path.join(config.uploadsDir, 'covers'), { recursive: true });

  // Room categories
  const categoryIds = new Map<string, string>();
  for (const [name, slug, icon, color] of ROOM_CATEGORIES) {
    const row = await one<{ id: string }>(
      `insert into room_categories (id, name, slug, icon, color, sort_order) values ($1, $2, $3, $4, $5, $6)
       on conflict (slug) do update set name = excluded.name, icon = excluded.icon, color = excluded.color returning id`,
      [newId(), name, slug, icon, color, ROOM_CATEGORIES.findIndex((c) => c[1] === slug)],
    );
    categoryIds.set(slug, row!.id);
  }

  // Gift categories & gifts
  const giftCatIds = new Map<string, string>();
  for (const [name, slug] of GIFT_CATEGORIES) {
    const row = await one<{ id: string }>(
      `insert into gift_categories (id, name, slug, sort_order) values ($1, $2, $3, $4) on conflict (slug) do update set name = excluded.name returning id`,
      [newId(), name, slug, GIFT_CATEGORIES.findIndex((c) => c[1] === slug)],
    );
    giftCatIds.set(slug, row!.id);
  }
  for (const [name, cat, price, kind, tier, model, color, icon, sort] of GIFTS) {
    await one(
      `insert into gifts (id, name, category_id, price, kind, tier, model_key, color, icon, sound, sort_order, is_seasonal)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       on conflict (name) do update set price = excluded.price, category_id = excluded.category_id, kind = excluded.kind, tier = excluded.tier,
         model_key = excluded.model_key, color = excluded.color, icon = excluded.icon, sort_order = excluded.sort_order, is_active = true`,
      [newId(), name, giftCatIds.get(cat), price, kind, tier, model, color, icon, kind === '3d' ? 'premium' : 'soft', sort, cat === 'seasonal'],
    );
  }

  // Packages
  for (const [name, coins, bonus, price, promo, tag, sort] of PACKAGES) {
    await one(
      `insert into coin_packages (id, name, coins, bonus_coins, price_usd, is_promo, tag, sort_order) values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (name) do update set coins = excluded.coins, bonus_coins = excluded.bonus_coins, price_usd = excluded.price_usd, is_promo = excluded.is_promo, tag = excluded.tag, sort_order = excluded.sort_order`,
      [newId(), name, coins, bonus, price, promo, tag, sort],
    );
  }

  // VIP plans
  for (const p of VIP_PLANS) {
    await one(
      `insert into vip_plans (id, level, name, duration_days, price_coins, badge_color, frame_color, perks, sort_order) values ($1, $2, $3, 30, $4, $5, $6, $7, $2)
       on conflict (level) do update set name = excluded.name, price_coins = excluded.price_coins, badge_color = excluded.badge_color, frame_color = excluded.frame_color, perks = excluded.perks`,
      [newId(), p.level, p.name, p.price, p.badge, p.frame, JSON.stringify(p.perks)],
    );
  }

  // Banners
  await one("update banners set is_active = false");
  for (const [title, subtitle, art, actionType, actionValue, sort] of BANNERS) {
    await one(
      `insert into banners (id, title, subtitle, art_key, action_type, action_value, sort_order, is_active) values ($1, $2, $3, $4, $5, $6, $7, true)
       on conflict (title) do update set subtitle = excluded.subtitle, art_key = excluded.art_key, action_type = excluded.action_type, action_value = excluded.action_value, sort_order = excluded.sort_order, is_active = true`,
      [newId(), title, subtitle, art, actionType, actionValue, sort],
    );
  }

  // Achievements
  for (const [key, name, description, icon, xp, coins, gems, sort] of ACHIEVEMENTS) {
    await one(
      `insert into achievements (id, key, name, description, icon, xp_reward, coins_reward, gems_reward, sort_order) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       on conflict (key) do update set name = excluded.name, description = excluded.description, icon = excluded.icon, xp_reward = excluded.xp_reward, coins_reward = excluded.coins_reward, gems_reward = excluded.gems_reward, sort_order = excluded.sort_order`,
      [newId(), key, name, description, icon, xp, coins, gems, sort],
    );
  }

  // Quiz & words (only when empty)
  const qCount = await one<{ n: number }>('select count(*)::int as n from quiz_questions');
  if (qCount!.n === 0) {
    for (const [category, q, options, answer] of QUIZ) {
      await one('insert into quiz_questions (id, category, question, options, answer_index) values ($1, $2, $3, $4, $5)', [newId(), category, q, JSON.stringify(options), answer]);
    }
  }
  const wCount = await one<{ n: number }>('select count(*)::int as n from word_bank');
  if (wCount!.n === 0) {
    for (const [word, hint] of WORDS) {
      await one('insert into word_bank (id, word, hint) values ($1, $2, $3)', [newId(), word, hint]);
    }
  }

  // Demo users
  const userIds = new Map<string, string>();
  const passwordHash = await hashPassword('Demo1234!');
  for (const u of DEMO_USERS) {
    const avatarPath = path.join(config.uploadsDir, 'avatars', `demo-${u.key}.svg`);
    fs.writeFileSync(avatarPath, avatarSvg(u.c1, u.c2, u.skin, u.hair, u.nickname[0]));
    const avatarUrl = `${config.publicUrl}/uploads/avatars/demo-${u.key}.svg`;
    const dob = new Date(Date.now() - (20 + Math.floor(Math.random() * 10)) * 365.25 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const existing = await one<{ id: string }>('select id from users where username = $1', [u.username]);
    let id: string;
    if (existing) {
      id = existing.id;
      await one(
        'update users set nickname = $2, avatar_url = $3, bio = $4, country = $5, language = $6, gender = $7, guide_key = $8, date_of_birth = $9, cover_url = $10, is_host = true, coins = greatest(coins, 5000), gems = greatest(gems, 500), level = greatest(level, $11), xp = greatest(xp, $12), email_verified_at = now(), onboarding_completed_at = now() where id = $1',
        [id, u.nickname, avatarUrl, u.bio, u.country, u.language, u.gender, u.guide, dob, `${config.publicUrl}/uploads/covers/demo-${u.key}.svg`, 3 + Math.floor(Math.random() * 20), 400 + Math.floor(Math.random() * 3000)],
      );
    } else {
      id = newId();
      await one(
        `insert into users (id, public_id, email, email_verified_at, password_hash, username, nickname, avatar_url, cover_url, date_of_birth, gender, country, language, bio, guide_key, is_host, coins, gems, level, xp, onboarding_completed_at, last_seen_at)
         values ($1, $2, $3, now(), $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, true, 5000, 500, $15, $16, now(), now())`,
        [id, newPublicId(), `${u.key}@demo.voiceplay.app`, passwordHash, u.username, u.nickname, avatarUrl, `${config.publicUrl}/uploads/covers/demo-${u.key}.svg`, dob, u.gender, u.country, u.language, u.bio, u.guide, 3 + Math.floor(Math.random() * 20), 400 + Math.floor(Math.random() * 3000)],
      );
    }
    fs.writeFileSync(path.join(config.uploadsDir, 'covers', `demo-${u.key}.svg`), coverSvg(u.c1, u.c2, '#ffffff', u.nickname));
    userIds.set(u.key, id);
  }

  // Demo rooms
  for (const [ownerKey, name, description, category, c1, c2, accent, tags, bg] of DEMO_ROOMS) {
    const coverPath = path.join(config.uploadsDir, 'covers', `room-${ownerKey}.svg`);
    fs.writeFileSync(coverPath, coverSvg(c1, c2, accent, name));
    const coverUrl = `${config.publicUrl}/uploads/covers/room-${ownerKey}.svg`;
    const existing = await one<{ id: string }>('select id from rooms where owner_id = $1 and name = $2', [userIds.get(ownerKey), name]);
    if (existing) {
      await one('update rooms set description = $2, cover_url = $3, background_key = $4, category_id = $5, tags = $6 where id = $1', [existing.id, description, coverUrl, bg, categoryIds.get(category), tags]);
    } else {
      await one(
        `insert into rooms (id, owner_id, name, description, cover_url, background_key, category_id, tags, is_private, capacity, max_mics)
         values ($1, $2, $3, $4, $5, $6, $7, $8, false, 500, 21)`,
        [newId(), userIds.get(ownerKey), name, description, coverUrl, bg, categoryIds.get(category), tags],
      );
    }
  }

  // A few follows between demo users so discovery looks alive
  const ids = [...userIds.values()];
  for (let i = 0; i < ids.length; i++) {
    for (let j = 0; j < ids.length; j++) {
      if (i !== j && (i + j) % 3 === 0) await one('insert into follows (follower_id, followee_id) values ($1, $2) on conflict do nothing', [ids[i], ids[j]]);
    }
  }

  await setSetting('seeded_at', new Date().toISOString());
  console.log(`\n✅ Seed complete: ${DEMO_USERS.length} demo users, ${DEMO_ROOMS.length} rooms, ${GIFTS.length} gifts, ${QUIZ.length} quiz questions, ${WORDS.length} words.`);
  console.log('   Demo login → email: layla@demo.voiceplay.app (or any demo user) · password: Demo1234!\n');
  await shutdownDb(pool);
}

seed().catch((e) => {
  console.error('Seed failed:', e);
  process.exit(1);
});
