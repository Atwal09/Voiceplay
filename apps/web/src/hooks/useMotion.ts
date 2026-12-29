import { useCallback } from 'react';
import { useMotionValue, useSpring } from 'motion/react';
import { useReducedMotion } from '@/stores/app';

/** Animated number that eases towards its target. */
export function useCountUp(target: number, duration = 0.8) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(target);
  const spring = useSpring(mv, { stiffness: 60, damping: 20, mass: 1 });
  if (reduce) mv.jump(target);
  else mv.set(target);
  return spring;
}

export function useHaptic() {
  return useCallback((pattern: number | number[] = 10) => {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern);
    } catch {
      /* unsupported */
    }
  }, []);
}
