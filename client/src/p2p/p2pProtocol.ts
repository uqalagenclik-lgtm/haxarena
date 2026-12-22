import type {
  BallShotType,
  GameSnapshot,
  GoalEventInfo,
  InputState,
  MatchPhase,
  PlayerEntitySnapshot,
  RoomPlayerSlot,
  Team,
  VisualImpactEvent,
} from '@haxarena/shared';

export const PKT_INPUT = 1;
export const PKT_SNAPSHOT = 2;
export const PKT_PING = 3;
export const PKT_PONG = 4;

const PHASES: MatchPhase[] = [
  'WAITING',
  'KICKOFF',
  'PLAYING',
  'GOAL_SCORED',
  'OVERTIME',
  'FINISHED',
];

const SHOT_TYPES: BallShotType[] = ['normal', 'power', 'curve'];

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/**
 * Encodes player InputState into a 2-byte UDP packet: [PKT_INPUT, bitmask].
 */
export function encodeInputPacket(input: InputState): ArrayBuffer {
  let mask = 0;
  if (input.up) mask |= 1 << 0;
  if (input.down) mask |= 1 << 1;
  if (input.left) mask |= 1 << 2;
  if (input.right) mask |= 1 << 3;
  if (input.kick) mask |= 1 << 4;
  if (input.powerKick) mask |= 1 << 5;
  if (input.curve === -1) mask |= 1 << 6;
  else if (input.curve === 1) mask |= 1 << 7;

  const buf = new ArrayBuffer(2);
  const out = new Uint8Array(buf);
  out[0] = PKT_INPUT;
  out[1] = mask;
  return buf;
}

export function decodeInputPacket(buf: ArrayBuffer | Uint8Array): InputState | null {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (bytes.byteLength < 2 || bytes[0] !== PKT_INPUT) return null;
  const mask = bytes[1];
  const curveLeft = (mask & (1 << 6)) !== 0;
  const curveRight = (mask & (1 << 7)) !== 0;
  const curve: -1 | 0 | 1 = curveLeft && !curveRight ? -1 : curveRight && !curveLeft ? 1 : 0;
  return {
    up: (mask & (1 << 0)) !== 0,
    down: (mask & (1 << 1)) !== 0,
    left: (mask & (1 << 2)) !== 0,
    right: (mask & (1 << 3)) !== 0,
    kick: (mask & (1 << 4)) !== 0,
    powerKick: (mask & (1 << 5)) !== 0,
    curve,
    sprint: false,
  };
}

/**
 * Encodes a 5-byte direct P2P UDP ping/pong packet.
 */
export function encodePingPacket(type: typeof PKT_PING | typeof PKT_PONG, tsMs: number): ArrayBuffer {
  const buf = new ArrayBuffer(5);
  const view = new DataView(buf);
  view.setUint8(0, type);
  view.setUint32(1, tsMs >>> 0, true);
  return buf;
}

export function decodePingPacket(
  buf: ArrayBuffer | Uint8Array
): { type: typeof PKT_PING | typeof PKT_PONG; ts: number } | null {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (u8.byteLength < 5) return null;
  const type = u8[0];
  if (type !== PKT_PING && type !== PKT_PONG) return null;
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  return { type, ts: view.getUint32(1, true) };
}

/**
 * Compact binary GameSnapshot encoder (~185 bytes for 3v3 vs ~2,800 bytes JSON).
 * Zero player strings sent per frame — mapped via `rosterIds` table!
 */
