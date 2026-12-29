import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { SplashScene } from '@/components/layout/AmbientBackground';
import { AnimatedCharacter } from '@/components/three/character/AnimatedCharacter';
import { sfx } from '@/lib/audio';

const MIN_SPLASH_MS = 2800;

/**
 * Animated splash: the 3D guide waves while coins and gems orbit, then the app
 * dissolves straight into authentication (or home for returning users).
 */
export default function Splash({ standalone = false }: { standalone?: boolean }) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const reduce = useAppStore((s) => s.reducedMotion);
  const [ready, setReady] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const [wave, setWave] = useState(0);
  const startedAt = useRef(Date.now());
  const navigated = useRef(false);

  useEffect(() => {
    const t1 = setTimeout(() => setMinElapsed(true), MIN_SPLASH_MS);
    const t2 = setTimeout(() => setWave((w) => w + 1), 1100);
    const t3 = setTimeout(() => sfx.success(), 700);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  useEffect(() => {
    if (status !== 'restoring') setReady(true);
  }, [status]);

  useEffect(() => {
    if (!ready || !minElapsed || navigated.current) return;
    if (status === 'restoring') return;
    navigated.current = true;
    const target = !user ? '/auth' : !user.profileCompleted ? '/setup' : !user.onboardingCompleted ? '/tutorial' : '/app';
    // small delay so the exit animation can start
    setTimeout(() => navigate(target, { replace: true }), 60);
  }, [ready, minElapsed, status, user, navigate]);

  const letters = useMemo(() => 'VoicePlay'.split(''), []);
  const exit = ready && minElapsed && status !== 'restoring';
  void standalone;

  return (
    <motion.div className="absolute inset-0 flex flex-col items-center justify-between overflow-hidden" exit={{ opacity: 0, scale: 1.06, filter: 'blur(8px)' }} transition={{ duration: 0.7, ease: [0.4, 0, 0.2, 1] }}>
      <SplashScene>
        <AnimatedCharacter guideKey="luna" anim={wave ? 'wave' : 'idle'} animationKey={wave} reduced={reduce} scale={1.05} />
      </SplashScene>

      <div className="pointer-events-none relative z-10 flex flex-col items-center pt-[calc(env(safe-area-inset-top)+56px)]">
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.6 }} className="mb-3">
          <Logo />
        </motion.div>
        <h1 className="flex items-end gap-0.5 text-[40px] font-black tracking-tight" aria-label="VoicePlay">
          {letters.map((ch, i) => (
            <motion.span
              key={i}
              className={i < 5 ? 'text-gradient-brand' : 'text-gradient-gold'}
              initial={{ opacity: 0, y: 24, rotateX: -80 }}
              animate={{ opacity: 1, y: 0, rotateX: 0 }}
              transition={{ delay: 0.35 + i * 0.05, type: 'spring', stiffness: 300, damping: 18 }}
              style={{ display: 'inline-block' }}
            >
              {ch}
            </motion.span>
          ))}
        </h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }} className="mt-1 text-[14px] font-medium text-muted">
          {t('splash.tagline')}
        </motion.p>
      </div>

      <div className="relative z-10 flex flex-col items-center gap-4 pb-[calc(env(safe-area-inset-bottom)+40px)]">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="text-[12px] text-muted">
          {status === 'restoring' ? t('splash.loading') : ' '}
        </motion.div>
        <div className="h-1 w-28 overflow-hidden rounded-full bg-white/10">
          <motion.div className="h-full rounded-full bg-gradient-to-r from-brand via-violet to-gold" initial={{ x: '-100%' }} animate={{ x: exit ? '100%' : '0%' }} transition={{ duration: exit ? 0.5 : 1.8, ease: 'easeInOut' }} />
        </div>
      </div>

      <AnimatePresence>{exit && <motion.div key="f" className="absolute inset-0 z-20 bg-midnight" initial={{ opacity: 0 }} animate={{ opacity: 0 }} />}</AnimatePresence>
    </motion.div>
  );
}

export function Logo({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#D3B6FF" />
          <stop offset="1" stopColor="#923BFF" />
        </linearGradient>
        <linearGradient id="cg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE29A" />
          <stop offset="1" stopColor="#D8AD55" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="#1B1430" stroke="#322A4D" />
      <rect x="21" y="15" width="22" height="28" rx="11" fill="url(#lg)" />
      <rect x="15" y="27" width="6" height="12" rx="3" fill="#B66AFF" />
      <rect x="43" y="27" width="6" height="12" rx="3" fill="#B66AFF" />
      <rect x="27" y="42" width="10" height="9" rx="4" fill="#B66AFF" />
      <circle cx="47" cy="45" r="9" fill="url(#cg)" />
      <circle cx="47" cy="45" r="5.5" fill="none" stroke="#FFF3CF" strokeWidth="1.5" opacity="0.8" />
    </svg>
  );
}
