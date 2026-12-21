export type DailyQuestMetric =
  | 'goals'
  | 'assists'
  | 'saves'
  | 'matches'
  | 'wins'
  | 'ranked_matches'
  | 'tournament_matches'
  | 'clean_sheets';

export interface DailyQuestDefinition {
  key: string;
  slot: 0 | 1 | 2 | 3;
  title: string;
  description: string;
  metric: DailyQuestMetric;
  target: number;
  xpReward: number;
  accentColor: string;
}

export type AchievementMetric =
  | 'wins'
  | 'bestWinStreak'
  | 'goals'
  | 'hatTricks'
  | 'assists'
  | 'saves'
  | 'cleanSheets'
  | 'goldenGoals'
  | 'tournamentMatches'
  | 'trophies';

export type AchievementIconId =
  | 'trophy'
  | 'flame'
  | 'target'
  | 'shield'
  | 'zap'
  | 'crown'
  | 'swords'
  | 'sparkles';

export interface AchievementDefinition {
  key: string;
  title: string;
  description: string;
  metric: AchievementMetric;
  target: number;
  xpReward: number;
  rewardTitle: string;
  accentColor: string;
  icon: AchievementIconId;
}

export interface ArenaLevelInfo {
  level: number;
  totalXp: number;
  currentXpInLevel: number;
  xpForNextLevel: number;
  progressPct: number;
}

export const DAILY_ALL_COMPLETE_BONUS_XP = 150;

export const DAILY_QUEST_CATALOG: DailyQuestDefinition[] = [
  // Slot 0: Hücum & Skor
  {
    key: 'daily_goals_3',
    slot: 0,
    title: 'Gol Avcısı',
    description: 'Bugün maçlarda toplam 3 gol at',
    metric: 'goals',
    target: 3,
    xpReward: 85,
    accentColor: '#facc15',
  },
  {
    key: 'daily_goals_6',
    slot: 0,
    title: 'Skor Makinesi',
    description: 'Bugün maçlarda toplam 6 gol at',
    metric: 'goals',
    target: 6,
    xpReward: 135,
    accentColor: '#f97316',
  },
  {
    key: 'daily_assists_2',
    slot: 0,
    title: 'Altın Pasör',
    description: 'Bugün takım arkadaşlarına 2 asist yap',
    metric: 'assists',
    target: 2,
    xpReward: 95,
    accentColor: '#818cf8',
  },

  // Slot 1: Savunma & Kale
  {
    key: 'daily_saves_2',
    slot: 1,
    title: 'Refleks Duvarı',
    description: 'Bugün kalede 2 kritik kurtarış yap',
    metric: 'saves',
    target: 2,
    xpReward: 90,
    accentColor: '#38bdf8',
  },
  {
    key: 'daily_saves_4',
    slot: 1,
    title: 'Panter Eldiven',
    description: 'Bugün toplam 4 kurtarış yap',
    metric: 'saves',
    target: 4,
    xpReward: 135,
    accentColor: '#22d3ee',
  },
  {
    key: 'daily_clean_1',
    slot: 1,
    title: 'Kalesini Kapatan',
    description: 'Bugün gol yemeden 1 galibiyet al',
    metric: 'clean_sheets',
    target: 1,
    xpReward: 140,
    accentColor: '#2dd4bf',
  },

  // Slot 2: Maç & Galibiyet
  {
    key: 'daily_matches_2',
    slot: 2,
    title: 'Saha Isınması',
    description: 'Bugün 2 çevrimiçi maç tamamla',
    metric: 'matches',
    target: 2,
    xpReward: 75,
    accentColor: '#34d399',
  },
  {
    key: 'daily_wins_2',
    slot: 2,
    title: 'Zafer Serisi',
    description: 'Bugün 2 maç kazan',
    metric: 'wins',
    target: 2,
    xpReward: 120,
    accentColor: '#10b981',
  },
  {
    key: 'daily_matches_4',
    slot: 2,
    title: 'Arena Maratonu',
    description: 'Bugün 4 çevrimiçi maç tamamla',
    metric: 'matches',
    target: 4,
    xpReward: 115,
    accentColor: '#60a5fa',
  },

  // Slot 3: Rekabetçi / Mod
  {
    key: 'daily_ranked_1',
    slot: 3,
    title: 'Dereceli Mücadele',
    description: 'Bugün 1 Dereceli (3v3 veya 5v5) maç oyna',
    metric: 'ranked_matches',
    target: 1,
    xpReward: 110,
    accentColor: '#c084fc',
  },
  {
    key: 'daily_tournament_1',
    slot: 3,
    title: 'Turnuva Ruhu',
    description: 'Bugün 1 Turnuva maçına çık',
    metric: 'tournament_matches',
    target: 1,
    xpReward: 130,
    accentColor: '#fbbf24',
  },
  {
    key: 'daily_wins_1',
    slot: 3,
    title: 'Günün İlk Zaferi',
    description: 'Bugün herhangi bir modda 1 maç kazan',
    metric: 'wins',
    target: 1,
    xpReward: 85,
    accentColor: '#fb7185',
  },
];

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  {
    key: 'ach_first_win',
    title: 'İlk Zafer',
    description: 'İlk çevrimiçi galibiyetini al',
    metric: 'wins',
    target: 1,
    xpReward: 100,
    rewardTitle: 'Arena Çaylağı',
    accentColor: '#34d399',
    icon: 'sparkles',
  },
  {
    key: 'ach_warrior_10',
    title: 'Arena Savaşçısı',
    description: 'Toplam 10 galibiyete ulaş',
    metric: 'wins',
    target: 10,
    xpReward: 240,
    rewardTitle: 'Arena Savaşçısı',
    accentColor: '#22d3ee',
    icon: 'swords',
  },
  {
    key: 'ach_streak_3',
    title: 'Yenilmez Seri',
    description: 'Üst üste 3 maç kazan',
    metric: 'bestWinStreak',
    target: 3,
    xpReward: 220,
    rewardTitle: 'Durdurulamaz',
    accentColor: '#f59e0b',
    icon: 'flame',
  },
  {
    key: 'ach_goals_10',
    title: 'Keskin Nişancı',
    description: 'Kariyerinde toplam 10 gol at',
    metric: 'goals',
    target: 10,
    xpReward: 180,
    rewardTitle: 'Keskin Nişancı',
    accentColor: '#facc15',
    icon: 'target',
  },
  {
    key: 'ach_goals_50',
    title: 'Efsane Golcü',
    description: 'Kariyerinde 50 gol barajını aş',
    metric: 'goals',
    target: 50,
    xpReward: 400,
    rewardTitle: 'Efsane Golcü',
    accentColor: '#f97316',
    icon: 'flame',
  },
  {
    key: 'ach_hat_trick',
    title: 'Hat-Trick Ustası',
    description: 'Tek bir maçta 3 veya daha fazla gol at',
    metric: 'hatTricks',
    target: 1,
    xpReward: 300,
    rewardTitle: 'Hat-Trick Avcısı',
    accentColor: '#fb7185',
    icon: 'zap',
  },
  {
    key: 'ach_assists_10',
    title: 'Oyun Kurucu',
    description: 'Kariyerinde toplam 10 asist yap',
    metric: 'assists',
    target: 10,
    xpReward: 200,
    rewardTitle: 'Maestro',
    accentColor: '#818cf8',
    icon: 'sparkles',
  },
  {
    key: 'ach_saves_15',
    title: 'Çelik Duvar',
    description: 'Kariyerinde toplam 15 kritik kurtarış yap',
    metric: 'saves',
    target: 15,
    xpReward: 240,
    rewardTitle: 'Çelik Duvar',
    accentColor: '#38bdf8',
    icon: 'shield',
  },
  {
    key: 'ach_clean_sheet_3',
    title: 'Geçilmez Kale',
    description: 'Gol yemeden 3 galibiyet kazan',
    metric: 'cleanSheets',
    target: 3,
    xpReward: 260,
    rewardTitle: 'Geçilmez Kale',
    accentColor: '#2dd4bf',
    icon: 'shield',
  },
  {
    key: 'ach_golden_goal',
    title: 'Altın Gol Avcısı',
    description: 'Uzatmada Altın Gol ile maç kazan',
    metric: 'goldenGoals',
    target: 1,
    xpReward: 280,
    rewardTitle: 'Altın Gol Ustası',
    accentColor: '#fde047',
    icon: 'zap',
  },
  {
    key: 'ach_tournament_play',
    title: 'Turnuva Gladyatörü',
    description: 'Toplam 3 turnuva maçına çık',
    metric: 'tournamentMatches',
    target: 3,
    xpReward: 220,
    rewardTitle: 'Gladyatör',
    accentColor: '#c084fc',
    icon: 'swords',
  },
  {
    key: 'ach_cup_winner',
    title: 'Kupa Fatihi',
    description: 'Resmi turnuva şampiyonu olup kupa kaldır',
    metric: 'trophies',
    target: 1,
    xpReward: 500,
    rewardTitle: 'Kupa Fatihi',
    accentColor: '#fbbf24',
    icon: 'crown',
  },
];

