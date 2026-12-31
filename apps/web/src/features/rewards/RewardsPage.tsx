import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Gift, Lock, Check, Mic2, MessageCircle, Gamepad2, Users, Sparkles, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageHeader, ProgressBar, LevelRing, Skeleton, ErrorState, EmptyState } from '@/components/ui/Primitives';
import { RewardIcon, StreakFlameIcon } from '@/features/rewards/DailyRewardSheet';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { get, post, ApiError } from '@/lib/api';
import { cn, num, countdown as fmtCountdown } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import type { Achievement, DailyRewardDay, Mission, SpinSegment } from '@/lib/types';

type Tab = 'daily' | 'spin' | 'missions' | 'achievements';

interface DailyStatus {
  claimedToday: boolean;
  streak: number;
  todayDay: number;
  days: DailyRewardDay[];
  todayRewards: Array<{ type: string; amount: number }>;
  countdown: number;
}

interface SpinStatus {
  spunToday: boolean;
  todayResult: { segment: string; rewards: Record<string, number>; created_at: string } | null;
  totalSpins: number;
  freeSpinsLeft: number;
  countdown: number;
  segments: SpinSegment[];
  odds: Array<{ key: string; probability: number }>;
}

const REWARD_COLORS: Record<string, string> = { coins: '#F5C45E', gems: '#2f8a83', xp: '#b5854f', mystery: '#F5C45E' };
const MISSION_ICONS: Record<string, typeof Mic2> = { mic: Mic2, message: MessageCircle, gift: Gift, game: Gamepad2, users: Users };
const WHEEL_R = 140;
const CX = 150;

/** Angle (deg, clockwise from 12 o'clock) of a segment's centre when the wheel is un-rotated. */
const centreAngle = (index: number, count: number) => index * (360 / count) + 180 / count;

function RewardsRow({ rewards, size = 18 }: { rewards: Record<string, number> | Array<{ type: string; amount: number }>; size?: number }) {
  const entries = (Array.isArray(rewards) ? rewards.map((r) => [r.type, r.amount] as [string, number]) : Object.entries(rewards)).filter(([, amount]) => amount > 0);
  return (
    <span className="flex flex-wrap items-center justify-center gap-1.5">
      {entries.map(([type, amount]) => (
        <span key={type} className="inline-flex items-center gap-1 rounded-full border border-line/70 bg-night/90 px-2 py-0.5 text-[11px] font-bold text-ink tabular">
          <RewardIcon type={type} size={size} />
          +{num(amount)}
          {type === 'xp' && <span className="text-[9.5px] font-bold text-muted">XP</span>}
        </span>
      ))}
    </span>
  );
}

