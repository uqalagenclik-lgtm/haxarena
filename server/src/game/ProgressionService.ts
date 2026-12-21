import {
  ACHIEVEMENT_CATALOG,
  DAILY_ALL_COMPLETE_BONUS_XP,
  getArenaLevelInfo,
  getDailyQuestDef,
  pickDailyQuestsForUser,
  type AchievementItemDTO,
  type DailyQuestItemDTO,
  type DailyQuestMetric,
  type GameMode,
  type ProgressionOverviewDTO,
  type ProgressionUnlockNotice,
  type Team,
} from '@haxarena/shared';
import { prisma } from '../lib/prisma';
import { seasonService } from './SeasonService';

const TR_OFFSET_MS = 3 * 60 * 60 * 1000; // Europe/Istanbul UTC+3

export function getTurkeyDayInfo(nowMs = Date.now()): { dateKey: string; msUntilReset: number } {
  const trMs = nowMs + TR_OFFSET_MS;
  const trDate = new Date(trMs);
  const y = trDate.getUTCFullYear();
  const m = String(trDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(trDate.getUTCDate()).padStart(2, '0');
  const dateKey = `${y}-${m}-${d}`;

  const nextMidnightTrMs = Date.UTC(y, trDate.getUTCMonth(), trDate.getUTCDate() + 1, 0, 0, 0, 0);
  const msUntilReset = Math.max(1000, nextMidnightTrMs - trMs);
  return { dateKey, msUntilReset };
}

export interface RecordMatchProgressInput {
  mode: GameMode;
  redScore: number;
  blueScore: number;
  winnerTeam: Team;
  isOvertime: boolean;
  participants: Array<{
    userId: string;
    team: Team;
    goals: number;
    assists: number;
    saves: number;
    wasAfk?: boolean;
  }>;
}

class ProgressionService {
  /** Ensures today's 4 deterministic daily quests exist for this user. */
  public async ensureDailyQuestsForUser(userId: string) {
    const { dateKey, msUntilReset } = getTurkeyDayInfo();
    const picked = pickDailyQuestsForUser(userId, dateKey);

    const existing = await prisma.dailyQuestProgress.findMany({
      where: { userId, dateKey },
    });
    const byKey = new Map(existing.map((r) => [r.questKey, r]));

    for (const def of picked) {
      if (!byKey.has(def.key)) {
        const created = await prisma.dailyQuestProgress.upsert({
          where: {
            userId_dateKey_questKey: { userId, dateKey, questKey: def.key },
          },
          update: {},
          create: {
            userId,
            dateKey,
            questKey: def.key,
            progress: 0,
            target: def.target,
          },
        });
        byKey.set(def.key, created);
      }
    }

    const ordered = picked.map((def) => ({
      def,
      row: byKey.get(def.key)!,
    }));

    return { dateKey, msUntilReset, ordered };
  }

  /**
   * Checks all 12 permanent achievements against the user's career stats.
   * Newly unlocked achievements grant their prestigious TITLE reward and XP once.
   */
  public async syncAchievementsForUser(userId: string): Promise<ProgressionUnlockNotice[]> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        wins: true,
        bestWinStreak: true,
        goals: true,
        hatTricks: true,
        assists: true,
        saves: true,
        cleanSheets: true,
        goldenGoals: true,
        tournamentMatches: true,
        trophies: true,
      },
    });
    if (!user) return [];

    const existingRewards = await prisma.playerReward.findMany({
      where: {
        userId,
        rewardKey: { in: ACHIEVEMENT_CATALOG.map((a) => `title_${a.key}`) },
      },
      select: { rewardKey: true },
    });
    const ownedKeys = new Set(existingRewards.map((r) => r.rewardKey));

    const notices: ProgressionUnlockNotice[] = [];
    let xpGain = 0;

    for (const ach of ACHIEVEMENT_CATALOG) {
      const val = user[ach.metric] ?? 0;
      const rewardKey = `title_${ach.key}`;
      if (val >= ach.target && !ownedKeys.has(rewardKey)) {
        try {
          await prisma.playerReward.create({
            data: {
              userId,
              rewardKey,
              category: 'TITLE',
              label: ach.rewardTitle,
              accentColor: ach.accentColor,
              seasonNumber: null,
            },
          });
          ownedKeys.add(rewardKey);
          xpGain += ach.xpReward;
          notices.push({
            id: `ach_${ach.key}_${Date.now()}`,
            kind: 'ACHIEVEMENT',
            title: `Başarım Açıldı: ${ach.title}`,
            subtitle: `Yeni Unvan Kazanıldı: "${ach.rewardTitle}"`,
            rewardTitle: ach.rewardTitle,
            xpReward: ach.xpReward,
            accentColor: ach.accentColor,
          });
        } catch {
          // Concurrent upsert race — already unlocked, skip duplicate XP
        }
      }
    }

    if (xpGain > 0) {
      await prisma.user.update({
        where: { id: userId },
        data: { xp: { increment: xpGain } },
      });
    }

    return notices;
  }

  /**
   * Called after every registered match completes.
   * Updates streak/milestone counters, advances today's daily quests, and checks achievements.
   */
  public async recordMatchProgress(
    input: RecordMatchProgressInput
  ): Promise<Map<string, ProgressionUnlockNotice[]>> {
    const noticesByUser = new Map<string, ProgressionUnlockNotice[]>();
    if (input.mode === 'PRACTICE' || input.participants.length === 0) {
      return noticesByUser;
    }

    const isRanked = input.mode === 'RANKED_3V3' || input.mode === 'RANKED_5V5';
    const isTournament = input.mode === 'TOURNAMENT';

    for (const p of input.participants) {
      if (!p.userId || p.wasAfk) continue;
      const won = p.team === input.winnerTeam;
      const goalsConceded = p.team === 'RED' ? input.blueScore : input.redScore;
      const isCleanSheetWin = won && goalsConceded === 0;
      const isHatTrick = p.goals >= 3;
      const isGoldenGoalWin = won && input.isOvertime;

      const dbUser = await prisma.user.findUnique({
        where: { id: p.userId },
        select: { winStreak: true, bestWinStreak: true },
      });
      if (!dbUser) continue;

      const nextWinStreak = won ? dbUser.winStreak + 1 : 0;
      const nextBestStreak = Math.max(dbUser.bestWinStreak, nextWinStreak);

      await prisma.user.update({
        where: { id: p.userId },
        data: {
          winStreak: nextWinStreak,
          bestWinStreak: nextBestStreak,
          hatTricks: { increment: isHatTrick ? 1 : 0 },
          goldenGoals: { increment: isGoldenGoalWin ? 1 : 0 },
          cleanSheets: { increment: isCleanSheetWin ? 1 : 0 },
          tournamentMatches: { increment: isTournament ? 1 : 0 },
        },
      });

      const userNotices: ProgressionUnlockNotice[] = [];

      // Advance today's daily quests
      const { ordered } = await this.ensureDailyQuestsForUser(p.userId);
      const metricIncrements: Record<DailyQuestMetric, number> = {
        goals: p.goals,
        assists: p.assists,
        saves: p.saves,
        matches: 1,
        wins: won ? 1 : 0,
        ranked_matches: isRanked ? 1 : 0,
        tournament_matches: isTournament ? 1 : 0,
        clean_sheets: isCleanSheetWin ? 1 : 0,
      };

      for (const { def, row } of ordered) {
        const inc = metricIncrements[def.metric] ?? 0;
        if (inc <= 0 || row.progress >= row.target) continue;
        const nextProgress = Math.min(row.target, row.progress + inc);
        await prisma.dailyQuestProgress.update({
          where: { id: row.id },
          data: { progress: nextProgress },
        });
        if (row.progress < row.target && nextProgress >= row.target) {
          userNotices.push({
            id: `dq_${def.key}_${Date.now()}`,
            kind: 'DAILY_QUEST',
            title: `Günlük Görev Tamamlandı!`,
            subtitle: `${def.title} (+${def.xpReward} XP alınabilir)`,
            xpReward: def.xpReward,
            accentColor: def.accentColor,
          });
        }
      }

      // Check permanent achievements & title unlocks
      const achNotices = await this.syncAchievementsForUser(p.userId);
      userNotices.push(...achNotices);

      if (userNotices.length > 0) {
        noticesByUser.set(p.userId, userNotices);
      }
    }

    return noticesByUser;
  }

  /** Builds complete ProgressionOverviewDTO for the Quests modal and Profile Showcase. */
  public async getUserProgression(userId: string): Promise<ProgressionOverviewDTO | null> {
    // Sync retroactive achievements first so veteran players immediately see their earned titles
    await this.syncAchievementsForUser(userId);

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        xp: true,
        wins: true,
        bestWinStreak: true,
        goals: true,
        hatTricks: true,
        assists: true,
        saves: true,
        cleanSheets: true,
        goldenGoals: true,
        tournamentMatches: true,
        trophies: true,
      },
    });
    if (!user) return null;

    const [{ dateKey, msUntilReset, ordered }, rewards] = await Promise.all([
      this.ensureDailyQuestsForUser(userId),
      seasonService.getUserRewards(userId),
    ]);

    const dailyQuests: DailyQuestItemDTO[] = ordered.map(({ def, row }) => ({
      key: def.key,
      title: def.title,
      description: def.description,
      progress: Math.min(row.target, row.progress),
      target: row.target,
      completed: row.progress >= row.target,
      claimed: row.claimed,
      xpReward: def.xpReward,
      accentColor: def.accentColor,
    }));

    const claimableCount = dailyQuests.filter((q) => q.completed && !q.claimed).length;
    const dailyAllClaimed = dailyQuests.length > 0 && dailyQuests.every((q) => q.claimed);

    const ownedRewardKeys = new Set(rewards.map((r) => r.rewardKey));
    const achievements: AchievementItemDTO[] = ACHIEVEMENT_CATALOG.map((ach) => {
      const progress = Math.min(ach.target, user[ach.metric] ?? 0);
      const unlocked = ownedRewardKeys.has(`title_${ach.key}`) || progress >= ach.target;
      return {
        key: ach.key,
        title: ach.title,
        description: ach.description,
        progress: unlocked ? ach.target : progress,
        target: ach.target,
        unlocked,
        xpReward: ach.xpReward,
        rewardTitle: ach.rewardTitle,
        accentColor: ach.accentColor,
        icon: ach.icon,
      };
    });

    const titles = rewards.filter((r) => r.category === 'TITLE');
    const equippedTitleObj = titles.find((t) => t.equipped) ?? null;
    const levelInfo = getArenaLevelInfo(user.xp);

    return {
      dateKey,
      msUntilReset,
      xp: levelInfo.totalXp,
      level: levelInfo.level,
      currentXpInLevel: levelInfo.currentXpInLevel,
      xpForNextLevel: levelInfo.xpForNextLevel,
      progressPct: levelInfo.progressPct,
      dailyQuests,
      dailyAllClaimed,
      dailyBonusXp: DAILY_ALL_COMPLETE_BONUS_XP,
      claimableCount,
      achievements,
      unlockedAchievementsCount: achievements.filter((a) => a.unlocked).length,
      titles,
      equippedTitleId: equippedTitleObj?.id ?? null,
    };
  }

  /** Claims a completed daily quest reward (and auto-awards the 4/4 Daily Bonus XP). */
  public async claimDailyQuest(userId: string, questKey: string): Promise<{
    ok: boolean;
    error?: string;
    xpAwarded?: number;
    bonusAwarded?: number;
    progression?: ProgressionOverviewDTO;
  }> {
    const def = getDailyQuestDef(questKey);
    if (!def) return { ok: false, error: 'Geçersiz görev anahtarı.' };

    const { dateKey } = getTurkeyDayInfo();
    const row = await prisma.dailyQuestProgress.findUnique({
      where: { userId_dateKey_questKey: { userId, dateKey, questKey } },
    });

    if (!row) return { ok: false, error: 'Bugünün görevleri arasında bu görev yok.' };
    if (row.progress < row.target) return { ok: false, error: 'Görev henüz tamamlanmadı.' };
    if (row.claimed) return { ok: false, error: 'Bu görevin ödülü zaten alındı.' };

    let bonusAwarded = 0;

    await prisma.$transaction(async (tx) => {
      await tx.dailyQuestProgress.update({
        where: { id: row.id },
        data: { claimed: true, claimedAt: new Date() },
      });

      const allToday = await tx.dailyQuestProgress.findMany({
        where: { userId, dateKey },
      });
      if (allToday.length >= 4 && allToday.every((q) => q.claimed)) {
        bonusAwarded = DAILY_ALL_COMPLETE_BONUS_XP;
      }

      await tx.user.update({
        where: { id: userId },
        data: { xp: { increment: def.xpReward + bonusAwarded } },
      });
    });

    const progression = await this.getUserProgression(userId);
    return {
      ok: true,
      xpAwarded: def.xpReward,
      bonusAwarded,
      progression: progression ?? undefined,
    };
  }

  /** Equips or unequips a TITLE PlayerReward for the user. */
  public async equipTitle(userId: string, rewardId: string | null): Promise<{
    ok: boolean;
    error?: string;
    progression?: ProgressionOverviewDTO;
  }> {
    if (rewardId) {
      const reward = await prisma.playerReward.findFirst({
        where: { id: rewardId, userId, category: 'TITLE' },
      });
      if (!reward) {
        return { ok: false, error: 'Bu unvan hesabında açık değil.' };
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.playerReward.updateMany({
        where: { userId, category: 'TITLE' },
        data: { equipped: false },
      });
      if (rewardId) {
        await tx.playerReward.update({
          where: { id: rewardId },
          data: { equipped: true },
        });
      }
    });

    const progression = await this.getUserProgression(userId);
    return { ok: true, progression: progression ?? undefined };
  }
}

export const progressionService = new ProgressionService();
