import {
  calculateSeasonSoftReset,
  CHAMPION_RANK_INDEX,
  CURRENT_SEASON,
  DEMOTION_SHIELD_MATCHES,
  getRankIndexFromMmr,
  getRankStep,
  LEAGUES,
  RANKED_MODES,
  STARTING_RANK_INDEX,
  type LeagueId,
  type ModeRatingDTO,
  type PlayerRewardDTO,
  type RankedMode,
  type RewardCategory,
  type SeasonHistoryDTO,
  type SeasonInfo,
} from '@haxarena/shared';
import { prisma } from '../lib/prisma';

const LEAGUE_REWARD_META: Record<
  LeagueId,
  { frameLabel: string; colorLabel: string; titleLabel: string; accent: string; minIdx: number }
> = {
  BRONZE: {
    frameLabel: 'Bronz Çerçeve',
    colorLabel: 'Bronz İsim',
    titleLabel: 'Bronz Oyuncu',
    accent: '#cd7f32',
    minIdx: 0,
  },
  SILVER: {
    frameLabel: 'Gümüş Çerçeve',
    colorLabel: 'Gümüş İsim',
    titleLabel: 'Gümüş Taktisyen',
    accent: '#cbd5e1',
    minIdx: 3,
  },
  GOLD: {
    frameLabel: 'Altın Çerçeve',
    colorLabel: 'Altın İsim',
    titleLabel: 'Altın Golcü',
    accent: '#facc15',
    minIdx: 6,
  },
  PLATINUM: {
    frameLabel: 'Platin Çerçeve',
    colorLabel: 'Platin İsim',
    titleLabel: 'Platin Yıldız',
    accent: '#22d3ee',
    minIdx: 9,
  },
  DIAMOND: {
    frameLabel: 'Elmas Çerçeve',
    colorLabel: 'Elmas İsim',
    titleLabel: 'Elmas Maestro',
    accent: '#818cf8',
    minIdx: 12,
  },
  MASTER: {
    frameLabel: 'Usta Çerçeve',
    colorLabel: 'Usta İsim',
    titleLabel: 'Arena Ustası',
    accent: '#e879f9',
    minIdx: 15,
  },
  GRANDMASTER: {
    frameLabel: 'Büyük Usta Çerçeve',
    colorLabel: 'Büyük Usta İsim',
    titleLabel: 'Büyük Usta',
    accent: '#fb7185',
    minIdx: 18,
  },
  CHAMPION: {
    frameLabel: 'Şampiyon Çerçeve',
    colorLabel: 'Şampiyon Altın İsim',
    titleLabel: 'Sezon Şampiyonu',
    accent: '#fde047',
    minIdx: 21,
  },
};

export function serializeSeason(s: {
  id: string;
  number: number;
  name: string;
  startsAt: Date;
  endsAt: Date;
  isActive: boolean;
}): SeasonInfo {
  const daysRemaining = Math.max(
    0,
    Math.ceil((s.endsAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000))
  );
  return {
    id: s.id,
    number: s.number,
    name: s.name,
    startsAt: s.startsAt.toISOString(),
    endsAt: s.endsAt.toISOString(),
    daysRemaining,
    isActive: s.isActive,
  };
}

export function serializeModeRating(r: {
  mode: string;
  rankIndex: number;
  rp: number;
  peakRankIndex: number;
  demotionShield: number;
  wins: number;
  losses: number;
  goals: number;
  assists: number;
  saves: number;
  placementPlayed: number;
  hiddenMmr: number;
}): ModeRatingDTO {
  const step = getRankStep(r.rankIndex);
  const peakStep = getRankStep(r.peakRankIndex);
  return {
    mode: r.mode as RankedMode,
    rankIndex: r.rankIndex,
    rankLabel: step.label,
    leagueId: step.league.id,
    rp: r.rp,
    peakRankIndex: r.peakRankIndex,
    peakRankLabel: peakStep.label,
    demotionShield: r.demotionShield,
    wins: r.wins,
    losses: r.losses,
    goals: r.goals,
    assists: r.assists,
    saves: r.saves,
    placementPlayed: r.placementPlayed,
    championMmr: r.rankIndex === CHAMPION_RANK_INDEX ? r.hiddenMmr : undefined,
  };
}

class SeasonService {
  private rolloverTimer: NodeJS.Timeout | null = null;

