export type LeagueId =
  | 'BRONZE'
  | 'SILVER'
  | 'GOLD'
  | 'PLATINUM'
  | 'DIAMOND'
  | 'MASTER'
  | 'GRANDMASTER'
  | 'CHAMPION';

// Legacy alias kept for backward compatibility
export type RankTierId = LeagueId;

export interface LeagueDefinition {
  id: LeagueId;
  name: string;
  color: string;
  bgClass: string;
  badgeEmoji: string;
  hasDivisions: boolean;
}

export const LEAGUES: LeagueDefinition[] = [
  {
    id: 'BRONZE',
    name: 'Bronz',
    color: '#cd7f32',
    bgClass: 'from-amber-800 to-orange-950',
    badgeEmoji: '🥉',
    hasDivisions: true,
  },
  {
    id: 'SILVER',
    name: 'Gümüş',
    color: '#cbd5e1',
    bgClass: 'from-slate-400 to-slate-700',
    badgeEmoji: '🥈',
    hasDivisions: true,
  },
  {
    id: 'GOLD',
    name: 'Altın',
    color: '#facc15',
    bgClass: 'from-yellow-400 to-amber-700',
    badgeEmoji: '🥇',
    hasDivisions: true,
  },
  {
    id: 'PLATINUM',
    name: 'Platin',
    color: '#22d3ee',
    bgClass: 'from-cyan-400 to-teal-700',
    badgeEmoji: '💎',
    hasDivisions: true,
  },
  {
    id: 'DIAMOND',
    name: 'Elmas',
    color: '#818cf8',
    bgClass: 'from-indigo-400 to-purple-700',
    badgeEmoji: '🔷',
    hasDivisions: true,
  },
  {
    id: 'MASTER',
    name: 'Usta',
    color: '#e879f9',
    bgClass: 'from-fuchsia-500 to-purple-900',
    badgeEmoji: '⚡',
    hasDivisions: true,
  },
  {
    id: 'GRANDMASTER',
    name: 'Büyük Usta',
    color: '#fb7185',
    bgClass: 'from-rose-500 to-red-900',
    badgeEmoji: '🔥',
    hasDivisions: true,
  },
  {
    id: 'CHAMPION',
    name: 'Şampiyon',
    color: '#fde047',
    bgClass: 'from-amber-400 via-orange-500 to-rose-600',
    badgeEmoji: '👑',
    hasDivisions: false,
  },
];

export interface RankStepDefinition {
  index: number; // 0 (Bronz III) .. 20 (Büyük Usta I), 21 (Şampiyon)
  league: LeagueDefinition;
  division: 'III' | 'II' | 'I' | null;
  label: string;
  anchorMmr: number;
}

const DIVISIONS: Array<'III' | 'II' | 'I'> = ['III', 'II', 'I'];

export const RANK_STEPS: RankStepDefinition[] = (() => {
  const steps: RankStepDefinition[] = [];
  let idx = 0;
  let anchor = 650;
  for (const league of LEAGUES) {
    if (league.hasDivisions) {
      for (const div of DIVISIONS) {
        steps.push({
          index: idx,
          league,
          division: div,
          label: `${league.name} ${div}`,
          anchorMmr: anchor,
        });
        idx++;
        anchor += 75;
      }
    } else {
      steps.push({
        index: idx,
        league,
        division: null,
        label: league.name,
        anchorMmr: anchor, // 2225
      });
      idx++;
    }
  }
  return steps;
})();

export const CHAMPION_RANK_INDEX = RANK_STEPS.length - 1; // 21
export const STARTING_RANK_INDEX = 0; // Bronz III (0 RP başlangıç; gizli MMR 1000 başlar)
export const DEMOTION_SHIELD_MATCHES = 2;

export function getRankStep(rankIndex: number): RankStepDefinition {
  const clamped = Math.max(0, Math.min(CHAMPION_RANK_INDEX, Math.round(rankIndex)));
  return RANK_STEPS[clamped];
}

export function getRankIndexFromMmr(mmr: number): number {
  const clamped = Math.max(0, Math.round(mmr));
  for (let i = RANK_STEPS.length - 1; i >= 0; i--) {
    if (clamped >= RANK_STEPS[i].anchorMmr) {
      return i;
    }
  }
  return 0;
}

// Legacy compatibility helpers (used in non-mode contexts like generic MMR badges)
export interface RankTierDefinition {
  id: RankTierId;
  name: string;
  minMmr: number;
  maxMmr: number | null;
  color: string;
  bgClass: string;
  badgeEmoji: string;
}

