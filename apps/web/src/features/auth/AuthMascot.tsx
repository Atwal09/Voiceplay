import type { CSSProperties } from 'react';

interface FloatingIcon {
  name: string;
  src: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  amp: number;
  dur: number;
  delay: number;
}

const FLOATING_ICONS: FloatingIcon[] = [
  { name: 'waveform', src: '/auth/icon_waveform.png', leftPct: 27.467, topPct: 8.9, widthPct: 19.067, heightPct: 11.5, amp: 7, dur: 3.6, delay: 0.0 },
  { name: 'dice', src: '/auth/icon_dice.png', leftPct: 54.133, topPct: 9.8, widthPct: 14.0, heightPct: 9.7, amp: 8, dur: 4.1, delay: 0.6 },
  { name: 'note_purple', src: '/auth/icon_note_purple.png', leftPct: 84.533, topPct: 24.6, widthPct: 8.133, heightPct: 6.7, amp: 7, dur: 3.3, delay: 1.1 },
  { name: 'heart_small', src: '/auth/icon_heart_small.png', leftPct: 82.533, topPct: 33.8, widthPct: 9.867, heightPct: 7.3, amp: 6, dur: 3.8, delay: 0.3 },
  { name: 'emoji_laugh', src: '/auth/icon_emoji_laugh.png', leftPct: 83.467, topPct: 44.0, widthPct: 9.6, heightPct: 6.8, amp: 7, dur: 3.5, delay: 1.5 },
  { name: 'star_blue', src: '/auth/icon_star_blue.png', leftPct: 84.8, topPct: 54.3, widthPct: 8.8, heightPct: 6.6, amp: 8, dur: 4.0, delay: 0.8 },
  { name: 'sparkle_left_1', src: '/auth/icon_sparkle_left_1.png', leftPct: 10.333, topPct: 35.0, widthPct: 4.067, heightPct: 3.9, amp: 5, dur: 2.9, delay: 0.4 },
  { name: 'note_blue', src: '/auth/icon_note_blue.png', leftPct: 8.533, topPct: 40.1, widthPct: 9.133, heightPct: 8.2, amp: 8, dur: 3.7, delay: 1.2 },
  { name: 'sparkle_left_2', src: '/auth/icon_sparkle_left_2.png', leftPct: 15.2, topPct: 49.5, widthPct: 3.467, heightPct: 2.7, amp: 5, dur: 2.7, delay: 1.7 },
  { name: 'heart_big', src: '/auth/icon_heart_big.png', leftPct: 8.0, topPct: 54.0, widthPct: 16.133, heightPct: 11.6, amp: 7, dur: 4.2, delay: 0.5 },
  { name: 'note_yellow', src: '/auth/icon_note_yellow.png', leftPct: 26.0, topPct: 55.4, widthPct: 5.6, heightPct: 6.7, amp: 6, dur: 3.2, delay: 0.9 },
  { name: 'star_gold', src: '/auth/icon_star_gold.png', leftPct: 16.533, topPct: 66.5, widthPct: 8.667, heightPct: 6.9, amp: 7, dur: 3.9, delay: 1.4 },
];

const PAW = {
  src: '/auth/paw_wave.png',
  leftPct: 71.733,
  topPct: 49.3,
  widthPct: 12.533,
  heightPct: 9.9,
  originX: 29.8,
  originY: 79.8,
};

interface AuthMascotProps {
  reduced?: boolean;
}

export function AuthMascot({ reduced = false }: AuthMascotProps) {
  return (
    <div
      className="relative mx-auto aspect-[3/4] w-[224px] select-none overflow-hidden rounded-[28px] shadow-[0_16px_38px_-14px_rgba(92,70,130,0.28)] ring-1 ring-white/70"
      aria-label="VoicePlay mascot"
    >
      {/* Clean base character artwork (icons & static paw cleanly removed) */}
      <img
        src="/auth/mascot_base.jpg"
        alt="VoicePlay mascot"
        draggable={false}
        className="h-full w-full object-cover"
      />

      {/* Cute blinking eyelids */}
      <svg
        viewBox="0 0 1500 2000"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="lid-left" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ecd4b7" />
            <stop offset="65%" stopColor="#f8e8d2" />
            <stop offset="100%" stopColor="#edd3b4" />
          </linearGradient>
          <linearGradient id="lid-right" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f4e0c5" />
            <stop offset="65%" stopColor="#faebd7" />
            <stop offset="100%" stopColor="#edd2b2" />
          </linearGradient>
          <clipPath id="clip-eye-left">
            <ellipse cx="566" cy="876" rx="88" ry="96" transform="rotate(-7 566 876)" />
          </clipPath>
          <clipPath id="clip-eye-right">
            <ellipse cx="868" cy="848" rx="90" ry="96" transform="rotate(6 868 848)" />
          </clipPath>
        </defs>

        {/* Left eye blink */}
        <g clipPath="url(#clip-eye-left)">
          <g className={reduced ? 'opacity-0' : 'mascot-blink-lid'} style={{ transformOrigin: '566px 778px' }}>
            <ellipse cx="566" cy="876" rx="94" ry="104" fill="url(#lid-left)" />
            <path
              d="M 484 892 Q 566 936 648 886"
              fill="none"
              stroke="#3b2316"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 482 886 Q 470 874 468 860"
              fill="none"
              stroke="#3b2316"
              strokeWidth="8"
              strokeLinecap="round"
            />
          </g>
        </g>

        {/* Right eye blink */}
        <g clipPath="url(#clip-eye-right)">
          <g className={reduced ? 'opacity-0' : 'mascot-blink-lid'} style={{ transformOrigin: '868px 750px' }}>
            <ellipse cx="868" cy="848" rx="96" ry="104" fill="url(#lid-right)" />
            <path
              d="M 784 862 Q 868 912 952 856"
              fill="none"
              stroke="#3b2316"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 950 854 Q 964 842 968 828"
              fill="none"
              stroke="#3b2316"
              strokeWidth="8"
              strokeLinecap="round"
            />
          </g>
        </g>
      </svg>

      {/* Waving paw pivoted cleanly at the wrist */}
      <img
        src={PAW.src}
        alt=""
        draggable={false}
        className={reduced ? 'pointer-events-none absolute' : 'pointer-events-none absolute mascot-wave'}
        style={{
          left: `${PAW.leftPct}%`,
          top: `${PAW.topPct}%`,
          width: `${PAW.widthPct}%`,
          height: `${PAW.heightPct}%`,
          transformOrigin: `${PAW.originX}% ${PAW.originY}%`,
        }}
      />

      {/* All floating icons gently bobbing up and down */}
      {FLOATING_ICONS.map((icon) => {
        const style: CSSProperties = {
          left: `${icon.leftPct}%`,
          top: `${icon.topPct}%`,
          width: `${icon.widthPct}%`,
          height: `${icon.heightPct}%`,
          ...(reduced
            ? {}
            : {
              animation: `mascot-float ${icon.dur}s ease-in-out ${icon.delay}s infinite`,
              ['--float-amp' as string]: `${icon.amp}px`,
            }),
        };
        return (
          <img
            key={icon.name}
            src={icon.src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute will-change-transform"
            style={style}
          />
        );
      })}
    </div>
  );
}
