import type { GuideKey } from '@/lib/types';

export type HairStyle = 'curlyLong' | 'wavyLong' | 'fringeShort' | 'shortCurly' | 'wavyBob';
export type Build = 'female' | 'male';
export type Fabric = 'denim' | 'corduroy' | 'knit' | 'nylon' | 'linen';
export type Extra = 'headband' | 'glasses' | 'camera' | 'hoops' | 'drops' | 'pins' | 'coins' | 'chain' | 'watch' | 'bracelet' | 'bracelets' | 'pendant' | 'beard' | 'stud' | 'sherpa';

/** What a guide looks like. Colours are hex strings; everything else is built procedurally from these. */
export interface CharacterPreset {
  key: GuideKey;
  name: string;
  build: Build;
  skin: string;
  hair: string;
  /** lighter tone for highlights and sheen */
  hairHi: string;
  hairStyle: HairStyle;
  eye: string;
  brow: string;
  lip: string;
  /** how heavy the eyelashes are (0 = none) */
  lashes: number;
  inner: string;
  outer: string;
  outerDark: string;
  fabric: Fabric;
  trousers: string;
  shoes: string;
  sole: string;
  jewellery: 'gold' | 'silver';
  extras: Extra[];
  /** accent used for the glow and lighting behind the character */
  accent: string;
}

const F = 'female';
const M = 'male';

export const CHARACTERS: Record<GuideKey, CharacterPreset> = {
  // Reference: young woman, wavy light-brown hair in a half-up bun, denim jacket, green eyes.
  luna: {
    key: 'luna',
    name: 'Luna',
    build: F,
    skin: '#f0c7a4',
    hair: '#8b5a35',
    hairHi: '#c08a5c',
    hairStyle: 'wavyLong',
    eye: '#6d8d4c',
    brow: '#6a4326',
    lip: '#c8746d',
    lashes: 1,
    inner: '#efe6d6',
    outer: '#5d80ae',
    outerDark: '#4b6a94',
    fabric: 'denim',
    trousers: '#4d6d97',
    shoes: '#f1eee7',
    sole: '#e2ddd0',
    jewellery: 'gold',
    extras: ['hoops', 'pendant', 'pins', 'bracelet'],
    accent: '#6f86b8',
  },
  // Reference: young man, round glasses, olive bomber jacket over a charcoal turtleneck, camera on a strap.
  zayn: {
    key: 'zayn',
    name: 'Zayn',
    build: M,
    skin: '#ebbf9a',
    hair: '#1e1919',
    hairHi: '#3b3232',
    hairStyle: 'fringeShort',
    eye: '#4b301f',
    brow: '#191414',
    lip: '#b97a72',
    lashes: 0,
    inner: '#2c3037',
    outer: '#8c8c4c',
    outerDark: '#6e6f40',
    fabric: 'nylon',
    trousers: '#2a2a2e',
    shoes: '#e9e6df',
    sole: '#d8d4ca',
    jewellery: 'silver',
    extras: ['glasses', 'camera', 'stud'],
    accent: '#2f8a83',
  },
  // Reference: young woman with long dark curls, patterned headband, terracotta embroidered cardigan.
  noor: {
    key: 'noor',
    name: 'Noor',
    build: F,
    skin: '#c98a62',
    hair: '#2f211c',
    hairHi: '#523a2e',
    hairStyle: 'curlyLong',
    eye: '#5a3520',
    brow: '#231814',
    lip: '#b8605a',
    lashes: 1,
    inner: '#e9dfcc',
    outer: '#b4553c',
    outerDark: '#d1a25a',
    fabric: 'knit',
    trousers: '#3a3f4a',
    shoes: '#6b4a33',
    sole: '#4a3325',
    jewellery: 'gold',
    extras: ['headband', 'coins', 'bracelets', 'drops'],
    accent: '#d98a7a',
  },
  // Reference: man with short dark curls and a trimmed beard, tan corduroy jacket with a sherpa collar, chain, watch.
  omar: {
    key: 'omar',
    name: 'Omar',
    build: M,
    skin: '#d9a074',
    hair: '#2b211c',
    hairHi: '#4a362b',
    hairStyle: 'shortCurly',
    eye: '#5a3a22',
    brow: '#231a15',
    lip: '#b0705f',
    lashes: 0,
    inner: '#3a3532',
    outer: '#b9925c',
    outerDark: '#a07c4c',
    fabric: 'corduroy',
    trousers: '#33302d',
    shoes: '#5a4233',
    sole: '#3d2d23',
    jewellery: 'silver',
    extras: ['beard', 'sherpa', 'chain', 'watch'],
    accent: '#b98a3c',
  },
  ember: {
    key: 'ember',
    name: 'Ember',
    build: F,
    skin: '#f3c6a6',
    hair: '#c4502a',
    hairHi: '#ea8450',
    hairStyle: 'wavyBob',
    eye: '#7a5a2a',
    brow: '#8a3a1e',
    lip: '#c4665c',
    lashes: 1,
    inner: '#2f2a33',
    outer: '#b23a2a',
    outerDark: '#8f2d20',
    fabric: 'linen',
    trousers: '#33262a',
    shoes: '#3b2a2a',
    sole: '#2a1e1e',
    jewellery: 'gold',
    extras: ['hoops'],
    accent: '#d9694f',
  },
};

export function presetOf(key: GuideKey | string | null | undefined): CharacterPreset {
  return CHARACTERS[(key as GuideKey) ?? 'luna'] ?? CHARACTERS.luna;
}
