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
import {
  PrismaticBallFlameTrail,
  StadiumBackdropCache,
  drawPlayerNickname,
  draw3DGoalNet,
  draw3DGoalPosts,
  draw3DRollingBall,
  drawStadiumAtmosphereOverlay,
  drawAnimatedCrowdFlashes,
  drawArtworkGoalFlash,
  drawArtworkOverlayLed,
  drawCornerFlags,
  drawLiveLedScoreboards,
  getArtworkCenterCircleRadii,
  getThemeBowlColor,
  isArtworkMap,
  type StadiumConfettiPiece,
} from './stadiumVisuals';
import { FootballerAnimTracker, draw25DFootballer } from './footballerRenderer';

export type CameraZoomMode = '1' | '2' | '3' | '4';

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

  // Smooth camera tracking + cinematic goal zoom-out
  private camX = 0;
  private camY = 0;
  private goalZoomMult = 1.0;

  // Offscreen-cached 2.5D Stadium + 3D rolling ball orientation + dynamic 3D shot lift + stand confetti
  private stadiumCache = new StadiumBackdropCache();
  private ballRollX = 0;
  private ballRollY = 0;
  private ballAltitude = 0;
  private ballAltitudeVel = 0;
  private lastBallVx = 0;
  private lastBallVy = 0;
  private lastBallX = 0;
  private lastBallY = 0;
  private hasBallPrev = false;
  private standConfetti: StadiumConfettiPiece[] = [];

  // VFX & Directional Impact Camera Shake state
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private ballFlameTrail = new PrismaticBallFlameTrail();
  private snowFlakes: SnowFlake[] = [];
  private seenImpactIds: Set<number> = new Set();
  private shakeEnabled = true;
  private shakeIntensity = 0;
  private shakeDecay60 = 0.84;
  private shakeDirX = 0;
  private shakeDirY = 0;
  private lastRenderMs = 0;
  private goalFlashAlpha = 0;
  private goalFlashSide: 'RED' | 'BLUE' | null = null;
  private screenFlashAlpha = 0;
  private screenFlashColor = '#ffffff';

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
  private footballerAnims = new FootballerAnimTracker();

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
  private networkPingMs = 0;
  private predHistory: Array<{ t: number; x: number; y: number; vx: number; vy: number }> = [];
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

  public setPingMs(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) return;
    if (ms <= 2) {
      this.networkPingMs = 0;
    } else if (this.networkPingMs === 0) {
      this.networkPingMs = ms;
    } else {
      this.networkPingMs = this.networkPingMs * 0.8 + ms * 0.2;
    }
  }

  public setLocalInput(input: InputState, canControl: boolean): void {
    this.localInput = input;
    this.localCanControl = canControl;
    if (!canControl) {
      this.pred.initialized = false;
      this.predHistory = [];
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

    // Track rolling replay history during active play (130 frames @ 60 Hz ≈ 2.15s)
    if (snapshot.phase === 'PLAYING' || snapshot.phase === 'OVERTIME' || snapshot.phase === 'KICKOFF') {
      this.replayHistory.push(snapshot);
      if (this.replayHistory.length > 130) {
        this.replayHistory.shift();
      }
      this.replayFrames = [];
    } else if (snapshot.phase === 'GOAL_SCORED') {
      if (this.lastPhase !== 'GOAL_SCORED') {
        // Take ~1.83s before goal (110 frames) + collect ~0.56s AFTER goal (34 frames) so REC always shows ball entering net!
        this.replayFrames = [...this.replayHistory.slice(-110), snapshot];
        this.replayStartedAt = now;
        // Guaranteed stadium goal shake even if a volatile impact packet was dropped
        const isGolden = Boolean(snapshot.lastGoal?.isGoldenGoal);
        this.triggerShake(
          isGolden ? 18.5 : 14.0,
          0,
          0,
          isGolden ? [50, 30, 100] : [40, 25, 75],
          0.915
        );
        this.screenFlashAlpha = Math.max(this.screenFlashAlpha, isGolden ? 0.34 : 0.24);
        this.screenFlashColor = isGolden
          ? '#fde047'
          : snapshot.lastGoal?.scoringTeam === 'RED'
            ? '#f87171'
            : '#60a5fa';
      } else if (this.replayFrames.length < 144) {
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
    this.ballFlameTrail.clear();
    this.standConfetti = [];
    this.hasBallPrev = false;
    this.ballRollX = 0;
    this.ballRollY = 0;
    this.ballAltitude = 0;
    this.ballAltitudeVel = 0;
    this.lastBallVx = 0;
    this.lastBallVy = 0;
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
    this.shakeDecay60 = 0.84;
    this.shakeDirX = 0;
    this.shakeDirY = 0;
    this.lastRenderMs = 0;
    this.goalFlashAlpha = 0;
    this.screenFlashAlpha = 0;
    this.camX = 0;
    this.camY = 0;
    this.goalZoomMult = 1.0;
  }

  public setShakeEnabled(enabled: boolean): void {
    this.shakeEnabled = enabled;
    if (!enabled) {
      this.shakeIntensity = 0;
      this.shakeDirX = 0;
      this.shakeDirY = 0;
    }
  }

  /**
   * Called when the player returns from Alt-Tab / background tab.
   * Immediately snaps to the latest live snapshot with ZERO stale-buffer stutter or warp!
   */
  public onTabResume(): void {
    if (this.buffer.length > 1) {
      this.buffer = [this.buffer[this.buffer.length - 1]];
    }
    this.lastRenderMs = performance.now();
    this.pred.initialized = false;
    this.pred.accMs = 0;
    this.ballFlameTrail.clear();
  }

  private triggerShake(
    intensity: number,
    dirX = 0,
    dirY = 0,
    haptic?: number | number[],
    decay60 = 0.84
  ): void {
    if (!this.shakeEnabled) return;
    if (intensity >= this.shakeIntensity) {
      this.shakeIntensity = intensity;
      this.shakeDecay60 = decay60;
      this.shakeDirX = dirX;
      this.shakeDirY = dirY;
    }
    if (haptic && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(haptic);
      } catch {
        // ignore unsupported browsers
      }
    }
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
      const isPower = imp.shotType === 'power';
      this.ballFlameTrail.triggerKick(imp.shotType ?? 'normal');
      // Snappy directional micro-shake on shot + subtle 3D ball lift arc (extra punch on Power Shot [F]!)
      const boost = Math.max(0.85, Math.min(isPower ? 1.75 : 1.25, imp.intensity || 1));
      this.triggerShake((isPower ? 4.4 : 2.2) * boost, 0, 0, isPower ? 22 : 12, 0.76);
      this.ballAltitudeVel = Math.max(this.ballAltitudeVel, (isPower ? 2.6 : 1.55) * boost);
      return;
    } else if (imp.type === 'post') {
      this.triggerShake(7.2 * (imp.intensity || 1), 0, 0, 32, 0.85);
      this.ballAltitudeVel = Math.max(this.ballAltitudeVel, 1.45);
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
      const isGolden = (imp.intensity || 1) > 1.2;
      this.triggerShake(
        isGolden ? 18.5 : 14.0,
        0,
        0,
        isGolden ? [50, 30, 100] : [40, 25, 75],
        0.915
      );
      this.screenFlashAlpha = isGolden ? 0.34 : 0.24;
      this.screenFlashColor = isGolden ? '#fde047' : imp.team === 'RED' ? '#f87171' : '#60a5fa';
      this.goalFlashAlpha = 0.88;
      this.goalFlashSide = imp.team === 'RED' ? 'BLUE' : 'RED';
      this.spawnGoalCelebration(imp.x, imp.y, imp.celebration || 'confetti', imp.team || 'RED');
      // Spawn fluttering team-colored confetti drifting from the behind-goal stands onto the turf!
      const scoringPalette =
        imp.team === 'RED'
          ? ['#ef4444', '#f87171', '#facc15', '#ffffff']
          : ['#3b82f6', '#60a5fa', '#facc15', '#ffffff'];
      const dirInward = imp.x < 0 ? 1 : -1;
      for (let i = 0; i < 72; i++) {
        this.standConfetti.push({
          x: imp.x - dirInward * (25 + Math.random() * 85),
          y: (Math.random() - 0.5) * 440,
          vx: dirInward * (0.4 + Math.random() * 2.1),
          vy: (Math.random() - 0.5) * 0.9,
          w: 3.5 + Math.random() * 3.5,
          h: 2 + Math.random() * 2.2,
          color: scoringPalette[i % scoringPalette.length],
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.14,
          life: 0,
          maxLife: 210 + Math.random() * 140,
        });
      }
      if (this.standConfetti.length > 180) {
        this.standConfetti.splice(0, this.standConfetti.length - 180);
      }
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
      this.replayFrames.length >= 16 &&
      now - this.replayStartedAt >= 1200
    ) {
      const replayElapsed = now - (this.replayStartedAt + 1200);
      // 17.5ms per 60Hz frame (~1.05x cinematic smoothness) -> 144 frames finish in ~2.52s,
      // then hold cleanly on the ball inside the goal net until kickoff at 4.6s!
      const frameDurationMs = 17.5;
      const rawIdx = replayElapsed / frameDurationMs;
      const maxIdx = this.replayFrames.length - 1;
      if (rawIdx >= maxIdx) {
        return {
          snap: this.replayFrames[maxIdx],
          isReplay: true,
        };
      }
      const idx = Math.max(0, Math.min(maxIdx - 1, Math.floor(rawIdx)));
      const frac = Math.max(0, Math.min(1, rawIdx - idx));
      return {
        snap: this.interpolatePair(this.replayFrames[idx], this.replayFrames[idx + 1], frac),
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
    let ballOut = b.ball;
    if (ballJump <= 100) {
      // Smooth Cubic Hermite interpolation for ball so fast passes & falso curves glide like silk
      const dtTicks = Math.max(0.5, Math.min(6, b.tick - a.tick || 2));
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      const mx0 = a.ball.vx * dtTicks;
      const my0 = a.ball.vy * dtTicks;
      const mx1 = b.ball.vx * dtTicks;
      const my1 = b.ball.vy * dtTicks;
      ballOut = {
        ...b.ball,
        x: h00 * a.ball.x + h10 * mx0 + h01 * b.ball.x + h11 * mx1,
        y: h00 * a.ball.y + h10 * my0 + h01 * b.ball.y + h11 * my1,
      };
    }

    return {
      ...b,
      ball: ballOut,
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

  private stepVfx(snap: GameSnapshot | null, theme: StadiumThemeId, dtScale: number): void {
    // Delta-time normalized decay so 60Hz, 120Hz, 144Hz & 240Hz monitors feel 100% identical!
    this.shakeIntensity *= Math.pow(this.shakeDecay60, dtScale);
    this.shakeDirX *= Math.pow(0.76, dtScale);
    this.shakeDirY *= Math.pow(0.76, dtScale);
    if (this.shakeIntensity < 0.16) this.shakeIntensity = 0;

    if (this.screenFlashAlpha > 0) {
      this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - 0.018 * dtScale);
    }

    if (this.goalFlashAlpha > 0) {
      this.goalFlashAlpha = Math.max(0, this.goalFlashAlpha - 0.018 * dtScale);
    }

    // Visual-only 3D ball elevation gravity & crisp single turf bounce (refresh-rate independent!)
    if (this.ballAltitude > 0 || this.ballAltitudeVel > 0) {
      this.ballAltitude += this.ballAltitudeVel * dtScale;
      this.ballAltitudeVel -= 0.17 * dtScale;
      if (this.ballAltitude <= 0) {
        this.ballAltitude = 0;
        if (Math.abs(this.ballAltitudeVel) > 0.65) {
          this.ballAltitudeVel = -this.ballAltitudeVel * 0.38;
        } else {
          this.ballAltitudeVel = 0;
        }
      }
    }

    if (snap) {
      // Detect sharp high-speed save / block velocity reversal for crisp micro-jolt!
      const dvx = snap.ball.vx - this.lastBallVx;
      const dvy = snap.ball.vy - this.lastBallVy;
      const deltaV = Math.hypot(dvx, dvy);
      if (deltaV > 2.65 && this.shakeIntensity < 1.5 && snap.phase !== 'GOAL_SCORED') {
        this.triggerShake(2.0, (dvx / deltaV) * 1.4, (dvy / deltaV) * 1.4, 10, 0.78);
      }
      this.lastBallVx = snap.ball.vx;
      this.lastBallVy = snap.ball.vy;

      this.ballFlameTrail.step(
        snap.ball.x,
        snap.ball.y,
        performance.now(),
        snap.ball.shotType ?? 'normal',
        snap.ball.spin ?? 0
      );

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

    // Step fluttering behind-goal stadium confetti ribbons
    for (let i = this.standConfetti.length - 1; i >= 0; i--) {
      const cf = this.standConfetti[i];
      cf.life++;
      cf.x += cf.vx;
      cf.y += cf.vy + Math.sin(cf.life * 0.08 + cf.rot) * 0.22;
      cf.vx *= 0.985;
      cf.vy *= 0.985;
      cf.rot += cf.vRot;
      if (cf.life >= cf.maxLife) {
        this.standConfetti.splice(i, 1);
      }
    }

    if (theme === 'atlantis_ruins') {
      const activeCount = 14;
      for (let i = 0; i < Math.min(activeCount, this.snowFlakes.length); i++) {
        const sf = this.snowFlakes[i];
        sf.y -= sf.speedY * 0.42;
        sf.x += sf.drift * 0.55;
        if (sf.y < -460) {
          sf.y = 460;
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
      this.predHistory = [{ t: now, x: serverMe.x, y: serverMe.y, vx: serverMe.vx, vy: serverMe.vy }];
      return this.pred;
    }

    // Time-aligned lag-compensated reconciliation:
    // Compare authoritative `serverMe` against where we predicted we were `RTT` ms ago,
    // NOT where we are right now — eliminates backward rubberbanding pull at 40-120ms ping!
    if (liveLatest.tick !== this.pred.lastSnapTick) {
      this.pred.lastSnapTick = liveLatest.tick;

      const rawDist = Math.hypot(serverMe.x - this.pred.x, serverMe.y - this.pred.y);
      if (rawDist > 85) {
        // Hard snap on kickoff / goal reset / respawn
        this.pred.x = serverMe.x;
        this.pred.y = serverMe.y;
        this.pred.vx = serverMe.vx;
        this.pred.vy = serverMe.vy;
        this.predHistory = [{ t: now, x: serverMe.x, y: serverMe.y, vx: serverMe.vx, vy: serverMe.vy }];
      } else {
        const lookbackMs = Math.min(220, Math.max(0, this.networkPingMs));
        let refX = this.pred.x;
        let refY = this.pred.y;
        let refVx = this.pred.vx;
        let refVy = this.pred.vy;

        if (lookbackMs >= 8 && this.predHistory.length >= 2) {
          const targetT = now - lookbackMs;
          // Find historical predicted state at `targetT`
          let hA = this.predHistory[0];
          let hB = this.predHistory[this.predHistory.length - 1];
          if (targetT <= hA.t) {
            refX = hA.x;
            refY = hA.y;
            refVx = hA.vx;
            refVy = hA.vy;
          } else if (targetT < hB.t) {
            for (let i = this.predHistory.length - 2; i >= 0; i--) {
              if (this.predHistory[i].t <= targetT && this.predHistory[i + 1].t >= targetT) {
                hA = this.predHistory[i];
                hB = this.predHistory[i + 1];
                const span = Math.max(1, hB.t - hA.t);
                const frac = Math.max(0, Math.min(1, (targetT - hA.t) / span));
                refX = hA.x + (hB.x - hA.x) * frac;
                refY = hA.y + (hB.y - hA.y) * frac;
                refVx = hA.vx + (hB.vx - hA.vx) * frac;
                refVy = hA.vy + (hB.vy - hA.vy) * frac;
                break;
              }
            }
          }
        }

        const errX = serverMe.x - refX;
        const errY = serverMe.y - refY;
        const errDist = Math.hypot(errX, errY);

        if (errDist > 1.8) {
          // Only correct genuine divergence (collisions/blocks), never fight normal running!
          const blendPos = errDist > 24 ? 0.26 : 0.14;
          const blendVel = errDist > 24 ? 0.22 : 0.12;
          this.pred.x += errX * blendPos;
          this.pred.y += errY * blendPos;
          this.pred.vx += (serverMe.vx - refVx) * blendVel;
          this.pred.vy += (serverMe.vy - refVy) * blendVel;
        }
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

    const accel =
      this.localInput.kick || this.localInput.powerKick
        ? PHYSICS.PLAYER_KICKING_ACCEL
        : PHYSICS.PLAYER_ACCEL;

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

    // Record predicted trajectory for lag-compensated reconciliation
    this.predHistory.push({
      t: now,
      x: this.pred.x,
      y: this.pred.y,
      vx: this.pred.vx,
      vy: this.pred.vy,
    });
    const cutoff = now - 420;
    while (this.predHistory.length > 2 && this.predHistory[0].t < cutoff) {
      this.predHistory.shift();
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
    cameraZoom: CameraZoomMode = '2',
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

    const frameNow = performance.now();
    const dtMs = this.lastRenderMs > 0 ? Math.min(40, Math.max(3, frameNow - this.lastRenderMs)) : 16.67;
    this.lastRenderMs = frameNow;
    const dtScale = dtMs / 16.67;

    this.stepVfx(snap, stadiumTheme, dtScale);

    // Update true 3D ball rolling rotation from displacement
    if (snap) {
      if (this.hasBallPrev) {
        const bdx = snap.ball.x - this.lastBallX;
        const bdy = snap.ball.y - this.lastBallY;
        if (Math.hypot(bdx, bdy) < 75) {
          this.ballRollX += bdx / PHYSICS.BALL_RADIUS;
          this.ballRollY -= bdy / PHYSICS.BALL_RADIUS;
        }
      }
      this.lastBallX = snap.ball.x;
      this.lastBallY = snap.ball.y;
      this.hasBallPrev = true;
    }

    ctx.save();

    // 1. Deep stadium bowl clear matching current theme/map
    ctx.fillStyle = getThemeBowlColor(stadiumTheme);
    ctx.fillRect(0, 0, width, height);

    const {
      pitchHalfWidth: pw,
      pitchHalfHeight: ph,
      outerHalfWidth: ow,
      outerHalfHeight: oh,
      goalHalfHeight: gh,
      goalDepth: gd,
    } = stadium;

    // 2. Pro Stadium Camera Framing + Silky Dramatic Goal Zoom-Out (and tight REC Replay tracking!)
    const isGoalCelebration = Boolean(liveLatest && liveLatest.phase === 'GOAL_SCORED');

    const baseWorldW = (ow + 88) * 2;
    const baseWorldH = (oh + 82) * 2;
    const fitScale = Math.min(width / baseWorldW, height / baseWorldH);

    // 4 crisp camera zoom levels: 1 (En Yakın) -> 2 (Yakın) -> 3 (Orta) -> 4 (Geniş)
    const zoomBase =
      cameraZoom === '1'
        ? 1.58
        : cameraZoom === '2'
          ? 1.34
          : cameraZoom === '3'
            ? 1.12
            : 0.94;

    // On live goal celebration: pull smoothly wide to showcase the whole stadium & confetti!
    // During REC replay: smoothly zoom back in to track the shot entering the net!
    const targetGoalZoom =
      isGoalCelebration && !isReplay
        ? Math.min(0.78, 0.92 / zoomBase)
        : isReplay
          ? Math.min(1.0, 1.24 / zoomBase)
          : 1.0;
    const zoomEase = 1 - Math.pow(isGoalCelebration && !isReplay ? 0.92 : 0.90, dtScale);
    this.goalZoomMult += (targetGoalZoom - this.goalZoomMult) * zoomEase;

    const zoomMult = zoomBase * this.goalZoomMult;
    const scale = fitScale * zoomMult;

    // Smooth camera follow (tracks player + ball cleanly; during REC tracks ball into the goal!)
    const halfViewWorldW = width / (2 * scale);
    const halfViewWorldH = height / (2 * scale);
    const maxCamX = Math.max(0, ow + 80 - halfViewWorldW);
    const maxCamY = Math.max(0, oh + 70 - halfViewWorldH);

    let targetCamX = 0;
    let targetCamY = 0;
    if (snap && (maxCamX > 1 || maxCamY > 1)) {
      if (isReplay) {
        targetCamX = snap.ball.x * 0.85;
        targetCamY = snap.ball.y * 0.85;
      } else {
        const localP = snap.players.find((p) => p.id === localPlayerId);
        if (localP) {
          targetCamX = localP.x * 0.48 + snap.ball.x * 0.52;
          targetCamY = localP.y * 0.48 + snap.ball.y * 0.52;
        } else {
          targetCamX = snap.ball.x * 0.7;
          targetCamY = snap.ball.y * 0.7;
        }
      }
      targetCamX = Math.max(-maxCamX, Math.min(maxCamX, targetCamX));
      targetCamY = Math.max(-maxCamY, Math.min(maxCamY, targetCamY));
    }

    const camEase = 1 - Math.pow(0.86, dtScale);
    this.camX += (targetCamX - this.camX) * camEase;
    this.camY += (targetCamY - this.camY) * camEase;

    const shakeX =
      !isReplay && this.shakeEnabled && this.shakeIntensity > 0
        ? (Math.random() - 0.5) * this.shakeIntensity * 1.7 + this.shakeDirX
        : 0;
    const shakeY =
      !isReplay && this.shakeEnabled && this.shakeIntensity > 0
        ? (Math.random() - 0.5) * this.shakeIntensity * 1.7 + this.shakeDirY
        : 0;

    ctx.translate(width / 2 + shakeX, height / 2 + shakeY);
    ctx.scale(scale, scale);
    ctx.translate(-this.camX, -this.camY);

    // 3. Cached 2.5D Stadium Bowl OR Custom Pixel-Aligned Artwork Map!
    this.stadiumCache.draw(ctx, stadium, stadiumTheme, redClub, blueClub);

    // 3.5 Live Digital Stadium LED Scoreboards & Theme-Specific Interactive Elements
    const renderNow = performance.now();
    const redColor = redClub?.primaryColor || '#ef4444';
    const blueColor = blueClub?.primaryColor || '#3b82f6';
    const goalInfo = isGoalCelebration ? liveLatest?.lastGoal ?? null : null;
    const goalLedText = goalInfo
      ? `${goalInfo.isGoldenGoal ? 'ALTIN GOL!' : 'GOL!'} • ${goalInfo.scorerName.toUpperCase()}`
      : null;
    const goalLedColor = goalInfo
      ? goalInfo.isGoldenGoal
        ? '#facc15'
        : goalInfo.scoringTeam === 'RED'
          ? redColor
          : blueColor
      : null;

    const usesArtwork = isArtworkMap(stadiumTheme);
    drawStadiumAtmosphereOverlay(ctx, stadium, stadiumTheme, renderNow);
    if (usesArtwork) {
      drawArtworkOverlayLed(ctx, stadium, stadiumTheme, {
        redLabel: redClub ? redClub.tag : 'KIRMIZI',
        blueLabel: blueClub ? blueClub.tag : 'MAVİ',
        redColor,
        blueColor,
        redScore: snap?.redScore ?? 0,
        blueScore: snap?.blueScore ?? 0,
        timeRemainingSec: snap?.timeRemainingSec ?? 0,
        isOvertime: snap?.isOvertime ?? false,
        goalBannerText: goalLedText,
        goalTeamColor: goalLedColor,
        nowMs: renderNow,
      });
    } else {
      drawLiveLedScoreboards(ctx, stadium, {
        redLabel: redClub ? redClub.tag : 'KIRMIZI',
        blueLabel: blueClub ? blueClub.tag : 'MAVİ',
        redColor,
        blueColor,
        redScore: snap?.redScore ?? 0,
        blueScore: snap?.blueScore ?? 0,
        timeRemainingSec: snap?.timeRemainingSec ?? 0,
        isOvertime: snap?.isOvertime ?? false,
        goalBannerText: goalLedText,
        goalTeamColor: goalLedColor,
        nowMs: renderNow,
      });
      drawAnimatedCrowdFlashes(
        ctx,
        this.stadiumCache.flashSpots,
        renderNow,
        isGoalCelebration || this.goalFlashAlpha > 0.05
      );
      drawCornerFlags(ctx, pw, ph, renderNow, redColor, blueColor, stadiumTheme);
    }

    // 4. Kickoff lock circle highlight — 100% pixel-locked to painted center circle + vivid translucent team fill!
    if (snap && snap.phase === 'KICKOFF' && !snap.kickoffTouched && snap.kickoffTeam) {
      const isRedKick = snap.kickoffTeam === 'RED';
      const { rx: kickRx, ry: kickRy } = getArtworkCenterCircleRadii(stadium, stadiumTheme);
      ctx.save();
      const fillGrad = ctx.createRadialGradient(
        0,
        0,
        Math.min(kickRx, kickRy) * 0.1,
        0,
        0,
        Math.max(kickRx, kickRy)
      );
      if (isRedKick) {
        fillGrad.addColorStop(0, 'rgba(239, 68, 68, 0.44)');
        fillGrad.addColorStop(1, 'rgba(220, 38, 38, 0.56)');
      } else {
        fillGrad.addColorStop(0, 'rgba(59, 130, 246, 0.44)');
        fillGrad.addColorStop(1, 'rgba(37, 99, 235, 0.56)');
      }
      ctx.fillStyle = fillGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, kickRx, kickRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle screen pass so red/blue stays crisp & luminous over green turf instead of turning muddy brown
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = isRedKick ? 'rgba(255, 72, 72, 0.24)' : 'rgba(56, 152, 255, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 0, kickRx, kickRy, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, kickRx, kickRy, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4.5 Behind-goal fluttering stadium confetti resting/drifting across turf
    if (this.standConfetti.length > 0) {
      ctx.save();
      for (const cf of this.standConfetti) {
        const fade = cf.life > cf.maxLife - 50 ? Math.max(0, (cf.maxLife - cf.life) / 50) : 0.88;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(cf.x, cf.y);
        ctx.rotate(cf.rot);
        ctx.fillStyle = cf.color;
        ctx.fillRect(-cf.w / 2, -cf.h / 2, cf.w, cf.h);
        ctx.restore();
      }
      ctx.restore();
    }

    // 5. 3D Goal Nets (or live goal flash overlay on custom artwork maps so artwork nets stay crisp!)
    if (usesArtwork) {
      drawArtworkGoalFlash(
        ctx,
        -pw,
        gh,
        gd,
        'LEFT',
        this.goalFlashSide === 'RED' ? this.goalFlashAlpha : 0,
        stadiumTheme
      );
      drawArtworkGoalFlash(
        ctx,
        pw,
        gh,
        gd,
        'RIGHT',
        this.goalFlashSide === 'BLUE' ? this.goalFlashAlpha : 0,
        stadiumTheme
      );
    } else {
      draw3DGoalNet(
        ctx,
        -pw,
        gh,
        gd,
        'LEFT',
        this.goalFlashSide === 'RED' ? this.goalFlashAlpha : 0,
        redColor,
        renderNow,
        stadiumTheme
      );
      draw3DGoalNet(
        ctx,
        pw,
        gh,
        gd,
        'RIGHT',
        this.goalFlashSide === 'BLUE' ? this.goalFlashAlpha : 0,
        blueColor,
        renderNow,
        stadiumTheme
      );
    }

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

    // 7. Prismatic Fiery Plasma Ball Comet Trail (Orange/Gold + Cyan + Violet Wisps!)
    if (snap) {
      this.ballFlameTrail.draw(ctx, snap.ball.x, snap.ball.y, renderNow);
    }

    // 8. Players & Ball — Pass 1: Nicknames below ground rings so footballers & ball are NEVER covered by names!
    if (snap) {
      for (const p of snap.players) {
        const label = p.clubTag ? `[${p.clubTag}] ${p.username}` : p.username;
        drawPlayerNickname(ctx, p.x, p.y, label, p.id === localPlayerId);
      }
      // Pass 2: True 2.5D Y-Sorted depth rendering (lower Y = further back, higher Y = in front!)
      const sortedPlayers = [...snap.players].sort((a, b) => a.y - b.y);
      let ballDrawn = false;
      for (const p of sortedPlayers) {
        if (!ballDrawn && snap.ball.y < p.y) {
          this.drawBall(ctx, snap.ball.x, snap.ball.y, stadiumTheme);
          ballDrawn = true;
        }
        this.drawPlayer(
          ctx,
          p,
          p.id === localPlayerId,
          snap.ball.x,
          snap.ball.y,
          redClub,
          blueClub
        );
      }
      if (!ballDrawn) {
        this.drawBall(ctx, snap.ball.x, snap.ball.y, stadiumTheme);
      }
    } else {
      this.drawBall(ctx, 0, 0, stadiumTheme);
    }

    // 9. 4 Metallic 3D Goal Posts with Pixel-Perfect Inset Outlines!
    draw3DGoalPosts(ctx, pw, gh, '#fecaca', '#bfdbfe', stadiumTheme);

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
          p.y - pr - 26,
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

    // 11. Subtle Atmospheric Overlay (sparse gentle bubbles on Atlantis, ZERO on Factory/Street!)
    if (stadiumTheme === 'atlantis_ruins') {
      ctx.save();
      ctx.strokeStyle = 'rgba(186, 255, 248, 0.28)';
      ctx.fillStyle = 'rgba(153, 246, 228, 0.08)';
      ctx.lineWidth = 0.9;
      const count = Math.min(14, this.snowFlakes.length);
      for (let i = 0; i < count; i++) {
        const sf = this.snowFlakes[i];
        ctx.beginPath();
        ctx.arc(sf.x, sf.y, sf.r * 0.78, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 12. Goal Banner / Broadcast Replay Tag (in screen-centered coords) + Screen-space Goal Flash
    if (liveLatest && liveLatest.phase === 'GOAL_SCORED' && liveLatest.lastGoal) {
      ctx.restore();
      if (!isReplay && this.screenFlashAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = this.screenFlashAlpha;
        ctx.fillStyle = this.screenFlashColor;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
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

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    p: PlayerEntitySnapshot,
    isLocal: boolean,
    ballX: number,
    ballY: number,
    redClub?: ClubBadge | null,
    blueClub?: ClubBadge | null
  ): void {
    const club = p.team === 'RED' ? redClub : blueClub;
    const primary =
      p.team === 'RED'
        ? club?.primaryColor || '#e5534b'
        : club?.primaryColor || '#4d82f3';
    const label = p.clubTag ? `[${p.clubTag}] ${p.username}` : p.username;

    draw25DFootballer(
      ctx,
      {
        id: p.id,
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        ballX,
        ballY,
        primaryColor: primary,
        secondaryColor: club?.secondaryColor ?? null,
        isClubJersey: Boolean(club),
        jerseyNumber: p.jerseyNumber ?? 10,
        label,
        drawLabel: false,
        isLocal,
        kickActive: p.kickActive,
        kickFlash: p.kickFlash,
        championStreak: p.championStreak,
        now: performance.now(),
      },
      this.footballerAnims
    );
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
    draw3DRollingBall(ctx, x, y, this.ballRollX, this.ballRollY, theme, this.ballAltitude);
  }

  private drawGoalBanner(
    ctx: CanvasRenderingContext2D,
    goal: NonNullable<GameSnapshot['lastGoal']>
  ): void {
    ctx.save();
    const now = performance.now();
    const isRed = goal.scoringTeam === 'RED';
    const accent = goal.isGoldenGoal ? '#facc15' : isRed ? '#ef4444' : '#3b82f6';
    const accentLight = goal.isGoldenGoal ? '#fef08a' : isRed ? '#fca5a5' : '#93c5fd';
    const title = goal.isGoldenGoal ? 'ALTIN GOL!' : 'GOOOOL!';
    const subtitle = goal.isOwnGoal
      ? `Kendi Kalesine • ${goal.scorerName}`
      : goal.assistName
        ? `${goal.scorerName}   •   Asist: ${goal.assistName}`
        : goal.scorerName;

    const boxW = 430;
    const boxH = 98;
    const bx = -boxW / 2;
    const by = -boxH / 2 - 46;

    // Outer broadcast glow
    ctx.shadowColor = `${accent}99`;
    ctx.shadowBlur = 28;

    // Angled esports broadcast frame
    const cut = 18;
    ctx.beginPath();
    ctx.moveTo(bx + cut, by);
    ctx.lineTo(bx + boxW - cut, by);
    ctx.lineTo(bx + boxW, by + boxH / 2);
    ctx.lineTo(bx + boxW - cut, by + boxH);
    ctx.lineTo(bx + cut, by + boxH);
    ctx.lineTo(bx, by + boxH / 2);
    ctx.closePath();

    const bgGrad = ctx.createLinearGradient(bx, by, bx + boxW, by + boxH);
    bgGrad.addColorStop(0, 'rgba(7, 12, 24, 0.94)');
    bgGrad.addColorStop(0.5, 'rgba(13, 21, 38, 0.96)');
    bgGrad.addColorStop(1, 'rgba(7, 12, 24, 0.94)');
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Animated diagonal metallic sheen sweep clipped inside the banner
    ctx.save();
    ctx.clip();
    ctx.shadowBlur = 0;
    const sweepPos = ((now * 0.28) % (boxW + 180)) - 90;
    const sheen = ctx.createLinearGradient(bx + sweepPos - 55, by, bx + sweepPos + 55, by + boxH);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(bx, by, boxW, boxH);

    // Top & bottom team accent glow bars
    ctx.fillStyle = accent;
    ctx.fillRect(bx + 42, by, boxW - 84, 3.5);
    ctx.fillRect(bx + 70, by + boxH - 3.5, boxW - 140, 3.5);
    ctx.restore();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Bold esports typography
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 34px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillText(title, 1.5, by + 39);
    ctx.fillStyle = accentLight;
    ctx.fillText(title, 0, by + 37);

    ctx.font = '700 14.5px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(subtitle, 0, by + 72);
    ctx.restore();
  }

  private drawReplayBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    goal: NonNullable<GameSnapshot['lastGoal']>
  ): void {
    ctx.save();
    const label = `REC  •  GOL TEKRARI  •  ${goal.scorerName}`;
    ctx.font = '800 12px Inter, system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const boxW = Math.max(230, textW + 46);

    ctx.fillStyle = 'rgba(9, 13, 22, 0.88)';
    this.roundRect(ctx, x, y, boxW, 36, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.88)';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (Math.floor(performance.now() / 320) % 2 === 0) {
      ctx.shadowColor = 'rgba(239, 68, 68, 0.9)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(x + 18, y + 18, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + 32, y + 18);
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
