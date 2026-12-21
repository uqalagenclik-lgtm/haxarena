import { Router } from 'express';
import { z } from 'zod';
import type {
  GameMode,
  MatchHistoryItem,
  ProfileDetailResponse,
  StadiumSize,
  Team,
} from '@haxarena/shared';
import { prisma } from '../lib/prisma';
import {
  isEnvAdminUsername,
  requireAuth,
  signToken,
  type AuthenticatedRequest,
} from '../lib/auth';
import { buildFullUserProfile, serializeUserProfile } from '../lib/serializers';
import { seasonService } from '../game/SeasonService';
import { progressionService } from '../game/ProgressionService';

export const profileRouter = Router();

async function buildProfileDetail(userId: string): Promise<ProfileDetailResponse | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { club: true },
  });
  if (!user) return null;

  const [modeData, seasonHistory, rewards, cosmetics, participations, progression] = await Promise.all([
    seasonService.getUserModeRatings(user.id),
    seasonService.getUserSeasonHistory(user.id),
    seasonService.getUserRewards(user.id),
    seasonService.getEquippedCosmetics(user.id),
    prisma.matchParticipant.findMany({
      where: { userId: user.id },
      include: { match: true },
      orderBy: { match: { createdAt: 'desc' } },
      take: 30,
    }),
    progressionService.getUserProgression(user.id),
  ]);

  const recentMatches: MatchHistoryItem[] = participations.map((p) => {
    const isNewRanked = p.match.mode === 'RANKED_3V3' || p.match.mode === 'RANKED_5V5';
    return {
      id: p.match.id,
      mode: p.match.mode as GameMode,
      stadiumSize: p.match.stadiumSize as StadiumSize,
      redScore: p.match.redScore,
      blueScore: p.match.blueScore,
      winnerTeam: p.match.winnerTeam as Team,
      playerTeam: p.team as Team,
      won: p.team === p.match.winnerTeam,
      goals: p.goals,
      assists: p.assists,
      saves: p.saves,
      mmrBefore: isNewRanked ? 0 : p.mmrBefore,
      mmrAfter: isNewRanked ? 0 : p.mmrAfter,
      mmrDelta: isNewRanked ? 0 : p.mmrDelta,
      rpBefore: isNewRanked ? p.rpBefore : undefined,
      rpAfter: isNewRanked ? p.rpAfter : undefined,
      rpDelta: isNewRanked ? p.rpDelta : undefined,
      rankIndexBefore: isNewRanked ? p.rankIndexBefore : undefined,
      rankIndexAfter: isNewRanked ? p.rankIndexAfter : undefined,
      durationSec: p.match.durationSec,
      isOvertime: p.match.isOvertime,
      createdAt: p.match.createdAt.toISOString(),
    };
  });

  return {
    profile: serializeUserProfile(user, {
      ...cosmetics,
      modeRatings: modeData.ratings,
    }),
    activeSeason: modeData.season,
    modeRatings: modeData.ratings,
    seasonHistory,
    rewards,
    recentMatches,
    progression: progression ?? undefined,
  };
}

profileRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const detail = await buildProfileDetail(req.user!.userId);
    if (!detail) {
      res.status(404).json({ error: 'Profil bulunamadı.' });
      return;
    }
    res.json(detail);
  } catch (err) {
    console.error('Profile me error:', err);
    res.status(500).json({ error: 'Profil bilgisi yüklenemedi.' });
  }
});

const updateProfileSchema = z.object({
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Geçerli bir hex renk kodu seçin.').optional(),
  jerseyNumber: z.number().int().min(1).max(99).optional(),
  kickEffect: z.enum(['classic', 'flame', 'electric', 'emerald', 'gold']).optional(),
  goalCelebration: z.enum(['confetti', 'fireworks', 'shockwave', 'crown']).optional(),
  profileBanner: z
    .enum([
      'stadium_night',
      'cosmic_nebula',
      'inferno_blaze',
      'arctic_aurora',
      'royal_gold',
      'cyber_neon',
    ])
    .optional(),
  avatarEmblem: z
    .enum(['number', 'koi', 'phoenix', 'wolf', 'crown', 'bolt', 'swords'])
    .optional(),
});

profileRouter.patch('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.errors[0]?.message || 'Geçersiz veri.' });
      return;
    }

    await prisma.user.update({
      where: { id: req.user!.userId },
      data: parsed.data,
    });

    const profile = await buildFullUserProfile(req.user!.userId);
    res.json({ profile });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Profil güncellenemedi.' });
  }
});

const updateShowcaseSchema = z.object({
  equipFrameId: z.string().nullable().optional(),
  equipNameColorId: z.string().nullable().optional(),
  equipTitleId: z.string().nullable().optional(),
  showcasedIds: z.array(z.string()).max(6).optional(),
});