export const RANK_TIERS: RankTierDefinition[] = LEAGUES.map((league, i) => {
  const firstStep = RANK_STEPS.find((s) => s.league.id === league.id)!;
  const nextLeague = LEAGUES[i + 1];
  const nextFirstStep = nextLeague
    ? RANK_STEPS.find((s) => s.league.id === nextLeague.id)
    : undefined;
  return {
    id: league.id,
    name: league.name,
    minMmr: i === 0 ? 0 : firstStep.anchorMmr,
    maxMmr: nextFirstStep ? nextFirstStep.anchorMmr - 1 : null,
    color: league.color,
    bgClass: league.bgClass,
    badgeEmoji: league.badgeEmoji,
  };
});

export interface RankInfo {
  mmr: number;
  tier: RankTierDefinition;
  nextTier: RankTierDefinition | null;
  progressPercent: number;
}

export function getRankTier(mmr: number): RankTierDefinition {
  const step = getRankStep(getRankIndexFromMmr(mmr));
  return RANK_TIERS.find((t) => t.id === step.league.id) ?? RANK_TIERS[0];
}

export function getRankInfo(mmr: number): RankInfo {
  const clamped = Math.max(0, Math.round(mmr));
  const tierIndex = RANK_TIERS.findIndex((t, idx) => {
    const next = RANK_TIERS[idx + 1];
    return clamped >= t.minMmr && (!next || clamped < next.minMmr);
  });
  const safeIdx = tierIndex === -1 ? RANK_TIERS.length - 1 : tierIndex;
  const tier = RANK_TIERS[safeIdx];
  const nextTier = RANK_TIERS[safeIdx + 1] ?? null;

  let progressPercent = 100;
  if (nextTier) {
    const span = Math.max(1, nextTier.minMmr - tier.minMmr);
    progressPercent = Math.min(100, Math.max(0, Math.round(((clamped - tier.minMmr) / span) * 100)));
  }

  return { mmr: clamped, tier, nextTier, progressPercent };
}

export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

export function calculateTeamEloDelta(
  teamAvgMmr: number,
  opponentAvgMmr: number,
  won: boolean,
  kFactor = 32
): number {
  const expected = expectedScore(teamAvgMmr, opponentAvgMmr);
  const actual = won ? 1 : 0;
  const rawDelta = Math.round(kFactor * (actual - expected));
  if (won) {
    return Math.max(6, Math.min(38, rawDelta));
  }
  return Math.min(-6, Math.max(-38, rawDelta));
}

export function applyEloDelta(currentMmr: number, delta: number): number {
  return Math.max(0, Math.round(currentMmr + delta));
}

export interface RankedUpdateInput {
  currentHiddenMmr: number;
  currentRankIndex: number;
  currentRp: number;
  demotionShield: number;
  teamAvgMmr: number;
  opponentAvgMmr: number;
  won: boolean;
  isPlacement: boolean;
  /** Anti-abuse diminishing multiplier (1.0 normal, 0.5 / 0.25 / 0.0 on repeated opponent farming) */
  diminishingFactor?: number;
}

export interface RankedUpdateResult {
  mmrBefore: number;
  mmrAfter: number;
  mmrDelta: number;
  rankIndexBefore: number;
  rankIndexAfter: number;
  rpBefore: number;
  rpAfter: number;
  rpDelta: number;
  demotionShieldAfter: number;
  promoted: boolean;
  demoted: boolean;
  shieldSaved: boolean;
}

/**
 * Computes separate Hidden MMR (team Elo) and Visible Rank Points (0-100 RP per sub-division)
 * with MMR-rank convergence pull, balanced clamps, and 2-match demotion protection.
 */
