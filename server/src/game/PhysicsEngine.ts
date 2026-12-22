import {
  PHYSICS,
  STADIUMS,
  type BallEntitySnapshot,
  type GameSnapshot,
  type GoalCelebrationId,
  type GoalEventInfo,
  type InputState,
  type KickEffectId,
  type MatchPhase,
  type PlayerEntitySnapshot,
  type SoundEffectType,
  type StadiumSize,
  type StadiumSpec,
  type Team,
  type VisualImpactEvent,
} from '@haxarena/shared';
import { computeBotInput, computeTeamBotAssignments } from './BotController';

export interface SimPlayer {
  id: string;
  userId: string | null;
  username: string;
  clubTag: string | null;
  avatarColor: string;
  jerseyNumber: number;
  kickEffect: KickEffectId;
  goalCelebration: GoalCelebrationId;
  championStreak: number;
  team: Team;
  isBot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  input: InputState;
  prevKickHeld: boolean;
  kickArmed: boolean;
  prevPowerHeld: boolean;
  powerKickArmed: boolean;
  powerKickCooldown: number;
  lastCurveDir: -1 | 0 | 1;
  lastCurveTick: number;
  kickFlashTicks: number;
  stamina: number;
  staminaExhausted: boolean;
  sprinting: boolean;
  goals: number;
  assists: number;
  saves: number;
  interceptions: number;
  lastSaveTick: number;
  lastInterceptionTick: number;
  lastInputTick: number;
}

interface TouchRecord {
  playerId: string;
  username: string;
  team: Team;
  celebration: GoalCelebrationId;
  tick: number;
}

export interface PhysicsCallbacks {
  onSound: (sound: SoundEffectType) => void;
  onGoal: (info: GoalEventInfo) => void;
  onMatchEnd: (winner: Team) => void;
}

const EMPTY_INPUT: InputState = {
  up: false,
  down: false,
  left: false,
  right: false,
  kick: false,
  sprint: false,
};

export class PhysicsEngine {
  public stadium: StadiumSpec;
  public phase: MatchPhase = 'WAITING';
  public tick = 0;
  public redScore = 0;
  public blueScore = 0;
  public scoreLimit: number;
  public timeLimitSec: number;
  public timeRemainingSec: number;
  public isOvertime = false;
  public isFreePractice: boolean;
  public warmupActive = false;

  public kickoffTeam: Team | null = null;
  public kickoffTouched = false;
  public lastGoal: GoalEventInfo | null = null;

  public ball: BallEntitySnapshot = { x: 0, y: 0, vx: 0, vy: 0, spin: 0, shotType: 'normal' };
  public players: Map<string, SimPlayer> = new Map();

  private ballSpin = 0;
  private ballShotType: 'normal' | 'power' | 'curve' = 'normal';
  private ballKickGraceTicks = 0;
  private ballKickShooterId: string | null = null;
  private celebrationTicks = 0;
  private lastTouch: TouchRecord | null = null;
  private prevTouch: TouchRecord | null = null;
  private elapsedTicks = 0;
  private lastCountdownSec = -1;
  private impactCounter = 0;
  private pendingImpacts: VisualImpactEvent[] = [];
  private callbacks: PhysicsCallbacks;

  constructor(
    stadiumSize: StadiumSize,
    scoreLimit: number,
    timeLimitSec: number,
    isFreePractice: boolean,
    callbacks: PhysicsCallbacks
  ) {
    this.stadium = STADIUMS[stadiumSize];
    this.scoreLimit = scoreLimit;
    this.timeLimitSec = timeLimitSec;
    this.timeRemainingSec = timeLimitSec;
    this.isFreePractice = isFreePractice;
    this.callbacks = callbacks;
  }

  public setStadium(stadiumSize: StadiumSize): void {
    this.stadium = STADIUMS[stadiumSize];
  }

  public setRules(scoreLimit: number, timeLimitSec: number): void {
    this.scoreLimit = scoreLimit;
    this.timeLimitSec = timeLimitSec;
    if (this.phase === 'WAITING') {
      this.timeRemainingSec = timeLimitSec;
    }
  }

  public getElapsedSeconds(): number {
    return Math.round(this.elapsedTicks / PHYSICS.TICK_RATE);
  }

  public addPlayer(params: {
    id: string;
    userId: string | null;
    username: string;
    clubTag: string | null;
    avatarColor: string;
    jerseyNumber?: number;
    kickEffect?: KickEffectId;
    goalCelebration?: GoalCelebrationId;
    championStreak?: number;
    team: Team;
    isBot: boolean;
  }): void {
    const existing = this.players.get(params.id);
    if (existing) {
      existing.team = params.team;
      existing.isBot = params.isBot;
      existing.username = params.username;
      existing.clubTag = params.clubTag;
      existing.avatarColor = params.avatarColor;
      existing.jerseyNumber = params.jerseyNumber ?? existing.jerseyNumber;
      existing.kickEffect = params.kickEffect ?? existing.kickEffect;
      existing.goalCelebration = params.goalCelebration ?? existing.goalCelebration;
      existing.championStreak = params.championStreak ?? existing.championStreak;
      return;
    }

    const spawn = this.computeSingleSpawn(params.team);
    this.players.set(params.id, {
      ...params,
      jerseyNumber: params.jerseyNumber ?? 10,
      kickEffect: params.kickEffect ?? 'classic',
      goalCelebration: params.goalCelebration ?? 'confetti',
      championStreak: params.championStreak ?? 0,
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      input: { ...EMPTY_INPUT },
      prevKickHeld: false,
      kickArmed: false,
      prevPowerHeld: false,
      powerKickArmed: false,
      powerKickCooldown: 0,
      lastCurveDir: 0,
      lastCurveTick: -9999,
      kickFlashTicks: 0,
      stamina: PHYSICS.STAMINA_MAX,
      staminaExhausted: false,
      sprinting: false,
      goals: 0,
      assists: 0,
      saves: 0,
      interceptions: 0,
      lastSaveTick: -9999,
      lastInterceptionTick: -9999,
      lastInputTick: this.tick,
    });
  }