  public async initialize(): Promise<void> {
    const active = await this.getActiveSeason();
    await this.backfillLegacyUsers(active.id, active.number);

    // Check every 10 minutes whether the active season ended
    if (!this.rolloverTimer) {
      this.rolloverTimer = setInterval(() => {
        void this.checkSeasonRollover();
      }, 10 * 60 * 1000);
    }
  }

  public async getActiveSeason() {
    let season = await prisma.season.findFirst({
      where: { isActive: true },
      orderBy: { number: 'desc' },
    });

    if (!season) {
      const startsAt = new Date();
      const endsAt = new Date(
        startsAt.getTime() + CURRENT_SEASON.durationDays * 24 * 60 * 60 * 1000
      );
      season = await prisma.season.create({
        data: {
          number: CURRENT_SEASON.number,
          name: CURRENT_SEASON.name,
          startsAt,
          endsAt,
          isActive: true,
        },
      });
    }

    return season;
  }

  /**
   * Backward-compatible migration: ensures every existing user has independent 3v3 & 5v5
   * PlayerModeRating records while preserving their prior MMR/stats.
   */
  private async backfillLegacyUsers(seasonId: string, seasonNumber: number): Promise<void> {
    const users = await prisma.user.findMany({
      include: {
        modeRatings: { where: { seasonId } },
      },
    });

    for (const u of users) {
      const existingModes = new Set(u.modeRatings.map((m) => m.mode));
      const derivedRankIdx = getRankIndexFromMmr(u.mmr);
      for (const mode of RANKED_MODES) {
        if (!existingModes.has(mode)) {
          // Slightly stagger 5v5 vs 3v3 for seeded demo diversity only if untouched, preserving user's real MMR
          const initialMmr = u.mmr;
          const initialIdx = u.wins + u.losses > 0 ? derivedRankIdx : STARTING_RANK_INDEX;
          await prisma.playerModeRating.create({
            data: {
              userId: u.id,
              seasonId,
              mode,
              hiddenMmr: initialMmr,
              rankIndex: initialIdx,
              rp: u.wins + u.losses > 0 ? 35 : 0,
              peakRankIndex: initialIdx,
              peakMmr: Math.max(initialMmr, u.seasonMmrPeak),
              demotionShield: DEMOTION_SHIELD_MATCHES,
              wins: mode === 'RANKED_3V3' ? u.wins : 0,
              losses: mode === 'RANKED_3V3' ? u.losses : 0,
              goals: mode === 'RANKED_3V3' ? u.goals : 0,
              assists: mode === 'RANKED_3V3' ? u.assists : 0,
              saves: mode === 'RANKED_3V3' ? u.saves : 0,
              placementPlayed: mode === 'RANKED_3V3' ? u.placementMatches : 0,
            },
          });
        }
      }
      if (u.wins + u.losses > 0) {
        await this.grantLeagueMilestoneRewards(u.id, derivedRankIdx, seasonNumber);
      }
    }
  }

  public async getOrCreateModeRating(userId: string, mode: RankedMode) {
    const season = await this.getActiveSeason();
    const existing = await prisma.playerModeRating.findUnique({
      where: { userId_seasonId_mode: { userId, seasonId: season.id, mode } },
    });
    if (existing) return { season, rating: existing };

    const created = await prisma.playerModeRating.create({
      data: {
        userId,
        seasonId: season.id,
        mode,
        hiddenMmr: 1000,
        rankIndex: STARTING_RANK_INDEX,
        rp: 0,
        peakRankIndex: STARTING_RANK_INDEX,
        peakMmr: 1000,
        demotionShield: DEMOTION_SHIELD_MATCHES,
      },
    });
    return { season, rating: created };
  }

  public async getUserModeRatings(userId: string): Promise<{
    season: SeasonInfo;
    ratings: ModeRatingDTO[];
  }> {
    const season = await this.getActiveSeason();
    const results: ModeRatingDTO[] = [];
    for (const mode of RANKED_MODES) {
      const { rating } = await this.getOrCreateModeRating(userId, mode);
      results.push(serializeModeRating(rating));
    }
    return {
      season: serializeSeason(season),
      ratings: results,
    };
  }

  public async getUserSeasonHistory(userId: string): Promise<SeasonHistoryDTO[]> {
    const rows = await prisma.seasonHistory.findMany({
      where: { userId },
      include: { season: true },
      orderBy: [{ season: { number: 'desc' } }, { mode: 'asc' }],
    });
    return rows.map((r) => ({
      id: r.id,
      seasonNumber: r.season.number,
      seasonName: r.season.name,
      mode: r.mode as RankedMode,
      finalRankIndex: r.finalRankIndex,
      finalRankLabel: getRankStep(r.finalRankIndex).label,
      peakRankIndex: r.peakRankIndex,
      peakRankLabel: getRankStep(r.peakRankIndex).label,
      wins: r.wins,
      losses: r.losses,
    }));
  }

