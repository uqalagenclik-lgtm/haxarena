import {
  applyEloDelta,
  calculateRankedUpdate,
  calculateTeamEloDelta,
  CLUB_CVC_LOSS_POINTS,
  CLUB_CVC_WIN_POINTS,
  CLUB_RANKED_WIN_POINTS,
  CURRENT_SEASON,
  type GameMode,
  type MatchEndSummary,
  type RankedMode,
  type StadiumSize,
  type Team,
} from '@haxarena/shared';
import { prisma } from '../lib/prisma';
import { seasonService } from './SeasonService';

export interface ParticipantResultInput {
  userId: string;
  username: string;
  team: Team;
  goals: number;
  assists: number;
  saves: number;
  wasAfk?: boolean;
}

export interface PersistMatchParams {
  matchKey?: string;
  mode: GameMode;
  stadiumSize: StadiumSize;
  redScore: number;
  blueScore: number;
  winnerTeam: Team;
  durationSec: number;
  isOvertime: boolean;
  forfeited?: boolean;
  tournamentId?: string;
  tournamentMatchId?: string;
  tournamentRoundLabel?: string;
  redClubId?: string | null;
  blueClubId?: string | null;
  participants: ParticipantResultInput[];
}

function isActiveRankedMode(mode: GameMode): mode is RankedMode {
  return mode === 'RANKED_3V3' || mode === 'RANKED_5V5';
}