export function encodeSnapshotBinary(snap: GameSnapshot, rosterIds: string[]): ArrayBuffer {
  const indexById = new Map<string, number>();
  for (let i = 0; i < rosterIds.length; i++) {
    indexById.set(rosterIds[i], i);
  }

  const validPlayers: Array<{ idx: number; p: PlayerEntitySnapshot }> = [];
  for (const p of snap.players) {
    const idx = indexById.get(p.id);
    if (idx !== undefined && idx < 255) {
      validPlayers.push({ idx, p });
    }
  }

  // Optional rare tail only when impacts or lastGoal are present
  let tailBytes: Uint8Array | null = null;
  if ((snap.impacts && snap.impacts.length > 0) || snap.lastGoal) {
    tailBytes = textEncoder.encode(
      JSON.stringify({
        i: snap.impacts && snap.impacts.length > 0 ? snap.impacts : undefined,
        g: snap.lastGoal ?? undefined,
      })
    );
  }

  // Header: 34 bytes + 20 bytes per player + optional tail
  const headerSize = 34;
  const perPlayerSize = 20;
  const totalSize = headerSize + validPlayers.length * perPlayerSize + (tailBytes ? tailBytes.byteLength : 0);

  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  let o = 0;

  view.setUint8(o, PKT_SNAPSHOT); o += 1;
  view.setUint32(o, snap.tick >>> 0, true); o += 4;
  const phaseIdx = Math.max(0, PHASES.indexOf(snap.phase));
  view.setUint8(o, phaseIdx); o += 1;
  view.setUint8(o, Math.min(255, Math.max(0, snap.redScore))); o += 1;
  view.setUint8(o, Math.min(255, Math.max(0, snap.blueScore))); o += 1;
  view.setUint16(o, Math.min(65535, Math.max(0, Math.round(snap.timeRemainingSec))), true); o += 2;

  let flags = 0;
  if (snap.isOvertime) flags |= 1 << 0;
  if (snap.kickoffTouched) flags |= 1 << 2;
  if (snap.kickoffTeam === 'RED') flags |= 1 << 3;
  else if (snap.kickoffTeam === 'BLUE') flags |= 1 << 4;
  if (tailBytes) flags |= 1 << 5;
  view.setUint8(o, flags); o += 1;

  // Ball: 5 x f32 (20 bytes) + 1 u8 shotType
  view.setFloat32(o, snap.ball.x, true); o += 4;
  view.setFloat32(o, snap.ball.y, true); o += 4;
  view.setFloat32(o, snap.ball.vx, true); o += 4;
  view.setFloat32(o, snap.ball.vy, true); o += 4;
  view.setFloat32(o, snap.ball.spin ?? 0, true); o += 4;
  const shotIdx = Math.max(0, SHOT_TYPES.indexOf(snap.ball.shotType ?? 'normal'));
  view.setUint8(o, shotIdx); o += 1;

  // Player count (1 byte) -> total header = 1+4+1+1+1+2+1+20+1+1 = 33 -> pad 1 byte to 34
  view.setUint8(o, validPlayers.length); o += 1;
  view.setUint8(o, 0); o += 1;

  for (const { idx, p } of validPlayers) {
    view.setUint8(o, idx); o += 1;
    let pFlags = 0;
    if (p.team === 'BLUE') pFlags |= 1 << 0;
    if (p.kickActive) pFlags |= 1 << 1;
    if (p.kickFlash) pFlags |= 1 << 2;
    if (p.sprinting) pFlags |= 1 << 3;
    if (p.isBot) pFlags |= 1 << 4;
    view.setUint8(o, pFlags); o += 1;
    view.setUint8(o, Math.min(255, Math.max(0, Math.round(p.stamina)))); o += 1;
    view.setUint8(o, 0); o += 1; // align 4 bytes
    view.setFloat32(o, p.x, true); o += 4;
    view.setFloat32(o, p.y, true); o += 4;
    view.setFloat32(o, p.vx, true); o += 4;
    view.setFloat32(o, p.vy, true); o += 4;
  }

  if (tailBytes) {
    new Uint8Array(buf, o).set(tailBytes);
  }

  return buf;
}

