import crypto from 'crypto';
import type { Server, Socket } from 'socket.io';
import {
  AVATAR_COLORS,
  DEFAULT_MMR,
  getActiveChampionStreak,
  STARTING_RANK_INDEX,
  type AvatarEmblemId,
  type ClientToServerEvents,
  type ClubChatMessage,
  type ClubRole,
  type GlobalChatMessage,
  type GoalCelebrationId,
  type KickEffectId,
  type ServerToClientEvents,
  type SystemAnnouncementDTO,
  type WhisperMessage,
} from '@haxarena/shared';
import { verifyToken } from '../lib/auth';
import { prisma } from '../lib/prisma';
import { presence } from '../lib/presence';
import { RoomManager, type ConnectedPlayerIdentity } from '../game/RoomManager';
import { Matchmaker } from '../game/Matchmaker';
import { TournamentManager } from '../game/TournamentManager';
import { PartyManager } from '../game/PartyManager';
import { seasonService } from '../game/SeasonService';

interface SocketAuthHandshake {
  token?: string;
  guestName?: string;
  guestId?: string;
}

export interface SocketServerContext {
  roomManager: RoomManager;
  matchmaker: Matchmaker;
  tournamentManager: TournamentManager;
  partyManager: PartyManager;
  getOnlineCount: () => number;
  disconnectUser: (userId: string, reason: string) => void;
  broadcastAnnouncement: (message: string, senderName: string) => SystemAnnouncementDTO;
}

