/**
 * End-to-end smoke test against a running API (dev mode).
 * Usage: `pnpm --filter @voiceplay/api smoke`
 */
import { io, type Socket } from 'socket.io-client';
import pg from 'pg';
import { config } from '../config.js';

const API = process.env.API_URL ?? 'http://localhost:4010';
const BASE = `${API}/api/v1`;
let passed = 0;
let failed = 0;
const failures: string[] = [];

/** Moves a session's rotation timestamp into the past so the reuse grace window has elapsed. */
async function backdateRotation(refreshToken: string) {
  const sid = (JSON.parse(Buffer.from(refreshToken.split('.')[1], 'base64url').toString('utf8')) as { sid: string }).sid;
  const client = new pg.Client(
    config.databaseUrl
      ? { connectionString: config.databaseUrl }
      : { host: '127.0.0.1', port: config.embedded.port, user: config.embedded.user, password: config.embedded.password, database: config.embedded.database },
  );
  await client.connect();
  await client.query("update sessions set rotated_at = now() - interval '1 minute' where id = $1", [sid]);
  await client.end();
}

function ok(name: string, cond: unknown, detail?: unknown) {
  if (cond) passed++;
  else {
    failed++;
    failures.push(`${name} → ${JSON.stringify(detail ?? '').slice(0, 300)}`);
    console.log(`  ✗ ${name}`, JSON.stringify(detail ?? '').slice(0, 300));
  }
}

async function api<T = any>(method: string, path: string, body?: unknown, token?: string): Promise<{ status: number; data: T }> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data };
}

const emitAck = (socket: Socket, event: string, payload: unknown) =>
  new Promise<any>((resolve) => {
    const t = setTimeout(() => resolve({ ok: false, error: 'ack_timeout', event }), 6000);
    socket.emit(event, payload, (r: any) => {
      clearTimeout(t);
      resolve(r);
    });
  });
const waitFor = (socket: Socket, event: string, ms = 4000) =>
  new Promise<any>((resolve) => {
    const t = setTimeout(() => resolve(null), ms);
    socket.once(event, (d: any) => {
      clearTimeout(t);
      resolve(d);
    });
  });

async function connect(token: string) {
  const socket = io(API, { auth: { token }, transports: ['websocket'] });
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', (e) => reject(e));
  });
  return socket;
}

