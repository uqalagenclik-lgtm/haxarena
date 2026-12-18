import {
  PHYSICS,
  STADIUMS,
  type ClubBadge,
  type GameSnapshot,
  type GoalCelebrationId,
  type InputState,
  type PlayerEntitySnapshot,
  type StadiumSize,
  type StadiumThemeId,
  type TeamQuickChatEvent,
  type VisualImpactEvent,
} from '@haxarena/shared';
import { drawChampionDiscAura, drawInDiscChampionCup } from './championCupCanvas';

export type CameraZoomMode = 'close' | 'normal' | 'wide';

interface BufferedSnapshot {
  receivedAt: number;
  snapshot: GameSnapshot;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape: 'circle' | 'rect' | 'spark';
  rotation: number;
  vRot: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

interface SnowFlake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  drift: number;
}

export class CanvasRenderer {
  private buffer: BufferedSnapshot[] = [];
  private avgIntervalMs = 17;
  private lastReceivedAt = 0;

  // Smooth camera tracking
  private camX = 0;
  private camY = 0;

  // VFX state
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private ballTrail: Array<{ x: number; y: number }> = [];
  private snowFlakes: SnowFlake[] = [];
  private seenImpactIds: Set<number> = new Set();
  private shakeIntensity = 0;
  private goalFlashAlpha = 0;
  private goalFlashSide: 'RED' | 'BLUE' | null = null;

  // Instant Goal Replay ring buffer
  private replayHistory: GameSnapshot[] = [];
  private replayFrames: GameSnapshot[] = [];
  private replayStartedAt = 0;
  private lastPhase: string = 'WAITING';

  // Floating in-game chat & team quick-chat speech bubbles (2s fade, full history stays in bottom-left chat)
  private quickChatBubbles = new Map<
    string,
    { text: string; team: 'RED' | 'BLUE'; isTeamOnly: boolean; createdAt: number; expiresAt: number }
  >();

  // 0ms Client-Side Prediction state for local player (instant HaxBall feel on online servers!)
  private localInput: InputState = {
    up: false,
    down: false,
    left: false,
    right: false,
    kick: false,
    sprint: false,
  };
  private localCanControl = false;
  private pred = {
    initialized: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    lastNow: 0,
    accMs: 0,
    lastSnapTick: -1,
  };

  public setLocalInput(input: InputState, canControl: boolean): void {
    this.localInput = input;
    this.localCanControl = canControl;
    if (!canControl) {
      this.pred.initialized = false;
    }
  }

  constructor() {
    for (let i = 0; i < 70; i++) {
      this.snowFlakes.push({
        x: (Math.random() - 0.5) * 1600,
        y: (Math.random() - 0.5) * 800,
        r: 1.4 + Math.random() * 2.2,
        speedY: 0.35 + Math.random() * 0.7,
        drift: (Math.random() - 0.5) * 0.4,
      });
    }
  }

  public pushSnapshot(snapshot: GameSnapshot): void {
    const now = performance.now();
    if (this.lastReceivedAt > 0) {
      const delta = now - this.lastReceivedAt;
      if (delta > 5 && delta < 160) {
        this.avgIntervalMs = this.avgIntervalMs * 0.85 + delta * 0.15;
      }
    }
    this.lastReceivedAt = now;
    this.buffer.push({ receivedAt: now, snapshot });
    if (this.buffer.length > 8) {
      this.buffer.shift();
    }

    // Track rolling replay history during active play (145 frames @ 60 Hz ≈ 2.4s)
    if (snapshot.phase === 'PLAYING' || snapshot.phase === 'OVERTIME' || snapshot.phase === 'KICKOFF') {
      this.replayHistory.push(snapshot);
      if (this.replayHistory.length > 145) {
        this.replayHistory.shift();
      }
      this.replayFrames = [];
    } else if (snapshot.phase === 'GOAL_SCORED') {
      if (this.lastPhase !== 'GOAL_SCORED') {
        this.replayFrames = [...this.replayHistory.slice(-132), snapshot];
        this.replayStartedAt = now;
      } else if (this.replayFrames.length < 155) {
        this.replayFrames.push(snapshot);
      }
    } else {
      this.replayFrames = [];
    }
    this.lastPhase = snapshot.phase;

    if (snapshot.impacts) {
      for (const imp of snapshot.impacts) {
        if (!this.seenImpactIds.has(imp.id)) {
          this.seenImpactIds.add(imp.id);
          if (this.seenImpactIds.size > 120) {
            const first = this.seenImpactIds.values().next().value;
            if (first !== undefined) this.seenImpactIds.delete(first);
          }
          this.spawnImpact(imp);
        }
      }
    }
  }

  public clear(): void {
    this.buffer = [];
    this.particles = [];
    this.shockwaves = [];
    this.ballTrail = [];
    this.seenImpactIds.clear();
    this.replayHistory = [];
    this.replayFrames = [];
    this.quickChatBubbles.clear();
    this.avgIntervalMs = 17;
    this.lastReceivedAt = 0;
    this.pred.initialized = false;
    this.pred.lastSnapTick = -1;
    this.pred.accMs = 0;
    this.shakeIntensity = 0;
    this.goalFlashAlpha = 0;
    this.camX = 0;
    this.camY = 0;
  }

  public pushQuickChat(ev: TeamQuickChatEvent): void {
    this.pushChatBubble(ev.playerId, ev.text, ev.team, true, 2000);
  }

  public pushChatBubble(
    playerId: string,
    rawText: string,
    team: 'RED' | 'BLUE',
    isTeamOnly = false,
    durationMs = 2000
  ): void {
    const clean = rawText.trim().replace(/\s+/g, ' ');
    if (!clean) return;
    const text = clean.length > 36 ? `${clean.slice(0, 35)}…` : clean;
    const now = performance.now();
    this.quickChatBubbles.set(playerId, {
      text,
      team,
      isTeamOnly,
      createdAt: now,
      expiresAt: now + durationMs,
    });
  }

