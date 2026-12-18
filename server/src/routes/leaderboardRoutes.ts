import { Router } from 'express';
import {
  CHAMPION_RANK_INDEX,
  getActiveChampionStreak,
  getRankStep,
  type ClubSummary,
  type LeaderboardEntry,
  type RankedMode,
} from '@haxarena/shared';
import { prisma } from '../lib/prisma';
import { seasonService, serializeSeason } from '../game/SeasonService';

export const leaderboardRouter = Router();

leaderboardRouter.get('/players', async (req, res) => {
  try {
    const rawMode = String(req.query.mode || 'RANKED_3V3').toUpperCase();
    const mode: RankedMode = rawMode === 'RANKED_5V5' ? 'RANKED_5V5' : 'RANKED_3V3';
    const season = await seasonService.getActiveSeason();

    const ratings = await prisma.playerModeRating.findMany({
      where: { seasonId: season.id, mode },
      include: {
        user: {
          include: {
            club: true,
            rewards: { where: { equipped: true } },
          },
        },
      },
      orderBy: [{ rankIndex: 'desc' }, { hiddenMmr: 'desc' }, { rp: 'desc' }, { wins: 'desc' }],
      take: 150,
    });

    // Champion league sorts strictly by MMR; all other leagues sort by rankIndex -> rp -> wins -> hiddenMmr
    ratings.sort((a, b) => {
      if (b.rankIndex !== a.rankIndex) return b.rankIndex - a.rankIndex;
      if (a.rankIndex === CHAMPION_RANK_INDEX) {
        return b.hiddenMmr - a.hiddenMmr || b.wins - a.wins;
      }
      if (b.rp !== a.rp) return b.rp - a.rp;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.hiddenMmr - a.hiddenMmr;
    });

    const leaderboard: LeaderboardEntry[] = ratings.slice(0, 100).map((r, idx) => {
      const u = r.user;
      const step = getRankStep(r.rankIndex);
      const activeStreak = getActiveChampionStreak(u.championUntil, u.championStreak);
      const equippedFrame = u.rewards.find((rw) => rw.category === 'FRAME')?.accentColor ?? null;
      const equippedNameColor =
        u.rewards.find((rw) => rw.category === 'NAME_COLOR')?.accentColor ?? null;
      const equippedTitle = u.rewards.find((rw) => rw.category === 'TITLE')?.label ?? null;

      return {
        rank: idx + 1,
        id: u.id,
        username: u.username,
        avatarColor: u.avatarColor,
        jerseyNumber: u.jerseyNumber,
        mmr: r.rankIndex === CHAMPION_RANK_INDEX ? r.hiddenMmr : 0,
        rankIndex: r.rankIndex,
        rankLabel: step.label,
        rp: r.rp,
        trophies: u.trophies,
        championUntil: activeStreak > 0 && u.championUntil ? u.championUntil.toISOString() : null,
        championStreak: activeStreak,
        rankTier: step.league.id,
        equippedFrame,
        equippedNameColor,
        equippedTitle,
        wins: r.wins,
        losses: r.losses,
        goals: r.goals,
        clubTag: u.club?.tag ?? null,
      };
    });

    res.json({
      season: serializeSeason(season),
      mode,
      leaderboard,
    });
  } catch (err) {
    console.error('Player leaderboard error:', err);
    res.status(500).json({ error: 'Liderlik tablosu alınamadı.' });
  }
});

leaderboardRouter.get('/clubs', async (_req, res) => {
  try {
    const clubs = await prisma.club.findMany({
      include: { _count: { select: { members: true } } },
      orderBy: [{ points: 'desc' }, { trophies: 'desc' }, { wins: 'desc' }],
      take: 100,
    });

    const leaderboard: ClubSummary[] = clubs.map((c) => ({
      id: c.id,
      name: c.name,
      tag: c.tag,
      description: c.description,
      primaryColor: c.primaryColor,
      secondaryColor: c.secondaryColor,
      points: c.points,
      trophies: c.trophies,
      wins: c.wins,
      losses: c.losses,
      memberCount: c._count.members,
      createdAt: c.createdAt.toISOString(),
    }));

    res.json({ leaderboard });
  } catch (err) {
    console.error('Club leaderboard error:', err);
    res.status(500).json({ error: 'Kulüp sıralaması alınamadı.' });
  }
});
