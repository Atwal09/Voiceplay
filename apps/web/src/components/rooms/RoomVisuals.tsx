import { useId } from 'react';
import {
  BookOpen, Clapperboard, Gamepad2, Languages, MessageCircle, Mic2, MoonStar, Music2, Radio, Trophy,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export const ROOM_COVER_PRESETS = [
  { key: 'music', label: 'rooms.coverPresets.music' },
  { key: 'gaming', label: 'rooms.coverPresets.gaming' },
  { key: 'lounge', label: 'rooms.coverPresets.lounge' },
  { key: 'language', label: 'rooms.coverPresets.language' },
  { key: 'karaoke', label: 'rooms.coverPresets.karaoke' },
  { key: 'night', label: 'rooms.coverPresets.night' },
] as const;

export type RoomCoverPresetKey = (typeof ROOM_COVER_PRESETS)[number]['key'];

const COVER_COLORS: Record<RoomCoverPresetKey, [string, string, string]> = {
  music: ['#31125f', '#0b5270', '#35d5e8'],
  gaming: ['#531e66', '#182d69', '#ff658c'],
  lounge: ['#4c2146', '#182d50', '#ffc071'],
  language: ['#12605d', '#192d60', '#63e3c2'],
  karaoke: ['#642147', '#341855', '#ff7a91'],
  night: ['#172e5a', '#111a3d', '#a8a2ff'],
};

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  music: Music2,
  gaming: Gamepad2,
  casual: MessageCircle,
  language: Languages,
  karaoke: Mic2,
  story: BookOpen,
  poetry: MoonStar,
  sports: Trophy,
  movies: Clapperboard,
};

export function roomCoverPresetKey(coverUrl: string | null | undefined): RoomCoverPresetKey | null {
  const key = coverUrl?.startsWith('preset:room-cover-') ? coverUrl.slice('preset:room-cover-'.length) : '';
  return ROOM_COVER_PRESETS.some((preset) => preset.key === key) ? (key as RoomCoverPresetKey) : null;
}

export function RoomCategoryIcon({ slug, color, className }: { slug: string; color?: string | null; className?: string }) {
  const Icon = CATEGORY_ICONS[slug] ?? Radio;
  return <Icon className={className} aria-hidden="true" style={{ color: color ?? '#27D8E8' }} />;
}

export function RoomCoverArtwork({ presetKey, className }: { presetKey: RoomCoverPresetKey; className?: string }) {
  const id = useId().replace(/:/g, '');
  const [start, end, accent] = COVER_COLORS[presetKey];
  return (
    <svg viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice" className={cn('h-full w-full', className)} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={start} />
          <stop offset="1" stopColor={end} />
        </linearGradient>
        <radialGradient id={`${id}-light`}>
          <stop stopColor={accent} stopOpacity=".65" />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="180" fill={`url(#${id}-sky)`} />
      <circle cx="305" cy="48" r="95" fill={`url(#${id}-light)`} />
      <circle cx="342" cy="35" r="17" fill={accent} opacity=".82" />
      <path d="M0 128 Q58 93 118 124 T240 116 T400 105 V180 H0Z" fill="#10132e" opacity=".55" />
      <path d="M0 151 Q72 122 150 148 T290 136 T400 144 V180 H0Z" fill="#090d21" opacity=".72" />
      <g fill="#fff" opacity=".55">
        <circle cx="52" cy="30" r="1.5" />
        <circle cx="104" cy="55" r="1" />
        <circle cx="188" cy="26" r="1.2" />
        <circle cx="250" cy="68" r="1" />
        <circle cx="375" cy="88" r="1.5" />
      </g>
      {presetKey === 'music' && (
        <g transform="translate(214 95)" fill="none" stroke={accent} strokeLinecap="round">
          <path d="M-102 5v25m14-42v42m14-29v29m14-48v48m14-28v28m14-39v39m14-22v22m14-45v45m14-30v30" strokeWidth="5" opacity=".82" />
          <circle cx="75" cy="-10" r="20" stroke="#fff" strokeWidth="2" opacity=".42" />
          <circle cx="75" cy="-10" r="8" fill={accent} stroke="none" opacity=".72" />
        </g>
      )}
      {presetKey === 'gaming' && (
        <g transform="translate(270 92)">
          <path d="M-72-18q4-18 20-18h104q16 0 20 18l10 47q3 19-12 20-8 1-15-9L40 25H-40L-55 40q-7 10-15 9-15-1-12-20z" fill="#12152e" stroke={accent} strokeWidth="3" />
          <path d="M-39-5h25m-12-12v25" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
          <circle cx="39" cy="-7" r="5" fill={accent} />
          <circle cx="54" cy="7" r="5" fill="#ffd075" />
        </g>
      )}
      {presetKey === 'lounge' && (
        <g fill="none" strokeLinecap="round">
          <path d="M0 132h400M34 132V72h32v60m-32-43h32M86 132V50h42v82m-42-54h42m22 54V82h44v50m-44-24h44m28 24V62h35v70m-35-43h35m28 43V91h53v41m-53-18h53" stroke="#a9b5e9" strokeWidth="3" opacity=".45" />
          <path d="M37 134v-16m42 16v-10m76 10v-14m72 14v-20m51 20v-12m65 12v-18" stroke={accent} strokeWidth="5" />
          <path d="M210 130q20-18 40 0" stroke={accent} strokeWidth="4" opacity=".8" />
        </g>
      )}
      {presetKey === 'language' && (
        <g transform="translate(278 84)" fill="none" stroke="#e6fffa" opacity=".78">
          <circle r="43" strokeWidth="2" />
          <ellipse rx="19" ry="43" strokeWidth="2" />
          <path d="M-40-16h80M-43 0h86m-83 17h80" strokeWidth="2" />
          <path d="M-116 41h68v-6a21 21 0 0 0-21-21h-26a21 21 0 0 0-21 21zM-116 41v7h68v-7" fill="#152950" stroke={accent} strokeWidth="3" />
        </g>
      )}
      {presetKey === 'karaoke' && (
        <g transform="translate(280 84)" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M0-48v24M-45-30l18 18M45-30L27-12M-63 2h126M-45 33l18-18m72 18L27 15" stroke={accent} strokeWidth="3" opacity=".62" />
          <rect x="-16" y="-35" width="32" height="65" rx="16" fill="#201331" stroke="#fff" strokeWidth="3" />
          <path d="M-26 8v7a26 26 0 0 0 52 0V8M0 41v17m-14 0h28" stroke={accent} strokeWidth="4" />
          <path d="M-7-19h14m-14 9h14m-14 9h14" stroke="#fff" strokeWidth="2" opacity=".8" />
        </g>
      )}
      {presetKey === 'night' && (
        <g>
          <path d="M214 124 274 58l38 39 34-52 60 79v29H214z" fill="#19264e" stroke="#8794db" strokeWidth="2" opacity=".8" />
          <path d="m214 124 60-66 16 17-28 31 16 18zM312 97l34-52 22 29-19 20 20 30z" fill="#29386a" opacity=".8" />
          <path d="M272 86 258 102m99-18-15 19" stroke="#d7ddff" strokeWidth="3" opacity=".75" />
          <path d="M46 35c0-22 18-40 40-40 9 0 18 3 25 8-7-2-15 0-21 6-14 12-15 33-3 47 5 6 13 10 21 11-7 5-15 8-24 8-22 0-38-18-38-40z" fill={accent} opacity=".9" />
        </g>
      )}
    </svg>
  );
}
