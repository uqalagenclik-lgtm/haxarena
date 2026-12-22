export type StadiumSize = 'small' | 'classic' | 'big' | 'stadium';
export type StadiumThemeId =
  | 'street_cage'
  | 'atlantis_ruins'
  | 'cyber_factory';
export const DEFAULT_STADIUM_THEME: StadiumThemeId = 'street_cage';
export type KickEffectId = 'classic' | 'flame' | 'electric' | 'emerald' | 'gold';
export type GoalCelebrationId = 'confetti' | 'fireworks' | 'shockwave' | 'crown';
export type PublicSkillTier = 'OPEN' | 'ACEMI' | 'ORTA' | 'PRO' | 'HARDPRO';

export interface PublicSkillTierSpec {
  id: PublicSkillTier;
  label: string;
  rangeLabel: string;
  color: string;
  minRankIndex: number;
  maxRankIndex: number;
  allowGuests: boolean;
}

export const PUBLIC_SKILL_TIERS: Record<PublicSkillTier, PublicSkillTierSpec> = {
  OPEN: {
    id: 'OPEN',
    label: 'ER MEYDANI',
    rangeLabel: 'Tüm Ligler',
    color: '#facc15',
    minRankIndex: 0,
    maxRankIndex: 21,
    allowGuests: true,
  },
  ACEMI: {
    id: 'ACEMI',
    label: 'ACEMİ',
    rangeLabel: 'Bronz III – Gümüş I',
    color: '#22c55e',
    minRankIndex: 0,
    maxRankIndex: 5,
    allowGuests: true,
  },
  ORTA: {
    id: 'ORTA',
    label: 'ORTA',
    rangeLabel: 'Gümüş II – Platin I',
    color: '#f59e0b',
    minRankIndex: 4,
    maxRankIndex: 11,
    allowGuests: false,
  },
  PRO: {
    id: 'PRO',
    label: 'PRO',
    rangeLabel: 'Platin III – Usta I',
    color: '#c084fc',
    minRankIndex: 9,
    maxRankIndex: 17,
    allowGuests: false,
  },
  HARDPRO: {
    id: 'HARDPRO',
    label: 'HARDPRO',
    rangeLabel: 'Elmas III – Şampiyon',
    color: '#fb7185',
    minRankIndex: 12,
    maxRankIndex: 21,
    allowGuests: false,
  },
};

export const PICK_PHASE_DURATION_SEC = 30;

export interface StadiumThemeSpec {
  id: StadiumThemeId;
  name: string;
  subtitle: string;
  accentColor: string;
  previewBg: string;
}

export const STADIUM_THEMES: Record<StadiumThemeId, StadiumThemeSpec> = {
  street_cage: {
    id: 'street_cage',
    name: 'Mahalle Halı Saha',
    subtitle: 'Gece ışıkları, tel örgüler ve mahalle atmosferi',
    accentColor: '#4ade80',
    previewBg: 'linear-gradient(135deg, #1b3622 0%, #2d5a34 60%, #182b1d 100%)',
  },
  atlantis_ruins: {
    id: 'atlantis_ruins',
    name: 'Atlantis Tapınağı',
    subtitle: 'Batık antik mermer arena, mercanlar ve sualtı baloncukları',
    accentColor: '#2dd4bf',
    previewBg: 'linear-gradient(135deg, #0d3b46 0%, #1d6a75 55%, #0a2d38 100%)',
  },
  cyber_factory: {
    id: 'cyber_factory',
    name: 'Çelik Fabrika',
    subtitle: 'Perçinli demir zemin, sarı şeritler ve sanayi arenası',
    accentColor: '#facc15',
    previewBg: 'linear-gradient(135deg, #27272a 0%, #4b4844 55%, #1c1b1a 100%)',
  },
};

export interface CosmeticOption<T extends string> {
  id: T;
  name: string;
  description: string;
  color: string;
}

export const KICK_EFFECTS: CosmeticOption<KickEffectId>[] = [
  { id: 'classic', name: 'Klasik Halka', description: 'Keskin beyaz vuruş halkası', color: '#f8fafc' },
  { id: 'flame', name: 'Alev Patlaması', description: 'Ateş kıvılcımları ve sıcak dalga', color: '#f97316' },
  { id: 'electric', name: 'Elektrik Şoku', description: 'Mavi şimşek kıvılcımları', color: '#38bdf8' },
  { id: 'emerald', name: 'Zümrüt Enerji', description: 'Neon yeşil arena darbesi', color: '#10b981' },
  { id: 'gold', name: 'Altın Şut', description: 'Parlak altın yıldız patlaması', color: '#facc15' },
];

