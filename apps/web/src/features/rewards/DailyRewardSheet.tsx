import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, Lock } from 'lucide-react';
import { Sheet } from '@/components/ui/Overlays';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Primitives';
import { CharacterPortrait } from '@/components/three/character/AnimatedCharacter';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { get, post } from '@/lib/api';
import { countdown, cn } from '@/lib/utils';
import { sfx } from '@/lib/audio';

interface DailyStatus {
  claimedToday: boolean;
  streak: number;
  todayDay: number;
  days: Array<{ day: number; rewards: Array<{ type: string; amount: number }> }>;
  todayRewards: Array<{ type: string; amount: number }>;
  countdown: number;
}

const DAY_META: Record<number, { color: string; label: string }> = {
  1: { color: '#b5854f', label: '+5 XP' },
  2: { color: '#F5C45E', label: '+20' },
  3: { color: '#2f8a83', label: '+2' },
  4: { color: '#F5C45E', label: '+50' },
  5: { color: '#2f8a83', label: '+5' },
  6: { color: '#b5854f', label: '+50 XP' },
  7: { color: '#F5C45E', label: '?' },
};

export function StreakFlameIcon({ size = 24 }: { size?: number }) {
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      animate={{ scale: [1, 1.07, 0.98, 1.05, 1] }}
      transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
      style={{ filter: 'drop-shadow(0 3px 6px rgba(249, 115, 22, 0.38))' }}
    >
      <defs>
        <linearGradient id="streak-outer" x1="16" y1="2" x2="16" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ff9b21" />
          <stop offset="55%" stopColor="#f9571c" />
          <stop offset="100%" stopColor="#c81e32" />
        </linearGradient>
        <linearGradient id="streak-inner" x1="16" y1="10" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff7a8" />
          <stop offset="55%" stopColor="#ffd034" />
          <stop offset="100%" stopColor="#ff7a00" />
        </linearGradient>
      </defs>
      <path
        d="M17.2 2.4c.5 4.2-2.6 6.4-4 8.2-.7-.9-.9-2.2-.8-3.4-3.4 2.3-6.2 6.5-6.2 11.4 0 6.1 4.4 10.9 10 10.9s10-4.6 10-10.6c0-5.4-3.2-10.7-9-16.5Z"
        fill="url(#streak-outer)"
      />
      <path
        d="M16.4 12.2c.2 2.3-1.2 3.5-2.1 4.7-.4-.6-.6-1.4-.5-2.1-1.9 1.3-3.4 3.6-3.4 6.2 0 3.2 2.5 5.8 5.6 5.8s5.6-2.4 5.6-5.5c0-3-1.8-6-5.2-9.1Z"
        fill="url(#streak-inner)"
      />
      <ellipse cx="15.8" cy="22.8" rx="2.4" ry="3.2" fill="#fffde1" opacity="0.88" />
    </motion.svg>
  );
}

function GlossyCoin({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
      style={{ filter: 'drop-shadow(0 3px 5px rgba(180, 120, 18, 0.36))' }}
    >
      <defs>
        <linearGradient id="rc-rim" x1="4" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff0a6" />
          <stop offset="45%" stopColor="#f5b82e" />
          <stop offset="100%" stopColor="#b96d08" />
        </linearGradient>
        <radialGradient id="rc-face" cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#fff6be" />
          <stop offset="48%" stopColor="#ffcb3c" />
          <stop offset="100%" stopColor="#d98a12" />
        </radialGradient>
        <linearGradient id="rc-star" x1="18" y1="9" x2="18" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fffdf0" />
          <stop offset="100%" stopColor="#ffe17d" />
        </linearGradient>
      </defs>
      <circle cx="18" cy="19.2" r="14.5" fill="#9c5905" opacity="0.55" />
      <circle cx="18" cy="17.5" r="14.5" fill="url(#rc-rim)" />
      <circle cx="18" cy="17.5" r="11.4" fill="url(#rc-face)" stroke="#fff4ba" strokeWidth="1.2" />
      <path
        d="M18 10.2l2.1 4.6 5 .5-3.8 3.4 1.1 4.9-4.4-2.6-4.4 2.6 1.1-4.9-3.8-3.4 5-.5 2.1-4.6Z"
        fill="url(#rc-star)"
        stroke="#c97d0a"
        strokeWidth="0.7"
        strokeLinejoin="round"
      />
      <path d="M9.5 11.2c2-2.6 5-4 8.5-4" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" opacity="0.78" />
    </svg>
  );
}

