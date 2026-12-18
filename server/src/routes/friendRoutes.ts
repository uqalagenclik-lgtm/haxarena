import { Router } from 'express';
import {
  getActiveChampionStreak,
  type FriendDTO,
  type FriendRequestDTO,
} from '@haxarena/shared';
import { prisma } from '../lib/prisma';
import { requireAuth, type AuthenticatedRequest } from '../lib/auth';
import { presence } from '../lib/presence';

export const friendRouter = Router();

function paramStr(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] || '' : value || '';
}

// Get accepted friends (with live presence) + pending incoming/outgoing requests
friendRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.userId;
    const rows = await prisma.friendship.findMany({
      where: {
        OR: [{ requesterId: meId }, { addresseeId: meId }],
        status: { in: ['ACCEPTED', 'PENDING'] },
      },
      include: {
        requester: { include: { club: true } },
        addressee: { include: { club: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const friends: FriendDTO[] = [];
    const requests: FriendRequestDTO[] = [];

    for (const row of rows) {
      const other = row.requesterId === meId ? row.addressee : row.requester;
      if (row.status === 'ACCEPTED') {
        friends.push({
          friendshipId: row.id,
          userId: other.id,
          username: other.username,
          clubTag: other.club?.tag ?? null,
          avatarColor: other.avatarColor,
          jerseyNumber: other.jerseyNumber,
          mmr: other.mmr,
          championStreak: getActiveChampionStreak(other.championUntil, other.championStreak),
          status: presence.getStatus(other.id),
        });
      } else if (row.status === 'PENDING') {
        requests.push({
          id: row.id,
          userId: other.id,
          username: other.username,
          avatarColor: other.avatarColor,
          mmr: other.mmr,
          direction: row.addresseeId === meId ? 'INCOMING' : 'OUTGOING',
          createdAt: row.createdAt.toISOString(),
        });
      }
    }

    const order = { ONLINE: 0, IN_MATCH: 1, OFFLINE: 2 };
    friends.sort((a, b) => order[a.status] - order[b.status] || a.username.localeCompare(b.username));

    res.json({ friends, requests });
  } catch (err) {
    console.error('Get friends error:', err);
    res.status(500).json({ error: 'Arkadaş listesi alınamadı.' });
  }
});

// Send friend request by username
friendRouter.post('/request', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.userId;
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    if (!username) {
      res.status(400).json({ error: 'Kullanıcı adı girin.' });
      return;
    }

    const target = await prisma.user.findUnique({ where: { username } });
    if (!target) {
      res.status(404).json({ error: 'Oyuncu bulunamadı.' });
      return;
    }
    if (target.id === meId) {
      res.status(400).json({ error: 'Kendini arkadaş ekleyemezsin.' });
      return;
    }

    const existing = await prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: meId, addresseeId: target.id },
          { requesterId: target.id, addresseeId: meId },
        ],
      },
    });

    if (existing) {
      if (existing.status === 'ACCEPTED') {
        res.status(409).json({ error: 'Bu oyuncuyla zaten arkadaşsınız.' });
        return;
      }
      if (existing.status === 'PENDING') {
        // If they already sent us a request, accept it immediately!
        if (existing.addresseeId === meId) {
          await prisma.friendship.update({
            where: { id: existing.id },
            data: { status: 'ACCEPTED' },
          });
          res.json({ ok: true, acceptedImmediately: true });
          return;
        }
        res.status(409).json({ error: 'Bu oyuncuya zaten arkadaşlık isteği gönderdin.' });
        return;
      }
      // Re-open rejected friendship
      await prisma.friendship.update({
        where: { id: existing.id },
        data: { requesterId: meId, addresseeId: target.id, status: 'PENDING' },
      });
      res.status(201).json({ ok: true });
      return;
    }

    await prisma.friendship.create({
      data: {
        requesterId: meId,
        addresseeId: target.id,
        status: 'PENDING',
      },
    });

    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('Send friend request error:', err);
    res.status(500).json({ error: 'İstek gönderilemedi.' });
  }
});

// Respond to incoming friend request
friendRouter.post('/requests/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.userId;
    const reqId = paramStr(req.params.id);
    const action = req.body?.action as 'ACCEPT' | 'REJECT';
    if (action !== 'ACCEPT' && action !== 'REJECT') {
      res.status(400).json({ error: 'Geçersiz işlem.' });
      return;
    }

    const row = await prisma.friendship.findUnique({ where: { id: reqId } });
    if (!row || row.addresseeId !== meId || row.status !== 'PENDING') {
      res.status(404).json({ error: 'Arkadaşlık isteği bulunamadı.' });
      return;
    }

    await prisma.friendship.update({
      where: { id: row.id },
      data: { status: action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED' },
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('Respond friend request error:', err);
    res.status(500).json({ error: 'İstek yanıtlanamadı.' });
  }
});

// Remove friend
friendRouter.delete('/:friendUserId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const meId = req.user!.userId;
    const friendUserId = paramStr(req.params.friendUserId);

    await prisma.friendship.deleteMany({
      where: {
        OR: [
          { requesterId: meId, addresseeId: friendUserId },
          { requesterId: friendUserId, addresseeId: meId },
        ],
      },
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('Remove friend error:', err);
    res.status(500).json({ error: 'Arkadaş silinemedi.' });
  }
});