  public async ensureStarterCosmetics(userId: string): Promise<void> {
    const starters: Array<{ key: string; category: RewardCategory; label: string; accent: string }> = [
      { key: 'frame_inferno', category: 'FRAME', label: 'Alev Çemberi', accent: '#f97316' },
      { key: 'title_hayalet', category: 'TITLE', label: 'Hayalet', accent: '#c084fc' },
    ];
    for (const item of starters) {
      await prisma.playerReward.upsert({
        where: { userId_rewardKey: { userId, rewardKey: item.key } },
        update: {},
        create: {
          userId,
          rewardKey: item.key,
          category: item.category,
          label: item.label,
          seasonNumber: null,
          accentColor: item.accent,
        },
      });
    }
  }

  public async getUserRewards(userId: string): Promise<PlayerRewardDTO[]> {
    await this.ensureStarterCosmetics(userId);
    const rows = await prisma.playerReward.findMany({
      where: { userId },
      orderBy: [{ unlockedAt: 'desc' }],
    });
    return rows.map((r) => ({
      id: r.id,
      rewardKey: r.rewardKey,
      category: r.category as RewardCategory,
      label: r.label,
      seasonNumber: r.seasonNumber,
      accentColor: r.accentColor,
      showcased: r.showcased,
      equipped: r.equipped,
      unlockedAt: r.unlockedAt.toISOString(),
    }));
  }

  public async getEquippedCosmetics(userId: string): Promise<{
    equippedFrame: string | null;
    equippedFrameKey: string | null;
    equippedNameColor: string | null;
    equippedNameKey: string | null;
    equippedTitle: string | null;
  }> {
    const equipped = await prisma.playerReward.findMany({
      where: { userId, equipped: true },
    });
    const frame = equipped.find((r) => r.category === 'FRAME');
    const nameColor = equipped.find((r) => r.category === 'NAME_COLOR');
    const title = equipped.find((r) => r.category === 'TITLE');
    return {
      equippedFrame: frame?.accentColor ?? null,
      equippedFrameKey: frame?.rewardKey ?? null,
      equippedNameColor: nameColor?.accentColor ?? null,
      equippedNameKey: nameColor?.rewardKey ?? null,
      equippedTitle: title?.label ?? null,
    };
  }

  /**
   * Unlocks permanent Profile Frame, Name Color & Title for every league reached up to peakRankIndex.
   */
  public async grantLeagueMilestoneRewards(
    userId: string,
    peakRankIndex: number,
    seasonNumber: number
  ): Promise<void> {
    for (const league of LEAGUES) {
      const meta = LEAGUE_REWARD_META[league.id];
      if (peakRankIndex < meta.minIdx) continue;

      const items: Array<{ key: string; category: RewardCategory; label: string }> = [
        { key: `frame_${league.id.toLowerCase()}`, category: 'FRAME', label: meta.frameLabel },
        { key: `title_${league.id.toLowerCase()}`, category: 'TITLE', label: meta.titleLabel },
      ];
      // Name colors unlock from Gold and above
      if (meta.minIdx >= 6) {
        items.push({
          key: `color_${league.id.toLowerCase()}`,
          category: 'NAME_COLOR',
          label: meta.colorLabel,
        });
      }

      for (const item of items) {
        await prisma.playerReward.upsert({
          where: { userId_rewardKey: { userId, rewardKey: item.key } },
          update: {},
          create: {
            userId,
            rewardKey: item.key,
            category: item.category,
            label: item.label,
            seasonNumber,
            accentColor: meta.accent,
          },
        });
      }
    }
  }

