import { Router } from 'express';
import { z } from 'zod';
import {
  CLUB_MILESTONES,
  getRankIndexFromMmr,
  getRankTier,
  type ClubChatMessage,
  type ClubDetail,
  type ClubInviteDTO,
  type ClubRewardDTO,
  type ClubRole,
  type ClubSummary,
} from '@haxarena/shared';
import { prisma } from '../lib/prisma';
import { optionalAuth, requireAuth, type AuthenticatedRequest } from '../lib/auth';
import { buildFullUserProfile, serializeUserProfile } from '../lib/serializers';
import { presence } from '../lib/presence';
import { seasonService } from '../game/SeasonService';

export const clubRouter = Router();

function paramStr(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] || '' : value || '';
}

const createClubSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Kulüp adı en az 3 karakter olmalıdır.')
    .max(32, 'Kulüp adı en fazla 32 karakter olabilir.'),
  tag: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, 'Kulüp etiketi 2-4 karakter olmalıdır.')
    .max(4, 'Kulüp etiketi 2-4 karakter olmalıdır.')
    .regex(/^[A-Z0-9]+$/, 'Etiket yalnızca büyük harf ve rakamlardan oluşabilir.'),
  description: z.string().trim().max(240).optional().default(''),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#ef4444'),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#facc15'),
});

const updateClubSchema = createClubSchema.partial();

async function syncClubMilestoneRewards(club: {
  id: string;
  points: number;
  wins: number;
  trophies: number;
}): Promise<void> {
  for (const m of CLUB_MILESTONES) {
    const metPoints = m.minPoints === undefined || club.points >= m.minPoints;
    const metWins = m.minWins === undefined || club.wins >= m.minWins;
    const metTrophies = m.minTrophies === undefined || club.trophies >= m.minTrophies;
    if (!metPoints || !metWins || !metTrophies) continue;

    await prisma.clubReward.upsert({
      where: { clubId_rewardKey: { clubId: club.id, rewardKey: m.key } },
      update: {},
      create: {
        clubId: club.id,
        rewardKey: m.key,
        category: m.category,
        label: m.label,
        description: m.description,
        accentColor: m.accentColor,
      },
    });
  }
}

