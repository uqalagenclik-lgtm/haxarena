import type {
  GameSnapshot,
  InputState,
  RoomPlayerSlot,
  RoomState,
  SoundEffectType,
} from '@haxarena/shared';
import type { TypedSocket } from '../services/socket';
import { hostTabKeepAlive } from './keepAlive';
import type { WorkerOutMessage } from './p2pHostWorker';
import {
  decodeInputPacket,
  decodePingPacket,
  decodeSnapshotBinary,
  encodeInputPacket,
  encodePingPacket,
  encodeSnapshotBinary,
  PKT_INPUT,
  PKT_PING,
  PKT_PONG,
  PKT_SNAPSHOT,
} from './p2pProtocol';

export type P2PConnectionStatus = 'P2P_HOST' | 'P2P_UDP' | 'P2P_CONNECTING' | 'P2P_RELAY';

export interface P2PTransportCallbacks {
  onSnapshot: (snap: GameSnapshot) => void;
  onSound: (sound: SoundEffectType) => void;
  onStatusChange: (status: P2PConnectionStatus, p2pPingMs: number | null) => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
  iceCandidatePoolSize: 4,
};

interface HostPeerLink {
  peerId: string;
  pc: RTCPeerConnection;
  fast: RTCDataChannel | null;
  reliable: RTCDataChannel | null;
  pendingIce: RTCIceCandidateInit[];
  remoteDescSet: boolean;
  useRelay: boolean;
  fallbackTimer: number | null;
}

type ReliableMessage =
  | { t: 'roster'; ids: string[] }
  | { t: 'sound'; sound: SoundEffectType };

/**
 * True WebRTC P2P Star-Topology Transport for Custom Rooms.
 * - Host runs 120 Hz PhysicsEngine inside an Alt-Tab-immune Web Worker + WebAudio keep-alive.
 * - Host gets literal 0 ms latency.
 * - Peers connect directly via WebRTC UDP DataChannel (ordered:false, maxRetransmits:0)
 *   for minimum possible ping (typically 8–25 ms in-region), with automatic WebSocket relay
 *   fallback if strict symmetric CGNAT/firewall blocks direct UDP.
 */
export class P2PTransport {
  private socket: TypedSocket;
  private localPlayerId: string;
  private callbacks: P2PTransportCallbacks;

  private room: RoomState | null = null;
  private isHost = false;
  private hostId: string | null = null;

  // Host state
  private worker: Worker | null = null;
  private hostPeers = new Map<string, HostPeerLink>();
  private rosterIds: string[] = [];
  private rosterKey = '';

  // Peer state
  private peerPc: RTCPeerConnection | null = null;
  private peerFast: RTCDataChannel | null = null;
  private peerReliable: RTCDataChannel | null = null;
  private peerPendingIce: RTCIceCandidateInit[] = [];
  private peerRemoteDescSet = false;
  private peerUseRelay = false;
  private peerFallbackTimer: number | null = null;
  private peerReadyTimer: number | null = null;
  private peerPingTimer: number | null = null;
  private peerInputHeartbeatTimer: number | null = null;
  private peerMetaById = new Map<string, RoomPlayerSlot>();
  private peerRosterIds: string[] = [];
  private lastLocalInput: InputState = {
    up: false,
    down: false,
    left: false,
    right: false,
    kick: false,
    powerKick: false,
    curve: 0,
    sprint: false,
  };
  private currentStatus: P2PConnectionStatus = 'P2P_CONNECTING';
  private currentPingMs: number | null = null;
  private destroyed = false;

  private boundOnSignal: (payload: {
    fromPlayerId: string;
    kind: 'ready' | 'offer' | 'answer' | 'ice';
    data: unknown;
  }) => void;
  private boundOnRelay: (payload: {
    fromPlayerId: string;
    channel: 'fast' | 'reliable';
    data: unknown;
  }) => void;