  /**
   * Automatic end-of-season transition:
   * 1) Archives all mode ratings into SeasonHistory
   * 2) Awards Season Cups & Medals based on peak rank
   * 3) Performs Mobile Legends–style Platin-ceiling rank reset + 35% Hidden MMR soft reset
   * 4) Starts next 90-day season
   */
  public async checkSeasonRollover(force = false): Promise<boolean> {
    const active = await this.getActiveSeason();
    if (!force && active.endsAt.getTime() > Date.now()) {
      return false;
    }

    const ratings = await prisma.playerModeRating.findMany({
      where: { seasonId: active.id },
    });

    const nextNum = active.number + 1;
    const startsAt = new Date();
    const endsAt = new Date(
      startsAt.getTime() + CURRENT_SEASON.durationDays * 24 * 60 * 60 * 1000
    );

    const nextSeason = await prisma.$transaction(async (tx) => {
      await tx.season.update({
        where: { id: active.id },
        data: { isActive: false },
      });
      return tx.season.create({
        data: {
          number: nextNum,
          name: `Sezon ${nextNum}`,
          startsAt,
          endsAt,
          isActive: true,
        },
      });
    });

    const userBestPeak = new Map<string, number>();

    for (const r of ratings) {
      // Archive season result
      await prisma.seasonHistory.upsert({
        where: {
          userId_seasonId_mode: { userId: r.userId, seasonId: active.id, mode: r.mode },
        },
        update: {},
        create: {
          userId: r.userId,
          seasonId: active.id,
          mode: r.mode,
          finalRankIndex: r.rankIndex,
          finalRp: r.rp,
          peakRankIndex: r.peakRankIndex,
          finalMmr: r.hiddenMmr,
          wins: r.wins,
          losses: r.losses,
        },
      });

      const prevPeak = userBestPeak.get(r.userId) ?? -1;
      if (r.wins + r.losses > 0 && r.peakRankIndex > prevPeak) {
        userBestPeak.set(r.userId, r.peakRankIndex);
      }

      // MLBB-style Platin-ceiling reset + 35% Hidden MMR soft reset
      const reset = calculateSeasonSoftReset(r.rankIndex, r.hiddenMmr);
      await prisma.playerModeRating.create({
        data: {
          userId: r.userId,
          seasonId: nextSeason.id,
          mode: r.mode,
          hiddenMmr: reset.newHiddenMmr,
          rankIndex: reset.newRankIndex,
          rp: reset.newRp,
          peakRankIndex: reset.newRankIndex,
          peakMmr: reset.newHiddenMmr,
          demotionShield: reset.newShield,
        },
      });
    }

    // Award Season Cups & Medals permanently to showcase inventory
    for (const [userId, peakIdx] of userBestPeak.entries()) {
      const peakStep = getRankStep(peakIdx);
      const league = peakStep.league;
      await this.grantLeagueMilestoneRewards(userId, peakIdx, active.number);

      await prisma.playerReward.upsert({
        where: {
          userId_rewardKey: { userId, rewardKey: `s${active.number}_medal_${league.id.toLowerCase()}` },
        },
        update: {},
        create: {
          userId,
          rewardKey: `s${active.number}_medal_${league.id.toLowerCase()}`,
          category: 'MEDAL',
          label: `${active.name} • ${league.name} Madalyası`,
          seasonNumber: active.number,
          accentColor: league.color,
          showcased: true,
        },
      });

      if (peakIdx >= 6) {
        // Gold and above also earn a permanent Season Cup
        await prisma.playerReward.upsert({
          where: {
            userId_rewardKey: { userId, rewardKey: `s${active.number}_cup_${league.id.toLowerCase()}` },
          },
          update: {},
          create: {
            userId,
            rewardKey: `s${active.number}_cup_${league.id.toLowerCase()}`,
            category: 'CUP',
            label: `${active.name} • ${league.name} Kupası`,
            seasonNumber: active.number,
            accentColor: league.color,
            showcased: true,
          },
        });
      }
    }

    // Award Season Medals permanently to Top 3 Clubs
    const topClubs = await prisma.club.findMany({
      where: { points: { gt: 0 } },
      orderBy: [{ points: 'desc' }, { trophies: 'desc' }],
      take: 3,
    });
    const clubColors = ['#facc15', '#cbd5e1', '#cd7f32'];
    const clubRankNames = ['Şampiyon Kulüp', 'Sezon İkincisi', 'Sezon Üçüncüsü'];
    for (let i = 0; i < topClubs.length; i++) {
      const tc = topClubs[i];
      await prisma.clubReward.upsert({
        where: { clubId_rewardKey: { clubId: tc.id, rewardKey: `s${active.number}_club_top${i + 1}` } },
        update: {},
        create: {
          clubId: tc.id,
          rewardKey: `s${active.number}_club_top${i + 1}`,
          category: 'MEDAL',
          label: `${active.name} • ${clubRankNames[i]}`,
          description: `${active.name} kulüp sıralamasında #${i + 1}`,
          accentColor: clubColors[i],
        },
      });
    }

    console.log(`[HaxArena] ${active.name} arşivlendi, ${nextSeason.name} başlatıldı.`);
    return true;
  }
}

export const seasonService = new SeasonService();
