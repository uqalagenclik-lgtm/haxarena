import crypto from 'crypto';
import type { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  QueueStatus,
  RankedMode,
  ServerToClientEvents,
} from '@haxarena/shared';
import type { ConnectedPlayerIdentity, RoomManager } from './RoomManager';
import { seasonService } from './SeasonService';

const MODE_TEAM_SIZE: Record<RankedMode, 3 | 5> = {
  RANKED_3V3: 3,
  RANKED_5V5: 5,
};

const ALL_RANKED_MODES: RankedMode[] = ['RANKED_3V3', 'RANKED_5V5'];

interface QueueGroup {
  id: string;
  mode: RankedMode;
  members: ConnectedPlayerIdentity[];
  avgMmr: number;
  joinedAt: number;
}

export class Matchmaker {
  private queues: Record<RankedMode, Map<string, QueueGroup>> = {
    RANKED_3V3: new Map(),
    RANKED_5V5: new Map(),
  };
  private io: Server<ClientToServerEvents, ServerToClientEvents>;
  private roomManager: RoomManager;
  private timer: NodeJS.Timeout;

  constructor(
    io: Server<ClientToServerEvents, ServerToClientEvents>,
    roomManager: RoomManager
  ) {
    this.io = io;
    this.roomManager = roomManager;

    this.timer = setInterval(() => {
      for (const mode of ALL_RANKED_MODES) {
        this.tickQueue(mode);
      }
    }, 1000);
  }

  public async joinQueueGroup(
    members: ConnectedPlayerIdentity[],
    mode: RankedMode
  ): Promise<{ ok: boolean; error?: string }> {
    if (mode !== 'RANKED_3V3' && mode !== 'RANKED_5V5') {
      return { ok: false, error: 'Dereceli yalnızca 3v3 ve 5v5 modlarında aktiftir.' };
    }
    if (members.length === 0) {
      return { ok: false, error: 'Geçersiz oyuncu listesi.' };
    }
    for (const m of members) {
      if (m.isGuest || !m.userId) {
        return { ok: false, error: 'Dereceli oynamak için tüm oyuncular kayıtlı olmalıdır.' };
      }
    }

    const teamSize = MODE_TEAM_SIZE[mode];
    if (members.length > teamSize) {
      return {
        ok: false,
        error: `Partinde ${members.length} kişi var. ${teamSize}v${teamSize} için en fazla ${teamSize} kişi olabilirsin.`,
      };
    }

    // Fetch each member's independent Hidden MMR for this exact ranked mode!
    const modeMmrs: number[] = [];
    for (const m of members) {
      this.leaveAllQueuesByUser(m.userId!, m.socketId);
      this.roomManager.leaveCurrentRoom(m.socketId);
      const { rating } = await seasonService.getOrCreateModeRating(m.userId!, mode);
      modeMmrs.push(rating.hiddenMmr);
    }

    const avgMmr = Math.round(modeMmrs.reduce((acc, v) => acc + v, 0) / modeMmrs.length);
    const group: QueueGroup = {
      id: crypto.randomUUID(),
      mode,
      members,
      avgMmr,
      joinedAt: Date.now(),
    };

    this.queues[mode].set(group.id, group);
    this.emitStatusForQueue(mode);
    this.tickQueue(mode);
    return { ok: true };
  }

  public leaveAllQueues(socketId: string): void {
    for (const mode of ALL_RANKED_MODES) {
      for (const [groupId, group] of this.queues[mode].entries()) {
        if (group.members.some((m) => m.socketId === socketId)) {
          this.queues[mode].delete(groupId);
          for (const m of group.members) {
            this.io.to(m.socketId).emit('queue:status', {
              inQueue: false,
              mode: null,
              elapsedSec: 0,
              playersInQueue: this.countPlayersInQueue(mode),
            });
          }
          this.emitStatusForQueue(mode);
        }
      }
    }
  }