async function main() {
  const stamp = Date.now().toString().slice(-7);
  const email = `smoke${stamp}@test.dev`;
  const email2 = `smoke${stamp}b@test.dev`;

  console.log('\n▶ health & config');
  const health = await fetch(`${API}/api/health`).then((r) => r.json() as Promise<{ ok: boolean }>);
  ok('health', health.ok === true, health);
  const cfg = await api('GET', '/config');
  ok('config', cfg.status === 200 && cfg.data.giftCategories?.length > 0 && cfg.data.guides?.length === 5, cfg.data);

  console.log('▶ auth');
  const reg = await api('POST', '/auth/register', { email, password: 'Smoke1234!' });
  ok('register', reg.status === 200 && reg.data.user?.publicId?.startsWith('VP-'), reg.data);
  const token = reg.data.accessToken as string;
  const otpCode = reg.data.verification?.devCode;
  ok('register returns dev otp', !!otpCode, reg.data.verification);
  const verify = await api('POST', '/auth/verify-email', { code: otpCode }, token);
  ok('verify email', verify.status === 200, verify.data);
  const wrong = await api('POST', '/auth/login', { email, password: 'nope-nope' });
  ok('wrong password rejected', wrong.status === 401, wrong.data);
  const login = await api('POST', '/auth/login', { email, password: 'Smoke1234!' });
  ok('login', login.status === 200 && !!login.data.accessToken, login.data);
  const me = await api('GET', '/auth/me', undefined, token);
  ok('me has completion', me.status === 200 && me.data.completion.missing.includes('avatar'), me.data.completion);
  const uname = await api('GET', `/auth/check-username?q=smoke_${stamp}`);
  ok('username available', uname.data.available === true, uname.data);
  const taken = await api('GET', '/auth/check-username?q=layla');
  ok('username taken detected', taken.data.available === false, taken.data);
  const otpReq = await api('POST', '/auth/otp/request', { phone: `+1555${stamp.slice(-7)}` });
  ok('otp request', otpReq.status === 200 && !!otpReq.data.devCode, otpReq.data);
  const otpVerify = await api('POST', '/auth/otp/verify', { phone: `+1555${stamp.slice(-7)}`, code: otpReq.data.devCode });
  ok('otp verify creates account', otpVerify.status === 200 && otpVerify.data.isNew === true, otpVerify.data);
  const refreshed = await api('POST', '/auth/refresh', { refreshToken: login.data.refreshToken });
  ok('refresh rotates', refreshed.status === 200 && !!refreshed.data.accessToken, refreshed.data);
  // Two tabs restoring at once both present the same token: that race gets a sibling session…
  const race = await api('POST', '/auth/refresh', { refreshToken: login.data.refreshToken });
  ok('racing refresh tolerated', race.status === 200 && race.data.refreshToken !== refreshed.data.refreshToken, race.data);
  // …whereas the same token presented again later is treated as theft and ends every session.
  await backdateRotation(login.data.refreshToken);
  const reuse = await api('POST', '/auth/refresh', { refreshToken: login.data.refreshToken });
  ok('refresh reuse detected', reuse.status === 401 && reuse.data.error?.code === 'refresh_reused', reuse.data);
  const sibling = await api('POST', '/auth/refresh', { refreshToken: refreshed.data.refreshToken });
  ok('reuse revokes other sessions', sibling.status === 401, sibling.status);

  console.log('▶ profile');
  const patch = await api('PATCH', '/users/me', { username: `smoke_${stamp}`, nickname: 'Smoke Tester', country: 'Egypt', language: 'ar', gender: 'male', dateOfBirth: '2000-01-01', bio: 'hello', guideKey: 'luna', avatarUrl: 'avatar:male-2' }, token);
  ok('patch profile completes', patch.status === 200 && patch.data.profileCompleted === true, { completion: patch.data.completion, err: patch.data.error });
  const badDob = await api('PATCH', '/users/me', { dateOfBirth: '2020-01-01' }, token);
  ok('underage rejected', badDob.status === 422, badDob.data.error?.message);
  const search = await api('GET', `/users/search?q=layla`, undefined, token);
  ok('search users', search.status === 200 && search.data.some((u: any) => u.username === 'layla'), search.data.map((u: any) => u.username));
  const suggest = await api('GET', '/users/suggest', undefined, token);
  ok('suggest users', suggest.data.length > 0, suggest.data.length);

  console.log('▶ social');
  const layla = search.data.find((u: any) => u.username === 'layla');
  const follow = await api('POST', `/users/${layla.id}/follow`, {}, token);
  ok('follow', follow.status === 200 && follow.data.following, follow.data);
  const unfollow = await api('DELETE', `/users/${layla.id}/follow`, undefined, token);
  ok('unfollow', unfollow.data.following === false, unfollow.data);
  const freq = await api('POST', `/users/${layla.id}/friend-request`, {}, token);
  ok('friend request sent', freq.data.status === 'sent', freq.data);
  const profile = await api('GET', `/users/${layla.publicId}`, undefined, token);
  ok('public profile by public id', profile.status === 200 && profile.data.relationship.friendRequest === 'sent', profile.data.relationship);
  const cancel = await api('DELETE', `/users/${layla.id}/friend-request`, undefined, token);
  ok('cancel request', cancel.data.status === 'none', cancel.data);
  const block = await api('POST', `/users/${layla.id}/block`, {}, token);
  ok('block', block.data.blocked === true, block.data);
  const blockedReq = await api('POST', `/users/${layla.id}/friend-request`, {}, token);
  ok('blocked friend request rejected', blockedReq.status === 403, blockedReq.data.error?.message);
  const unblock = await api('DELETE', `/users/${layla.id}/block`, undefined, token);
  ok('unblock', unblock.data.blocked === false, unblock.data);
  const report = await api('POST', '/users/reports', { userId: layla.id, reason: 'spam' }, token);
  ok('report', report.status === 200, report.data);

  console.log('▶ wallet & gifts');
  const packages = await api('GET', '/wallet/packages', undefined, token);
  ok('packages', packages.data.length >= 5, packages.data.length);
  const pkg = packages.data.find((p: any) => p.name === 'Vault');
  const buy = await api('POST', '/wallet/purchase', { packageId: pkg.id, provider: 'mock', idempotencyKey: `smoke-${stamp}` }, token);
  ok('purchase credits coins', buy.status === 200 && buy.data.balance === pkg.totalCoins, buy.data);
  const buyAgain = await api('POST', '/wallet/purchase', { packageId: pkg.id, provider: 'mock', idempotencyKey: `smoke-${stamp}` }, token);
  ok('idempotent purchase', buyAgain.data.duplicated === true && buyAgain.data.coins === pkg.totalCoins, buyAgain.data);
  const store = await api('POST', '/wallet/purchase', { packageId: pkg.id, provider: 'apple', idempotencyKey: `smoke2-${stamp}` }, token);
  ok('store purchase without receipt rejected', store.status === 400, store.data.error?.message);
  const giftSend = await api('POST', '/gifts/send', { giftId: cfg.data.giftCategories[0].gifts[0].id, toUserId: layla.id, quantity: 2 }, token);
  ok('send gift', giftSend.status === 200 && giftSend.data.coinsSpent > 0, giftSend.data.error ?? giftSend.data.coinsSpent);
  const giftSelf = await api('POST', '/gifts/send', { giftId: cfg.data.giftCategories[0].gifts[0].id, toUserId: me.data.id }, token);
  ok('self gift rejected', giftSelf.status === 400, giftSelf.data.error?.message);
  const wallet = await api('GET', '/wallet', undefined, token);
  ok('wallet debited', wallet.data.coins === pkg.totalCoins - giftSend.data.coinsSpent, wallet.data);
  const txs = await api('GET', '/wallet/transactions', undefined, token);
  ok('ledger rows', txs.data.filter((t: any) => t.type === 'purchase').length === 1 && txs.data.some((t: any) => t.type === 'gift_sent'), txs.data.length);

  console.log('▶ vip & rewards');
  const vip = await api('POST', '/vip/purchase', { planId: cfg.data.vipPlans[0].id }, token);
  ok('vip purchase', vip.status === 200 && vip.data.level === 1, vip.data.error ?? vip.data.level);
  const vipMe = await api('GET', '/vip/me', undefined, token);
  ok('vip active', vipMe.data.active?.level === 1, vipMe.data.active?.level);
  const daily = await api('POST', '/rewards/daily/claim', undefined, token);
  ok('daily claim', daily.status === 200 && daily.data.day === 1, daily.data);
  const daily2 = await api('POST', '/rewards/daily/claim', undefined, token);
  ok('daily double claim rejected', daily2.status === 409, daily2.data.error?.message);
  const spin = await api('POST', '/rewards/spin', undefined, token);
  ok('spin', spin.status === 200 && !!spin.data.segment, spin.data);
  const spin2 = await api('POST', '/rewards/spin', undefined, token);
  ok('double spin rejected', spin2.status === 409, spin2.data.error?.message);
  const missions = await api('GET', '/rewards/missions', undefined, token);
  ok('missions list', missions.data.length === 5, missions.data);
  const achievements = await api('GET', '/rewards/achievements', undefined, token);
  ok('achievements unlocked', achievements.data.filter((a: any) => a.unlocked_at).length >= 3, achievements.data.filter((a: any) => a.unlocked_at).map((a: any) => a.key));
  const level = await api('GET', '/rewards/level', undefined, token);
  ok('level progress', level.data.level >= 1 && level.data.needed > 0, level.data);

  console.log('▶ realtime room');
  const createRoom = await api('POST', '/rooms', { name: `Smoke Room ${stamp}`, categoryId: cfg.data.roomCategories[0].id, tags: ['test'], maxMics: 3 }, token);
  ok('create room with 3 mic seats', createRoom.status === 201 && createRoom.data.maxMics === 3, createRoom.data.error ?? createRoom.data.maxMics);
  const tooManyMics = await api('POST', '/rooms', { name: `Over-limit Room ${stamp}`, maxMics: 6 }, token);
  ok('free mic-seat limit enforced', tooManyMics.status === 422 && tooManyMics.data.error?.code === 'room_mic_limit', tooManyMics.data.error ?? tooManyMics.status);
  const other = await api('POST', '/auth/register', { email: email2, password: 'Smoke1234!' });
  const token2 = other.data.accessToken;
  const s1 = await connect(token);
  const s2 = await connect(token2);
  const joined1 = await emitAck(s1, 'room:join', { roomId: createRoom.data.id });
  ok('owner joins & auto-seats at 0', joined1.ok && joined1.me.seatIndex === 0 && joined1.me.role === 'owner', joined1);
  const joinedEvt = waitFor(s1, 'room:member:joined');
  const joined2 = await emitAck(s2, 'room:join', { roomId: createRoom.data.id });
  ok('listener joins', joined2.ok && joined2.me.seatIndex === null && joined2.room.listenerCount === 2, joined2.error ?? joined2.room?.listenerCount);
  ok('owner sees member joined', !!(await joinedEvt), true);
  const reqEvt = waitFor(s1, 'room:seat:requested');
  const seatReq = await emitAck(s2, 'room:seat:request', { roomId: createRoom.data.id });
  ok('mic request queued', seatReq.ok && seatReq.position === 1, seatReq);
  ok('owner notified of request', !!(await reqEvt));
  const seatsEvt = waitFor(s2, 'room:seats');
  const approve = await emitAck(s1, 'room:seat:approve', { roomId: createRoom.data.id, userId: other.data.user.id });
  ok('approve seats user', approve.ok && approve.seatIndex === 1, approve);
  await seatsEvt;
  const chatEvt = waitFor(s2, 'room:chat:new');
  const chat = await emitAck(s1, 'room:chat', { roomId: createRoom.data.id, content: 'hello room' });
  ok('chat delivered', chat.ok && (await chatEvt)?.content === 'hello room', chat);
  const kick = await emitAck(s1, 'room:leave', { roomId: createRoom.data.id });
  ok('leave ok', kick.ok, kick);
  const detail = await api('GET', `/rooms/${createRoom.data.id}`, undefined, token2);
  ok('room detail shows seated user', detail.data.seats.filter((s: any) => s.user).length === 1 && detail.data.seats[1].user?.id === other.data.user.id, detail.data.seats.map((s: any) => s.user?.username));
  const list = await api('GET', '/rooms', undefined, token2);
  ok('rooms list includes new room', list.data.some((r: any) => r.id === createRoom.data.id && r.seatsOccupied === 1), list.data.length);
  const close = await api('DELETE', `/rooms/${createRoom.data.id}`, undefined, token2);
  ok('non-owner cannot close', close.status === 403, close.data.error?.message);
  s1.disconnect();
  s2.disconnect();

  console.log('▶ private messages');
  const open = await api('POST', '/conversations/open', { userId: other.data.user.id }, token);
  ok('open conversation', open.status === 200 && !!open.data.id, open.data);
  const dm = await api('POST', `/conversations/${open.data.id}/messages`, { content: 'hi there' }, token);
  ok('send dm', dm.status === 201 && dm.data.content === 'hi there', dm.data);
  const inbox = await api('GET', '/conversations', undefined, token2);
  ok('inbox shows unread', inbox.data.length === 1 && inbox.data[0].unread === 1, inbox.data);
  const notes = await api('GET', '/notifications', undefined, token2);
  ok('dm notification', notes.data.items.some((n: any) => n.type === 'message'), notes.data.items.length);
  const leaderboard = await api('GET', '/leaderboards?type=senders&period=all', undefined, token);
  ok('leaderboard', leaderboard.status === 200 && Array.isArray(leaderboard.data.entries), leaderboard.data.entries?.length);

  console.log('▶ games (socket)');
  const g1 = await connect(token);
  const matchedP = waitFor(g1, 'game:matched', 2000);
  g1.emit('game:queue', { gameKey: 'ttt', vsAi: true }, () => {});
  const matched = await matchedP;
  ok('match vs ai created', !!matched && matched.vsAi === true && matched.state.board.length === 9, matched);
  if (matched) {
    const moveRes = await emitAck(g1, 'game:move', { matchId: matched.matchId, move: { index: 4 } });
    ok('ttt move accepted', moveRes.ok, moveRes);
    const cheat = await emitAck(g1, 'game:move', { matchId: matched.matchId, move: { index: 4 } });
    ok('illegal move rejected', cheat.ok === false, cheat);
    await emitAck(g1, 'game:leave', { matchId: matched.matchId });
  }
  const quizMatch = waitFor(g1, 'game:matched', 2000);
  g1.emit('game:queue', { gameKey: 'quiz', vsAi: true }, () => {});
  const q = await quizMatch;
  ok('quiz match', !!q && q.state.questions.length === 10 && q.state.answers === undefined, q && { n: q.state.questions.length, answers: q.state.answers });
  g1.disconnect();

  console.log('▶ security');
  const noAuth = await api('GET', '/wallet');
  ok('protected route rejects anonymous', noAuth.status === 401, noAuth.status);
  const logout = await api('POST', '/auth/logout', { refreshToken: refreshed.data.refreshToken });
  ok('logout', logout.data.ok, logout.data);
  const dead = await api('POST', '/auth/refresh', { refreshToken: refreshed.data.refreshToken });
  ok('refresh after logout rejected', dead.status === 401, dead.status);

  console.log(`\n${failed === 0 ? '✅' : '❌'} Smoke test: ${passed} passed, ${failed} failed\n`);
  if (failed) {
    for (const f of failures) console.log('   ' + f);
    process.exit(1);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error('smoke crashed', e);
  process.exit(1);
});
