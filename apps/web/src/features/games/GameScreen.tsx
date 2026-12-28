import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Bot, Swords, UserPlus, RotateCcw, LogOut, Heart, X as XIcon, Circle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageHeader, EmptyState, Chip } from '@/components/ui/Primitives';
import { GameArt } from '@/components/art/Artwork';
import { Sheet } from '@/components/ui/Overlays';
import { Avatar } from '@/components/ui/Avatar';
import { CharacterPortrait } from '@/components/three/character/AnimatedCharacter';
import { useConfig } from '@/hooks/useMe';
import { useGamesStore, type GameMatch, type GameKey } from '@/stores/games';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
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

  useSocketEvent('game:matched', () => sfx.success());
  useSocketEvent('game:finished', () => undefined);

  useEffect(() => {
    if (match && match.gameKey !== gameKey) navigate(`/app/games/${match.gameKey}`, { replace: true });
  }, [match, gameKey, navigate]);

  if (!info) return <EmptyState title={t('errors.notFound')} />;
  if (!info.active) return <ComingSoon info={info} onBack={() => navigate('/app/games')} />;

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden" style={{ background: `radial-gradient(60% 40% at 50% 0%, ${info.color}33, transparent 70%), #100D1B` }}>
      <PageHeader transparent title={info.name} onBack={() => { cancel(); leave(); navigate('/app/games'); }} />
      {activeMatch ? (
        <MatchView match={activeMatch} onRematch={() => { leave(); void queue(gameKey, match?.vsAi ?? true); }} onLeave={() => { leave(); navigate('/app/games'); }} />
      ) : searching && searching.gameKey === gameKey ? (
        <Searching info={info} position={searching.position} onCancel={() => cancel()} />
      ) : (
        <Lobby info={info} onVsAi={() => void queue(gameKey, true)} onQuick={() => void queue(gameKey, false)} onChallenge={() => setChallengeOpen(true)} />
      )}
      <ChallengeSheet open={challengeOpen} onClose={() => setChallengeOpen(false)} friends={friends ?? []} gameKey={gameKey} />
    </div>
  );
}

/* ------------------------------ lobby ------------------------------ */
function Lobby({ info, onVsAi, onQuick, onChallenge }: { info: GameInfoLike; onVsAi: () => void; onQuick: () => void; onChallenge: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <motion.div animate={{ y: [0, -10, 0], rotate: [0, -4, 4, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}>
        <GameArt icon={info.icon} color={info.color} size={160} />
      </motion.div>
      <h2 className="mt-6 text-[26px] font-black">{info.name}</h2>
      <p className="mt-1 max-w-[280px] text-[14px] leading-relaxed text-muted">{info.description}</p>
      <div className="mt-8 flex w-full max-w-[320px] flex-col gap-3">
        <Button size="lg" full onClick={onQuick} icon={<Swords className="h-5 w-5" />}>{t('games.quickMatch')}</Button>
        <Button size="lg" full variant="secondary" onClick={onVsAi} icon={<Bot className="h-5 w-5" />}>{t('games.vsAi')}</Button>
        <Button size="lg" full variant="outline" onClick={onChallenge} icon={<UserPlus className="h-5 w-5" />}>{t('games.vsFriend')}</Button>
      </div>
    </div>
  );
}

function Searching({ info, position, onCancel }: { info: GameInfoLike; position: number; onCancel: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="relative h-40 w-40">
        {[0, 1, 2].map((i) => (
          <motion.span key={i} className="absolute inset-0 rounded-full border-2" style={{ borderColor: `${info.color}99` }} animate={{ scale: [0.6, 1.4], opacity: [0.8, 0] }} transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.6 }} />
        ))}
        <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 1.2, repeat: Infinity }} className="absolute inset-8 overflow-hidden rounded-3xl">
          <GameArt icon={info.icon} color={info.color} size={80} />
        </motion.div>
      </div>
      <p className="mt-6 text-[16px] font-bold">{t('games.searching')}</p>
      <p className="mt-1 max-w-[280px] text-[13px] text-muted">{t('games.searchingHint')}</p>
      <Button variant="ghost" className="mt-6" onClick={onCancel}>{t('common.cancel')}</Button>
      <span className="text-[11px] text-muted">#{position}</span>
    </div>
  );
}