export function setupSocketServer(
  io: Server<ClientToServerEvents, ServerToClientEvents>
): SocketServerContext {
  const roomManager = new RoomManager(io);
  const matchmaker = new Matchmaker(io, roomManager);
  const tournamentManager = new TournamentManager(io, roomManager);
  const partyManager = new PartyManager(io);

  const onlineUsers = new Set<string>();
  const userSockets = new Map<string, Set<string>>();
  const globalChatHistory: GlobalChatMessage[] = [];
  const whisperHistory = new Map<string, WhisperMessage[]>();
  const lastGlobalChatAt = new Map<string, number>();
  const MAX_GLOBAL_HISTORY = 80;
  const MAX_WHISPER_HISTORY = 100;

  const pushWhisperForUser = (userId: string, msg: WhisperMessage) => {
    const arr = whisperHistory.get(userId) ?? [];
    arr.push(msg);
    if (arr.length > MAX_WHISPER_HISTORY) {
      arr.splice(0, arr.length - MAX_WHISPER_HISTORY);
    }
    whisperHistory.set(userId, arr);
  };

  const disconnectUser = (userId: string, reason: string): void => {
    const ids = userSockets.get(userId);
    if (!ids) return;
    for (const sockId of Array.from(ids)) {
      const s = io.sockets.sockets.get(sockId);
      if (s) {
        s.emit('account:banned', reason);
        s.disconnect(true);
      }
    }
  };

  const broadcastAnnouncement = (message: string, senderName: string): SystemAnnouncementDTO => {
    const dto: SystemAnnouncementDTO = {
      id: crypto.randomUUID(),
      message,
      senderName,
      createdAt: new Date().toISOString(),
    };
    io.emit('system:announcement', dto);

    const chatEntry: GlobalChatMessage = {
      id: dto.id,
      userId: null,
      username: 'DUYURU',
      isGuest: false,
      jerseyNumber: 1,
      avatarColor: '#facc15',
      avatarEmblem: 'crown',
      clubTag: 'SİSTEM',
      clubPrimaryColor: '#facc15',
      equippedFrame: '#fde047',
      equippedFrameKey: 'frame_champion',
      equippedNameColor: '#fde047',
      equippedNameKey: 'color_champion',
      equippedTitle: null,
      championStreak: 0,
      content: message,
      createdAt: dto.createdAt,
    };
    globalChatHistory.push(chatEntry);
    if (globalChatHistory.length > MAX_GLOBAL_HISTORY) {
      globalChatHistory.splice(0, globalChatHistory.length - MAX_GLOBAL_HISTORY);
    }
    io.emit('globalChat:message', chatEntry);
    return dto;
  };

  async function resolveIdentity(
    socket: Socket<ClientToServerEvents, ServerToClientEvents>
  ): Promise<ConnectedPlayerIdentity> {
    const auth = (socket.handshake.auth || {}) as SocketAuthHandshake;

    if (auth.token) {
      const decoded = verifyToken(auth.token);
      if (decoded) {
        const dbUser = await prisma.user.findUnique({
          where: { id: decoded.userId },
          include: { club: true },
        });
        if (dbUser) {
          const modeData = await seasonService.getUserModeRatings(dbUser.id);
          const highestRankIndex =
            modeData.ratings.length > 0
              ? Math.max(...modeData.ratings.map((r) => r.rankIndex))
              : STARTING_RANK_INDEX;
          return {
            socketId: socket.id,
            playerKey: dbUser.id,
            userId: dbUser.id,
            username: dbUser.username,
            club: dbUser.club
              ? {
                  id: dbUser.club.id,
                  name: dbUser.club.name,
                  tag: dbUser.club.tag,
                  primaryColor: dbUser.club.primaryColor,
                  secondaryColor: dbUser.club.secondaryColor,
                }
              : null,
            clubRole: dbUser.clubRole,
            avatarColor: dbUser.avatarColor,
            jerseyNumber: dbUser.jerseyNumber,
            kickEffect: (dbUser.kickEffect as KickEffectId) || 'classic',
            goalCelebration: (dbUser.goalCelebration as GoalCelebrationId) || 'confetti',
            championStreak: getActiveChampionStreak(dbUser.championUntil, dbUser.championStreak),
            mmr: dbUser.mmr,
            rankIndex: highestRankIndex,
            isGuest: false,
          };
        }
      }
    }

    const rawGuest = (auth.guestName || '').trim().slice(0, 16);
    const guestSuffix = Math.floor(100 + Math.random() * 900);
    const username = rawGuest || `Misafir_${guestSuffix}`;
    const guestKey = auth.guestId || `guest_${crypto.randomBytes(6).toString('hex')}`;
    const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

    return {
      socketId: socket.id,
      playerKey: guestKey,
      userId: null,
      username,
      club: null,
      clubRole: null,
      avatarColor: color,
      jerseyNumber: Math.floor(1 + Math.random() * 99),
      kickEffect: 'classic',
      goalCelebration: 'confetti',
      championStreak: 0,
      mmr: DEFAULT_MMR,
      rankIndex: 0,
      isGuest: true,
    };
  }

  io.use(async (socket, next) => {
    try {
      const resolved = await resolveIdentity(socket);
      (socket.data as { identity: ConnectedPlayerIdentity }).identity = resolved;
      next();
    } catch (err) {
      next(err instanceof Error ? err : new Error('Socket authentication error'));
    }
  });

  io.on('connection', (socket) => {
    let identity = (socket.data as { identity: ConnectedPlayerIdentity }).identity;
    if (identity.userId) {
      onlineUsers.add(identity.userId);
      presence.setOnline(identity.userId, socket.id);
      tournamentManager.registerUserSocket(identity.userId, socket.id);
      const currentParty = partyManager.getUserParty(identity.userId);
      if (currentParty) socket.emit('party:state', currentParty);
    }

    // Track active socket & enforce ban check asynchronously without delaying listener binding
    if (identity.userId) {
      const uid = identity.userId;
      if (!userSockets.has(uid)) {
        userSockets.set(uid, new Set());
      }
      userSockets.get(uid)!.add(socket.id);

      void prisma.user
        .findUnique({
          where: { id: uid },
          select: { isBanned: true, banReason: true },
        })
        .then((banCheck) => {
          if (banCheck?.isBanned) {
            socket.emit(
              'account:banned',
              banCheck.banReason
                ? `Hesabınız yasaklandı: ${banCheck.banReason}`
                : 'Hesabınız yönetici tarafından yasaklandı.'
            );
            socket.disconnect(true);
          }
        })
        .catch(() => {});
    }

    const reconnectedRoom = roomManager.tryReconnectUser(identity);
    if (reconnectedRoom) {
      socket.emit('room:state', reconnectedRoom);
    }

    io.emit('globalChat:online', io.engine.clientsCount);

    // Helper to refresh latest DB user/club info before actions (e.g. after joining a club)
    async function refreshIdentity(): Promise<ConnectedPlayerIdentity> {
      if (!identity.userId) return identity;
      const dbUser = await prisma.user.findUnique({
        where: { id: identity.userId },
        include: { club: true },
      });
      if (dbUser) {
        const modeData = await seasonService.getUserModeRatings(dbUser.id);
        const highestRankIndex =
          modeData.ratings.length > 0
            ? Math.max(...modeData.ratings.map((r) => r.rankIndex))
            : STARTING_RANK_INDEX;
        identity = {
          ...identity,
          username: dbUser.username,
          avatarColor: dbUser.avatarColor,
          jerseyNumber: dbUser.jerseyNumber,
          kickEffect: (dbUser.kickEffect as KickEffectId) || 'classic',
          goalCelebration: (dbUser.goalCelebration as GoalCelebrationId) || 'confetti',
          championStreak: getActiveChampionStreak(dbUser.championUntil, dbUser.championStreak),
          mmr: dbUser.mmr,
          rankIndex: highestRankIndex,
          clubRole: dbUser.clubRole,
          club: dbUser.club
            ? {
                id: dbUser.club.id,
                name: dbUser.club.name,
                tag: dbUser.club.tag,
                primaryColor: dbUser.club.primaryColor,
                secondaryColor: dbUser.club.secondaryColor,
              }
            : null,
        };
      }
      return identity;
    }

    socket.on('ping:check', (sentAt, cb) => {
      if (typeof cb === 'function') cb(sentAt);
    });

    socket.on('ping:report', (pingMs) => {
      if (typeof pingMs === 'number' && Number.isFinite(pingMs)) {
        roomManager.updatePlayerPing(socket.id, pingMs);
      }
    });

    socket.on('rooms:list', (cb) => {
      if (typeof cb === 'function') {
        cb(roomManager.getRoomSummaries());
      }
    });

    socket.on('room:create', async (payload, cb) => {
      const fresh = await refreshIdentity();
      matchmaker.leaveAllQueues(socket.id);
      let partyMembers: ConnectedPlayerIdentity[] = [];
      if (fresh.userId) {
        const partyRes = await partyManager.getPartyIdentities(fresh);
        if (partyRes.ok && partyRes.identities) {
          partyMembers = partyRes.identities;
        }
      }
      const res = roomManager.createCustomRoom(fresh, payload, partyMembers);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('room:practice', async (payload, cb) => {
      const fresh = await refreshIdentity();
      matchmaker.leaveAllQueues(socket.id);
      const res = roomManager.createPracticeRoom(fresh, payload);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('tournament:list', (cb) => {
      if (typeof cb === 'function') cb(tournamentManager.getSummaries());
    });

    socket.on('tournament:champions', async (cb) => {
      if (typeof cb === 'function') {
        try {
          cb(await tournamentManager.getActiveChampions());
        } catch {
          cb([]);
        }
      }
    });

    socket.on('tournament:get', (tournamentId, cb) => {
      const detail = tournamentManager.getDetail(tournamentId);
      if (typeof cb === 'function') {
        cb(detail ? { ok: true, tournament: detail } : { ok: false, error: 'Turnuva bulunamadı.' });
      }
    });

    socket.on('tournament:create', async (payload, cb) => {
      const fresh = await refreshIdentity();
      matchmaker.leaveAllQueues(socket.id);
      const res = tournamentManager.createTournament(fresh, payload);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('tournament:join', async (tournamentId, cb) => {
      const fresh = await refreshIdentity();
      matchmaker.leaveAllQueues(socket.id);
      const res = tournamentManager.joinTournament(fresh, tournamentId);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('tournament:leave', async (tournamentId, cb) => {
      const fresh = await refreshIdentity();
      const res = tournamentManager.leaveTournament(fresh, tournamentId);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('tournament:spectate', async (payload, cb) => {
      const fresh = await refreshIdentity();
      const res = tournamentManager.spectateMatch(fresh, payload.tournamentId, payload.matchId);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('tournament:startNow', async (tournamentId, cb) => {
      const fresh = await refreshIdentity();
      let isAdmin = false;
      if (fresh.userId) {
        const dbU = await prisma.user.findUnique({
          where: { id: fresh.userId },
          select: { isAdmin: true },
        });
        isAdmin = Boolean(dbU?.isAdmin);
      }
      const res = tournamentManager.startNow(fresh, tournamentId, isAdmin);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('tournament:rejoinMatch', async (payload, cb) => {
      const fresh = await refreshIdentity();
      const res = tournamentManager.rejoinMatch(fresh, payload.tournamentId, payload.matchId);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('room:join', async (payload, cb) => {
      const fresh = await refreshIdentity();
      matchmaker.leaveAllQueues(socket.id);
      const res = roomManager.joinRoom(fresh, payload.roomIdOrCode, payload.password);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('room:leave', () => {
      roomManager.leaveCurrentRoom(socket.id, false);
    });

    socket.on('room:switchTeam', (payload) => {
      roomManager.switchTeam(socket.id, payload.team, payload.targetPlayerId);
    });

    socket.on('room:pickPlayer', (payload, cb) => {
      const res = roomManager.handlePickPlayer(socket.id, payload.candidateId);
      cb?.(res);
    });

    socket.on('room:startMatch', () => {
      roomManager.handleHostStartMatch(socket.id);
    });

    socket.on('room:stopMatch', () => {
      roomManager.handleHostStopMatch(socket.id);
    });

    socket.on('room:kickPlayer', (payload) => {
      roomManager.handleHostKickPlayer(socket.id, payload.targetPlayerId);
    });

    socket.on('room:banPlayer', (payload) => {
      roomManager.handleHostBanPlayer(socket.id, payload.targetPlayerId);
    });

    socket.on('room:clearBans', () => {
      roomManager.handleHostClearBans(socket.id);
    });

    socket.on('room:toggleAdmin', (payload) => {
      roomManager.handleHostToggleAdmin(socket.id, payload.targetPlayerId);
    });

    socket.on('room:togglePause', () => {
      roomManager.handleHostTogglePause(socket.id);
    });

    socket.on('room:restartMatch', () => {
      roomManager.handleHostRestartMatch(socket.id);
    });

    socket.on('room:addBot', (payload) => {
      roomManager.handleHostAddBot(socket.id, payload?.team);
    });

    socket.on('room:removeBot', (payload) => {
      roomManager.handleHostRemoveBot(socket.id, payload.botId);
    });

    socket.on('room:autoAssign', () => {
      roomManager.handleHostAutoAssign(socket.id);
    });

    socket.on('room:shuffleTeams', () => {
      roomManager.handleHostShuffleTeams(socket.id);
    });

    socket.on('room:resetTeams', () => {
      roomManager.handleHostResetTeams(socket.id);
    });

    socket.on('room:toggleTeamLock', () => {
      roomManager.handleHostToggleTeamLock(socket.id);
    });

    socket.on('room:updateConfig', (payload) => {
      roomManager.handleHostUpdateConfig(socket.id, payload);
    });

    socket.on('game:input', (input) => {
      roomManager.handlePlayerInput(socket.id, input);
    });

    socket.on('game:quickChat', (quickId) => {
      roomManager.handleQuickChat(socket.id, quickId);
    });

    socket.on('p2p:signal', (payload) => {
      if (!payload?.targetPlayerId || !payload.kind) return;
      roomManager.forwardP2PSignal(socket.id, payload.targetPlayerId, payload.kind, payload.data);
    });

    socket.on('p2p:relay', (payload) => {
      if (!payload?.targetPlayerId || !payload.channel) return;
      roomManager.forwardP2PRelay(socket.id, payload.targetPlayerId, payload.channel, payload.data);
    });

    socket.on('p2p:matchEvent', (payload) => {
      if (!payload?.type) return;
      roomManager.handleP2PMatchEvent(socket.id, payload);
    });

    socket.on('chat:send', (content) => {
      roomManager.handleChatSend(socket.id, content);
    });

    socket.on('queue:join', async (mode, cb) => {
      const fresh = await refreshIdentity();
      const partyRes = await partyManager.getPartyIdentities(fresh);
      if (!partyRes.ok || !partyRes.identities) {
        if (typeof cb === 'function') cb({ ok: false, error: partyRes.error });
        return;
      }
      const res = await matchmaker.joinQueueGroup(partyRes.identities, mode);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('queue:leave', () => {
      matchmaker.leaveAllQueues(socket.id);
    });

    // Party events
    socket.on('party:get', (cb) => {
      if (typeof cb === 'function') {
        cb(identity.userId ? partyManager.getUserParty(identity.userId) : null);
      }
    });

    socket.on('party:create', async (cb) => {
      const fresh = await refreshIdentity();
      const res = partyManager.createParty(fresh);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('party:joinCode', async (code, cb) => {
      const fresh = await refreshIdentity();
      const res = partyManager.joinByCode(fresh, code);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('party:invite', async (username, cb) => {
      const fresh = await refreshIdentity();
      const res = await partyManager.inviteByUsername(fresh, username);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('party:respondInvite', async (payload, cb) => {
      const fresh = await refreshIdentity();
      const res = partyManager.respondToInvite(fresh, payload.partyId, payload.accept);
      if (typeof cb === 'function') cb(res);
    });

    socket.on('party:leave', (cb) => {
      if (identity.userId) {
        partyManager.leaveParty(identity.userId);
      }
      cb?.({ ok: true });
    });

    socket.on('party:kick', (targetUserId, cb) => {
      if (!identity.userId) {
        cb?.({ ok: false, error: 'Geçersiz oturum.' });
        return;
      }
      const res = partyManager.kickMember(identity.userId, targetUserId);
      cb?.(res);
    });

    // Club real-time chat channel
    socket.on('club:joinChannel', async (clubId) => {
      const fresh = await refreshIdentity();
      if (!fresh.userId || fresh.club?.id !== clubId) return;
      socket.join(`club:${clubId}`);
    });

    socket.on('club:leaveChannel', (clubId) => {
      socket.leave(`club:${clubId}`);
    });

    socket.on('club:sendMessage', async (payload, cb) => {
      try {
        const fresh = await refreshIdentity();
        if (!fresh.userId || !fresh.club || fresh.club.id !== payload.clubId) {
          cb?.({ ok: false, error: 'Bu kulübün sohbetine yazma yetkiniz yok.' });
          return;
        }
        const content = payload.content.trim().slice(0, 300);
        if (!content) {
          cb?.({ ok: false, error: 'Boş mesaj gönderilemez.' });
          return;
        }

        const saved = await prisma.clubMessage.create({
          data: {
            clubId: payload.clubId,
            userId: fresh.userId,
            content,
          },
        });

        const msg: ClubChatMessage = {
          id: saved.id,
          clubId: saved.clubId,
          userId: fresh.userId,
          username: fresh.username,
          role: (fresh.clubRole as ClubRole) || 'MEMBER',
          avatarColor: fresh.avatarColor,
          content: saved.content,
          createdAt: saved.createdAt.toISOString(),
        };

        io.to(`club:${payload.clubId}`).emit('club:message', msg);
        cb?.({ ok: true });
      } catch (err) {
        console.error('Club chat error:', err);
        cb?.({ ok: false, error: 'Mesaj gönderilemedi.' });
      }
    });

    // Global Lobby Chat (shows live player cosmetics: frame, metallic name, emblem, club tag, champion cup!)
    socket.on('globalChat:history', (cb) => {
      if (typeof cb === 'function') {
        cb({
          messages: globalChatHistory,
          onlineCount: io.engine.clientsCount,
        });
      }
    });

    socket.on('globalChat:send', async (rawContent, cb) => {
      try {
        const now = Date.now();
        const prev = lastGlobalChatAt.get(socket.id) ?? 0;
        if (now - prev < 1100) {
          cb?.({ ok: false, error: 'Çok hızlı yazıyorsun, 1 saniye bekle.' });
          return;
        }
        const content = String(rawContent || '')
          .replace(/[\r\n]+/g, ' ')
          .trim()
          .slice(0, 240);
        if (!content) {
          cb?.({ ok: false, error: 'Boş mesaj gönderilemez.' });
          return;
        }
        lastGlobalChatAt.set(socket.id, now);

        let msg: GlobalChatMessage;
        if (identity.userId) {
          const [dbUser, cosmetics] = await Promise.all([
            prisma.user.findUnique({
              where: { id: identity.userId },
              include: { club: true },
            }),
            seasonService.getEquippedCosmetics(identity.userId),
          ]);
          if (dbUser?.mutedUntil && dbUser.mutedUntil.getTime() > Date.now()) {
            const mins = Math.max(1, Math.ceil((dbUser.mutedUntil.getTime() - Date.now()) / 60000));
            cb?.({ ok: false, error: `Sohbetten susturuldun (${mins} dk kaldı).` });
            return;
          }
          const activeStreak = dbUser
            ? getActiveChampionStreak(dbUser.championUntil, dbUser.championStreak)
            : 0;
          msg = {
            id: crypto.randomUUID(),
            userId: dbUser?.id ?? identity.userId,
            username: dbUser?.username ?? identity.username,
            isGuest: false,
            jerseyNumber: dbUser?.jerseyNumber ?? identity.jerseyNumber,
            avatarColor: dbUser?.avatarColor ?? identity.avatarColor,
            avatarEmblem: (dbUser?.avatarEmblem as AvatarEmblemId) || 'number',
            clubTag: dbUser?.club?.tag ?? null,
            clubPrimaryColor: dbUser?.club?.primaryColor ?? null,
            equippedFrame: cosmetics.equippedFrame,
            equippedFrameKey: cosmetics.equippedFrameKey,
            equippedNameColor: cosmetics.equippedNameColor,
            equippedNameKey: cosmetics.equippedNameKey,
            equippedTitle: cosmetics.equippedTitle,
            championStreak: activeStreak,
            content,
            createdAt: new Date().toISOString(),
          };
        } else {
          msg = {
            id: crypto.randomUUID(),
            userId: null,
            username: identity.username,
            isGuest: true,
            jerseyNumber: identity.jerseyNumber,
            avatarColor: identity.avatarColor,
            avatarEmblem: 'number',
            clubTag: null,
            clubPrimaryColor: null,
            equippedFrame: null,
            equippedFrameKey: null,
            equippedNameColor: null,
            equippedNameKey: null,
            equippedTitle: null,
            championStreak: 0,
            content,
            createdAt: new Date().toISOString(),
          };
        }

        globalChatHistory.push(msg);
        if (globalChatHistory.length > MAX_GLOBAL_HISTORY) {
          globalChatHistory.splice(0, globalChatHistory.length - MAX_GLOBAL_HISTORY);
        }

        io.emit('globalChat:message', msg);
        cb?.({ ok: true });
      } catch (err) {
        console.error('Global chat error:', err);
        cb?.({ ok: false, error: 'Mesaj gönderilemedi.' });
      }
    });

    // Private 1-on-1 Whisper (DM) system
    socket.on('whisper:history', (cb) => {
      if (typeof cb !== 'function') return;
      if (!identity.userId) {
        cb([]);
        return;
      }
      cb(whisperHistory.get(identity.userId) ?? []);
    });

    socket.on('whisper:send', async (payload, cb) => {
      try {
        if (!identity.userId) {
          cb?.({ ok: false, error: 'Özel mesaj göndermek için giriş yapmalısın.' });
          return;
        }
        const targetName = String(payload?.toUsername || '').trim();
        const content = String(payload?.content || '')
          .replace(/[\r\n]+/g, ' ')
          .trim()
          .slice(0, 240);
        if (!targetName || !content) {
          cb?.({ ok: false, error: 'Oyuncu adı ve mesaj gerekli.' });
          return;
        }

        const [sender, cosmetics, allCandidates] = await Promise.all([
          prisma.user.findUnique({
            where: { id: identity.userId },
            include: { club: true },
          }),
          seasonService.getEquippedCosmetics(identity.userId),
          prisma.user.findMany({
            select: { id: true, username: true },
          }),
        ]);

        if (!sender) {
          cb?.({ ok: false, error: 'Kullanıcı bulunamadı.' });
          return;
        }
        if (sender.mutedUntil && sender.mutedUntil.getTime() > Date.now()) {
          const mins = Math.max(1, Math.ceil((sender.mutedUntil.getTime() - Date.now()) / 60000));
          cb?.({ ok: false, error: `Sohbetten susturuldun (${mins} dk kaldı).` });
          return;
        }

        const recipient = allCandidates.find(
          (u) => u.username.toLowerCase() === targetName.toLowerCase()
        );
        if (!recipient) {
          cb?.({ ok: false, error: `"${targetName}" adlı oyuncu bulunamadı.` });
          return;
        }
        if (recipient.id === sender.id) {
          cb?.({ ok: false, error: 'Kendine özel mesaj gönderemezsin.' });
          return;
        }

        const msg: WhisperMessage = {
          id: crypto.randomUUID(),
          fromUserId: sender.id,
          fromUsername: sender.username,
          fromAvatarColor: sender.avatarColor,
          fromJerseyNumber: sender.jerseyNumber,
          fromAvatarEmblem: (sender.avatarEmblem as AvatarEmblemId) || 'number',
          fromClubTag: sender.club?.tag ?? null,
          fromClubPrimaryColor: sender.club?.primaryColor ?? null,
          fromEquippedFrame: cosmetics.equippedFrame,
          fromEquippedFrameKey: cosmetics.equippedFrameKey,
          fromEquippedNameColor: cosmetics.equippedNameColor,
          fromEquippedNameKey: cosmetics.equippedNameKey,
          toUserId: recipient.id,
          toUsername: recipient.username,
          content,
          createdAt: new Date().toISOString(),
        };

        pushWhisperForUser(sender.id, msg);
        pushWhisperForUser(recipient.id, msg);

        // Emit strictly to sender & recipient sockets only
        const senderSocks = userSockets.get(sender.id);
        if (senderSocks) {
          for (const sid of senderSocks) {
            io.sockets.sockets.get(sid)?.emit('whisper:message', msg);
          }
        }
        const recipSocks = userSockets.get(recipient.id);
        if (recipSocks) {
          for (const sid of recipSocks) {
            io.sockets.sockets.get(sid)?.emit('whisper:message', msg);
          }
        }

        cb?.({ ok: true, message: msg });
      } catch (err) {
        console.error('Whisper error:', err);
        cb?.({ ok: false, error: 'Özel mesaj gönderilemedi.' });
      }
    });

    socket.on('disconnect', () => {
      lastGlobalChatAt.delete(socket.id);
      matchmaker.leaveAllQueues(socket.id);
      tournamentManager.unregisterSocket(identity.userId, socket.id);
      roomManager.leaveCurrentRoom(socket.id, true);
      if (identity.userId) {
        const set = userSockets.get(identity.userId);
        if (set) {
          set.delete(socket.id);
          if (set.size === 0) userSockets.delete(identity.userId);
        }
        onlineUsers.delete(identity.userId);
        presence.setOffline(identity.userId, socket.id);
        partyManager.leaveParty(identity.userId);
      }
      io.emit('globalChat:online', io.engine.clientsCount);
    });
  });

  return {
    roomManager,
    matchmaker,
    tournamentManager,
    partyManager,
    getOnlineCount: () => io.engine.clientsCount,
    disconnectUser,
    broadcastAnnouncement,
  };
}