  constructor(
    socket: TypedSocket,
    localPlayerId: string,
    callbacks: P2PTransportCallbacks
  ) {
    this.socket = socket;
    this.localPlayerId = localPlayerId;
    this.callbacks = callbacks;

    this.boundOnSignal = (payload) => {
      void this.handleSignal(payload.fromPlayerId, payload.kind, payload.data);
    };
    this.boundOnRelay = (payload) => {
      this.handleRelay(payload.fromPlayerId, payload.channel, payload.data);
    };

    this.socket.on('p2p:signal', this.boundOnSignal);
    this.socket.on('p2p:relay', this.boundOnRelay);
  }

  public syncRoom(room: RoomState): void {
    if (this.destroyed) return;
    this.room = room;

    const nextIsHost = room.hostId === this.localPlayerId;
    const hostChanged = this.hostId !== room.hostId;
    const roleChanged = this.isHost !== nextIsHost;

    // Keep player metadata map fresh for binary snapshot decoding
    this.peerMetaById.clear();
    for (const p of room.players) {
      this.peerMetaById.set(p.id, p);
    }

    if (roleChanged || hostChanged) {
      this.teardownConnections();
      this.isHost = nextIsHost;
      this.hostId = room.hostId;
      if (this.isHost) {
        this.bootHostWorker();
        this.emitStatus('P2P_HOST', 0);
      } else {
        this.bootPeerMode();
        this.emitStatus('P2P_CONNECTING', null);
      }
    }

    if (this.isHost) {
      // Update compact roster index table
      const nextIds = room.players.map((p) => p.id);
      const nextKey = nextIds.join('|');
      const rosterChanged = nextKey !== this.rosterKey;
      if (rosterChanged) {
        this.rosterIds = nextIds;
        this.rosterKey = nextKey;
      }

      // Sync room into 120 Hz Web Worker
      this.worker?.postMessage({ type: 'syncRoom', room });

      // Ensure a WebRTC link exists for every connected human peer
      const wantedPeers = new Set<string>();
      for (const p of room.players) {
        if (!p.isBot && p.connected && p.id !== this.localPlayerId) {
          wantedPeers.add(p.id);
          if (!this.hostPeers.has(p.id)) {
            void this.createHostPeerLink(p.id);
          } else if (rosterChanged) {
            this.sendReliableToPeer(this.hostPeers.get(p.id)!, {
              t: 'roster',
              ids: this.rosterIds,
            });
          }
        }
      }
      for (const [peerId] of Array.from(this.hostPeers.entries())) {
        if (!wantedPeers.has(peerId)) {
          this.closeHostPeer(peerId);
        }
      }
    } else {
      // Peer fallback roster in case snapshot arrives before reliable roster packet
      if (this.peerRosterIds.length === 0) {
        this.peerRosterIds = room.players.map((p) => p.id);
      }
    }
  }

  public sendInput(input: InputState): void {
    if (this.destroyed) return;
    this.lastLocalInput = input;

    if (this.isHost) {
      // 0 ms direct in-memory input to Host's own 120 Hz Web Worker!
      this.worker?.postMessage({
        type: 'input',
        playerId: this.localPlayerId,
        input,
      });
      return;
    }

    this.transmitPeerInput(input);
  }

  private transmitPeerInput(input: InputState): void {
    const pkt = encodeInputPacket(input);
    if (this.peerFast && this.peerFast.readyState === 'open') {
      try {
        this.peerFast.send(pkt);
        return;
      } catch {
        // fall through to relay
      }
    }
    if (this.peerUseRelay && this.hostId) {
      this.socket.emit('p2p:relay', {
        targetPlayerId: this.hostId,
        channel: 'fast',
        data: Array.from(new Uint8Array(pkt)),
      });
    }
  }

  private emitStatus(status: P2PConnectionStatus, pingMs: number | null): void {
    this.currentStatus = status;
    this.currentPingMs = pingMs;
    this.callbacks.onStatusChange(status, pingMs);
    if (pingMs !== null) {
      this.socket.emit('ping:report', pingMs);
    }
  }

  // ==================== HOST MODE ====================