async function buildClubDetail(clubId: string, viewerId?: string): Promise<ClubDetail | null> {
  const club = await prisma.club.findUnique({
    where: { id: clubId },
    include: {
      members: {
        orderBy: [{ mmr: 'desc' }],
      },
      applications: {
        where: { status: 'PENDING' },
        include: { user: true },
        orderBy: { createdAt: 'desc' },
      },
      invites: {
        where: { status: 'PENDING' },
        include: { inviter: true, invitee: true },
        orderBy: { createdAt: 'desc' },
      },
      rewards: {
        orderBy: { unlockedAt: 'desc' },
      },
    },
  });

  if (!club) return null;

  // Ensure milestone rewards reflect latest points/wins/trophies
  await syncClubMilestoneRewards(club);
  const freshRewards = await prisma.clubReward.findMany({
    where: { clubId: club.id },
    orderBy: { unlockedAt: 'desc' },
  });

  const activeSeason = await seasonService.getActiveSeason();
  const memberIds = club.members.map((m) => m.id);
  const memberRatings =
    memberIds.length > 0
      ? await prisma.playerModeRating.findMany({
          where: { seasonId: activeSeason.id, userId: { in: memberIds } },
        })
      : [];
  const bestRankByUser = new Map<string, number>();
  for (const r of memberRatings) {
    const prev = bestRankByUser.get(r.userId);
    if (prev === undefined || r.rankIndex > prev) {
      bestRankByUser.set(r.userId, r.rankIndex);
    }
  }

  const viewer = viewerId ? club.members.find((m) => m.id === viewerId) : null;
  const canManage = viewer?.clubRole === 'LEADER' || viewer?.clubRole === 'CAPTAIN';

  const roleOrder: Record<string, number> = { LEADER: 0, CAPTAIN: 1, MEMBER: 2 };
  const sortedMembers = [...club.members].sort((a, b) => {
    const ra = roleOrder[a.clubRole || 'MEMBER'] ?? 2;
    const rb = roleOrder[b.clubRole || 'MEMBER'] ?? 2;
    if (ra !== rb) return ra - rb;
    const rankA = bestRankByUser.get(a.id) ?? getRankIndexFromMmr(a.mmr);
    const rankB = bestRankByUser.get(b.id) ?? getRankIndexFromMmr(b.mmr);
    return rankB - rankA;
  });

  const rewards: ClubRewardDTO[] = freshRewards.map((rw) => ({
    id: rw.id,
    rewardKey: rw.rewardKey,
    category: rw.category as ClubRewardDTO['category'],
    label: rw.label,
    description: rw.description,
    accentColor: rw.accentColor,
    unlockedAt: rw.unlockedAt.toISOString(),
  }));

  return {
    id: club.id,
    name: club.name,
    tag: club.tag,
    description: club.description,
    primaryColor: club.primaryColor,
    secondaryColor: club.secondaryColor,
    points: club.points,
    trophies: club.trophies,
    wins: club.wins,
    losses: club.losses,
    memberCount: club.members.length,
    createdAt: club.createdAt.toISOString(),
    members: sortedMembers.map((m) => ({
      id: m.id,
      username: m.username,
      avatarColor: m.avatarColor,
      jerseyNumber: m.jerseyNumber,
      mmr: m.mmr,
      rankIndex: bestRankByUser.get(m.id) ?? getRankIndexFromMmr(m.mmr),
      rankTier: getRankTier(m.mmr).id,
      role: (m.clubRole as ClubRole) || 'MEMBER',
      wins: m.wins,
      losses: m.losses,
      isOnline: presence.getStatus(m.id) !== 'OFFLINE',
    })),
    rewards,
    applications: canManage
      ? club.applications.map((a) => ({
          id: a.id,
          clubId: a.clubId,
          userId: a.userId,
          username: a.user.username,
          avatarColor: a.user.avatarColor,
          mmr: a.user.mmr,
          message: a.message,
          status: a.status as 'PENDING' | 'ACCEPTED' | 'REJECTED',
          createdAt: a.createdAt.toISOString(),
        }))
      : [],
    pendingInvites: canManage
      ? club.invites.map((inv) => ({
          id: inv.id,
          clubId: inv.clubId,
          clubName: club.name,
          clubTag: club.tag,
          inviterUsername: inv.inviter.username,
          inviteeId: inv.inviteeId,
          inviteeUsername: inv.invitee.username,
          status: inv.status as 'PENDING' | 'ACCEPTED' | 'REJECTED',
          createdAt: inv.createdAt.toISOString(),
        }))
      : [],
  };
}

// List & search clubs
clubRouter.get('/', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const clubs = await prisma.club.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q } },
              { tag: { contains: q.toUpperCase() } },
            ],
          }
        : undefined,
      include: { _count: { select: { members: true } } },
      orderBy: [{ points: 'desc' }, { createdAt: 'desc' }],
      take: 60,
    });

    const summaries: ClubSummary[] = clubs.map((c) => ({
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

    res.json({ clubs: summaries });
  } catch (err) {
    console.error('List clubs error:', err);
    res.status(500).json({ error: 'Kulüpler listelenemedi.' });
  }
});