export const GOAL_CELEBRATIONS: CosmeticOption<GoalCelebrationId>[] = [
  { id: 'confetti', name: 'Stadyum Konfeti', description: 'Renkli konfeti yağmuru', color: '#ec4899' },
  { id: 'fireworks', name: 'Havai Fişek', description: 'Çoklu havai fişek patlaması', color: '#f59e0b' },
  { id: 'shockwave', name: 'Şok Dalgası', description: 'Dev enerji dalgası yayılımı', color: '#22d3ee' },
  { id: 'crown', name: 'Şampiyon Tacı', description: 'Altın ışıltı ve zafer halkası', color: '#facc15' },
];

export interface StadiumSpec {
  id: StadiumSize;
  label: string;
  pitchHalfWidth: number;
  pitchHalfHeight: number;
  outerHalfWidth: number;
  outerHalfHeight: number;
  goalHalfHeight: number;
  goalDepth: number;
  centerCircleRadius: number;
  penaltyWidth: number;
  penaltyHalfHeight: number;
}

// All 4 stadium sizes are mathematically 1:1 locked to the master stadium map aspect & geometry
// (pw/ph = 2.052, gh/ph = 0.3312, gd/pw = 0.0823, ccr/ph = 0.3247) so goalposts, nets, lines &
// center circles align pixel-perfectly on EVERY map and EVERY stadium size!
export const STADIUMS: Record<StadiumSize, StadiumSpec> = {
  small: {
    id: 'small',
    label: 'Küçük (Small)',
    pitchHalfWidth: 380,
    pitchHalfHeight: 185,
    outerHalfWidth: 435,
    outerHalfHeight: 224,
    goalHalfHeight: 61,
    goalDepth: 31,
    centerCircleRadius: 60,
    penaltyWidth: 112,
    penaltyHalfHeight: 108,
  },
  classic: {
    id: 'classic',
    label: 'Klasik (Classic)',
    pitchHalfWidth: 462,
    pitchHalfHeight: 225,
    outerHalfWidth: 526,
    outerHalfHeight: 272,
    goalHalfHeight: 75,
    goalDepth: 38,
    centerCircleRadius: 73,
    penaltyWidth: 136,
    penaltyHalfHeight: 131,
  },
  big: {
    id: 'big',
    label: 'Büyük (3v3)',
    pitchHalfWidth: 554,
    pitchHalfHeight: 270,
    outerHalfWidth: 630,
    outerHalfHeight: 326,
    goalHalfHeight: 89,
    goalDepth: 46,
    centerCircleRadius: 88,
    penaltyWidth: 163,
    penaltyHalfHeight: 158,
  },
  stadium: {
    id: 'stadium',
    label: 'Stadyum (5v5)',
    pitchHalfWidth: 698,
    pitchHalfHeight: 340,
    outerHalfWidth: 794,
    outerHalfHeight: 410,
    goalHalfHeight: 113,
    goalDepth: 57,
    centerCircleRadius: 110,
    penaltyWidth: 205,
    penaltyHalfHeight: 199,
  },
};