export function getDailyQuestDef(key: string): DailyQuestDefinition | undefined {
  return DAILY_QUEST_CATALOG.find((q) => q.key === key);
}

export function getAchievementDef(key: string): AchievementDefinition | undefined {
  return ACHIEVEMENT_CATALOG.find((a) => a.key === key);
}

/** Smooth Arena Level progression curve from total XP. */
export function getArenaLevelInfo(totalXp: number): ArenaLevelInfo {
  const safeXp = Math.max(0, Math.floor(totalXp || 0));
  let level = 1;
  let remaining = safeXp;
  let needed = 120;

  while (remaining >= needed && level < 99) {
    remaining -= needed;
    level++;
    needed = 120 + (level - 1) * 60;
  }

  return {
    level,
    totalXp: safeXp,
    currentXpInLevel: remaining,
    xpForNextLevel: needed,
    progressPct: Math.min(100, Math.round((remaining / Math.max(1, needed)) * 100)),
  };
}

/** Deterministically selects 4 balanced daily quests (1 from each slot) for a given user & day. */
export function pickDailyQuestsForUser(userId: string, dateKey: string): DailyQuestDefinition[] {
  const seedStr = `${userId}:${dateKey}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const result: DailyQuestDefinition[] = [];
  for (const slot of [0, 1, 2, 3] as const) {
    const candidates = DAILY_QUEST_CATALOG.filter((q) => q.slot === slot);
    const idx = Math.abs((hash + slot * 31337) >>> 0) % candidates.length;
    result.push(candidates[idx]);
  }
  return result;
}
