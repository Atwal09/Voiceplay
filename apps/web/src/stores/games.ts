import { create } from 'zustand';
import type { PublicUser } from '@/lib/types';
import { emitAck, getSocket } from '@/lib/socket';
import { useAppStore } from './app';

export type GameKey = 'ttt' | 'rps' | 'quiz' | 'word' | 'ludo';

export interface GameMatch {
  matchId: string;
  gameKey: GameKey;
  youAre: 'a' | 'b';
  opponent: PublicUser | null;
  vsAi: boolean;
  state: Record<string, any>;
  status: 'playing' | 'finished';
  winner?: 'a' | 'b' | 'draw' | null;
  youWon?: boolean;
  reason?: string;
}

export interface IncomingChallenge {
  challengeId: string;
  gameKey: GameKey;
  from: PublicUser;
  expiresIn: number;
}

interface GamesState {
  match: GameMatch | null;
  searching: { gameKey: GameKey; position: number } | null;
  challenge: IncomingChallenge | null;
  queue: (gameKey: GameKey, vsAi?: boolean) => Promise<{ ok: boolean; error?: string; matchId?: string }>;
  cancelQueue: () => void;
  move: (move: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  leave: () => void;
  respondChallenge: (challengeId: string, accept: boolean) => void;
  sendChallenge: (gameKey: GameKey, toUserId: string) => Promise<void>;
  applyState: (matchId: string, state: Record<string, any>) => void;
}

export const useGamesStore = create<GamesState>((set, get) => ({
  match: null,
  searching: null,
  challenge: null,

  queue: async (gameKey, vsAi) => {
    set({ searching: { gameKey, position: 1 } });
    const res = await emitAck<any>('game:queue', { gameKey, vsAi }).catch((e) => ({ ok: false, error: e.message }));
    if (!res?.ok) set({ searching: null });
    return res ?? { ok: false };
  },
  cancelQueue: () => {
    set({ searching: null });
    getSocket()?.emit('game:cancel');
  },
  move: async (move) => {
    const match = get().match;
    if (!match) return { ok: false, error: 'no_match' };
    return emitAck<any>('game:move', { matchId: match.matchId, move }).catch((e) => ({ ok: false, error: e.message }));
  },
  leave: () => {
    const match = get().match;
    if (match) getSocket()?.emit('game:leave', { matchId: match.matchId });
    set({ match: null });
  },
  respondChallenge: (challengeId, accept) => {
    getSocket()?.emit('game:challenge:respond', { challengeId, accept });
    set({ challenge: null });
  },
  sendChallenge: async (gameKey, toUserId) => {
    await emitAck('game:challenge', { gameKey, toUserId }).catch(() => {});
  },
  applyState: (matchId, state) => {
    const m = get().match;
    if (!m || m.matchId !== matchId) return;
    set({ match: { ...m, state } });
  },
}));

type TFn = (k: string, v?: Record<string, unknown>) => string;

export function bindGameEvents(socket: any, t: TFn, navigate: (path: string) => void) {
  socket.on('game:queue', (p: { status: string; gameKey: GameKey; position?: number }) => {
    if (p.status === 'searching') useGamesStore.setState({ searching: { gameKey: p.gameKey, position: p.position ?? 1 } });
    if (p.status === 'cancelled' && useGamesStore.getState().searching?.gameKey === p.gameKey) useGamesStore.setState({ searching: null });
  });
  socket.on('game:matched', (p: any) => {
    useGamesStore.setState({
      searching: null,
      match: { matchId: p.matchId, gameKey: p.gameKey, youAre: p.youAre, opponent: p.opponent, vsAi: p.vsAi, state: p.state, status: 'playing' },
    });
    navigate(`/app/games/${p.gameKey}`);
  });
  socket.on('game:state', (p: { matchId: string; state: Record<string, any> }) => useGamesStore.getState().applyState(p.matchId, p.state));
  socket.on('game:finished', (p: { matchId: string; winner: string | null; youWon: boolean; reason: string; state: Record<string, any> }) => {
    const m = useGamesStore.getState().match;
    if (!m || m.matchId !== p.matchId) return;
    useGamesStore.setState({ match: { ...m, status: 'finished', winner: p.winner as GameMatch['winner'], youWon: p.youWon, reason: p.reason, state: p.state ?? m.state } });
  });
  socket.on('game:challenge:incoming', (p: IncomingChallenge) => {
    useGamesStore.setState({ challenge: p });
    useAppStore.getState().toast({
      kind: 'info',
      title: t('games.challengeIncoming', { name: p.from.nickname, game: t(`games.${p.gameKey}`) }),
      message: t('games.accept'),
      duration: 12000,
    });
  });
}
