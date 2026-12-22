/// <reference lib="webworker" />
import {
  PHYSICS,
  PhysicsEngine,
  type GameSnapshot,
  type GoalEventInfo,
  type InputState,
  type MatchEndSummary,
  type MatchPlayerStatRow,
  type RoomState,
  type SoundEffectType,
  type Team,
} from '@haxarena/shared';

type WorkerInMessage =
  | { type: 'syncRoom'; room: RoomState }
  | { type: 'input'; playerId: string; input: InputState }
  | { type: 'stop' };

export type WorkerOutMessage =
  | { type: 'snapshot'; snapshot: GameSnapshot }
  | { type: 'sound'; sound: SoundEffectType }
  | {
      type: 'goal';
      goal: GoalEventInfo;
      redScore: number;
      blueScore: number;
      timeRemainingSec: number;
      isOvertime: boolean;
    }
  | {
      type: 'ended';
      winnerTeam: Team;
      redScore: number;
      blueScore: number;
      timeRemainingSec: number;
      isOvertime: boolean;
      summary: MatchEndSummary;
    };

let engine: PhysicsEngine | null = null;
let currentRoom: RoomState | null = null;
let lastMatchSerial = -1;
let paused = false;
let running = false;
let timerId: number | null = null;
let tickCounter = 0;
let lastTime = 0;
let accumulator = 0;

const SNAPSHOT_EVERY = Math.max(1, Math.round(PHYSICS.TICK_RATE / PHYSICS.SNAPSHOT_RATE));

function post(msg: WorkerOutMessage): void {
  self.postMessage(msg);
}

function buildMatchSummary(eng: PhysicsEngine, room: RoomState, winnerTeam: Team): MatchEndSummary {
  const scoreboard: MatchPlayerStatRow[] = [];
  let maxPts = -1;
  let mvpId: string | null = null;
  for (const p of eng.players.values()) {
    const pts = p.goals * 100 + p.assists * 60 + p.saves * 45 + p.interceptions * 15;
    if (pts > maxPts) {
      maxPts = pts;
      mvpId = p.id;
    }
    scoreboard.push({
      id: p.id,
      userId: p.userId,
      username: p.username,
      clubTag: p.clubTag,
      jerseyNumber: p.jerseyNumber,
      avatarColor: p.avatarColor,
      team: p.team,
      isBot: p.isBot,
      goals: p.goals,
      assists: p.assists,
      saves: p.saves,
      interceptions: p.interceptions,
      totalPoints: pts,
      isMvp: false,
    });
  }
  for (const row of scoreboard) {
    if (row.id === mvpId) row.isMvp = true;
  }
  return {
    winnerTeam,
    redScore: eng.redScore,
    blueScore: eng.blueScore,
    isOvertime: eng.isOvertime,
    mode: room.config.mode,
    forfeited: false,
    scoreboard,
    mmrChanges: [],
  };
}

function ensureEngine(room: RoomState): PhysicsEngine {
  if (!engine) {
    engine = new PhysicsEngine(
      room.config.stadiumSize,
      room.config.scoreLimit,
      room.config.timeLimitSec,
      false,
      {
        onSound: (sound) => {
          post({ type: 'sound', sound });
        },
        onGoal: (info) => {
          if (!engine) return;
          post({
            type: 'goal',
            goal: info,
            redScore: engine.redScore,
            blueScore: engine.blueScore,
            timeRemainingSec: Math.ceil(engine.timeRemainingSec),
            isOvertime: engine.isOvertime,
          });
        },
        onMatchEnd: (winner) => {
          if (!engine || !currentRoom) return;
          const summary = buildMatchSummary(engine, currentRoom, winner);
          post({
            type: 'ended',
            winnerTeam: winner,
            redScore: engine.redScore,
            blueScore: engine.blueScore,
            timeRemainingSec: Math.ceil(engine.timeRemainingSec),
            isOvertime: engine.isOvertime,
            summary,
          });
        },
      }
    );
  }
  return engine;
}

function syncRoom(room: RoomState): void {
  currentRoom = room;
  paused = Boolean(room.paused);
  const eng = ensureEngine(room);

  eng.setStadium(room.config.stadiumSize);
  eng.setRules(room.config.scoreLimit, room.config.timeLimitSec);

  // Sync active RED/BLUE players & bots
  const activeIds = new Set<string>();
  for (const slot of room.players) {
    if (slot.team === 'SPECTATOR') continue;
    activeIds.add(slot.id);
    eng.addPlayer({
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
  for (const existingId of Array.from(eng.players.keys())) {
    if (!activeIds.has(existingId)) {
      eng.removePlayer(existingId);
    }
  }

  const serial = room.matchSerial ?? 0;
  if (room.phase === 'WAITING') {
    if (eng.phase !== 'WAITING' || serial !== lastMatchSerial) {
      eng.stopMatch();
    }
    eng.warmupActive = true;
    lastMatchSerial = serial;
  } else if (
    room.phase === 'KICKOFF' ||
    room.phase === 'PLAYING' ||
    room.phase === 'GOAL_SCORED' ||
    room.phase === 'OVERTIME'
  ) {
    if (serial !== lastMatchSerial || eng.phase === 'WAITING' || eng.phase === 'FINISHED') {
      eng.warmupActive = false;
      eng.startMatch();
      tickCounter = 0;
      lastMatchSerial = serial;
    }
  } else if (room.phase === 'FINISHED') {
    eng.phase = 'FINISHED';
    lastMatchSerial = serial;
  }

  startLoop();
  post({ type: 'snapshot', snapshot: eng.getSnapshot() });
}

function stepLoop(): void {
  if (!running || !engine) return;

  const now = performance.now();
  const dt = Math.min(80, Math.max(0, now - lastTime));
  lastTime = now;

  if (!paused && engine.phase !== 'FINISHED') {
    accumulator += dt;
    let shouldEmit = false;

    while (accumulator >= PHYSICS.TICK_MS) {
      engine.step();
      tickCounter++;
      accumulator -= PHYSICS.TICK_MS;
      if (tickCounter % SNAPSHOT_EVERY === 0) {
        shouldEmit = true;
      }
    }

    if (shouldEmit) {
      post({ type: 'snapshot', snapshot: engine.getSnapshot() });
    }
  }

  // 4ms cadence inside Web Worker — unaffected by main-tab requestAnimationFrame throttling
  timerId = self.setTimeout(stepLoop, 4);
}

function startLoop(): void {
  if (running) return;
  running = true;
  lastTime = performance.now();
  accumulator = 0;
  timerId = self.setTimeout(stepLoop, 4);
}

function stopLoop(): void {
  running = false;
  if (timerId !== null) {
    self.clearTimeout(timerId);
    timerId = null;
  }
}

self.onmessage = (ev: MessageEvent<WorkerInMessage>) => {
  const msg = ev.data;
  if (msg.type === 'syncRoom') {
    syncRoom(msg.room);
  } else if (msg.type === 'input') {
    engine?.setPlayerInput(msg.playerId, msg.input);
  } else if (msg.type === 'stop') {
    stopLoop();
    engine = null;
    currentRoom = null;
    lastMatchSerial = -1;
  }
};
