import type { ReactNode } from 'react';

export type AvatarGender = 'male' | 'female';

export interface StaticAvatarOption {
  id: string;
  gender: AvatarGender;
  background: string;
  accent: string;
  skin: string;
  hair: string;
  shirt: string;
  hairstyle: 'short' | 'curls' | 'part' | 'buzz' | 'long' | 'bob' | 'waves' | 'hijab';
}

export const STATIC_AVATARS: StaticAvatarOption[] = [
  { id: 'male-1', gender: 'male', background: '#3D286F', accent: '#9B7BFF', skin: '#E8B58C', hair: '#302033', shirt: '#6676E8', hairstyle: 'short' },
  { id: 'male-2', gender: 'male', background: '#15585C', accent: '#58D7C8', skin: '#945B40', hair: '#171827', shirt: '#30A6A0', hairstyle: 'curls' },
  { id: 'male-3', gender: 'male', background: '#694729', accent: '#F3C66B', skin: '#F1D0AF', hair: '#6A3825', shirt: '#D5A34D', hairstyle: 'part' },
  { id: 'male-4', gender: 'male', background: '#243653', accent: '#7CC8E5', skin: '#C48762', hair: '#24202E', shirt: '#558EB2', hairstyle: 'buzz' },
  { id: 'female-1', gender: 'female', background: '#63304C', accent: '#E990BD', skin: '#DFA98B', hair: '#302033', shirt: '#B66AFF', hairstyle: 'long' },
  { id: 'female-2', gender: 'female', background: '#43377A', accent: '#B29CFF', skin: '#F1D2B9', hair: '#A85D32', shirt: '#F06472', hairstyle: 'bob' },
  { id: 'female-3', gender: 'female', background: '#15536A', accent: '#68D5E8', skin: '#8B563D', hair: '#181320', shirt: '#D5A23D', hairstyle: 'waves' },
  { id: 'female-4', gender: 'female', background: '#2F4D45', accent: '#85D3AE', skin: '#C98D67', hair: '#D8A13E', shirt: '#38A78A', hairstyle: 'hijab' },
];

export function staticAvatarId(value: string | null | undefined) {
  if (!value?.startsWith('avatar:')) return null;
  const id = value.slice('avatar:'.length);
  return STATIC_AVATARS.some((avatar) => avatar.id === id) ? id : null;
}

function Hair({ avatar }: { avatar: StaticAvatarOption }) {
  const styles: Record<StaticAvatarOption['hairstyle'], ReactNode> = {
    short: <path d="M29 43c-4-17 4-29 19-29 16 0 23 12 19 29-3-8-10-12-19-12S33 35 29 43z" />,
    curls: (
      <>
        <path d="M27 43c-5-17 5-30 21-30 17 0 26 13 21 30l-7-5-6-8-9 5-10-3-5 9z" />
        {[31, 39, 48, 57, 65].map((x) => <circle key={x} cx={x} cy={23 + (x % 3) * 2} r="6" />)}
      </>
    ),
    part: <path d="M29 43c-5-18 4-30 20-30 15 0 23 10 19 29-5-7-10-10-17-10 2-5 2-9 0-13-4 9-12 15-22 17z" />,
    buzz: <path d="M30 39c-2-15 5-24 18-24 14 0 21 9 18 24-4-5-10-7-18-7s-14 2-18 7z" />,
    long: <path d="M27 49c-6-23 1-36 21-36s27 13 21 36l-2 28-11-3-8-18-8 18-11 3z" />,
    bob: <path d="M27 45c-5-20 1-32 21-32s26 12 21 32l-2 21-11-4-8-11-8 11-11 4z" />,
    waves: (
      <>
        <path d="M26 48c-6-23 2-35 22-35s28 12 22 35l-5 28-10-4-7-16-8 16-10 4z" />
        <path d="M29 48q8-11 1-20m36 20q-8-11-1-20" fill="none" stroke={avatar.accent} strokeWidth="4" strokeLinecap="round" />
      </>
    ),
    hijab: <path d="M22 48c-5-25 4-37 26-37s31 12 26 37l-7 12 10 29H19l10-29z" />,
  };

  return <g fill={avatar.hair}>{styles[avatar.hairstyle]}</g>;
}

export function StaticAvatar({ id, size = 72, className }: { id: string; size?: number; className?: string }) {
  const avatar = STATIC_AVATARS.find((item) => item.id === id);
  if (!avatar) return null;

  return (
    <svg viewBox="0 0 96 96" width={size} height={size} className={className} aria-hidden="true">
      <circle cx="48" cy="48" r="48" fill={avatar.background} />
      <circle cx="76" cy="20" r="15" fill={avatar.accent} opacity="0.22" />
      <path d="M12 96c2-18 14-29 36-29s34 11 36 29z" fill={avatar.shirt} />
      <path d="M41 59h14v18H41z" fill={avatar.skin} />
      <ellipse cx="29" cy="44" rx="4" ry="6" fill={avatar.skin} />
      <ellipse cx="67" cy="44" rx="4" ry="6" fill={avatar.skin} />
      <Hair avatar={avatar} />
      <ellipse cx="48" cy="43" rx="17" ry="22" fill={avatar.skin} />
      <circle cx="42" cy="44" r="1.7" fill="#231C2C" />
      <circle cx="54" cy="44" r="1.7" fill="#231C2C" />
      <path d="M46 49q2 2 4 0M43 56q5 4 10 0" fill="none" stroke="#7D4541" strokeWidth="1.6" strokeLinecap="round" />
      {avatar.hairstyle === 'short' && <path d="M30 40c0-15 6-24 18-24s18 9 18 24c-5-7-11-10-18-10s-13 3-18 10z" fill={avatar.hair} />}
      {avatar.hairstyle === 'curls' && <g fill={avatar.hair}><path d="M30 41c0-15 7-25 18-25s18 10 18 25c-5-7-11-10-18-10s-13 3-18 10z" />{[34, 41, 48, 55, 62].map((x) => <circle key={x} cx={x} cy="21" r="5" />)}</g>}
      {avatar.hairstyle === 'part' && <path d="M30 41c-2-15 5-25 18-25s20 9 18 24c-5-7-11-10-18-10-7 0-13 4-18 11 2-8 7-14 15-18-7 1-12 5-15 12z" fill={avatar.hair} />}
      {avatar.hairstyle === 'buzz' && <path d="M31 37c0-13 6-20 17-20s17 7 17 20c-5-5-10-7-17-7s-12 2-17 7z" fill={avatar.hair} />}
      {avatar.hairstyle === 'long' && <path d="M31 39c1-15 7-23 17-23s17 8 17 23c-5-7-10-10-17-10s-12 3-17 10z" fill={avatar.hair} />}
      {avatar.hairstyle === 'bob' && <path d="M30 40c0-15 6-24 18-24s18 9 18 24c-5-7-11-10-18-10s-13 3-18 10z" fill={avatar.hair} />}
      {avatar.hairstyle === 'waves' && <path d="M30 40c0-15 6-24 18-24s18 9 18 24c-5-7-11-10-18-10s-13 3-18 10z" fill={avatar.hair} />}
      {avatar.hairstyle === 'hijab' && <path d="M31 38c2-13 8-20 17-20s15 7 17 20c-5-6-10-8-17-8s-12 2-17 8z" fill={avatar.shirt} />}
    </svg>
  );
}