export default function RewardsPage() {
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.user);
  const [tab, setTab] = useState<Tab>('daily');
  const scrollRef = useRef<HTMLDivElement>(null);
  const xp = me?.xpProgress;

  return (
    <div ref={scrollRef} className="absolute inset-0 overflow-y-auto no-scrollbar">
      <PageHeader title={t('rewards.title')} />
      <div className="mx-auto w-full max-w-[480px] px-4 pb-10 pt-3">
        {/* level */}
        <div className="flex items-center gap-3 rounded-3xl border border-line/60 bg-card/70 p-4">
          <LevelRing level={xp?.level ?? me?.level ?? 1} progress={xp?.progress ?? 0} size={62} />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-black text-gradient-brand">{t('rewards.level', { n: xp?.level ?? me?.level ?? 1 })}</p>
            <ProgressBar value={xp?.progress ?? 0} height={7} className="mt-1.5" glow />
            <p className="mt-1 text-[11px] text-muted tabular">{t('rewards.nextLevel', { n: (xp?.needed ?? 0) - (xp?.intoLevel ?? 0), n2: (xp?.level ?? 0) + 1 })}</p>
          </div>
          <div className="text-end">
            <p className="text-[18px] font-black tabular text-ink">{num(me?.xp ?? 0)}</p>
            <p className="text-[10px] font-semibold text-muted">{t('common.xp')}</p>
          </div>
        </div>

        <div className="sticky top-[calc(env(safe-area-inset-top)+60px)] z-20 -mx-4 bg-midnight px-4 py-3">
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-line bg-night/80 p-2">
            {([
              { value: 'daily', label: t('rewards.daily'), icon: <Gift className="h-4 w-4 shrink-0" /> },
              { value: 'spin', label: t('rewards.spin'), icon: <Sparkles className="h-4 w-4 shrink-0" /> },
              { value: 'missions', label: t('rewards.missions'), icon: <Check className="h-4 w-4 shrink-0" /> },
              { value: 'achievements', label: t('rewards.achievements'), icon: <Trophy className="h-4 w-4 shrink-0" /> },
            ] as const).map((item) => {
              const active = tab === item.value;
              return (
                <motion.button
                  key={item.value}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  aria-pressed={active}
                  onClick={() => {
                    sfx.toggle();
                    setTab(item.value);
                    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={cn(
                    'flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-xl px-3 py-2 text-center text-[12px] font-semibold leading-tight transition-colors',
                    active ? 'bg-gradient-to-r from-brand to-violet text-white shadow-glow-brand' : 'text-muted hover:bg-card-2 hover:text-ink',
                  )}
                >
                  {item.icon}
                  <span className="min-w-0">{item.label}</span>
                </motion.button>
              );
            })}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className="pt-4">
            {tab === 'daily' && <DailyTab />}
            {tab === 'spin' && <SpinTab />}
            {tab === 'missions' && <MissionsTab />}
            {tab === 'achievements' && <AchievementsTab />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Re-renders every second so countdowns stay live while the tab is open. */
function useClock(active = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

/* --------------------------------- daily -------------------------------- */
function DailyTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const toast = useAppStore((s) => s.toast);
  const [claiming, setClaiming] = useState(false);
  const [result, setResult] = useState<Array<{ type: string; amount: number }> | null>(null);
  const now = useClock();
  const { data, isLoading, isError, refetch, dataUpdatedAt } = useQuery({ queryKey: ['daily-reward'], queryFn: () => get<DailyStatus>('/rewards/daily'), staleTime: 0 });

  const claim = async () => {
    setClaiming(true);
    try {
      const res = await post<{ day: number; rewards: Array<{ type: string; amount: number }> }>('/rewards/daily/claim');
      setResult(res.rewards);
      sfx.levelUp();
      void refreshMe();
      qc.invalidateQueries({ queryKey: ['daily-reward'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
    } catch (e) {
      toast({ kind: 'error', title: (e as ApiError).message });
      qc.invalidateQueries({ queryKey: ['daily-reward'] });
    } finally {
      setClaiming(false);
    }
  };

  if (isLoading) return <Skeleton className="h-[300px]" />;
  if (isError || !data) return <ErrorState onRetry={() => void refetch()} />;

  const secondsLeft = Math.max(0, (data.countdown ?? 0) - Math.floor((now - dataUpdatedAt) / 1000));
  return (
    <div>
      <div className="mb-3 flex items-center justify-between rounded-2xl border border-line bg-night/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <StreakFlameIcon size={24} />
          <span className="text-[13px] font-semibold text-muted">{t('daily.streak')}</span>
          <span className="text-[18px] font-black text-gold">{data.streak}</span>
        </div>
        <div className="text-end">
          <p className="text-[11px] text-muted">{t('daily.comeBack')}</p>
          <p className="text-[15px] font-bold tabular text-ink">{fmtCountdown(secondsLeft)}</p>
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        {data.days.map((d, i) => {
          const isToday = d.day === data.todayDay;
          const past = d.day < data.todayDay || (data.claimedToday && d.day === data.todayDay);
          const color = REWARD_COLORS[d.rewards[0]?.type ?? 'coins'];
          return (
            <motion.div
              key={d.day}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className={cn('relative flex w-[calc(25%-9px)] flex-col items-center gap-1.5 rounded-2xl border p-2.5', isToday ? 'border-gold/70 bg-gradient-to-b from-gold/20 to-transparent shadow-glow-gold' : past ? 'border-success/30 bg-success/5' : 'border-line bg-night/60')}
            >
              <span className={cn('text-[10px] font-bold uppercase tracking-wide', isToday ? 'text-gold' : 'text-muted')}>{t('daily.day', { n: d.day })}</span>
              <motion.div
                animate={isToday ? { y: [0, -4, 0], scale: [1, 1.09, 1] } : {}}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className="grid h-12 w-12 place-items-center rounded-2xl shadow-inner"
                style={{ background: `radial-gradient(circle at 35% 30%, ${color}42, ${color}16)` }}
              >
                <RewardIcon type={d.rewards[0]?.type ?? 'coins'} size={30} />
              </motion.div>
              <span className="text-[11px] font-bold text-ink/90">{d.rewards[0]?.type === 'mystery' ? t('daily.mystery') : `+${d.rewards[0]?.amount ?? ''}${d.rewards[0]?.type === 'xp' ? ' XP' : ''}`}</span>
              {past && !isToday && <Check className="absolute end-1.5 top-1.5 h-3.5 w-3.5 text-success" />}
              {!past && !isToday && <Lock className="absolute end-1.5 top-1.5 h-3 w-3 text-muted/60" />}
            </motion.div>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {result ? (
          <motion.div key="result" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="mt-4 flex flex-col items-center rounded-3xl border border-gold/40 bg-gold/10 p-4">
            <p className="text-[13px] font-semibold text-muted">{t('rewards.rewardTitle')}</p>
            <div className="mt-2"><RewardsRow rewards={result} size={22} /></div>
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => setResult(null)}>{t('common.ok')}</Button>
          </motion.div>
        ) : data.claimedToday ? (
          <motion.p key="claimed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-4 text-center text-[13px] font-semibold text-muted">{t('daily.claimed')}</motion.p>
        ) : (
          <motion.div key="claim" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4">
            <Button variant="gold" size="lg" full loading={claiming} onClick={() => void claim()} icon={<Gift className="h-5 w-5" />}>{t('daily.claim')}</Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* --------------------------------- spin --------------------------------- */
function SpinTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const reduce = useAppStore((s) => s.reducedMotion);
  const toast = useAppStore((s) => s.toast);
  const [rotation, setRotation] = useState(0);
  const rotationRef = useRef(0);
  const [spinning, setSpinning] = useState(false);
  const pending = useRef<SpinStatus['todayResult']>(null);
  const [result, setResult] = useState<SpinStatus['todayResult']>(null);
  const placed = useRef(false);
  const now = useClock();

  const { data, isLoading, isError, refetch, dataUpdatedAt } = useQuery({ queryKey: ['spin'], queryFn: () => get<SpinStatus>('/rewards/spin'), staleTime: 0 });
  const segments = data?.segments ?? [];
  const count = segments.length;

  // Wheel "tick" sounds while it turns.
  useEffect(() => {
    if (!spinning || reduce) return;
    const id = setInterval(() => sfx.tick(), 110);
    return () => clearInterval(id);
  }, [spinning, reduce]);

  // If today's spin was already used, park the wheel on that segment.
  useEffect(() => {
    if (!data || placed.current || !data.spunToday || !data.todayResult || count === 0) return;
    const idx = Math.max(0, segments.findIndex((s) => s.key === data.todayResult!.segment));
    rotationRef.current = (360 - centreAngle(idx, count) + 360) % 360;
    setRotation(rotationRef.current);
    setResult(data.todayResult);
    placed.current = true;
  }, [data, count, segments]);

  const spin = async () => {
    if (spinning || !data) return;
    setSpinning(true);
    sfx.whoosh();
    try {
      const res = await post<{ segment: string; rewards: Record<string, number>; balance: { coins: number; gems: number } }>('/rewards/spin');
      const idx = Math.max(0, segments.findIndex((s) => s.key === res.segment));
      const target = (360 - centreAngle(idx, count) + 360) % 360;
      const current = ((rotationRef.current % 360) + 360) % 360;
      const next = rotationRef.current + 360 * (reduce ? 1 : 6) + ((target - current + 360) % 360);
      rotationRef.current = next;
      pending.current = { segment: res.segment, rewards: res.rewards, created_at: new Date().toISOString() };
      if (reduce) {
        // Without the long animation the completion callback is not meaningful; finish directly.
        setResult(pending.current);
        pending.current = null;
        setRotation(next);
        setSpinning(false);
        sfx.spinWin();
      } else {
        setRotation(next);
      }
      placed.current = true;
      void refreshMe();
      qc.invalidateQueries({ queryKey: ['transactions'] });
    } catch (e) {
      setSpinning(false);
      toast({ kind: 'error', title: (e as ApiError).message });
      void refetch();
    }
  };

  const onSettled = () => {
    if (!pending.current) return;
    setResult(pending.current);
    pending.current = null;
    setSpinning(false);
    sfx.spinWin();
    void refetch();
  };

  if (isLoading) return <Skeleton className="h-[420px]" />;
  if (isError || !data) return <ErrorState onRetry={() => void refetch()} />;

  return (
    <div className="flex flex-col items-center">
      <SpinWheel segments={segments} rotation={rotation} spinning={spinning && !reduce} onSettled={onSettled} dim={reduce} />

      <div className="mt-1 flex items-center gap-3 text-[12px] font-semibold text-muted">
        <span className="flex items-center gap-1"><Sparkles className="h-3.5 w-3.5 text-gold" />{t('extra.freeSpins', { n: data.freeSpinsLeft })}</span>
        <span>·</span>
        <span>{t('extra.resetsIn', { time: fmtCountdown(Math.max(0, data.countdown - Math.floor((now - dataUpdatedAt) / 1000))) })}</span>
      </div>

      <div className="mt-3 min-h-[84px] w-full">
        <AnimatePresence mode="wait">
          {spinning ? (
            <motion.p key="spinning" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pt-5 text-center text-[15px] font-bold text-violet">{t('extra.spinning')}</motion.p>
          ) : result ? (
            <motion.div key="result" initial={{ opacity: 0, scale: 0.85, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} exit={{ opacity: 0 }} className="flex flex-col items-center rounded-3xl border border-gold/40 bg-gold/10 px-4 py-3">
              <p className="text-[12px] font-semibold text-muted">{t('rewards.rewardTitle')}</p>
              <div className="mt-1.5"><RewardsRow rewards={result.rewards} size={22} /></div>
            </motion.div>
          ) : (
            <motion.div key="go" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex justify-center pt-3">
              <Button variant="gold" size="lg" loading={spinning} onClick={() => void spin()} icon={<Sparkles className="h-5 w-5" />}>{t('rewards.spinNow')}</Button>
            </motion.div>
          )}
        </AnimatePresence>
        {result && !spinning && <p className="mt-2 text-center text-[12px] font-semibold text-muted">{t('rewards.spunToday')}</p>}
      </div>

      <div className="mt-4 w-full rounded-3xl border border-line/60 bg-card/70 p-4">
        <h3 className="mb-2 text-[14px] font-extrabold">{t('rewards.odds')}</h3>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
          {data.odds.map((o) => {
            const seg = segments.find((s) => s.key === o.key);
            return (
              <div key={o.key} className="flex items-center gap-2 text-[12px]">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: seg?.color ?? '#8c6239' }} />
                <span className="min-w-0 flex-1 truncate text-ink/85">{seg?.label ?? o.key}</span>
                <span className="font-bold tabular text-muted">{(o.probability * 100).toFixed(o.probability < 0.1 ? 1 : 0)}%</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SpinWheel({ segments, rotation, spinning, onSettled, dim }: { segments: SpinSegment[]; rotation: number; spinning: boolean; onSettled: () => void; dim?: boolean }) {
  const n = segments.length;
  const seg = n ? 360 / n : 360;
  const point = (deg: number, r: number) => [CX + r * Math.sin((deg * Math.PI) / 180), CX - r * Math.cos((deg * Math.PI) / 180)] as const;
  const label = (s: SpinSegment) => (s.type === 'mystery' ? '?' : s.type === 'xp' ? `+${s.amount} XP` : `+${num(s.amount)}`);
  const turn = spinning ? { duration: 4.4, ease: [0.12, 0.82, 0.16, 1] as [number, number, number, number] } : { duration: 0.2 };

  return (
    <div className="relative h-[300px] w-[300px] select-none">
      <div className="pointer-events-none absolute inset-[-14px] rounded-full bg-gradient-to-br from-brand/40 via-transparent to-gold/30 blur-2xl" />
      <div className="absolute inset-[4px] rounded-full border-[6px] border-[#d9cdb4] shadow-[0_0_0_2px_rgba(245,196,94,0.4),0_24px_60px_-24px_rgba(0,0,0,0.9)]" />
      {/* The wheel turns; each label sits on it but counter-rotates so the text always reads upright. */}
      <motion.div className="absolute inset-[14px]" animate={{ rotate: rotation }} transition={turn} onAnimationComplete={onSettled} style={{ willChange: 'transform' }}>
        <div className="absolute inset-0 overflow-hidden rounded-full">
          <svg viewBox="0 0 300 300" className="h-full w-full" aria-hidden>
            <defs>
              <radialGradient id="wheelSheen" cx="0.35" cy="0.3" r="0.8">
                <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
                <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
                <stop offset="1" stopColor="#000" stopOpacity="0.18" />
              </radialGradient>
            </defs>
            {segments.map((s, i) => {
              const [x0, y0] = point(i * seg, WHEEL_R);
              const [x1, y1] = point((i + 1) * seg, WHEEL_R);
              const d = `M${CX},${CX} L${x0},${y0} A${WHEEL_R},${WHEEL_R} 0 0 1 ${x1},${y1} Z`;
              return (
                <g key={s.key}>
                  <path d={d} fill={s.color} stroke="#fdfbf6" strokeWidth="2.5" />
                  <path d={d} fill="url(#wheelSheen)" />
                </g>
              );
            })}
            {segments.map((_, i) => {
              const [bx, by] = point(i * seg, WHEEL_R - 9);
              return <circle key={i} cx={bx} cy={by} r="4" fill="#fff" opacity="0.85" />;
            })}
          </svg>
        </div>
        {segments.map((s, i) => {
          const [lx, ly] = point(centreAngle(i, n), 97);
          return (
            <motion.div
              key={s.key}
              className="absolute"
              style={{ left: `${(lx / 300) * 100}%`, top: `${(ly / 300) * 100}%`, x: '-50%', y: '-50%' }}
              animate={{ rotate: -rotation }}
              transition={turn}
            >
              <span
                className="block whitespace-nowrap text-[13px] font-black text-[#2a2418]"
                style={{ WebkitTextStroke: '0.7px rgba(255,255,255,0.55)', paintOrder: 'stroke fill', fontVariantNumeric: 'tabular-nums' }}
              >
                {label(s)}
              </span>
            </motion.div>
          );
        })}
      </motion.div>

      {/* pointer */}
      <div className="absolute left-1/2 top-[-10px] -translate-x-1/2" style={{ filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.6))' }}>
        <svg width="34" height="30" viewBox="0 0 34 30">
          <path d="M2 2 H32 L17 28 Z" fill="#F5C45E" stroke="#D8AD55" strokeWidth="2" strokeLinejoin="round" />
          <path d="M8 5 H26 L17 20 Z" fill="#FFF3CF" opacity="0.6" />
        </svg>
      </div>
      {/* hub */}
      <div className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-gradient-to-br from-gold to-gold-2 text-[#2a1d05] shadow-glow-gold">
        <Gift className="h-6 w-6" />
      </div>
      {dim && <div className="pointer-events-none absolute inset-[14px] rounded-full bg-midnight/20" />}
    </div>
  );
}

/* ------------------------------- missions ------------------------------- */
function MissionsTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const toast = useAppStore((s) => s.toast);
  const [claiming, setClaiming] = useState<string | null>(null);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['missions'], queryFn: () => get<Mission[]>('/rewards/missions'), staleTime: 0 });

  const claim = async (key: string) => {
    setClaiming(key);
    try {
      await post(`/rewards/missions/${key}/claim`);
      sfx.coin();
      toast({ kind: 'reward', title: t('rewards.rewardTitle'), icon: '🎁' });
      void refreshMe();
      qc.invalidateQueries({ queryKey: ['missions'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
    } catch (e) {
      toast({ kind: 'error', title: (e as ApiError).message });
    } finally {
      setClaiming(null);
    }
  };

  if (isLoading) return <Skeleton className="h-[260px]" />;
  if (isError || !data) return <ErrorState onRetry={() => void refetch()} />;

  return (
    <div>
      <div className="flex flex-col gap-3">
        {data.map((m, i) => {
          const Icon = MISSION_ICONS[m.icon] ?? Sparkles;
          return (
            <motion.div key={m.key} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className={cn('flex items-start gap-3 rounded-2xl border p-4', m.claimed ? 'border-success/30 bg-success/5' : 'border-line/60 bg-card/70')}>
              <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl', m.complete ? 'bg-gradient-to-br from-brand to-violet text-white' : 'bg-white/6 text-violet')}>
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-bold leading-snug">{t(`extra.missions.${m.key}.name`, { defaultValue: m.key })}</p>
                <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-muted">{t(`extra.missions.${m.key}.desc`, { defaultValue: '' })}</p>
                <div className="mt-2 flex items-center gap-2">
                  <ProgressBar value={m.progress / Math.max(1, m.target)} height={6} color={m.complete ? '#39C98A' : '#8c6239'} />
                  <span className="shrink-0 text-[11px] font-bold tabular text-muted">{t('rewards.progress', { n: m.progress, total: m.target })}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {m.claimed ? (
                    <span className="flex items-center gap-1 text-[12px] font-bold text-success"><Check className="h-3.5 w-3.5" />{t('common.claimed')}</span>
                  ) : m.complete ? (
                    <Button size="sm" variant="gold" loading={claiming === m.key} onClick={() => void claim(m.key)} silent>{t('extra.claimMission')}</Button>
                  ) : (
                    <RewardsRow rewards={m.rewards} size={13} />
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
      {data.every((m) => m.claimed) && <p className="mt-4 text-center text-[13px] font-semibold text-success">{t('rewards.allClaimed')}</p>}
    </div>
  );
}

/* ------------------------------ achievements ----------------------------- */
function AchievementsTab() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['achievements'], queryFn: () => get<Achievement[]>('/rewards/achievements') });

  const stats = useMemo(() => {
    const all = data ?? [];
    const done = all.filter((a) => !!a.unlocked_at).length;
    const total = all.length;
    return { done, total, locked: total - done, pct: total ? done / total : 0 };
  }, [data]);

  const rows = useMemo(() => {
    const all = data ?? [];
    const filtered = filter === 'unlocked' ? all.filter((a) => !!a.unlocked_at) : filter === 'locked' ? all.filter((a) => !a.unlocked_at) : all;
    // Always keep unlocked achievements cleanly sorted first inside "All"
    return [...filtered].sort((a, b) => Number(!!b.unlocked_at) - Number(!!a.unlocked_at));
  }, [data, filter]);

  if (isLoading) return <Skeleton className="h-[260px]" />;
  if (isError) return <ErrorState onRetry={() => void refetch()} />;
  if (!data?.length) return <EmptyState icon={<Trophy className="h-8 w-8 text-gold" />} title={t('rewards.noAchievements')} />;

  return (
    <div className="flex flex-col gap-4">
      {/* Progress summary card */}
      <div
        className="flex items-center gap-3.5 rounded-[22px] border border-gold/30 p-4 shadow-card"
        style={{ background: 'linear-gradient(135deg, #fffaf0 0%, #f7ebd2 100%)' }}
      >
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#e8bf68] to-[#b98a3c] text-white shadow-md">
          <Trophy className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[14px] font-extrabold text-ink">{t('rewards.unlocked', { n: stats.done, total: stats.total })}</p>
            <span className="text-[12px] font-black text-gold tabular">{Math.round(stats.pct * 100)}%</span>
          </div>
          <ProgressBar value={stats.pct} height={7} color="#b98a3c" className="mt-2" glow />
        </div>
      </div>

      {/* Filter pills */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-line bg-night/80 p-1">
        {([
          { value: 'all', label: t('common.all'), count: stats.total },
          { value: 'unlocked', label: t('rewards.unlockedShort', { defaultValue: 'Unlocked' }), count: stats.done },
          { value: 'locked', label: t('rewards.lockedShort', { defaultValue: 'Locked' }), count: stats.locked },
        ] as const).map((item) => {
          const active = filter === item.value;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => { sfx.toggle(); setFilter(item.value); }}
              className={cn(
                'flex h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-[11.5px] font-bold transition-colors',
                active ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink',
              )}
            >
              <span>{item.label}</span>
              <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular leading-none', active ? 'bg-brand/12 text-brand' : 'bg-card-2 text-muted')}>
                {item.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Achievement cards grid */}
      {rows.length === 0 ? (
        <EmptyState icon={<Trophy className="h-8 w-8 text-muted" />} title={t('common.nothingHere')} className="py-8" />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {rows.map((a, i) => {
            const done = !!a.unlocked_at;
            return (
              <motion.div
                key={a.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                className={cn(
                  'relative flex h-full flex-col items-center rounded-[22px] border p-3.5 text-center shadow-card',
                  done
                    ? 'border-gold/45 bg-gradient-to-b from-[#fff8e6] to-card'
                    : 'border-line bg-card/85',
                )}
              >
                {/* Status badge */}
                <span
                  className={cn(
                    'absolute end-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-full',
                    done ? 'bg-success text-white shadow-sm' : 'bg-card-2 text-muted',
                  )}
                  aria-label={done ? 'Unlocked' : 'Locked'}
                >
                  {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <Lock className="h-3 w-3" />}
                </span>

                {/* Icon pedestal */}
                <span
                  className={cn(
                    'mt-1 grid h-14 w-14 place-items-center rounded-2xl text-[28px] shadow-inner',
                    done
                      ? 'bg-gradient-to-br from-[#ffeeb8] to-[#f4d27e] ring-2 ring-gold/25'
                      : 'bg-night grayscale opacity-60',
                  )}
                >
                  {a.icon ?? '🏆'}
                </span>

                {/* Title & description */}
                <p className="mt-2.5 text-[13px] font-extrabold leading-snug text-ink">{a.name}</p>
                <p className="mt-1 line-clamp-2 min-h-[30px] text-[11px] leading-snug text-muted">{a.description}</p>

                {/* Reward footer pinned evenly to bottom */}
                <div className="mt-auto w-full pt-3">
                  <hr className="mb-2.5 border-0 border-t border-line/80" />
                  <RewardsRow rewards={{ xp: a.xp_reward, coins: a.coins_reward, gems: a.gems_reward }} size={13} />
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
