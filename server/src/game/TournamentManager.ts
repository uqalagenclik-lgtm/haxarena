import crypto from 'crypto';
import type { Server } from 'socket.io';
import {
  CHAMPION_DURATION_MS,
  getActiveChampionStreak,
  type ActiveChampionDTO,
  type ClientToServerEvents,
  type ClubBadge,
  type CreateTournamentPayload,
  type RoomState,
  type ServerToClientEvents,
  type StadiumThemeId,
  type Team,
  type TournamentDetail,
  type TournamentEntry,
  type TournamentFormat,
  type TournamentMatchSlot,
  type TournamentParticipant,
  type TournamentStatus,
  type TournamentSummary,
} from '@haxarena/shared';
import { prisma } from '../lib/prisma';
import { buildFullUserProfile } from '../lib/serializers';
import { progressionService } from './ProgressionService';
import type { ConnectedPlayerIdentity, RoomManager } from './RoomManager';

interface InternalTournament {
  id: string;
  scheduleKey?: string;
  name: string;
  hostUserId: string;
  hostUsername: string;
  format: TournamentFormat;
  isOfficial: boolean;
  scheduledStartAt: number | null;
  maxPlayers: 4 | 8; // 4 or 8 bracket entries (for 3v3: teams; for 1v1: players)
  maxEntries: number;
  stadiumTheme: StadiumThemeId;
  scoreLimit: number;
  timeLimitSec: number;
  status: TournamentStatus;
  participants: Map<string, { info: TournamentParticipant; socketId: string }>;
  clubEntries: Map<string, TournamentEntry>; // used by CLUB_5V5
  clubBadges: Map<string, ClubBadge>;
  matches: TournamentMatchSlot[];
  championUserId: string | null;
  championUsername: string | null;
  championClubTag: string | null;
  championStreak: number;
  createdAt: number;
}

