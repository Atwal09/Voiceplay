import { motion } from 'motion/react';
import { useTilt } from '@/hooks/useMotion';
import { useReducedMotion } from '@/stores/app';
import { isNativeApp } from '@/lib/native';
import { cn, hexToRgba } from '@/lib/utils';

/* ------------------------------------------------------------------ */
/*  Procedural artwork – no external images needed                     */
/* ------------------------------------------------------------------ */

const STARS = Array.from({ length: 26 }, (_, i) => ({ x: (i * 37) % 100, y: ((i * 53) % 70) + 2, r: 0.4 + ((i * 7) % 10) / 9, o: 0.3 + ((i * 11) % 7) / 10 }));

export function BannerArt({ artKey, className }: { artKey: string; className?: string }) {
  const palettes: Record<string, [string, string, string]> = {
    party: ['#5B2BB8', '#1E1246', '#F5C45E'],
    games: ['#1F6F8B', '#121A46', '#27D8E8'],
    vip: ['#6B3FA0', '#1A0F2E', '#F5C45E'],
    default: ['#4B2FA8', '#14102E', '#B66AFF'],
  };
  const [a, b, accent] = palettes[artKey] ?? palettes.default;
  const reduce = useReducedMotion();
  return (
    <svg viewBox="0 0 400 200" className={cn('h-full w-full', className)} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id={`bg-${artKey}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
        <radialGradient id={`glow-${artKey}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={accent} stopOpacity="0.9" />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="200" fill={`url(#bg-${artKey})`} />
      {STARS.map((s, i) => (
        <circle key={i} cx={s.x * 4} cy={s.y * 2} r={s.r} fill="#fff" opacity={s.o} />
      ))}
      <ellipse cx="320" cy="60" rx="110" ry="80" fill={`url(#glow-${artKey})`} opacity="0.6" />
      <path d="M0 150 Q100 110 200 140 T400 120 V200 H0Z" fill="#0B0816" opacity="0.35" />
      <path d="M0 170 Q120 130 240 160 T400 150 V200 H0Z" fill="#0B0816" opacity="0.55" />

      {!reduce && (
        <>
          <motion.circle cx="320" cy="60" r="18" fill={accent} animate={{ y: [-4, 4, -4] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }} />
          <motion.circle cx="70" cy="50" r="6" fill="#fff" opacity="0.9" animate={{ y: [0, -10, 0], opacity: [0.9, 0.4, 0.9] }} transition={{ duration: 3, repeat: Infinity }} />
          <motion.circle cx="140" cy="90" r="4" fill={accent} animate={{ y: [0, 8, 0] }} transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }} />
          <motion.circle cx="240" cy="40" r="3.5" fill="#fff" opacity="0.8" animate={{ y: [0, -8, 0] }} transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }} />
        </>
      )}

      {artKey === 'party' && (
        <g transform="translate(250 70)">
          {[-26, 0, 26].map((x, i) => (
            <motion.g key={i} animate={{ y: [0, -6, 0] }} transition={{ duration: 3 + i * 0.4, repeat: Infinity, ease: 'easeInOut' }}>
              <ellipse cx={x} cy={i === 1 ? -6 : 4} rx="13" ry="16" fill={['#F06472', '#27D8E8', '#F5C45E'][i]} opacity="0.9" />
              <path d={`M${x} ${i === 1 ? 10 : 20} q4 10 -2 22`} stroke="#fff" strokeWidth="1" fill="none" opacity="0.6" />
            </motion.g>
          ))}
        </g>
      )}
      {artKey === 'games' && (
        <g transform="translate(300 78)">
          <rect x="-34" y="-18" width="68" height="36" rx="16" fill="#0F0A22" stroke={accent} strokeWidth="2.5" />
          <rect x="-20" y="-4" width="12" height="4" rx="2" fill={accent} />
          <rect x="-14" y="-10" width="4" height="12" rx="2" fill={accent} />
          <circle cx="14" cy="-6" r="3.5" fill="#F06472" />
          <circle cx="24" cy="4" r="3.5" fill="#39C98A" />
        </g>
      )}
      {artKey === 'vip' && (
        <g transform="translate(305 75)">
          <path d="M-34 16 L-26 -18 L-10 0 L0 -24 L10 0 L26 -18 L34 16 Z" fill={accent} />
          <rect x="-34" y="16" width="68" height="10" rx="4" fill="#D8AD55" />
          <circle cx="0" cy="6" r="4" fill="#F06472" />
          <circle cx="-18" cy="8" r="3" fill="#27D8E8" />
          <circle cx="18" cy="8" r="3" fill="#27D8E8" />
        </g>
      )}
    </svg>
  );
}

