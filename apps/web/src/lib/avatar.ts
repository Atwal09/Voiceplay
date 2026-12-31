import { apiUrl } from './api';
import type { GuideKey } from './types';

const GUIDE_KEYS: ReadonlySet<string> = new Set<GuideKey>(['luna', 'zayn', 'noor', 'omar', 'ember']);

/** The photo of a guide character (files in `public/guides`, credits there); null for any other key. */
export function guidePortraitUrl(key: string | null | undefined): string | null {
  return key && GUIDE_KEYS.has(key) ? `${import.meta.env.BASE_URL}guides/${key}.jpg` : null;
}

function guidePortraitFor(value: string | null | undefined): string | null {
  return guidePortraitUrl(presetOf(value));
}

/** Colours used for the five guide characters (rings and frames). */
export const PRESET_COLORS: Record<string, [string, string]> = {
  luna: ['#8c6239', '#F06472'],
  zayn: ['#2f8a83', '#5269D9'],
  noor: ['#F06472', '#F5C45E'],
  omar: ['#2f8a83', '#39C98A'],
  ember: ['#F5C45E', '#F06472'],
};

export function presetOf(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.startsWith('preset:') ? url.slice(8) : null;
}

/** Returns an <img src> for a real upload, or null for anything else (portraits, older presets, missing). */
export function imageUrl(url: string | null | undefined): string | null {
  if (!url || !/^(https?:\/\/|\/)/.test(url)) return null;
  return apiUrl(url);
}

export function presetGradient(key: string | null | undefined) {
  const [a, b] = PRESET_COLORS[key ?? 'luna'] ?? PRESET_COLORS.luna;
  return `linear-gradient(135deg, ${a} 0%, ${b} 100%)`;
}

/* ------------------------- portrait catalogue ------------------------- */

export type AvatarGender = 'male' | 'female';

export interface AvatarPhoto {
  id: string;
  gender: AvatarGender;
}

/** The built-in portraits (files in `public/avatars`, credits there). An account stores one as `photo:<id>`. */
export const AVATAR_PHOTOS: AvatarPhoto[] = [
  { id: 'p01', gender: 'male' },
  { id: 'p02', gender: 'male' },
  { id: 'p03', gender: 'male' },
  { id: 'p04', gender: 'male' },
  { id: 'p05', gender: 'male' },
  { id: 'p06', gender: 'male' },
  { id: 'p07', gender: 'female' },
  { id: 'p08', gender: 'female' },
  { id: 'p09', gender: 'female' },
  { id: 'p10', gender: 'female' },
  { id: 'p11', gender: 'female' },
  { id: 'p12', gender: 'female' },
  { id: 'p13', gender: 'female' },
  { id: 'p14', gender: 'female' },
];

export const avatarPhotoValue = (photo: AvatarPhoto) => `photo:${photo.id}`;

export const avatarPhotoUrl = (photo: AvatarPhoto) => `${import.meta.env.BASE_URL}avatars/${photo.id}.jpg`;

export function avatarPhotoOf(value: string | null | undefined): AvatarPhoto | null {
  if (!value?.startsWith('photo:')) return null;
  return AVATAR_PHOTOS.find((photo) => photo.id === value.slice(6)) ?? null;
}

// Accounts created before the catalogue existed keep their old value (an illustrated preset); it is shown
// with the portrait that replaces it.
const REPLACED_BY: Record<string, string> = {
  'male-1': 'p01',
  'male-2': 'p03',
  'male-3': 'p04',
  'male-4': 'p05',
  'female-1': 'p12',
  'female-2': 'p07',
  'female-3': 'p14',
  'female-4': 'p13',
};

function replacedPhoto(value: string | null | undefined): AvatarPhoto | null {
  if (!value?.startsWith('avatar:')) return null;
  const id = REPLACED_BY[value.slice(7)];
  return AVATAR_PHOTOS.find((photo) => photo.id === id) ?? null;
}

/** The portrait for an account that has no picture of its own: the same name always gets the same face. */
export function defaultAvatarPhoto(seed: string | null | undefined, gender?: string | null): AvatarPhoto {
  const pool = gender === 'male' || gender === 'female' ? AVATAR_PHOTOS.filter((photo) => photo.gender === gender) : AVATAR_PHOTOS;
  let hash = 0;
  for (const ch of seed ?? '') hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return pool[hash % pool.length];
}

/** The catalogue portrait an account is shown with when it has neither an upload nor a guide character. */
export function avatarPhotoFor(value: string | null | undefined, seed?: string | null, gender?: string | null): AvatarPhoto {
  return avatarPhotoOf(value) ?? replacedPhoto(value) ?? defaultAvatarPhoto(seed, gender);
}

/** The image to show for an account: its uploaded photo, its guide's portrait, or a portrait from the catalogue. */
export function avatarImageSrc(value: string | null | undefined, seed?: string | null, gender?: string | null): string {
  return imageUrl(value) ?? guidePortraitFor(value) ?? avatarPhotoUrl(avatarPhotoFor(value, seed, gender));
}