  private bootHostWorker(): void {
    if (this.worker) return;
    hostTabKeepAlive.start();

    const worker = new Worker(new URL('./p2pHostWorker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (ev: MessageEvent<WorkerOutMessage>) => {
      if (this.destroyed) return;
      const msg = ev.data;
      if (msg.type === 'snapshot') {
        // 1. Instant 0 ms local render for Host
        this.callbacks.onSnapshot(msg.snapshot);

        // 2. Encode compact binary snapshot ONCE and fan out over UDP to all peers
        if (this.hostPeers.size > 0) {
          const bin = encodeSnapshotBinary(msg.snapshot, this.rosterIds);
          let relayArr: number[] | null = null;
          for (const link of this.hostPeers.values()) {
            if (link.fast && link.fast.readyState === 'open') {
              // Backpressure guard: drop stale frame rather than building latency queue
              if (link.fast.bufferedAmount < 16384) {
                try {
                  link.fast.send(bin);
                } catch {
                  // ignore transient send errors
                }
              }
            } else if (link.useRelay) {
              if (!relayArr) relayArr = Array.from(new Uint8Array(bin));
              this.socket.emit('p2p:relay', {
                targetPlayerId: link.peerId,
                channel: 'fast',
                data: relayArr,
              });
            }
          }
        }
      } else if (msg.type === 'sound') {
        this.callbacks.onSound(msg.sound);
        for (const link of this.hostPeers.values()) {
          this.sendReliableToPeer(link, { t: 'sound', sound: msg.sound });
        }
      } else if (msg.type === 'goal') {
        this.socket.emit('p2p:matchEvent', {
          type: 'goal',
          redScore: msg.redScore,
          blueScore: msg.blueScore,
          timeRemainingSec: msg.timeRemainingSec,
          isOvertime: msg.isOvertime,
          goal: msg.goal,
        });
      } else if (msg.type === 'ended') {
        this.socket.emit('p2p:matchEvent', {
          type: 'ended',
          redScore: msg.redScore,
          blueScore: msg.blueScore,
          timeRemainingSec: msg.timeRemainingSec,
          isOvertime: msg.isOvertime,
          winnerTeam: msg.winnerTeam,
          summary: msg.summary,
        });
      }
    };
    this.worker = worker;
  }

  private async createHostPeerLink(peerId: string): Promise<void> {
    this.closeHostPeer(peerId);

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const link: HostPeerLink = {
      peerId,
      pc,
      fast: null,
      reliable: null,
      pendingIce: [],
      remoteDescSet: false,
      useRelay: false,
      fallbackTimer: null,
    };
    this.hostPeers.set(peerId, link);

    // Pure UDP fire-and-forget DataChannel for inputs, snapshots & pings
    const fast = pc.createDataChannel('fast', {
      ordered: false,
      maxRetransmits: 0,
    });
    fast.binaryType = 'arraybuffer';
    link.fast = fast;

    // Reliable DataChannel for roster table & sound triggers
    const reliable = pc.createDataChannel('reliable', { ordered: true });
    link.reliable = reliable;

    fast.onopen = () => {
      link.useRelay = false;
      if (link.fallbackTimer !== null) {
        window.clearTimeout(link.fallbackTimer);
        link.fallbackTimer = null;
      }
    };

    fast.onmessage = (ev) => {
      if (ev.data instanceof ArrayBuffer) {
        this.handleHostFastPacket(peerId, ev.data, link);
      }
    };

    reliable.onopen = () => {
      this.sendReliableToPeer(link, { t: 'roster', ids: this.rosterIds });
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.socket.emit('p2p:signal', {
          targetPlayerId: peerId,
          kind: 'ice',
          data: ev.candidate.toJSON(),
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
        link.useRelay = true;
        this.sendReliableToPeer(link, { t: 'roster', ids: this.rosterIds });
      }
    };

    // If direct UDP doesn't open within 4.2s (strict CGNAT/firewall), enable automatic relay fallback
    link.fallbackTimer = window.setTimeout(() => {
      if (!link.fast || link.fast.readyState !== 'open') {
        link.useRelay = true;
        this.sendReliableToPeer(link, { t: 'roster', ids: this.rosterIds });
      }
    }, 4200);

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.socket.emit('p2p:signal', {
        targetPlayerId: peerId,
        kind: 'offer',
        data: offer,
      });
    } catch {
      link.useRelay = true;
    }
  }

  private handleHostFastPacket(
    peerId: string,
    buf: ArrayBuffer | Uint8Array,
    link: HostPeerLink
  ): void {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (u8.byteLength === 0) return;
    const pktType = u8[0];

    if (pktType === PKT_INPUT) {
      const input = decodeInputPacket(u8);
      if (input) {
        this.worker?.postMessage({ type: 'input', playerId: peerId, input });
      }
    } else if (pktType === PKT_PING) {
      const ping = decodePingPacket(u8);
      if (ping) {
        const pong = encodePingPacket(PKT_PONG, ping.ts);
        if (link.fast && link.fast.readyState === 'open') {
          try {
            link.fast.send(pong);
            return;
          } catch {
            // fallback
          }
        }
        if (link.useRelay) {
          this.socket.emit('p2p:relay', {
            targetPlayerId: peerId,
            channel: 'fast',
            data: Array.from(new Uint8Array(pong)),
          });
        }
      }
    }
  }

  private sendReliableToPeer(link: HostPeerLink, msg: ReliableMessage): void {
    if (link.reliable && link.reliable.readyState === 'open') {
      try {
        link.reliable.send(JSON.stringify(msg));
        return;
      } catch {
        // fallback
      }
    }
    if (link.useRelay) {
      this.socket.emit('p2p:relay', {
        targetPlayerId: link.peerId,
        channel: 'reliable',
        data: msg,
      });
    }
  }

  private closeHostPeer(peerId: string): void {
    const link = this.hostPeers.get(peerId);
    if (!link) return;
    if (link.fallbackTimer !== null) window.clearTimeout(link.fallbackTimer);
    try {
      link.fast?.close();
      link.reliable?.close();
      link.pc.close();
    } catch {
      // ignore
    }
    this.hostPeers.delete(peerId);
  }

  // ==================== PEER MODE ====================

  private bootPeerMode(): void {
    // Immediately tell the Host we are mounted and ready to receive a WebRTC Offer!
    // Fixes the race condition where Host sent offer before Peer's MatchView mounted.
    const sendReady = () => {
      if (this.destroyed || this.isHost || !this.hostId) return;
      if (this.peerFast && this.peerFast.readyState === 'open') {
        if (this.peerReadyTimer !== null) {
          window.clearInterval(this.peerReadyTimer);
          this.peerReadyTimer = null;
        }
        return;
      }
      this.socket.emit('p2p:signal', {
        targetPlayerId: this.hostId,
        kind: 'ready',
        data: null,
      });
    };
    sendReady();
    let readyAttempts = 0;
    this.peerReadyTimer = window.setInterval(() => {
      readyAttempts++;
      if (readyAttempts >= 5 || (this.peerFast && this.peerFast.readyState === 'open')) {
        if (this.peerReadyTimer !== null) {
          window.clearInterval(this.peerReadyTimer);
          this.peerReadyTimer = null;
        }
        return;
      }
      sendReady();
    }, 900);

    // Fallback timer: if Host's direct UDP channel doesn't open within 2.8s, bridge via relay
    // (still auto-upgrades to direct P2P UDP the moment ICE finishes!)
    this.peerFallbackTimer = window.setTimeout(() => {
      if (!this.peerFast || this.peerFast.readyState !== 'open') {
        this.peerUseRelay = true;
        this.emitStatus('P2P_RELAY', this.currentPingMs);
      }
    }, 2800);

    // Direct UDP RTT ping every 1.5s
    this.peerPingTimer = window.setInterval(() => {
      const nowMs = Math.round(performance.now()) >>> 0;
      const pkt = encodePingPacket(PKT_PING, nowMs);
      if (this.peerFast && this.peerFast.readyState === 'open') {
        try {
          this.peerFast.send(pkt);
          return;
        } catch {
          // ignore
        }
      }
      if (this.peerUseRelay && this.hostId) {
        this.socket.emit('p2p:relay', {
          targetPlayerId: this.hostId,
          channel: 'fast',
          data: Array.from(new Uint8Array(pkt)),
        });
      }
    }, 1500);

    // 15 Hz safety input heartbeat so even a dropped UDP packet recovers immediately
    this.peerInputHeartbeatTimer = window.setInterval(() => {
      if (!this.isHost) {
        this.transmitPeerInput(this.lastLocalInput);
      }
    }, 66);
  }

  private attachPeerDataChannel(ch: RTCDataChannel): void {
    if (ch.label === 'fast') {
      ch.binaryType = 'arraybuffer';
      this.peerFast = ch;
      ch.onopen = () => {
        this.peerUseRelay = false;
        if (this.peerFallbackTimer !== null) {
          window.clearTimeout(this.peerFallbackTimer);
          this.peerFallbackTimer = null;
        }
        if (this.peerReadyTimer !== null) {
          window.clearInterval(this.peerReadyTimer);
          this.peerReadyTimer = null;
        }
        this.emitStatus('P2P_UDP', this.currentPingMs);
        // Immediate ping probe on open
        try {
          ch.send(encodePingPacket(PKT_PING, Math.round(performance.now()) >>> 0));
        } catch {
          // ignore
        }
      };
      ch.onmessage = (ev) => {
        if (ev.data instanceof ArrayBuffer) {
          this.handlePeerFastPacket(ev.data);
        }
      };
      ch.onclose = () => {
        if (!this.destroyed && !this.isHost) {
          this.peerUseRelay = true;
          this.emitStatus('P2P_RELAY', this.currentPingMs);
        }
      };
    } else if (ch.label === 'reliable') {
      this.peerReliable = ch;
      ch.onmessage = (ev) => {
        if (typeof ev.data === 'string') {
          try {
            const parsed = JSON.parse(ev.data) as ReliableMessage;
            this.handlePeerReliableMessage(parsed);
          } catch {
            // ignore
          }
        }
      };
    }
  }

  private handlePeerFastPacket(buf: ArrayBuffer | Uint8Array): void {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (u8.byteLength === 0) return;
    const pktType = u8[0];

    if (pktType === PKT_SNAPSHOT) {
      const snap = decodeSnapshotBinary(u8, this.peerRosterIds, this.peerMetaById);
      if (snap) {
        this.callbacks.onSnapshot(snap);
      }
    } else if (pktType === PKT_PONG) {
      const pong = decodePingPacket(u8);
      if (pong) {
        const nowMs = Math.round(performance.now()) >>> 0;
        const rtt = Math.max(1, Math.min(999, (nowMs - pong.ts) >>> 0));
        this.emitStatus(
          this.peerFast && this.peerFast.readyState === 'open' ? 'P2P_UDP' : 'P2P_RELAY',
          rtt
        );
      }
    }
  }

  private handlePeerReliableMessage(msg: ReliableMessage): void {
    if (msg.t === 'roster' && Array.isArray(msg.ids)) {
      this.peerRosterIds = msg.ids;
    } else if (msg.t === 'sound' && msg.sound) {
      this.callbacks.onSound(msg.sound);
    }
  }

  // ==================== SIGNALING & RELAY ====================

  private async handleSignal(
    fromPlayerId: string,
    kind: 'ready' | 'offer' | 'answer' | 'ice',
    data: unknown
  ): Promise<void> {
    if (this.destroyed) return;

    if (this.isHost) {
      if (kind === 'ready') {
        const existing = this.hostPeers.get(fromPlayerId);
        // Peer just mounted & asked for an offer — if UDP isn't already open, send fresh offer now!
        if (!existing || !existing.fast || existing.fast.readyState !== 'open') {
          void this.createHostPeerLink(fromPlayerId);
        }
        return;
      }
      const link = this.hostPeers.get(fromPlayerId);
      if (!link) return;
      try {
        if (kind === 'answer') {
          await link.pc.setRemoteDescription(data as RTCSessionDescriptionInit);
          link.remoteDescSet = true;
          for (const cand of link.pendingIce) {
            await link.pc.addIceCandidate(cand).catch(() => {});
          }
          link.pendingIce = [];
        } else if (kind === 'ice') {
          const cand = data as RTCIceCandidateInit;
          if (link.remoteDescSet) {
            await link.pc.addIceCandidate(cand).catch(() => {});
          } else {
            link.pendingIce.push(cand);
          }
        }
      } catch {
        link.useRelay = true;
      }
      return;
    }

    // Peer side: only accept signals from current room Host
    if (fromPlayerId !== this.hostId) return;

    try {
      if (kind === 'offer') {
        if (this.peerPc) {
          try {
            this.peerPc.close();
          } catch {
            // ignore
          }
        }
        const pc = new RTCPeerConnection(RTC_CONFIG);
        this.peerPc = pc;
        this.peerRemoteDescSet = false;
        this.peerPendingIce = [];

        pc.ondatachannel = (ev) => {
          this.attachPeerDataChannel(ev.channel);
        };
        pc.onicecandidate = (ev) => {
          if (ev.candidate && this.hostId) {
            this.socket.emit('p2p:signal', {
              targetPlayerId: this.hostId,
              kind: 'ice',
              data: ev.candidate.toJSON(),
            });
          }
        };
        pc.oniceconnectionstatechange = () => {
          if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
            this.peerUseRelay = true;
            this.emitStatus('P2P_RELAY', this.currentPingMs);
          }
        };

        await pc.setRemoteDescription(data as RTCSessionDescriptionInit);
        this.peerRemoteDescSet = true;
        for (const cand of this.peerPendingIce) {
          await pc.addIceCandidate(cand).catch(() => {});
        }
        this.peerPendingIce = [];

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.socket.emit('p2p:signal', {
          targetPlayerId: fromPlayerId,
          kind: 'answer',
          data: answer,
        });
      } else if (kind === 'ice') {
        const cand = data as RTCIceCandidateInit;
        if (this.peerPc && this.peerRemoteDescSet) {
          await this.peerPc.addIceCandidate(cand).catch(() => {});
        } else {
          this.peerPendingIce.push(cand);
        }
      }
    } catch {
      this.peerUseRelay = true;
      this.emitStatus('P2P_RELAY', this.currentPingMs);
    }
  }