export async function persistMatchResult(params: PersistMatchParams): Promise<MatchEndSummary> {
  const {
    matchKey,
    mode,
    stadiumSize,
    redScore,
    blueScore,
    winnerTeam,
    durationSec,
    isOvertime,
    forfeited,
    tournamentId,
    tournamentMatchId,
    tournamentRoundLabel,
    redClubId,
    blueClubId,
    participants,
  } = params;

  // Idempotency guard: prevent the same match from ever awarding points twice
  if (matchKey) {
    const duplicate = await prisma.match.findUnique({ where: { matchKey } });
    if (duplicate) {
      return {
        winnerTeam,
        redScore,
        blueScore,
        isOvertime,
        mode,
        tournamentId,
        tournamentMatchId,
        tournamentRoundLabel,
        forfeited,
        scoreboard: [],
        mmrChanges: [],
      };
    }
  }

  const isRanked = isActiveRankedMode(mode);
  const isCvc = mode === 'CVC';

  const userIds = Array.from(new Set(participants.map((p) => p.userId)));
  if (mode === 'PRACTICE' || userIds.length === 0) {
    return {
      winnerTeam,
      redScore,
      blueScore,
      isOvertime,
      mode,
      tournamentId,
      tournamentMatchId,
      tournamentRoundLabel,
      forfeited,
      scoreboard: [],
      mmrChanges: [],
    };
  }

  const dbUsers = await prisma.user.findMany({
    where: { id: { in: userIds } },
    include: { club: true },
  });
  const userMap = new Map(dbUsers.map((u) => [u.id, u]));

  // Anti-abuse: detect repeated opponent farming within the last 60 minutes in Ranked
  let diminishingFactor = 1.0;
  let suspiciousReason: string | null = null;
  let suspiciousDetails = '';

  if (isRanked) {
    const redIds = participants.filter((p) => p.team === 'RED').map((p) => p.userId);
    const blueIds = participants.filter((p) => p.team === 'BLUE').map((p) => p.userId);

    if (redIds.length > 0 && blueIds.length > 0) {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const recentSameMode = await prisma.match.findMany({
        where: { mode, createdAt: { gte: oneHourAgo } },
        include: { participants: { select: { userId: true, team: true } } },
        take: 40,
      });

      let repeatedCount = 0;
      for (const m of recentSameMode) {
        const mRed = new Set(m.participants.filter((x) => x.team === 'RED').map((x) => x.userId));
        const mBlue = new Set(m.participants.filter((x) => x.team === 'BLUE').map((x) => x.userId));
        const samePair =
          (redIds.some((id) => mRed.has(id)) && blueIds.some((id) => mBlue.has(id))) ||
          (redIds.some((id) => mBlue.has(id)) && blueIds.some((id) => mRed.has(id)));
        if (samePair) repeatedCount++;
      }

      if (repeatedCount >= 5) {
        diminishingFactor = 0;
        suspiciousReason = 'REPEATED_OPPONENT';
        suspiciousDetails = `Son 1 saatte aynı rakiplerle ${repeatedCount + 1}. dereceli maç (puan 0x).`;
      } else if (repeatedCount >= 4) {
        diminishingFactor = 0.25;
        suspiciousReason = 'REPEATED_OPPONENT';
        suspiciousDetails = `Son 1 saatte aynı rakiplerle ${repeatedCount + 1}. dereceli maç (puan 0.25x).`;
      } else if (repeatedCount >= 3) {
        diminishingFactor = 0.5;
        suspiciousReason = 'REPEATED_OPPONENT';
        suspiciousDetails = `Son 1 saatte aynı rakiplerle ${repeatedCount + 1}. dereceli maç (puan 0.5x).`;
      }
    }

    if (forfeited && durationSec < 15) {
      suspiciousReason = suspiciousReason ?? 'ULTRA_SHORT_FORFEIT';
      suspiciousDetails += ` Kısa süreli hükmen bitiş (${durationSec} sn).`;
    }
  }

  const mmrChanges: MatchEndSummary['mmrChanges'] = [];
  const clubRankedBonuses = new Map<string, number>();

  // MODE-ISOLATED RANKED COMPUTATION (3v3 and 5v5 completely separate!)
  if (isRanked) {
    const activeSeason = await seasonService.getActiveSeason();
    const ratingMap = new Map<string, Awaited<ReturnType<typeof seasonService.getOrCreateModeRating>>['rating']>();
    for (const uid of userIds) {
      const { rating } = await seasonService.getOrCreateModeRating(uid, mode);
      ratingMap.set(uid, rating);
    }

    const redRatings = participants
      .filter((p) => p.team === 'RED')
      .map((p) => ratingMap.get(p.userId))
      .filter((r): r is NonNullable<typeof r> => Boolean(r));
    const blueRatings = participants
      .filter((p) => p.team === 'BLUE')
      .map((p) => ratingMap.get(p.userId))
      .filter((r): r is NonNullable<typeof r> => Boolean(r));

    const redAvgMmr =
      redRatings.length > 0
        ? redRatings.reduce((acc, r) => acc + r.hiddenMmr, 0) / redRatings.length
        : 1000;
    const blueAvgMmr =
      blueRatings.length > 0
        ? blueRatings.reduce((acc, r) => acc + r.hiddenMmr, 0) / blueRatings.length
        : 1000;

    const updates: Array<{
      p: ParticipantResultInput;
      ratingId: string;
      res: ReturnType<typeof calculateRankedUpdate>;
      peakRankIndex: number;
      peakMmr: number;
      won: boolean;
    }> = [];

    for (const p of participants) {
      const rating = ratingMap.get(p.userId);
      const dbUser = userMap.get(p.userId);
      if (!rating || !dbUser) continue;

      const won = p.team === winnerTeam;
      const teamAvg = p.team === 'RED' ? redAvgMmr : blueAvgMmr;
      const oppAvg = p.team === 'RED' ? blueAvgMmr : redAvgMmr;

      // AFK player receives loss penalty even if teammates carried the win
      const effectiveWon = p.wasAfk ? false : won;
      const isPlacement = rating.placementPlayed < CURRENT_SEASON.placementMatchesRequired;

      const res = calculateRankedUpdate({
        currentHiddenMmr: rating.hiddenMmr,
        currentRankIndex: rating.rankIndex,
        currentRp: rating.rp,
        demotionShield: rating.demotionShield,
        teamAvgMmr: teamAvg,
        opponentAvgMmr: oppAvg,
        won: effectiveWon,
        isPlacement,
        diminishingFactor,
      });

      updates.push({
        p,
        ratingId: rating.id,
        res,
        peakRankIndex: Math.max(rating.peakRankIndex, res.rankIndexAfter),
        peakMmr: Math.max(rating.peakMmr, res.mmrAfter),
        won: effectiveWon,
      });

      mmrChanges.push({
        userId: p.userId,
        username: p.username,
        team: p.team,
        mmrBefore: res.mmrBefore,
        mmrAfter: res.mmrAfter,
        delta: res.mmrDelta,
        rankIndexBefore: res.rankIndexBefore,
        rankIndexAfter: res.rankIndexAfter,
        rpBefore: res.rpBefore,
        rpAfter: res.rpAfter,
        rpDelta: res.rpDelta,
        promoted: res.promoted,
        demoted: res.demoted,
        shieldSaved: res.shieldSaved,
        goals: p.goals,
        assists: p.assists,
        saves: p.saves,
      });

      if (effectiveWon && dbUser.clubId && diminishingFactor > 0) {
        clubRankedBonuses.set(
          dbUser.clubId,
          (clubRankedBonuses.get(dbUser.clubId) ?? 0) + CLUB_RANKED_WIN_POINTS
        );
      }

      if (p.wasAfk) {
        suspiciousReason = suspiciousReason ?? 'AFK_DETECTED';
        suspiciousDetails += ` AFK oyuncu: ${p.username}.`;
      }
    }

    const createdMatch = await prisma.$transaction(async (tx) => {
      const m = await tx.match.create({
        data: {
          matchKey: matchKey ?? null,
          mode,
          stadiumSize,
          redScore,
          blueScore,
          winnerTeam,
          durationSec,
          isOvertime,
          participants: {
            create: updates.map((u) => ({
              userId: u.p.userId,
              team: u.p.team,
              goals: u.p.goals,
              assists: u.p.assists,
              saves: u.p.saves,
              mmrBefore: u.res.mmrBefore,
              mmrAfter: u.res.mmrAfter,
              mmrDelta: u.res.mmrDelta,
              rankIndexBefore: u.res.rankIndexBefore,
              rankIndexAfter: u.res.rankIndexAfter,
              rpBefore: u.res.rpBefore,
              rpAfter: u.res.rpAfter,
              rpDelta: u.res.rpDelta,
            })),
          },
        },
      });

      for (const u of updates) {
        await tx.playerModeRating.update({
          where: { id: u.ratingId },
          data: {
            hiddenMmr: u.res.mmrAfter,
            rankIndex: u.res.rankIndexAfter,
            rp: u.res.rpAfter,
            peakRankIndex: u.peakRankIndex,
            peakMmr: u.peakMmr,
            demotionShield: u.res.demotionShieldAfter,
            wins: { increment: u.won ? 1 : 0 },
            losses: { increment: u.won ? 0 : 1 },
            goals: { increment: u.p.goals },
            assists: { increment: u.p.assists },
            saves: { increment: u.p.saves },
            placementPlayed: { increment: 1 },
          },
        });

        // Keep aggregate career totals on User updated (without overwriting independent mode MMRs)
        await tx.user.update({
          where: { id: u.p.userId },
          data: {
            wins: { increment: u.won ? 1 : 0 },
            losses: { increment: u.won ? 0 : 1 },
            goals: { increment: u.p.goals },
            assists: { increment: u.p.assists },
            saves: { increment: u.p.saves },
          },
        });
      }

      for (const [clubId, pts] of clubRankedBonuses.entries()) {
        await tx.club.update({
          where: { id: clubId },
          data: { points: { increment: pts } },
        });
      }

      if (suspiciousReason) {
        await tx.suspiciousMatchLog.create({
          data: {
            matchId: m.id,
            mode,
            reason: suspiciousReason,
            details: suspiciousDetails.trim(),
          },
        });
      }

      return m;
    });

    // Unlock milestone league rewards (Frames, Name Colors, Titles) asynchronously
    for (const u of updates) {
      await seasonService.grantLeagueMilestoneRewards(
        u.p.userId,
        u.peakRankIndex,
        activeSeason.number
      );
    }

    void createdMatch;

    return {
      winnerTeam,
      redScore,
      blueScore,
      isOvertime,
      mode,
      forfeited,
      scoreboard: [],
      mmrChanges,
    };
  }

  // NON-RANKED MODES (CUSTOM, CVC, TOURNAMENT)
  const redUsers = participants
    .filter((p) => p.team === 'RED')
    .map((p) => userMap.get(p.userId))
    .filter((u): u is NonNullable<typeof u> => Boolean(u));
  const blueUsers = participants
    .filter((p) => p.team === 'BLUE')
    .map((p) => userMap.get(p.userId))
    .filter((u): u is NonNullable<typeof u> => Boolean(u));

  const redAvgMmr =
    redUsers.length > 0 ? redUsers.reduce((acc, u) => acc + u.mmr, 0) / redUsers.length : 1000;
  const blueAvgMmr =
    blueUsers.length > 0 ? blueUsers.reduce((acc, u) => acc + u.mmr, 0) / blueUsers.length : 1000;

  const participantCreates: Array<{
    userId: string;
    team: string;
    goals: number;
    assists: number;
    saves: number;
    mmrBefore: number;
    mmrAfter: number;
    mmrDelta: number;
  }> = [];

  for (const p of participants) {
    const dbUser = userMap.get(p.userId);
    if (!dbUser) continue;
    const won = p.team === winnerTeam;
    const delta = isCvc
      ? calculateTeamEloDelta(
          p.team === 'RED' ? redAvgMmr : blueAvgMmr,
          p.team === 'RED' ? blueAvgMmr : redAvgMmr,
          won,
          24
        )
      : 0;
    const mmrAfter = applyEloDelta(dbUser.mmr, delta);

    participantCreates.push({
      userId: p.userId,
      team: p.team,
      goals: p.goals,
      assists: p.assists,
      saves: p.saves,
      mmrBefore: dbUser.mmr,
      mmrAfter,
      mmrDelta: mmrAfter - dbUser.mmr,
    });

    if (isCvc) {
      mmrChanges.push({
        userId: p.userId,
        username: p.username,
        team: p.team,
        mmrBefore: dbUser.mmr,
        mmrAfter,
        delta: mmrAfter - dbUser.mmr,
        goals: p.goals,
        assists: p.assists,
        saves: p.saves,
      });
    }
  }

  let clubPointsAwarded: MatchEndSummary['clubPointsAwarded'];

  await prisma.$transaction(async (tx) => {
    await tx.match.create({
      data: {
        matchKey: matchKey ?? null,
        mode,
        stadiumSize,
        redScore,
        blueScore,
        winnerTeam,
        durationSec,
        isOvertime,
        redClubId: redClubId ?? null,
        blueClubId: blueClubId ?? null,
        participants: { create: participantCreates },
      },
    });

    for (const pc of participantCreates) {
      const won = pc.team === winnerTeam;
      await tx.user.update({
        where: { id: pc.userId },
        data: {
          mmr: pc.mmrAfter,
          wins: { increment: won ? 1 : 0 },
          losses: { increment: won ? 0 : 1 },
          goals: { increment: pc.goals },
          assists: { increment: pc.assists },
          saves: { increment: pc.saves },
        },
      });
    }

    if (isCvc && redClubId && blueClubId && redClubId !== blueClubId) {
      const redPts = winnerTeam === 'RED' ? CLUB_CVC_WIN_POINTS : CLUB_CVC_LOSS_POINTS;
      const bluePts = winnerTeam === 'BLUE' ? CLUB_CVC_WIN_POINTS : CLUB_CVC_LOSS_POINTS;

      const [redClub, blueClub] = await Promise.all([
        tx.club.update({
          where: { id: redClubId },
          data: {
            points: { increment: redPts },
            wins: { increment: winnerTeam === 'RED' ? 1 : 0 },
            losses: { increment: winnerTeam === 'RED' ? 0 : 1 },
          },
        }),
        tx.club.update({
          where: { id: blueClubId },
          data: {
            points: { increment: bluePts },
            wins: { increment: winnerTeam === 'BLUE' ? 1 : 0 },
            losses: { increment: winnerTeam === 'BLUE' ? 0 : 1 },
          },
        }),
      ]);

      clubPointsAwarded = {
        redClubTag: redClub.tag,
        blueClubTag: blueClub.tag,
        redPoints: redPts,
        bluePoints: bluePts,
      };
    }
  });

  return {
    winnerTeam,
    redScore,
    blueScore,
    isOvertime,
    mode,
    tournamentId,
    tournamentMatchId,
    tournamentRoundLabel,
    forfeited,
    scoreboard: [],
    mmrChanges,
    clubPointsAwarded,
  };
}