  private spawnImpact(imp: VisualImpactEvent): void {
    if (imp.type === 'kick') {
      // Ball kick VFX removed for clean classic HaxBall readability
      return;
    } else if (imp.type === 'post') {
      this.shakeIntensity = Math.max(this.shakeIntensity, 5 * (imp.intensity || 1));
      for (let i = 0; i < 18; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.6 + Math.random() * 4.2;
        this.particles.push({
          x: imp.x,
          y: imp.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 2.2 + Math.random() * 2,
          color: i % 2 === 0 ? '#ffffff' : '#fde047',
          alpha: 1,
          life: 0,
          maxLife: 18 + Math.random() * 14,
          shape: 'spark',
          rotation: ang,
          vRot: 0,
        });
      }
      this.shockwaves.push({
        x: imp.x,
        y: imp.y,
        radius: 8,
        maxRadius: 38,
        color: '#fef08a',
        lineWidth: 2.8,
        life: 0,
        maxLife: 15,
      });
    } else if (imp.type === 'goal') {
      this.shakeIntensity = 8;
      this.goalFlashAlpha = 0.85;
      this.goalFlashSide = imp.team === 'RED' ? 'BLUE' : 'RED';
      this.spawnGoalCelebration(imp.x, imp.y, imp.celebration || 'confetti', imp.team || 'RED');
    }
  }

