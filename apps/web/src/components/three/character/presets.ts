import type { GuideKey } from '@/lib/types';

export type HairStyle = 'long' | 'short' | 'hijab' | 'ghutra' | 'flame';
export type Accessory = 'wizardHat' | 'headphones' | 'hijab' | 'ghutra' | 'flameHorns' | 'none';
export type BodyStyle = 'robe' | 'hoodie' | 'dress' | 'thobe' | 'tunic';

export interface CharacterPreset {
  key: GuideKey;
  name: string;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  eyes: string;
  outfit: string;
  outfit2: string;
  shoes: string;
  accessory: Accessory;
  body: BodyStyle;
  accent: string;
  /** optional secondary accessory */
  cape?: string;
}

export const CHARACTERS: Record<GuideKey, CharacterPreset> = {
  luna: {
    key: 'luna',
    name: 'Luna',
    skin: '#FFD9C0',
    hair: '#9B6BFF',
    hairStyle: 'long',
    eyes: '#B66AFF',
    outfit: '#4B2FA8',
    outfit2: '#F5C45E',
    shoes: '#2A1F4D',
    accessory: 'wizardHat',
    body: 'robe',
    accent: '#B66AFF',
    cape: '#2E1C6B',
  },
  zayn: {
    key: 'zayn',
    name: 'Zayn',
    skin: '#E8B58C',
    hair: '#2B2140',
    hairStyle: 'short',
    eyes: '#27D8E8',
    outfit: '#1F7F8C',
    outfit2: '#27D8E8',
    shoes: '#1B1430',
    accessory: 'headphones',
    body: 'hoodie',
    accent: '#27D8E8',
  },
  noor: {
    key: 'noor',
    name: 'Noor',
    skin: '#F6CFB3',
    hair: '#2B2140',
    hairStyle: 'hijab',
    eyes: '#6B4A2B',
    outfit: '#2E8B7A',
    outfit2: '#F5C45E',
    shoes: '#5A3A1A',
    accessory: 'hijab',
    body: 'dress',
    accent: '#F5C45E',
  },
  omar: {
    key: 'omar',
    name: 'Omar',
    skin: '#D9A27A',
    hair: '#1F1A2E',
    hairStyle: 'ghutra',
    eyes: '#3A2410',
    outfit: '#F7F3EA',
    outfit2: '#D8AD55',
    shoes: '#8B5E34',
    accessory: 'ghutra',
    body: 'thobe',
    accent: '#27D8E8',
  },
  ember: {
    key: 'ember',
    name: 'Ember',
    skin: '#FFC9A3',
    hair: '#FF6B3D',
    hairStyle: 'flame',
    eyes: '#F06472',
    outfit: '#B23A2A',
    outfit2: '#F5C45E',
    shoes: '#3A1A0A',
    accessory: 'flameHorns',
    body: 'tunic',
    accent: '#F06472',
  },
};

export function presetOf(key: GuideKey | string | null | undefined): CharacterPreset {
  return CHARACTERS[(key as GuideKey) ?? 'luna'] ?? CHARACTERS.luna;
}
