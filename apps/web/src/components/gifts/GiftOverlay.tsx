import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Canvas } from '@react-three/fiber';
import { useGiftStore, TIER_COLORS, type GiftAnimation } from '@/stores/gifts';
import { useAppStore } from '@/stores/app';
import { GiftStage, POP_AT } from '@/components/three/gifts/GiftStage';
import { Avatar } from '@/components/ui/Avatar';
import { sfx } from '@/lib/audio';
import { cn } from '@/lib/utils';
import { useBackOverlay } from '@/components/ui/Overlays';

/** Small 2D gift: a flying banner with sparkles (does not interrupt the room). */
function GiftBanner({ item, onDone }: { item: GiftAnimation; onDone: () => void }) {
  const { t } = useTranslation();
  const tier = TIER_COLORS[item.gift.tier] ?? TIER_COLORS.common;
  useEffect(() => {
    sfx.giftSmall();
    const t = setTimeout(onDone, 2800);
    return () => clearTimeout(t);
  }, [onDone]);
  const label = item.mine ? t('gifts.sentTo', { gift: item.gift.name, name: item.receiver?.nickname ?? '' }) : t('gifts.received', { name: item.sender?.nickname ?? '', gift: item.gift.name });
  return (
    <motion.div
      initial={{ x: 120, opacity: 0, scale: 0.9 }}
      animate={{ x: 0, opacity: 1, scale: 1 }}
      exit={{ x: -120, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
      className="pointer-events-none absolute top-[18%] z-[75] flex start-4 end-4 items-center gap-3 rounded-2xl border px-3 py-2 backdrop-blur-xl"
      style={{ background: `linear-gradient(90deg, ${tier.from}33, ${tier.to}22)`, borderColor: `${tier.glow}66`, boxShadow: `0 10px 40px -10px ${tier.glow}80` }}
    >
      <Avatar src={(item.mine ? item.receiver?.avatarUrl : item.sender?.avatarUrl) ?? null} name={item.mine ? item.receiver?.nickname : item.sender?.nickname} size={36} />
      <motion.span className="text-3xl" animate={{ rotate: [0, -12, 12, 0], scale: [1, 1.2, 1] }} transition={{ duration: 1.2, repeat: Infinity }}>
        {item.gift.icon ?? '🎁'}
      </motion.span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold text-ink">{label}</p>
        <p className="text-[11px] text-muted">
          {item.quantity > 1 ? `×${item.quantity} · ` : ''}
          <span className="font-bold" style={{ color: tier.glow }}>{item.gift.tier.toUpperCase()}</span>
        </p>
      </div>
      {[0, 1, 2, 3, 4].map((i) => (
        <motion.span
          key={i}
          className="absolute h-1.5 w-1.5 rounded-full"
          style={{ background: tier.glow, left: `${15 + i * 18}%`, top: 0 }}
          animate={{ y: [0, -18, -6], opacity: [0, 1, 0], scale: [0.5, 1.2, 0.4] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.15 }}
        />
      ))}
    </motion.div>
  );
}

/** Full-screen 3D gift box opening for 3D gifts. */
function BigGift({ item, onDone }: { item: GiftAnimation; onDone: () => void }) {
  const { t } = useTranslation();
  const reduce = useAppStore((s) => s.reducedMotion);
  const tier = TIER_COLORS[item.gift.tier] ?? TIER_COLORS.common;
  const [held, setHeld] = useState(false);
  const [phase, setPhase] = useState<'drop' | 'shake' | 'pop' | 'rise' | 'hold'>('drop');
  const canDismiss = useRef(false);
  const [dismissable, setDismissable] = useState(false);
  const doneRef = useRef(false);
  const finish = () => {
    if (doneRef.current || !canDismiss.current) return;
    doneRef.current = true;
    onDone();
  };
  useBackOverlay(true, finish);

  useEffect(() => {
    sfx.giftBig();
    const a = setTimeout(() => {
      canDismiss.current = true;
      setDismissable(true);
    }, (POP_AT + 0.6) * 1000);
    const b = setTimeout(() => {
      canDismiss.current = true;
      onDone();
    }, reduce ? 3200 : 5600);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const other = item.mine ? item.receiver : item.sender;
  const title = item.mine ? t('gifts.sentTo', { gift: item.gift.name, name: other?.nickname ?? '' }) : t('gifts.received', { name: other?.nickname ?? '', gift: item.gift.name });

  return (
    <motion.div
      className="absolute inset-0 z-[75] flex flex-col items-center justify-end overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.08 }}
      transition={{ duration: 0.35 }}
      onClick={finish}
      data-no-swipe
    >
      {/* ambient backdrop in the gift's colours */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(70% 55% at 50% 42%, ${tier.from}55 0%, ${tier.to}22 40%, rgba(7,5,13,0.94) 78%),
            radial-gradient(40% 30% at 50% 90%, ${tier.glow}44 0%, transparent 70%)`,
        }}
      />
      <div className="absolute inset-0 bg-[#07050d]/45" />
      <div className="absolute inset-0 bg-noise" />

      <div className="absolute inset-0">
        <Canvas
          dpr={[1, 1.75]}
          gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
          camera={{ position: [0, 1.5, 7.4], fov: 36, near: 0.1, far: 60 }}
          style={{ pointerEvents: 'none' }}
          frameloop={reduce ? 'demand' : 'always'}
        >
          <GiftStage gift={item.gift} onProgress={(p) => { setPhase(p); if (p === 'hold') setHeld(true); }} />
        </Canvas>
      </div>

      {/* caption */}
      <div className="relative z-10 flex w-full flex-col items-center px-6 pb-[calc(env(safe-area-inset-bottom)+36px)] pt-6">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.9 }}
          animate={held || phase === 'rise' ? { opacity: 1, y: 0, scale: 1 } : {}}
          transition={{ type: 'spring', stiffness: 320, damping: 24 }}
          className="flex flex-col items-center gap-3 text-center"
        >
          <div className="flex items-center gap-2">
            {other && <Avatar src={other.avatarUrl} name={other.nickname} size={30} />}
            <span className="rounded-full border px-3 py-1 text-[12px] font-semibold backdrop-blur-md" style={{ borderColor: `${tier.glow}88`, color: tier.glow, background: `${tier.glow}1a` }}>
              {item.gift.tier.toUpperCase()}
              {item.quantity > 1 ? ` · ×${item.quantity}` : ''}
            </span>
          </div>
          <motion.h2 key={item.gift.id} className="text-[28px] font-black leading-tight tracking-tight text-gradient-gold drop-shadow-[0_4px_20px_rgba(245,196,94,0.35)]">
            {item.gift.name}
          </motion.h2>
          <p className="max-w-[300px] text-[13px] font-medium text-ink/80">{title}</p>
          <AnimatePresence>
            {dismissable && (
              <motion.span initial={{ opacity: 0 }} animate={{ opacity: [0.5, 1, 0.5] }} transition={{ duration: 1.6, repeat: Infinity }} className="mt-1 text-[11px] text-muted">
                {t('common.close')}
              </motion.span>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </motion.div>
  );
}

/** Global gift animation queue. */
export function GiftOverlay() {
  const current = useGiftStore((s) => s.current);
  const complete = useGiftStore((s) => s.complete);
  const big = current && current.gift.kind === '3d' && !current.mine;
  return (
    <AnimatePresence>
      {current && (big ? <BigGift key={current.id} item={current!} onDone={complete} /> : <GiftBanner key={current.id} item={current!} onDone={complete} />)}
    </AnimatePresence>
  );
}

export const giftTierClass = (tier: string) => cn(tier === 'legendary' && 'border-gold/60 shadow-glow-gold', tier === 'epic' && 'border-violet/60', tier === 'rare' && 'border-aqua/50');