// Pending invites for current user
clubRouter.get('/invites/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const invites = await prisma.clubInvite.findMany({
      where: { inviteeId: req.user!.userId, status: 'PENDING' },
      include: { club: true, inviter: true, invitee: true },
      orderBy: { createdAt: 'desc' },
    });

    const payload: ClubInviteDTO[] = invites.map((inv) => ({
      id: inv.id,
      clubId: inv.clubId,
      clubName: inv.club.name,
      clubTag: inv.club.tag,
      inviterUsername: inv.inviter.username,
      inviteeId: inv.inviteeId,
      inviteeUsername: inv.invitee.username,
      status: inv.status as 'PENDING' | 'ACCEPTED' | 'REJECTED',
      createdAt: inv.createdAt.toISOString(),
    }));

    res.json({ invites: payload });
  } catch (err) {
    console.error('Get invites error:', err);
    res.status(500).json({ error: 'Davetler alınamadı.' });
  }
});

// Accept or reject an invite
clubRouter.post('/invites/:inviteId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const action = req.body?.action as 'ACCEPT' | 'REJECT';
    if (action !== 'ACCEPT' && action !== 'REJECT') {
      res.status(400).json({ error: 'Geçersiz işlem.' });
      return;
    }

    const inviteId = paramStr(req.params.inviteId);
    const invite = await prisma.clubInvite.findUnique({
      where: { id: inviteId },
    });
    if (!invite || invite.inviteeId !== req.user!.userId || invite.status !== 'PENDING') {
      res.status(404).json({ error: 'Davet bulunamadı.' });
      return;
    }

    if (action === 'REJECT') {
      await prisma.clubInvite.update({
        where: { id: invite.id },
        data: { status: 'REJECTED' },
      });
      res.json({ ok: true });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }
    if (user.clubId) {
      res.status(400).json({ error: 'Zaten bir kulübe üyesiniz. Önce mevcut kulübünüzden ayrılın.' });
      return;
    }

    const updatedUser = await prisma.$transaction(async (tx) => {
      await tx.clubInvite.update({
        where: { id: invite.id },
        data: { status: 'ACCEPTED' },
      });
      await tx.clubApplication.updateMany({
        where: { userId: user.id, status: 'PENDING' },
        data: { status: 'REJECTED' },
      });
      return tx.user.update({
        where: { id: user.id },
        data: { clubId: invite.clubId, clubRole: 'MEMBER' },
        include: { club: true },
      });
    });

    const fullProfile = (await buildFullUserProfile(user.id)) ?? serializeUserProfile(updatedUser);
    res.json({ ok: true, profile: fullProfile });
  } catch (err) {
    console.error('Respond invite error:', err);
    res.status(500).json({ error: 'Davet yanıtlanamadı.' });
  }
});

// Create a new club
clubRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = createClubSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.errors[0]?.message || 'Geçersiz kulüp bilgileri.' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }
    if (user.clubId) {
      res.status(400).json({ error: 'Zaten bir kulübün üyesisiniz.' });
      return;
    }

    const { name, tag, description, primaryColor, secondaryColor } = parsed.data;
    const conflict = await prisma.club.findFirst({
      where: { OR: [{ name }, { tag }] },
    });
    if (conflict) {
      res.status(409).json({
        error: conflict.tag === tag ? 'Bu kulüp etiketi zaten kullanılıyor.' : 'Bu kulüp adı zaten alınmış.',
      });
      return;
    }

    const { club, updatedUser } = await prisma.$transaction(async (tx) => {
      const created = await tx.club.create({
        data: { name, tag, description, primaryColor, secondaryColor },
      });
      const updated = await tx.user.update({
        where: { id: user.id },
        data: { clubId: created.id, clubRole: 'LEADER' },
        include: { club: true },
      });
      return { club: created, updatedUser: updated };
    });

    const detail = await buildClubDetail(club.id, user.id);
    const fullProfile = (await buildFullUserProfile(user.id)) ?? serializeUserProfile(updatedUser);
    res.status(201).json({
      club: detail,
      profile: fullProfile,
    });
  } catch (err) {
    console.error('Create club error:', err);
    res.status(500).json({ error: 'Kulüp oluşturulamadı.' });
  }
});