profileRouter.patch('/me/showcase', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = updateShowcaseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.errors[0]?.message || 'Geçersiz vitrin verisi.' });
      return;
    }

    const userId = req.user!.userId;
    const { equipFrameId, equipNameColorId, equipTitleId, showcasedIds } = parsed.data;

    const userRewards = await prisma.playerReward.findMany({ where: { userId } });
    const byId = new Map(userRewards.map((r) => [r.id, r]));

    if (equipFrameId && byId.get(equipFrameId)?.category !== 'FRAME') {
      res.status(400).json({ error: 'Geçersiz çerçeve seçimi.' });
      return;
    }
    if (equipNameColorId && byId.get(equipNameColorId)?.category !== 'NAME_COLOR') {
      res.status(400).json({ error: 'Geçersiz isim rengi seçimi.' });
      return;
    }
    if (equipTitleId && byId.get(equipTitleId)?.category !== 'TITLE') {
      res.status(400).json({ error: 'Geçersiz unvan seçimi.' });
      return;
    }
    if (showcasedIds) {
      for (const sid of showcasedIds) {
        const reward = byId.get(sid);
        if (!reward) {
          res.status(400).json({ error: 'Sahip olunmayan bir ödül vitrine eklenemez.' });
          return;
        }
        if (reward.category !== 'CUP' && reward.category !== 'MEDAL') {
          res.status(400).json({ error: 'Başarı vitrinine yalnızca kupa ve madalyalar eklenebilir.' });
          return;
        }
      }
    }

    await prisma.$transaction(async (tx) => {
      if (equipFrameId !== undefined) {
        await tx.playerReward.updateMany({
          where: { userId, category: 'FRAME' },
          data: { equipped: false },
        });
        if (equipFrameId) {
          await tx.playerReward.update({
            where: { id: equipFrameId },
            data: { equipped: true },
          });
        }
      }

      if (equipNameColorId !== undefined) {
        await tx.playerReward.updateMany({
          where: { userId, category: 'NAME_COLOR' },
          data: { equipped: false },
        });
        if (equipNameColorId) {
          await tx.playerReward.update({
            where: { id: equipNameColorId },
            data: { equipped: true },
          });
        }
      }

      if (equipTitleId !== undefined) {
        await tx.playerReward.updateMany({
          where: { userId, category: 'TITLE' },
          data: { equipped: false },
        });
        if (equipTitleId) {
          await tx.playerReward.update({
            where: { id: equipTitleId },
            data: { equipped: true },
          });
        }
      }

      if (showcasedIds !== undefined) {
        await tx.playerReward.updateMany({
          where: { userId },
          data: { showcased: false },
        });
        if (showcasedIds.length > 0) {
          await tx.playerReward.updateMany({
            where: { userId, id: { in: showcasedIds } },
            data: { showcased: true },
          });
        }
      }
    });

    const [profile, rewards] = await Promise.all([
      buildFullUserProfile(userId),
      seasonService.getUserRewards(userId),
    ]);
    res.json({ profile, rewards });
  } catch (err) {
    console.error('Showcase update error:', err);
    res.status(500).json({ error: 'Vitrin güncellenemedi.' });
  }
});

const USERNAME_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000; // 30 gün

const changeUsernameSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Kullanıcı adı en az 3 karakter olmalıdır.')
    .max(18, 'Kullanıcı adı en fazla 18 karakter olabilir.')
    .regex(
      /^[a-zA-Z0-9_ğüşöçıİĞÜŞÖÇ]+$/,
      'Kullanıcı adı yalnızca harf, rakam ve alt çizgi içerebilir.'
    ),
});

profileRouter.patch('/me/username', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = changeUsernameSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.errors[0]?.message || 'Geçersiz kullanıcı adı.' });
      return;
    }

    const userId = req.user!.userId;
    const nextUsername = parsed.data.username;

    const current = await prisma.user.findUnique({ where: { id: userId } });
    if (!current) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }

    if (current.username === nextUsername) {
      res.status(400).json({ error: 'Yeni kullanıcı adın mevcut adınla aynı olamaz.' });
      return;
    }

    // Strict 30-day server-side cooldown check
    if (current.lastUsernameChangeAt) {
      const nextAllowedMs = current.lastUsernameChangeAt.getTime() + USERNAME_COOLDOWN_MS;
      const remainingMs = nextAllowedMs - Date.now();
      if (remainingMs > 0) {
        const remDays = Math.floor(remainingMs / (24 * 60 * 60 * 1000));
        const remHours = Math.ceil((remainingMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
        const timeText =
          remDays > 0 ? `${remDays} gün ${remHours} saat` : `${Math.max(1, remHours)} saat`;
        res.status(429).json({
          error: `Kullanıcı adını 30 günde bir değiştirebilirsin. Kalan süre: ${timeText}.`,
        });
        return;
      }
    }

    // Case-insensitive uniqueness check across all users
    const allUsers = await prisma.user.findMany({
      where: { id: { not: userId } },
      select: { username: true },
    });
    const lowerTarget = nextUsername.toLowerCase();
    if (allUsers.some((u) => u.username.toLowerCase() === lowerTarget)) {
      res.status(409).json({ error: 'Bu kullanıcı adı zaten alınmış.' });
      return;
    }

    // Preserve admin role if user was an env-seeded admin before renaming
    const preserveAdmin = current.isAdmin || isEnvAdminUsername(current.username);

    await prisma.user.update({
      where: { id: userId },
      data: {
        username: nextUsername,
        lastUsernameChangeAt: new Date(),
        ...(preserveAdmin ? { isAdmin: true } : {}),
      },
    });

    const token = signToken({ userId, username: nextUsername });
    const profile = await buildFullUserProfile(userId);
    res.json({ token, profile });
  } catch (err) {
    console.error('Username change error:', err);
    res.status(500).json({ error: 'Kullanıcı adı değiştirilemedi.' });
  }
});

profileRouter.get('/:username', async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { username: req.params.username },
      select: { id: true },
    });
    if (!user) {
      res.status(404).json({ error: 'Oyuncu bulunamadı.' });
      return;
    }
    const detail = await buildProfileDetail(user.id);
    if (!detail) {
      res.status(404).json({ error: 'Oyuncu bulunamadı.' });
      return;
    }
    res.json(detail);
  } catch (err) {
    console.error('Public profile error:', err);
    res.status(500).json({ error: 'Profil bilgisi yüklenemedi.' });
  }
});