  private leaveAllQueuesByUser(userId: string, socketId: string): void {
    for (const mode of ALL_RANKED_MODES) {
      for (const [groupId, group] of this.queues[mode].entries()) {
        if (group.members.some((m) => m.userId === userId || m.socketId === socketId)) {
          this.queues[mode].delete(groupId);
          for (const m of group.members) {
            this.io.to(m.socketId).emit('queue:status', {
              inQueue: false,
              mode: null,
              elapsedSec: 0,
              playersInQueue: this.countPlayersInQueue(mode),
            });
          }
        }
      }
    }
  }

  private countPlayersInQueue(mode: RankedMode): number {
    let total = 0;
    for (const g of this.queues[mode].values()) {
      total += g.members.length;
    }
    return total;
  }

  private pickTeamGroups(
    pool: QueueGroup[],
    targetSize: number,
    usedIds: Set<string>,
    anchorMmr: number,
    allowedSpread: number
  ): QueueGroup[] | null {
    const candidates = pool
      .filter((g) => !usedIds.has(g.id) && Math.abs(g.avgMmr - anchorMmr) <= allowedSpread)
      .sort(
        (a, b) =>
          b.members.length - a.members.length ||
          Math.abs(a.avgMmr - anchorMmr) - Math.abs(b.avgMmr - anchorMmr)
      );

    const result: QueueGroup[] = [];
    const backtrack = (startIdx: number, remaining: number): boolean => {
      if (remaining === 0) return true;
      for (let i = startIdx; i < candidates.length; i++) {
        const g = candidates[i];
        if (g.members.length <= remaining) {
          result.push(g);
          if (backtrack(i + 1, remaining - g.members.length)) return true;
          result.pop();
        }
      }
      return false;
    };

    return backtrack(0, targetSize) ? result : null;
  }

  private tickQueue(mode: RankedMode): void {
    const queue = this.queues[mode];
    if (queue.size === 0) return;

    const teamSize = MODE_TEAM_SIZE[mode];
    const totalNeeded = teamSize * 2;
    const now = Date.now();

    if (this.countPlayersInQueue(mode) >= totalNeeded) {
      const groups = Array.from(queue.values()).sort((a, b) => a.joinedAt - b.joinedAt);

      for (const anchor of groups) {
        const waitSec = (now - anchor.joinedAt) / 1000;
        const allowedSpread = 200 + Math.floor(waitSec / 5) * 65;

        const used = new Set<string>([anchor.id]);
        const redRest = this.pickTeamGroups(
          groups,
          teamSize - anchor.members.length,
          used,
          anchor.avgMmr,
          allowedSpread
        );
        if (!redRest) continue;

        const redGroups = [anchor, ...redRest];
        for (const g of redGroups) used.add(g.id);

        const blueGroups = this.pickTeamGroups(
          groups,
          teamSize,
          used,
          anchor.avgMmr,
          allowedSpread
        );
        if (!blueGroups) continue;

        for (const g of [...redGroups, ...blueGroups]) {
          queue.delete(g.id);
        }

        const redPlayers = redGroups.flatMap((g) => g.members);
        const bluePlayers = blueGroups.flatMap((g) => g.members);
        this.roomManager.createRankedRoom(mode, redPlayers, bluePlayers);
        break;
      }
    }

    this.emitStatusForQueue(mode);
  }

  private emitStatusForQueue(mode: RankedMode): void {
    const queue = this.queues[mode];
    const now = Date.now();
    const totalPlayers = this.countPlayersInQueue(mode);

    for (const group of queue.values()) {
      const elapsedSec = Math.floor((now - group.joinedAt) / 1000);
      const status: QueueStatus = {
        inQueue: true,
        mode,
        elapsedSec,
        playersInQueue: totalPlayers,
      };
      for (const m of group.members) {
        this.io.to(m.socketId).emit('queue:status', status);
      }
    }
  }

  public dispose(): void {
    clearInterval(this.timer);
  }
}