export function decodeSnapshotBinary(
  buf: ArrayBuffer | Uint8Array,
  rosterIds: string[],
  metaById: Map<string, RoomPlayerSlot>
): GameSnapshot | null {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (u8.byteLength < 34 || u8[0] !== PKT_SNAPSHOT) return null;
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let o = 1;

  const tick = view.getUint32(o, true); o += 4;
  const phase = PHASES[view.getUint8(o)] ?? 'WAITING'; o += 1;
  const redScore = view.getUint8(o); o += 1;
  const blueScore = view.getUint8(o); o += 1;
  const timeRemainingSec = view.getUint16(o, true); o += 2;
  const flags = view.getUint8(o); o += 1;

  const isOvertime = (flags & (1 << 0)) !== 0;
  const kickoffTouched = (flags & (1 << 2)) !== 0;
  const kickoffTeam: Team | null =
    (flags & (1 << 3)) !== 0 ? 'RED' : (flags & (1 << 4)) !== 0 ? 'BLUE' : null;
  const hasTail = (flags & (1 << 5)) !== 0;

  const ballX = view.getFloat32(o, true); o += 4;
  const ballY = view.getFloat32(o, true); o += 4;
  const ballVx = view.getFloat32(o, true); o += 4;
  const ballVy = view.getFloat32(o, true); o += 4;
  const ballSpin = view.getFloat32(o, true); o += 4;
  const shotType = SHOT_TYPES[view.getUint8(o)] ?? 'normal'; o += 1;

  const playerCount = view.getUint8(o); o += 1;
  o += 1; // pad

  if (u8.byteLength < o + playerCount * 20) return null;

  const players: PlayerEntitySnapshot[] = [];
  for (let i = 0; i < playerCount; i++) {
    const idx = view.getUint8(o); o += 1;
    const pFlags = view.getUint8(o); o += 1;
    const stamina = view.getUint8(o); o += 1;
    o += 1;
    const x = view.getFloat32(o, true); o += 4;
    const y = view.getFloat32(o, true); o += 4;
    const vx = view.getFloat32(o, true); o += 4;
    const vy = view.getFloat32(o, true); o += 4;

    const id = rosterIds[idx];
    if (!id) continue;
    const meta = metaById.get(id);
    const team: Team = (pFlags & (1 << 0)) !== 0 ? 'BLUE' : 'RED';
    players.push({
      id,
      username: meta?.username ?? 'Oyuncu',
      clubTag: meta?.clubTag ?? null,
      avatarColor: meta?.avatarColor ?? (team === 'RED' ? '#ef4444' : '#3b82f6'),
      jerseyNumber: meta?.jerseyNumber ?? 10,
      kickEffect: meta?.kickEffect ?? 'classic',
      championStreak: meta?.championStreak ?? 0,
      team,
      x,
      y,
      vx,
      vy,
      kickActive: (pFlags & (1 << 1)) !== 0,
      kickFlash: (pFlags & (1 << 2)) !== 0,
      stamina,
      sprinting: (pFlags & (1 << 3)) !== 0,
      isBot: (pFlags & (1 << 4)) !== 0,
    });
  }

  let impacts: VisualImpactEvent[] | undefined;
  let lastGoal: GoalEventInfo | null = null;

  if (hasTail && o < u8.byteLength) {
    try {
      const parsed = JSON.parse(textDecoder.decode(u8.subarray(o))) as {
        i?: VisualImpactEvent[];
        g?: GoalEventInfo;
      };
      if (parsed.i) impacts = parsed.i;
      if (parsed.g) lastGoal = parsed.g;
    } catch {
      // ignore malformed tail
    }
  }

  return {
    tick,
    timestamp: Date.now(),
    phase,
    redScore,
    blueScore,
    timeRemainingSec,
    isOvertime,
    kickoffTeam,
    kickoffTouched,
    ball: { x: ballX, y: ballY, vx: ballVx, vy: ballVy, spin: ballSpin, shotType },
    players,
    lastGoal,
    impacts,
  };
}