  public removePlayer(id: string): void {
    this.players.delete(id);
  }

  public setPlayerInput(id: string, input: InputState): void {
    const p = this.players.get(id);
    if (!p || p.isBot) return;
    const rawCurve = input.curve === -1 ? -1 : input.curve === 1 ? 1 : 0;
    const nextInput: InputState = {
      up: Boolean(input.up),
      down: Boolean(input.down),
      left: Boolean(input.left),
      right: Boolean(input.right),
      kick: Boolean(input.kick),
      powerKick: Boolean(input.powerKick),
      curve: rawCurve,
      sprint: Boolean(input.sprint),
    };
    const changed =
      nextInput.up !== p.input.up ||
      nextInput.down !== p.input.down ||
      nextInput.left !== p.input.left ||
      nextInput.right !== p.input.right ||
      nextInput.kick !== p.input.kick ||
      Boolean(nextInput.powerKick) !== Boolean(p.input.powerKick) ||
      (nextInput.curve ?? 0) !== (p.input.curve ?? 0) ||
      Boolean(nextInput.sprint) !== Boolean(p.input.sprint);
    const anyHeld =
      nextInput.up ||
      nextInput.down ||
      nextInput.left ||
      nextInput.right ||
      nextInput.kick ||
      Boolean(nextInput.powerKick) ||
      Boolean(nextInput.sprint);
    if (changed || anyHeld) {
      p.lastInputTick = this.tick;
    }
    if (rawCurve !== 0) {
      p.lastCurveDir = rawCurve;
      p.lastCurveTick = this.tick;
    }
    p.input = nextInput;
  }

  public getInactiveHumanIds(thresholdSec: number): string[] {
    if (this.phase !== 'PLAYING' && this.phase !== 'OVERTIME') return [];
    const thresholdTicks = thresholdSec * PHYSICS.TICK_RATE;
    const inactive: string[] = [];
    for (const p of this.players.values()) {
      if (p.isBot) continue;
      const anyHeld =
        p.input.up || p.input.down || p.input.left || p.input.right || p.input.kick || Boolean(p.input.sprint);
      if (anyHeld) {
        p.lastInputTick = this.tick;
        continue;
      }
      if (this.tick - p.lastInputTick >= thresholdTicks) {
        inactive.push(p.id);
      }
    }
    return inactive;
  }

  public startMatch(): void {
    this.warmupActive = false;
    this.redScore = 0;
    this.blueScore = 0;
    this.timeRemainingSec = this.timeLimitSec;
    this.isOvertime = false;
    this.lastGoal = null;
    this.elapsedTicks = 0;
    this.lastCountdownSec = -1;
    this.tick = 0;
    this.pendingImpacts = [];
    for (const p of this.players.values()) {
      p.goals = 0;
      p.assists = 0;
      p.saves = 0;
      p.interceptions = 0;
      p.lastSaveTick = -9999;
      p.lastInterceptionTick = -9999;
      p.lastInputTick = 0;
      p.stamina = PHYSICS.STAMINA_MAX;
      p.staminaExhausted = false;
      p.sprinting = false;
    }
    this.resetKickoff('RED');
    this.callbacks.onSound('whistle');
  }

  public stopMatch(): void {
    this.phase = 'WAITING';
    this.kickoffTeam = null;
    this.kickoffTouched = false;
    this.lastGoal = null;
    this.redScore = 0;
    this.blueScore = 0;
    this.timeRemainingSec = this.timeLimitSec;
    this.isOvertime = false;
    this.pendingImpacts = [];
    this.resetPositions();
  }

  private pushImpact(ev: Omit<VisualImpactEvent, 'id'>): void {
    this.impactCounter++;
    this.pendingImpacts.push({ id: this.impactCounter, ...ev });
    if (this.pendingImpacts.length > 16) {
      this.pendingImpacts.shift();
    }
  }

  private computeSingleSpawn(team: Team): { x: number; y: number } {
    const sameTeam = Array.from(this.players.values()).filter((p) => p.team === team);
    const idx = sameTeam.length;
    const xBase =
      team === 'RED' ? -this.stadium.pitchHalfWidth * 0.45 : this.stadium.pitchHalfWidth * 0.45;
    const yOffset = idx === 0 ? 0 : idx % 2 === 1 ? -55 : 55;
    return { x: xBase, y: yOffset };
  }

