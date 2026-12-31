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

// The photo a room falls back to when its owner has not chosen a cover.
const CATEGORY_COVERS: Record<string, RoomCoverPresetKey> = {
  music: 'music',
  gaming: 'gaming',
  casual: 'lounge',
  language: 'language',
  karaoke: 'karaoke',
  story: 'lounge',
  poetry: 'night',
  sports: 'gaming',
  movies: 'night',
};

export function roomCoverPresetKey(coverUrl: string | null | undefined): RoomCoverPresetKey | null {
  const key = coverUrl?.startsWith('preset:room-cover-') ? coverUrl.slice('preset:room-cover-'.length) : '';
  return ROOM_COVER_PRESETS.some((preset) => preset.key === key) ? (key as RoomCoverPresetKey) : null;
}

/** The cover theme a room shows: the owner's choice, else the one matching its category. */
export function roomCoverKey(coverUrl: string | null | undefined, categorySlug?: string | null): RoomCoverPresetKey {
  return roomCoverPresetKey(coverUrl) ?? CATEGORY_COVERS[categorySlug ?? ''] ?? 'lounge';
}

export function RoomCategoryIcon({ slug, color, className }: { slug: string; color?: string | null; className?: string }) {
  const Icon = CATEGORY_ICONS[slug] ?? Radio;
  return <Icon className={className} aria-hidden="true" style={{ color: color ?? '#2f8a83' }} />;
}

/** The photograph for a cover theme. Files live in `public/rooms` (see the credits file there). */
export function RoomCoverPhoto({ presetKey, className }: { presetKey: RoomCoverPresetKey; className?: string }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}rooms/${presetKey}.jpg`}
      alt=""
      draggable={false}
      aria-hidden="true"
      className={cn('h-full w-full object-cover', className)}
    />
  );
}
