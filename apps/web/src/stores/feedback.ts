import { create } from 'zustand';

export interface LevelUpInfo {
  level: number;
  xp: number;
  nextLevelXp: number;
  levelStartXp: number;
}

interface FeedbackState {
  levelUp: LevelUpInfo | null;
  achievement: { key: string; name: string; rewards: Record<string, number> } | null;
  achievementQueue: NonNullable<FeedbackState['achievement']>[];
  showLevelUp: (info: LevelUpInfo) => void;
  hideLevelUp: () => void;
  pushAchievement: (a: NonNullable<FeedbackState['achievement']>) => void;
  nextAchievement: () => void;
}

export const useFeedbackStore = create<FeedbackState>((set, get) => ({
  levelUp: null,
  achievement: null,
  achievementQueue: [],
  showLevelUp: (info) => set({ levelUp: info }),
  hideLevelUp: () => set({ levelUp: null }),
  pushAchievement: (a) => {
    if (get().achievement) set({ achievementQueue: [...get().achievementQueue, a] });
    else set({ achievement: a });
  },
  nextAchievement: () => {
    const [next, ...rest] = get().achievementQueue;
    set({ achievement: next ?? null, achievementQueue: rest });
  },
}));
