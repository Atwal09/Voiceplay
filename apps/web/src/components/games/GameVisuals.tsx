import { Brain, Dices, Gamepad2, Grid3x3, Hand, SpellCheck2, type LucideIcon } from 'lucide-react';

export interface GameVisualTheme {
  image: string;
  icon: LucideIcon;
  /** Rich card body gradient */
  cardGradient: string;
  /** Soft accent glow / pill tint */
  accent: string;
  /** Overlay gradient from image bottom into card body */
  scrim: string;
  /** Button gradient for active primary CTA */
  ctaGradient: string;
}

const THEMES: Record<string, GameVisualTheme> = {
  ttt: {
    image: '/games/ttt.jpg',
    icon: Grid3x3,
    cardGradient: 'linear-gradient(135deg, #fff5f0 0%, #ffe6d6 55%, #ffd9c7 100%)',
    accent: '#e85d4a',
    scrim: 'linear-gradient(to top, rgba(64, 24, 18, 0.72) 0%, rgba(64, 24, 18, 0.16) 50%, transparent 100%)',
    ctaGradient: 'linear-gradient(135deg, #f26b4e 0%, #e0485c 100%)',
  },
  rps: {
    image: '/games/rps.jpg',
    icon: Hand,
    cardGradient: 'linear-gradient(135deg, #faf3ff 0%, #f1defe 55%, #f8d4f0 100%)',
    accent: '#9b4de0',
    scrim: 'linear-gradient(to top, rgba(46, 16, 78, 0.72) 0%, rgba(46, 16, 78, 0.16) 50%, transparent 100%)',
    ctaGradient: 'linear-gradient(135deg, #9b4de0 0%, #d9469f 100%)',
  },
  quiz: {
    image: '/games/quiz.jpg',
    icon: Brain,
    cardGradient: 'linear-gradient(135deg, #f0f6ff 0%, #dceaff 55%, #d2f3fb 100%)',
    accent: '#3b6ef0',
    scrim: 'linear-gradient(to top, rgba(16, 30, 82, 0.72) 0%, rgba(16, 30, 82, 0.16) 50%, transparent 100%)',
    ctaGradient: 'linear-gradient(135deg, #4361ee 0%, #0ea5c6 100%)',
  },
  word: {
    image: '/games/word.jpg',
    icon: SpellCheck2,
    cardGradient: 'linear-gradient(135deg, #effff9 0%, #d4f7ea 55%, #c7f0ea 100%)',
    accent: '#15997d',
    scrim: 'linear-gradient(to top, rgba(10, 56, 49, 0.72) 0%, rgba(10, 56, 49, 0.16) 50%, transparent 100%)',
    ctaGradient: 'linear-gradient(135deg, #16a37f 0%, #0e8896 100%)',
  },
  ludo: {
    image: '/games/ludo.jpg',
    icon: Dices,
    cardGradient: 'linear-gradient(135deg, #fff6ec 0%, #ffe3c8 55%, #ecd8ff 100%)',
    accent: '#d96b27',
    scrim: 'linear-gradient(to top, rgba(66, 28, 12, 0.72) 0%, rgba(66, 28, 12, 0.18) 50%, transparent 100%)',
    ctaGradient: 'linear-gradient(135deg, #f07d2c 0%, #9b51e0 100%)',
  },
};

const FALLBACK: GameVisualTheme = {
  image: '/games/quiz.jpg',
  icon: Gamepad2,
  cardGradient: 'linear-gradient(135deg, #fdfbf6 0%, #f3ede0 100%)',
  accent: '#8c6239',
  scrim: 'linear-gradient(to top, rgba(38, 33, 27, 0.72) 0%, transparent 100%)',
  ctaGradient: 'linear-gradient(135deg, #8c6239 0%, #b5854f 100%)',
};

export function getGameTheme(key: string): GameVisualTheme {
  return THEMES[key] ?? FALLBACK;
}
