import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Trophy, X } from 'lucide-react';
import { useFeedbackStore } from '@/stores/feedback';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { CharacterPortrait } from '@/components/three/character/AnimatedCharacter';
import { LevelRing, ProgressBar, CoinIcon, GemIcon } from '@/components/ui/Primitives';
import { Button } from '@/components/ui/Button';
import { sfx } from '@/lib/audio';

const CONFETTI_COLORS = ['#B66AFF', '#27D8E8', '#F5C45E', '#F06472', '#39C98A', '#FFFFFF'];

function CssConfetti({ count = 60 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        delay: Math.random() * 0.6,
        dur: 2.4 + Math.random() * 1.6,
        size: 6 + Math.random() * 8,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rot: Math.random() * 720 - 360,
        shape: i % 3,
      })),
    [count],
  );
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-[85]">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute top-0"
          style={{ left: `${p.x}%`, width: p.size, height: p.size * (p.shape === 0 ? 0.5 : 1), background: p.color, borderRadius: p.shape === 2 ? '50%' : 2 }}
          initial={{ y: -20, opacity: 1, rotate: 0 }}
          animate={{ y: 700, opacity: [1, 1, 0], rotate: p.rot, x: Math.sin(p.id) * 80 }}
          transition={{ duration: p.dur, delay: p.delay, ease: [0.2, 0.6, 0.4, 1] }}
        />
      ))}
    </div>
  );
}

/** Level-up celebration: the user's 3D character celebrates with confetti. */
export function LevelUpOverlay() {
  const { t } = useTranslation();
  const info = useFeedbackStore((s) => s.levelUp);
  const hide = useFeedbackStore((s) => s.hideLevelUp);
  const user = useAuthStore((s) => s.user);
  const reduce = useAppStore((s) => s.reducedMotion);
  const [burst, setBurst] = useState(0);

  useEffect(() => {
    if (!info) return;
    setBurst((b) => b + 1);
    const t1 = setTimeout(() => sfx.coin(), 900);
    const t2 = setTimeout(hide, reduce ? 3500 : 5200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [info, hide, reduce]);

  return (
    <AnimatePresence>
      {info && (
        <motion.div
          className="absolute inset-0 z-[82] flex flex-col items-center justify-center px-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={hide}
        >
          <div className="absolute inset-0 bg-[#07050d]/80 backdrop-blur-sm" />
          <div className="absolute inset-0" style={{ background: 'radial-gradient(50% 45% at 50% 45%, rgba(146,59,255,0.35), transparent 70%)' }} />
          {burst > 0 && <CssConfetti key={burst} />}

          <div className="relative h-[300px] w-[300px]">
            <CharacterPortrait guideKey={user?.guideKey} anim="celebrate" animationKey={burst} reduced={reduce} units={3.9} />
          </div>

          <motion.div initial={{ y: 30, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.3 }} className="relative -mt-6 flex flex-col items-center">
            <div className="relative">
              <LevelRing level={info.level} progress={0.02} size={92} />
              <motion.span
                className="absolute inset-0 grid place-items-center text-3xl font-black text-gradient-gold"
                initial={{ scale: 3, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.5 }}
              >
                {info.level}
              </motion.span>
            </div>
            <motion.h2 className="mt-4 text-[30px] font-black tracking-tight text-gradient-gold" initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.6 }}>
              {t('levelUp.title')}
            </motion.h2>
            <p className="mt-1 text-[14px] text-ink/80">{t('levelUp.subtitle', { n: info.level })}</p>
            <div className="mt-4 w-[240px]">
              <ProgressBar value={0.02} color="#F5C45E" glow height={10} />
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }} className="relative mt-8">
            <Button variant="gold" onClick={hide}>
              {t('levelUp.continue')}
            </Button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Achievement unlocked – slides in from the top, queues if several unlock at once. */
export function AchievementToast() {
  const { t } = useTranslation();
  const a = useFeedbackStore((s) => s.achievement);
  const next = useFeedbackStore((s) => s.nextAchievement);

  useEffect(() => {
    if (!a) return;
    sfx.success();
    const timer = setTimeout(next, 4200);
    return () => clearTimeout(timer);
  }, [a, next]);

  return (
    <AnimatePresence>
      {a && (
        <motion.div
          key={`${a.key}-${Date.now()}`}
          className="absolute top-[calc(env(safe-area-inset-top)+70px)] start-4 end-4 z-[84] mx-auto max-w-[380px] overflow-hidden rounded-2xl border border-gold/40 bg-[#2a2140]/95 p-3 shadow-[0_20px_50px_-16px_rgba(245,196,94,0.5)] backdrop-blur-xl"
          initial={{ y: -80, opacity: 0, scale: 0.9 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: -40, opacity: 0, scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 360, damping: 26 }}
        >
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold to-transparent" />
          <div className="flex items-center gap-3">
            <motion.div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-gold to-gold-2 text-[#2a1d05] shadow-glow-gold" initial={{ rotate: -20, scale: 0.5 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }}>
              <Trophy className="h-6 w-6" />
            </motion.div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gold">{t('rewards.achievements')}</p>
              <p className="truncate text-[15px] font-bold text-ink">{a.name}</p>
              <div className="mt-1 flex flex-wrap gap-2 text-[11px] font-semibold text-muted">
                {a.rewards.coins ? <span className="inline-flex items-center gap-1 text-gold"><CoinIcon size={12} />+{a.rewards.coins}</span> : null}
                {a.rewards.gems ? <span className="inline-flex items-center gap-1 text-aqua"><GemIcon size={12} />+{a.rewards.gems}</span> : null}
                {a.rewards.xp ? <span className="text-violet">+{a.rewards.xp} XP</span> : null}
              </div>
            </div>
            <button onClick={next} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:text-ink" aria-label="close">
              <X className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