const GAME_COLORS: Record<string, [string, string, string]> = {
  grid: ['#27D8E8', '#5269D9', '#0E1A2E'],
  hand: ['#F06472', '#923BFF', '#2A0F1A'],
  brain: ['#B66AFF', '#5269D9', '#160F2E'],
  letter: ['#F5C45E', '#F06472', '#2A1A0A'],
  dice: ['#39C98A', '#27D8E8', '#0B2216'],
};

export function GameArt({ icon, color, className, size = 96 }: { icon: string; color: string; className?: string; size?: number }) {
  const [a, b, bg] = GAME_COLORS[icon] ?? [color, '#923BFF', '#160F2E'];
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} aria-hidden>
      <defs>
        <linearGradient id={`ga-${icon}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
        <radialGradient id={`gb-${icon}`} cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" stopColor={hexToRgba(a, 0.35)} />
          <stop offset="1" stopColor={bg} />
        </radialGradient>
      </defs>
      <rect width="100" height="100" rx="26" fill={`url(#gb-${icon})`} />
      <circle cx="78" cy="22" r="2" fill="#fff" opacity="0.7" />
      <circle cx="18" cy="70" r="1.5" fill="#fff" opacity="0.5" />
      <circle cx="84" cy="66" r="1.2" fill="#fff" opacity="0.4" />
      <g transform="translate(50 52)" fill={`url(#ga-${icon})`} stroke="#0B0816" strokeWidth="2" strokeLinejoin="round">
        {icon === 'grid' && (
          <g>
            <rect x="-26" y="-26" width="52" height="52" rx="10" fill="#0B0816" opacity="0.35" stroke="none" />
            <path d="M-9 -26 V26 M9 -26 V26 M-26 -9 H26 M-26 9 H26" stroke={a} strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="-17.5" cy="-17.5" r="5" fill="#F06472" />
            <path d="M12 -22 l11 11 M23 -22 l-11 11" stroke="#F5C45E" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="17.5" cy="17.5" r="5" fill="#F06472" />
            <path d="M-22 12 l11 11 M-11 12 l-11 11" stroke="#F5C45E" strokeWidth="3.5" strokeLinecap="round" />
          </g>
        )}
        {icon === 'hand' && (
          <g>
            <circle cx="-16" cy="6" r="12" fill="#9AA3B8" />
            <rect x="2" y="-14" width="26" height="30" rx="5" fill="#F4F1FF" />
            <path d="M-8 -22 c8 -6 18 -4 22 4 l-6 10 c-6 4 -14 2 -18 -4z" fill="#F06472" />
          </g>
        )}
        {icon === 'brain' && (
          <g>
            <path d="M-4 -24 c-14 0 -22 10 -20 22 c-6 8 2 20 12 20 c4 6 16 6 20 0 c4 6 16 6 20 0 c10 0 18 -12 12 -20 c2 -12 -6 -22 -20 -22 c-6 -6 -18 -6 -24 0z" />
            <path d="M0 -24 V18 M-14 -14 c8 2 10 10 4 16 M14 -14 c-8 2 -10 10 -4 16" fill="none" stroke="#0B0816" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        )}
        {icon === 'letter' && (
          <g>
            <rect x="-28" y="-28" width="26" height="26" rx="6" fill="#F4F1FF" />
            <rect x="2" y="-28" width="26" height="26" rx="6" fill="#F5C45E" />
            <rect x="-13" y="2" width="26" height="26" rx="6" fill="#F06472" />
            <text x="-15" y="-9" fontSize="18" fontWeight="900" fill="#1B1430" stroke="none" fontFamily="sans-serif">W</text>
            <text x="11" y="-9" fontSize="18" fontWeight="900" fill="#1B1430" stroke="none" fontFamily="sans-serif">O</text>
            <text x="-4" y="21" fontSize="18" fontWeight="900" fill="#fff" stroke="none" fontFamily="sans-serif">?</text>
          </g>
        )}
        {icon === 'dice' && (
          <g transform="rotate(-12)">
            <rect x="-24" y="-24" width="48" height="48" rx="12" fill="#F4F1FF" />
            <circle cx="-11" cy="-11" r="5" fill="#1B1430" />
            <circle cx="11" cy="11" r="5" fill="#1B1430" />
            <circle cx="11" cy="-11" r="5" fill="#F06472" />
            <circle cx="-11" cy="11" r="5" fill="#F06472" />
          </g>
        )}
      </g>
    </svg>
  );
}

