import crypto from 'crypto';
import type { Server } from 'socket.io';
import {
  getRankIndexFromMmr,
  getRankStep,
  PHYSICS,
  PICK_PHASE_DURATION_SEC,
  PUBLIC_SKILL_TIERS,
  TEAM_QUICK_CHATS,
  type ClientToServerEvents,
  type ClubBadge,
  type CreateRoomPayload,
  type GameMode,
  type GoalCelebrationId,
  type InputState,
  type KickEffectId,
  type MatchEndSummary,
  type MatchPlayerStatRow,
  type PickCandidateDTO,
  type PickPhaseState,
  type PublicSkillTier,
  type QuickChatId,
  type RankedMode,
  type RoomChatMessage,
  type RoomConfig,
  type RoomPlayerSlot,
  type RoomState,
  type RoomSummary,
  type ServerToClientEvents,
  type SlotTeam,
  type SoundEffectType,
  type StadiumSize,
  type StadiumThemeId,
  type StartPracticePayload,
  type Team,
  type TeamQuickChatEvent,
} from '@haxarena/shared';
import { PhysicsEngine } from './PhysicsEngine';
import { persistMatchResult, type ParticipantResultInput } from './MatchPersistence';
import { progressionService } from './ProgressionService';
import { presence } from '../lib/presence';
import { buildFullUserProfile } from '../lib/serializers';

export interface ConnectedPlayerIdentity {
  socketId: string;
  playerKey: string; // userId for registered users, or guestId for guests
  userId: string | null;
  username: string;
  club: ClubBadge | null;
  clubRole: string | null;
  avatarColor: string;
  jerseyNumber: number;
  kickEffect: KickEffectId;
  goalCelebration: GoalCelebrationId;
  championStreak: number;
  mmr: number;
  rankIndex?: number;
  isGuest: boolean;
}

interface InternalSlot extends RoomPlayerSlot {
  socketId: string | null;
  club: ClubBadge | null;
  disconnectTimer?: NodeJS.Timeout;
  originalHumanName?: string;
}

interface GameRoom {
  id: string;
  code: string;
  password: string | null;
  config: RoomConfig;
  hostId: string | null;
  adminIds: Set<string>;
  bannedKeys: Set<string>;
  paused: boolean;
  pausedBy: string | null;
  isP2PHosted: boolean;
  matchSerial: number;
  slots: Map<string, InternalSlot>; // key = slot.id (playerKey or botId)
  engine: PhysicsEngine;
  interval: NodeJS.Timeout | null;
  tickCounter: number;
  matchFinishedHandled: boolean;
  afkWarned: Set<string>;
  afkUserIds: Set<string>;
  spectatorQueue: string[];
  teamLocked: boolean;
  winStreak: number;
  winStreakTeam: Team | null;
  nextMatchTimer?: NodeJS.Timeout;
  pickPhase: PickPhaseState | null;
  pickTimer?: NodeJS.Timeout;
  lastMatchStats: Map<
    string,
    { goals: number; assists: number; saves: number; interceptions: number; totalPoints: number }
  >;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

const REALISTIC_BOT_NICKS: readonly string[] = [
  'Kaan',
  'Emre_10',
  'Arda',
  'Burak',
  'Mert',
  'Yusuf',
  'Berkay',
  'Efe',
  'Selim',
  'Baran',
  'Oğuz',
  'Furkan',
  'Enes',
  'Taha',
  'Alper',
  'Caner',
  'Umut',
  'Volkan',
  'Kuzey',
  'Sarp',
  'Doruk',
  'Yiğit',
  'Atakan',
  'Semih',
  'Onur',
  'Tolga',
  'Batuhan',
  'Bora',
  'Sinan',
  'Eren',
  'Cem',
  'Deniz',
  'Ozan',
  'Koray',
  'Fırat',
  'Gökhan',
  'Kıvanç',
  'Mertcan',
  'Serkan',
  'Rüzgar',
  'Tuna',
  'Alp',
];

const BOT_AVATAR_COLORS: readonly string[] = [
  '#ef4444',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
  '#f97316',
];

export class RoomManager {
  private rooms: Map<string, GameRoom> = new Map();
  private socketToRoom: Map<string, { roomId: string; slotId: string }> = new Map();
  private userToActiveRoom: Map<string, { roomId: string; slotId: string }> = new Map();
  private io: Server<ClientToServerEvents, ServerToClientEvents>;
  private onTournamentMatchEnded?: (ev: {
    tournamentId: string;
    matchId: string;
    winnerTeam: Team;
    redScore: number;
    blueScore: number;
  }) => Promise<void> | void;

  private quickChatCooldown = new Map<string, number>();

  constructor(io: Server<ClientToServerEvents, ServerToClientEvents>) {
    this.io = io;
  }

  private initOfficialPublicRooms(): void {
    const presets: Array<{ code: string; config: RoomConfig }> = [
      {
        code: 'TRER3V',
        config: {
          name: 'ER MEYDANI • 3v3',
          hasPassword: false,
          maxPlayersPerTeam: 3,
          stadiumSize: 'big',
          stadiumTheme: 'street_cage',
          scoreLimit: 3,
          timeLimitSec: 180,
          mode: 'CUSTOM',
          isOfficial: true,
          skillTier: 'OPEN',
          autoPlay: true,
          fillWithBots: true,
        },
      },
      {
        code: 'TRER5V',
        config: {
          name: 'ER MEYDANI • 5v5',
          hasPassword: false,
          maxPlayersPerTeam: 5,
          stadiumSize: 'stadium',
          stadiumTheme: 'street_cage',
          scoreLimit: 5,
          timeLimitSec: 240,
          mode: 'CUSTOM',
          isOfficial: true,
          skillTier: 'OPEN',
          autoPlay: true,
          fillWithBots: true,
        },
      },
      {
        code: 'TRACEM',
        config: {
          name: 'ACEMİ • 3v3',
          hasPassword: false,
          maxPlayersPerTeam: 3,
          stadiumSize: 'big',
          stadiumTheme: 'street_cage',
          scoreLimit: 3,
          timeLimitSec: 180,
          mode: 'CUSTOM',
          isOfficial: true,
          skillTier: 'ACEMI',
          autoPlay: true,
          fillWithBots: false,
        },
      },
      {
        code: 'TRORTA',
        config: {
          name: 'ORTA • 3v3',
          hasPassword: false,
          maxPlayersPerTeam: 3,
          stadiumSize: 'big',
          stadiumTheme: 'street_cage',
          scoreLimit: 3,
          timeLimitSec: 180,
          mode: 'CUSTOM',
          isOfficial: true,
          skillTier: 'ORTA',
          autoPlay: true,
          fillWithBots: false,
        },
      },
      {
        code: 'TRPRO3',
        config: {
          name: 'PRO • 3v3',
          hasPassword: false,
          maxPlayersPerTeam: 3,
          stadiumSize: 'big',
          stadiumTheme: 'street_cage',
          scoreLimit: 3,
          timeLimitSec: 180,
          mode: 'CUSTOM',
          isOfficial: true,
          skillTier: 'PRO',
          autoPlay: true,
          fillWithBots: false,
        },
      },
      {
        code: 'TRHARD',
        config: {
          name: 'HARDPRO • 3v3',
          hasPassword: false,
          maxPlayersPerTeam: 3,
          stadiumSize: 'big',
          stadiumTheme: 'street_cage',
          scoreLimit: 3,
          timeLimitSec: 180,
          mode: 'CUSTOM',
          isOfficial: true,
          skillTier: 'HARDPRO',
          autoPlay: true,
          fillWithBots: false,
        },
      },
    ];

    for (const p of presets) {
      const room = this.createRoomInstance(p.config, null);
      room.code = p.code;
    }
  }

  public setTournamentMatchCallback(
    cb: (ev: {
      tournamentId: string;
      matchId: string;
      winnerTeam: Team;
      redScore: number;
      blueScore: number;
    }) => Promise<void> | void
  ): void {
    this.onTournamentMatchEnded = cb;
  }

  public getRoomSummaries(): RoomSummary[] {
    const list: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.config.mode === 'PRACTICE' || room.config.mode === 'TOURNAMENT') continue;
      const slots = Array.from(room.slots.values());
      const redHumanCount = slots.filter((s) => s.team === 'RED' && !s.isBot).length;
      const blueHumanCount = slots.filter((s) => s.team === 'BLUE' && !s.isBot).length;
      const redBotCount = slots.filter((s) => s.team === 'RED' && s.isBot).length;
      const blueBotCount = slots.filter((s) => s.team === 'BLUE' && s.isBot).length;
      const spectators = slots.filter((s) => s.team === 'SPECTATOR');
      const host = room.hostId ? room.slots.get(room.hostId) : null;