export function calculateRankedUpdate(input: RankedUpdateInput): RankedUpdateResult {
  const {
    currentHiddenMmr,
    currentRankIndex,
    currentRp,
    demotionShield,
    teamAvgMmr,
    opponentAvgMmr,
    won,
    isPlacement,
    diminishingFactor = 1,
  } = input;

  const kFactor = isPlacement ? 44 : 32;
  const expected = expectedScore(teamAvgMmr, opponentAvgMmr);

  // 1. Hidden MMR update
  let rawMmrDelta = calculateTeamEloDelta(teamAvgMmr, opponentAvgMmr, won, kFactor);
  rawMmrDelta = Math.round(rawMmrDelta * diminishingFactor);
  const mmrAfter = applyEloDelta(currentHiddenMmr, rawMmrDelta);
  const mmrDelta = mmrAfter - currentHiddenMmr;

  // 2. Visible RP update (dynamic based on opponent strength + hidden MMR vs visible rank gap)
  const step = getRankStep(currentRankIndex);
  const mmrGap = mmrAfter - step.anchorMmr; // positive => hidden MMR is above current visible rank
  const convergencePull = Math.max(-8, Math.min(10, Math.round(mmrGap * 0.04)));

  let rawRpDelta: number;
  if (won) {
    // Equal match (expected 0.5) => +25 base
    const oppAdjust = Math.round((0.5 - expected) * 20);
    rawRpDelta = Math.max(10, Math.min(38, 25 + oppAdjust + convergencePull));
  } else {
    // Equal match (expected 0.5) => -20 base
    const oppAdjust = Math.round((0.5 - expected) * 18); // losing to stronger => positive adjust => smaller loss
    rawRpDelta = Math.min(-10, Math.max(-34, -20 + oppAdjust + convergencePull));
  }

  const rpDelta = Math.round(rawRpDelta * diminishingFactor);

  // 3. Apply RP change with Promotion / Demotion / Shield rules
  let rankIndexAfter = currentRankIndex;
  let rpAfter = currentRp;
  let demotionShieldAfter = demotionShield;
  let promoted = false;
  let demoted = false;
  let shieldSaved = false;

  if (currentRankIndex === CHAMPION_RANK_INDEX) {
    // Champion League: ranked by MMR / Champion points (no 100 RP cap)
    rpAfter = Math.max(0, currentRp + rpDelta);
    if (!won && mmrAfter < step.anchorMmr - 45) {
      if (demotionShieldAfter > 0) {
        demotionShieldAfter--;
        shieldSaved = true;
      } else {
        rankIndexAfter = CHAMPION_RANK_INDEX - 1; // Büyük Usta I
        rpAfter = 75;
        demoted = true;
      }
    }
  } else if (won) {
    const sum = currentRp + rpDelta;
    if (sum >= 100) {
      if (currentRankIndex + 1 === CHAMPION_RANK_INDEX) {
        rankIndexAfter = CHAMPION_RANK_INDEX;
        rpAfter = Math.max(0, sum - 100);
      } else {
        rankIndexAfter = currentRankIndex + 1;
        rpAfter = Math.min(50, sum - 100);
      }
      demotionShieldAfter = DEMOTION_SHIELD_MATCHES;
      promoted = true;
    } else {
      rpAfter = sum;
    }
  } else {
    const sum = currentRp + rpDelta;
    if (sum < 0) {
      if (currentRankIndex === 0) {
        rpAfter = 0;
      } else if (demotionShieldAfter > 0) {
        rpAfter = 0;
        demotionShieldAfter--;
        shieldSaved = true;
      } else {
        rankIndexAfter = currentRankIndex - 1;
        rpAfter = 75;
        demoted = true;
      }
    } else {
      rpAfter = sum;
    }
  }

  return {
    mmrBefore: currentHiddenMmr,
    mmrAfter,
    mmrDelta,
    rankIndexBefore: currentRankIndex,
    rankIndexAfter,
    rpBefore: currentRp,
    rpAfter,
    rpDelta,
    demotionShieldAfter,
    promoted,
    demoted,
    shieldSaved,
  };
}

/**
 * Mobile Legends–style seasonal reset table (Platin III–I ceiling) + 35% Hidden MMR soft reset.
 */
export function calculateSeasonSoftReset(
  rankIndex: number,
  hiddenMmr: number
): { newRankIndex: number; newRp: number; newHiddenMmr: number; newShield: number } {
  const newHiddenMmr = Math.max(400, Math.round(1000 + (hiddenMmr - 1000) * 0.65));

  let newRankIndex: number;
  if (rankIndex <= 2) {
    // Bronz III–I -> stays same
    newRankIndex = rankIndex;
  } else if (rankIndex <= 4) {
    // Gümüş III–II -> Gümüş III
    newRankIndex = 3;
  } else if (rankIndex === 5) {
    // Gümüş I -> Gümüş II
    newRankIndex = 4;
  } else if (rankIndex === 6) {
    // Altın III -> Gümüş I
    newRankIndex = 5;
  } else if (rankIndex <= 8) {
    // Altın II–I -> Altın III
    newRankIndex = 6;
  } else if (rankIndex === 9) {
    // Platin III -> Altın I
    newRankIndex = 8;
  } else if (rankIndex <= 11) {
    // Platin II–I -> Platin III
    newRankIndex = 9;
  } else if (rankIndex <= 14) {
    // Elmas III–I -> Platin III (9)
    newRankIndex = 9;
  } else if (rankIndex <= 17) {
    // Usta III–I -> Platin II (10)
    newRankIndex = 10;
  } else {
    // Büyük Usta III–I & Şampiyon -> Platin I (11)
    newRankIndex = 11;
  }

  return {
    newRankIndex,
    newRp: 0,
    newHiddenMmr,
    newShield: DEMOTION_SHIELD_MATCHES,
  };
}