  private resetPositions(): void {
    this.ball = { x: 0, y: 0, vx: 0, vy: 0, spin: 0, shotType: 'normal' };
    this.ballSpin = 0;
    this.ballShotType = 'normal';
    this.ballKickGraceTicks = 0;
    this.ballKickShooterId = null;
    this.lastTouch = null;
    this.prevTouch = null;

    const reds = Array.from(this.players.values()).filter((p) => p.team === 'RED');
    const blues = Array.from(this.players.values()).filter((p) => p.team === 'BLUE');

    const placeTeam = (list: SimPlayer[], sign: -1 | 1) => {
      const count = list.length;
      const pw = this.stadium.pitchHalfWidth;
      const ph = this.stadium.pitchHalfHeight;

      // Realistic football kickoff formations for 1v1, 2v2, 3v3, 4v4, 5v5!
      const formations: Record<number, Array<[number, number]>> = {
        1: [[0.42, 0]],
        2: [
          [0.34, -0.28],
          [0.58, 0.28],
        ],
        3: [
          [0.32, 0],
          [0.54, -0.44],
          [0.78, 0.26],
        ],
        4: [
          [0.28, -0.25],
          [0.28, 0.25],
          [0.58, -0.42],
          [0.82, 0],
        ],
        5: [
          [0.26, 0],     // Forvet
          [0.44, -0.44], // Sol Orta / Kanat
          [0.44, 0.44],  // Sağ Orta / Kanat
          [0.68, -0.32], // Defans 1
          [0.86, 0.1],   // Kaleci / Libero
        ],
      };

      const layout = formations[count];
      list.forEach((p, idx) => {
        if (layout && layout[idx]) {
          p.x = sign * pw * layout[idx][0];
          p.y = ph * layout[idx][1];
        } else {
          const spacing = Math.min(72, (ph * 1.4) / Math.max(1, count));
          p.x = sign * pw * (idx === 0 ? 0.36 : 0.62);
          p.y = (idx - (count - 1) / 2) * spacing;
        }
        p.vx = 0;
        p.vy = 0;
        p.kickArmed = false;
        p.kickFlashTicks = 0;
        p.stamina = Math.min(PHYSICS.STAMINA_MAX, p.stamina + 35);
        p.staminaExhausted = false;
        p.sprinting = false;
        p.lastInputTick = this.tick;
      });
    };

    placeTeam(reds, -1);
    placeTeam(blues, 1);
  }

  private resetKickoff(kickoffTeam: Team): void {
    this.resetPositions();
    if (this.isFreePractice) {
      this.phase = 'PLAYING';
      this.kickoffTeam = null;
      this.kickoffTouched = true;
    } else {
      this.phase = 'KICKOFF';
      this.kickoffTeam = kickoffTeam;
      this.kickoffTouched = false;
    }
    this.lastGoal = null;
  }

  public step(): void {
    this.tick++;

    if (this.phase === 'FINISHED') {
      return;
    }

    if (this.phase === 'WAITING') {
      if (!this.warmupActive) return;
      this.stepPhysicsBodies(false);
      // In warmup, return ball to center when scored so players can keep shooting freely
      const { pitchHalfWidth, goalHalfHeight } = this.stadium;
      const br = PHYSICS.BALL_RADIUS;
      if (
        Math.abs(this.ball.y) < goalHalfHeight &&
        Math.abs(this.ball.x) > pitchHalfWidth + br * 0.9
      ) {
        this.callbacks.onSound('goal');
        this.ball = { x: 0, y: 0, vx: 0, vy: 0, spin: 0, shotType: 'normal' };
        this.ballSpin = 0;
        this.ballShotType = 'normal';
      }
      return;
    }

    if (this.phase === 'GOAL_SCORED') {
      this.celebrationTicks--;
      this.stepPhysicsBodies(false);
      if (this.celebrationTicks <= 0) {
        if (!this.isFreePractice) {
          if (this.isOvertime) {
            const winner: Team = this.redScore > this.blueScore ? 'RED' : 'BLUE';
            this.phase = 'FINISHED';
            this.callbacks.onSound('fulltime');
            this.callbacks.onMatchEnd(winner);
            return;
          }
          if (
            this.scoreLimit > 0 &&
            (this.redScore >= this.scoreLimit || this.blueScore >= this.scoreLimit)
          ) {
            const winner: Team = this.redScore >= this.scoreLimit ? 'RED' : 'BLUE';
            this.phase = 'FINISHED';
            this.callbacks.onSound('fulltime');
            this.callbacks.onMatchEnd(winner);
            return;
          }
        }
        const concedingTeam: Team = this.lastGoal?.scoringTeam === 'RED' ? 'BLUE' : 'RED';
        this.resetKickoff(concedingTeam);
      }
      return;
    }

    if (this.phase === 'PLAYING' || this.phase === 'OVERTIME') {
      this.elapsedTicks++;
    }

    if (!this.isFreePractice && this.phase === 'PLAYING' && this.timeLimitSec > 0) {
      this.timeRemainingSec = Math.max(0, this.timeRemainingSec - 1 / PHYSICS.TICK_RATE);
      const ceilSec = Math.ceil(this.timeRemainingSec);
      if (ceilSec >= 1 && ceilSec <= 10 && ceilSec !== this.lastCountdownSec) {
        this.lastCountdownSec = ceilSec;
        this.callbacks.onSound(ceilSec <= 3 ? 'countdown_final' : 'countdown');
      }
      if (this.timeRemainingSec <= 0) {
        if (this.redScore !== this.blueScore) {
          const winner: Team = this.redScore > this.blueScore ? 'RED' : 'BLUE';
          this.phase = 'FINISHED';
          this.callbacks.onSound('fulltime');
          this.callbacks.onMatchEnd(winner);
          return;
        } else {
          this.isOvertime = true;
          this.phase = 'OVERTIME';
          this.callbacks.onSound('overtime');
        }
      }
    }

    this.stepPhysicsBodies(true);
  }