function GlossyGem({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
      style={{ filter: 'drop-shadow(0 3px 5px rgba(24, 148, 138, 0.38))' }}
    >
      <defs>
        <linearGradient id="rg-top" x1="8" y1="6" x2="28" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#b5fff8" />
          <stop offset="50%" stopColor="#4ee3d4" />
          <stop offset="100%" stopColor="#1ca59a" />
        </linearGradient>
        <linearGradient id="rg-left" x1="4" y1="14" x2="18" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5ff0e2" />
          <stop offset="100%" stopColor="#0f7c78" />
        </linearGradient>
        <linearGradient id="rg-mid" x1="18" y1="14" x2="18" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8ffcf1" />
          <stop offset="50%" stopColor="#26bfb2" />
          <stop offset="100%" stopColor="#0e6e70" />
        </linearGradient>
        <linearGradient id="rg-right" x1="32" y1="14" x2="18" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#35cbc0" />
          <stop offset="100%" stopColor="#0a555e" />
        </linearGradient>
      </defs>
      <polygon points="10,6 26,6 32,14 4,14" fill="url(#rg-top)" />
      <polygon points="4,14 13,14 18,31.5" fill="url(#rg-left)" />
      <polygon points="13,14 23,14 18,31.5" fill="url(#rg-mid)" />
      <polygon points="23,14 32,14 18,31.5" fill="url(#rg-right)" />
      <polygon points="10,6 15,6 13,14 4,14" fill="#d9fffb" opacity="0.45" />
      <polygon points="18,14 21,14 18,24" fill="#e6fffc" opacity="0.4" />
      <path d="M27.5 4.2l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" fill="#fffdf0" />
    </svg>
  );
}

function GlossyMysteryGift({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
      style={{ filter: 'drop-shadow(0 3px 6px rgba(139, 92, 246, 0.38))' }}
    >
      <defs>
        <linearGradient id="rm-box" x1="6" y1="14" x2="30" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a855f7" />
          <stop offset="55%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#4c1d95" />
        </linearGradient>
        <linearGradient id="rm-lid" x1="4" y1="10" x2="32" y2="17" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c084fc" />
          <stop offset="100%" stopColor="#6d28d9" />
        </linearGradient>
        <linearGradient id="rm-ribbon" x1="18" y1="4" x2="18" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff09a" />
          <stop offset="50%" stopColor="#f5be3b" />
          <stop offset="100%" stopColor="#c47e10" />
        </linearGradient>
      </defs>
      {/* Bow loops */}
      <path d="M18 11C13 4.5 7 6.5 9.2 10.5c1.1 2 5 2 8.8.5Z" fill="url(#rm-ribbon)" />
      <path d="M18 11c5-6.5 11-4.5 8.8-.5-1.1 2-5 2-8.8.5Z" fill="url(#rm-ribbon)" />
      {/* Box body */}
      <rect x="6" y="16" width="24" height="16" rx="3.2" fill="url(#rm-box)" />
      <rect x="15.2" y="16" width="5.6" height="16" fill="url(#rm-ribbon)" />
      {/* Lid */}
      <rect x="4.5" y="11" width="27" height="6.2" rx="2.4" fill="url(#rm-lid)" stroke="#e9d5ff" strokeWidth="0.7" />
      <rect x="15.2" y="11" width="5.6" height="6.2" fill="url(#rm-ribbon)" />
      {/* Center bow knot */}
      <circle cx="18" cy="11.2" r="2.7" fill="#ffe47a" stroke="#b9770e" strokeWidth="0.8" />
      {/* Sparkles */}
      <path d="M30.5 3.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z" fill="#ffe680" />
      <circle cx="5.5" cy="7.5" r="1.4" fill="#f5d0fe" />
    </svg>
  );
}

function GlossyXpBadge({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
      style={{ filter: 'drop-shadow(0 3px 5px rgba(140, 98, 57, 0.34))' }}
    >
      <defs>
        <linearGradient id="rx-shield" x1="6" y1="3" x2="30" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#d99a56" />
          <stop offset="52%" stopColor="#a66c35" />
          <stop offset="100%" stopColor="#6b421c" />
        </linearGradient>
        <linearGradient id="rx-bolt" x1="18" y1="7" x2="18" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff9c4" />
          <stop offset="55%" stopColor="#ffd147" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <polygon
        points="18,2.5 30.5,9.5 30.5,24.5 18,32.5 5.5,24.5 5.5,9.5"
        fill="url(#rx-shield)"
        stroke="#f7d7a3"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <polygon
        points="19.6,8 11.5,19.2 17.5,19.2 16,27.5 24.5,15.8 18.4,15.8"
        fill="url(#rx-bolt)"
        stroke="#b4690e"
        strokeWidth="0.7"
        strokeLinejoin="round"
      />
      <path d="M9.5 11.2L17 6.8" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
    </svg>
  );
}

export function RewardIcon({ type, size = 16 }: { type: string; size?: number }) {
  if (type === 'coins') return <GlossyCoin size={size} />;
  if (type === 'gems') return <GlossyGem size={size} />;
  if (type === 'mystery') return <GlossyMysteryGift size={size} />;
  return <GlossyXpBadge size={size} />;
}