export const PHYSICS = {
  // 120 Hz authoritative server physics + 60 Hz volatile snapshots + native 120/144/240+ FPS client rendering
  TICK_RATE: 120,
  TICK_MS: 1000 / 120,
  SNAPSHOT_RATE: 60,

  PLAYER_RADIUS: 15,
  BALL_RADIUS: 7.6,
  POST_RADIUS: 8,

  // Exact 120 Hz mathematical equivalent of Original HaxBall Classic (60 Hz):
  // accel=0.10, kickingAccel=0.07, damping=0.96 -> terminal 144 px/s (1.20 px/tick)
  PLAYER_ACCEL: 0.02475,
  PLAYER_KICKING_ACCEL: 0.01732,
  PLAYER_SPRINT_ACCEL_MULT: 1.0,
  PLAYER_SPRINT_MAX_MULT: 1.0,
  PLAYER_DAMPING: 0.979796, // sqrt(0.96)
  PLAYER_MAX_SPEED: 3.0, // high ceiling; natural damping caps running speed at 1.20 px/tick
  PLAYER_INV_MASS: 0.5,

  STAMINA_MAX: 100,
  STAMINA_DRAIN_PER_TICK: 0,
  STAMINA_REGEN_PER_TICK: 1,
  STAMINA_MIN_TO_RESUME: 0,

  // Original HaxBall Classic ball: damping=0.99, invMass=1.0, bCoef=0.5
  BALL_DAMPING: 0.994987, // sqrt(0.99)
  BALL_MAX_SPEED: 8.0,
  BALL_INV_MASS: 1.0,

  // Original HaxBall Classic restitution (bCoef1 * bCoef2)
  PLAYER_BALL_BOUNCE: 0.25,   // 0.5 * 0.5
  PLAYER_PLAYER_BOUNCE: 0.25, // 0.5 * 0.5
  BALL_WALL_BOUNCE: 0.5,      // 0.5 * 1.0
  BALL_POST_BOUNCE: 0.5,
  PLAYER_WALL_BOUNCE: 0.0,
  PLAYER_POST_BOUNCE: 0.5,

  // Pass / Power Shot / Falso (Curve) constants scaled cleanly for 120 Hz & 7.6 ball
  KICK_REACH: 26.6,
  KICK_STRENGTH: 2.15,
  POWER_KICK_STRENGTH: 3.45,
  POWER_KICK_COOLDOWN_TICKS: 48, // 0.4s @ 120Hz (prevents double-trigger without ever silently dropping F!)
  CURVE_ACCEL: 0.038,
  CURVE_SPIN_DECAY: 0.988,
  KICK_FLASH_TICKS: 18,
  /** Enough time for celebration shake + dramatic zoom-out + full REC goal replay until ball hits net */
  GOAL_CELEBRATION_SEC: 4.6,
  RECONNECT_GRACE_SEC: 20,
} as const;

export const AVATAR_COLORS = [
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#10b981',
  '#06b6d4',
  '#3b82f6',
  '#6366f1',
  '#a855f7',
  '#ec4899',
] as const;

export const CURRENT_SEASON = {
  number: 1,
  name: 'Sezon 1',
  durationDays: 90,
  placementMatchesRequired: 5,
} as const;

export const RANKED_MODES = ['RANKED_3V3', 'RANKED_5V5'] as const;

export const CHAMPION_DURATION_MS = 24 * 60 * 60 * 1000;

export function getActiveChampionStreak(
  championUntil: string | Date | null | undefined,
  championStreak: number | null | undefined
): number {
  if (!championUntil || !championStreak || championStreak <= 0) return 0;
  const expiresMs =
    typeof championUntil === 'string' ? Date.parse(championUntil) : championUntil.getTime();
  if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) return 0;
  return championStreak;
}

export const DEFAULT_MMR = 1000;
export const CLUB_RANKED_WIN_POINTS = 10;
export const CLUB_CVC_WIN_POINTS = 35;
export const CLUB_CVC_LOSS_POINTS = 5;
export const CLUB_CUP_WIN_POINTS = 150;

export type ClubTierId = 'ROOKIE' | 'BRONZE' | 'GOLD' | 'ELITE' | 'LEGEND';

export interface ClubTierSpec {
  id: ClubTierId;
  name: string;
  minPoints: number;
  color: string;
  perkLabel: string;
}

export const CLUB_TIERS: ClubTierSpec[] = [
  { id: 'ROOKIE', name: 'Çaylak Kulüp', minPoints: 0, color: '#94a3b8', perkLabel: 'Kulüp Etiketi & Sohbet' },
  { id: 'BRONZE', name: 'Bronz Kulüp', minPoints: 100, color: '#cd7f32', perkLabel: 'Bronz Kalkan Rozeti' },
  { id: 'GOLD', name: 'Altın Kulüp', minPoints: 500, color: '#facc15', perkLabel: 'Altın Kulüp Çerçevesi' },
  { id: 'ELITE', name: 'Elit Kulüp', minPoints: 1500, color: '#22d3ee', perkLabel: 'Parlayan [TAG] Efekti' },
  { id: 'LEGEND', name: 'Efsane Kulüp', minPoints: 3000, color: '#fb7185', perkLabel: 'Kanatlı Efsane Arması' },
];

export interface ClubMilestoneSpec {
  key: string;
  category: 'PERK' | 'MEDAL' | 'CUP';
  label: string;
  description: string;
  accentColor: string;
  minPoints?: number;
  minWins?: number;
  minTrophies?: number;
}

