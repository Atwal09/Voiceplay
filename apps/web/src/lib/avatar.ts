import { apiUrl } from './api';

/** Colours used for preset (3D character) avatars when no photo was uploaded. */
export const PRESET_COLORS: Record<string, [string, string]> = {
  luna: ['#923BFF', '#F06472'],
  zayn: ['#27D8E8', '#5269D9'],
  noor: ['#F06472', '#F5C45E'],
  omar: ['#27D8E8', '#39C98A'],
  ember: ['#F5C45E', '#F06472'],
};

export function presetOf(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.startsWith('preset:') ? url.slice(8) : null;
}

/** Returns an <img src> for real uploads, or null for presets/missing. */
export function imageUrl(url: string | null | undefined): string | null {
  return apiUrl(url);
}

export function presetGradient(key: string | null | undefined) {
  const [a, b] = PRESET_COLORS[key ?? 'luna'] ?? PRESET_COLORS.luna;
  return `linear-gradient(135deg, ${a} 0%, ${b} 100%)`;
}
