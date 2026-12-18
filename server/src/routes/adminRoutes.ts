import { Router } from 'express';
import { z } from 'zod';
import {
  CHAMPION_RANK_INDEX,
  getActiveChampionStreak,
  getRankStep,
  type AdminOverviewDTO,
  type AdminSecurityLogDTO,
  type AdminUserRowDTO,
  type RankedMode,
} from '@haxarena/shared';
import { prisma } from '../lib/prisma';
import { isEnvAdminUsername, requireAdmin, requireAuth, type AuthenticatedRequest } from '../lib/auth';
import { presence } from '../lib/presence';
import { seasonService, serializeSeason } from '../game/SeasonService';
import type { SocketServerContext } from '../socket/socketHandler';

const moderateUserSchema = z.object({
  action: z.enum([
    'BAN',
    'UNBAN',
    'MUTE',
    'UNMUTE',
    'SET_ADMIN',
    'GRANT_CHAMPION',
    'CLEAR_CHAMPION',
    'SET_RANK',
  ]),
  reason: z.string().max(160).optional(),
  durationMinutes: z.number().int().min(1).max(10080).optional(),
  isAdmin: z.boolean().optional(),
  streak: z.number().int().min(1).max(999).optional(),
  mode: z.enum(['RANKED_3V3', 'RANKED_5V5']).optional(),
  rankIndex: z.number().int().min(0).max(CHAMPION_RANK_INDEX).optional(),
  rp: z.number().int().min(0).max(99).optional(),
});

const announcementSchema = z.object({
  message: z.string().trim().min(2, 'Duyuru metni çok kısa.').max(220, 'Duyuru en fazla 220 karakter olabilir.'),
});