export const CLUB_MILESTONES: ClubMilestoneSpec[] = [
  {
    key: 'club_first_win',
    category: 'MEDAL',
    label: 'İlk Kulüp Zaferi',
    description: 'İlk Kulüp Maçı veya Kulüpler Kupası galibiyeti',
    accentColor: '#34d399',
    minWins: 1,
  },
  {
    key: 'club_tier_bronze',
    category: 'PERK',
    label: 'Bronz Kalkan Rozeti',
    description: '100 Kulüp Puanına ulaş',
    accentColor: '#cd7f32',
    minPoints: 100,
  },
  {
    key: 'club_tier_gold',
    category: 'PERK',
    label: 'Altın Kulüp Çerçevesi',
    description: '500 Kulüp Puanına ulaş — altın afiş ve kalkan parıltısı',
    accentColor: '#facc15',
    minPoints: 500,
  },
  {
    key: 'club_tier_elite',
    category: 'PERK',
    label: 'Parlayan [TAG] Efekti',
    description: '1.500 Kulüp Puanına ulaş — üyelerin kulüp etiketi parlar',
    accentColor: '#22d3ee',
    minPoints: 1500,
  },
  {
    key: 'club_tier_legend',
    category: 'PERK',
    label: 'Kanatlı Efsane Arması',
    description: '3.000 Kulüp Puanına ulaş — kulüp kalkanı kanatlanır',
    accentColor: '#fb7185',
    minPoints: 3000,
  },
  {
    key: 'club_cup_crown',
    category: 'CUP',
    label: 'Şampiyon Kulüp Tacı',
    description: '21:00 Kulüpler Kupasını kazan — kalkanın üstünde altın taç',
    accentColor: '#fde047',
    minTrophies: 1,
  },
];

export type ProfileBannerId =
  | 'stadium_night'
  | 'cosmic_nebula'
  | 'inferno_blaze'
  | 'arctic_aurora'
  | 'royal_gold'
  | 'cyber_neon';

export type AvatarEmblemId =
  | 'number'
  | 'koi'
  | 'phoenix'
  | 'wolf'
  | 'crown'
  | 'bolt'
  | 'swords';

export const PROFILE_BANNERS: Array<{
  id: ProfileBannerId;
  name: string;
  accent: string;
}> = [
  { id: 'stadium_night', name: 'Stadyum Gecesi', accent: '#10b981' },
  { id: 'cosmic_nebula', name: 'Kozmik Bulutsu', accent: '#a855f7' },
  { id: 'inferno_blaze', name: 'Kor Fırtınası', accent: '#f97316' },
  { id: 'arctic_aurora', name: 'Kutup Işıkları', accent: '#22d3ee' },
  { id: 'royal_gold', name: 'Kraliyet Altını', accent: '#facc15' },
  { id: 'cyber_neon', name: 'Siber Arena', accent: '#6366f1' },
];

export const AVATAR_EMBLEMS: Array<{
  id: AvatarEmblemId;
  name: string;
  accent: string;
}> = [
  { id: 'number', name: 'Forma No', accent: '#e2e8f0' },
  { id: 'koi', name: 'Koi İkizleri', accent: '#f97316' },
  { id: 'phoenix', name: 'Alev Anka', accent: '#fb923c' },
  { id: 'wolf', name: 'Gölge Kurt', accent: '#38bdf8' },
  { id: 'crown', name: 'Kraliyet Tacı', accent: '#facc15' },
  { id: 'bolt', name: 'Şimşek', accent: '#22d3ee' },
  { id: 'swords', name: 'Arena Kılıçları', accent: '#f43f5e' },
];

export type QuickChatId = 1 | 2 | 3 | 4 | 5 | 6;

export const TEAM_QUICK_CHATS: Array<{ id: QuickChatId; text: string }> = [
  { id: 1, text: 'Pas ver!' },
  { id: 2, text: 'Defansa!' },
  { id: 3, text: 'Ver kaç!' },
  { id: 4, text: 'Boşa çıkın!' },
  { id: 5, text: 'Bende!' },
  { id: 6, text: 'Güzel gol!' },
];

export function getClubTierInfo(points: number): {
  current: ClubTierSpec;
  next: ClubTierSpec | null;
  progressPercent: number;
} {
  let idx = 0;
  for (let i = CLUB_TIERS.length - 1; i >= 0; i--) {
    if (points >= CLUB_TIERS[i].minPoints) {
      idx = i;
      break;
    }
  }
  const current = CLUB_TIERS[idx];
  const next = CLUB_TIERS[idx + 1] ?? null;
  const progressPercent = next
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(((points - current.minPoints) / (next.minPoints - current.minPoints)) * 100)
        )
      )
    : 100;
  return { current, next, progressPercent };
}
