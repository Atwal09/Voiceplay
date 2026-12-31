import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Bot, Swords, UserPlus, RotateCcw, LogOut, Heart, X as XIcon, Circle, Trophy, Sparkles, Lock, Users, Lightbulb, Flame } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageHeader, EmptyState, Chip } from '@/components/ui/Primitives';
import { Sheet } from '@/components/ui/Overlays';
import { Avatar } from '@/components/ui/Avatar';
import { getGameTheme } from '@/components/games/GameVisuals';
import { useConfig } from '@/hooks/useMe';
import { useGamesStore, type GameMatch, type GameKey } from '@/stores/games';
import { useAuthStore } from '@/stores/auth';
import { get } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { sfx } from '@/lib/audio';
import { cn } from '@/lib/utils';
import type { PublicUser } from '@/lib/types';

export function GameScreen() {
  const { key } = useParams<{ key: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { data: config } = useConfig();
  const match = useGamesStore((s) => s.match);
  const searching = useGamesStore((s) => s.searching);
  const queue = useGamesStore((s) => s.queue);
  const cancel = useGamesStore((s) => s.cancelQueue);
  const leave = useGamesStore((s) => s.leave);
  const [challengeOpen, setChallengeOpen] = useState(false);
  const { data: friends } = useQuery({ queryKey: ['friends'], queryFn: () => get<PublicUser[]>('/users/friends'), enabled: challengeOpen });
  const gameKey = (key ?? 'ttt') as GameKey;
  const info = config?.games.find((g) => g.key === gameKey);
  const activeMatch = match && match.gameKey === gameKey ? match : null;
  const theme = getGameTheme(gameKey);

  useSocketEvent('game:matched', () => sfx.success());
  useSocketEvent('game:finished', () => undefined);

  useEffect(() => {
    if (match && match.gameKey !== gameKey) navigate(`/app/games/${match.gameKey}`, { replace: true });
  }, [match, gameKey, navigate]);

  if (!info) return <EmptyState title={t('errors.notFound')} />;
  if (!info.active) return <ComingSoon info={info} onBack={() => navigate('/app/games')} />;

  return (
    <div
      className="absolute inset-0 flex flex-col overflow-hidden"
      style={{ background: theme.cardGradient }}
    >
      <div
        className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[140%] -translate-x-1/2 rounded-full opacity-35 blur-3xl"
        style={{ background: theme.ctaGradient }}
      />
      <PageHeader transparent title={info.name} onBack={() => { cancel(); leave(); navigate('/app/games'); }} />
      {activeMatch ? (
        <MatchView
          match={activeMatch}
          theme={theme}
          onRematch={() => { leave(); void queue(gameKey, match?.vsAi ?? true); }}
          onLeave={() => { leave(); navigate('/app/games'); }}
        />
      ) : searching && searching.gameKey === gameKey ? (
        <Searching info={info} theme={theme} position={searching.position} onCancel={() => cancel()} />
      ) : (
        <Lobby
          info={info}
          theme={theme}
          onVsAi={() => void queue(gameKey, true)}
          onQuick={() => void queue(gameKey, false)}
          onChallenge={() => setChallengeOpen(true)}
        />
      )}
      <ChallengeSheet open={challengeOpen} onClose={() => setChallengeOpen(false)} friends={friends ?? []} gameKey={gameKey} />
    </div>
  );
}

/* ------------------------------ lobby ------------------------------ */
function Lobby({
  info,
  theme,
  onVsAi,
  onQuick,
  onChallenge,
}: {
  info: GameInfoLike;
  theme: ReturnType<typeof getGameTheme>;
  onVsAi: () => void;
  onQuick: () => void;
  onChallenge: () => void;
}) {
  const { t } = useTranslation();
  const Icon = theme.icon;

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center px-5 pb-8 text-center">
      {/* 3D floating artwork hero */}
      <motion.div
        style={{ perspective: 1000 }}
        initial={{ opacity: 0, y: 20, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 180, damping: 20 }}
        className="w-full max-w-[330px]"
      >
        <motion.div
          animate={{
            y: [0, -8, 0],
            rotateX: [3, -2, 3],
            rotateY: [-4, 4, -4],
          }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformStyle: 'preserve-3d' }}
          className="relative overflow-hidden rounded-[28px] border-2 border-white/80 shadow-[0_26px_54px_-18px_rgba(48,30,18,0.42)]"
        >
          <img
            src={theme.image}
            alt={info.name}
            draggable={false}
            className="aspect-[16/10] w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0" style={{ background: theme.scrim }} />
          <span
            className="absolute end-3 top-3 inline-flex h-6 items-center gap-1 rounded-full bg-white/92 px-2.5 text-[10px] font-bold shadow-sm backdrop-blur-sm"
            style={{ color: theme.accent }}
          >
            {info.group === 'group' ? <Users className="h-3 w-3" /> : <Swords className="h-3 w-3" />}
            {info.group === 'group' ? t('games.group') : '1v1'}
          </span>
          <div className="absolute bottom-3 start-3 flex items-center gap-2.5 text-start">
            <span
              className="grid h-11 w-11 place-items-center rounded-2xl text-white shadow-lg ring-2 ring-white/50"
              style={{ background: theme.ctaGradient }}
            >
              <Icon className="h-5 w-5" strokeWidth={2.5} />
            </span>
            <div>
              <h2 className="text-[22px] font-black leading-none text-white drop-shadow">{info.name}</h2>
              <p className="mt-1 text-[11px] font-semibold text-white/85">{info.players > 0 ? `${info.players} playing` : t('games.ready', { defaultValue: 'Ready to play' })}</p>
            </div>
          </div>
        </motion.div>
      </motion.div>

      <p className="mt-5 max-w-[300px] text-[14px] font-medium leading-relaxed text-ink/75">{info.description}</p>

      <div className="mt-7 flex w-full max-w-[330px] flex-col gap-3">
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onQuick}
          className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-extrabold text-white shadow-[0_14px_28px_-10px_rgba(40,20,10,0.38)]"
          style={{ background: theme.ctaGradient }}
        >
          <Swords className="h-5 w-5" />
          {t('games.quickMatch')}
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onVsAi}
          className="flex h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-white/80 bg-white/85 text-[14px] font-bold shadow-card backdrop-blur-sm transition hover:bg-white"
          style={{ color: theme.accent }}
        >
          <Bot className="h-5 w-5" />
          {t('games.vsAi')}
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onChallenge}
          className="flex h-[48px] w-full items-center justify-center gap-2 rounded-2xl border bg-white/50 text-[14px] font-semibold text-ink/85 backdrop-blur-sm transition hover:bg-white/75"
          style={{ borderColor: `${theme.accent}33` }}
        >
          <UserPlus className="h-4.5 w-4.5" style={{ color: theme.accent }} />
          {t('games.vsFriend')}
        </motion.button>
      </div>
    </div>
  );
}

