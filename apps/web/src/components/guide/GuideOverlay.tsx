import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { useGuideStore, type GuideStep } from '@/stores/guide';
import { useAppStore } from '@/stores/app';
import { CharacterCanvas, type Placement } from '@/components/three/character/CharacterCanvas';
import { Button } from '@/components/ui/Button';
import { useBackOverlay } from '@/components/ui/Overlays';
import { cn } from '@/lib/utils';
import { sfx } from '@/lib/audio';

/** Typewriter text for the speech bubble. While it types, the guide is speaking. */
function TypedText({ text, speed = 18, onDone }: { text: string; speed?: number; onDone?: () => void }) {
  const [shown, setShown] = useState(0);
  const reduce = useAppStore((s) => s.reducedMotion);
  useEffect(() => {
    setShown(0);
    if (reduce) {
      setShown(text.length);
      onDone?.();
      return;
    }
    useGuideStore.setState({ speaking: true });
    let i = 0;
    let last = 0;
    let raf = 0;
    const tick = (t: number) => {
      if (t - last >= speed) {
        last = t;
        i += 1;
        setShown(i);
        if (i % 3 === 0) sfx.tick();
      }
      if (i < text.length) raf = requestAnimationFrame(tick);
      else {
        useGuideStore.setState({ speaking: false });
        onDone?.();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      useGuideStore.setState({ speaking: false });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, speed, reduce]);
  return <span>{text.slice(0, shown)}</span>;
}

/** Dimmed layer with a glowing cut-out around a target element. Its bounds are published so the guide can point at it. */
function Spotlight({ selector, scroll = 'center' }: { selector: string; scroll?: 'center' | 'top' }) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const reduce = useAppStore((s) => s.reducedMotion);
  useLayoutEffect(() => {
    const frame = document.getElementById('app-frame');
    if (!frame) return;
    const el = frame.querySelector<HTMLElement>(selector);
    if (!el) {
      setRect(null);
      useGuideStore.setState({ target: null });
      return;
    }
    const update = () => {
      const r = el.getBoundingClientRect();
      const f = frame.getBoundingClientRect();
      setRect(new DOMRect(r.left - f.left, r.top - f.top, r.width, r.height));
      const next = { x: (r.left - f.left + r.width / 2) / f.width, y: (r.top - f.top + r.height / 2) / f.height, top: (r.top - f.top) / f.height, bottom: (r.bottom - f.top) / f.height };
      const cur = useGuideStore.getState().target;
      if (!cur || Math.abs(cur.x - next.x) > 0.003 || Math.abs(cur.y - next.y) > 0.003) useGuideStore.setState({ target: next });
    };
    update();
    // The page underneath scrolls, so bring the target into view and follow it while it moves.
    el.scrollIntoView({ block: scroll, inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    frame.addEventListener('scroll', update, true);
    const timers = [120, 300, 520, 800, 1400].map((ms) => setTimeout(update, ms));
    return () => {
      ro.disconnect();
      frame.removeEventListener('scroll', update, true);
      timers.forEach(clearTimeout);
      useGuideStore.setState({ target: null });
    };
  }, [selector, scroll, reduce]);

  if (!rect) return <div className="absolute inset-0 z-[55] bg-[#3e3220]/35" />;
  const pad = 8;
  const style = { left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 };
  return (
    <div className="absolute inset-0 z-[55] pointer-events-none">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        className="absolute rounded-2xl"
        style={{
          ...style,
          boxShadow: '0 0 0 9999px rgba(62,50,32,0.62), 0 0 0 2px #b5854f, 0 0 28px 4px rgba(185,133,79,0.5), inset 0 0 24px rgba(185,133,79,0.2)',
        }}
      >
        <motion.div
          className="absolute inset-0 rounded-2xl border-2 border-violet"
          animate={{ opacity: [0.9, 0.3, 0.9], scale: [1, 1.06, 1] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        />
      </motion.div>
    </div>
  );
}

/**
 * The guide character experience: a real 3D character walks in from the side of the screen,
 * talks through a speech bubble, points at highlighted UI and walks out when done.
 */
export function GuideOverlay() {
  const { t } = useTranslation();
  const guide = useGuideStore();
  const reduce = useAppStore((s) => s.reducedMotion);
  useBackOverlay(guide.open, () => useGuideStore.getState().skip());

  if (!guide.open) return null;
  const step: GuideStep | undefined = guide.steps[guide.index];
  const placement: Placement = step?.placement ?? 'right';
  const isLeft = placement === 'left';
  const isLow = placement === 'bottom' || placement === 'center';
  const showControls = guide.controls && guide.phase === 'talking';
  const isLast = guide.index >= guide.steps.length - 1;
  const anim = guide.phase === 'talking' ? guide.animation : 'idle';
  // The bubble sits just under the spotlighted element, always above the guide's head and on the far side of the screen.
  const bubbleTop = guide.target ? Math.min(0.36, Math.max(0.12, guide.target.bottom + 0.03)) : 0.16;

  const bubble = (
    <motion.div
      key={`${guide.session}-${guide.index}`}
      initial={{ opacity: 0, y: 16, scale: 0.85 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 380, damping: 26, delay: 0.25 }}
      className={cn(
        'absolute z-[58]',
        // Above the character's head when it stands centre-stage, otherwise the top corner opposite it
        // (physical sides: `placement` already names the side of the screen the guide stands on).
        isLow ? 'bottom-[57%] left-1/2 w-[min(80%,320px)] -translate-x-1/2' : isLeft ? 'left-[36%] w-[min(62%,300px)]' : 'right-[36%] w-[min(62%,300px)]',
      )}
      style={isLow ? { transform: undefined } : { top: `${bubbleTop * 100}%` }}
    >
      <div className="relative rounded-3xl border border-brand/40 bg-white/95 px-5 py-4 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.8)] backdrop-blur-md">
        <span className="absolute top-6 h-4 w-4 rotate-45 border-b border-e border-brand/40 bg-white" style={isLow ? { bottom: -8, top: 'auto', left: '50%', marginLeft: -8, transform: 'rotate(45deg)' } : isLeft ? { left: -8, transform: 'rotate(45deg)' } : { right: -8, transform: 'rotate(45deg)' }} />
        <p className="text-[15px] font-medium leading-relaxed text-ink min-h-[44px]">
          <TypedText text={step?.text ?? ''} />
        </p>
        <div className="mt-3 flex items-center justify-between gap-2">
          {!isLast && (
            <span className="flex gap-1">
              {guide.steps.map((_, i) => (
                <span key={i} className={cn('h-1.5 rounded-full transition-all duration-300', i === guide.index ? 'w-5 bg-violet' : i < guide.index ? 'w-1.5 bg-violet/60' : 'w-1.5 bg-white/20')} />
              ))}
            </span>
          )}
          {showControls && (
            <div className={cn('flex items-center gap-2', isLast && 'w-full justify-between')}>
              <button
                onClick={() => guide.skip()}
                className="h-9 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold text-muted hover:text-ink"
              >
                {t('tutorial.skipTour')}
              </button>
              <Button size="sm" onClick={() => guide.next()} className="ps-4 pe-3">
                {step?.actionLabel ?? (isLast ? t('tutorial.start') : t('common.next'))}
              </Button>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );

  return (
    <>
      <AnimatePresence>{guide.phase !== 'entering' && step?.highlight && <Spotlight key={step.highlight} selector={step.highlight} scroll={step.scroll} />}</AnimatePresence>
      {guide.phase !== 'entering' && !step?.highlight && <div className="absolute inset-0 z-[52] bg-[#3e3220]/20" />}
      <div key={guide.session} className="absolute inset-0 z-[56]">
        <CharacterCanvas
          guideKey={guide.guideKey}
          placement={placement}
          phase={guide.phase === 'closed' ? 'static' : guide.phase}
          anim={anim}
          animationKey={guide.animationKey}
          reduced={reduce}
          // Gestures are authored for a guide on the right; mirror them when it stands on the left.
          flip={isLeft}
          scale={isLow ? 1.55 : 1.35}
          onArrived={() => guide.arrived()}
          onExited={() => guide.exited()}
        />
      </div>
      {guide.phase === 'talking' && bubble}
      {guide.phase === 'entering' && !reduce && (
        <motion.div key="trail" className="absolute inset-0 z-[54] pointer-events-none" initial={{ opacity: 0 }} animate={{ opacity: [0, 0.6, 0] }} transition={{ duration: 1.2 }}>
          <div className={cn('absolute bottom-[8%] h-24 w-[45%]', isLeft ? 'left-0 bg-gradient-to-r from-brand/30 to-transparent' : 'right-0 bg-gradient-to-l from-brand/30 to-transparent')} style={{ filter: 'blur(20px)' }} />
        </motion.div>
      )}
    </>
  );
}