// Get club detail
clubRouter.get('/:clubId', optionalAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const clubId = paramStr(req.params.clubId);
    const detail = await buildClubDetail(clubId, req.user?.userId);
    if (!detail) {
      res.status(404).json({ error: 'Kulüp bulunamadı.' });
      return;
    }
    res.json({ club: detail });
  } catch (err) {
    console.error('Get club error:', err);
    res.status(500).json({ error: 'Kulüp detayları alınamadı.' });
  }
});

// Update club (Leader only)
clubRouter.patch('/:clubId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const parsed = updateClubSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.errors[0]?.message || 'Geçersiz bilgiler.' });
      return;
    }

    const clubId = paramStr(req.params.clubId);
    const actor = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!actor || actor.clubId !== clubId || actor.clubRole !== 'LEADER') {
      res.status(403).json({ error: 'Kulüp ayarlarını yalnızca Başkan düzenleyebilir.' });
      return;
    }

    if (parsed.data.name || parsed.data.tag) {
      const conflict = await prisma.club.findFirst({
        where: {
          id: { not: clubId },
          OR: [
            ...(parsed.data.name ? [{ name: parsed.data.name }] : []),
            ...(parsed.data.tag ? [{ tag: parsed.data.tag }] : []),
          ],
        },
      });
      if (conflict) {
        res.status(409).json({ error: 'Bu kulüp adı veya etiketi zaten kullanılıyor.' });
        return;
      }
    }

    await prisma.club.update({
      where: { id: clubId },
      data: parsed.data,
    });

    const detail = await buildClubDetail(clubId, actor.id);
    res.json({ club: detail });
  } catch (err) {
    console.error('Update club error:', err);
    res.status(500).json({ error: 'Kulüp güncellenemedi.' });
  }
});

// Disband club (Leader only)
clubRouter.delete('/:clubId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const clubId = paramStr(req.params.clubId);
    const actor = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!actor || actor.clubId !== clubId || actor.clubRole !== 'LEADER') {
      res.status(403).json({ error: 'Kulübü yalnızca Başkan kapatabilir.' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.updateMany({
        where: { clubId },
        data: { clubId: null, clubRole: null },
      });
      await tx.club.delete({ where: { id: clubId } });
    });

    const fullProfile = await buildFullUserProfile(actor.id);
    res.json({ ok: true, profile: fullProfile });
  } catch (err) {
    console.error('Disband club error:', err);
    res.status(500).json({ error: 'Kulüp kapatılamadı.' });
  }
});

// Apply to join a club
clubRouter.post('/:clubId/apply', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }
    if (user.clubId) {
      res.status(400).json({ error: 'Zaten bir kulübün üyesisiniz.' });
      return;
    }

    const clubId = paramStr(req.params.clubId);
    const club = await prisma.club.findUnique({ where: { id: clubId } });
    if (!club) {
      res.status(404).json({ error: 'Kulüp bulunamadı.' });
      return;
    }

    const existing = await prisma.clubApplication.findFirst({
      where: { clubId: club.id, userId: user.id, status: 'PENDING' },
    });
    if (existing) {
      res.status(409).json({ error: 'Bu kulübe zaten bekleyen bir başvurunuz var.' });
      return;
    }

    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 180) : '';
    await prisma.clubApplication.create({
      data: { clubId: club.id, userId: user.id, message },
    });

    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('Apply club error:', err);
    res.status(500).json({ error: 'Başvuru gönderilemedi.' });
  }
});

