import { ROOM_COVER_PRESETS, RoomCoverArtwork, type RoomCoverPresetKey } from '@/components/rooms/RoomVisuals';

const PROFILE_COVER_PREFIX = 'preset:profile-cover-';

export const PROFILE_COVER_PRESETS = ROOM_COVER_PRESETS;

export function profileCoverPresetKey(coverUrl: string | null | undefined): RoomCoverPresetKey | null {
  const key = coverUrl?.startsWith(PROFILE_COVER_PREFIX) ? coverUrl.slice(PROFILE_COVER_PREFIX.length) : '';
  return PROFILE_COVER_PRESETS.find((preset) => preset.key === key)?.key ?? null;
}

export function profileCoverUrl(key: RoomCoverPresetKey) {
  return `${PROFILE_COVER_PREFIX}${key}`;
}

export function ProfileCoverArt({ presetKey, className }: { presetKey: RoomCoverPresetKey; className?: string }) {
  return <RoomCoverArtwork presetKey={presetKey} className={className} />;
}
