import { create } from 'zustand';
import type { GuideKey } from '@/lib/types';

export type GuideAnimation =
  | 'idle'
  | 'wave'
  | 'talk'
  | 'pointLeft'
  | 'pointRight'
  | 'pointDown'
  | 'celebrate'
  | 'think'
  | 'surprised'
  | 'happy'
  | 'sad'
  | 'confused'
  | 'sleep';

export interface GuideStep {
  /** Speech bubble text (already translated). */
  text: string;
  /** Animation to play while this step is shown. */
  animation?: GuideAnimation;
  /** CSS selector of an element to spotlight (data-guide="..."). */
  highlight?: string;
  /** Where the character stands. */
  placement?: 'left' | 'right' | 'bottom' | 'center';
  /** How the highlighted element is scrolled into view: centred, or at the top so the guide below stays clear. */
  scroll?: 'center' | 'top';
  /** Called when leaving this step. */
  onLeave?: () => void;
  /** Auto advance after ms (optional). */
  autoAdvanceMs?: number;
  /** Override label for the primary button. */
  actionLabel?: string;
}

interface GuideOptions {
  guideKey?: GuideKey;
  onComplete?: () => void;
  onSkip?: () => void;
  /** Show Next/Skip controls; false for passive appearances (e.g. reward celebrations). */
  controls?: boolean;
  /** Auto exit after the last step instead of waiting. */
  autoExit?: boolean;
}

type Phase = 'closed' | 'entering' | 'talking' | 'exiting';

interface GuideState {
  open: boolean;
  phase: Phase;
  guideKey: GuideKey;
  steps: GuideStep[];
  index: number;
  controls: boolean;
  /** bumps when a one-shot animation is requested */
  animation: GuideAnimation;
  animationKey: number;
  /** opaque token so the 3D view can restart its entrance */
  session: number;
  highlight: string | null;
  /** true while the speech bubble is still typing: the character talks */
  speaking: boolean;
  /** bounds of the highlighted element as fractions of the app frame: its centre is what the character points at */
  target: { x: number; y: number; top: number; bottom: number } | null;
  start: (steps: GuideStep[], opts?: GuideOptions) => void;
  next: () => void;
  prev: () => void;
  skip: () => void;
  play: (animation: GuideAnimation) => void;
  arrived: () => void;
  exited: () => void;
}

let completeCb: (() => void) | null = null;
let skipCb: (() => void) | null = null;
let autoExit = false;

/**
 * Controller for the 3D guide character overlay. Screens call `start()` with steps;
 * the overlay walks the character in from the side, animates it, and walks it out.
 */
export const useGuideStore = create<GuideState>((set, get) => {
  const finish = (skipped: boolean) => {
    const cb = skipped ? skipCb : completeCb;
    completeCb = null;
    skipCb = null;
    set({ phase: 'exiting', highlight: null, open: true, speaking: false, target: null });
    // If no view is mounted to report the exit, make sure we still close.
    setTimeout(() => {
      if (useGuideStore.getState().phase === 'exiting') set({ open: false, phase: 'closed', steps: [] });
    }, 2500);
    cb?.();
  };

  return {
    open: false,
    phase: 'closed',
    guideKey: 'luna',
    steps: [],
    index: 0,
    controls: true,
    animation: 'idle',
    animationKey: 0,
    session: 0,
    highlight: null,
    speaking: false,
    target: null,

    start: (steps, opts) => {
      if (!steps.length) {
        opts?.onComplete?.();
        return;
      }
      completeCb = opts?.onComplete ?? null;
      skipCb = opts?.onSkip ?? null;
      autoExit = opts?.autoExit ?? false;
      const first = steps[0];
      set({
        open: true,
        phase: 'entering',
        steps,
        index: 0,
        controls: opts?.controls ?? true,
        guideKey: opts?.guideKey ?? useGuideStore.getState().guideKey ?? 'luna',
        animation: first.animation ?? 'talk',
        animationKey: get().animationKey + 1,
        session: get().session + 1,
        highlight: first.highlight ?? null,
      });
    },

    arrived: () => {
      if (get().phase !== 'entering') return;
      const step = get().steps[get().index];
      set({ phase: 'talking' });
      // Entrance always begins with a wave, then the step's own animation.
      set({ animation: 'wave', animationKey: get().animationKey + 1 });
      setTimeout(() => {
        const s = get();
        if (s.phase === 'talking' && s.animation === 'wave') set({ animation: step?.animation ?? 'talk', animationKey: s.animationKey + 1 });
      }, 1400);
      if (step?.autoAdvanceMs) {
        setTimeout(() => {
          const s = get();
          if (s.phase === 'talking' && s.steps[s.index] === step) s.next();
        }, step.autoAdvanceMs);
      }
    },

    play: (animation) => set({ animation, animationKey: get().animationKey + 1 }),

    next: () => {
      const s = get();
      if (s.phase !== 'talking') return;
      const current = s.steps[s.index];
      current?.onLeave?.();
      const nextIndex = s.index + 1;
      if (nextIndex >= s.steps.length) {
        finish(false);
        return;
      }
      const step = s.steps[nextIndex];
      set({ index: nextIndex, animation: step.animation ?? 'talk', animationKey: s.animationKey + 1, highlight: step.highlight ?? null });
      if (step.autoAdvanceMs) {
        setTimeout(() => {
          const st = get();
          if (st.phase === 'talking' && st.steps[st.index] === step) st.next();
        }, step.autoAdvanceMs);
      }
    },

    prev: () => {
      const s = get();
      if (s.phase !== 'talking' || s.index === 0) return;
      const step = s.steps[s.index - 1];
      set({ index: s.index - 1, animation: step.animation ?? 'talk', animationKey: s.animationKey + 1, highlight: step.highlight ?? null });
    },

    skip: () => {
      if (get().phase === 'closed') return;
      finish(true);
    },

    exited: () => {
      if (get().phase !== 'exiting') return;
      set({ open: false, phase: 'closed', steps: [], highlight: null });
      if (autoExit) {
        autoExit = false;
      }
    },
  };
});