// Accept / Reject application (Leader or Captain)
clubRouter.post(
  '/:clubId/applications/:appId',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const action = req.body?.action as 'ACCEPT' | 'REJECT';
      if (action !== 'ACCEPT' && action !== 'REJECT') {
        res.status(400).json({ error: 'Geçersiz işlem.' });
        return;
      }

      const clubId = paramStr(req.params.clubId);
      const appId = paramStr(req.params.appId);
      const actor = await prisma.user.findUnique({ where: { id: req.user!.userId } });
      if (
        !actor ||
        actor.clubId !== clubId ||
        (actor.clubRole !== 'LEADER' && actor.clubRole !== 'CAPTAIN')
      ) {
        res.status(403).json({ error: 'Başvuruları yalnızca Başkan veya Kaptan yönetebilir.' });
        return;
      }

      const app = await prisma.clubApplication.findUnique({
        where: { id: appId },
        include: { user: true },
      });
      if (!app || app.clubId !== clubId || app.status !== 'PENDING') {
        res.status(404).json({ error: 'Başvuru bulunamadı.' });
        return;
      }

      if (action === 'REJECT') {
        await prisma.clubApplication.update({
          where: { id: app.id },
          data: { status: 'REJECTED' },
        });
        res.json({ ok: true });
        return;
      }

      if (app.user.clubId) {
        await prisma.clubApplication.update({
          where: { id: app.id },
          data: { status: 'REJECTED' },
        });
        res.status(400).json({ error: 'Oyuncu başka bir kulübe katılmış.' });
        return;
      }

      await prisma.$transaction(async (tx) => {
        await tx.clubApplication.update({
          where: { id: app.id },
          data: { status: 'ACCEPTED' },
        });
        await tx.clubApplication.updateMany({
          where: { userId: app.userId, status: 'PENDING', id: { not: app.id } },
          data: { status: 'REJECTED' },
        });
        await tx.user.update({
          where: { id: app.userId },
          data: { clubId: app.clubId, clubRole: 'MEMBER' },
        });
      });

      res.json({ ok: true });
    } catch (err) {
      console.error('Handle application error:', err);
      res.status(500).json({ error: 'Başvuru işlenemedi.' });
    }
  }
);

// Invite player by username (Leader or Captain)
clubRouter.post('/:clubId/invite', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const clubId = paramStr(req.params.clubId);
    const actor = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (
      !actor ||
      actor.clubId !== clubId ||
      (actor.clubRole !== 'LEADER' && actor.clubRole !== 'CAPTAIN')
    ) {
      res.status(403).json({ error: 'Davet göndermek için Başkan veya Kaptan olmalısınız.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    if (!username) {
      res.status(400).json({ error: 'Kullanıcı adı girin.' });
      return;
    }

    const invitee = await prisma.user.findUnique({ where: { username } });
    if (!invitee) {
      res.status(404).json({ error: 'Oyuncu bulunamadı.' });
      return;
    }
    if (invitee.clubId) {
      res.status(400).json({ error: 'Bu oyuncu zaten bir kulübün üyesi.' });
      return;
    }

    const existing = await prisma.clubInvite.findFirst({
      where: { clubId, inviteeId: invitee.id, status: 'PENDING' },
    });
    if (existing) {
      res.status(409).json({ error: 'Bu oyuncuya zaten bekleyen bir davet var.' });
      return;
    }

    await prisma.clubInvite.create({
      data: {
        clubId,
        inviterId: actor.id,
        inviteeId: invitee.id,
      },
    });

    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('Invite error:', err);
    res.status(500).json({ error: 'Davet gönderilemedi.' });
  }
});