function ChallengeSheet({ open, onClose, friends, gameKey }: { open: boolean; onClose: () => void; friends: PublicUser[]; gameKey: GameKey }) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t('games.vsFriend')}>
      {friends.length === 0 ? <EmptyState title={t('common.nothingHere')} hint={t('messages.emptyHint')} /> : (
        <div className="flex flex-col gap-1">
          {friends.map((f) => (
            <div key={f.id} className="flex items-center gap-3 py-1.5">
              <Avatar src={f.avatarUrl} name={f.nickname} size={38} online={f.isOnline} />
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
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="relative">
        <GameArt icon={info.icon} color={info.color} size={150} />
        <span className="absolute inset-0 grid place-items-center rounded-[26px] bg-midnight/60 backdrop-blur-sm text-[13px] font-black uppercase tracking-widest text-gold">{t('common.comingSoon')}</span>
      </div>
      <p className="mt-5 max-w-[260px] text-[13px] leading-relaxed text-muted">{t('games.comingSoonDesc')}</p>
      <Button className="mt-6" onClick={onBack}>{t('common.back')}</Button>
    </div>
  );
}

/* ------------------------------ match ------------------------------ */
function MatchView({ match, onRematch, onLeave }: { match: GameMatch; onRematch: () => void; onLeave: () => void }) {
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.user);
  const reduce = useAppStore((s) => s.reducedMotion);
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
    <div className="flex min-h-0 flex-1 flex-col">
      {/* players */}
      <div className="flex items-center justify-between px-4 py-2">
        <PlayerChip user={me} label={t('games.you')} youAre={match.youAre} active={myTurn} />
        <motion.span animate={{ scale: [1, 1.1, 1] }} transition={{ duration: 2, repeat: Infinity }} className="text-[14px] font-black text-gradient-brand">{t('games.vs')}</motion.span>
        <PlayerChip user={match.vsAi ? null : match.opponent} label={opponentName} youAre={match.youAre === 'a' ? 'b' : 'a'} active={!myTurn} ai={match.vsAi} />
      </div>
      <div className="grid min-h-0 flex-1 place-items-center px-4 pb-2">
        {match.gameKey === 'ttt' && <TicTacToe match={match} />}
        {match.gameKey === 'rps' && <Rps match={match} />}
        {match.gameKey === 'quiz' && <Quiz match={match} />}
        {match.gameKey === 'word' && <WordGuess match={match} />}
      </div>
      <AnimatePresence>
        {match.status === 'finished' && <Result match={match} onRematch={onRematch} onLeave={onLeave} reduce={reduce} />}
      </AnimatePresence>
    </div>
  );
}

function PlayerChip({ user, label, youAre, active, ai }: { user: Pick<PublicUser, 'nickname' | 'avatarUrl'> | null; label: string; youAre: 'a' | 'b'; active: boolean; ai?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2">
      <div className="relative">
        {ai ? (
          <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-[#5269D9] to-[#27D8E8] text-[18px]"><Bot className="h-5 w-5 text-white" /></div>
        ) : (
          <Avatar src={user?.avatarUrl} name={label} size={40} />
        )}
        {active && <span className="absolute inset-0 rounded-full border-2 border-success animate-pulse-ring" />}
      </div>
      <div>
        <p className="max-w-[110px] truncate text-[13px] font-bold">{label}</p>
        <p className="text-[10px] text-muted">{youAre === 'a' ? 'X' : 'O'} · {active ? t('games.yourTurn') : ''}</p>
      </div>
    </div>
  );
}

/* ----------------------------- tic tac toe ----------------------------- */
function TicTacToe({ match }: { match: GameMatch }) {
  const { t } = useTranslation();
  const move = useGamesStore((s) => s.move);
  const board: (string | null)[] = match.state.board ?? Array(9).fill(null);
  const line: number[] | null = match.state.line ?? null;
  const myTurn = match.state.turn === match.youAre && match.status === 'playing';
  return (
    <div className="flex flex-col items-center gap-4">
      <p className="text-[14px] font-semibold text-muted">{myTurn ? t('games.pickMove') : t('games.theirTurn', { name: match.vsAi ? t('games.robo') : match.opponent?.nickname })}</p>
      <div className="grid grid-cols-3 gap-2.5 rounded-[28px] border border-white/8 bg-card/70 p-3 shadow-card">
        {board.map((cell, i) => {
          const win = line?.includes(i);
          return (
            <motion.button
              key={i}
              whileTap={myTurn && !cell ? { scale: 0.92 } : {}}
              onClick={() => myTurn && !cell && void move({ index: i })}
              className={cn('grid h-[84px] w-[84px] place-items-center rounded-2xl border text-[44px] font-black transition', win ? 'border-success bg-success/15' : cell ? 'bg-night/70 border-line' : 'border-white/10 bg-night/40 hover:bg-white/6')}
            >
              <AnimatePresence mode="wait">
                {cell && (
                  <motion.span key={cell} initial={{ scale: 0, rotate: -60 }} animate={{ scale: 1, rotate: 0 }} className={cell === 'X' ? 'text-violet' : 'text-aqua'}>
                    {cell === 'X' ? <XIcon className="h-12 w-12" strokeWidth={3} /> : <Circle className="h-12 w-12" strokeWidth={3} />}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

/* --------------------------------- rps --------------------------------- */
const WEAPONS: Array<{ key: 'rock' | 'paper' | 'scissors'; icon: string }> = [{ key: 'rock', icon: '🪨' }, { key: 'paper', icon: '📄' }, { key: 'scissors', icon: '✂️' }];
function Rps({ match }: { match: GameMatch }) {
  const { t } = useTranslation();
  const move = useGamesStore((s) => s.move);
  const s = match.state;
  const mine = s.picks?.[match.youAre];
  const theirs = s.revealed ? s.picks?.[match.youAre === 'a' ? 'b' : 'a'] : null;
  const canPick = match.status === 'playing' && !mine && !s.revealed;
  const score = s.score ?? { a: 0, b: 0 };
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <div className="flex items-center gap-6 text-[20px] font-black tabular">
        <span className={match.youAre === 'a' ? 'text-violet' : 'text-aqua'}>{score[match.youAre]}</span>
        <span className="text-[12px] font-semibold text-muted">{t('games.score')} · {t('games.round', { n: s.round ?? 1 })}</span>
        <span className={match.youAre === 'a' ? 'text-aqua' : 'text-violet'}>{score[match.youAre === 'a' ? 'b' : 'a']}</span>
      </div>
      <div className="flex w-full items-center justify-around">
        <HandPick pick={mine} revealed label={t('games.you')} />
        <HandPick pick={theirs ?? null} revealed={!!s.revealed} label={match.vsAi ? t('games.robo') : match.opponent?.nickname ?? ''} hidden={canPick} />
      </div>
      <AnimatePresence>
        {s.revealed && (
          <motion.p key={s.round} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={cn('text-[18px] font-black', s.winner === match.youAre ? 'text-success' : s.winner === 'draw' ? 'text-muted' : 'text-danger')}>
            {s.winner === 'draw' ? t('games.roundDraw') : s.winner === match.youAre ? t('games.roundWin') : t('games.roundLose')}
          </motion.p>
        )}
      </AnimatePresence>
      <p className="text-[13px] text-muted">{canPick ? t('games.pickWeapon') : t('games.waitingPick', { name: match.vsAi ? t('games.robo') : match.opponent?.nickname })}</p>
      <div className="flex gap-3">
        {WEAPONS.map((w) => (
          <motion.button key={w.key} whileTap={canPick ? { scale: 0.9 } : {}} disabled={!canPick} onClick={() => void move({ pick: w.key })} className={cn('grid h-20 w-20 place-items-center rounded-3xl border border-white/8 bg-card text-[40px] shadow-card transition', canPick ? 'hover:border-brand/60 active:bg-brand/20' : 'opacity-50')}>
            {w.icon}
          </motion.button>
        ))}
      </div>
      <div className="flex gap-1 text-[11px] text-muted">
        {WEAPONS.map((w) => <span key={w.key} className="px-1">{t(`games.${w.key}`)}</span>)}
      </div>
    </div>
  );
}

function HandPick({ pick, revealed, label, hidden }: { pick: string | null | undefined; revealed: boolean; label: string; hidden?: boolean }) {
  const icon = pick ? WEAPONS.find((w) => w.key === pick)?.icon ?? '✊' : '✊';
  return (
    <div className="flex flex-col items-center gap-1">
      <motion.div animate={revealed && pick ? { scale: [1, 1.25, 1], rotate: [0, -12, 12, 0] } : { y: [0, -6, 0] }} transition={{ duration: revealed ? 0.6 : 1.2, repeat: revealed && pick ? 0 : Infinity }} className="grid h-24 w-24 place-items-center rounded-3xl border border-white/10 bg-night/70 text-[54px]">
        {hidden ? '❓' : icon}
      </motion.div>
      <span className="max-w-[100px] truncate text-[12px] font-semibold text-muted">{label}</span>
    </div>
  );
}

/* -------------------------------- quiz -------------------------------- */
function Quiz({ match }: { match: GameMatch }) {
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
    const t = setTimeout(() => setFlash(null), 2000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.index, last]);

  useEffect(() => {
    if (s.lastResult) sfx.pop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.lastResult]);

  if (!q) return null;
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className="flex w-full items-center justify-between">
        <Chip color="#B66AFF">{t('games.question', { n: (s.index ?? 0) + 1, total: s.questions.length })}</Chip>
        <span className="text-[14px] font-black tabular"><span className="text-violet">{scores[match.youAre]}</span> <span className="text-muted">·</span> <span className="text-aqua">{scores[match.youAre === 'a' ? 'b' : 'a']}</span></span>
      </div>
      <div className="w-full">
        <TimerBar key={s.index} seconds={15} />
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={s.index ?? 0} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="w-full">
          <div className="rounded-[22px] border border-white/8 bg-card p-5 shadow-card">
            <p className="text-center text-[17px] font-bold leading-snug">{q.question}</p>
            <div className="mt-4 grid grid-cols-1 gap-2">
              {q.options.map((opt: string, i: number) => {
                const mine = myAnswer?.index === i;
                return (
                  <motion.button key={i} whileTap={!myAnswer && match.status === 'playing' ? { scale: 0.97 } : {}} disabled={!!myAnswer || match.status !== 'playing'} onClick={() => void move({ index: i, ms: Date.now() - startedAt })} className={cn('flex items-center gap-3 rounded-2xl border px-4 py-3 text-start text-[14px] font-semibold transition', mine ? 'border-brand bg-brand/20' : 'border-line bg-night/60 hover:border-brand/50 hover:bg-brand/10')}>
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/8 text-[12px] font-bold">{String.fromCharCode(65 + i)}</span>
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
          <motion.div key={flash.key} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="flex gap-3">
            <span className={cn('rounded-full px-3 py-1 text-[12px] font-bold', flash.mine.correct ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger')}>{flash.mine.correct ? t('games.correct') : t('games.wrong')} +{flash.mine.points}</span>
            <span className="rounded-full bg-night/70 px-3 py-1 text-[12px] font-bold text-muted">+{flash.theirs}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TimerBar({ seconds }: { seconds: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-white/8">
      <motion.div key={seconds} className="h-full rounded-full bg-gradient-to-r from-aqua to-indigo" initial={{ width: '100%' }} animate={{ width: '0%' }} transition={{ duration: seconds, ease: 'linear' }} />
    </div>
  );
}

/* -------------------------------- word -------------------------------- */
const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
function WordGuess({ match }: { match: GameMatch }) {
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
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex items-center gap-4">
        <span className="flex items-center gap-1 text-[13px] font-bold text-danger"><Heart className="h-4 w-4 fill-danger" /> {s.lives}</span>
        <span className="text-[11px] text-muted">{t('games.hint')}</span>
      </div>
      <p className="rounded-2xl border border-line bg-card/80 px-4 py-2 text-center text-[14px] font-semibold">{s.hint}</p>
      <div className="flex flex-wrap justify-center gap-1.5">
        {display.map((ch, i) => (
          <motion.div key={i} className={cn('grid h-12 w-9 place-items-center rounded-lg border text-[20px] font-black uppercase', ch === ' ' ? 'border-transparent' : revealed.includes(ch ?? '') || s.winner ? 'border-success bg-success/15 text-success' : 'border-line bg-night/70')}>
            {ch === ' ' ? '' : revealed.includes(ch ?? '') || s.winner ? ch : ''}
          </motion.div>
        ))}
      </div>
      <AnimatePresence>
        {last && (
          <motion.p key={last.letter} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className={cn('text-[12px] font-bold', last.hit ? 'text-success' : 'text-danger')}>
            {last.player === match.youAre ? t('games.you') : match.vsAi ? t('games.robo') : match.opponent?.nickname}: {last.letter.toUpperCase()} {last.hit ? '✓' : '✗'}
          </motion.p>
        )}
      </AnimatePresence>
      <p className="text-[13px] font-semibold text-muted">{myTurn ? t('games.guessLetter') : t('games.theirTurn', { name: match.vsAi ? t('games.robo') : match.opponent?.nickname })}</p>
      <div className="flex w-full flex-col items-center gap-1.5">
        {ROWS.map((row, r) => (
          <div key={r} className="flex gap-1" style={{ marginInlineStart: r === 1 ? 10 : r === 2 ? 20 : 0 }}>
            {row.split('').map((ch) => {
              const used = guessed.includes(ch.toLowerCase());
              const isWrong = wrong.includes(ch.toLowerCase());
              return (
                <motion.button key={ch} whileTap={myTurn && !used ? { scale: 0.85 } : {}} disabled={!myTurn || used} onClick={() => void move({ letter: ch.toLowerCase() })} className={cn('grid h-10 w-8 place-items-center rounded-md border text-[13px] font-bold transition', isWrong ? 'border-transparent bg-white/5 text-muted/40' : used ? 'border-success/50 bg-success/15 text-success' : 'border-line bg-card text-ink hover:bg-brand/20', !myTurn && 'opacity-60')}>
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

/* ------------------------------- result ------------------------------- */
function Result({ match, onRematch, onLeave, reduce }: { match: GameMatch; onRematch: () => void; onLeave: () => void; reduce: boolean }) {
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.user);
  const win = match.youWon;
  const draw = match.winner === 'draw';
  const title = draw ? t('games.draw') : win ? t('games.youWin') : t('games.youLose');
  useEffect(() => {
    if (win) sfx.levelUp();
    else if (!draw) sfx.error();
  }, [win, draw]);
  return (
    <motion.div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#07050d]/85 px-6 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(50% 40% at 50% 40%, ${win ? 'rgba(245,196,94,0.25)' : 'rgba(146,59,255,0.25)'}, transparent 70%)` }} />
      <div className="relative h-[240px] w-[260px]">
        <CharacterPortrait guideKey={me?.guideKey} anim={win ? 'celebrate' : draw ? 'happy' : 'sad'} reduced={reduce} units={4} centerY={1.65} />
      </div>
      <motion.h2 initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.2 }} className={cn('relative text-[32px] font-black', win ? 'text-gradient-gold' : draw ? 'text-ink' : 'text-muted')}>
        {title}
      </motion.h2>
      {win && <p className="relative mt-1 text-[13px] font-semibold text-violet">{t('games.xpEarned', { n: 45 })}</p>}
      {!win && !draw && <p className="relative mt-1 text-[13px] font-semibold text-violet">{t('games.xpEarned', { n: 15 })}</p>}
      {match.reason === 'forfeit' || match.reason === 'disconnect' ? <p className="relative mt-1 text-[12px] text-muted">{t('games.opponentLeft')}</p> : null}
      <div className="relative mt-6 flex w-full max-w-[300px] flex-col gap-2">
        {match.vsAi && <Button size="lg" full onClick={onRematch} icon={<RotateCcw className="h-5 w-5" />}>{t('games.rematch')}</Button>}
        {!match.vsAi && <Button size="lg" full variant="secondary" onClick={onRematch} icon={<RotateCcw className="h-5 w-5" />}>{t('games.rematch')}</Button>}
        <Button size="lg" full variant="ghost" onClick={onLeave} icon={<LogOut className="h-5 w-5" />}>{t('games.leave')}</Button>
      </div>
    </motion.div>
  );
}

type GameInfoLike = { key: string; name: string; description: string; icon: string; color: string; group: string; active: boolean; players: number };
export default GameScreen;