  private stepPhysicsBodies(checkGoals: boolean): void {
    const playerList = Array.from(this.players.values());

    // Update Bot inputs with tactical roles & single-presser coordination
    const redTeam = playerList.filter((p) => p.team === 'RED');
    const blueTeam = playerList.filter((p) => p.team === 'BLUE');
    const redAssign = computeTeamBotAssignments(redTeam, this.ball, this.stadium);
    const blueAssign = computeTeamBotAssignments(blueTeam, this.ball, this.stadium);

    for (const p of playerList) {
      if (p.isBot) {
        const assign = p.team === 'RED' ? redAssign : blueAssign;
        const role = assign.roles.get(p.id) ?? 'FWD';
        p.input = computeBotInput({
          player: p,
          allPlayers: playerList,
          ball: this.ball,
          stadium: this.stadium,
          phase: this.phase,
          kickoffTeam: this.kickoffTeam,
          kickoffTouched: this.kickoffTouched,
          role,
          isPrimaryChaser: assign.primaryChaserId === p.id,
          tick: this.tick,
        });
      }
    }

    // 1. Player input, kick & power-shot arming, acceleration & damping
    for (const p of playerList) {
      if (p.kickFlashTicks > 0) p.kickFlashTicks--;
      if (p.powerKickCooldown > 0) p.powerKickCooldown--;

      if (p.input.kick && !p.prevKickHeld) {
        p.kickArmed = true;
      } else if (!p.input.kick) {
        p.kickArmed = false;
      }
      p.prevKickHeld = p.input.kick;

      const powerHeld = Boolean(p.input.powerKick);
      if (powerHeld && !p.prevPowerHeld) {
        p.powerKickArmed = true;
      } else if (!powerHeld) {
        p.powerKickArmed = false;
      }
      p.prevPowerHeld = powerHeld;

      let ix = 0;
      let iy = 0;
      if (p.input.left) ix -= 1;
      if (p.input.right) ix += 1;
      if (p.input.up) iy -= 1;
      if (p.input.down) iy += 1;

      const isMoving = ix !== 0 || iy !== 0;

      // Consistent skill-based movement (Turbo / Shift sprint disabled)
      p.sprinting = false;
      p.stamina = PHYSICS.STAMINA_MAX;
      p.staminaExhausted = false;

      if (isMoving) {
        const len = Math.hypot(ix, iy);
        ix /= len;
        iy /= len;
        // Original HaxBall Classic: holding kick slows acceleration by 30% for fine ball control
        const accel =
          p.input.kick || p.input.powerKick ? PHYSICS.PLAYER_KICKING_ACCEL : PHYSICS.PLAYER_ACCEL;
        p.vx += ix * accel;
        p.vy += iy * accel;
      }

      p.vx *= PHYSICS.PLAYER_DAMPING;
      p.vy *= PHYSICS.PLAYER_DAMPING;

      const maxSpeed = PHYSICS.PLAYER_MAX_SPEED;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > maxSpeed) {
        const scale = maxSpeed / speed;
        p.vx *= scale;
        p.vy *= scale;
      }

      p.x += p.vx;
      p.y += p.vy;
    }

    // 2. Integrate ball + Magnus Falso (Curve) effect!
    if (this.ballKickGraceTicks > 0) this.ballKickGraceTicks--;
    const preSpeed = Math.hypot(this.ball.vx, this.ball.vy);
    if (Math.abs(this.ballSpin) > 0.015 && preSpeed > 0.28) {
      const ux = this.ball.vx / preSpeed;
      const uy = this.ball.vy / preSpeed;
      // Left perpendicular = (uy, -ux) for spin = -1 (Sol Falso); Right = (-uy, ux) for spin = +1 (Sağ Falso)
      const perpX = -uy * this.ballSpin;
      const perpY = ux * this.ballSpin;
      const magAccel = PHYSICS.CURVE_ACCEL * (Math.min(preSpeed, 4.2) / 2.0);
      this.ball.vx += perpX * magAccel;
      this.ball.vy += perpY * magAccel;
      this.ballSpin *= PHYSICS.CURVE_SPIN_DECAY;
      if (Math.abs(this.ballSpin) < 0.015) this.ballSpin = 0;
    } else {
      this.ballSpin = 0;
    }

    this.ball.vx *= PHYSICS.BALL_DAMPING;
    this.ball.vy *= PHYSICS.BALL_DAMPING;
    const ballSpeed = Math.hypot(this.ball.vx, this.ball.vy);
    if (ballSpeed > PHYSICS.BALL_MAX_SPEED) {
      const scale = PHYSICS.BALL_MAX_SPEED / ballSpeed;
      this.ball.vx *= scale;
      this.ball.vy *= scale;
    }
    if (ballSpeed < 0.72 && this.ballKickGraceTicks <= 0) {
      this.ballShotType = 'normal';
    }
    this.ball.x += this.ball.vx;
    this.ball.y += this.ball.vy;