  private handleRelay(
    fromPlayerId: string,
    channel: 'fast' | 'reliable',
    data: unknown
  ): void {
    if (this.destroyed) return;
    if (this.isHost) {
      const link = this.hostPeers.get(fromPlayerId);
      if (!link) return;
      if (channel === 'fast' && Array.isArray(data)) {
        this.handleHostFastPacket(fromPlayerId, new Uint8Array(data as number[]), link);
      }
    } else if (fromPlayerId === this.hostId) {
      if (channel === 'fast' && Array.isArray(data)) {
        this.handlePeerFastPacket(new Uint8Array(data as number[]));
      } else if (channel === 'reliable' && data && typeof data === 'object') {
        this.handlePeerReliableMessage(data as ReliableMessage);
      }
    }
  }

  // ==================== CLEANUP ====================

  private teardownConnections(): void {
    if (this.worker) {
      this.worker.postMessage({ type: 'stop' });
      this.worker.terminate();
      this.worker = null;
    }
    hostTabKeepAlive.stop();

    for (const peerId of Array.from(this.hostPeers.keys())) {
      this.closeHostPeer(peerId);
    }

    if (this.peerFallbackTimer !== null) {
      window.clearTimeout(this.peerFallbackTimer);
      this.peerFallbackTimer = null;
    }
    if (this.peerReadyTimer !== null) {
      window.clearInterval(this.peerReadyTimer);
      this.peerReadyTimer = null;
    }
    if (this.peerPingTimer !== null) {
      window.clearInterval(this.peerPingTimer);
      this.peerPingTimer = null;
    }
    if (this.peerInputHeartbeatTimer !== null) {
      window.clearInterval(this.peerInputHeartbeatTimer);
      this.peerInputHeartbeatTimer = null;
    }
    try {
      this.peerFast?.close();
      this.peerReliable?.close();
      this.peerPc?.close();
    } catch {
      // ignore
    }
    this.peerFast = null;
    this.peerReliable = null;
    this.peerPc = null;
    this.peerPendingIce = [];
    this.peerRemoteDescSet = false;
    this.peerUseRelay = false;
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.socket.off('p2p:signal', this.boundOnSignal);
    this.socket.off('p2p:relay', this.boundOnRelay);
    this.teardownConnections();
  }
}