const TEAM_NAMES = [
  'Takım Alfa',
  'Takım Beta',
  'Takım Gamma',
  'Takım Delta',
  'Takım Nova',
  'Takım Titan',
  'Takım Orion',
  'Takım Atlas',
];
const TEAM_COLORS = [
  '#ef4444',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#a855f7',
  '#06b6d4',
  '#ec4899',
  '#84cc16',
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function getNextScheduledTimeForHours(hours: number[], afterMs: number): Date {
  const base = new Date(afterMs);
  for (let dayOffset = 0; dayOffset <= 2; dayOffset++) {
    for (const h of hours) {
      const candidate = new Date(
        base.getFullYear(),
        base.getMonth(),
        base.getDate() + dayOffset,
        h,
        0,
        0,
        0
      );
      if (candidate.getTime() > afterMs + 15_000) {
        return candidate;
      }
    }
  }
  return new Date(afterMs + 3 * 60 * 60 * 1000);
}

export class TournamentManager {
  private tournaments: Map<string, InternalTournament> = new Map();
  private userSockets: Map<string, string> = new Map();
  private io: Server<ClientToServerEvents, ServerToClientEvents>;
  private roomManager: RoomManager;
  private scheduleInterval: NodeJS.Timeout | null = null;

  constructor(
    io: Server<ClientToServerEvents, ServerToClientEvents>,
    roomManager: RoomManager
  ) {
    this.io = io;
    this.roomManager = roomManager;

    this.roomManager.setTournamentMatchCallback((ev) => {
      return this.handleMatchFinished(ev);
    });

    this.ensureScheduledTournaments();
    this.scheduleInterval = setInterval(() => {
      this.tickSchedule();
    }, 10_000);
  }

  /**
   * Ensures the 3 core Official Scheduled Tournaments always exist:
   * - Next 3h 1v1 Official Cup (8 players) -> 00:00, 06:00, 12:00, 18:00
   * - Next 3h 3v3 Mixed Team Cup (4 teams / 12 players) -> 03:00, 09:00, 15:00
   * - Nightly 21:00 Club Cup (3v3 Club vs Club, up to 8 clubs!)
   */
  private ensureScheduledTournaments(): void {
    const now = Date.now();
    const specs: Array<{
      keyPrefix: string;
      format: TournamentFormat;
      hours: number[];
      titlePrefix: string;
      maxEntries: 4 | 8;
      stadiumTheme: StadiumThemeId;
      scoreLimit: number;
      timeLimitSec: number;
    }> = [
      {
        keyPrefix: 'official_1v1',
        format: '1V1',
        hours: [0, 6, 12, 18],
        titlePrefix: '1v1 Resmi Kupa',
        maxEntries: 8,
        stadiumTheme: 'street_cage',
        scoreLimit: 3,
        timeLimitSec: 150,
      },
      {
        keyPrefix: 'official_3v3',
        format: '3V3',
        hours: [3, 9, 15],
        titlePrefix: '3v3 Takım Kupası',
        maxEntries: 4,
        stadiumTheme: 'street_cage',
        scoreLimit: 3,
        timeLimitSec: 180,
      },
      {
        keyPrefix: 'official_club',
        format: 'CLUB_5V5',
        hours: [21],
        titlePrefix: 'Kulüpler Kupası',
        maxEntries: 8,
        stadiumTheme: 'street_cage',
        scoreLimit: 5,
        timeLimitSec: 240,
      },
    ];

    let changed = false;
    for (const sp of specs) {
      const hasOpen = Array.from(this.tournaments.values()).some(
        (t) =>
          t.isOfficial &&
          t.format === sp.format &&
          (t.status === 'REGISTERING' || t.status === 'UPCOMING')
      );
      if (hasOpen) continue;

      const nextDate = getNextScheduledTimeForHours(sp.hours, now);
      const hhmm = `${pad2(nextDate.getHours())}:${pad2(nextDate.getMinutes())}`;
      const id = `${sp.keyPrefix}_${nextDate.getTime()}`;

      const t: InternalTournament = {
        id,
        scheduleKey: sp.keyPrefix,
        name: `${sp.titlePrefix} • ${hhmm}`,
        hostUserId: 'SYSTEM',
        hostUsername: 'HaxArena Resmi',
        format: sp.format,
        isOfficial: true,
        scheduledStartAt: nextDate.getTime(),
        maxPlayers: sp.maxEntries,
        maxEntries: sp.maxEntries,
        stadiumTheme: sp.stadiumTheme,
        scoreLimit: sp.scoreLimit,
        timeLimitSec: sp.timeLimitSec,
        status: 'REGISTERING',
        participants: new Map(),
        clubEntries: new Map(),
        clubBadges: new Map(),
        matches: [],
        championUserId: null,
        championUsername: null,
        championClubTag: null,
        championStreak: 0,
        createdAt: now,
      };
      this.tournaments.set(id, t);
      changed = true;
    }

    if (changed) {
      this.broadcastList();
    }
  }

  private tickSchedule(): void {
    const now = Date.now();
    for (const t of Array.from(this.tournaments.values())) {
      if (!t.isOfficial || t.status !== 'REGISTERING' || !t.scheduledStartAt) continue;
      if (now < t.scheduledStartAt) continue;

      // Time arrived! Check minimum participants (2+) to launch cleanly — remaining slots auto-BYE
      if (t.format === '1V1') {
        if (t.participants.size >= 2) {
          void this.startTournament(t);
        } else {
          this.tournaments.delete(t.id);
        }
      } else if (t.format === '3V3') {
        if (t.participants.size >= 2) {
          void this.startTournament(t);
        } else {
          this.tournaments.delete(t.id);
        }
      } else if (t.format === 'CLUB_5V5') {
        if (t.clubEntries.size >= 2) {
          void this.startTournament(t);
        } else {
          this.tournaments.delete(t.id);
        }
      }
    }
    this.ensureScheduledTournaments();
  }

  public async getActiveChampions(): Promise<ActiveChampionDTO[]> {
    const now = new Date();
    const users = await prisma.user.findMany({
      where: {
        championUntil: { gt: now },
        championStreak: { gt: 0 },
      },
      include: { club: true },
      orderBy: [{ championStreak: 'desc' }, { trophies: 'desc' }],
      take: 8,
    });

    return users.map((u) => ({
      userId: u.id,
      username: u.username,
      clubTag: u.club?.tag ?? null,
      avatarColor: u.avatarColor,
      jerseyNumber: u.jerseyNumber,
      trophies: u.trophies,
      championStreak: getActiveChampionStreak(u.championUntil, u.championStreak),
      championUntil: u.championUntil!.toISOString(),
    }));
  }

  public registerUserSocket(userId: string, socketId: string): void {
    this.userSockets.set(userId, socketId);
    for (const t of this.tournaments.values()) {
      const p = t.participants.get(userId);
      if (p) p.socketId = socketId;
    }
  }

  public unregisterSocket(userId: string | null, socketId: string): void {
    if (userId && this.userSockets.get(userId) === socketId) {
      this.userSockets.delete(userId);
    }
    if (!userId) return;

    // Remove from custom REGISTERING tournaments on disconnect (keep official scheduled registrations intact!)
    for (const t of Array.from(this.tournaments.values())) {
      if (!t.isOfficial && t.status === 'REGISTERING' && t.participants.has(userId)) {
        t.participants.delete(userId);
        if (t.participants.size === 0) {
          this.tournaments.delete(t.id);
        } else {
          this.emitTournamentDetail(t);
        }
        this.broadcastList();
      }
    }
  }

  public getSummaries(): TournamentSummary[] {
    const now = Date.now();
    // Prune finished tournaments older than 45 minutes
    for (const [id, t] of Array.from(this.tournaments.entries())) {
      if (t.status === 'FINISHED' && now - t.createdAt > 45 * 60 * 1000) {
        this.tournaments.delete(id);
      }
    }

    return Array.from(this.tournaments.values())
      .sort((a, b) => {
        // Official first, then soonest scheduled start
        if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
        if (a.status === 'IN_PROGRESS' && b.status !== 'IN_PROGRESS') return -1;
        if (b.status === 'IN_PROGRESS' && a.status !== 'IN_PROGRESS') return 1;
        return (a.scheduledStartAt ?? a.createdAt) - (b.scheduledStartAt ?? b.createdAt);
      })
      .map((t) => this.serializeSummary(t));
  }

  public getDetail(tournamentId: string): TournamentDetail | null {
    const t = this.tournaments.get(tournamentId);
    return t ? this.serializeDetail(t) : null;
  }

  public createTournament(
    host: ConnectedPlayerIdentity,
    payload: CreateTournamentPayload
  ): { ok: boolean; tournament?: TournamentDetail; error?: string } {
    if (host.isGuest || !host.userId) {
      return { ok: false, error: 'Turnuva açmak için hesapla giriş yapmalısınız.' };
    }

    for (const existing of this.tournaments.values()) {
      if (!existing.isOfficial && existing.status !== 'FINISHED' && existing.participants.has(host.userId)) {
        return { ok: false, error: 'Zaten aktif bir özel turnuvadasınız.' };
      }
    }

    const format: TournamentFormat =
      payload.format === 'CLUB_5V5'
        ? 'CLUB_5V5'
        : payload.format === '3V3'
          ? '3V3'
          : '1V1';

    if (format === 'CLUB_5V5') {
      if (!host.club || (host.clubRole !== 'LEADER' && host.clubRole !== 'CAPTAIN')) {
        return {
          ok: false,
          error: 'Özel Kulüpler Kupası açmak için bir kulübün Başkanı veya Kaptanı olmalısın.',
        };
      }
    }

    const maxPlayers: 4 | 8 = payload.maxPlayers === 4 ? 4 : 8;
    const id = crypto.randomUUID();
    const t: InternalTournament = {
      id,
      name: payload.name.trim().slice(0, 32) || `${host.username} Turnuvası`,
      hostUserId: host.userId,
      hostUsername: host.username,
      format,
      isOfficial: false,
      scheduledStartAt: null,
      maxPlayers,
      maxEntries: maxPlayers,
      stadiumTheme: payload.stadiumTheme || 'street_cage',
      scoreLimit: Math.max(2, Math.min(7, payload.scoreLimit || 3)),
      timeLimitSec: Math.max(90, Math.min(300, payload.timeLimitSec || 150)),
      status: 'REGISTERING',
      participants: new Map(),
      clubEntries: new Map(),
      clubBadges: new Map(),
      matches: [],
      championUserId: null,
      championUsername: null,
      championClubTag: null,
      championStreak: 0,
      createdAt: Date.now(),
    };

    const hostPart = this.toParticipant(host);
    t.participants.set(host.userId, {
      socketId: host.socketId,
      info: hostPart,
    });
    if (format === 'CLUB_5V5' && host.club) {
      t.clubEntries.set(host.club.id, {
        id: host.club.id,
        name: `[${host.club.tag}] ${host.club.name}`,
        tag: host.club.tag,
        primaryColor: host.club.primaryColor,
        secondaryColor: host.club.secondaryColor,
        clubId: host.club.id,
        members: [hostPart],
      });
      t.clubBadges.set(host.club.id, host.club);
    }

    this.tournaments.set(id, t);
    const detail = this.serializeDetail(t);
    this.broadcastList();
    this.emitTournamentDetail(t);
    return { ok: true, tournament: detail };
  }

  public joinTournament(
    player: ConnectedPlayerIdentity,
    tournamentId: string
  ): { ok: boolean; tournament?: TournamentDetail; error?: string } {
    if (player.isGuest || !player.userId) {
      return { ok: false, error: 'Turnuvaya katılmak için hesapla giriş yapmalısınız.' };
    }

    const t = this.tournaments.get(tournamentId);
    if (!t) return { ok: false, error: 'Turnuva bulunamadı.' };
    if (t.status !== 'REGISTERING') {
      return { ok: false, error: 'Bu turnuva zaten başlamış.' };
    }
    if (t.participants.has(player.userId)) {
      return { ok: true, tournament: this.serializeDetail(t) };
    }

    // CLUB CUP registration rules
    if (t.format === 'CLUB_5V5') {
      if (!player.club) {
        return { ok: false, error: 'Kulüpler Kupasına katılmak için bir kulüp üyesi olmalısın.' };
      }

      const existingClub = t.clubEntries.get(player.club.id);
      if (!existingClub) {
        // Only Leader or Captain can register the club!
        if (player.clubRole !== 'LEADER' && player.clubRole !== 'CAPTAIN') {
          return {
            ok: false,
            error: 'Kulübünü ilk olarak Başkan veya Kaptan kaydetmeli; ardından üyeler kadroya katılabilir.',
          };
        }
        if (t.clubEntries.size >= t.maxEntries) {
          return { ok: false, error: 'Kulüp kontenjanı dolu.' };
        }
        const part = this.toParticipant(player);
        t.clubEntries.set(player.club.id, {
          id: player.club.id,
          name: `[${player.club.tag}] ${player.club.name}`,
          tag: player.club.tag,
          primaryColor: player.club.primaryColor,
          secondaryColor: player.club.secondaryColor,
          clubId: player.club.id,
          members: [part],
        });
        t.clubBadges.set(player.club.id, player.club);
        t.participants.set(player.userId, { socketId: player.socketId, info: part });
      } else {
        if (existingClub.members.length >= 5) {
          return { ok: false, error: `[${player.club.tag}] kulüp kadrosu dolu (5/5).` };
        }
        const part = this.toParticipant(player);
        existingClub.members.push(part);
        t.participants.set(player.userId, { socketId: player.socketId, info: part });
      }

      this.emitTournamentDetail(t);
      this.broadcastList();
      return { ok: true, tournament: this.serializeDetail(t) };
    }

    // 1V1 or 3V3 Mixed capacity check
    const maxParticipantCap = t.format === '3V3' ? t.maxEntries * 3 : t.maxEntries;
    if (t.participants.size >= maxParticipantCap) {
      return { ok: false, error: 'Turnuva kontenjanı dolu.' };
    }

    t.participants.set(player.userId, {
      socketId: player.socketId,
      info: this.toParticipant(player),
    });

    // Custom (non-official) tournaments start right when full! Official scheduled tournaments start at scheduledStartAt.
    if (!t.isOfficial && t.participants.size >= maxParticipantCap) {
      void this.startTournament(t);
    } else {
      this.emitTournamentDetail(t);
      this.broadcastList();
    }

    return { ok: true, tournament: this.serializeDetail(t) };
  }

  public leaveTournament(
    player: ConnectedPlayerIdentity,
    tournamentId: string
  ): { ok: boolean; error?: string } {
    if (!player.userId) return { ok: false, error: 'Geçersiz oturum.' };
    const t = this.tournaments.get(tournamentId);
    if (!t) return { ok: false, error: 'Turnuva bulunamadı.' };
    if (t.status !== 'REGISTERING') {
      return { ok: false, error: 'Başlamış turnuvadan kayıt iptal edilemez.' };
    }

    t.participants.delete(player.userId);
    if (t.format === 'CLUB_5V5' && player.club) {
      const entry = t.clubEntries.get(player.club.id);
      if (entry) {
        entry.members = entry.members.filter((m) => m.userId !== player.userId);
        if (entry.members.length === 0) {
          t.clubEntries.delete(player.club.id);
          t.clubBadges.delete(player.club.id);
        }
      }
    }

    if (!t.isOfficial && t.participants.size === 0) {
      this.tournaments.delete(t.id);
    } else {
      this.emitTournamentDetail(t);
    }
    this.broadcastList();
    return { ok: true };
  }

  public spectateMatch(
    viewer: ConnectedPlayerIdentity,
    tournamentId: string,
    matchId: string
  ): { ok: boolean; room?: RoomState; error?: string } {
    const t = this.tournaments.get(tournamentId);
    if (!t) return { ok: false, error: 'Turnuva bulunamadı.' };
    const match = t.matches.find((m) => m.id === matchId);
    if (!match || match.status !== 'LIVE' || !match.roomId) {
      return { ok: false, error: 'Bu maç şu an canlı değil.' };
    }
    return this.roomManager.joinRoom(viewer, match.roomId);
  }

  public rejoinMatch(
    player: ConnectedPlayerIdentity,
    tournamentId: string,
    matchId: string
  ): { ok: boolean; room?: RoomState; error?: string } {
    if (!player.userId) return { ok: false, error: 'Geçersiz oturum.' };
    const t = this.tournaments.get(tournamentId);
    if (!t) return { ok: false, error: 'Turnuva bulunamadı.' };
    const match = t.matches.find((m) => m.id === matchId);
    if (!match || match.status !== 'LIVE' || !match.roomId) {
      return { ok: false, error: 'Bu maç şu an canlı değil.' };
    }

    const inA = Boolean(match.entryA?.members.some((m) => m.userId === player.userId));
    const inB = Boolean(match.entryB?.members.some((m) => m.userId === player.userId));
    if (!inA && !inB) {
      return this.roomManager.joinRoom(player, match.roomId);
    }

    return this.roomManager.rejoinTournamentPlayer(player, match.roomId, inA ? 'RED' : 'BLUE');
  }

  public startNow(
    caller: ConnectedPlayerIdentity,
    tournamentId: string,
    isAdmin = false
  ): { ok: boolean; error?: string } {
    const t = this.tournaments.get(tournamentId);
    if (!t) return { ok: false, error: 'Turnuva bulunamadı.' };
    if (t.status !== 'REGISTERING') {
      return { ok: false, error: 'Bu turnuva zaten başlamış veya bitmiş.' };
    }
    const isHost = Boolean(caller.userId && caller.userId === t.hostUserId);
    if (t.isOfficial && !isAdmin) {
      return { ok: false, error: 'Resmi turnuvaları yalnızca yöneticiler erken başlatabilir.' };
    }
    if (!t.isOfficial && !isHost && !isAdmin) {
      return { ok: false, error: 'Bu özel turnuvayı yalnızca kurucusu başlatabilir.' };
    }

    const currentCount = t.format === 'CLUB_5V5' ? t.clubEntries.size : t.participants.size;
    if (currentCount < 2) {
      return {
        ok: false,
        error:
          t.format === 'CLUB_5V5'
            ? 'Başlatmak için en az 2 kulüp kayıtlı olmalı.'
            : 'Başlatmak için en az 2 oyuncu kayıtlı olmalı.',
      };
    }

    void this.startTournament(t);
    return { ok: true };
  }

  private buildEntriesForStart(t: InternalTournament): TournamentEntry[] {
    if (t.format === 'CLUB_5V5') {
      return Array.from(t.clubEntries.values())
        .filter((e) => e.members.length > 0)
        .sort(() => Math.random() - 0.5);
    }

    if (t.format === '3V3') {
      // Snake-draft registered players by MMR into balanced 3-player teams
      const all = Array.from(t.participants.values())
        .map((p) => p.info)
        .sort((a, b) => b.mmr - a.mmr);
      const teamCount = Math.min(t.maxEntries, Math.max(2, Math.floor(all.length / 2)));
      const teams: TournamentEntry[] = Array.from({ length: teamCount }).map((_, idx) => ({
        id: `team_${idx + 1}`,
        name: TEAM_NAMES[idx % TEAM_NAMES.length],
        tag: null,
        primaryColor: TEAM_COLORS[idx % TEAM_COLORS.length],
        members: [],
      }));
      all.forEach((p, idx) => {
        const round = Math.floor(idx / teamCount);
        const pos = idx % teamCount;
        const teamIdx = round % 2 === 0 ? pos : teamCount - 1 - pos;
        teams[teamIdx].members.push(p);
      });
      return teams.filter((tm) => tm.members.length > 0);
    }

    // 1V1
    return Array.from(t.participants.values())
      .sort(() => Math.random() - 0.5)
      .map((p) => ({
        id: p.info.userId,
        name: p.info.clubTag ? `[${p.info.clubTag}] ${p.info.username}` : p.info.username,
        tag: p.info.clubTag,
        primaryColor: p.info.avatarColor,
        members: [p.info],
      }));
  }

  private async startTournament(t: InternalTournament): Promise<void> {
    t.status = 'IN_PROGRESS';
    const entries = this.buildEntriesForStart(t);

    // Choose bracket size (2, 4, or 8) to fit entries cleanly (supports BAY for 5/6/7 entries!)
    const bracketSize = entries.length <= 2 ? 2 : entries.length <= 4 ? 4 : 8;
    const totalRounds = bracketSize === 8 ? 3 : bracketSize === 4 ? 2 : 1;
    const roundLabels =
      bracketSize === 8
        ? ['Çeyrek Final', 'Yarı Final', 'Büyük Final']
        : bracketSize === 4
          ? ['Yarı Final', 'Büyük Final']
          : ['Büyük Final'];

    const matches: TournamentMatchSlot[] = [];

    for (let r = 0; r < totalRounds; r++) {
      const matchCount = bracketSize / Math.pow(2, r + 1);
      for (let m = 0; m < matchCount; m++) {
        const eA = r === 0 ? entries[m * 2] ?? null : null;
        const eB = r === 0 ? entries[m * 2 + 1] ?? null : null;
        matches.push({
          id: `r${r}_m${m}`,
          roundIndex: r,
          matchIndex: m,
          roundLabel: roundLabels[r],
          playerA: eA?.members[0] ?? null,
          playerB: eB?.members[0] ?? null,
          entryA: eA,
          entryB: eB,
          scoreA: 0,
          scoreB: 0,
          winnerUserId: null,
          winnerEntryId: null,
          status: 'PENDING',
          roomId: null,
        });
      }
    }

    t.matches = matches;
    this.emitTournamentDetail(t);
    this.broadcastList();

    // Immediately queue up the next official scheduled tournament for future hours
    if (t.isOfficial) {
      this.ensureScheduledTournaments();
    }

    const round0 = t.matches.filter((m) => m.roundIndex === 0);
    for (const slot of round0) {
      await this.launchMatchSlot(t, slot);
    }
  }

  private async launchMatchSlot(
    t: InternalTournament,
    slot: TournamentMatchSlot
  ): Promise<void> {
    const entryA = slot.entryA ?? null;
    const entryB = slot.entryB ?? null;

    // Automatic BAY handling if one side is empty
    if (entryA && !entryB) {
      slot.status = 'FINISHED';
      slot.isBye = true;
      slot.winnerEntryId = entryA.id;
      slot.winnerUserId = entryA.members[0]?.userId ?? null;
      await this.advanceWinner(t, slot, entryA, null);
      return;
    }
    if (!entryA && entryB) {
      slot.status = 'FINISHED';
      slot.isBye = true;
      slot.winnerEntryId = entryB.id;
      slot.winnerUserId = entryB.members[0]?.userId ?? null;
      await this.advanceWinner(t, slot, entryB, null);
      return;
    }
    if (!entryA || !entryB) return;

    const redIds = (
      await Promise.all(entryA.members.map((m) => this.buildFreshIdentity(m.userId)))
    ).filter((x): x is ConnectedPlayerIdentity => Boolean(x));
    const blueIds = (
      await Promise.all(entryB.members.map((m) => this.buildFreshIdentity(m.userId)))
    ).filter((x): x is ConnectedPlayerIdentity => Boolean(x));

    if (redIds.length === 0 && blueIds.length === 0) {
      slot.status = 'FINISHED';
      slot.winnerEntryId = entryA.id;
      slot.winnerUserId = entryA.members[0]?.userId ?? null;
      await this.advanceWinner(t, slot, entryA, entryB);
      return;
    }
    if (redIds.length === 0 && blueIds.length > 0) {
      slot.status = 'FINISHED';
      slot.scoreA = 0;
      slot.scoreB = t.scoreLimit;
      slot.winnerEntryId = entryB.id;
      slot.winnerUserId = entryB.members[0]?.userId ?? null;
      await this.advanceWinner(t, slot, entryB, entryA);
      return;
    }
    if (redIds.length > 0 && blueIds.length === 0) {
      slot.status = 'FINISHED';
      slot.scoreA = t.scoreLimit;
      slot.scoreB = 0;
      slot.winnerEntryId = entryA.id;
      slot.winnerUserId = entryA.members[0]?.userId ?? null;
      await this.advanceWinner(t, slot, entryA, entryB);
      return;
    }

    const redClub = entryA.clubId ? t.clubBadges.get(entryA.clubId) ?? null : null;
    const blueClub = entryB.clubId ? t.clubBadges.get(entryB.clubId) ?? null : null;

    const room = this.roomManager.createOnlineTournamentMatch({
      tournamentId: t.id,
      tournamentName: t.name,
      matchId: slot.id,
      roundLabel: slot.roundLabel,
      stadiumTheme: t.stadiumTheme,
      stadiumSize: t.format === 'CLUB_5V5' ? 'stadium' : t.format === '3V3' ? 'big' : 'classic',
      maxPlayersPerTeam: t.format === 'CLUB_5V5' ? 5 : t.format === '3V3' ? 3 : 1,
      scoreLimit: t.scoreLimit,
      timeLimitSec: t.timeLimitSec,
      redPlayers: redIds,
      bluePlayers: blueIds,
      redLabel: entryA.name,
      blueLabel: entryB.name,
      redClub,
      blueClub,
    });

    slot.status = 'LIVE';
    slot.roomId = room.id;

    for (const p of [...redIds, ...blueIds]) {
      this.io.to(p.socketId).emit('tournament:matchReady', room);
    }
    this.emitTournamentDetail(t);
    this.broadcastList();
  }

  private async handleMatchFinished(ev: {
    tournamentId: string;
    matchId: string;
    winnerTeam: Team;
    redScore: number;
    blueScore: number;
  }): Promise<void> {
    const t = this.tournaments.get(ev.tournamentId);
    if (!t) return;
    const slot = t.matches.find((m) => m.id === ev.matchId);
    if (!slot || slot.status === 'FINISHED') return;

    slot.status = 'FINISHED';
    slot.scoreA = ev.redScore;
    slot.scoreB = ev.blueScore;
    slot.roomId = null;

    const winner = ev.winnerTeam === 'RED' ? slot.entryA : slot.entryB;
    const loser = ev.winnerTeam === 'RED' ? slot.entryB : slot.entryA;
    if (!winner) return;

    slot.winnerEntryId = winner.id;
    slot.winnerUserId = winner.members[0]?.userId ?? null;
    await this.advanceWinner(t, slot, winner, loser ?? null);
  }

  private async advanceWinner(
    t: InternalTournament,
    slot: TournamentMatchSlot,
    winner: TournamentEntry,
    loser: TournamentEntry | null
  ): Promise<void> {
    // Only Official tournaments affect the 24h Champion Cup & consecutive streak!
    if (t.isOfficial && loser) {
      for (const m of loser.members) {
        try {
          await prisma.user.update({
            where: { id: m.userId },
            data: { championStreak: 0 },
          });
          const loserSock = this.userSockets.get(m.userId);
          if (loserSock) {
            const full = await buildFullUserProfile(m.userId);
            if (full) this.io.to(loserSock).emit('profile:updated', full);
          }
        } catch (err) {
          console.error('Reset loser streak error:', err);
        }
      }
    }

    const maxRoundIndex = Math.max(...t.matches.map((m) => m.roundIndex));
    const isFinal = slot.roundIndex === maxRoundIndex;

    if (isFinal) {
      let bestStreak = 0;

      if (t.isOfficial) {
        const nextChampionUntil = new Date(Date.now() + CHAMPION_DURATION_MS);

        // Crown all winning members with 24h Blazing Champion Cup + showcase trophy!
        for (const m of winner.members) {
          try {
            const dbWinner = await prisma.user.findUnique({ where: { id: m.userId } });
            const prevActiveStreak = dbWinner
              ? getActiveChampionStreak(dbWinner.championUntil, dbWinner.championStreak)
              : 0;
            const newStreak = prevActiveStreak + 1;
            bestStreak = Math.max(bestStreak, newStreak);

            await prisma.user.update({
              where: { id: m.userId },
              data: {
                trophies: { increment: 1 },
                championStreak: newStreak,
                championUntil: nextChampionUntil,
              },
            });

            // Permanent Showcase Trophy reward
            const rewardKey =
              t.format === 'CLUB_5V5'
                ? 'cup_club_champion'
                : t.format === '3V3'
                  ? 'cup_3v3_champion'
                  : 'cup_1v1_champion';
            const rewardLabel =
              t.format === 'CLUB_5V5'
                ? 'Kulüpler Kupası Şampiyonu'
                : t.format === '3V3'
                  ? '3v3 Takım Kupası Şampiyonu'
                  : '1v1 Resmi Kupa Şampiyonu';

            await prisma.playerReward.upsert({
              where: { userId_rewardKey: { userId: m.userId, rewardKey } },
              update: {},
              create: {
                userId: m.userId,
                rewardKey,
                category: 'CUP',
                label: rewardLabel,
                seasonNumber: 1,
                accentColor: '#facc15',
                showcased: true,
              },
            });

            const achNotices = await progressionService.syncAchievementsForUser(m.userId);

            const winnerSock = this.userSockets.get(m.userId);
            if (winnerSock) {
              if (achNotices.length > 0) {
                this.io.to(winnerSock).emit('progression:notify', achNotices);
              }
              const full = await buildFullUserProfile(m.userId);
              if (full) this.io.to(winnerSock).emit('profile:updated', full);
            }
          } catch (err) {
            console.error('Crown champion error:', err);
          }
        }

        // Club Cup bonus points, trophy & permanent museum award for the winning Club!
        if (t.format === 'CLUB_5V5' && winner.clubId) {
          try {
            await prisma.club.update({
              where: { id: winner.clubId },
              data: {
                points: { increment: 150 },
                trophies: { increment: 1 },
                wins: { increment: 1 },
              },
            });
            await prisma.clubReward.upsert({
              where: {
                clubId_rewardKey: {
                  clubId: winner.clubId,
                  rewardKey: `club_cup_${t.id}`,
                },
              },
              update: {},
              create: {
                clubId: winner.clubId,
                rewardKey: `club_cup_${t.id}`,
                category: 'CUP',
                label: `${t.name} Şampiyonu`,
                description: '21:00 Günlük Kulüpler Kupası zaferi',
                accentColor: '#facc15',
              },
            });
          } catch (err) {
            console.error('Club cup award error:', err);
          }
        }
      }

      t.status = 'FINISHED';
      t.championUserId = winner.members[0]?.userId ?? null;
      t.championUsername = winner.name;
      t.championClubTag = winner.tag;
      t.championStreak = bestStreak;

      this.emitTournamentDetail(t);
      this.broadcastList();
      return;
    }

    // Place winner into next round
    const nextRoundIdx = slot.roundIndex + 1;
    const nextMatchIdx = Math.floor(slot.matchIndex / 2);
    const nextSlot = t.matches.find(
      (m) => m.roundIndex === nextRoundIdx && m.matchIndex === nextMatchIdx
    );

    if (nextSlot) {
      if (slot.matchIndex % 2 === 0) {
        nextSlot.entryA = winner;
        nextSlot.playerA = winner.members[0] ?? null;
      } else {
        nextSlot.entryB = winner;
        nextSlot.playerB = winner.members[0] ?? null;
      }

      this.emitTournamentDetail(t);
      this.broadcastList();

      if (nextSlot.entryA && nextSlot.entryB && nextSlot.status === 'PENDING') {
        setTimeout(() => {
          if (this.tournaments.has(t.id) && nextSlot.status === 'PENDING') {
            void this.launchMatchSlot(t, nextSlot);
          }
        }, 3000);
      }
    }
  }

  private async buildFreshIdentity(userId: string): Promise<ConnectedPlayerIdentity | null> {
    const socketId = this.userSockets.get(userId);
    if (!socketId || !this.io.sockets.sockets.has(socketId)) return null;

    const dbUser = await prisma.user.findUnique({
      where: { id: userId },
      include: { club: true },
    });
    if (!dbUser) return null;

    return {
      socketId,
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
      kickEffect: (dbUser.kickEffect as ConnectedPlayerIdentity['kickEffect']) || 'classic',
      goalCelebration:
        (dbUser.goalCelebration as ConnectedPlayerIdentity['goalCelebration']) || 'confetti',
      championStreak: getActiveChampionStreak(dbUser.championUntil, dbUser.championStreak),
      mmr: dbUser.mmr,
      isGuest: false,
    };
  }

  private toParticipant(identity: ConnectedPlayerIdentity): TournamentParticipant {
    return {
      userId: identity.userId!,
      username: identity.username,
      clubTag: identity.club?.tag ?? null,
      clubId: identity.club?.id ?? null,
      avatarColor: identity.avatarColor,
      jerseyNumber: identity.jerseyNumber,
      mmr: identity.mmr,
      championStreak: identity.championStreak,
    };
  }

  private serializeSummary(t: InternalTournament): TournamentSummary {
    const entryCount =
      t.format === 'CLUB_5V5'
        ? t.clubEntries.size
        : t.format === '3V3'
          ? Math.ceil(t.participants.size / 3)
          : t.participants.size;

    return {
      id: t.id,
      name: t.name,
      hostUserId: t.hostUserId,
      hostUsername: t.hostUsername,
      format: t.format,
      isOfficial: t.isOfficial,
      scheduledStartAt: t.scheduledStartAt,
      maxPlayers: t.maxPlayers,
      maxEntries: t.maxEntries,
      playerCount: t.participants.size,
      entryCount,
      stadiumTheme: t.stadiumTheme,
      scoreLimit: t.scoreLimit,
      timeLimitSec: t.timeLimitSec,
      status: t.status,
      championUsername: t.championUsername,
      championClubTag: t.championClubTag,
      championStreak: t.championStreak,
      createdAt: t.createdAt,
    };
  }

  private serializeDetail(t: InternalTournament): TournamentDetail {
    return {
      ...this.serializeSummary(t),
      participants: Array.from(t.participants.values()).map((p) => p.info),
      entries: Array.from(t.clubEntries.values()),
      matches: t.matches,
    };
  }

  private emitTournamentDetail(t: InternalTournament): void {
    this.io.emit('tournament:updated', this.serializeDetail(t));
  }

  public adminForceStart(tournamentId: string): { ok: boolean; error?: string } {
    const t = this.tournaments.get(tournamentId);
    if (!t) return { ok: false, error: 'Turnuva bulunamadı.' };
    if (t.status !== 'REGISTERING') {
      return { ok: false, error: 'Bu turnuva zaten başlamış veya bitmiş.' };
    }
    const minNeeded = t.format === 'CLUB_5V5' ? 2 : 2;
    const currentCount = t.format === 'CLUB_5V5' ? t.clubEntries.size : t.participants.size;
    if (currentCount < minNeeded) {
      return {
        ok: false,
        error:
          t.format === 'CLUB_5V5'
            ? 'Başlatmak için en az 2 kulüp kayıtlı olmalı.'
            : 'Başlatmak için en az 2 oyuncu kayıtlı olmalı.',
      };
    }
    void this.startTournament(t);
    return { ok: true };
  }

  private broadcastList(): void {
    this.io.emit('tournaments:updated', this.getSummaries());
  }
}
