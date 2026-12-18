import crypto from 'crypto';
import type { Server } from 'socket.io';
import {
  getActiveChampionStreak,
  type ClientToServerEvents,
  type PartyInviteDTO,
  type PartyMemberDTO,
  type PartyState,
  type ServerToClientEvents,
} from '@haxarena/shared';
import { prisma } from '../lib/prisma';
import { presence } from '../lib/presence';
import type { ConnectedPlayerIdentity } from './RoomManager';

const MAX_PARTY_SIZE = 5;

interface InternalParty {
  id: string;
  code: string;
  leaderUserId: string;
  members: Map<string, PartyMemberDTO>;
  pendingInvitees: Set<string>;
}

function generatePartyCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'P';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export class PartyManager {
  private parties: Map<string, InternalParty> = new Map();
  private userToParty: Map<string, string> = new Map();
  private io: Server<ClientToServerEvents, ServerToClientEvents>;

  constructor(io: Server<ClientToServerEvents, ServerToClientEvents>) {
    this.io = io;
  }

  public getUserParty(userId: string): PartyState | null {
    const pid = this.userToParty.get(userId);
    if (!pid) return null;
    const party = this.parties.get(pid);
    return party ? this.serialize(party) : null;
  }

  public getPartyMemberUserIds(userId: string): string[] {
    const pid = this.userToParty.get(userId);
    if (!pid) return [userId];
    const party = this.parties.get(pid);
    if (!party) return [userId];
    return Array.from(party.members.keys());
  }

  public isPartyLeaderOrSolo(userId: string): boolean {
    const pid = this.userToParty.get(userId);
    if (!pid) return true;
    const party = this.parties.get(pid);
    return !party || party.leaderUserId === userId;
  }

  public async getPartyIdentities(
    actor: ConnectedPlayerIdentity
  ): Promise<{ ok: boolean; identities?: ConnectedPlayerIdentity[]; error?: string }> {
    if (!actor.userId) return { ok: true, identities: [actor] };
    const pid = this.userToParty.get(actor.userId);
    if (!pid) return { ok: true, identities: [actor] };
    const party = this.parties.get(pid);
    if (!party) return { ok: true, identities: [actor] };

    if (party.leaderUserId !== actor.userId) {
      return { ok: false, error: 'Maçı yalnızca parti lideri başlatabilir.' };
    }

    const memberIds = Array.from(party.members.keys());
    const dbUsers = await prisma.user.findMany({
      where: { id: { in: memberIds } },
      include: { club: true },
    });
    const userMap = new Map(dbUsers.map((u) => [u.id, u]));

    const identities: ConnectedPlayerIdentity[] = [];
    for (const uid of memberIds) {
      const sockId = presence.getSocketId(uid);
      const u = userMap.get(uid);
      if (!sockId || !this.io.sockets.sockets.has(sockId) || !u) {
        return { ok: false, error: 'Partideki bir oyuncu çevrimdışı görünüyor.' };
      }
      identities.push({
        socketId: sockId,
        playerKey: u.id,
        userId: u.id,
        username: u.username,
        club: u.club
          ? {
              id: u.club.id,
              name: u.club.name,
              tag: u.club.tag,
              primaryColor: u.club.primaryColor,
              secondaryColor: u.club.secondaryColor,
            }
          : null,
        clubRole: u.clubRole,
        avatarColor: u.avatarColor,
        jerseyNumber: u.jerseyNumber,
        kickEffect: (u.kickEffect as ConnectedPlayerIdentity['kickEffect']) || 'classic',
        goalCelebration:
          (u.goalCelebration as ConnectedPlayerIdentity['goalCelebration']) || 'confetti',
        championStreak: getActiveChampionStreak(u.championUntil, u.championStreak),
        mmr: u.mmr,
        isGuest: false,
      });
    }

    return { ok: true, identities };
  }

  public createParty(
    leader: ConnectedPlayerIdentity
  ): { ok: boolean; party?: PartyState; error?: string } {
    if (leader.isGuest || !leader.userId) {
      return { ok: false, error: 'Parti kurmak için hesapla giriş yapmalısın.' };
    }
    const existing = this.getUserParty(leader.userId);
    if (existing) {
      return { ok: true, party: existing };
    }

    const party: InternalParty = {
      id: crypto.randomUUID(),
      code: generatePartyCode(),
      leaderUserId: leader.userId,
      members: new Map(),
      pendingInvitees: new Set(),
    };
    party.members.set(leader.userId, this.toMember(leader, true));

    this.parties.set(party.id, party);
    this.userToParty.set(leader.userId, party.id);

    const state = this.serialize(party);
    this.emitPartyState(party);
    return { ok: true, party: state };
  }

  public joinByCode(
    player: ConnectedPlayerIdentity,
    rawCode: string
  ): { ok: boolean; party?: PartyState; error?: string } {
    if (player.isGuest || !player.userId) {
      return { ok: false, error: 'Partiye katılmak için hesapla giriş yapmalısın.' };
    }

    const code = rawCode.trim().toUpperCase().replace(/^#/, '');
    let target: InternalParty | undefined;
    for (const p of this.parties.values()) {
      if (p.code === code) {
        target = p;
        break;
      }
    }
    if (!target) {
      return { ok: false, error: 'Parti kodu bulunamadı.' };
    }
    return this.addPlayerToParty(player, target);
  }

  public async inviteByUsername(
    inviter: ConnectedPlayerIdentity,
    rawUsername: string
  ): Promise<{ ok: boolean; error?: string }> {
    if (inviter.isGuest || !inviter.userId) {
      return { ok: false, error: 'Davet göndermek için hesapla giriş yapmalısın.' };
    }

    const username = rawUsername.trim();
    if (!username) return { ok: false, error: 'Kullanıcı adı girin.' };

    // Auto-create a party for inviter if not already in one
    let partyId = this.userToParty.get(inviter.userId);
    if (!partyId) {
      const created = this.createParty(inviter);
      if (!created.ok || !created.party) return { ok: false, error: created.error };
      partyId = created.party.id;
    }

    const party = this.parties.get(partyId);
    if (!party) return { ok: false, error: 'Parti bulunamadı.' };
    if (party.leaderUserId !== inviter.userId) {
      return { ok: false, error: 'Daveti yalnızca parti lideri gönderebilir.' };
    }
    if (party.members.size >= MAX_PARTY_SIZE) {
      return { ok: false, error: 'Parti dolu (maksimum 5 kişi).' };
    }

    const target = await prisma.user.findUnique({ where: { username } });
    if (!target) {
      return { ok: false, error: 'Oyuncu bulunamadı.' };
    }
    if (target.id === inviter.userId) {
      return { ok: false, error: 'Kendini davet edemezsin.' };
    }
    if (party.members.has(target.id)) {
      return { ok: false, error: 'Bu oyuncu zaten partinde.' };
    }

    const targetSocketId = presence.getSocketId(target.id);
    if (!targetSocketId || !this.io.sockets.sockets.has(targetSocketId)) {
      return { ok: false, error: `${target.username} şu an çevrimdışı.` };
    }

    party.pendingInvitees.add(target.id);
    const invite: PartyInviteDTO = {
      partyId: party.id,
      partyCode: party.code,
      inviterUserId: inviter.userId,
      inviterUsername: inviter.username,
      memberCount: party.members.size,
    };
    this.io.to(targetSocketId).emit('party:inviteReceived', invite);
    return { ok: true };
  }

  public respondToInvite(
    player: ConnectedPlayerIdentity,
    partyId: string,
    accept: boolean
  ): { ok: boolean; party?: PartyState; error?: string } {
    if (player.isGuest || !player.userId) {
      return { ok: false, error: 'Geçersiz oturum.' };
    }
    const party = this.parties.get(partyId);
    if (!party) {
      return { ok: false, error: 'Parti artık aktif değil.' };
    }
    party.pendingInvitees.delete(player.userId);
    if (!accept) {
      return { ok: true };
    }
    return this.addPlayerToParty(player, party);
  }

  public leaveParty(userId: string): void {
    const pid = this.userToParty.get(userId);
    if (!pid) return;
    this.userToParty.delete(userId);

    const sockId = presence.getSocketId(userId);
    if (sockId) {
      this.io.to(sockId).emit('party:state', null);
    }

    const party = this.parties.get(pid);
    if (!party) return;

    party.members.delete(userId);
    if (party.members.size === 0) {
      this.parties.delete(pid);
      return;
    }

    if (party.leaderUserId === userId) {
      const nextLeader = Array.from(party.members.values())[0];
      party.leaderUserId = nextLeader.userId;
      nextLeader.isLeader = true;
    }

    // If only 1 member remains, keep party alive or dissolve? Keeping alive lets them invite someone else smoothly.
    this.emitPartyState(party);
  }

  public kickMember(
    actorUserId: string,
    targetUserId: string
  ): { ok: boolean; error?: string } {
    const pid = this.userToParty.get(actorUserId);
    if (!pid) return { ok: false, error: 'Partide değilsin.' };
    const party = this.parties.get(pid);
    if (!party || party.leaderUserId !== actorUserId) {
      return { ok: false, error: 'Yalnızca parti lideri üye çıkarabilir.' };
    }
    if (targetUserId === actorUserId || !party.members.has(targetUserId)) {
      return { ok: false, error: 'Üye bulunamadı.' };
    }

    this.leaveParty(targetUserId);
    return { ok: true };
  }

  private addPlayerToParty(
    player: ConnectedPlayerIdentity,
    party: InternalParty
  ): { ok: boolean; party?: PartyState; error?: string } {
    if (!player.userId) return { ok: false, error: 'Geçersiz kullanıcı.' };
    if (party.members.has(player.userId)) {
      return { ok: true, party: this.serialize(party) };
    }
    if (party.members.size >= MAX_PARTY_SIZE) {
      return { ok: false, error: 'Parti dolu (maksimum 5 kişi).' };
    }

    // Leave previous party if in another one
    this.leaveParty(player.userId);

    party.members.set(player.userId, this.toMember(player, false));
    this.userToParty.set(player.userId, party.id);

    this.emitPartyState(party);
    return { ok: true, party: this.serialize(party) };
  }

  private toMember(identity: ConnectedPlayerIdentity, isLeader: boolean): PartyMemberDTO {
    return {
      userId: identity.userId!,
      username: identity.username,
      clubTag: identity.club?.tag ?? null,
      avatarColor: identity.avatarColor,
      jerseyNumber: identity.jerseyNumber,
      mmr: identity.mmr,
      championStreak: identity.championStreak,
      isLeader,
    };
  }

  private serialize(party: InternalParty): PartyState {
    return {
      id: party.id,
      code: party.code,
      leaderUserId: party.leaderUserId,
      maxSize: MAX_PARTY_SIZE,
      members: Array.from(party.members.values()).map((m) => ({
        ...m,
        isLeader: m.userId === party.leaderUserId,
      })),
    };
  }

  private emitPartyState(party: InternalParty): void {
    const state = this.serialize(party);
    for (const uid of party.members.keys()) {
      const sockId = presence.getSocketId(uid);
      if (sockId) {
        this.io.to(sockId).emit('party:state', state);
      }
    }
  }
}
