import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Gift as GiftIcon, Check, Lock } from 'lucide-react';
import { Sheet } from '@/components/ui/Overlays';
import { Button } from '@/components/ui/Button';
import { CoinIcon, GemIcon, Skeleton } from '@/components/ui/Primitives';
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
  1: { color: '#B66AFF', label: '+5 XP' },
  2: { color: '#F5C45E', label: '+20' },
  3: { color: '#27D8E8', label: '+2' },
  4: { color: '#F5C45E', label: '+50' },
  5: { color: '#27D8E8', label: '+5' },
  6: { color: '#B66AFF', label: '+50 XP' },
  7: { color: '#F5C45E', label: '?' },
};

export function RewardIcon({ type, size = 16 }: { type: string; size?: number }) {
  if (type === 'coins') return <CoinIcon size={size} />;
  if (type === 'gems') return <GemIcon size={size} />;
  if (type === 'mystery') return <GiftIcon size={size} className="text-gold" />;
  return <span className="grid place-items-center rounded-md bg-brand/30 font-black text-violet" style={{ width: size, height: size, fontSize: size * 0.5 }}>XP</span>;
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
              <span className="text-xl">🔥</span>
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
                    <motion.div animate={isToday ? { y: [0, -4, 0], scale: [1, 1.08, 1] } : {}} transition={{ duration: 1.6, repeat: Infinity }} className="grid h-10 w-10 place-items-center rounded-xl" style={{ background: `${meta.color}26` }}>
                      <RewardIcon type={d.rewards[0]?.type ?? 'coins'} size={24} />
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
