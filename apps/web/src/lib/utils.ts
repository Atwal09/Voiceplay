/** Accepts any falsy value so `cond && 'class'` expressions type-check. */
export type Cx = string | number | bigint | boolean | null | undefined | Cx[];

export function cn(...inputs: Cx[]) {
  return inputs
    .flat(Infinity as 1)
    .filter((v): v is string | number => !!v)
    .join(' ');
}

export const compact = (n: number | null | undefined, digits = 1) => {
  if (n === null || n === undefined) return '0';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(digits).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(digits).replace(/\.0$/, '')}K`;
  return Math.round(n).toLocaleString('en-US');
};

export const num = (n: number | null | undefined) => Math.round(n ?? 0).toLocaleString('en-US');

export function timeAgo(iso: string | null | undefined, lang: 'en' | 'ar' = 'en') {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  if (s < 60) return rtf.format(-s, 'second');
  const m = Math.floor(s / 60);
  if (m < 60) return rtf.format(-m, 'minute');
  const h = Math.floor(m / 60);
  if (h < 24) return rtf.format(-h, 'hour');
  const d = Math.floor(h / 24);
  if (d < 7) return rtf.format(-d, 'day');
  return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short' });
}

export function clockTime(iso: string | Date) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function countdown(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Mirrors the server's level curve: cumulative XP for level L = 100·(L−1) + 50·(L−1)². */
export function levelProgressFromXp(xp: number) {
  const xpForLevel = (level: number) => {
    const n = Math.max(0, level - 1);
    return 100 * n + 50 * n * n;
  };
  let level = 1;
  while (xpForLevel(level + 1) <= xp && level < 999) level++;
  const start = xpForLevel(level);
  const end = xpForLevel(level + 1);
  return { level, intoLevel: xp - start, needed: end - start, progress: Math.max(0, Math.min(1, (xp - start) / (end - start))) };
}

export const randomId = () => Math.random().toString(36).slice(2, 10);

export function daysUntil(iso: string | null | undefined) {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '');
}

export function hexToRgba(hex: string | null | undefined, alpha = 1) {
  if (!hex) return `rgba(146,59,255,${alpha})`;
  const h = hex.replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const int = parseInt(n, 16);
  return `rgba(${(int >> 16) & 255},${(int >> 8) & 255},${int & 255},${alpha})`;
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const isRtl = () => typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