/* ----------------------------- searching ----------------------------- */
function Searching({
  info,
  theme,
  position,
  onCancel,
}: {
  info: GameInfoLike;
  theme: ReturnType<typeof getGameTheme>;
  position: number;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="relative grid h-48 w-48 place-items-center">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="absolute inset-0 rounded-full border-2"
            style={{ borderColor: theme.accent }}
            animate={{ scale: [0.55, 1.35], opacity: [0.65, 0] }}
            transition={{ duration: 2.1, repeat: Infinity, delay: i * 0.7 }}
          />
        ))}
        <motion.div
          animate={{ scale: [1, 1.07, 1], rotateZ: [-2, 2, -2] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="relative h-28 w-28 overflow-hidden rounded-[28px] border-4 border-white shadow-2xl"
        >
          <img src={theme.image} alt={info.name} className="h-full w-full object-cover" />
        </motion.div>
      </div>
      <p className="mt-6 text-[18px] font-black text-ink">{t('games.searching')}</p>
      <p className="mt-1 max-w-[280px] text-[13px] text-ink/70">{t('games.searchingHint')}</p>
      <span
        className="mt-3 rounded-full bg-white/80 px-3 py-1 text-[11px] font-bold shadow-sm tabular"
        style={{ color: theme.accent }}
      >
        #{position}
      </span>
      <Button variant="ghost" className="mt-5" onClick={onCancel}>{t('common.cancel')}</Button>
    </div>
  );
}