export function createAdminRouter(ctx: SocketServerContext): Router {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  // 1) Overview / Live Dashboard
  router.get('/overview', async (_req, res) => {
    try {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      const [totalUsers, registeredToday, totalClubs, totalMatches, suspiciousCount, season] =
        await Promise.all([
          prisma.user.count(),
          prisma.user.count({ where: { createdAt: { gte: startOfToday } } }),
          prisma.club.count(),
          prisma.match.count(),
          prisma.suspiciousMatchLog.count(),
          seasonService.getActiveSeason(),
        ]);

      const payload: AdminOverviewDTO = {
        totalUsers,
        registeredToday,
        onlineCount: ctx.getOnlineCount(),
        activeRoomsCount: ctx.roomManager.getRoomSummaries().length,
        totalClubs,
        totalMatches,
        suspiciousCount,
        activeSeason: serializeSeason(season),
        uptimeSec: Math.floor(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      };

      res.json(payload);
    } catch (err) {
      console.error('Admin overview error:', err);
      res.status(500).json({ error: 'Genel istatistikler yüklenemedi.' });
    }
  });

  // 2) Users list + search (includes Hidden MMR & moderation state)
  router.get('/users', async (req, res) => {
    try {
      const q = String(req.query.q || '').trim().toLowerCase();
      const season = await seasonService.getActiveSeason();

      const users = await prisma.user.findMany({
        include: {
          club: { select: { tag: true, name: true } },
          modeRatings: { where: { seasonId: season.id } },
        },
        orderBy: { createdAt: 'desc' },
        take: 250,
      });

      const filtered = q
        ? users.filter(
            (u) =>
              u.username.toLowerCase().includes(q) ||
              (u.club?.tag.toLowerCase().includes(q) ?? false) ||
              (u.club?.name.toLowerCase().includes(q) ?? false)
          )
        : users;

      const rows: AdminUserRowDTO[] = filtered.map((u) => {
        const r3 = u.modeRatings.find((r) => r.mode === 'RANKED_3V3');
        const r5 = u.modeRatings.find((r) => r.mode === 'RANKED_5V5');
        const step3 = getRankStep(r3?.rankIndex ?? 0);
        const step5 = getRankStep(r5?.rankIndex ?? 0);
        const activeStreak = getActiveChampionStreak(u.championUntil, u.championStreak);

        return {
          id: u.id,
          username: u.username,
          avatarColor: u.avatarColor,
          jerseyNumber: u.jerseyNumber,
          clubTag: u.club?.tag ?? null,
          clubName: u.club?.name ?? null,
          isAdmin: Boolean(u.isAdmin || isEnvAdminUsername(u.username)),
          isBanned: u.isBanned,
          banReason: u.banReason,
          mutedUntil:
            u.mutedUntil && u.mutedUntil.getTime() > Date.now()
              ? u.mutedUntil.toISOString()
              : null,
          isOnline: presence.getStatus(u.id) !== 'OFFLINE',
          wins: u.wins,
          losses: u.losses,
          goals: u.goals,
          trophies: u.trophies,
          championStreak: activeStreak,
          championUntil:
            activeStreak > 0 && u.championUntil ? u.championUntil.toISOString() : null,
          rank3v3Label: step3.label,
          rank3v3Index: r3?.rankIndex ?? 0,
          rp3v3: r3?.rp ?? 0,
          mmr3v3: r3?.hiddenMmr ?? 1000,
          rank5v5Label: step5.label,
          rank5v5Index: r5?.rankIndex ?? 0,
          rp5v5: r5?.rp ?? 0,
          mmr5v5: r5?.hiddenMmr ?? 1000,
          createdAt: u.createdAt.toISOString(),
        };
      });

      res.json({ users: rows });
    } catch (err) {
      console.error('Admin users list error:', err);
      res.status(500).json({ error: 'Üye listesi yüklenemedi.' });
    }
  });

  // 3) Moderate / Reward a User
  router.patch('/users/:id/moderate', async (req: AuthenticatedRequest, res) => {
    try {
      const parsed = moderateUserSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.errors[0]?.message || 'Geçersiz işlem.' });
        return;
      }

      const targetId = String(req.params.id);
      const target = await prisma.user.findUnique({ where: { id: targetId } });
      if (!target) {
        res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
        return;
      }

      const data = parsed.data;
      if (data.action === 'BAN') {
        if (targetId === req.user!.userId) {
          res.status(400).json({ error: 'Kendi hesabını yasaklayamazsın.' });
          return;
        }
        const reason = data.reason?.trim() || 'Kural ihlali';
        await prisma.user.update({
          where: { id: targetId },
          data: { isBanned: true, banReason: reason },
        });
        ctx.disconnectUser(targetId, `Hesabınız yasaklandı: ${reason}`);
        res.json({ ok: true, message: `${target.username} yasaklandı.` });
        return;
      }

      if (data.action === 'UNBAN') {
        await prisma.user.update({
          where: { id: targetId },
          data: { isBanned: false, banReason: null },
        });
        res.json({ ok: true, message: `${target.username} yasağı kaldırıldı.` });
        return;
      }

      if (data.action === 'MUTE') {
        const mins = data.durationMinutes ?? 15;
        const until = new Date(Date.now() + mins * 60 * 1000);
        await prisma.user.update({
          where: { id: targetId },
          data: { mutedUntil: until },
        });
        res.json({ ok: true, message: `${target.username} ${mins} dk susturuldu.` });
        return;
      }

      if (data.action === 'UNMUTE') {
        await prisma.user.update({
          where: { id: targetId },
          data: { mutedUntil: null },
        });
        res.json({ ok: true, message: `${target.username} susturması kaldırıldı.` });
        return;
      }

      if (data.action === 'SET_ADMIN') {
        const nextAdmin = Boolean(data.isAdmin);
        if (!nextAdmin && targetId === req.user!.userId) {
          res.status(400).json({ error: 'Kendi admin yetkini kaldıramazsın.' });
          return;
        }
        await prisma.user.update({
          where: { id: targetId },
          data: { isAdmin: nextAdmin },
        });
        res.json({
          ok: true,
          message: nextAdmin
            ? `${target.username} yönetici yapıldı.`
            : `${target.username} yönetici yetkisi alındı.`,
        });
        return;
      }

      if (data.action === 'GRANT_CHAMPION') {
        const streak = data.streak ?? 1;
        const until = new Date(Date.now() + 24 * 60 * 60 * 1000);
        await prisma.user.update({
          where: { id: targetId },
          data: {
            championStreak: streak,
            championUntil: until,
            trophies: Math.max(target.trophies, 1),
          },
        });
        res.json({
          ok: true,
          message: `${target.username} hesabına 24s Şampiyon Kupası (×${streak}) verildi.`,
        });
        return;
      }

      if (data.action === 'CLEAR_CHAMPION') {
        await prisma.user.update({
          where: { id: targetId },
          data: { championStreak: 0, championUntil: null },
        });
        res.json({ ok: true, message: `${target.username} aktif şampiyonluk kupası temizlendi.` });
        return;
      }

      if (data.action === 'SET_RANK') {
        const mode: RankedMode = data.mode ?? 'RANKED_3V3';
        const rankIndex = data.rankIndex ?? 0;
        const rp = data.rp ?? 0;
        const season = await seasonService.getActiveSeason();
        const step = getRankStep(rankIndex);

        await prisma.playerModeRating.upsert({
          where: { userId_seasonId_mode: { userId: targetId, seasonId: season.id, mode } },
          update: {
            rankIndex,
            rp,
            peakRankIndex: rankIndex,
            hiddenMmr: step.anchorMmr,
          },
          create: {
            userId: targetId,
            seasonId: season.id,
            mode,
            rankIndex,
            rp,
            peakRankIndex: rankIndex,
            hiddenMmr: step.anchorMmr,
            peakMmr: step.anchorMmr,
          },
        });
        await seasonService.grantLeagueMilestoneRewards(targetId, rankIndex, season.number);
        res.json({
          ok: true,
          message: `${target.username} (${mode === 'RANKED_5V5' ? '5v5' : '3v3'}) → ${step.label} (${rp} RP).`,
        });
        return;
      }

      res.status(400).json({ error: 'Bilinmeyen işlem.' });
    } catch (err) {
      console.error('Admin moderate user error:', err);
      res.status(500).json({ error: 'İşlem uygulanamadı.' });
    }
  });

  // 4) Delete User Account Permanently
  router.delete('/users/:id', async (req: AuthenticatedRequest, res) => {
    try {
      const targetId = String(req.params.id);
      const target = await prisma.user.findUnique({ where: { id: targetId } });
      if (!target) {
        res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
        return;
      }

      // Guardrail: never allow deleting the very last admin account
      const otherAdmins = await prisma.user.count({
        where: { isAdmin: true, id: { not: targetId } },
      });
      if (targetId === req.user!.userId && otherAdmins === 0) {
        res.status(400).json({
          error: 'Son yönetici hesabı silinemez. Önce yeni hesabına admin yetkisi ver.',
        });
        return;
      }

      ctx.disconnectUser(targetId, 'Hesabınız yönetici tarafından silindi.');
      await prisma.user.delete({ where: { id: targetId } });
      res.json({ ok: true, message: `${target.username} hesabı kalıcı olarak silindi.` });
    } catch (err) {
      console.error('Admin delete user error:', err);
      res.status(500).json({ error: 'Hesap silinemedi.' });
    }
  });

  // 5) Live Rooms list + Force Close / Reset
  router.get('/rooms', (_req, res) => {
    res.json({ rooms: ctx.roomManager.getRoomSummaries() });
  });

  router.delete('/rooms/:id', (req, res) => {
    const result = ctx.roomManager.adminCloseRoom(String(req.params.id));
    if (!result.ok) {
      res.status(404).json({ error: result.error || 'Oda kapatılamadı.' });
      return;
    }
    res.json({ ok: true });
  });

  // 6) Tournaments list + Force Start
  router.get('/tournaments', (_req, res) => {
    res.json({ tournaments: ctx.tournamentManager.getSummaries() });
  });

  router.post('/tournaments/:id/start', (req, res) => {
    const result = ctx.tournamentManager.adminForceStart(String(req.params.id));
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Turnuva başlatılamadı.' });
      return;
    }
    res.json({ ok: true });
  });

  // 7) Global System Announcement
  router.post('/announcement', (req: AuthenticatedRequest, res) => {
    const parsed = announcementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.errors[0]?.message || 'Geçersiz duyuru.' });
      return;
    }
    const announcement = ctx.broadcastAnnouncement(parsed.data.message, req.user!.username);
    res.json({ ok: true, announcement });
  });

  // 8) Security / Anti-Boost Logs
  router.get('/security', async (_req, res) => {
    try {
      const logs = await prisma.suspiciousMatchLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      const rows: AdminSecurityLogDTO[] = logs.map((l) => ({
        id: l.id,
        matchId: l.matchId,
        mode: l.mode,
        reason: l.reason,
        details: l.details,
        createdAt: l.createdAt.toISOString(),
      }));
      res.json({ logs: rows });
    } catch (err) {
      console.error('Admin security logs error:', err);
      res.status(500).json({ error: 'Güvenlik kayıtları yüklenemedi.' });
    }
  });

  return router;
}