/** Fallback room cover derived from the room's background key. */
export function CoverArt({ backgroundKey, color, className }: { backgroundKey: string | null; color?: string | null; className?: string }) {
  const palettes: Record<string, [string, string]> = {
    aurora: ['#1F6F8B', '#3B1D6E'],
    nebula: ['#3B1D6E', '#0F0A22'],
    sunset: ['#7A2E4A', '#2A1240'],
    forest: ['#1F5E4A', '#0B2216'],
    ocean: ['#1F3B5E', '#0E1A3A'],
    gold: ['#5E4A1F', '#2A1A0A'],
  };
  const [a, b] = palettes[backgroundKey ?? 'nebula'] ?? [color ?? '#3B1D6E', '#0F0A22'];
  return (
    <svg viewBox="0 0 400 200" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id={`cv-${backgroundKey}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <rect width="400" height="200" fill={`url(#cv-${backgroundKey})`} />
      {STARS.map((s, i) => (
        <circle key={i} cx={s.x * 4} cy={s.y * 2} r={s.r} fill="#fff" opacity={s.o} />
      ))}
      <circle cx="320" cy="60" r="40" fill="#fff" opacity="0.08" />
      <circle cx="320" cy="60" r="26" fill="#fff" opacity="0.1" />
      <path d="M0 150 Q100 110 200 140 T400 120 V200 H0Z" fill="#0B0816" opacity="0.4" />
    </svg>
  );
}

/** Tilt wrapper for cards: subtle 3D tilt + moving glare on pointer devices. */
export function TiltCard({ children, className, glare = true, maxTilt = 8 }: { children: React.ReactNode; className?: string; glare?: boolean; maxTilt?: number }) {
  const tilt = useTilt(maxTilt);
  const reduce = useReducedMotion();
  const interactive = !reduce && !isNativeApp();
  return (
    <motion.div ref={tilt.ref} {...(interactive ? tilt.handlers : {})} style={{ rotateX: interactive ? tilt.rotateX : 0, rotateY: interactive ? tilt.rotateY : 0, transformPerspective: 900, transformStyle: 'preserve-3d' }} className={cn('relative', className)}>
      {children}
      {glare && interactive && (
        <motion.div className="pointer-events-none absolute inset-0 rounded-[inherit]" style={{ ...tilt.glareStyle, background: 'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.18), transparent 45%)', transform: 'translate(-50%, -50%)', width: '100%', height: '100%' }} />
      )}
    </motion.div>
  );
}
