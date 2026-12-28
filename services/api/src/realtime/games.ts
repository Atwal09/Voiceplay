import type { Server, Socket } from 'socket.io';
import { many, one } from '../db/index.js';
import { newId } from '../lib/events.js';
import { awardXp, trackActivity, unlockAchievement } from '../lib/xp.js';
import type { PublicUser } from '../lib/users.js';
import { QUIZ_QUESTION_MS, RULES, type GameKey, type GameState, type Move, type Player } from '../games/rules.js';

type Profile = (id: string) => Promise<PublicUser | null>;

interface Match {
  id: string;
  key: GameKey;
  a: string;
  b: string | null;
  vsAi: boolean;
  state: GameState;
  status: 'playing' | 'finished' | 'abandoned';
  timers: NodeJS.Timeout[];
}

interface Challenge {
  id: string;
  from: string;
  to: string;
  key: GameKey;
  timer: NodeJS.Timeout;
}

const AI_WAIT_MS = 12_000;
const CHALLENGE_TTL_MS = 30_000;

/**
 * Real-time matchmaking and turn validation for the mini-games.
 * All state lives on the server; clients only send moves and render what they receive.
 */
export function attachGames(io: Server, profile: Profile) {
  const queues = new Map<GameKey, string[]>();
  const matches = new Map<string, Match>();
  const userMatch = new Map<string, string>();
  const challenges = new Map<string, Challenge>();

  const clearTimers = (m: Match) => {
    for (const t of m.timers) clearTimeout(t);
    m.timers = [];
  };

  const emitState = (m: Match) => {
    io.to(`game:${m.id}`).emit('game:state', { matchId: m.id, state: RULES[m.key].publicState(m.state) });
  };

  const emitFinished = async (m: Match, winner: Player | 'draw' | null, reason: string) => {
    if (m.status !== 'playing') return;
    m.status = 'finished';
    clearTimers(m);
    const winnerId = winner === 'a' ? m.a : winner === 'b' ? m.b : null;
    await one(
      "update game_matches set status = 'finished', winner_id = $2, state = $3, finished_at = now() where id = $1",
      [m.id, winnerId, JSON.stringify(m.state)],
    ).catch(() => {});
    for (const [player, id] of [['a', m.a], ['b', m.b]] as const) {
      if (!id) continue;
      void awardXp(id, 'play_game');
      void trackActivity(id, 'play_game');
      if (winner === player) {
        void awardXp(id, 'win_game');
        const wins = await one<{ n: number }>("select count(*)::int as n from game_matches where status = 'finished' and winner_id = $1", [id]).catch(() => null);
        if ((wins?.n ?? 0) >= 5) void unlockAchievement(id, 'gamer_5');
      }
      io.to(`user:${id}`).emit('game:finished', { matchId: m.id, winner, youWon: winner === player, reason, state: RULES[m.key].publicState(m.state) });
    }
    userMatch.delete(m.a);
    if (m.b) userMatch.delete(m.b);
    setTimeout(() => matches.delete(m.id), 60_000);
  };

  const scheduleQuestion = (m: Match) => {
    if (m.key !== 'quiz' || m.status !== 'playing') return;
    const t = setTimeout(() => {
      const res = RULES.quiz.timeout!(m.state);
      m.state = res.state;
      emitState(m);
      void one('update game_matches set state = $2 where id = $1', [m.id, JSON.stringify(m.state)]).catch(() => {});
      if (res.finished) void emitFinished(m, res.winner, 'complete');
      else scheduleQuestion(m);
    }, QUIZ_QUESTION_MS + 400);
    t.unref?.();
    m.timers.push(t);
  };

  const scheduleAi = (m: Match) => {
    if (!m.vsAi || m.status !== 'playing') return;
    const aiTurn = m.key === 'rps' ? !(m.state.picks as Record<string, string>)?.b : m.state.turn === 'b';
    if (!aiTurn) return;
    const t = setTimeout(async () => {
      if (m.status !== 'playing') return;
      const rules = RULES[m.key];
      if (!rules.aiMove) return;
      try {
        const res = rules.applyMove(m.state, 'b', rules.aiMove(m.state));
        m.state = res.state;
        emitState(m);
        if (res.finished) await emitFinished(m, res.winner, 'complete');
        else if (m.key === 'rps') scheduleAi(m);
      } catch {
        /* ignore */
      }
    }, 700 + Math.random() * 900);
    t.unref?.();
    m.timers.push(t);
  };

  const createMatch = async (key: GameKey, a: string, b: string | null) => {
    const id = newId();
    let state: GameState;
    if (key === 'quiz') {
      const qs = await many<{ id: string; question: string; options: string[]; answer_index: number }>(
        'select id, question, options, answer_index from quiz_questions order by random() limit 10',
      );
      state = RULES.quiz.initial(qs);
    } else if (key === 'word') {
      const w = await many<{ word: string; hint: string }>('select word, hint from word_bank order by random() limit 1');
      state = RULES.word.initial(w[0] ?? { word: 'voice', hint: 'Sound produced by humans' });
    } else state = RULES[key].initial();
    const match: Match = { id, key, a, b, vsAi: b === null, state, status: 'playing', timers: [] };
    matches.set(id, match);
    userMatch.set(a, id);
    if (b) userMatch.set(b, id);
    await one(
      "insert into game_matches (id, game_key, player_a, player_b, vs_ai, state) values ($1, $2, $3, $4, $5, $6)",
      [id, key, a, b, b === null, JSON.stringify(state)],
    ).catch(() => {});
    io.in(`user:${a}`).socketsJoin(`game:${id}`);
    if (b) io.in(`user:${b}`).socketsJoin(`game:${id}`);
    const [pa, pb] = await Promise.all([profile(a), b ? profile(b) : Promise.resolve(null)]);
    const aiProfile = { id: 'ai', nickname: 'Robo', avatarUrl: null, level: 3, isOnline: true, guideKey: 'ember' } as unknown as PublicUser;
    io.to(`user:${a}`).emit('game:matched', { matchId: id, gameKey: key, youAre: 'a', opponent: pb ?? aiProfile, vsAi: b === null, state: RULES[key].publicState(state) });
    if (b) io.to(`user:${b}`).emit('game:matched', { matchId: id, gameKey: key, youAre: 'b', opponent: pa, vsAi: false, state: RULES[key].publicState(state) });
    scheduleQuestion(match);
    if (key === 'ttt' || key === 'rps' || key === 'word') scheduleAi(match);
    return match;
  };

  const tryMatch = async (key: GameKey) => {
    const q = queues.get(key) ?? [];
    while (q.length >= 2) {
      const a = q.shift()!;
      const b = q.shift()!;
      if (userMatch.has(a) || userMatch.has(b) || a === b) continue;
      await createMatch(key, a, b);
    }
    queues.set(key, q);
  };

  const leaveQueue = (userId: string) => {
    for (const [key, q] of queues) {
      const i = q.indexOf(userId);
      if (i >= 0) {
        q.splice(i, 1);
        io.to(`user:${userId}`).emit('game:queue', { status: 'cancelled', gameKey: key });
      }
    }
  };

  const register = (socket: Socket) => {
    const userId = socket.data.userId as string;

    socket.on('game:queue', async (payload: { gameKey: GameKey; vsAi?: boolean }, ack?: (r: unknown) => void) => {
      try {
        const key = payload?.gameKey as GameKey;
        if (!RULES[key]) throw new Error('unknown_game');
        if (userMatch.has(userId)) {
          const existing = matches.get(userMatch.get(userId)!);
          if (existing) return ack?.({ ok: false, error: 'already_in_match', matchId: existing.id });
          userMatch.delete(userId);
        }
        if (payload.vsAi) {
          const m = await createMatch(key, userId, null);
          return ack?.({ ok: true, matchId: m.id });
        }
        const q = queues.get(key) ?? [];
        if (!q.includes(userId)) q.push(userId);
        queues.set(key, q);
        socket.emit('game:queue', { status: 'searching', gameKey: key, position: q.indexOf(userId) + 1 });
        ack?.({ ok: true });
        // If nobody shows up shortly, offer a robot opponent so the player is never stuck.
        setTimeout(() => {
          const current = queues.get(key);
          if (!current?.includes(userId) || userMatch.has(userId)) return;
          const i = current.indexOf(userId);
          if (i >= 0) current.splice(i, 1);
          void createMatch(key, userId, null);
        }, AI_WAIT_MS).unref?.();
        await tryMatch(key);
      } catch (e) {
        ack?.({ ok: false, error: (e as Error).message });
      }
    });

    socket.on('game:cancel', () => leaveQueue(userId));

    socket.on('game:move', async (payload: { matchId: string; move: Move }, ack?: (r: unknown) => void) => {
      try {
        const m = matches.get(payload?.matchId);
        if (!m || m.status !== 'playing') throw new Error('match_not_found');
        const player: Player | null = m.a === userId ? 'a' : m.b === userId ? 'b' : null;
        if (!player) throw new Error('not_in_match');
        const res = RULES[m.key].applyMove(m.state, player, payload.move ?? {});
        m.state = res.state;
        emitState(m);
        await one('update game_matches set state = $2 where id = $1', [m.id, JSON.stringify(m.state)]).catch(() => {});
        ack?.({ ok: true });
        if (res.finished) await emitFinished(m, res.winner, 'complete');
        else {
          if (res.event === 'resolved') scheduleQuestion(m);
          scheduleAi(m);
        }
      } catch (e) {
        ack?.({ ok: false, error: (e as Error).message });
      }
    });

    socket.on('game:challenge', async (payload: { gameKey: GameKey; toUserId: string }, ack?: (r: unknown) => void) => {
      try {
        const to = payload?.toUserId;
        if (!to || to === userId || !RULES[payload.gameKey as GameKey]) throw new Error('invalid_challenge');
        const id = newId();
        const timer = setTimeout(() => {
          challenges.delete(id);
          io.to(`user:${userId}`).emit('game:challenge:expired', { challengeId: id });
        }, CHALLENGE_TTL_MS);
        timer.unref?.();
        challenges.set(id, { id, from: userId, to, key: payload.gameKey, timer });
        io.to(`user:${to}`).emit('game:challenge:incoming', { challengeId: id, gameKey: payload.gameKey, from: await profile(userId), expiresIn: CHALLENGE_TTL_MS / 1000 });
        ack?.({ ok: true, challengeId: id });
      } catch (e) {
        ack?.({ ok: false, error: (e as Error).message });
      }
    });

    socket.on('game:challenge:respond', async (payload: { challengeId: string; accept: boolean }) => {
      const c = challenges.get(payload?.challengeId);
      if (!c || c.to !== userId) return;
      clearTimeout(c.timer);
      challenges.delete(c.id);
      if (!payload.accept) {
        io.to(`user:${c.from}`).emit('game:challenge:declined', { challengeId: c.id });
        return;
      }
      if (userMatch.has(c.from) || userMatch.has(userId)) {
        io.to(`user:${c.from}`).emit('game:challenge:declined', { challengeId: c.id, reason: 'busy' });
        return;
      }
      await createMatch(c.key, c.from, userId);
    });

    socket.on('game:leave', async (payload: { matchId: string }) => {
      const m = matches.get(payload?.matchId);
      if (!m || m.status !== 'playing') return;
      if (m.a === userId) await emitFinished(m, m.b ? 'b' : 'draw', 'forfeit');
      else if (m.b === userId) await emitFinished(m, 'a', 'forfeit');
    });
  };

  io.on('connection', (socket) => register(socket));

  return {
    onDisconnect(userId: string) {
      leaveQueue(userId);
      const matchId = userMatch.get(userId);
      if (!matchId) return;
      const m = matches.get(matchId);
      if (!m || m.status !== 'playing') return;
      // Allow a short reconnect before treating a dropped connection as a forfeit.
      const t = setTimeout(async () => {
        const still = matches.get(matchId);
        if (!still || still.status !== 'playing') return;
        const connected = (await io.in(`user:${userId}`).fetchSockets()).length > 0;
        if (connected) return;
        if (still.a === userId) await emitFinished(still, still.b ? 'b' : 'draw', 'disconnect');
        else if (still.b === userId) await emitFinished(still, 'a', 'disconnect');
      }, 8000);
      t.unref?.();
    },
    register, // also used by the main gateway for sockets authenticated there
  };
}