export function DailyRewardSheet({ open, onClose, intro, onFinished }: { open: boolean; onClose: () => void; intro?: boolean; onFinished?: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const reduce = useAppStore((s) => s.reducedMotion);
  const [claiming, setClaiming] = useState(false);
  const [result, setResult] = useState<{ day: number; streak: number; rewards: Array<{ type: string; amount: number }> } | null>(null);
  const [tick, setTick] = useState(0);

  const { data, isLoading } = useQuery({
    queryKey: ['daily-reward'],
    queryFn: () => get<DailyStatus>('/rewards/daily'),
    enabled: open,
  });

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [open]);

  const claim = async () => {
    setClaiming(true);
    try {
      const res = await post<{ day: number; streak: number; rewards: Array<{ type: string; amount: number }> }>('/rewards/daily/claim');
      setResult(res);
      sfx.levelUp();
      void refreshMe();
      qc.invalidateQueries({ queryKey: ['daily-reward'] });
      qc.invalidateQueries({ queryKey: ['me'] });
    } catch {
      /* already claimed */
      qc.invalidateQueries({ queryKey: ['daily-reward'] });
    } finally {
      setClaiming(false);
    }
  };

  const countdownText = countdown((data?.countdown ?? 0) - (tick % 1));

  return (
    <Sheet open={open} onClose={onClose} title={t('daily.title')} subtitle={result ? t('rewards.rewardTitle') : t('daily.subtitle')} className="max-h-[86%]">
      {result ? (
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center pb-4">
          <div className="relative h-[220px] w-[260px]">
            <CharacterPortrait guideKey={user?.guideKey} anim="celebrate" reduced={reduce} units={4} centerY={1.65} />
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            {result.rewards.map((r, i) => (
              <motion.div key={i} initial={{ y: 20, opacity: 0, scale: 0.6 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ delay: 0.2 + i * 0.12, type: 'spring', stiffness: 300, damping: 16 }} className="flex items-center gap-2 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-2.5">
                <RewardIcon type={r.type} size={22} />
                <span className="text-[18px] font-black text-gradient-gold">+{r.amount}</span>
              </motion.div>
            ))}
          </div>
          <p className="mt-4 text-[13px] text-muted">{t('daily.day', { n: result.day })} · {t('daily.streak')} {result.streak}</p>
          <Button variant="gold" full className="mt-5" onClick={() => { onClose(); onFinished?.(); }}>
            {t('common.done')}
          </Button>
        </motion.div>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between rounded-2xl border border-line bg-night/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <StreakFlameIcon size={24} />
              <span className="text-[13px] font-semibold text-muted">{t('daily.streak')}</span>
              <span className="text-[18px] font-black text-gold">{data?.streak ?? 0}</span>
            </div>
            <div className="text-end">
              <p className="text-[11px] text-muted">{t('daily.comeBack')}</p>
              <p className="text-[15px] font-bold tabular text-ink">{countdownText}</p>
            </div>
          </div>

          {isLoading || !data ? (
            <div className="flex flex-wrap justify-center gap-3">
              {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24 w-[calc(25%-9px)]" />)}
            </div>
          ) : (
            <div className="flex flex-wrap justify-center gap-3">
              {data.days.map((d) => {
                const isToday = d.day === data.todayDay;
                const past = d.day < data.todayDay || (data.claimedToday && d.day === data.todayDay);
                const meta = DAY_META[d.day] ?? DAY_META[1];
                return (
                  <motion.div
                    key={d.day}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: d.day * 0.06 }}
                    className={cn('relative flex w-[calc(25%-9px)] flex-col items-center gap-1.5 rounded-2xl border p-2.5', isToday ? 'border-gold/70 bg-gradient-to-b from-gold/20 to-transparent shadow-glow-gold' : past ? 'border-success/30 bg-success/5' : 'border-line bg-night/60')}
                  >
                    <span className={cn('text-[10px] font-bold uppercase tracking-wide', isToday ? 'text-gold' : 'text-muted')}>{t('daily.day', { n: d.day })}</span>
                    <motion.div
                      animate={isToday ? { y: [0, -4, 0], scale: [1, 1.09, 1] } : {}}
                      transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                      className="grid h-12 w-12 place-items-center rounded-2xl shadow-inner"
                      style={{ background: `radial-gradient(circle at 35% 30%, ${meta.color}42, ${meta.color}16)` }}
                    >
                      <RewardIcon type={d.rewards[0]?.type ?? 'coins'} size={30} />
                    </motion.div>
                    <span className="text-[11px] font-bold text-ink/90">
                      {d.rewards[0]?.type === 'mystery' ? t('daily.mystery') : `+${d.rewards[0]?.amount ?? ''}${d.rewards[0]?.type === 'xp' ? ' XP' : ''}`}
                    </span>
                    {past && !isToday && <Check className="absolute end-1.5 top-1.5 h-3.5 w-3.5 text-success" />}
                    {!past && !isToday && <Lock className="absolute end-1.5 top-1.5 h-3 w-3 text-muted/60" />}
                  </motion.div>
                );
              })}
            </div>
          )}

          <AnimatePresence>
            {data && !data.claimedToday && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-5">
                <Button variant="gold" size="lg" full loading={claiming} onClick={() => void claim()}>
                  {t('daily.claim')}
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
          {data?.claimedToday && <p className="mt-5 text-center text-[13px] font-semibold text-muted">{t('daily.claimed')}</p>}
          {intro && <Button variant="ghost" full className="mt-2" onClick={() => { onClose(); onFinished?.(); }}>{t('common.continue')}</Button>}
        </>
      )}
    </Sheet>
  );
}

export const useRewardColors = () => useMemo(() => DAY_META, []);