// Change member role or transfer leadership (Leader only)
clubRouter.patch(
  '/:clubId/members/:memberId/role',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const role = req.body?.role as ClubRole;
      if (role !== 'LEADER' && role !== 'CAPTAIN' && role !== 'MEMBER') {
        res.status(400).json({ error: 'Geçersiz rol.' });
        return;
      }

      const clubId = paramStr(req.params.clubId);
      const memberId = paramStr(req.params.memberId);
      const actor = await prisma.user.findUnique({ where: { id: req.user!.userId } });
      if (!actor || actor.clubId !== clubId || actor.clubRole !== 'LEADER') {
        res.status(403).json({ error: 'Rol atama yetkisi yalnızca Başkana aittir.' });
        return;
      }

      const target = await prisma.user.findUnique({ where: { id: memberId } });
      if (!target || target.clubId !== clubId) {
        res.status(404).json({ error: 'Üye kulüpte bulunamadı.' });
        return;
      }
      if (target.id === actor.id) {
        res.status(400).json({ error: 'Kendi rolünüzü doğrudan değiştiremezsiniz.' });
        return;
      }

      if (role === 'LEADER') {
        // Transfer leadership
        await prisma.$transaction(async (tx) => {
          await tx.user.update({
            where: { id: actor.id },
            data: { clubRole: 'CAPTAIN' },
          });
          await tx.user.update({
            where: { id: target.id },
            data: { clubRole: 'LEADER' },
          });
        });
      } else {
        await prisma.user.update({
          where: { id: target.id },
          data: { clubRole: role },
        });
      }

      res.json({ ok: true });
    } catch (err) {
      console.error('Role update error:', err);
      res.status(500).json({ error: 'Rol güncellenemedi.' });
    }
  }
);

// Kick member (Leader only)
clubRouter.delete(
  '/:clubId/members/:memberId',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const clubId = paramStr(req.params.clubId);
      const memberId = paramStr(req.params.memberId);
      const actor = await prisma.user.findUnique({ where: { id: req.user!.userId } });
      if (!actor || actor.clubId !== clubId || actor.clubRole !== 'LEADER') {
        res.status(403).json({ error: 'Üye çıkarma yetkisi yalnızca Başkana aittir.' });
        return;
      }

      const target = await prisma.user.findUnique({ where: { id: memberId } });
      if (!target || target.clubId !== clubId || target.id === actor.id) {
        res.status(404).json({ error: 'Üye bulunamadı.' });
        return;
      }

      await prisma.user.update({
        where: { id: target.id },
        data: { clubId: null, clubRole: null },
      });

      res.json({ ok: true });
    } catch (err) {
      console.error('Kick member error:', err);
      res.status(500).json({ error: 'Üye çıkarılamadı.' });
    }
  }
);

// Leave club
clubRouter.post('/:clubId/leave', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const clubId = paramStr(req.params.clubId);
    const actor = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!actor || actor.clubId !== clubId) {
      res.status(400).json({ error: 'Bu kulübün üyesi değilsiniz.' });
      return;
    }

    const memberCount = await prisma.user.count({ where: { clubId } });
    if (actor.clubRole === 'LEADER' && memberCount > 1) {
      res.status(400).json({
        error: 'Başkan ayrılmadan önce başkanlığı başka bir üyeye devretmeli veya kulübü kapatmalıdır.',
      });
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: actor.id },
        data: { clubId: null, clubRole: null },
      });
      if (memberCount <= 1) {
        await tx.club.delete({ where: { id: clubId } });
      }
    });

    const fullProfile = await buildFullUserProfile(actor.id);
    res.json({ ok: true, profile: fullProfile });
  } catch (err) {
    console.error('Leave club error:', err);
    res.status(500).json({ error: 'Kulüpten ayrılınamadı.' });
  }
});

// Get club chat messages (members only)
clubRouter.get('/:clubId/messages', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const clubId = paramStr(req.params.clubId);
    const actor = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!actor || actor.clubId !== clubId) {
      res.status(403).json({ error: 'Kulüp sohbetini yalnızca üyeler görebilir.' });
      return;
    }

    const rows = await prisma.clubMessage.findMany({
      where: { clubId },
      include: { user: true },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });

    const messages: ClubChatMessage[] = rows.reverse().map((r) => ({
      id: r.id,
      clubId: r.clubId,
      userId: r.userId,
      username: r.user.username,
      role: (r.user.clubRole as ClubRole) || 'MEMBER',
      avatarColor: r.user.avatarColor,
      content: r.content,
      createdAt: r.createdAt.toISOString(),
    }));

    res.json({ messages });
  } catch (err) {
    console.error('Club messages error:', err);
    res.status(500).json({ error: 'Kulüp sohbeti alınamadı.' });
  }
});
