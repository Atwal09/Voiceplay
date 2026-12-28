import { useCallback, useRef } from 'react';
import { useMotionValue, useSpring, useTransform, type MotionValue } from 'motion/react';
import { useReducedMotion } from '@/stores/app';

/**
 * Pointer/touch tilt for cards. Returns motion values and handlers to spread on a motion.div:
 * `style={{ rotateX, rotateY, transformPerspective: 900 }}` and `{...handlers}`.
 */
export function useTilt(max = 10) {
  const reduce = useReducedMotion();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const sx = useSpring(px, { stiffness: 180, damping: 18, mass: 0.4 });
  const sy = useSpring(py, { stiffness: 180, damping: 18, mass: 0.4 });
  const rotateX = useTransform(sy, [0, 1], [max, -max]);
  const rotateY = useTransform(sx, [0, 1], [-max, max]);
  // Glare position follows the pointer
  const glareX = useTransform(sx, (v) => `${v * 100}%`);
  const glareY = useTransform(sy, (v) => `${v * 100}%`);
  const ref = useRef<HTMLElement | null>(null);

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (reduce) return;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      px.set((e.clientX - r.left) / r.width);
      py.set((e.clientY - r.top) / r.height);
    },
    [px, py, reduce],
  );
  const onPointerEnter = useCallback(() => {
    if (ref.current) ref.current.style.transition = 'none';
  }, []);
  const onPointerLeave = useCallback(() => {
    px.set(0.5);
    py.set(0.5);
  }, [px, py]);

  const setRef = useCallback((el: HTMLElement | null) => { ref.current = el; }, []);

  return {
    ref: setRef,
    rotateX,
    rotateY,
    glareX,
    glareY,
    handlers: { onPointerMove, onPointerEnter, onPointerLeave },
    perspective: 900 as number,
    glareStyle: { left: glareX, top: glareY } as { left: MotionValue<string>; top: MotionValue<string> },
  };
}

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