  private spawnGoalCelebration(
    x: number,
    y: number,
    celebration: GoalCelebrationId,
    team: 'RED' | 'BLUE'
  ): void {
    const teamPalette =
      team === 'RED'
        ? ['#ef4444', '#f87171', '#facc15', '#ffffff']
        : ['#3b82f6', '#60a5fa', '#22d3ee', '#ffffff'];

    if (celebration === 'shockwave') {
      for (let r = 0; r < 3; r++) {
        this.shockwaves.push({
          x,
          y,
          radius: 12 + r * 14,
          maxRadius: 180 + r * 65,
          color: teamPalette[r % teamPalette.length],
          lineWidth: 5 - r,
          life: 0,
          maxLife: 34 + r * 8,
        });
      }
    }

    const palette =
      celebration === 'crown'
        ? ['#facc15', '#fde047', '#f59e0b', '#ffffff']
        : celebration === 'fireworks'
          ? ['#f43f5e', '#facc15', '#22d3ee', '#a855f7', '#10b981']
          : ['#ef4444', '#3b82f6', '#10b981', '#facc15', '#ec4899', '#ffffff'];

    const count = celebration === 'fireworks' ? 75 : 58;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.5 + Math.random() * (celebration === 'fireworks' ? 7.2 : 5.6);
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 28,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: celebration === 'confetti' ? 5.5 : 3.2 + Math.random() * 2.8,
        color: palette[i % palette.length],
        alpha: 1,
        life: 0,
        maxLife: 45 + Math.random() * 40,
        shape:
          celebration === 'confetti' ? 'rect' : celebration === 'fireworks' ? 'spark' : 'circle',
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
      });
    }
  }

  private getDisplaySnapshot(): { snap: GameSnapshot | null; isReplay: boolean } {
    const now = performance.now();
    const latest = this.buffer[this.buffer.length - 1]?.snapshot ?? null;

    if (
      latest &&
      latest.phase === 'GOAL_SCORED' &&
      this.replayFrames.length >= 20 &&
      now - this.replayStartedAt >= 1150
    ) {
      const replayElapsed = now - (this.replayStartedAt + 1150);
      const frameDurationMs = (1000 / PHYSICS.SNAPSHOT_RATE) * 1.15;
      const rawIdx = replayElapsed / frameDurationMs;
      const idx = Math.min(this.replayFrames.length - 2, Math.floor(rawIdx));
      const frac = Math.max(0, Math.min(1, rawIdx - idx));

      if (idx >= 0 && idx < this.replayFrames.length - 1) {
        return {
          snap: this.interpolatePair(this.replayFrames[idx], this.replayFrames[idx + 1], frac),
          isReplay: true,
        };
      }
      return {
        snap: this.replayFrames[this.replayFrames.length - 1],
        isReplay: true,
      };
    }

    return { snap: this.getInterpolatedSnapshot(), isReplay: false };
  }

  private interpolatePair(a: GameSnapshot, b: GameSnapshot, t: number): GameSnapshot {
    const prevMap = new Map(a.players.map((p) => [p.id, p]));
    const players: PlayerEntitySnapshot[] = b.players.map((pb) => {
      const pa = prevMap.get(pb.id);
      if (!pa) return pb;
      if (Math.hypot(pb.x - pa.x, pb.y - pa.y) > 85) return pb;
      return {
        ...pb,
        x: pa.x + (pb.x - pa.x) * t,
        y: pa.y + (pb.y - pa.y) * t,
      };
    });

    const ballJump = Math.hypot(b.ball.x - a.ball.x, b.ball.y - a.ball.y);
    return {
      ...b,
      ball:
        ballJump > 100
          ? b.ball
          : {
              ...b.ball,
              x: a.ball.x + (b.ball.x - a.ball.x) * t,
              y: a.ball.y + (b.ball.y - a.ball.y) * t,
            },
      players,
    };
  }

  private getInterpolatedSnapshot(): GameSnapshot | null {
    if (this.buffer.length === 0) return null;
    if (this.buffer.length === 1) return this.buffer[0].snapshot;

    const interpDelayMs = Math.min(34, Math.max(12, this.avgIntervalMs * 1.0));
    const renderTime = performance.now() - interpDelayMs;

    let a = this.buffer[0];
    let b = this.buffer[this.buffer.length - 1];

    if (renderTime <= a.receivedAt) return a.snapshot;

    if (renderTime >= b.receivedAt) {
      const dtMs = Math.min(35, renderTime - b.receivedAt);
      const dtTicks = dtMs / PHYSICS.TICK_MS;
      const snap = b.snapshot;
      return {
        ...snap,
        ball: {
          ...snap.ball,
          x: snap.ball.x + snap.ball.vx * dtTicks * 0.85,
          y: snap.ball.y + snap.ball.vy * dtTicks * 0.85,
        },
        players: snap.players.map((p) => ({
          ...p,
          x: p.x + p.vx * dtTicks * 0.85,
          y: p.y + p.vy * dtTicks * 0.85,
        })),
      };
    }

    for (let i = 0; i < this.buffer.length - 1; i++) {
      if (this.buffer[i].receivedAt <= renderTime && this.buffer[i + 1].receivedAt >= renderTime) {
        a = this.buffer[i];
        b = this.buffer[i + 1];
        break;
      }
    }

    const span = Math.max(1, b.receivedAt - a.receivedAt);
    const t = Math.max(0, Math.min(1, (renderTime - a.receivedAt) / span));
    return this.interpolatePair(a.snapshot, b.snapshot, t);
  }

  private stepVfx(snap: GameSnapshot | null, theme: StadiumThemeId): void {
    this.shakeIntensity *= 0.84;
    if (this.shakeIntensity < 0.2) this.shakeIntensity = 0;

    if (this.goalFlashAlpha > 0) {
      this.goalFlashAlpha = Math.max(0, this.goalFlashAlpha - 0.025);
    }

    if (snap) {
      if (this.ballTrail.length > 0) {
        this.ballTrail.length = 0;
      }

      for (const p of snap.players) {
        // Progressive blazing fire/spark particles emanating from the burning disc & in-disc cup!
        if (p.championStreak >= 5) {
          const streak = p.championStreak;
          const spawnCount = streak >= 50 ? 2 : 1;
          const spawnChance =
            streak >= 50 ? 0.92 : streak >= 25 ? 0.58 : streak >= 10 ? 0.3 : 0.12;

          for (let s = 0; s < spawnCount; s++) {
            if (Math.random() < spawnChance) {
              const angle = Math.random() * Math.PI * 2;
              const emitR =
                streak >= 25
                  ? PHYSICS.PLAYER_RADIUS * (0.55 + Math.random() * 0.65)
                  : PHYSICS.PLAYER_RADIUS * (0.35 + Math.random() * 0.55);
              const palette =
                streak >= 50
                  ? ['#ffffff', '#fef08a', '#fb923c', '#ef4444']
                  : streak >= 25
                    ? ['#fef08a', '#f97316', '#ef4444']
                    : streak >= 10
                      ? ['#fde047', '#fb923c', '#f59e0b']
                      : ['#fef08a', '#facc15'];

              this.particles.push({
                x: p.x + Math.cos(angle) * emitR,
                y: p.y + Math.sin(angle) * emitR,
                vx: Math.cos(angle) * (streak >= 50 ? 0.85 : 0.4) + (Math.random() - 0.5) * 0.6,
                vy: -(0.55 + Math.random() * (streak >= 50 ? 1.9 : 1.05)),
                size: streak >= 50 ? 2.7 + Math.random() * 2.1 : 1.7 + Math.random() * 1.5,
                color: palette[Math.floor(Math.random() * palette.length)],
                alpha: 1,
                life: 0,
                maxLife: streak >= 25 ? 18 + Math.random() * 12 : 14 + Math.random() * 10,
                shape: streak >= 25 ? 'spark' : 'circle',
                rotation: Math.random() * Math.PI,
                vRot: (Math.random() - 0.5) * 0.2,
              });
            }
          }
        }
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life++;
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      pt.rotation += pt.vRot;
      pt.alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life++;
      sw.radius = sw.radius + (sw.maxRadius - sw.radius) * 0.22;
      if (sw.life >= sw.maxLife) {
        this.shockwaves.splice(i, 1);
      }
    }

    if (theme === 'snow_pitch') {
      for (const sf of this.snowFlakes) {
        sf.y += sf.speedY;
        sf.x += sf.drift;
        if (sf.y > 420) {
          sf.y = -420;
          sf.x = (Math.random() - 0.5) * 1600;
        }
      }
    }
  }

  private stepLocalPrediction(
    liveLatest: GameSnapshot,
    serverMe: PlayerEntitySnapshot,
    otherPlayers: PlayerEntitySnapshot[],
    stadiumSize: StadiumSize
  ): { x: number; y: number; vx: number; vy: number } {
    const now = performance.now();
    const stadium = STADIUMS[stadiumSize];
    const r = PHYSICS.PLAYER_RADIUS;
    const postR = PHYSICS.POST_RADIUS;
    const minPlayerDist = r * 2;
    const {
      pitchHalfWidth: pw,
      goalHalfHeight: gh,
      outerHalfWidth: ow,
      outerHalfHeight: oh,
      centerCircleRadius: ccr,
    } = stadium;

    if (!this.pred.initialized) {
      this.pred.initialized = true;
      this.pred.x = serverMe.x;
      this.pred.y = serverMe.y;
      this.pred.vx = serverMe.vx;
      this.pred.vy = serverMe.vy;
      this.pred.lastNow = now;
      this.pred.accMs = 0;
      this.pred.lastSnapTick = liveLatest.tick;
      return this.pred;
    }

    // Reconcile smoothly whenever a newer authoritative snapshot arrives
    if (liveLatest.tick !== this.pred.lastSnapTick) {
      this.pred.lastSnapTick = liveLatest.tick;
      const errDist = Math.hypot(serverMe.x - this.pred.x, serverMe.y - this.pred.y);
      if (errDist > 52) {
        // Hard snap on kickoff / goal reset / respawn
        this.pred.x = serverMe.x;
        this.pred.y = serverMe.y;
        this.pred.vx = serverMe.vx;
        this.pred.vy = serverMe.vy;
      } else {
        // Smooth blend absorbs collisions/blocks without rubberbanding
        const blendPos = errDist > 18 ? 0.28 : 0.16;
        const blendVel = errDist > 18 ? 0.3 : 0.2;
        this.pred.x += (serverMe.x - this.pred.x) * blendPos;
        this.pred.y += (serverMe.y - this.pred.y) * blendPos;
        this.pred.vx += (serverMe.vx - this.pred.vx) * blendVel;
        this.pred.vy += (serverMe.vy - this.pred.vy) * blendVel;
      }
    }

    const dt = Math.min(48, Math.max(0, now - this.pred.lastNow));
    this.pred.lastNow = now;
    this.pred.accMs += dt;

    const posts = [
      { x: -pw, y: -gh },
      { x: -pw, y: gh },
      { x: pw, y: -gh },
      { x: pw, y: gh },
    ];

    let ix = 0;
    let iy = 0;
    if (this.localInput.left) ix -= 1;
    if (this.localInput.right) ix += 1;
    if (this.localInput.up) iy -= 1;
    if (this.localInput.down) iy += 1;
    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
    }

    const accel = this.localInput.kick ? PHYSICS.PLAYER_KICKING_ACCEL : PHYSICS.PLAYER_ACCEL;

    while (this.pred.accMs >= PHYSICS.TICK_MS) {
      this.pred.accMs -= PHYSICS.TICK_MS;

      if (ix !== 0 || iy !== 0) {
        this.pred.vx += ix * accel;
        this.pred.vy += iy * accel;
      }
      this.pred.vx *= PHYSICS.PLAYER_DAMPING;
      this.pred.vy *= PHYSICS.PLAYER_DAMPING;
      const spd = Math.hypot(this.pred.vx, this.pred.vy);
      if (spd > PHYSICS.PLAYER_MAX_SPEED) {
        this.pred.vx = (this.pred.vx / spd) * PHYSICS.PLAYER_MAX_SPEED;
        this.pred.vy = (this.pred.vy / spd) * PHYSICS.PLAYER_MAX_SPEED;
      }
      this.pred.x += this.pred.vx;
      this.pred.y += this.pred.vy;

      // Local player vs other players (prevents overlapping teammates/opponents)
      for (const other of otherPlayers) {
        const dx = this.pred.x - other.x;
        const dy = this.pred.y - other.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.0001 && dist < minPlayerDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          this.pred.x = other.x + nx * minPlayerDist;
          this.pred.y = other.y + ny * minPlayerDist;
          const rvx = this.pred.vx - other.vx;
          const rvy = this.pred.vy - other.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const j = -(1 + PHYSICS.PLAYER_PLAYER_BOUNCE) * vn * 0.5;
            this.pred.vx += j * nx;
            this.pred.vy += j * ny;
          }
        }
      }

      // Goalposts
      const minPPost = r + postR;
      for (const post of posts) {
        const pdx = this.pred.x - post.x;
        const pdy = this.pred.y - post.y;
        const pDist = Math.hypot(pdx, pdy);
        if (pDist > 0.0001 && pDist < minPPost) {
          const nx = pdx / pDist;
          const ny = pdy / pDist;
          this.pred.x = post.x + nx * minPPost;
          this.pred.y = post.y + ny * minPPost;
          const vn = this.pred.vx * nx + this.pred.vy * ny;
          if (vn < 0) {
            this.pred.vx -= (1 + PHYSICS.PLAYER_POST_BOUNCE) * vn * nx;
            this.pred.vy -= (1 + PHYSICS.PLAYER_POST_BOUNCE) * vn * ny;
          }
        }
      }

      // Outer stadium bounds
      if (this.pred.x < -ow + r) {
        this.pred.x = -ow + r;
        if (this.pred.vx < 0) this.pred.vx = 0;
      } else if (this.pred.x > ow - r) {
        this.pred.x = ow - r;
        if (this.pred.vx > 0) this.pred.vx = 0;
      }
      if (this.pred.y < -oh + r) {
        this.pred.y = -oh + r;
        if (this.pred.vy < 0) this.pred.vy = 0;
      } else if (this.pred.y > oh - r) {
        this.pred.y = oh - r;
        if (this.pred.vy > 0) this.pred.vy = 0;
      }

      // Kickoff barrier
      if (liveLatest.phase === 'KICKOFF' && !liveLatest.kickoffTouched && liveLatest.kickoffTeam) {
        const isOwner = serverMe.team === liveLatest.kickoffTeam;
        if (!isOwner) {
          if (serverMe.team === 'RED' && this.pred.x > -r) {
            this.pred.x = -r;
            if (this.pred.vx > 0) this.pred.vx = 0;
          } else if (serverMe.team === 'BLUE' && this.pred.x < r) {
            this.pred.x = r;
            if (this.pred.vx < 0) this.pred.vx = 0;
          }
          const dc = Math.hypot(this.pred.x, this.pred.y);
          const minC = ccr + r;
          if (dc < minC) {
            const nx = dc > 0.001 ? this.pred.x / dc : serverMe.team === 'RED' ? -1 : 1;
            const ny = dc > 0.001 ? this.pred.y / dc : 0;
            this.pred.x = nx * minC;
            this.pred.y = ny * minC;
            if (serverMe.team === 'RED' && this.pred.x > -r) this.pred.x = -r;
            if (serverMe.team === 'BLUE' && this.pred.x < r) this.pred.x = r;
          }
        } else {
          const dc = Math.hypot(this.pred.x, this.pred.y);
          if (dc > ccr - r) {
            if (serverMe.team === 'RED' && this.pred.x > -r) {
              this.pred.x = -r;
              if (this.pred.vx > 0) this.pred.vx = 0;
            } else if (serverMe.team === 'BLUE' && this.pred.x < r) {
              this.pred.x = r;
              if (this.pred.vx < 0) this.pred.vx = 0;
            }
          }
        }
      }
    }

    return this.pred;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    stadiumSize: StadiumSize,
    stadiumTheme: StadiumThemeId,
    localPlayerId: string | null,
    cameraZoom: CameraZoomMode = 'close',
    redClub?: ClubBadge | null,
    blueClub?: ClubBadge | null
  ): void {
    const stadium = STADIUMS[stadiumSize];
    const { snap: rawSnap, isReplay } = this.getDisplaySnapshot();
    const liveLatest = this.buffer[this.buffer.length - 1]?.snapshot ?? null;

    // Apply holistic 0ms Client-Side Prediction (player + other players + wall-safe zero-overlap ball)
    let snap = rawSnap;
    if (
      !isReplay &&
      rawSnap &&
      liveLatest &&
      localPlayerId &&
      this.localCanControl &&
      liveLatest.phase !== 'FINISHED' &&
      liveLatest.phase !== 'GOAL_SCORED'
    ) {
      const serverMe = liveLatest.players.find((p) => p.id === localPlayerId);
      if (serverMe) {
        const otherPlayers = rawSnap.players.filter((p) => p.id !== localPlayerId);
        const predicted = this.stepLocalPrediction(liveLatest, serverMe, otherPlayers, stadiumSize);

        // Zero-overlap wall-safe visual contact between predicted local player and ball
        let renderBallX = rawSnap.ball.x;
        let renderBallY = rawSnap.ball.y;
        let renderPlayerX = predicted.x;
        let renderPlayerY = predicted.y;
        const pR = PHYSICS.PLAYER_RADIUS;
        const bR = PHYSICS.BALL_RADIUS;
        const postR = PHYSICS.POST_RADIUS;
        const minPB = pR + bR;
        const bdx = renderBallX - renderPlayerX;
        const bdy = renderBallY - renderPlayerY;
        const bDist = Math.hypot(bdx, bdy);

        if (bDist > 0.0001 && bDist < minPB) {
          const nx = bdx / bDist;
          const ny = bdy / bDist;
          renderBallX = renderPlayerX + nx * minPB;
          renderBallY = renderPlayerY + ny * minPB;

          // Keep visually nudged ball strictly inside pitch walls, goalposts & goal cages
          const { pitchHalfWidth: pw, pitchHalfHeight: ph, goalHalfHeight: gh, goalDepth: gd, outerHalfWidth: ow, outerHalfHeight: oh } = stadium;
          let hitConstraint = false;
          if (renderBallY < -ph + bR) {
            renderBallY = -ph + bR;
            hitConstraint = true;
          } else if (renderBallY > ph - bR) {
            renderBallY = ph - bR;
            hitConstraint = true;
          }

          if (Math.abs(renderBallY) >= gh) {
            if (renderBallX < -pw + bR) {
              renderBallX = -pw + bR;
              hitConstraint = true;
            } else if (renderBallX > pw - bR) {
              renderBallX = pw - bR;
              hitConstraint = true;
            }
          } else if (Math.abs(renderBallX) > pw) {
            if (renderBallX < -pw - gd + bR) {
              renderBallX = -pw - gd + bR;
              hitConstraint = true;
            } else if (renderBallX > pw + gd - bR) {
              renderBallX = pw + gd - bR;
              hitConstraint = true;
            }
            if (renderBallY < -gh + bR) {
              renderBallY = -gh + bR;
              hitConstraint = true;
            } else if (renderBallY > gh - bR) {
              renderBallY = gh - bR;
              hitConstraint = true;
            }
          }

          const posts = [
            { x: -pw, y: -gh },
            { x: -pw, y: gh },
            { x: pw, y: -gh },
            { x: pw, y: gh },
          ];
          const minBPost = bR + postR;
          for (const post of posts) {
            const pdx = renderBallX - post.x;
            const pdy = renderBallY - post.y;
            const pd = Math.hypot(pdx, pdy);
            if (pd > 0.0001 && pd < minBPost) {
              renderBallX = post.x + (pdx / pd) * minBPost;
              renderBallY = post.y + (pdy / pd) * minBPost;
              hitConstraint = true;
            }
          }

          // If wall/post clamped the ball back into the player, push player cleanly back out
          if (hitConstraint) {
            const rdx = renderBallX - renderPlayerX;
            const rdy = renderBallY - renderPlayerY;
            const rDist = Math.hypot(rdx, rdy);
            if (rDist > 0.0001 && rDist < minPB) {
              renderPlayerX = renderBallX - (rdx / rDist) * minPB;
              renderPlayerY = renderBallY - (rdy / rDist) * minPB;
              renderPlayerX = Math.max(-ow + pR, Math.min(ow - pR, renderPlayerX));
              renderPlayerY = Math.max(-oh + pR, Math.min(oh - pR, renderPlayerY));
              this.pred.x = renderPlayerX;
              this.pred.y = renderPlayerY;
            }
          }
        }

        snap = {
          ...rawSnap,
          ball: {
            ...rawSnap.ball,
            x: renderBallX,
            y: renderBallY,
          },
          players: rawSnap.players.map((p) =>
            p.id === localPlayerId
              ? {
                  ...p,
                  x: renderPlayerX,
                  y: renderPlayerY,
                  vx: predicted.vx,
                  vy: predicted.vy,
                  kickActive: p.kickActive || this.localInput.kick,
                }
              : p
          ),
        };
      } else {
        this.pred.initialized = false;
      }
    } else if (liveLatest?.phase === 'GOAL_SCORED' || liveLatest?.phase === 'FINISHED') {
      this.pred.initialized = false;
    }

    this.stepVfx(snap, stadiumTheme);

    ctx.save();

    // 1. Full-bleed seamless stadium apron (deep eye-friendly dark night pitch by default)
    const apronColors: Record<StadiumThemeId, string> = {
      classic_day: '#4d6a45',
      night_arena: '#091512',
      futsal_court: '#3d2514',
      snow_pitch: '#3c5766',
    };
    ctx.fillStyle = apronColors[stadiumTheme];
    ctx.fillRect(0, 0, width, height);

    const {
      pitchHalfWidth: pw,
      pitchHalfHeight: ph,
      outerHalfWidth: ow,
      outerHalfHeight: oh,
      goalHalfHeight: gh,
      goalDepth: gd,
      centerCircleRadius: ccr,
      penaltyWidth: penW,
      penaltyHalfHeight: penH,
    } = stadium;

    // 2. Closer, bolder camera scale (fits playable pitch + goals tightly and clearly!)
    const baseWorldW = (pw + gd + 42) * 2;
    const baseWorldH = (ph + 44) * 2;
    const fitScale = Math.min(width / baseWorldW, height / baseWorldH);

    const zoomMult =
      cameraZoom === 'close' ? 1.18 : cameraZoom === 'wide' ? 0.9 : 1.03;
    const scale = fitScale * zoomMult;

    // Smooth camera follow (keeps ball & local player centered cleanly when zoomed close)
    const halfViewWorldW = width / (2 * scale);
    const halfViewWorldH = height / (2 * scale);
    const maxCamX = Math.max(0, ow - halfViewWorldW + 20);
    const maxCamY = Math.max(0, oh - halfViewWorldH + 20);

    let targetCamX = 0;
    let targetCamY = 0;
    if (snap && (maxCamX > 1 || maxCamY > 1)) {
      const localP = snap.players.find((p) => p.id === localPlayerId);
      if (localP) {
        targetCamX = localP.x * 0.48 + snap.ball.x * 0.52;
        targetCamY = localP.y * 0.48 + snap.ball.y * 0.52;
      } else {
        targetCamX = snap.ball.x * 0.7;
        targetCamY = snap.ball.y * 0.7;
      }
      targetCamX = Math.max(-maxCamX, Math.min(maxCamX, targetCamX));
      targetCamY = Math.max(-maxCamY, Math.min(maxCamY, targetCamY));
    }

    this.camX += (targetCamX - this.camX) * 0.14;
    this.camY += (targetCamY - this.camY) * 0.14;

    const shakeX = !isReplay && this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
    const shakeY = !isReplay && this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;

    ctx.translate(width / 2 + shakeX, height / 2 + shakeY);
    ctx.scale(scale, scale);
    ctx.translate(-this.camX, -this.camY);

    // 3. Pitch Surface (Crisp Diagonal Haxball Grass Stripes on Classic!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(-pw, -ph, pw * 2, ph * 2);
    ctx.clip();

    if (stadiumTheme === 'futsal_court') {
      const plankRows = 14;
      const rowH = (ph * 2) / plankRows;
      for (let i = 0; i < plankRows; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#a96d35' : '#965e2b';
        ctx.fillRect(-pw, -ph + i * rowH, pw * 2, rowH + 0.5);
      }
    } else if (stadiumTheme === 'classic_day') {
      // Iconic crisp Haxball diagonal stripes!
      ctx.fillStyle = '#6f9660';
      ctx.fillRect(-pw, -ph, pw * 2, ph * 2);

      ctx.fillStyle = '#78a268';
      const diagW = 58;
      for (let x = -pw - ph * 2; x < pw + ph * 2; x += diagW * 2) {
        ctx.beginPath();
        ctx.moveTo(x, ph);
        ctx.lineTo(x + diagW, ph);
        ctx.lineTo(x + diagW + ph * 2, -ph);
        ctx.lineTo(x + ph * 2, -ph);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      const stripeCount = 12;
      const stripeW = (pw * 2) / stripeCount;
      const stripeA = stadiumTheme === 'night_arena' ? '#103123' : '#587c8a';
      const stripeB = stadiumTheme === 'night_arena' ? '#0d291d' : '#4e717f';
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB;
        ctx.fillRect(-pw + i * stripeW, -ph, stripeW + 0.5, ph * 2);
      }
    }

    // Subtle soft night arena corner floodlights (easy on the eyes)
    if (stadiumTheme === 'night_arena') {
      const corners = [
        [-pw, -ph],
        [pw, -ph],
        [-pw, ph],
        [pw, ph],
      ];
      for (const [cx, cy] of corners) {
        const light = ctx.createRadialGradient(cx, cy, 10, cx, cy, pw * 0.72);
        light.addColorStop(0, 'rgba(186, 230, 253, 0.07)');
        light.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.fillStyle = light;
        ctx.fillRect(-pw, -ph, pw * 2, ph * 2);
      }
    }
    ctx.restore();

    // 4. Crisp High-Contrast Pitch Lines (soft off-white so it never strains eyes)
    const lineColor =
      stadiumTheme === 'classic_day'
        ? '#c3d9bc'
        : stadiumTheme === 'futsal_court'
          ? 'rgba(255, 251, 235, 0.82)'
          : 'rgba(220, 238, 229, 0.72)';

    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 3.2;

    // Outer pitch rectangle
    ctx.beginPath();
    ctx.moveTo(-pw, -ph);
    ctx.lineTo(pw, -ph);
    ctx.moveTo(-pw, ph);
    ctx.lineTo(pw, ph);
    ctx.moveTo(-pw, -ph);
    ctx.lineTo(-pw, -gh);
    ctx.moveTo(-pw, gh);
    ctx.lineTo(-pw, ph);
    ctx.moveTo(pw, -ph);
    ctx.lineTo(pw, -gh);
    ctx.moveTo(pw, gh);
    ctx.lineTo(pw, ph);
    ctx.stroke();

    // Goal lines (subtle line between posts)
    ctx.save();
    ctx.strokeStyle = lineColor;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-pw, -gh);
    ctx.lineTo(-pw, gh);
    ctx.moveTo(pw, -gh);
    ctx.lineTo(pw, gh);
    ctx.stroke();
    ctx.restore();

    // Center line & center circle
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, -ph);
    ctx.lineTo(0, ph);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, ccr, 0, Math.PI * 2);
    ctx.stroke();

    // Kickoff lock circle highlight
    if (snap && snap.phase === 'KICKOFF' && !snap.kickoffTouched && snap.kickoffTeam) {
      ctx.save();
      ctx.strokeStyle =
        snap.kickoffTeam === 'RED'
          ? 'rgba(239, 68, 68, 0.72)'
          : 'rgba(59, 130, 246, 0.72)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, 0, ccr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Center spot
    ctx.fillStyle = lineColor;
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Subtle penalty boxes
    ctx.save();
    ctx.strokeStyle = lineColor;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-pw, -penH, penW, penH * 2);
    ctx.strokeRect(pw - penW, -penH, penW, penH * 2);
    ctx.restore();

    // 5. Rounded Haxball-Style Goal Net Frames (super clean & unmistakable!)
    this.drawCurvedGoal(
      ctx,
      -pw,
      gh,
      gd,
      'LEFT',
      this.goalFlashSide === 'RED' ? this.goalFlashAlpha : 0
    );
    this.drawCurvedGoal(
      ctx,
      pw,
      gh,
      gd,
      'RIGHT',
      this.goalFlashSide === 'BLUE' ? this.goalFlashAlpha : 0
    );

    // 6. Shockwaves
    for (const sw of this.shockwaves) {
      const alpha = Math.max(0, 1 - sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.lineWidth * alpha;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Ball Comet Trail
    if (this.ballTrail.length > 1) {
      for (let i = 0; i < this.ballTrail.length; i++) {
        const pt = this.ballTrail[i];
        const frac = (i + 1) / this.ballTrail.length;
        ctx.save();
        ctx.globalAlpha = frac * 0.24;
        ctx.fillStyle = stadiumTheme === 'snow_pitch' ? '#fb923c' : '#ffffff';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, PHYSICS.BALL_RADIUS * (0.45 + frac * 0.45), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 8. Players & Ball
    if (snap) {
      for (const p of snap.players) {
        this.drawPlayer(ctx, p, p.id === localPlayerId, redClub, blueClub);
      }
      this.drawBall(ctx, snap.ball.x, snap.ball.y, stadiumTheme);
    } else {
      this.drawBall(ctx, 0, 0, stadiumTheme);
    }

    // 9. 4 Distinct Team-Tinted Round Goal Posts with Crisp Black Outlines!
    const posts: Array<{ x: number; y: number; fill: string }> = [
      { x: -pw, y: -gh, fill: '#fecaca' },
      { x: -pw, y: gh, fill: '#fecaca' },
      { x: pw, y: -gh, fill: '#bfdbfe' },
      { x: pw, y: gh, fill: '#bfdbfe' },
    ];
    for (const post of posts) {
      ctx.save();
      ctx.fillStyle = post.fill;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(post.x, post.y, PHYSICS.POST_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 9.5 Floating In-Game Chat & Tactical Speech Bubbles (rendered cleanly above discs, ball & posts)
    if (snap && this.quickChatBubbles.size > 0) {
      const bubbleNow = performance.now();
      const pr = PHYSICS.PLAYER_RADIUS;
      for (const p of snap.players) {
        const bubble = this.quickChatBubbles.get(p.id);
        if (!bubble) continue;
        if (bubbleNow >= bubble.expiresAt) {
          this.quickChatBubbles.delete(p.id);
          continue;
        }
        this.drawQuickChatBubble(
          ctx,
          p.x,
          p.y - pr - 12,
          bubble.text,
          bubble.team,
          bubble.isTeamOnly,
          bubble.createdAt,
          bubble.expiresAt,
          bubbleNow
        );
      }
    }

    // 10. Particles
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = pt.alpha;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rotation);
      ctx.fillStyle = pt.color;
      if (pt.shape === 'rect') {
        ctx.fillRect(-pt.size / 2, -pt.size * 0.35, pt.size, pt.size * 0.7);
      } else if (pt.shape === 'spark') {
        ctx.fillRect(-pt.size * 1.4, -pt.size * 0.3, pt.size * 2.8, pt.size * 0.6);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 11. Snow overlay
    if (stadiumTheme === 'snow_pitch') {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      for (const sf of this.snowFlakes) {
        ctx.beginPath();
        ctx.arc(sf.x, sf.y, sf.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 12. Goal Banner / Broadcast Replay Tag (in screen-centered coords)
    if (liveLatest && liveLatest.phase === 'GOAL_SCORED' && liveLatest.lastGoal) {
      ctx.restore();
      ctx.save();
      if (isReplay) {
        this.drawReplayBadge(ctx, 20, 18, liveLatest.lastGoal);
      } else {
        ctx.translate(width / 2, height / 2);
        this.drawGoalBanner(ctx, liveLatest.lastGoal);
      }
      ctx.restore();
      return;
    }

    ctx.restore();
  }

  private drawCurvedGoal(
    ctx: CanvasRenderingContext2D,
    goalLineX: number,
    gh: number,
    gd: number,
    side: 'LEFT' | 'RIGHT',
    flashAlpha: number
  ): void {
    const dir = side === 'LEFT' ? -1 : 1;
    const backX = goalLineX + dir * gd;
    const cornerR = Math.min(20, gd * 0.55);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(goalLineX, -gh);
    ctx.lineTo(backX - dir * cornerR, -gh);
    ctx.quadraticCurveTo(backX, -gh, backX, -gh + cornerR);
    ctx.lineTo(backX, gh - cornerR);
    ctx.quadraticCurveTo(backX, gh, backX - dir * cornerR, gh);
    ctx.lineTo(goalLineX, gh);

    // Subtle net tint & goal flash
    ctx.fillStyle =
      side === 'LEFT' ? 'rgba(239, 68, 68, 0.09)' : 'rgba(59, 130, 246, 0.09)';
    ctx.fill();
    if (flashAlpha > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha * 0.45})`;
      ctx.fill();
    }

    // Crisp iconic rounded black goal bar!
    ctx.strokeStyle = '#0b0f17';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    p: PlayerEntitySnapshot,
    isLocal: boolean,
    redClub?: ClubBadge | null,
    blueClub?: ClubBadge | null
  ): void {
    const r = PHYSICS.PLAYER_RADIUS;
    ctx.save();

    // Crisp subtle ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.beginPath();
    ctx.arc(p.x + 1.2, p.y + 2.2, r, 0, Math.PI * 2);
    ctx.fill();

    // Crisp Haxball-style local player indicator ring
    if (isLocal) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 7.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Progressive Champion Aura around disc for active 24h Tournament Champions!
    const now = performance.now();
    if (p.championStreak >= 2) {
      drawChampionDiscAura(ctx, p.x, p.y, r, p.championStreak, now);
    }

    // Solid bold team/club jersey fill (super clean & readable!)
    const primary =
      p.team === 'RED'
        ? redClub?.primaryColor || '#e5534b'
        : blueClub?.primaryColor || '#4d82f3';

    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle top specular highlight for crisp 2D polish
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(p.x - r * 0.2, p.y - r * 0.22, r * 0.55, 0, Math.PI * 2);
    ctx.fill();

    // Crisp thick outer border inset cleanly inside physics radius (0px visual overlap!)
    const borderW = p.kickActive || p.kickFlash ? 3.2 : 2.6;
    ctx.strokeStyle = p.kickFlash || p.kickActive ? '#ffffff' : '#0f172a';
    ctx.lineWidth = borderW;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r - borderW * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    // Inside the disc: 24h Blazing Champion Cup avatar (replaces jersey number!) OR crisp jersey number
    if (p.championStreak > 0) {
      drawInDiscChampionCup(ctx, p.x, p.y, r, p.championStreak, now);
    } else {
      ctx.font = '800 13.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillText(String(p.jerseyNumber ?? 10), p.x + 0.7, p.y + 1.1);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(p.jerseyNumber ?? 10), p.x, p.y + 0.5);
    }

    // Crisp Player Label: [TAG] Username
    const label = p.clubTag ? `[${p.clubTag}] ${p.username}` : p.username;
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillText(label, p.x + 0.9, p.y + r + 8.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, p.x, p.y + r + 7.5);

    ctx.restore();
  }

  private drawQuickChatBubble(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    team: 'RED' | 'BLUE',
    isTeamOnly: boolean,
    createdAt: number,
    expiresAt: number,
    now: number
  ): void {
    const age = now - createdAt;
    const rem = expiresAt - now;
    const popScale = age < 110 ? 0.78 + (age / 110) * 0.22 : 1;
    const alpha = rem < 340 ? Math.max(0, rem / 340) : 1;
    const floatY = age < 180 ? (1 - age / 180) * 4 : 0;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y + floatY);
    ctx.scale(popScale, popScale);

    const accent = isTeamOnly ? '#22d3ee' : team === 'RED' ? '#f87171' : '#38bdf8';
    const padX = 10;
    const pillH = 23;

    ctx.font = '700 11px Inter, system-ui, sans-serif';
    const textW = ctx.measureText(text).width;

    let badgeW = 0;
    const badgeGap = 6;
    if (isTeamOnly) {
      ctx.font = '900 8.5px Inter, system-ui, sans-serif';
      badgeW = ctx.measureText('TAKIM').width + 8;
    }

    const contentW = isTeamOnly ? badgeW + badgeGap + textW : textW;
    const pillW = Math.max(40, contentW + padX * 2);

    // Subtle team-tinted esports glow + depth shadow
    ctx.shadowColor = isTeamOnly
      ? 'rgba(34, 211, 238, 0.45)'
      : team === 'RED'
        ? 'rgba(248, 113, 113, 0.42)'
        : 'rgba(56, 189, 248, 0.42)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;

    // Dark translucent glass pill
    ctx.fillStyle = 'rgba(9, 14, 26, 0.92)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-pillW / 2, -pillH, pillW, pillH, 9);
    ctx.fill();
    ctx.stroke();

    // Pointer triangle pointing cleanly down to player disc
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = 'rgba(9, 14, 26, 0.92)';
    ctx.beginPath();
    ctx.moveTo(-4.5, -1);
    ctx.lineTo(4.5, -1);
    ctx.lineTo(0, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-4.5, 0);
    ctx.lineTo(0, 4.5);
    ctx.lineTo(4.5, 0);
    ctx.stroke();

    const startX = -contentW / 2;
    const centerY = -pillH / 2 + 0.5;

    if (isTeamOnly) {
      // Crisp cyan "TAKIM" micro-badge
      const bh = 13;
      ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.beginPath();
      ctx.roundRect(startX, centerY - bh / 2 - 0.5, badgeW, bh, 4);
      ctx.fill();
      ctx.font = '900 8.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#67e8f9';
      ctx.fillText('TAKIM', startX + badgeW / 2, centerY);

      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ecfeff';
      ctx.fillText(text, startX + badgeW + badgeGap, centerY);
    } else {
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, 0, centerY);
    }

    ctx.restore();
  }

  private drawBall(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    theme: StadiumThemeId
  ): void {
    const r = PHYSICS.BALL_RADIUS;
    ctx.save();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.beginPath();
    ctx.arc(x + 1.2, y + 2, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = theme === 'snow_pitch' ? '#fb923c' : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Crisp thick black outline inset strictly inside physics radius (pixel-perfect ball-disc contact!)
    const ballBorderW = 2.2;
    ctx.strokeStyle = '#0b0f17';
    ctx.lineWidth = ballBorderW;
    ctx.beginPath();
    ctx.arc(x, y, r - ballBorderW * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawGoalBanner(
    ctx: CanvasRenderingContext2D,
    goal: NonNullable<GameSnapshot['lastGoal']>
  ): void {
    ctx.save();
    const isRed = goal.scoringTeam === 'RED';
    const title = goal.isGoldenGoal ? 'ALTIN GOL!' : 'GOL!';
    const subtitle = goal.isOwnGoal
      ? `Kendi Kalesine (${goal.scorerName})`
      : goal.assistName
        ? `${goal.scorerName}  •  Asist: ${goal.assistName}`
        : goal.scorerName;

    const boxW = 380;
    const boxH = 92;
    ctx.fillStyle = 'rgba(9, 13, 22, 0.88)';
    this.roundRect(ctx, -boxW / 2, -boxH / 2 - 42, boxW, boxH, 16);
    ctx.fill();

    ctx.strokeStyle = goal.isGoldenGoal ? '#facc15' : isRed ? '#ef4444' : '#3b82f6';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 34px Inter, system-ui, sans-serif';
    ctx.fillStyle = goal.isGoldenGoal ? '#facc15' : isRed ? '#f87171' : '#60a5fa';
    ctx.fillText(title, 0, -56);

    ctx.font = '600 15px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#f1f5f9';
    ctx.fillText(subtitle, 0, -18);
    ctx.restore();
  }

  private drawReplayBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    goal: NonNullable<GameSnapshot['lastGoal']>
  ): void {
    ctx.save();
    ctx.fillStyle = 'rgba(9, 13, 22, 0.84)';
    this.roundRect(ctx, x, y, 220, 36, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (Math.floor(performance.now() / 350) % 2 === 0) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(x + 17, y + 18, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = '800 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`GOL TEKRARI  •  ${goal.scorerName}`, x + 30, y + 18);
    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