function ChallengeSheet({ open, onClose, friends, gameKey }: { open: boolean; onClose: () => void; friends: PublicUser[]; gameKey: GameKey }) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t('games.vsFriend')}>
      {friends.length === 0 ? <EmptyState title={t('common.nothingHere')} hint={t('messages.emptyHint')} /> : (
        <div className="flex flex-col gap-2">
          {friends.map((f) => (
            <div key={f.id} className="flex items-center gap-3 rounded-2xl border border-line bg-card px-3 py-2">
              <Avatar src={f.avatarUrl} name={f.nickname} size={40} online={f.isOnline} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-bold">{f.nickname}</p>
                <p className="text-[11px] text-muted">{f.isOnline ? t('common.online') : ''}</p>
              </div>
              <Button size="sm" variant="soft" disabled={!f.isOnline} onClick={() => { useGamesStore.getState().sendChallenge(gameKey, f.id); onClose(); }} icon={<Swords className="h-3.5 w-3.5" />}>{t('games.challenge')}</Button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}

function ComingSoon({ info, onBack }: { info: GameInfoLike; onBack: () => void }) {
  const { t } = useTranslation();
  const theme = getGameTheme(info.key);
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center px-6 text-center" style={{ background: theme.cardGradient }}>
      <div className="relative w-full max-w-[300px] overflow-hidden rounded-[28px] border-2 border-white/80 shadow-2xl">
        <img src={theme.image} alt={info.name} className="aspect-[16/10] w-full object-cover brightness-90 saturate-75" />
        <div className="absolute inset-0 grid place-items-center bg-black/35 backdrop-blur-[2px]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-4 py-1.5 text-[12px] font-black uppercase tracking-widest shadow-md" style={{ color: theme.accent }}>
            <Lock className="h-3.5 w-3.5" />
            {t('common.comingSoon')}
          </span>
        </div>
      </div>
      <h2 className="mt-5 text-[22px] font-black text-ink">{info.name}</h2>
      <p className="mt-1.5 max-w-[260px] text-[13px] leading-relaxed text-ink/70">{t('games.comingSoonDesc')}</p>
      <Button className="mt-6" onClick={onBack}>{t('common.back')}</Button>
    </div>
  );
}

/* ------------------------------ match ------------------------------ */
function MatchView({
  match,
  theme,
  onRematch,
  onLeave,
}: {
  match: GameMatch;
  theme: ReturnType<typeof getGameTheme>;
  onRematch: () => void;
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.user);
  const opponentName = match.vsAi ? t('games.robo') : match.opponent?.nickname ?? '…';
  const myTurn = useMemo(() => {
    const s = match.state;
    if (match.status !== 'playing') return false;
    if (match.gameKey === 'ttt' || match.gameKey === 'word') return s.turn === match.youAre;
    if (match.gameKey === 'rps') return !s.picks?.[match.youAre] && !s.revealed;
    if (match.gameKey === 'quiz') return !s.responses?.[match.youAre] && !s.lastResult;
    return false;
  }, [match]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {/* players VS strip */}
      <div className="mx-4 mt-1 flex items-center justify-between gap-2 rounded-2xl border border-white/80 bg-white/75 px-3 py-2.5 shadow-card backdrop-blur-md">
        <PlayerChip user={me} label={t('games.you')} youAre={match.youAre} active={myTurn} accent={theme.accent} />
        <motion.span
          animate={{ scale: [1, 1.12, 1] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-black text-white shadow-md"
          style={{ background: theme.ctaGradient }}
        >
          {t('games.vs')}
        </motion.span>
        <PlayerChip user={match.vsAi ? null : match.opponent} label={opponentName} youAre={match.youAre === 'a' ? 'b' : 'a'} active={!myTurn} ai={match.vsAi} accent={theme.accent} align="end" />
      </div>

      <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto px-4 py-3 no-scrollbar">
        {match.gameKey === 'ttt' && <TicTacToe match={match} theme={theme} />}
        {match.gameKey === 'rps' && <Rps match={match} theme={theme} />}
        {match.gameKey === 'quiz' && <Quiz match={match} theme={theme} />}
        {match.gameKey === 'word' && <WordGuess match={match} theme={theme} />}
      </div>

      <AnimatePresence>
        {match.status === 'finished' && <Result match={match} theme={theme} onRematch={onRematch} onLeave={onLeave} />}
      </AnimatePresence>
    </div>
  );
}

function PlayerChip({
  user,
  label,
  youAre,
  active,
  ai,
  accent,
  align = 'start',
}: {
  user: Pick<PublicUser, 'nickname' | 'avatarUrl'> | null;
  label: string;
  youAre: 'a' | 'b';
  active: boolean;
  ai?: boolean;
  accent: string;
  align?: 'start' | 'end';
}) {
  const { t } = useTranslation();
  return (
    <div className={cn('flex min-w-0 items-center gap-2', align === 'end' && 'flex-row-reverse text-end')}>
      <div className="relative shrink-0">
        {ai ? (
          <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-[#4361ee] to-[#2f8a83] shadow-sm">
            <Bot className="h-5 w-5 text-white" />
          </div>
        ) : (
          <Avatar src={user?.avatarUrl} name={label} size={40} />
        )}
        {active && (
          <span
            className="absolute -inset-0.5 rounded-full border-2 animate-pulse-ring"
            style={{ borderColor: accent }}
          />
        )}
      </div>
      <div className="min-w-0">
        <p className="max-w-[96px] truncate text-[13px] font-extrabold leading-tight text-ink">{label}</p>
        <p className="mt-0.5 flex items-center gap-1 text-[10px] font-bold" style={{ color: active ? accent : '#8a7f6e' }}>
          <span>{youAre === 'a' ? 'X' : 'O'}</span>
          {active && <span>· {t('games.yourTurn')}</span>}
        </p>
      </div>
    </div>
  );
}

/* ----------------------------- tic tac toe (3D board) ----------------------------- */
function TicTacToe({ match, theme }: { match: GameMatch; theme: ReturnType<typeof getGameTheme> }) {
  const { t } = useTranslation();
  const move = useGamesStore((s) => s.move);
  const board: (string | null)[] = match.state.board ?? Array(9).fill(null);
  const line: number[] | null = match.state.line ?? null;
  const myTurn = match.state.turn === match.youAre && match.status === 'playing';

  return (
    <div className="flex flex-col items-center gap-5">
      <motion.span
        key={myTurn ? 'mine' : 'theirs'}
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-full border border-white/80 bg-white/85 px-4 py-1.5 text-[13px] font-bold shadow-sm backdrop-blur-sm"
        style={{ color: myTurn ? theme.accent : '#6d6255' }}
      >
        {myTurn ? t('games.pickMove') : t('games.theirTurn', { name: match.vsAi ? t('games.robo') : match.opponent?.nickname })}
      </motion.span>

      {/* 3D tilted game board */}
      <div style={{ perspective: 950 }}>
        <motion.div
          initial={{ rotateX: 28, scale: 0.9, opacity: 0 }}
          animate={{ rotateX: 12, scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 180, damping: 18 }}
          style={{ transformStyle: 'preserve-3d' }}
          className="grid grid-cols-3 gap-3 rounded-[30px] border-2 border-white/80 bg-gradient-to-br from-[#fffaf5] to-[#f4e2d3] p-4 shadow-[0_26px_42px_-16px_rgba(78,34,18,0.34),inset_0_2px_0_rgba(255,255,255,0.9)]"
        >
          {board.map((cell, i) => {
            const win = line?.includes(i);
            return (
              <motion.button
                key={i}
                type="button"
                whileHover={myTurn && !cell ? { translateZ: 8, scale: 1.03 } : undefined}
                whileTap={myTurn && !cell ? { scale: 0.92, translateY: 2 } : undefined}
                onClick={() => myTurn && !cell && void move({ index: i })}
                className={cn(
                  'relative grid h-[84px] w-[84px] place-items-center rounded-[20px] border-2 transition-all',
                  win
                    ? 'border-success bg-gradient-to-br from-[#e6fff4] to-[#bdf5dc] shadow-[0_8px_20px_-6px_rgba(63,155,114,0.55)]'
                    : cell
                    ? 'border-white bg-gradient-to-br from-white to-[#f6efe7] shadow-[0_6px_0_#e2d2c3,0_12px_20px_-10px_rgba(70,40,20,0.22)]'
                    : 'border-white/70 bg-white/70 shadow-[inset_0_3px_8px_rgba(120,74,48,0.12)] hover:bg-white',
                )}
              >
                <AnimatePresence mode="wait">
                  {cell && (
                    <motion.span
                      key={cell}
                      initial={{ scale: 0, rotateY: 180, rotateZ: -30 }}
                      animate={win ? { scale: [1, 1.15, 1], rotateY: 0, rotateZ: 0 } : { scale: 1, rotateY: 0, rotateZ: 0 }}
                      transition={win ? { duration: 0.9, repeat: Infinity } : { type: 'spring', stiffness: 320, damping: 16 }}
                      className={cn(
                        'drop-shadow-[0_6px_8px_rgba(0,0,0,0.18)]',
                        cell === 'X' ? 'text-[#e85d4a]' : 'text-[#159a8c]',
                      )}
                    >
                      {cell === 'X' ? <XIcon className="h-12 w-12" strokeWidth={3.4} /> : <Circle className="h-11 w-11" strokeWidth={3.4} />}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            );
          })}
        </motion.div>
      </div>
    </div>
  );
}

/* --------------------------------- rps (3D flip reveal) --------------------------------- */
const WEAPONS: Array<{ key: 'rock' | 'paper' | 'scissors'; icon: string; grad: string }> = [
  { key: 'rock', icon: '✊', grad: 'linear-gradient(135deg, #f25f6e 0%, #c93756 100%)' },
  { key: 'paper', icon: '✋', grad: 'linear-gradient(135deg, #3fd0c9 0%, #1d8a99 100%)' },
  { key: 'scissors', icon: '✌️', grad: 'linear-gradient(135deg, #ffc845 0%, #e58e26 100%)' },
];

function Rps({ match, theme }: { match: GameMatch; theme: ReturnType<typeof getGameTheme> }) {
  const { t } = useTranslation();
  const move = useGamesStore((s) => s.move);
  const s = match.state;
  const mine = s.picks?.[match.youAre];
  const theirs = s.revealed ? s.picks?.[match.youAre === 'a' ? 'b' : 'a'] : null;
  const canPick = match.status === 'playing' && !mine && !s.revealed;
  const score = s.score ?? { a: 0, b: 0 };

  return (
    <div className="flex w-full max-w-[360px] flex-col items-center gap-5">
      {/* Scoreboard pill */}
      <div className="flex items-center gap-5 rounded-full border border-white/80 bg-white/85 px-6 py-2 shadow-card backdrop-blur-sm">
        <span className="text-[24px] font-black tabular text-[#9b4de0]">{score[match.youAre]}</span>
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted">{t('games.round', { n: s.round ?? 1 })}</span>
        <span className="text-[24px] font-black tabular text-[#d9469f]">{score[match.youAre === 'a' ? 'b' : 'a']}</span>
      </div>

      {/* 3D battle arena */}
      <div className="flex w-full items-center justify-around py-2" style={{ perspective: 900 }}>
        <HandPick3D pick={mine} revealed={!!s.revealed || !!mine} label={t('games.you')} />
        <Flame className="h-7 w-7 opacity-60" style={{ color: theme.accent }} />
        <HandPick3D pick={theirs ?? null} revealed={!!s.revealed} label={match.vsAi ? t('games.robo') : match.opponent?.nickname ?? ''} hidden={!s.revealed} />
      </div>

      <AnimatePresence mode="wait">
        {s.revealed && (
          <motion.span
            key={s.round}
            initial={{ scale: 0.5, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            className={cn(
              'rounded-full px-5 py-1.5 text-[16px] font-black shadow-md',
              s.winner === match.youAre ? 'bg-success text-white' : s.winner === 'draw' ? 'bg-white text-ink' : 'bg-danger text-white',
            )}
          >
            {s.winner === 'draw' ? t('games.roundDraw') : s.winner === match.youAre ? t('games.roundWin') : t('games.roundLose')}
          </motion.span>
        )}
      </AnimatePresence>

      <p className="text-[13px] font-semibold text-ink/75">
        {canPick ? t('games.pickWeapon') : t('games.waitingPick', { name: match.vsAi ? t('games.robo') : match.opponent?.nickname })}
      </p>

      {/* 3D tactile weapon cards */}
      <div className="grid w-full grid-cols-3 gap-3">
        {WEAPONS.map((w) => {
          const selected = mine === w.key;
          return (
            <motion.button
              key={w.key}
              type="button"
              whileHover={canPick ? { y: -6, scale: 1.04 } : undefined}
              whileTap={canPick ? { scale: 0.92, y: 2 } : undefined}
              disabled={!canPick}
              onClick={() => void move({ pick: w.key })}
              className={cn(
                'flex flex-col items-center gap-1.5 rounded-[22px] border-2 p-3 text-white shadow-[0_12px_22px_-10px_rgba(40,16,66,0.4)] transition',
                selected ? 'border-white ring-4 ring-white/60' : 'border-white/50',
                !canPick && !selected && 'opacity-45',
              )}
              style={{ background: w.grad }}
            >
              <span className="text-[36px] leading-none drop-shadow">{w.icon}</span>
              <span className="text-[11px] font-extrabold">{t(`games.${w.key}`)}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

function HandPick3D({ pick, revealed, label, hidden }: { pick: string | null | undefined; revealed: boolean; label: string; hidden?: boolean }) {
  const weapon = WEAPONS.find((w) => w.key === pick);
  return (
    <div className="flex flex-col items-center gap-2">
      <motion.div
        animate={
          revealed && pick
            ? { rotateY: [180, 0], scale: [0.85, 1.15, 1] }
            : { y: [0, -8, 0], rotateZ: [-4, 4, -4] }
        }
        transition={revealed && pick ? { duration: 0.55, ease: [0.22, 1, 0.36, 1] } : { duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        className="grid h-28 w-28 place-items-center rounded-[28px] border-2 border-white/80 text-[52px] shadow-[0_20px_34px_-14px_rgba(42,18,74,0.38)]"
        style={{
          background: !hidden && weapon ? weapon.grad : 'linear-gradient(135deg, #ffffff 0%, #ede6f8 100%)',
          transformStyle: 'preserve-3d',
        }}
      >
        <span className="drop-shadow-md">{hidden ? '❓' : weapon?.icon ?? '✊'}</span>
      </motion.div>
      <span className="max-w-[100px] truncate text-[12px] font-bold text-ink/80">{label}</span>
    </div>
  );
}

/* -------------------------------- quiz (3D card deck) -------------------------------- */
function Quiz({ match, theme }: { match: GameMatch; theme: ReturnType<typeof getGameTheme> }) {
  const { t } = useTranslation();
  const move = useGamesStore((s) => s.move);
  const s = match.state;
  const q = s.questions?.[s.index ?? 0];
  const myAnswer = s.responses?.[match.youAre];
  const last = s.lastResult;
  const scores = s.scores ?? { a: 0, b: 0 };
  const [startedAt, setStartedAt] = useState(Date.now());
  useEffect(() => setStartedAt(Date.now()), [s.index]);
  const [flash, setFlash] = useState<{ key: number; mine: { correct: boolean; points: number }; theirs: number } | null>(null);
  useEffect(() => {
    if (!last) return;
    setFlash({ key: s.index ?? 0, mine: last[match.youAre], theirs: last[match.youAre === 'a' ? 'b' : 'a'].points });
    const timer = setTimeout(() => setFlash(null), 2000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.index, last]);

  useEffect(() => {
    if (s.lastResult) sfx.pop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.lastResult]);

  if (!q) return null;
  return (
    <div className="flex w-full max-w-[380px] flex-col items-center gap-4" style={{ perspective: 1000 }}>
      <div className="flex w-full items-center justify-between">
        <Chip color={theme.accent}>{t('games.question', { n: (s.index ?? 0) + 1, total: s.questions.length })}</Chip>
        <span className="rounded-full bg-white/85 px-3 py-1 text-[13px] font-black shadow-sm tabular">
          <span style={{ color: theme.accent }}>{scores[match.youAre]}</span>
          <span className="mx-1.5 text-muted">·</span>
          <span className="text-aqua">{scores[match.youAre === 'a' ? 'b' : 'a']}</span>
        </span>
      </div>
      <div className="w-full">
        <TimerBar key={s.index} seconds={15} />
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={s.index ?? 0}
          initial={{ opacity: 0, rotateY: 25, x: 40 }}
          animate={{ opacity: 1, rotateY: 0, x: 0 }}
          exit={{ opacity: 0, rotateY: -25, x: -40 }}
          transition={{ type: 'spring', stiffness: 220, damping: 22 }}
          className="w-full"
        >
          <div className="rounded-[26px] border-2 border-white/85 bg-white/92 p-5 shadow-[0_22px_40px_-18px_rgba(24,42,102,0.3)] backdrop-blur-sm">
            <p className="text-center text-[17px] font-extrabold leading-snug text-ink">{q.question}</p>
            <div className="mt-4 grid grid-cols-1 gap-2.5">
              {q.options.map((opt: string, i: number) => {
                const mine = myAnswer?.index === i;
                return (
                  <motion.button
                    key={i}
                    type="button"
                    whileTap={!myAnswer && match.status === 'playing' ? { scale: 0.97, y: 2 } : undefined}
                    disabled={!!myAnswer || match.status !== 'playing'}
                    onClick={() => void move({ index: i, ms: Date.now() - startedAt })}
                    className={cn(
                      'flex items-center gap-3 rounded-2xl border-2 px-3.5 py-3 text-start text-[14px] font-bold transition shadow-[0_4px_0_rgba(0,0,0,0.06)]',
                      mine ? 'border-transparent text-white shadow-md' : 'border-line/80 bg-night/50 text-ink hover:bg-white',
                    )}
                    style={mine ? { background: theme.ctaGradient } : undefined}
                  >
                    <span
                      className={cn(
                        'grid h-8 w-8 shrink-0 place-items-center rounded-xl text-[12px] font-black',
                        mine ? 'bg-white/25 text-white' : 'bg-white text-ink shadow-sm',
                      )}
                    >
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className="flex-1">{opt}</span>
                    {mine && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>✓</motion.span>}
                  </motion.button>
                );
              })}
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
      <AnimatePresence>
        {flash && (
          <motion.div key={flash.key} initial={{ y: 12, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="flex gap-2">
            <span className={cn('rounded-full px-4 py-1 text-[12px] font-extrabold text-white shadow-sm', flash.mine.correct ? 'bg-success' : 'bg-danger')}>
              {flash.mine.correct ? t('games.correct') : t('games.wrong')} +{flash.mine.points}
            </span>
            <span className="rounded-full bg-white/85 px-3 py-1 text-[12px] font-bold text-muted shadow-sm">+{flash.theirs}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TimerBar({ seconds }: { seconds: number }) {
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/60 shadow-inner">
      <motion.div
        key={seconds}
        className="h-full rounded-full bg-gradient-to-r from-[#0ea5c6] via-[#f59e0b] to-[#ef4444]"
        initial={{ width: '100%' }}
        animate={{ width: '0%' }}
        transition={{ duration: seconds, ease: 'linear' }}
      />
    </div>
  );
}

/* -------------------------------- word (3D flip tiles) -------------------------------- */
const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
function WordGuess({ match, theme }: { match: GameMatch; theme: ReturnType<typeof getGameTheme> }) {
  const { t } = useTranslation();
  const move = useGamesStore((s) => s.move);
  const s = match.state;
  const length: number = s.length ?? 0;
  const revealed: string[] = s.revealed ?? [];
  const wrong: string[] = s.wrong ?? [];
  const guessed: string[] = s.guessed ?? [];
  const myTurn = s.turn === match.youAre && match.status === 'playing';
  const word: string = s.word ?? '';
  const display = word ? word.split('') : Array.from({ length }, () => null);
  const last = s.lastMove;

  return (
    <div className="flex w-full max-w-[390px] flex-col items-center gap-3.5" style={{ perspective: 900 }}>
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1 text-[13px] font-black text-danger shadow-sm">
          <Heart className="h-4 w-4 fill-danger" /> {s.lives}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/85 px-3 py-1 text-[11px] font-bold shadow-sm" style={{ color: theme.accent }}>
          <Lightbulb className="h-3.5 w-3.5" /> {t('games.hint')}
        </span>
      </div>

      <p className="rounded-2xl border-2 border-white/80 bg-white/90 px-4 py-2.5 text-center text-[14px] font-bold text-ink shadow-card">
        {s.hint}
      </p>

      {/* 3D letter tiles */}
      <div className="flex flex-wrap justify-center gap-2 py-1">
        {display.map((ch, i) => {
          const shown = ch === ' ' ? false : revealed.includes(ch ?? '') || !!s.winner;
          return (
            <motion.div
              key={`${i}-${shown}`}
              initial={shown ? { rotateX: 90, scale: 0.85 } : false}
              animate={{ rotateX: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 18 }}
              className={cn(
                'grid h-12 w-10 place-items-center rounded-xl border-2 text-[20px] font-black uppercase shadow-sm',
                ch === ' '
                  ? 'border-transparent shadow-none'
                  : shown
                  ? 'border-white text-white shadow-[0_6px_0_rgba(14,116,96,0.35)]'
                  : 'border-white/80 bg-white/75 text-muted shadow-[0_5px_0_rgba(18,74,64,0.12)]',
              )}
              style={shown ? { background: theme.ctaGradient } : undefined}
            >
              {ch === ' ' ? '' : shown ? ch : ''}
            </motion.div>
          );
        })}
      </div>

      <AnimatePresence>
        {last && (
          <motion.span
            key={`${last.letter}-${guessed.length}`}
            initial={{ y: 8, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className={cn('rounded-full px-3.5 py-1 text-[12px] font-extrabold text-white shadow-sm', last.hit ? 'bg-success' : 'bg-danger')}
          >
            {last.player === match.youAre ? t('games.you') : match.vsAi ? t('games.robo') : match.opponent?.nickname}: {last.letter.toUpperCase()} {last.hit ? '✓' : '✗'}
          </motion.span>
        )}
      </AnimatePresence>

      <p className="text-[12px] font-bold text-ink/75">
        {myTurn ? t('games.guessLetter') : t('games.theirTurn', { name: match.vsAi ? t('games.robo') : match.opponent?.nickname })}
      </p>

      {/* Tactile 3D keyboard */}
      <div className="flex w-full flex-col items-center gap-1.5">
        {ROWS.map((row, r) => (
          <div key={r} className="flex gap-1" style={{ marginInlineStart: r === 1 ? 8 : r === 2 ? 16 : 0 }}>
            {row.split('').map((ch) => {
              const used = guessed.includes(ch.toLowerCase());
              const isWrong = wrong.includes(ch.toLowerCase());
              return (
                <motion.button
                  key={ch}
                  type="button"
                  whileTap={myTurn && !used ? { scale: 0.88, y: 2 } : undefined}
                  disabled={!myTurn || used}
                  onClick={() => void move({ letter: ch.toLowerCase() })}
                  className={cn(
                    'grid h-10 w-[30px] place-items-center rounded-lg border text-[12px] font-extrabold transition',
                    isWrong
                      ? 'border-transparent bg-white/35 text-muted/40'
                      : used
                      ? 'border-success/60 bg-success text-white shadow-sm'
                      : 'border-white/80 bg-white/95 text-ink shadow-[0_3px_0_rgba(18,74,64,0.16)]',
                    !myTurn && !used && 'opacity-65',
                  )}
                >
                  {ch}
                </motion.button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------- result overlay ------------------------------- */
function Result({
  match,
  theme,
  onRematch,
  onLeave,
}: {
  match: GameMatch;
  theme: ReturnType<typeof getGameTheme>;
  onRematch: () => void;
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const win = match.youWon;
  const draw = match.winner === 'draw';
  const title = draw ? t('games.draw') : win ? t('games.youWin') : t('games.youLose');

  useEffect(() => {
    if (win) sfx.levelUp();
    else if (!draw) sfx.error();
  }, [win, draw]);

  return (
    <motion.div
      className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/35 px-6 backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <motion.div
        initial={{ scale: 0.78, opacity: 0, rotateX: 20 }}
        animate={{ scale: 1, opacity: 1, rotateX: 0 }}
        transition={{ type: 'spring', stiffness: 240, damping: 18 }}
        className="relative flex w-full max-w-[330px] flex-col items-center overflow-hidden rounded-[30px] border-2 border-white/85 p-6 text-center shadow-2xl"
        style={{ background: theme.cardGradient }}
      >
        <motion.div
          animate={win ? { y: [0, -8, 0], rotate: [0, -6, 6, 0] } : {}}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="grid h-20 w-20 place-items-center rounded-[24px] text-white shadow-xl ring-4 ring-white/60"
          style={{ background: win ? 'linear-gradient(135deg, #ffd166 0%, #f59e0b 100%)' : draw ? theme.ctaGradient : 'linear-gradient(135deg, #94a3b8 0%, #64748b 100%)' }}
        >
          {win ? <Trophy className="h-10 w-10" /> : draw ? <Sparkles className="h-10 w-10" /> : <RotateCcw className="h-9 w-9" />}
        </motion.div>

        <h2 className="mt-4 text-[30px] font-black leading-tight text-ink">{title}</h2>

        <span
          className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/85 px-3.5 py-1 text-[12px] font-extrabold shadow-sm"
          style={{ color: theme.accent }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {t('games.xpEarned', { n: win ? 45 : draw ? 20 : 15 })}
        </span>

        {match.reason === 'forfeit' || match.reason === 'disconnect' ? (
          <p className="mt-2 text-[12px] font-medium text-ink/70">{t('games.opponentLeft')}</p>
        ) : null}

        <div className="mt-6 flex w-full flex-col gap-2.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onRematch}
            className="flex h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-[14px] font-extrabold text-white shadow-md"
            style={{ background: theme.ctaGradient }}
          >
            <RotateCcw className="h-4.5 w-4.5" />
            {t('games.rematch')}
          </motion.button>
          <Button size="lg" full variant="ghost" onClick={onLeave} icon={<LogOut className="h-4 w-4" />}>
            {t('games.leave')}
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
}

type GameInfoLike = { key: string; name: string; description: string; icon: string; color: string; group: string; active: boolean; players: number };
export default GameScreen;
