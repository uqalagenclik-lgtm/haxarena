import type { Club, User } from '@prisma/client';
import {
  getActiveChampionStreak,
  getArenaLevelInfo,
  getRankTier,
  type AvatarEmblemId,
  type ClubRole,
  type GoalCelebrationId,
  type KickEffectId,
  type ModeRatingDTO,
  type ProfileBannerId,
  type UserProfile,
} from '@haxarena/shared';
import { prisma } from './prisma';
import { isEnvAdminUsername } from './auth';
import { seasonService } from '../game/SeasonService';

export type UserWithClub = User & { club: Club | null };

export interface ProfileExtras {
  equippedFrame?: string | null;
  equippedFrameKey?: string | null;
  equippedNameColor?: string | null;
  equippedNameKey?: string | null;
  equippedTitle?: string | null;
  modeRatings?: ModeRatingDTO[];
}

export function serializeUserProfile(user: UserWithClub, extras?: ProfileExtras): UserProfile {
  const activeStreak = getActiveChampionStreak(user.championUntil, user.championStreak);
  return {
    id: user.id,
    username: user.username,
    avatarColor: user.avatarColor,
    jerseyNumber: user.jerseyNumber,
    kickEffect: (user.kickEffect as KickEffectId) || 'classic',
    goalCelebration: (user.goalCelebration as GoalCelebrationId) || 'confetti',
    profileBanner: (user.profileBanner as ProfileBannerId) || 'stadium_night',
    avatarEmblem: (user.avatarEmblem as AvatarEmblemId) || 'number',
    mmr: user.mmr,
    seasonMmrPeak: user.seasonMmrPeak,
    placementMatches: user.placementMatches,
    trophies: user.trophies,
    championUntil: activeStreak > 0 && user.championUntil ? user.championUntil.toISOString() : null,
    championStreak: activeStreak,
    rankTier: getRankTier(user.mmr).id,
    equippedFrame: extras?.equippedFrame ?? null,
    equippedFrameKey: extras?.equippedFrameKey ?? null,
    equippedNameColor: extras?.equippedNameColor ?? null,
    equippedNameKey: extras?.equippedNameKey ?? null,
    equippedTitle: extras?.equippedTitle ?? null,
    xp: user.xp ?? 0,
    level: getArenaLevelInfo(user.xp ?? 0).level,
    modeRatings: extras?.modeRatings,
    wins: user.wins,
    losses: user.losses,
    goals: user.goals,
    assists: user.assists,
    saves: user.saves,
    club: user.club
      ? {
          id: user.club.id,
          name: user.club.name,
          tag: user.club.tag,
          primaryColor: user.club.primaryColor,
          secondaryColor: user.club.secondaryColor,
        }
      : null,
    clubRole: (user.clubRole as ClubRole | null) ?? null,
    createdAt: user.createdAt.toISOString(),
    isGuest: false,
    isAdmin: Boolean(user.isAdmin || isEnvAdminUsername(user.username)),
    isBanned: Boolean(user.isBanned),
    mutedUntil:
      user.mutedUntil && user.mutedUntil.getTime() > Date.now()
        ? user.mutedUntil.toISOString()
        : null,
    lastUsernameChangeAt: user.lastUsernameChangeAt ? user.lastUsernameChangeAt.toISOString() : null,
    nextUsernameChangeAt:
      user.lastUsernameChangeAt &&
      user.lastUsernameChangeAt.getTime() + 30 * 24 * 60 * 60 * 1000 > Date.now()
        ? new Date(user.lastUsernameChangeAt.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()
        : null,
  };
}

export async function buildFullUserProfile(userId: string): Promise<UserProfile | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { club: true },
  });
  if (!user) return null;

  const [cosmetics, modeData] = await Promise.all([
    seasonService.getEquippedCosmetics(userId),
    seasonService.getUserModeRatings(userId),
  ]);

  return serializeUserProfile(user, {
    ...cosmetics,
    modeRatings: modeData.ratings,
  });
}