      list.push({
        id: room.id,
        code: room.code,
        name: room.config.name,
        mode: room.config.mode,
        isOfficial: Boolean(room.config.isOfficial),
        skillTier: room.config.skillTier,
        autoPlay: Boolean(room.config.autoPlay),
        fillWithBots: Boolean(room.config.fillWithBots),
        hasPassword: room.config.hasPassword,
        stadiumSize: room.config.stadiumSize,
        stadiumTheme: room.config.stadiumTheme,
        maxPlayersPerTeam: room.config.maxPlayersPerTeam,
        playerCount: redHumanCount + blueHumanCount,
        redHumanCount,
        blueHumanCount,
        redBotCount,
        blueBotCount,
        spectatorCount: spectators.length,
        maxTotalPlayers: room.config.maxPlayersPerTeam * 2,
        phase: room.engine.phase,
        redScore: room.engine.redScore,
        blueScore: room.engine.blueScore,
        winStreak: room.winStreak,
        winStreakTeam: room.winStreakTeam,
        hostName: room.config.isOfficial ? 'HaxArena' : host?.username ?? 'Sistem',
        redClubTag: room.config.redClub?.tag ?? null,
        blueClubTag: room.config.blueClub?.tag ?? null,
      });
    }
    return list;
  }

  public broadcastRoomList(): void {
    this.io.emit('rooms:updated', this.getRoomSummaries());
  }

  public getUserActiveRoom(userId: string): RoomState | null {
    const ref = this.userToActiveRoom.get(userId);
    if (!ref) return null;
    const room = this.rooms.get(ref.roomId);
    if (!room) {
      this.userToActiveRoom.delete(userId);
      return null;
    }
    return this.serializeRoomState(room);
  }

  public tryReconnectUser(identity: ConnectedPlayerIdentity): RoomState | null {
    if (!identity.userId) return null;
    const ref = this.userToActiveRoom.get(identity.userId);
    if (!ref) return null;
    const room = this.rooms.get(ref.roomId);
    if (!room) {
      this.userToActiveRoom.delete(identity.userId);
      return null;
    }
    const slot = room.slots.get(ref.slotId);
    if (!slot) {
      this.userToActiveRoom.delete(identity.userId);
      return null;
    }

    if (slot.disconnectTimer) {
      clearTimeout(slot.disconnectTimer);
      slot.disconnectTimer = undefined;
    }

    slot.socketId = identity.socketId;
    slot.connected = true;
    slot.isBot = false;
    if (slot.originalHumanName) {
      slot.username = slot.originalHumanName;
      slot.originalHumanName = undefined;
    }

    const simP = room.engine.players.get(slot.id);
    if (simP) {
      simP.isBot = false;
      simP.username = slot.username;
    }

    this.socketToRoom.set(identity.socketId, { roomId: room.id, slotId: slot.id });
    const sock = this.io.sockets.sockets.get(identity.socketId);
    sock?.join(room.id);

    this.sendSystemChat(room.id, `${slot.username} maça yeniden bağlandı.`);
    this.emitRoomState(room);
    return this.serializeRoomState(room);
  }

  public createCustomRoom(
    host: ConnectedPlayerIdentity,
    payload: CreateRoomPayload,
    partyMembers: ConnectedPlayerIdentity[] = []
  ): { ok: boolean; room?: RoomState; error?: string } {
    this.leaveCurrentRoom(host.socketId);

    const mode: GameMode = payload.mode === 'CVC' ? 'CVC' : 'CUSTOM';
    if (mode === 'CVC') {
      if (host.isGuest || !host.club) {
        return { ok: false, error: 'Kulüp maçı açmak için bir kulüp üyesi olmalısınız.' };
      }
      if (host.clubRole !== 'LEADER' && host.clubRole !== 'CAPTAIN') {
        return { ok: false, error: 'Kulüp maçını yalnızca Başkan veya Kaptan açabilir.' };
      }
    }

    const config: RoomConfig = {
      name: payload.name.trim().slice(0, 36) || (mode === 'CVC' ? `[${host.club?.tag}] Kulüp Maçı` : `${host.username}'in Odası`),
      hasPassword: Boolean(payload.password && payload.password.trim().length > 0),
      maxPlayersPerTeam: payload.maxPlayersPerTeam,
      stadiumSize: payload.stadiumSize,
      stadiumTheme: payload.stadiumTheme ?? 'street_cage',
      scoreLimit: Math.max(0, Math.min(20, payload.scoreLimit)),
      timeLimitSec: Math.max(60, Math.min(900, payload.timeLimitSec)),
      mode,
      isOfficial: false,
      skillTier: mode === 'CUSTOM' ? payload.skillTier ?? 'OPEN' : undefined,
      autoPlay: mode === 'CUSTOM' ? Boolean(payload.autoPlay) : false,
      fillWithBots: mode === 'CUSTOM' ? Boolean(payload.autoPlay && payload.fillWithBots) : false,
      redClub: mode === 'CVC' ? host.club : null,
      blueClub: null,
    };

    const room = this.createRoomInstance(config, payload.password?.trim() || null);
    room.hostId = host.playerKey;

    const initialHostTeam: SlotTeam =
      mode === 'CUSTOM' && !config.autoPlay ? 'SPECTATOR' : 'RED';

    const slot: InternalSlot = {
      id: host.playerKey,
      socketId: host.socketId,
      userId: host.userId,
      username: host.username,
      clubTag: host.club?.tag ?? null,
      club: host.club,
      avatarColor: host.avatarColor,
      jerseyNumber: host.jerseyNumber,
      kickEffect: host.kickEffect,
      goalCelebration: host.goalCelebration,
      championStreak: host.championStreak,
      mmr: host.mmr,
      rankIndex: host.rankIndex,
      isGuest: host.isGuest,
      isBot: false,
      isHost: true,
      team: initialHostTeam,
      connected: true,
    };

    room.slots.set(slot.id, slot);
    if (initialHostTeam !== 'SPECTATOR') {
      this.syncSlotToEngine(room, slot);
    }
    this.bindSocketToRoom(host, room.id, slot.id);

    // Bring party teammates into the same room (in Custom lobby, they wait in center Spectators for Host)
    for (const mate of partyMembers) {
      if (mate.playerKey === host.playerKey) continue;
      this.leaveCurrentRoom(mate.socketId);
      const redCount = this.countTeam(room, 'RED');
      const mateTeam: SlotTeam =
        mode === 'CUSTOM' && !config.autoPlay
          ? 'SPECTATOR'
          : redCount < config.maxPlayersPerTeam
            ? 'RED'
            : 'SPECTATOR';
      const mateSlot: InternalSlot = {
        id: mate.playerKey,
        socketId: mate.socketId,
        userId: mate.userId,
        username: mate.username,
        clubTag: mate.club?.tag ?? null,
        club: mate.club,
        avatarColor: mate.avatarColor,
        jerseyNumber: mate.jerseyNumber,
        kickEffect: mate.kickEffect,
        goalCelebration: mate.goalCelebration,
        championStreak: mate.championStreak,
        mmr: mate.mmr,
        isGuest: mate.isGuest,
        isBot: false,
        isHost: false,
        team: mateTeam,
        connected: true,
      };
      room.slots.set(mateSlot.id, mateSlot);
      if (mateTeam !== 'SPECTATOR') this.syncSlotToEngine(room, mateSlot);
      this.bindSocketToRoom(mate, room.id, mateSlot.id);
    }

    if (config.autoPlay) {
      this.rebalanceAutoPlayRoom(room);
    }
    if (room.engine.phase === 'WAITING') {
      this.ensureWarmupLoop(room);
    }

    this.emitRoomState(room);
    this.broadcastRoomList();
    this.sendSystemChat(room.id, `${host.username} odayı oluşturdu. Oda Kodu: ${room.code}`);

    return { ok: true, room: this.serializeRoomState(room) };
  }

  public createPracticeRoom(
    player: ConnectedPlayerIdentity,
    payload: StartPracticePayload
  ): { ok: boolean; room?: RoomState; error?: string } {
    this.leaveCurrentRoom(player.socketId);

    const isFree = payload.practiceType === 'FREE';
    const maxPerTeam: 1 | 2 | 3 | 5 =
      payload.practiceType === 'BOT_5V5'
        ? 5
        : payload.practiceType === 'BOT_3V3'
          ? 3
          : payload.practiceType === 'BOT_2V2'
            ? 2
            : 1;

    const stadiumSize: StadiumSize =
      payload.practiceType === 'BOT_5V5' ? 'stadium' : payload.stadiumSize;

    const config: RoomConfig = {
      name:
        payload.practiceType === 'FREE'
          ? 'Serbest Antrenman'
          : payload.practiceType === 'BOT_1V1'
            ? '1v1 Bot Maçı'
            : payload.practiceType === 'BOT_2V2'
              ? '2v2 Bot Maçı'
              : payload.practiceType === 'BOT_3V3'
                ? '3v3 Bot Maçı'
                : '5v5 Bot Maçı',
      hasPassword: false,
      maxPlayersPerTeam: maxPerTeam,
      stadiumSize,
      stadiumTheme: payload.stadiumTheme ?? 'street_cage',
      scoreLimit: isFree ? 0 : 3,
      timeLimitSec: isFree ? 0 : 180,
      mode: 'PRACTICE',
      practiceType: payload.practiceType,
    };

    const room = this.createRoomInstance(config, null);
    room.hostId = player.playerKey;

    const humanSlot: InternalSlot = {
      id: player.playerKey,
      socketId: player.socketId,
      userId: player.userId,
      username: player.username,
      clubTag: player.club?.tag ?? null,
      club: player.club,
      avatarColor: player.avatarColor,
      jerseyNumber: player.jerseyNumber,
      kickEffect: player.kickEffect,
      goalCelebration: player.goalCelebration,
      championStreak: player.championStreak,
      mmr: player.mmr,
      isGuest: player.isGuest,
      isBot: false,
      isHost: true,
      team: 'RED',
      connected: true,
    };
    room.slots.set(humanSlot.id, humanSlot);
    this.syncSlotToEngine(room, humanSlot);

    if (payload.practiceType === 'BOT_1V1') {
      this.spawnRealisticBot(room, 'BLUE', 9);
    } else if (payload.practiceType === 'BOT_2V2') {
      this.spawnRealisticBot(room, 'RED', 1);
      this.spawnRealisticBot(room, 'BLUE', 9);
      this.spawnRealisticBot(room, 'BLUE', 4);
    } else if (payload.practiceType === 'BOT_3V3') {
      this.spawnRealisticBot(room, 'RED', 8);
      this.spawnRealisticBot(room, 'RED', 1);
      this.spawnRealisticBot(room, 'BLUE', 9);
      this.spawnRealisticBot(room, 'BLUE', 7);
      this.spawnRealisticBot(room, 'BLUE', 1);
    } else if (payload.practiceType === 'BOT_5V5') {
      this.spawnRealisticBot(room, 'RED', 7);
      this.spawnRealisticBot(room, 'RED', 11);
      this.spawnRealisticBot(room, 'RED', 4);
      this.spawnRealisticBot(room, 'RED', 1);
      this.spawnRealisticBot(room, 'BLUE', 9);
      this.spawnRealisticBot(room, 'BLUE', 8);
      this.spawnRealisticBot(room, 'BLUE', 10);
      this.spawnRealisticBot(room, 'BLUE', 5);
      this.spawnRealisticBot(room, 'BLUE', 1);
    }

    this.bindSocketToRoom(player, room.id, humanSlot.id);
    this.startRoomMatch(room);
    this.emitRoomState(room);

    return { ok: true, room: this.serializeRoomState(room) };
  }

  public createOnlineTournamentMatch(params: {
    tournamentId: string;
    tournamentName: string;
    matchId: string;
    roundLabel: string;
    stadiumTheme: StadiumThemeId;
    stadiumSize?: StadiumSize;
    maxPlayersPerTeam?: 1 | 2 | 3 | 5;
    scoreLimit: number;
    timeLimitSec: number;
    redPlayers: ConnectedPlayerIdentity[];
    bluePlayers: ConnectedPlayerIdentity[];
    redLabel?: string;
    blueLabel?: string;
    redClub?: ClubBadge | null;
    blueClub?: ClubBadge | null;
  }): RoomState {
    for (const p of [...params.redPlayers, ...params.bluePlayers]) {
      this.leaveCurrentRoom(p.socketId);
    }

    const maxPerTeam: 1 | 2 | 3 | 5 =
      params.maxPlayersPerTeam ?? (Math.max(params.redPlayers.length, params.bluePlayers.length) > 1 ? 3 : 1);
    const stadiumSize: StadiumSize =
      params.stadiumSize ?? (maxPerTeam >= 3 ? 'big' : 'classic');

    const config: RoomConfig = {
      name: `${params.tournamentName} — ${params.roundLabel}`,
      hasPassword: false,
      maxPlayersPerTeam: maxPerTeam,
      stadiumSize,
      stadiumTheme: params.stadiumTheme,
      scoreLimit: params.scoreLimit,
      timeLimitSec: params.timeLimitSec,
      mode: 'TOURNAMENT',
      tournamentId: params.tournamentId,
      tournamentMatchId: params.matchId,
      tournamentRoundLabel: params.roundLabel,
      redClub: params.redClub ?? null,
      blueClub: params.blueClub ?? null,
    };

    const room = this.createRoomInstance(config, null);

    const registerOne = (p: ConnectedPlayerIdentity, team: Team) => {
      const slot: InternalSlot = {
        id: p.playerKey,
        socketId: p.socketId,
        userId: p.userId,
        username: p.username,
        clubTag: p.club?.tag ?? null,
        club: p.club,
        avatarColor: p.avatarColor,
        jerseyNumber: p.jerseyNumber,
        kickEffect: p.kickEffect,
        goalCelebration: p.goalCelebration,
        championStreak: p.championStreak,
        mmr: p.mmr,
        rankIndex: p.rankIndex,
        isGuest: false,
        isBot: false,
        isHost: false,
        team,
        connected: true,
      };
      room.slots.set(slot.id, slot);
      this.syncSlotToEngine(room, slot);
      this.bindSocketToRoom(p, room.id, slot.id);
    };

    for (const rp of params.redPlayers) registerOne(rp, 'RED');
    for (const bp of params.bluePlayers) registerOne(bp, 'BLUE');

    this.startRoomMatch(room);
    this.emitRoomState(room);
    this.broadcastRoomList();
    const rName = params.redLabel || params.redPlayers.map((p) => p.username).join(', ');
    const bName = params.blueLabel || params.bluePlayers.map((p) => p.username).join(', ');
    this.sendSystemChat(room.id, `${params.roundLabel}: ${rName} vs ${bName}`);

    return this.serializeRoomState(room);
  }

  public rejoinTournamentPlayer(
    player: ConnectedPlayerIdentity,
    roomId: string,
    team: Team
  ): { ok: boolean; room?: RoomState; error?: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, error: 'Turnuva maç odası artık aktif değil.' };
    if (room.engine.phase === 'FINISHED') {
      return { ok: false, error: 'Bu turnuva maçı sona erdi.' };
    }

    const currentRef = this.socketToRoom.get(player.socketId);
    if (currentRef && currentRef.roomId !== roomId) {
      this.leaveCurrentRoom(player.socketId);
    }

    const existing = room.slots.get(player.playerKey);
    if (existing) {
      existing.socketId = player.socketId;
      existing.connected = true;
      existing.team = team;
      this.syncSlotToEngine(room, existing);
      this.bindSocketToRoom(player, room.id, existing.id);
    } else {
      const slot: InternalSlot = {
        id: player.playerKey,
        socketId: player.socketId,
        userId: player.userId,
        username: player.username,
        clubTag: player.club?.tag ?? null,
        club: player.club,
        avatarColor: player.avatarColor,
        jerseyNumber: player.jerseyNumber,
        kickEffect: player.kickEffect,
        goalCelebration: player.goalCelebration,
        championStreak: player.championStreak,
        mmr: player.mmr,
        rankIndex: player.rankIndex,
        isGuest: false,
        isBot: false,
        isHost: false,
        team,
        connected: true,
      };
      room.slots.set(slot.id, slot);
      this.syncSlotToEngine(room, slot);
      this.bindSocketToRoom(player, room.id, slot.id);
    }

    this.emitRoomState(room);
    return { ok: true, room: this.serializeRoomState(room) };
  }

  public createRankedRoom(
    mode: RankedMode,
    redPlayers: ConnectedPlayerIdentity[],
    bluePlayers: ConnectedPlayerIdentity[]
  ): RoomState {
    for (const p of [...redPlayers, ...bluePlayers]) {
      this.leaveCurrentRoom(p.socketId);
    }

    const maxPerTeam: 3 | 5 = mode === 'RANKED_3V3' ? 3 : 5;
    const stadiumSize: StadiumSize = mode === 'RANKED_3V3' ? 'big' : 'stadium';
    const modeTitle = mode === 'RANKED_3V3' ? 'Dereceli 3v3' : 'Dereceli 5v5';

    const config: RoomConfig = {
      name: modeTitle,
      hasPassword: false,
      maxPlayersPerTeam: maxPerTeam,
      stadiumSize,
      stadiumTheme: 'street_cage',
      scoreLimit: mode === 'RANKED_5V5' ? 5 : 3,
      timeLimitSec: mode === 'RANKED_5V5' ? 240 : 180,
      mode,
    };

    const room = this.createRoomInstance(config, null);

    const registerTeam = (list: ConnectedPlayerIdentity[], team: Team) => {
      for (const p of list) {
        const slot: InternalSlot = {
          id: p.playerKey,
          socketId: p.socketId,
          userId: p.userId,
          username: p.username,
          clubTag: p.club?.tag ?? null,
          club: p.club,
          avatarColor: p.avatarColor,
          jerseyNumber: p.jerseyNumber,
          kickEffect: p.kickEffect,
          goalCelebration: p.goalCelebration,
          championStreak: p.championStreak,
          mmr: p.mmr,
          isGuest: false,
          isBot: false,
          isHost: false,
          team,
          connected: true,
        };
        room.slots.set(slot.id, slot);
        this.syncSlotToEngine(room, slot);
        this.bindSocketToRoom(p, room.id, slot.id);
      }
    };

    registerTeam(redPlayers, 'RED');
    registerTeam(bluePlayers, 'BLUE');

    this.startRoomMatch(room);
    const state = this.serializeRoomState(room);

    for (const p of [...redPlayers, ...bluePlayers]) {
      this.io.to(p.socketId).emit('queue:matched', state);
    }
    this.emitRoomState(room);
    this.broadcastRoomList();
    this.sendSystemChat(room.id, `${modeTitle} başladı!`);

    return state;
  }

  public joinRoom(
    player: ConnectedPlayerIdentity,
    roomIdOrCode: string,
    password?: string
  ): { ok: boolean; room?: RoomState; error?: string } {
    const query = roomIdOrCode.trim().toUpperCase();
    let target: GameRoom | undefined = this.rooms.get(roomIdOrCode);
    if (!target) {
      for (const r of this.rooms.values()) {
        if (r.code === query) {
          target = r;
          break;
        }
      }
    }

    if (!target) {
      return { ok: false, error: 'Oda bulunamadı.' };
    }

    if (
      target.bannedKeys.has(player.playerKey) ||
      (player.userId && target.bannedKeys.has(player.userId))
    ) {
      return { ok: false, error: 'Oda kurucusu tarafından bu odadan yasaklandınız.' };
    }
    if (target.config.mode === 'PRACTICE') {
      return { ok: false, error: 'Pratik odasına başka oyuncular katılamaz.' };
    }
    if (target.password && target.password !== (password ?? '').trim()) {
      return { ok: false, error: 'Oda şifresi hatalı.' };
    }

    this.leaveCurrentRoom(player.socketId);

    // Choose initial team slot
    let initialTeam: SlotTeam = 'SPECTATOR';
    const isLockedMode =
      target.config.mode === 'RANKED_1V1' ||
      target.config.mode === 'RANKED_2V2' ||
      target.config.mode === 'RANKED_3V3' ||
      target.config.mode === 'RANKED_5V5' ||
      target.config.mode === 'TOURNAMENT';
    const isCvc = target.config.mode === 'CVC';
    const eligibility = this.checkSkillTierEligibility(player, target.config.skillTier);

    if (!isLockedMode && !eligibility.ok) {
      // Ineligible players can still enter to spectate, never onto the field!
      initialTeam = 'SPECTATOR';
    } else if (!isLockedMode && target.config.autoPlay) {
      // Live drop-in for Auto-Play Public Rooms (works even mid-match & replaces bots seamlessly!)
      const redHumans = this.countTeamHumans(target, 'RED');
      const blueHumans = this.countTeamHumans(target, 'BLUE');
      if (redHumans <= blueHumans && redHumans < target.config.maxPlayersPerTeam) {
        initialTeam = 'RED';
      } else if (blueHumans < target.config.maxPlayersPerTeam) {
        initialTeam = 'BLUE';
      } else {
        initialTeam = 'SPECTATOR';
      }

      if (initialTeam !== 'SPECTATOR') {
        // Evict one bot on that team if team already at capacity
        if (this.countTeam(target, initialTeam) >= target.config.maxPlayersPerTeam) {
          this.removeOneBotFromTeam(target, initialTeam);
        }
      }
    } else if (!isLockedMode && target.engine.phase === 'WAITING') {
      const redCount = this.countTeam(target, 'RED');
      const blueCount = this.countTeam(target, 'BLUE');

      if (isCvc) {
        if (player.club && target.config.redClub && player.club.id === target.config.redClub.id && redCount < target.config.maxPlayersPerTeam) {
          initialTeam = 'RED';
        } else if (
          player.club &&
          target.config.redClub &&
          player.club.id !== target.config.redClub.id &&
          (!target.config.blueClub || target.config.blueClub.id === player.club.id) &&
          blueCount < target.config.maxPlayersPerTeam
        ) {
          target.config.blueClub = player.club;
          initialTeam = 'BLUE';
        }
      } else {
        // Custom rooms keep joining players in the center Spectators waiting area so Host can assign them!
        initialTeam = 'SPECTATOR';
      }
    }

    const slot: InternalSlot = {
      id: player.playerKey,
      socketId: player.socketId,
      userId: player.userId,
      username: player.username,
      clubTag: player.club?.tag ?? null,
      club: player.club,
      avatarColor: player.avatarColor,
      jerseyNumber: player.jerseyNumber,
      kickEffect: player.kickEffect,
      goalCelebration: player.goalCelebration,
      championStreak: player.championStreak,
      mmr: player.mmr,
      rankIndex: player.rankIndex,
      isGuest: player.isGuest,
      isBot: false,
      isHost: false,
      team: initialTeam,
      connected: true,
    };

    target.slots.set(slot.id, slot);
    if (initialTeam !== 'SPECTATOR') {
      this.syncSlotToEngine(target, slot);
    } else if (target.config.autoPlay && eligibility.ok) {
      target.spectatorQueue = target.spectatorQueue.filter((id) => id !== slot.id);
      target.spectatorQueue.push(slot.id);
    }

    this.bindSocketToRoom(player, target.id, slot.id);
    this.sendSystemChat(
      target.id,
      !eligibility.ok
        ? `${player.username} izleyici olarak katıldı (${eligibility.reason}).`
        : initialTeam === 'SPECTATOR' && target.config.autoPlay
          ? `${player.username} sıraya girdi (#${target.spectatorQueue.indexOf(slot.id) + 1}).`
          : `${player.username} odaya katıldı.`
    );

    if (target.config.autoPlay) {
      this.rebalanceAutoPlayRoom(target);
    }
    if (target.engine.phase === 'WAITING') {
      this.ensureWarmupLoop(target);
    }

    this.emitRoomState(target);
    this.broadcastRoomList();

    return { ok: true, room: this.serializeRoomState(target) };
  }

  public switchTeam(socketId: string, requestedTeam: SlotTeam, targetPlayerId?: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room) return;

    const isRanked =
      room.config.mode === 'RANKED_1V1' ||
      room.config.mode === 'RANKED_2V2' ||
      room.config.mode === 'RANKED_3V3' ||
      room.config.mode === 'RANKED_5V5';
    if (isRanked || room.config.mode === 'PRACTICE' || room.config.mode === 'TOURNAMENT') return;

    const actorSlot = room.slots.get(ref.slotId);
    if (!actorSlot) return;

    const isStaff = this.isRoomStaff(room, actorSlot.id);
    if (!isStaff && room.teamLocked) return;

    const slotIdToMove = targetPlayerId && isStaff ? targetPlayerId : actorSlot.id;
    const slot = room.slots.get(slotIdToMove);
    if (!slot) return;
    if (slot.isBot && !isStaff) return;

    if (requestedTeam !== 'SPECTATOR') {
      const eligibility = this.checkSkillTierEligibility(slot, room.config.skillTier);
      if (!eligibility.ok) {
        return;
      }
      const currentCount = this.countTeam(room, requestedTeam);
      if (slot.team !== requestedTeam && currentCount >= room.config.maxPlayersPerTeam) {
        return;
      }

      if (room.config.mode === 'CVC') {
        if (!slot.club) return;
        if (requestedTeam === 'RED') {
          if (room.config.redClub && room.config.redClub.id !== slot.club.id) return;
          room.config.redClub = slot.club;
        } else if (requestedTeam === 'BLUE') {
          if (room.config.redClub && room.config.redClub.id === slot.club.id) return;
          if (room.config.blueClub && room.config.blueClub.id !== slot.club.id) return;
          room.config.blueClub = slot.club;
        }
      }
    }

    slot.team = requestedTeam;
    if (requestedTeam === 'SPECTATOR') {
      room.engine.removePlayer(slot.id);
      if (room.config.autoPlay && this.checkSkillTierEligibility(slot, room.config.skillTier).ok) {
        room.spectatorQueue = room.spectatorQueue.filter((id) => id !== slot.id);
        room.spectatorQueue.push(slot.id);
      }
    } else {
      room.spectatorQueue = room.spectatorQueue.filter((id) => id !== slot.id);
      this.syncSlotToEngine(room, slot);
    }

    // Clear blueClub if BLUE team becomes empty in CvC
    if (room.config.mode === 'CVC' && this.countTeam(room, 'BLUE') === 0) {
      room.config.blueClub = null;
    }

    this.emitRoomState(room);
    this.broadcastRoomList();
  }

  public handleHostStartMatch(socketId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room) return;
    if (!this.isRoomStaff(room, ref.slotId)) return;

    if (room.config.mode === 'PRACTICE') {
      this.startRoomMatch(room);
      this.emitRoomState(room);
      return;
    }

    const redCount = this.countTeam(room, 'RED');
    const blueCount = this.countTeam(room, 'BLUE');
    if (redCount < 1 || blueCount < 1) {
      this.sendSystemChat(room.id, 'Maçı başlatmak için her iki takımda en az 1 oyuncu olmalıdır.');
      return;
    }

    if (room.config.mode === 'CVC') {
      if (!room.config.redClub || !room.config.blueClub || room.config.redClub.id === room.config.blueClub.id) {
        this.sendSystemChat(room.id, 'CvC maçı için iki farklı kulübün oyuncuları karşılıklı takımlarda olmalıdır.');
        return;
      }
    }

    this.startRoomMatch(room);
    this.emitRoomState(room);
    this.broadcastRoomList();
  }

  public handleHostStopMatch(socketId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !this.isRoomStaff(room, ref.slotId)) return;
    if (
      room.config.mode === 'RANKED_1V1' ||
      room.config.mode === 'RANKED_2V2' ||
      room.config.mode === 'RANKED_3V3' ||
      room.config.mode === 'RANKED_5V5' ||
      room.config.mode === 'TOURNAMENT'
    )
      return;

    room.paused = false;
    room.pausedBy = null;
    room.matchSerial++;
    this.stopRoomLoop(room);
    room.engine.stopMatch();
    room.matchFinishedHandled = false;
    this.ensureWarmupLoop(room);
    this.emitRoomState(room);
    if (!room.isP2PHosted) {
      this.io.to(room.id).emit('game:snapshot', room.engine.getSnapshot());
    }
    this.broadcastRoomList();
  }

  public handleHostTogglePause(socketId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !this.isRoomStaff(room, ref.slotId)) return;
    if (room.config.mode !== 'CUSTOM' && room.config.mode !== 'CVC') return;
    if (room.engine.phase === 'WAITING' || room.engine.phase === 'FINISHED') return;

    const actor = room.slots.get(ref.slotId);
    room.paused = !room.paused;
    room.pausedBy = room.paused ? actor?.username ?? 'Kurucu' : null;
    this.sendSystemChat(
      room.id,
      room.paused
        ? `Maç ${room.pausedBy} tarafından duraklatıldı.`
        : `Maç ${actor?.username ?? 'Kurucu'} tarafından devam ettirildi.`
    );
    this.emitRoomState(room);
  }

  public handleHostRestartMatch(socketId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !this.isRoomStaff(room, ref.slotId)) return;
    if (room.config.mode !== 'CUSTOM' && room.config.mode !== 'CVC') return;
    if (this.countTeam(room, 'RED') === 0 || this.countTeam(room, 'BLUE') === 0) return;

    room.paused = false;
    room.pausedBy = null;
    this.startRoomMatch(room);
    this.sendSystemChat(room.id, 'Maç kurucu tarafından yeniden başlatıldı.');
    this.emitRoomState(room);
    this.broadcastRoomList();
  }

  public handleHostToggleAdmin(socketId: string, targetPlayerId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || room.hostId !== ref.slotId) return;
    if (targetPlayerId === room.hostId) return;

    const target = room.slots.get(targetPlayerId);
    if (!target || target.isBot) return;

    if (room.adminIds.has(targetPlayerId)) {
      room.adminIds.delete(targetPlayerId);
      this.sendSystemChat(room.id, `${target.username} yardımcı kurucu (Admin) yetkisi alındı.`);
    } else {
      room.adminIds.add(targetPlayerId);
      this.sendSystemChat(room.id, `${target.username} yardımcı kurucu (Admin) yapıldı.`);
    }
    this.emitRoomState(room);
  }

  public handleHostBanPlayer(socketId: string, targetPlayerId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !this.isRoomStaff(room, ref.slotId)) return;
    if (targetPlayerId === ref.slotId || targetPlayerId === room.hostId) return;

    const targetSlot = room.slots.get(targetPlayerId);
    if (!targetSlot) return;

    if (targetSlot.isBot) {
      room.slots.delete(targetSlot.id);
      room.engine.removePlayer(targetSlot.id);
      this.emitRoomState(room);
      this.broadcastRoomList();
      return;
    }

    room.bannedKeys.add(targetSlot.id);
    if (targetSlot.userId) room.bannedKeys.add(targetSlot.userId);
    room.adminIds.delete(targetSlot.id);
    this.sendSystemChat(room.id, `${targetSlot.username} odadan yasaklandı.`);

    if (targetSlot.socketId) {
      this.io
        .to(targetSlot.socketId)
        .emit('room:kicked', 'Oda kurucusu tarafından bu odadan yasaklandınız.');
      this.leaveCurrentRoom(targetSlot.socketId);
    }
    this.emitRoomState(room);
  }

  public handleHostClearBans(socketId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !this.isRoomStaff(room, ref.slotId)) return;
    if (room.bannedKeys.size === 0) return;

    room.bannedKeys.clear();
    this.sendSystemChat(room.id, 'Oda yasak listesi temizlendi.');
    this.emitRoomState(room);
  }

  public updatePlayerPing(socketId: string, pingMs: number): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room) return;
    const slot = room.slots.get(ref.slotId);
    if (!slot) return;
    const safePing = Math.max(1, Math.min(999, Math.round(pingMs)));
    const prev = slot.pingMs ?? 0;
    slot.pingMs = safePing;
    // Refresh lobby ping badges cleanly without spamming during active play
    if (room.engine.phase === 'WAITING' && Math.abs(safePing - prev) >= 2) {
      this.emitRoomState(room);
    }
  }

  public handleHostKickPlayer(socketId: string, targetPlayerId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !this.isRoomStaff(room, ref.slotId)) return;
    if (targetPlayerId === ref.slotId || targetPlayerId === room.hostId) return;

    const targetSlot = room.slots.get(targetPlayerId);
    if (!targetSlot) return;

    if (targetSlot.isBot) {
      room.slots.delete(targetSlot.id);
      room.engine.removePlayer(targetSlot.id);
      this.emitRoomState(room);
      this.broadcastRoomList();
      return;
    }

    if (targetSlot.socketId) {
      this.io.to(targetSlot.socketId).emit('room:kicked', 'Oda kurucusu tarafından odadan çıkarıldınız.');
      this.leaveCurrentRoom(targetSlot.socketId);
    }
  }

  public handleHostAddBot(socketId: string, requestedTeam?: SlotTeam): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !this.isRoomStaff(room, ref.slotId)) return;
    if (room.config.mode !== 'CUSTOM') return;
    if (room.slots.size >= 16) return;

    const targetTeam: SlotTeam = requestedTeam ?? 'SPECTATOR';
    if (
      targetTeam !== 'SPECTATOR' &&
      this.countTeam(room, targetTeam) >= room.config.maxPlayersPerTeam
    ) {
      this.spawnRealisticBot(room, 'SPECTATOR');
    } else {
      this.spawnRealisticBot(room, targetTeam);
    }
    this.emitRoomState(room);
    this.broadcastRoomList();
  }

  public handleHostRemoveBot(socketId: string, botId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !this.isRoomStaff(room, ref.slotId)) return;
    const slot = room.slots.get(botId);
    if (!slot || !slot.isBot) return;

    room.slots.delete(botId);
    room.engine.removePlayer(botId);
    this.emitRoomState(room);
    this.broadcastRoomList();
  }

  public handleHostAutoAssign(socketId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !this.isRoomStaff(room, ref.slotId)) return;
    if (room.config.mode !== 'CUSTOM' || room.engine.phase !== 'WAITING') return;

    const specs = Array.from(room.slots.values()).filter((s) => s.team === 'SPECTATOR');
    for (const s of specs) {
      const redCount = this.countTeam(room, 'RED');
      const blueCount = this.countTeam(room, 'BLUE');
      const maxP = room.config.maxPlayersPerTeam;
      if (redCount >= maxP && blueCount >= maxP) break;
      const dest: Team = redCount <= blueCount ? 'RED' : 'BLUE';
      s.team = dest;
      this.syncSlotToEngine(room, s);
    }

    this.emitRoomState(room);
    this.broadcastRoomList();
  }

  public handleHostShuffleTeams(socketId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !this.isRoomStaff(room, ref.slotId)) return;
    if (room.config.mode !== 'CUSTOM' || room.engine.phase !== 'WAITING') return;

    const all = Array.from(room.slots.values());
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }

    const maxP = room.config.maxPlayersPerTeam;
    let redCount = 0;
    let blueCount = 0;
    for (const s of all) {
      room.engine.removePlayer(s.id);
      if (redCount <= blueCount && redCount < maxP) {
        s.team = 'RED';
        redCount++;
        this.syncSlotToEngine(room, s);
      } else if (blueCount < maxP) {
        s.team = 'BLUE';
        blueCount++;
        this.syncSlotToEngine(room, s);
      } else {
        s.team = 'SPECTATOR';
      }
    }

    this.sendSystemChat(room.id, 'Takımlar rastgele karıştırıldı.');
    this.emitRoomState(room);
    this.broadcastRoomList();
  }

  public handleHostResetTeams(socketId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !this.isRoomStaff(room, ref.slotId)) return;
    if (room.config.mode !== 'CUSTOM' || room.engine.phase !== 'WAITING') return;

    for (const s of room.slots.values()) {
      s.team = 'SPECTATOR';
      room.engine.removePlayer(s.id);
    }

    this.emitRoomState(room);
    this.broadcastRoomList();
  }

  public handleHostToggleTeamLock(socketId: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !this.isRoomStaff(room, ref.slotId)) return;
    if (room.config.mode !== 'CUSTOM') return;

    room.teamLocked = !room.teamLocked;
    this.sendSystemChat(
      room.id,
      room.teamLocked
        ? 'Takım seçimi kilitlendi — yalnızca oda kurucusu oyuncuları taşıyabilir.'
        : 'Takım seçimi kilidi açıldı.'
    );
    this.emitRoomState(room);
  }

  public handleHostUpdateConfig(
    socketId: string,
    payload: Partial<
      Pick<RoomConfig, 'stadiumSize' | 'stadiumTheme' | 'scoreLimit' | 'timeLimitSec' | 'maxPlayersPerTeam'>
    >
  ): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !this.isRoomStaff(room, ref.slotId)) return;
    if (room.engine.phase !== 'WAITING') return;

    if (payload.stadiumSize) {
      room.config.stadiumSize = payload.stadiumSize;
      room.engine.setStadium(payload.stadiumSize);
    }
    if (payload.stadiumTheme) {
      room.config.stadiumTheme = payload.stadiumTheme as StadiumThemeId;
    }
    if (typeof payload.scoreLimit === 'number') {
      room.config.scoreLimit = Math.max(0, Math.min(20, payload.scoreLimit));
    }
    if (typeof payload.timeLimitSec === 'number') {
      room.config.timeLimitSec = Math.max(60, Math.min(900, payload.timeLimitSec));
    }
    if (payload.maxPlayersPerTeam) {
      room.config.maxPlayersPerTeam = payload.maxPlayersPerTeam;
    }

    room.engine.setRules(room.config.scoreLimit, room.config.timeLimitSec);
    this.emitRoomState(room);
    this.broadcastRoomList();
  }

  public handlePlayerInput(socketId: string, input: InputState): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room) return;
    room.engine.setPlayerInput(ref.slotId, input);
  }

  public handleChatSend(socketId: string, rawContent: string): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room) return;
    const slot = room.slots.get(ref.slotId);
    if (!slot) return;

    const content = rawContent.trim().slice(0, 220);
    if (!content) return;

    // Pro Host quick chat commands (!p, !rr, !clearbans)
    if (this.isRoomStaff(room, slot.id)) {
      const cmd = content.toLowerCase();
      if (cmd === '!p' || cmd === '!pause') {
        this.handleHostTogglePause(socketId);
        return;
      }
      if (cmd === '!rr' || cmd === '!restart') {
        this.handleHostRestartMatch(socketId);
        return;
      }
      if (cmd === '!clearbans') {
        this.handleHostClearBans(socketId);
        return;
      }
    }

    const msg: RoomChatMessage = {
      id: crypto.randomUUID(),
      roomId: room.id,
      senderId: slot.id,
      senderName: slot.username,
      clubTag: slot.clubTag,
      team: slot.team,
      content,
      timestamp: Date.now(),
    };

    this.io.to(room.id).emit('chat:message', msg);
  }

  /**
   * Sends a tactical quick-chat callout (keys 1-6) STRICTLY to teammates on the same team.
   * Opponents and spectators never receive the event over the network.
   */
  public handleQuickChat(socketId: string, quickId: QuickChatId): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room) return;
    const slot = room.slots.get(ref.slotId);
    if (!slot || (slot.team !== 'RED' && slot.team !== 'BLUE')) return;

    const spec = TEAM_QUICK_CHATS.find((q) => q.id === quickId);
    if (!spec) return;

    const now = Date.now();
    const prev = this.quickChatCooldown.get(slot.id) ?? 0;
    if (now - prev < 1200) return;
    this.quickChatCooldown.set(slot.id, now);

    const quickEv: TeamQuickChatEvent = {
      id: spec.id,
      playerId: slot.id,
      username: slot.username,
      team: slot.team,
      text: spec.text,
      timestamp: now,
    };

    const chatMsg: RoomChatMessage = {
      id: crypto.randomUUID(),
      roomId: room.id,
      senderId: slot.id,
      senderName: slot.username,
      clubTag: slot.clubTag,
      team: slot.team,
      isTeamOnly: true,
      content: spec.text,
      timestamp: now,
    };

    // Deliver ONLY to connected teammates on the exact same team!
    for (const member of room.slots.values()) {
      if (member.team !== slot.team || !member.socketId || member.isBot) continue;
      const targetSock = this.io.sockets.sockets.get(member.socketId);
      if (targetSock) {
        targetSock.emit('game:quickChat', quickEv);
        targetSock.emit('chat:message', chatMsg);
      }
    }
  }

  public leaveCurrentRoom(socketId: string, isDisconnect = false): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;

    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(ref.roomId);
    if (!room) return;

    const sock = this.io.sockets.sockets.get(socketId);
    sock?.leave(room.id);

    const slot = room.slots.get(ref.slotId);
    if (!slot) return;

    const isCompetitiveActive =
      (room.config.mode === 'RANKED_1V1' ||
        room.config.mode === 'RANKED_2V2' ||
        room.config.mode === 'RANKED_3V3' ||
        room.config.mode === 'RANKED_5V5' ||
        room.config.mode === 'TOURNAMENT') &&
      room.engine.phase !== 'WAITING' &&
      room.engine.phase !== 'FINISHED';

    if (isDisconnect && isCompetitiveActive && slot.team !== 'SPECTATOR' && slot.userId) {
      // Grace period with temporary bot takeover in Ranked
      slot.connected = false;
      slot.socketId = null;
      slot.isBot = true;
      slot.originalHumanName = slot.username;
      slot.username = `${slot.originalHumanName} (Bot)`;

      const simP = room.engine.players.get(slot.id);
      if (simP) {
        simP.isBot = true;
        simP.username = slot.username;
      }

      this.sendSystemChat(
        room.id,
        `${slot.originalHumanName} bağlantısı koptu. ${PHYSICS.RECONNECT_GRACE_SEC} sn içinde dönmezse hükmen mağlup sayılacak (geçici bot devraldı).`
      );
      this.emitRoomState(room);

      slot.disconnectTimer = setTimeout(() => {
        if (!room.slots.has(slot.id) || slot.connected) return;
        if (room.engine.phase === 'FINISHED') return;

        // If 1v1 or entire team disconnected -> forfeit!
        const teammatesConnected = Array.from(room.slots.values()).some(
          (s) => s.team === slot.team && s.connected && !s.isBot
        );
        if (!teammatesConnected) {
          const winner: Team = slot.team === 'RED' ? 'BLUE' : 'RED';
          this.sendSystemChat(room.id, `${slot.originalHumanName ?? slot.username} dönmedi. Maç hükmen sona erdi.`);
          void this.finishMatch(room, winner, true);
        } else {
          this.sendSystemChat(room.id, `${slot.originalHumanName ?? slot.username} dönmedi. Bot maç sonuna kadar devam edecek.`);
        }
      }, PHYSICS.RECONNECT_GRACE_SEC * 1000);

      return;
    }

    // Immediate removal (voluntary leave or non-ranked disconnect)
    if (slot.disconnectTimer) {
      clearTimeout(slot.disconnectTimer);
    }
    if (slot.userId) {
      this.userToActiveRoom.delete(slot.userId);
      presence.setInMatch(slot.userId, false);
    }

    room.slots.delete(slot.id);
    room.engine.removePlayer(slot.id);
    room.spectatorQueue = room.spectatorQueue.filter((id) => id !== slot.id);

    // If voluntary leave during active Ranked match, check forfeit
    if (!isDisconnect && isCompetitiveActive && slot.team !== 'SPECTATOR') {
      const teammatesLeft = Array.from(room.slots.values()).some(
        (s) => s.team === slot.team && !s.isBot
      );
      if (!teammatesLeft) {
        const winner: Team = slot.team === 'RED' ? 'BLUE' : 'RED';
        this.sendSystemChat(room.id, `${slot.username} maçtan ayrıldı. Hükmen galibiyet!`);
        void this.finishMatch(room, winner, true, slot);
      }
    }

    const remainingHumans = Array.from(room.slots.values()).filter((s) => !s.isBot && s.connected);
    if (remainingHumans.length === 0) {
      if (room.config.isOfficial) {
        this.resetOfficialRoomIdle(room);
      } else {
        this.destroyRoom(room.id);
      }
      return;
    }

    // Reassign host if needed (prefer Co-Host Admin first, then longest-standing human)
    if (room.hostId === slot.id && !room.config.isOfficial) {
      const nextHost =
        remainingHumans.find((h) => room.adminIds.has(h.id)) ?? remainingHumans[0];
      room.hostId = nextHost.id;
      room.adminIds.delete(nextHost.id);
      nextHost.isHost = true;
      this.sendSystemChat(room.id, `Yeni oda kurucusu: ${nextHost.username}`);
    }

    this.sendSystemChat(room.id, `${slot.username} odadan ayrıldı.`);

    if (room.config.autoPlay) {
      // Handle leaver during active Captain Pick phase
      if (room.pickPhase) {
        room.pickPhase.candidates = room.pickPhase.candidates.filter((c) => c.id !== slot.id);
        if (room.pickPhase.captainId === slot.id) {
          const nextCaptain = Array.from(room.slots.values()).find(
            (s) => s.team === room.pickPhase!.pickingTeam && !s.isBot
          );
          if (nextCaptain) {
            room.pickPhase.captainId = nextCaptain.id;
            room.pickPhase.captainName = nextCaptain.username;
            this.sendSystemChat(room.id, `Seçim kaptanlığı ${nextCaptain.username}'e geçti.`);
          } else {
            this.completePickPhaseAuto(room);
            return;
          }
        }
        if (
          room.pickPhase &&
          room.pickPhase.candidates.length <= room.pickPhase.picksRemaining
        ) {
          this.completePickPhaseAuto(room);
          return;
        }
      } else {
        // Promote eligible waiting spectator into vacated team if any
        if (slot.team !== 'SPECTATOR' && room.spectatorQueue.length > 0) {
          const nextSpecId = room.spectatorQueue.shift();
          const nextSpec = nextSpecId ? room.slots.get(nextSpecId) : undefined;
          if (
            nextSpec &&
            !nextSpec.isBot &&
            this.checkSkillTierEligibility(nextSpec, room.config.skillTier).ok
          ) {
            nextSpec.team = slot.team;
            this.syncSlotToEngine(room, nextSpec);
            this.sendSystemChat(room.id, `${nextSpec.username} sıradan sahaya girdi!`);
          }
        }
        this.rebalanceAutoPlayRoom(room);
      }
    }

    this.emitRoomState(room);
    this.broadcastRoomList();
  }

  private createRoomInstance(config: RoomConfig, password: string | null): GameRoom {
    const id = crypto.randomUUID();
    const code = generateRoomCode();
    const isFreePractice = config.mode === 'PRACTICE' && config.practiceType === 'FREE';

    const room: GameRoom = {
      id,
      code,
      password,
      config,
      hostId: null,
      adminIds: new Set(),
      bannedKeys: new Set(),
      paused: false,
      pausedBy: null,
      isP2PHosted: config.mode === 'CUSTOM' && !config.isOfficial,
      matchSerial: 0,
      slots: new Map(),
      engine: null as unknown as PhysicsEngine,
      interval: null,
      tickCounter: 0,
      matchFinishedHandled: false,
      afkWarned: new Set(),
      afkUserIds: new Set(),
      spectatorQueue: [],
      teamLocked: false,
      winStreak: 0,
      winStreakTeam: null,
      pickPhase: null,
      lastMatchStats: new Map(),
    };

    room.engine = new PhysicsEngine(
      config.stadiumSize,
      config.scoreLimit,
      config.timeLimitSec,
      isFreePractice,
      {
        onSound: (sound: SoundEffectType) => {
          this.io.to(room.id).emit('game:sound', sound);
        },
        onGoal: (info) => {
          const assistText = info.assistName ? ` (Asist: ${info.assistName})` : '';
          const text = info.isOwnGoal
            ? `Kendi kalesine gol! (${info.scorerName})`
            : `${info.isGoldenGoal ? 'ALTIN GOL! ' : 'GOL! '}${info.scorerName}${assistText}`;
          this.sendSystemChat(room.id, text);
          if (room.config.mode !== 'PRACTICE') {
            this.broadcastRoomList();
          }
        },
        onMatchEnd: (winner: Team) => {
          void this.finishMatch(room, winner, false);
        },
      }
    );

    this.rooms.set(id, room);
    return room;
  }

  private startRoomMatch(room: GameRoom): void {
    this.stopRoomLoop(room);
    room.matchFinishedHandled = false;
    room.matchSerial++;
    room.engine.setStadium(room.config.stadiumSize);
    room.engine.setRules(room.config.scoreLimit, room.config.timeLimitSec);

    // Ensure all non-spectator slots exist in engine
    for (const slot of room.slots.values()) {
      if (slot.team !== 'SPECTATOR') {
        this.syncSlotToEngine(room, slot);
      }
    }

    room.engine.startMatch();
    room.tickCounter = 0;
    room.afkWarned.clear();
    room.afkUserIds.clear();

    // True WebRTC P2P Host rooms run 120 Hz physics in the Host's Web Worker — zero server tick load!
    if (!room.isP2PHosted) {
      this.startRoomLoop(room);
      this.io.to(room.id).emit('game:snapshot', room.engine.getSnapshot());
    }
  }

  private ensureWarmupLoop(room: GameRoom): void {
    if (room.engine.phase !== 'WAITING') return;
    if (room.isP2PHosted) {
      room.engine.warmupActive = true;
      return;
    }
    const hasHuman = Array.from(room.slots.values()).some((s) => !s.isBot && s.connected);
    if (!hasHuman) return;

    room.engine.warmupActive = true;
    for (const slot of room.slots.values()) {
      if (slot.team !== 'SPECTATOR') {
        this.syncSlotToEngine(room, slot);
      }
    }
    if (!room.interval) {
      this.startRoomLoop(room);
    }
    this.io.to(room.id).emit('game:snapshot', room.engine.getSnapshot());
  }

  public forwardP2PSignal(
    socketId: string,
    targetPlayerId: string,
    kind: 'ready' | 'offer' | 'answer' | 'ice',
    data: unknown
  ): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !room.isP2PHosted) return;
    const targetSlot = room.slots.get(targetPlayerId);
    if (!targetSlot?.socketId) return;
    this.io.to(targetSlot.socketId).emit('p2p:signal', {
      fromPlayerId: ref.slotId,
      kind,
      data,
    });
  }

  public forwardP2PRelay(
    socketId: string,
    targetPlayerId: string,
    channel: 'fast' | 'reliable',
    data: unknown
  ): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !room.isP2PHosted) return;
    const targetSlot = room.slots.get(targetPlayerId);
    if (!targetSlot?.socketId) return;
    if (channel === 'fast') {
      this.io.volatile.to(targetSlot.socketId).emit('p2p:relay', {
        fromPlayerId: ref.slotId,
        channel,
        data,
      });
    } else {
      this.io.to(targetSlot.socketId).emit('p2p:relay', {
        fromPlayerId: ref.slotId,
        channel,
        data,
      });
    }
  }

  public handleP2PMatchEvent(
    socketId: string,
    payload: {
      type: 'goal' | 'ended';
      redScore: number;
      blueScore: number;
      timeRemainingSec: number;
      isOvertime: boolean;
      goal?: {
        scoringTeam: Team;
        scorerName: string;
        assistName: string | null;
        isOwnGoal: boolean;
        isGoldenGoal: boolean;
      };
      winnerTeam?: Team;
      summary?: MatchEndSummary;
    }
  ): void {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    if (!room || !room.isP2PHosted || room.hostId !== ref.slotId) return;

    room.engine.redScore = payload.redScore;
    room.engine.blueScore = payload.blueScore;
    room.engine.timeRemainingSec = payload.timeRemainingSec;
    room.engine.isOvertime = payload.isOvertime;

    if (payload.type === 'goal' && payload.goal) {
      const info = payload.goal;
      const assistText = info.assistName ? ` (Asist: ${info.assistName})` : '';
      const text = info.isOwnGoal
        ? `Kendi kalesine gol! (${info.scorerName})`
        : `${info.isGoldenGoal ? 'ALTIN GOL! ' : 'GOL! '}${info.scorerName}${assistText}`;
      this.sendSystemChat(room.id, text);
      this.broadcastRoomList();
    } else if (payload.type === 'ended') {
      room.engine.phase = 'FINISHED';
      room.paused = false;
      room.pausedBy = null;
      if (payload.summary) {
        this.io.to(room.id).emit('game:ended', payload.summary);
      }
      this.emitRoomState(room);
      this.broadcastRoomList();
    }
  }

  private startRoomLoop(room: GameRoom): void {
    this.stopRoomLoop(room);

    const isRankedMatch =
      room.config.mode === 'RANKED_3V3' || room.config.mode === 'RANKED_5V5';
    const afkCheckIntervalTicks = PHYSICS.TICK_RATE * 5;

    // High-precision fixed 120 Hz accumulator loop @ 4ms cadence (minimizes server jitter & keeps ms ultra-smooth!)
    // Runs on authoritative Node.js server: 100% immune to Host or Player Alt-Tab!
    const snapshotEvery = Math.max(1, Math.round(PHYSICS.TICK_RATE / PHYSICS.SNAPSHOT_RATE));
    let lastTime = performance.now();
    let accumulator = 0;

    room.interval = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(80, now - lastTime);
      lastTime = now;

      if (room.paused) {
        return;
      }

      accumulator += dt;

      let shouldEmit = false;
      while (accumulator >= PHYSICS.TICK_MS) {
        room.engine.step();
        room.tickCounter++;
        accumulator -= PHYSICS.TICK_MS;
        if (room.tickCounter % snapshotEvery === 0) {
          shouldEmit = true;
        }
        if (isRankedMatch && room.tickCounter % afkCheckIntervalTicks === 0) {
          this.checkRankedAfk(room);
        }
      }

      if (shouldEmit) {
        // Use volatile emit for real-time snapshots so stale frames are never queued on slow links
        this.io.volatile.to(room.id).emit('game:snapshot', room.engine.getSnapshot());
      }
    }, 4);
  }

  private stopRoomLoop(room: GameRoom): void {
    if (room.interval) {
      clearInterval(room.interval);
      room.interval = null;
    }
  }

  private async finishMatch(
    room: GameRoom,
    winnerTeam: Team,
    forfeited: boolean,
    leaverSlot?: InternalSlot
  ): Promise<void> {
    if (room.matchFinishedHandled) return;
    room.matchFinishedHandled = true;
    room.engine.phase = 'FINISHED';
    this.stopRoomLoop(room);

    // Clear active reconnect tracking for Ranked users
    for (const slot of room.slots.values()) {
      if (slot.disconnectTimer) {
        clearTimeout(slot.disconnectTimer);
        slot.disconnectTimer = undefined;
      }
      if (slot.userId) {
        this.userToActiveRoom.delete(slot.userId);
      }
    }

    const participants: ParticipantResultInput[] = [];
    const seenUsers = new Set<string>();

    for (const slot of room.slots.values()) {
      if (!slot.userId || slot.team === 'SPECTATOR') continue;
      if (seenUsers.has(slot.userId)) continue;
      seenUsers.add(slot.userId);
      const simP = room.engine.players.get(slot.id);
      participants.push({
        userId: slot.userId,
        username: slot.originalHumanName ?? slot.username,
        team: slot.team,
        goals: simP?.goals ?? 0,
        assists: simP?.assists ?? 0,
        saves: simP?.saves ?? 0,
        wasAfk: room.afkUserIds.has(slot.userId),
      });
    }

    if (leaverSlot && leaverSlot.userId && leaverSlot.team !== 'SPECTATOR' && !seenUsers.has(leaverSlot.userId)) {
      participants.push({
        userId: leaverSlot.userId,
        username: leaverSlot.originalHumanName ?? leaverSlot.username,
        team: leaverSlot.team,
        goals: 0,
        assists: 0,
        saves: 0,
        wasAfk: true,
      });
    }

    let summary: MatchEndSummary;
    let progressionNoticesByUser = new Map<string, import('@haxarena/shared').ProgressionUnlockNotice[]>();
    try {
      summary = await persistMatchResult({
        matchKey: `${room.id}:${room.engine.tick}`,
        mode: room.config.mode,
        stadiumSize: room.config.stadiumSize,
        redScore: room.engine.redScore,
        blueScore: room.engine.blueScore,
        winnerTeam,
        durationSec: room.engine.getElapsedSeconds(),
        isOvertime: room.engine.isOvertime,
        forfeited,
        tournamentId: room.config.tournamentId,
        tournamentMatchId: room.config.tournamentMatchId,
        tournamentRoundLabel: room.config.tournamentRoundLabel,
        redClubId: room.config.redClub?.id ?? null,
        blueClubId: room.config.blueClub?.id ?? null,
        participants,
      });

      if (room.config.mode !== 'PRACTICE' && participants.length > 0) {
        progressionNoticesByUser = await progressionService.recordMatchProgress({
          mode: room.config.mode,
          redScore: room.engine.redScore,
          blueScore: room.engine.blueScore,
          winnerTeam,
          isOvertime: room.engine.isOvertime,
          participants,
        });
      }
    } catch (err) {
      console.error('Match persist error:', err);
      summary = {
        winnerTeam,
        redScore: room.engine.redScore,
        blueScore: room.engine.blueScore,
        isOvertime: room.engine.isOvertime,
        mode: room.config.mode,
        forfeited,
        scoreboard: [],
        mmrChanges: [],
      };
    }

    // Build full post-match scoreboard for EVERY player (humans, guests & bots!)
    const mmrByUser = new Map(summary.mmrChanges.map((m) => [m.userId, m]));
    const rows: MatchPlayerStatRow[] = [];
    for (const slot of room.slots.values()) {
      if (slot.team === 'SPECTATOR') continue;
      const simP = room.engine.players.get(slot.id);
      const goals = simP?.goals ?? 0;
      const assists = simP?.assists ?? 0;
      const saves = simP?.saves ?? 0;
      const interceptions = simP?.interceptions ?? 0;
      const wonBonus = slot.team === winnerTeam ? 40 : 0;
      const totalPoints =
        goals * 100 + assists * 60 + saves * 50 + interceptions * 25 + wonBonus;
      const mmrEntry = slot.userId ? mmrByUser.get(slot.userId) : undefined;

      rows.push({
        id: slot.id,
        userId: slot.userId,
        username: slot.originalHumanName ?? slot.username,
        clubTag: slot.clubTag,
        jerseyNumber: slot.jerseyNumber,
        avatarColor: slot.avatarColor,
        team: slot.team,
        isBot: slot.isBot,
        goals,
        assists,
        saves,
        interceptions,
        totalPoints,
        isMvp: false,
        mmrAfter: mmrEntry?.mmrAfter,
        mmrDelta: mmrEntry?.delta,
        rankIndexAfter: mmrEntry?.rankIndexAfter,
        rankLabelAfter:
          typeof mmrEntry?.rankIndexAfter === 'number'
            ? getRankStep(mmrEntry.rankIndexAfter).label
            : undefined,
        rpAfter: mmrEntry?.rpAfter,
        rpDelta: mmrEntry?.rpDelta,
        promoted: mmrEntry?.promoted,
        demoted: mmrEntry?.demoted,
        shieldSaved: mmrEntry?.shieldSaved,
      });
    }

    rows.sort((a, b) => b.totalPoints - a.totalPoints || b.goals - a.goals);
    if (rows.length > 0 && rows[0].totalPoints > 0) {
      rows[0].isMvp = true;
    }
    summary.scoreboard = rows;

    // Cache last match stats for Captain Pick candidates
    room.lastMatchStats.clear();
    for (const r of rows) {
      room.lastMatchStats.set(r.id, {
        goals: r.goals,
        assists: r.assists,
        saves: r.saves,
        interceptions: r.interceptions,
        totalPoints: r.totalPoints,
      });
    }

    this.io.to(room.id).emit('game:snapshot', room.engine.getSnapshot());
    this.io.to(room.id).emit('game:ended', summary);
    this.emitRoomState(room);
    this.broadcastRoomList();

    if (
      room.config.mode === 'TOURNAMENT' &&
      room.config.tournamentId &&
      room.config.tournamentMatchId &&
      this.onTournamentMatchEnded
    ) {
      await this.onTournamentMatchEnded({
        tournamentId: room.config.tournamentId,
        matchId: room.config.tournamentMatchId,
        winnerTeam,
        redScore: room.engine.redScore,
        blueScore: room.engine.blueScore,
      });
    }

    // Push updated profiles & progression unlock notifications to connected registered players!
    for (const slot of room.slots.values()) {
      if (slot.userId && slot.socketId) {
        const notices = progressionNoticesByUser.get(slot.userId);
        if (notices && notices.length > 0) {
          this.io.to(slot.socketId).emit('progression:notify', notices);
        }
        const fullProfile = await buildFullUserProfile(slot.userId);
        if (fullProfile) {
          slot.mmr = fullProfile.mmr;
          slot.championStreak = fullProfile.championStreak;
          const simP = room.engine.players.get(slot.id);
          if (simP) simP.championStreak = fullProfile.championStreak;
          this.io.to(slot.socketId).emit('profile:updated', fullProfile);
        }
      }
    }

    // Auto-play Public Rooms: Winner Stays + Queue Rotation + 5s Auto-Start!
    if (room.config.autoPlay) {
      if (room.winStreakTeam === winnerTeam) {
        room.winStreak++;
      } else {
        room.winStreakTeam = winnerTeam;
        room.winStreak = 1;
      }

      const teamLabel = winnerTeam === 'RED' ? 'Kırmızı Takım' : 'Mavi Takım';
      const streakMsg = room.winStreak >= 2 ? ` (${room.winStreak} Maçlık Seri)` : '';
      this.sendSystemChat(
        room.id,
        `${teamLabel} kazandı${streakMsg} — 5 sn içinde yeni maç başlıyor.`
      );
      this.emitRoomState(room);
      this.broadcastRoomList();

      if (room.nextMatchTimer) clearTimeout(room.nextMatchTimer);
      room.nextMatchTimer = setTimeout(() => {
        room.nextMatchTimer = undefined;
        if (!this.rooms.has(room.id)) return;
        if (room.engine.phase !== 'FINISHED') return;
        this.rotateWinnerStaysAndStartNext(room, winnerTeam);
      }, 5000);
    } else if (room.config.mode === 'CUSTOM' || room.config.mode === 'CVC') {
      // For manual custom/CvC rooms, allow host to start a new match after 5 seconds by resetting to WAITING
      setTimeout(() => {
        if (!this.rooms.has(room.id)) return;
        if (room.engine.phase === 'FINISHED') {
          room.engine.stopMatch();
          room.matchFinishedHandled = false;
          this.ensureWarmupLoop(room);
          this.emitRoomState(room);
          this.broadcastRoomList();
        }
      }, 5000);
    }
  }

  private checkRankedAfk(room: GameRoom): void {
    const warnIds = room.engine.getInactiveHumanIds(35);
    for (const slotId of warnIds) {
      const slot = room.slots.get(slotId);
      if (!slot || !slot.userId || slot.isBot) continue;
      if (!room.afkWarned.has(slot.userId)) {
        room.afkWarned.add(slot.userId);
        this.sendSystemChat(
          room.id,
          `${slot.username} uzun süredir hareketsiz (AFK). Devam ederse dereceli ceza uygulanır.`
        );
      }
    }

    const penaltyIds = room.engine.getInactiveHumanIds(60);
    for (const slotId of penaltyIds) {
      const slot = room.slots.get(slotId);
      if (!slot || !slot.userId || slot.isBot) continue;
      if (!room.afkUserIds.has(slot.userId)) {
        room.afkUserIds.add(slot.userId);
        this.sendSystemChat(
          room.id,
          `${slot.username} AFK olarak işaretlendi (maç sonu puan cezası uygulanacak).`
        );
      }
    }
  }

  private checkSkillTierEligibility(
    player: { isGuest: boolean; rankIndex?: number; mmr: number },
    tier?: PublicSkillTier
  ): { ok: boolean; reason?: string } {
    if (!tier || tier === 'OPEN') return { ok: true };
    const spec = PUBLIC_SKILL_TIERS[tier];
    if (!spec) return { ok: true };

    if (player.isGuest) {
      if (!spec.allowGuests) {
        return { ok: false, reason: `${spec.label} için kayıtlı hesap gerekir` };
      }
      return { ok: true };
    }

    const rIdx =
      typeof player.rankIndex === 'number' ? player.rankIndex : getRankIndexFromMmr(player.mmr);
    if (rIdx < spec.minRankIndex || rIdx > spec.maxRankIndex) {
      return { ok: false, reason: `${spec.label}: ${spec.rangeLabel}` };
    }
    return { ok: true };
  }

  public handlePickPlayer(socketId: string, candidateId: string): { ok: boolean; error?: string } {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return { ok: false, error: 'Odada değilsin.' };
    const room = this.rooms.get(ref.roomId);
    if (!room || !room.pickPhase) return { ok: false, error: 'Aktif bir seçim yok.' };
    if (room.pickPhase.captainId !== ref.slotId) {
      return { ok: false, error: 'Şu an seçimi kaptan yapıyor.' };
    }

    const candidate = room.pickPhase.candidates.find((c) => c.id === candidateId);
    if (!candidate) return { ok: false, error: 'Geçersiz oyuncu seçimi.' };

    const candSlot = room.slots.get(candidate.id);
    if (!candSlot || candSlot.isBot) {
      return { ok: false, error: 'Oyuncu odadan ayrılmış.' };
    }

    // Move chosen candidate to picking team!
    candSlot.team = room.pickPhase.pickingTeam;
    room.spectatorQueue = room.spectatorQueue.filter((id) => id !== candSlot.id);
    this.syncSlotToEngine(room, candSlot);

    room.pickPhase.candidates = room.pickPhase.candidates.filter((c) => c.id !== candidate.id);
    room.pickPhase.picksRemaining = Math.max(0, room.pickPhase.picksRemaining - 1);

    this.sendSystemChat(
      room.id,
      `${room.pickPhase.captainName}, ${candSlot.username} oyuncusunu takımına seçti.`
    );

    if (room.pickPhase.picksRemaining === 0 || room.pickPhase.candidates.length === 0) {
      this.finishPickPhaseAndStart(room);
    } else {
      this.emitRoomState(room);
    }

    return { ok: true };
  }

  private completePickPhaseAuto(room: GameRoom): void {
    if (!room.pickPhase) return;
    if (room.pickTimer) {
      clearTimeout(room.pickTimer);
      room.pickTimer = undefined;
    }

    // Auto-pick remaining required players by highest match score (totalPoints desc)
    const sorted = [...room.pickPhase.candidates].sort((a, b) => b.totalPoints - a.totalPoints);
    let picksLeft = room.pickPhase.picksRemaining;
    const pickedNames: string[] = [];

    for (const c of sorted) {
      if (picksLeft <= 0) break;
      const s = room.slots.get(c.id);
      if (s && !s.isBot) {
        s.team = room.pickPhase.pickingTeam;
        room.spectatorQueue = room.spectatorQueue.filter((id) => id !== s.id);
        this.syncSlotToEngine(room, s);
        pickedNames.push(s.username);
        picksLeft--;
      }
      room.pickPhase.candidates = room.pickPhase.candidates.filter((x) => x.id !== c.id);
    }

    if (pickedNames.length > 0) {
      this.sendSystemChat(
        room.id,
        `⏱️ Süre doldu — en yüksek puanlı oyuncu otomatik seçildi: ${pickedNames.join(', ')}`
      );
    }

    this.finishPickPhaseAndStart(room);
  }

  private finishPickPhaseAndStart(room: GameRoom): void {
    if (room.pickTimer) {
      clearTimeout(room.pickTimer);
      room.pickTimer = undefined;
    }
    if (room.pickPhase) {
      // Unpicked losers go to the back of spectatorQueue for the next round!
      for (const unpicked of room.pickPhase.candidates) {
        const s = room.slots.get(unpicked.id);
        if (s && !s.isBot) {
          s.team = 'SPECTATOR';
          room.engine.removePlayer(s.id);
          room.spectatorQueue = room.spectatorQueue.filter((id) => id !== s.id);
          room.spectatorQueue.push(s.id);
        }
      }
      room.pickPhase = null;
    }

    if (room.config.fillWithBots) {
      this.syncBotsForTeam(room, 'RED');
      this.syncBotsForTeam(room, 'BLUE');
    }

    room.matchFinishedHandled = false;
    if (this.countTeam(room, 'RED') >= 1 && this.countTeam(room, 'BLUE') >= 1) {
      this.startRoomMatch(room);
    } else {
      room.engine.stopMatch();
      this.ensureWarmupLoop(room);
    }
    this.emitRoomState(room);
    this.broadcastRoomList();
  }

  private resetOfficialRoomIdle(room: GameRoom): void {
    this.stopRoomLoop(room);
    if (room.nextMatchTimer) {
      clearTimeout(room.nextMatchTimer);
      room.nextMatchTimer = undefined;
    }
    if (room.pickTimer) {
      clearTimeout(room.pickTimer);
      room.pickTimer = undefined;
    }
    room.pickPhase = null;
    for (const [id, slot] of Array.from(room.slots.entries())) {
      if (slot.disconnectTimer) clearTimeout(slot.disconnectTimer);
      room.slots.delete(id);
      room.engine.removePlayer(id);
    }
    room.spectatorQueue = [];
    room.winStreak = 0;
    room.winStreakTeam = null;
    room.matchFinishedHandled = false;
    room.engine.warmupActive = false;
    room.engine.stopMatch();
    this.broadcastRoomList();
  }

  private rebalanceAutoPlayRoom(room: GameRoom): void {
    const humans = Array.from(room.slots.values()).filter((s) => !s.isBot && s.connected);
    if (humans.length === 0) {
      if (room.config.isOfficial) {
        this.resetOfficialRoomIdle(room);
      }
      return;
    }

    if (room.config.fillWithBots) {
      this.syncBotsForTeam(room, 'RED');
      this.syncBotsForTeam(room, 'BLUE');
    }

    const redTotal = this.countTeam(room, 'RED');
    const blueTotal = this.countTeam(room, 'BLUE');

    if (room.engine.phase === 'WAITING') {
      if (redTotal >= 1 && blueTotal >= 1) {
        this.startRoomMatch(room);
        this.sendSystemChat(room.id, 'Maç otomatik başladı!');
      } else if (!room.config.fillWithBots) {
        this.sendSystemChat(
          room.id,
          'Rakip bekleniyor — 2. oyuncu katılınca maç otomatik başlayacak.'
        );
      }
    } else if (
      (room.engine.phase === 'KICKOFF' ||
        room.engine.phase === 'PLAYING' ||
        room.engine.phase === 'OVERTIME') &&
      !room.config.fillWithBots &&
      (redTotal === 0 || blueTotal === 0)
    ) {
      this.stopRoomLoop(room);
      room.engine.stopMatch();
      room.matchFinishedHandled = false;
      this.ensureWarmupLoop(room);
      this.sendSystemChat(room.id, 'Karşı takım boşaldı — yeni oyuncu bekleniyor.');
    }
  }

  private rotateWinnerStaysAndStartNext(room: GameRoom, winnerTeam: Team): void {
    const humans = Array.from(room.slots.values()).filter((s) => !s.isBot && s.connected);
    if (humans.length === 0) {
      if (room.config.isOfficial) this.resetOfficialRoomIdle(room);
      return;
    }

    const loserTeam: Team = winnerTeam === 'RED' ? 'BLUE' : 'RED';
    // Prune invalid / ineligible entries from spectator queue
    room.spectatorQueue = room.spectatorQueue.filter((id) => {
      const s = room.slots.get(id);
      return Boolean(
        s &&
          !s.isBot &&
          s.team === 'SPECTATOR' &&
          this.checkSkillTierEligibility(s, room.config.skillTier).ok
      );
    });

    // Winner Stays + Captain Pick Phase when spectators are waiting!
    if (room.spectatorQueue.length > 0) {
      const losingHumans = Array.from(room.slots.values()).filter(
        (s) => s.team === loserTeam && !s.isBot
      );

      // Clear bots on loserTeam before seating new challengers
      for (const s of Array.from(room.slots.values())) {
        if (s.team === loserTeam && s.isBot) {
          room.slots.delete(s.id);
          room.engine.removePlayer(s.id);
        }
      }

      // Move losing humans temporarily to SPECTATOR
      for (const lh of losingHumans) {
        lh.team = 'SPECTATOR';
        room.engine.removePlayer(lh.id);
      }

      // Seat waiting spectators onto loserTeam
      const maxPerTeam = room.config.maxPlayersPerTeam;
      const challengers: InternalSlot[] = [];
      while (challengers.length < maxPerTeam && room.spectatorQueue.length > 0) {
        const nextId = room.spectatorQueue.shift()!;
        const challenger = room.slots.get(nextId);
        if (challenger && !challenger.isBot) {
          challenger.team = loserTeam;
          this.syncSlotToEngine(room, challenger);
          challengers.push(challenger);
        }
      }

      const picksNeeded = maxPerTeam - challengers.length;

      // Case 1: Challengers entered AND need 1+ teammate AND there are MORE losers than slots needed -> 30s CAPTAIN PICK!
      if (challengers.length > 0 && picksNeeded > 0 && losingHumans.length > picksNeeded) {
        const captain = challengers[0];
        const candidates: PickCandidateDTO[] = losingHumans
          .map((lh) => {
            const st = room.lastMatchStats.get(lh.id);
            return {
              id: lh.id,
              username: lh.username,
              clubTag: lh.clubTag,
              avatarColor: lh.avatarColor,
              jerseyNumber: lh.jerseyNumber,
              mmr: lh.mmr,
              rankIndex: lh.rankIndex,
              goals: st?.goals ?? 0,
              assists: st?.assists ?? 0,
              saves: st?.saves ?? 0,
              interceptions: st?.interceptions ?? 0,
              totalPoints: st?.totalPoints ?? 0,
            };
          })
          .sort((a, b) => b.totalPoints - a.totalPoints || b.goals - a.goals);

        room.pickPhase = {
          captainId: captain.id,
          captainName: captain.username,
          pickingTeam: loserTeam,
          picksRemaining: picksNeeded,
          deadlineTimestamp: Date.now() + PICK_PHASE_DURATION_SEC * 1000,
          candidates,
        };

        this.sendSystemChat(
          room.id,
          `Kazanan sahada! ${captain.username}, kaybedenlerden ${picksNeeded} oyuncu seçiyor (${PICK_PHASE_DURATION_SEC} sn)...`
        );
        this.emitRoomState(room);
        this.broadcastRoomList();

        if (room.pickTimer) clearTimeout(room.pickTimer);
        room.pickTimer = setTimeout(() => {
          this.completePickPhaseAuto(room);
        }, PICK_PHASE_DURATION_SEC * 1000);
        return;
      }

      // Case 2: Challengers need teammates and losingHumans <= picksNeeded -> keep all losers to fill team!
      if (picksNeeded > 0 && losingHumans.length > 0) {
        const sortedLosers = [...losingHumans].sort(
          (a, b) =>
            (room.lastMatchStats.get(b.id)?.totalPoints ?? 0) -
            (room.lastMatchStats.get(a.id)?.totalPoints ?? 0)
        );
        for (const lh of sortedLosers.slice(0, picksNeeded)) {
          lh.team = loserTeam;
          this.syncSlotToEngine(room, lh);
        }
        for (const rest of sortedLosers.slice(picksNeeded)) {
          room.spectatorQueue.push(rest.id);
        }
      } else {
        // Case 3: Waiting spectators filled the entire team -> push all losers to back of queue
        for (const lh of losingHumans) {
          room.spectatorQueue.push(lh.id);
        }
      }

      this.sendSystemChat(room.id, 'Kazanan sahada kaldı! Sıradaki oyuncular oyuna girdi.');
    } else if (!room.config.fillWithBots) {
      // Balance human teams if uneven when no spectators are waiting
      const redH = Array.from(room.slots.values()).filter((s) => s.team === 'RED' && !s.isBot);
      const blueH = Array.from(room.slots.values()).filter((s) => s.team === 'BLUE' && !s.isBot);
      if (redH.length - blueH.length >= 2) {
        const move = redH[redH.length - 1];
        move.team = 'BLUE';
        this.syncSlotToEngine(room, move);
      } else if (blueH.length - redH.length >= 2) {
        const move = blueH[blueH.length - 1];
        move.team = 'RED';
        this.syncSlotToEngine(room, move);
      }
    }

    if (room.config.fillWithBots) {
      this.syncBotsForTeam(room, 'RED');
      this.syncBotsForTeam(room, 'BLUE');
    }

    room.matchFinishedHandled = false;
    if (this.countTeam(room, 'RED') >= 1 && this.countTeam(room, 'BLUE') >= 1) {
      this.startRoomMatch(room);
    } else {
      room.engine.stopMatch();
      this.ensureWarmupLoop(room);
    }
    this.emitRoomState(room);
    this.broadcastRoomList();
  }

  private syncBotsForTeam(room: GameRoom, team: Team): void {
    const maxPerTeam = room.config.maxPlayersPerTeam;
    const teamSlots = Array.from(room.slots.values()).filter((s) => s.team === team);
    const bots = teamSlots.filter((s) => s.isBot);

    // Trim excess bots if team somehow exceeded maxPerTeam
    let currentTotal = teamSlots.length;
    while (currentTotal > maxPerTeam && bots.length > 0) {
      const b = bots.pop()!;
      room.slots.delete(b.id);
      room.engine.removePlayer(b.id);
      currentTotal--;
    }

    const preferredNums = [1, 4, 9, 7, 11];
    let idx = 0;
    while (currentTotal < maxPerTeam) {
      this.spawnRealisticBot(room, team, preferredNums[idx % preferredNums.length]);
      idx++;
      currentTotal++;
    }
  }

  private spawnRealisticBot(room: GameRoom, team: SlotTeam, preferredNum?: number): void {
    const usedNames = new Set(Array.from(room.slots.values()).map((s) => s.username.toLowerCase()));
    const available = REALISTIC_BOT_NICKS.filter((n) => !usedNames.has(n.toLowerCase()));
    const baseNick =
      available.length > 0
        ? available[Math.floor(Math.random() * available.length)]
        : `${REALISTIC_BOT_NICKS[Math.floor(Math.random() * REALISTIC_BOT_NICKS.length)]}${Math.floor(10 + Math.random() * 89)}`;

    const color = BOT_AVATAR_COLORS[Math.floor(Math.random() * BOT_AVATAR_COLORS.length)];
    const jerseyNum = preferredNum ?? Math.floor(1 + Math.random() * 98);
    this.addBotToRoom(room, team, baseNick, color, jerseyNum);
  }

  private removeOneBotFromTeam(room: GameRoom, team: Team): void {
    // Prefer evicting non-goalie bots first so goalie stays until team is full of humans!
    const teamBots = Array.from(room.slots.values()).filter((s) => s.team === team && s.isBot);
    if (teamBots.length === 0) return;
    const victim =
      teamBots.find((b) => !b.username.toLowerCase().includes('kaleci')) ?? teamBots[0];
    room.slots.delete(victim.id);
    room.engine.removePlayer(victim.id);
  }

  private countTeamHumans(room: GameRoom, team: Team): number {
    let n = 0;
    for (const s of room.slots.values()) {
      if (s.team === team && !s.isBot) n++;
    }
    return n;
  }

  private destroyRoom(roomId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    this.stopRoomLoop(room);
    if (room.nextMatchTimer) clearTimeout(room.nextMatchTimer);
    if (room.pickTimer) clearTimeout(room.pickTimer);
    for (const slot of room.slots.values()) {
      if (slot.disconnectTimer) clearTimeout(slot.disconnectTimer);
      if (slot.userId) this.userToActiveRoom.delete(slot.userId);
    }
    this.rooms.delete(roomId);
    this.broadcastRoomList();
  }

  private addBotToRoom(
    room: GameRoom,
    team: SlotTeam,
    name: string,
    color: string,
    jerseyNumber = 9
  ): void {
    const botId = `bot_${crypto.randomBytes(4).toString('hex')}`;
    const slot: InternalSlot = {
      id: botId,
      socketId: null,
      userId: null,
      username: name,
      clubTag: null,
      club: null,
      avatarColor: color,
      jerseyNumber,
      kickEffect: 'classic',
      goalCelebration: 'confetti',
      championStreak: 0,
      mmr: 1000,
      isGuest: false,
      isBot: true,
      isHost: false,
      team,
      connected: true,
    };
    room.slots.set(botId, slot);
    if (team !== 'SPECTATOR') {
      this.syncSlotToEngine(room, slot);
    }
  }

  private syncSlotToEngine(room: GameRoom, slot: InternalSlot): void {
    if (slot.team === 'SPECTATOR') return;
    room.engine.addPlayer({
      id: slot.id,
      userId: slot.userId,
      username: slot.username,
      clubTag: slot.clubTag,
      avatarColor: slot.avatarColor,
      jerseyNumber: slot.jerseyNumber,
      kickEffect: slot.kickEffect,
      goalCelebration: slot.goalCelebration,
      championStreak: slot.championStreak,
      team: slot.team,
      isBot: slot.isBot,
    });
  }

  private bindSocketToRoom(identity: ConnectedPlayerIdentity, roomId: string, slotId: string): void {
    this.socketToRoom.set(identity.socketId, { roomId, slotId });
    if (identity.userId) {
      this.userToActiveRoom.set(identity.userId, { roomId, slotId });
      presence.setInMatch(identity.userId, true);
    }
    const sock = this.io.sockets.sockets.get(identity.socketId);
    sock?.join(roomId);
  }

  private countTeam(room: GameRoom, team: Team): number {
    let n = 0;
    for (const s of room.slots.values()) {
      if (s.team === team) n++;
    }
    return n;
  }

  private sendSystemChat(roomId: string, content: string): void {
    const msg: RoomChatMessage = {
      id: crypto.randomUUID(),
      roomId,
      senderId: null,
      senderName: 'Sistem',
      clubTag: null,
      team: 'SYSTEM',
      content,
      timestamp: Date.now(),
    };
    this.io.to(roomId).emit('chat:message', msg);
  }

  private isRoomStaff(room: GameRoom, slotId: string): boolean {
    return room.hostId === slotId || room.adminIds.has(slotId);
  }

  private serializeRoomState(room: GameRoom): RoomState {
    const players: RoomPlayerSlot[] = Array.from(room.slots.values()).map((s) => ({
      id: s.id,
      userId: s.userId,
      username: s.username,
      clubTag: s.clubTag,
      avatarColor: s.avatarColor,
      jerseyNumber: s.jerseyNumber,
      kickEffect: s.kickEffect,
      goalCelebration: s.goalCelebration,
      championStreak: s.championStreak,
      mmr: s.mmr,
      rankIndex: s.rankIndex,
      isGuest: s.isGuest,
      isBot: s.isBot,
      isHost: s.id === room.hostId,
      isAdmin: room.adminIds.has(s.id),
      pingMs: s.isBot ? 1 : s.pingMs,
      team: s.team,
      connected: s.connected,
    }));

    return {
      id: room.id,
      code: room.code,
      config: room.config,
      phase: room.engine.phase,
      redScore: room.engine.redScore,
      blueScore: room.engine.blueScore,
      timeRemainingSec: Math.ceil(room.engine.timeRemainingSec),
      isOvertime: room.engine.isOvertime,
      players,
      hostId: room.hostId,
      spectatorCount: players.filter((p) => p.team === 'SPECTATOR').length,
      teamLocked: room.teamLocked,
      paused: room.paused,
      pausedBy: room.pausedBy,
      bannedCount: room.bannedKeys.size,
      isP2PHosted: room.isP2PHosted,
      matchSerial: room.matchSerial,
      winStreak: room.winStreak,
      winStreakTeam: room.winStreakTeam,
      pickPhase: room.pickPhase,
    };
  }

  public adminCloseRoom(roomId: string): { ok: boolean; error?: string } {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };

    // Notify and remove all connected players in the room
    for (const slot of Array.from(room.slots.values())) {
      if (slot.socketId) {
        const sock = this.io.sockets.sockets.get(slot.socketId);
        if (sock) {
          sock.leave(room.id);
          sock.emit('room:kicked', 'Oda yönetici tarafından kapatıldı.');
        }
        this.socketToRoom.delete(slot.socketId);
      }
      if (slot.disconnectTimer) clearTimeout(slot.disconnectTimer);
    }

    if (room.config.isOfficial) {
      // Official 7/24 rooms reset cleanly instead of disappearing
      if (room.nextMatchTimer) clearTimeout(room.nextMatchTimer);
      if (room.pickTimer) clearTimeout(room.pickTimer);
      room.pickPhase = null;
      room.slots.clear();
      room.spectatorQueue = [];
      room.engine.stopMatch();
      room.matchFinishedHandled = false;
      this.stopRoomLoop(room);
      this.broadcastRoomList();
      return { ok: true };
    }

    this.destroyRoom(room.id);
    this.broadcastRoomList();
    return { ok: true };
  }

  private emitRoomState(room: GameRoom): void {
    this.io.to(room.id).emit('room:state', this.serializeRoomState(room));
  }
}