    // 3. Kick execution (Normal Pass/Shot, Power Shot [F], and Left/Right Falso [Z/C + Kick])
    for (const p of playerList) {
      const wantsPower = p.powerKickArmed;
      const wantsNormal = p.kickArmed;
      if (!wantsPower && !wantsNormal) continue;
      const dx = this.ball.x - p.x;
      const dy = this.ball.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= PHYSICS.KICK_REACH) {
        const nx = dist > 0.0001 ? dx / dist : p.team === 'RED' ? 1 : -1;
        const ny = dist > 0.0001 ? dy / dist : 0;

        this.checkSaveBeforeTouch(p);

        const isPowerShot = wantsPower && p.powerKickCooldown <= 0;
        const heldCurve = p.input.curve === -1 ? -1 : p.input.curve === 1 ? 1 : 0;
        // 120ms curve input grace so tapping Z/C + Space/X together ALWAYS registers!
        const curveDir: -1 | 0 | 1 =
          heldCurve !== 0
            ? heldCurve
            : this.tick - p.lastCurveTick <= 15
              ? p.lastCurveDir
              : 0;
        const kickStrength = isPowerShot ? PHYSICS.POWER_KICK_STRENGTH : PHYSICS.KICK_STRENGTH;

        this.ball.vx += nx * (kickStrength * PHYSICS.BALL_INV_MASS);
        this.ball.vy += ny * (kickStrength * PHYSICS.BALL_INV_MASS);

        const newSpeed = Math.hypot(this.ball.vx, this.ball.vy);
        if (newSpeed > PHYSICS.BALL_MAX_SPEED) {
          this.ball.vx = (this.ball.vx / newSpeed) * PHYSICS.BALL_MAX_SPEED;
          this.ball.vy = (this.ball.vy / newSpeed) * PHYSICS.BALL_MAX_SPEED;
        }

        this.ballSpin = curveDir;
        this.ballShotType = isPowerShot ? 'power' : curveDir !== 0 ? 'curve' : 'normal';
        this.ballKickGraceTicks = 20;
        this.ballKickShooterId = p.id;

        p.kickArmed = false;
        p.powerKickArmed = false;
        if (isPowerShot) {
          p.powerKickCooldown = PHYSICS.POWER_KICK_COOLDOWN_TICKS;
        }
        p.kickFlashTicks = PHYSICS.KICK_FLASH_TICKS;
        this.recordBallTouch(p);
        this.pushImpact({
          type: 'kick',
          x: this.ball.x,
          y: this.ball.y,
          effect: p.kickEffect,
          shotType: this.ballShotType,
          team: p.team,
          intensity: isPowerShot ? 2.0 : Math.min(1.3, newSpeed / 3.0),
        });
        this.callbacks.onSound('kick');
      }
    }

    // 4. Player-Player collisions
    const minPlayerDist = PHYSICS.PLAYER_RADIUS * 2;
    for (let i = 0; i < playerList.length; i++) {
      for (let j = i + 1; j < playerList.length; j++) {
        const a = playerList[i];
        const b = playerList[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0 && dist < minPlayerDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minPlayerDist - dist;

          a.x -= nx * overlap * 0.5;
          a.y -= ny * overlap * 0.5;
          b.x += nx * overlap * 0.5;
          b.y += ny * overlap * 0.5;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const jImp =
              (-(1 + PHYSICS.PLAYER_PLAYER_BOUNCE) * velAlongNormal) /
              (PHYSICS.PLAYER_INV_MASS * 2);
            const impX = jImp * nx;
            const impY = jImp * ny;
            a.vx -= impX * PHYSICS.PLAYER_INV_MASS;
            a.vy -= impY * PHYSICS.PLAYER_INV_MASS;
            b.vx += impX * PHYSICS.PLAYER_INV_MASS;
            b.vy += impY * PHYSICS.PLAYER_INV_MASS;
          }
        }
      }
    }

    // 5. Player-Ball collisions (Original HaxBall Classic: invMass 0.5 vs 1.0, bCoef 0.25)
    const minBallPlayerDist = PHYSICS.PLAYER_RADIUS + PHYSICS.BALL_RADIUS;
    const totalInvMass = PHYSICS.PLAYER_INV_MASS + PHYSICS.BALL_INV_MASS;
    const ballShare = PHYSICS.BALL_INV_MASS / totalInvMass;
    const playerShare = PHYSICS.PLAYER_INV_MASS / totalInvMass;
    for (const p of playerList) {
      const dx = this.ball.x - p.x;
      const dy = this.ball.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.0001 && dist < minBallPlayerDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minBallPlayerDist - dist;

        this.checkSaveBeforeTouch(p);

        this.ball.x += nx * overlap * ballShare;
        this.ball.y += ny * overlap * ballShare;
        p.x -= nx * overlap * playerShare;
        p.y -= ny * overlap * playerShare;

        const rvx = this.ball.vx - p.vx;
        const rvy = this.ball.vy - p.vy;
        const velAlongNormal = rvx * nx + rvy * ny;
        if (velAlongNormal < 0) {
          const jImp = (-(1 + PHYSICS.PLAYER_BALL_BOUNCE) * velAlongNormal) / totalInvMass;
          this.ball.vx += jImp * PHYSICS.BALL_INV_MASS * nx;
          this.ball.vy += jImp * PHYSICS.BALL_INV_MASS * ny;
          p.vx -= jImp * PHYSICS.PLAYER_INV_MASS * nx;
          p.vy -= jImp * PHYSICS.PLAYER_INV_MASS * ny;
        }

        // Do NOT let the shooter's own follow-through body overlap wipe out their Falso spin or Power Shot flames!
        if (!(this.ballKickGraceTicks > 0 && p.id === this.ballKickShooterId)) {
          this.ballSpin *= 0.2;
          this.ballShotType = 'normal';
        }
        this.recordBallTouch(p);
      }
    }

    // 6. Goal posts collisions
    const {
      pitchHalfWidth,
      pitchHalfHeight,
      goalHalfHeight,
      goalDepth,
      outerHalfWidth,
      outerHalfHeight,
    } = this.stadium;

    const posts = [
      { x: -pitchHalfWidth, y: -goalHalfHeight },
      { x: -pitchHalfWidth, y: goalHalfHeight },
      { x: pitchHalfWidth, y: -goalHalfHeight },
      { x: pitchHalfWidth, y: goalHalfHeight },
    ];

    for (const post of posts) {
      const bdx = this.ball.x - post.x;
      const bdy = this.ball.y - post.y;
      const bDist = Math.hypot(bdx, bdy);
      const minBPost = PHYSICS.BALL_RADIUS + PHYSICS.POST_RADIUS;
      if (bDist > 0 && bDist < minBPost) {
        const nx = bdx / bDist;
        const ny = bdy / bDist;
        this.ball.x = post.x + nx * minBPost;
        this.ball.y = post.y + ny * minBPost;
        const vn = this.ball.vx * nx + this.ball.vy * ny;
        if (vn < 0) {
          this.ball.vx -= (1 + PHYSICS.BALL_POST_BOUNCE) * vn * nx;
          this.ball.vy -= (1 + PHYSICS.BALL_POST_BOUNCE) * vn * ny;
          this.ballSpin *= 0.35;
          if (Math.abs(vn) > 0.55) {
            this.pushImpact({
              type: 'post',
              x: post.x + nx * PHYSICS.POST_RADIUS,
              y: post.y + ny * PHYSICS.POST_RADIUS,
              intensity: Math.min(2, Math.abs(vn) / 1.75),
            });
            this.callbacks.onSound('post');
          }
        }
      }

      const minPPost = PHYSICS.PLAYER_RADIUS + PHYSICS.POST_RADIUS;
      for (const p of playerList) {
        const pdx = p.x - post.x;
        const pdy = p.y - post.y;
        const pDist = Math.hypot(pdx, pdy);
        if (pDist > 0 && pDist < minPPost) {
          const nx = pdx / pDist;
          const ny = pdy / pDist;
          p.x = post.x + nx * minPPost;
          p.y = post.y + ny * minPPost;
          const vn = p.vx * nx + p.vy * ny;
          if (vn < 0) {
            p.vx -= (1 + PHYSICS.PLAYER_POST_BOUNCE) * vn * nx;
            p.vy -= (1 + PHYSICS.PLAYER_POST_BOUNCE) * vn * ny;
          }
        }
      }
    }

    // 7. Player boundaries + Kickoff barrier
    for (const p of playerList) {
      const r = PHYSICS.PLAYER_RADIUS;
      if (p.x < -outerHalfWidth + r) {
        p.x = -outerHalfWidth + r;
        if (p.vx < 0) p.vx = 0;
      } else if (p.x > outerHalfWidth - r) {
        p.x = outerHalfWidth - r;
        if (p.vx > 0) p.vx = 0;
      }
      if (p.y < -outerHalfHeight + r) {
        p.y = -outerHalfHeight + r;
        if (p.vy < 0) p.vy = 0;
      } else if (p.y > outerHalfHeight - r) {
        p.y = outerHalfHeight - r;
        if (p.vy > 0) p.vy = 0;
      }

      if (this.phase === 'KICKOFF' && !this.kickoffTouched && this.kickoffTeam) {
        const isKickoffOwner = p.team === this.kickoffTeam;
        const ccRadius = this.stadium.centerCircleRadius;

        if (!isKickoffOwner) {
          if (p.team === 'RED' && p.x > -r) {
            p.x = -r;
            if (p.vx > 0) p.vx = 0;
          } else if (p.team === 'BLUE' && p.x < r) {
            p.x = r;
            if (p.vx < 0) p.vx = 0;
          }
          const distCenter = Math.hypot(p.x, p.y);
          const minCenter = ccRadius + r;
          if (distCenter < minCenter) {
            const nx = distCenter > 0.001 ? p.x / distCenter : p.team === 'RED' ? -1 : 1;
            const ny = distCenter > 0.001 ? p.y / distCenter : 0;
            p.x = nx * minCenter;
            p.y = ny * minCenter;
            if (p.team === 'RED' && p.x > -r) p.x = -r;
            if (p.team === 'BLUE' && p.x < r) p.x = r;
            const vn = p.vx * nx + p.vy * ny;
            if (vn < 0) {
              p.vx -= vn * nx;
              p.vy -= vn * ny;
            }
          }
        } else {
          const distCenter = Math.hypot(p.x, p.y);
          if (distCenter > ccRadius - r) {
            if (p.team === 'RED' && p.x > -r) {
              p.x = -r;
              if (p.vx > 0) p.vx = 0;
            } else if (p.team === 'BLUE' && p.x < r) {
              p.x = r;
              if (p.vx < 0) p.vx = 0;
            }
          }
        }
      }
    }

    // 8. Bulletproof one-sided Ball pitch & goal-net boundaries (zero line tunneling / corner teleport)
    const br = PHYSICS.BALL_RADIUS;
    let ballHitWall = false;

    // Top & bottom pitch sidelines ALWAYS contain the ball everywhere
    if (this.ball.y < -pitchHalfHeight + br) {
      this.ball.y = -pitchHalfHeight + br;
      if (this.ball.vy < 0) this.ball.vy = -this.ball.vy * PHYSICS.BALL_WALL_BOUNCE;
      ballHitWall = true;
    } else if (this.ball.y > pitchHalfHeight - br) {
      this.ball.y = pitchHalfHeight - br;
      if (this.ball.vy > 0) this.ball.vy = -this.ball.vy * PHYSICS.BALL_WALL_BOUNCE;
      ballHitWall = true;
    }

    // Left & right endlines vs goal cages
    const insideGoalMouthY = Math.abs(this.ball.y) < goalHalfHeight;
    if (!insideGoalMouthY) {
      // Strictly outside goal opening -> solid left/right pitch endlines (never leaks into goal net)
      if (this.ball.x < -pitchHalfWidth + br) {
        this.ball.x = -pitchHalfWidth + br;
        if (this.ball.vx < 0) this.ball.vx = -this.ball.vx * PHYSICS.BALL_WALL_BOUNCE;
        ballHitWall = true;
      } else if (this.ball.x > pitchHalfWidth - br) {
        this.ball.x = pitchHalfWidth - br;
        if (this.ball.vx > 0) this.ball.vx = -this.ball.vx * PHYSICS.BALL_WALL_BOUNCE;
        ballHitWall = true;
      }
    } else if (Math.abs(this.ball.x) > pitchHalfWidth) {
      // Ball has actually crossed into the left or right goal net cage
      if (this.ball.x < -pitchHalfWidth - goalDepth + br) {
        this.ball.x = -pitchHalfWidth - goalDepth + br;
        if (this.ball.vx < 0) this.ball.vx = -this.ball.vx * 0.2;
        ballHitWall = true;
      } else if (this.ball.x > pitchHalfWidth + goalDepth - br) {
        this.ball.x = pitchHalfWidth + goalDepth - br;
        if (this.ball.vx > 0) this.ball.vx = -this.ball.vx * 0.2;
        ballHitWall = true;
      }
      if (this.ball.y < -goalHalfHeight + br) {
        this.ball.y = -goalHalfHeight + br;
        if (this.ball.vy < 0) this.ball.vy = -this.ball.vy * 0.2;
        ballHitWall = true;
      } else if (this.ball.y > goalHalfHeight - br) {
        this.ball.y = goalHalfHeight - br;
        if (this.ball.vy > 0) this.ball.vy = -this.ball.vy * 0.2;
        ballHitWall = true;
      }
    }

    // Anti-pinch wall resolve: if the wall pushed the ball back into a player, push player cleanly away
    // so the ball can never jitter or clip through white pitch lines.
    if (ballHitWall) {
      for (const p of playerList) {
        const dx = this.ball.x - p.x;
        const dy = this.ball.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.0001 && dist < minBallPlayerDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minBallPlayerDist - dist;
          p.x -= nx * overlap;
          p.y -= ny * overlap;
          // Re-clamp player to outer stadium bounds
          const pr = PHYSICS.PLAYER_RADIUS;
          if (p.x < -outerHalfWidth + pr) p.x = -outerHalfWidth + pr;
          else if (p.x > outerHalfWidth - pr) p.x = outerHalfWidth - pr;
          if (p.y < -outerHalfHeight + pr) p.y = -outerHalfHeight + pr;
          else if (p.y > outerHalfHeight - pr) p.y = outerHalfHeight - pr;
        }
      }
    }

    // 9. Goal Detection
    if (checkGoals && Math.abs(this.ball.y) < goalHalfHeight) {
      if (this.ball.x < -pitchHalfWidth - br * 0.85) {
        this.handleGoalScored('BLUE');
      } else if (this.ball.x > pitchHalfWidth + br * 0.85) {
        this.handleGoalScored('RED');
      }
    }
  }

  private checkSaveBeforeTouch(player: SimPlayer): void {
    if (!this.lastTouch || this.lastTouch.team === player.team) return;
    if (this.tick - this.lastTouch.tick > PHYSICS.TICK_RATE * 3) return;

    const { pitchHalfWidth, penaltyWidth, penaltyHalfHeight } = this.stadium;
    const inOwnPenalty =
      player.team === 'RED'
        ? this.ball.x < -pitchHalfWidth + penaltyWidth && Math.abs(this.ball.y) < penaltyHalfHeight
        : this.ball.x > pitchHalfWidth - penaltyWidth && Math.abs(this.ball.y) < penaltyHalfHeight;

    const headedToGoal = player.team === 'RED' ? this.ball.vx < -1.05 : this.ball.vx > 1.05;

    if (inOwnPenalty && headedToGoal && this.tick - player.lastSaveTick >= PHYSICS.TICK_RATE * 2) {
      player.saves++;
      player.lastSaveTick = this.tick;
      player.lastInterceptionTick = this.tick;
      this.callbacks.onSound('save');
      return;
    }

    // Interception / Stop (Durdurma): cutting off an opponent's pass or shot cleanly
    const ballSpeed = Math.hypot(this.ball.vx, this.ball.vy);
    if (
      ballSpeed >= 0.85 &&
      this.tick - this.lastTouch.tick <= PHYSICS.TICK_RATE * 2.5 &&
      this.tick - player.lastInterceptionTick >= PHYSICS.TICK_RATE * 1.8
    ) {
      player.interceptions++;
      player.lastInterceptionTick = this.tick;
    }
  }

  private recordBallTouch(player: SimPlayer): void {
    if (this.phase === 'KICKOFF' && !this.kickoffTouched) {
      this.kickoffTouched = true;
      this.phase = this.isOvertime ? 'OVERTIME' : 'PLAYING';
    }

    if (!this.lastTouch || this.lastTouch.playerId !== player.id) {
      this.prevTouch = this.lastTouch;
      this.lastTouch = {
        playerId: player.id,
        username: player.username,
        team: player.team,
        celebration: player.goalCelebration,
        tick: this.tick,
      };
    } else {
      this.lastTouch.tick = this.tick;
    }
  }

  private handleGoalScored(scoringTeam: Team): void {
    if (scoringTeam === 'RED') {
      this.redScore++;
    } else {
      this.blueScore++;
    }

    let scorerName = scoringTeam === 'RED' ? 'Kırmızı Takım' : 'Mavi Takım';
    let assistName: string | null = null;
    let isOwnGoal = false;
    let celebration: GoalCelebrationId = 'confetti';

    let isHatTrickGoal = false;

    if (this.lastTouch) {
      if (this.lastTouch.team === scoringTeam) {
        scorerName = this.lastTouch.username;
        celebration = this.lastTouch.celebration;
        const scorer = this.players.get(this.lastTouch.playerId);
        if (scorer) {
          scorer.goals++;
          if (scorer.goals >= 3 && scorer.goals % 3 === 0) {
            isHatTrickGoal = true;
          }
        }

        if (
          this.prevTouch &&
          this.prevTouch.team === scoringTeam &&
          this.prevTouch.playerId !== this.lastTouch.playerId &&
          this.tick - this.prevTouch.tick <= PHYSICS.TICK_RATE * 8
        ) {
          assistName = this.prevTouch.username;
          const assister = this.players.get(this.prevTouch.playerId);
          if (assister) assister.assists++;
        }
      } else {
        isOwnGoal = true;
        scorerName = this.lastTouch.username;
      }
    }

    const goalInfo: GoalEventInfo = {
      scoringTeam,
      scorerName,
      assistName,
      isOwnGoal,
      isGoldenGoal: this.isOvertime,
      celebration,
    };

    this.lastGoal = goalInfo;
    this.phase = 'GOAL_SCORED';
    this.celebrationTicks = Math.round(PHYSICS.GOAL_CELEBRATION_SEC * PHYSICS.TICK_RATE);
    this.pushImpact({
      type: 'goal',
      x: this.ball.x,
      y: this.ball.y,
      team: scoringTeam,
      celebration,
      intensity: 2,
    });
    if (this.isOvertime) {
      this.callbacks.onSound('golden_goal');
    } else if (isHatTrickGoal) {
      this.callbacks.onSound('hat_trick');
    } else {
      this.callbacks.onSound('goal');
    }
    this.callbacks.onGoal(goalInfo);
  }

  public getSnapshot(): GameSnapshot {
    const players: PlayerEntitySnapshot[] = [];
    for (const p of this.players.values()) {
      players.push({
        id: p.id,
        username: p.username,
        clubTag: p.clubTag,
        avatarColor: p.avatarColor,
        jerseyNumber: p.jerseyNumber,
        kickEffect: p.kickEffect,
        championStreak: p.championStreak,
        team: p.team,
        x: Math.round(p.x * 100) / 100,
        y: Math.round(p.y * 100) / 100,
        vx: Math.round(p.vx * 100) / 100,
        vy: Math.round(p.vy * 100) / 100,
        kickActive: p.kickArmed || p.powerKickArmed,
        kickFlash: p.kickFlashTicks > 0,
        stamina: Math.round(p.stamina),
        sprinting: p.sprinting,
        isBot: p.isBot,
      });
    }

    const impacts = this.pendingImpacts.length > 0 ? [...this.pendingImpacts] : undefined;
    this.pendingImpacts = [];

    return {
      tick: this.tick,
      timestamp: Date.now(),
      phase: this.phase,
      kickoffTeam: this.kickoffTeam,
      kickoffTouched: this.kickoffTouched,
      redScore: this.redScore,
      blueScore: this.blueScore,
      timeRemainingSec: Math.ceil(this.timeRemainingSec),
      isOvertime: this.isOvertime,
      ball: {
        x: Math.round(this.ball.x * 100) / 100,
        y: Math.round(this.ball.y * 100) / 100,
        vx: Math.round(this.ball.vx * 100) / 100,
        vy: Math.round(this.ball.vy * 100) / 100,
        spin: Math.round(this.ballSpin * 100) / 100,
        shotType: this.ballShotType,
      },
      players,
      lastGoal: this.lastGoal,
      impacts,
    };
  }
}
