import { PHYSICS } from '@haxarena/shared';
import { drawPlayerNickname, shadeHexColor } from './stadiumVisuals';

export interface FootballerRenderOptions {
  id: string;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  ballX?: number;
  ballY?: number;
  primaryColor: string;
  secondaryColor?: string | null;
  isClubJersey?: boolean;
  jerseyNumber: number;
  label: string;
  drawLabel?: boolean;
  isLocal: boolean;
  kickActive: boolean;
  kickFlash: boolean;
  championStreak: number;
  now: number;
}

interface PlayerAnimState {
  lastX: number;
  lastY: number;
  lastNow: number;
  /** Smooth 360° facing angle in radians: 0=Right(E), -PI/2=Up(N), PI=Left(W), +PI/2=Down(S) */
  facingAngle: number;
  runPhase: number;
  speedBlend: number; // 0 = idle, 1 = full sprint
  kickTimer: number; // 1 -> 0 over ~240ms
  wasKickTriggered: boolean;
}

interface AppearanceTraits {
  skin: string;
  skinShadow: string;
  hair: string;
  hairHighlight: string;
  hairStyle: 0 | 1 | 2; // 0 = spiky swept, 1 = classic swept, 2 = sporty locs/fade
}

const SKIN_PALETTE: ReadonlyArray<[string, string]> = [
  ['#f4c59f', '#d79e72'],
  ['#e5b085', '#c58a5f'],
  ['#c6895c', '#9f663e'],
  ['#915a36', '#6e4022'],
];

const HAIR_PALETTE: ReadonlyArray<[string, string]> = [
  ['#2b211b', '#4b3b30'],
  ['#1d1f29', '#383d4f'],
  ['#4e321d', '#754e30'],
  ['#c99744', '#ebd08a'],
  ['#3b2316', '#633c26'],
];

const appearanceCache = new Map<string, AppearanceTraits>();

function getAppearance(seedKey: string): AppearanceTraits {
  const cached = appearanceCache.get(seedKey);
  if (cached) return cached;

  let h = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    h ^= seedKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const u = h >>> 0;
  const [skin, skinShadow] = SKIN_PALETTE[u % SKIN_PALETTE.length];
  const [hair, hairHighlight] = HAIR_PALETTE[(u >>> 4) % HAIR_PALETTE.length];
  const hairStyle = ((u >>> 9) % 3) as 0 | 1 | 2;

  const traits: AppearanceTraits = { skin, skinShadow, hair, hairHighlight, hairStyle };
  appearanceCache.set(seedKey, traits);
  return traits;
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Tracks smooth 360° / 8-directional facing angle, refresh-rate-independent
 * running stride, idle stance blending, and directional kick follow-through.
 */
export class FootballerAnimTracker {
  private states = new Map<string, PlayerAnimState>();

  public step(opts: FootballerRenderOptions): PlayerAnimState {
    const now = opts.now;
    let st = this.states.get(opts.id);
    if (!st) {
      const initialAngle =
        typeof opts.ballX === 'number' && typeof opts.ballY === 'number'
          ? Math.atan2(opts.ballY - opts.y, opts.ballX - opts.x)
          : 0;
      st = {
        lastX: opts.x,
        lastY: opts.y,
        lastNow: now,
        facingAngle: initialAngle,
        runPhase: 0,
        speedBlend: 0,
        kickTimer: 0,
        wasKickTriggered: false,
      };
      this.states.set(opts.id, st);
    }

    const dtMs = Math.max(1, Math.min(64, now - st.lastNow));
    const dtSec = dtMs / 1000;
    const dtScale = dtMs / 16.67;

    const dx = opts.x - st.lastX;
    const dy = opts.y - st.lastY;
    const teleported = Math.hypot(dx, dy) > 45;
    const estVx = dtSec > 0.001 && !teleported ? dx / (dtSec * 60) : 0;
    const estVy = dtSec > 0.001 && !teleported ? dy / (dtSec * 60) : 0;

    const vx = typeof opts.vx === 'number' ? opts.vx : estVx;
    const vy = typeof opts.vy === 'number' ? opts.vy : estVy;
    const speed = Math.hypot(vx, vy);

    // Determine target 8-directional / 360° facing angle
    let targetAngle = st.facingAngle;
    if (speed > 0.12) {
      targetAngle = Math.atan2(vy, vx);
    } else if (typeof opts.ballX === 'number' && typeof opts.ballY === 'number') {
      const bDist = Math.hypot(opts.ballX - opts.x, opts.ballY - opts.y);
      if (bDist > 4) {
        targetAngle = Math.atan2(opts.ballY - opts.y, opts.ballX - opts.x);
      }
    }

    // Trigger kick animation & face directly toward ball when shooting!
    const kickTrigger = opts.kickFlash || opts.kickActive;
    if (opts.kickFlash || (kickTrigger && !st.wasKickTriggered)) {
      st.kickTimer = 1.0;
      if (typeof opts.ballX === 'number' && typeof opts.ballY === 'number') {
        const bDist = Math.hypot(opts.ballX - opts.x, opts.ballY - opts.y);
        if (bDist > 2) {
          targetAngle = Math.atan2(opts.ballY - opts.y, opts.ballX - opts.x);
        }
      }
    }
    st.wasKickTriggered = kickTrigger;

    // Smooth shortest-arc angular turn (snappier when kicking or sprinting)
    const turnResponsiveness = st.kickTimer > 0.5 ? 0.45 : speed > 0.2 ? 0.62 : 0.78;
    const angleDiff = wrapAngle(targetAngle - st.facingAngle);
    st.facingAngle = wrapAngle(st.facingAngle + angleDiff * (1 - Math.pow(turnResponsiveness, dtScale)));

    // Smoothly blend between Idle (0) and Full Sprint (1)
    const targetBlend = Math.min(1, Math.max(0, (speed - 0.06) / 1.4));
    const blendAlpha = 1 - Math.pow(0.75, dtScale);
    st.speedBlend += (targetBlend - st.speedBlend) * blendAlpha;

    // Advance stride phase proportionally to ground speed
    if (st.speedBlend > 0.02) {
      st.runPhase += dtSec * (5.5 + Math.min(speed, 3.2) * 5.6);
      if (st.runPhase > Math.PI * 200) st.runPhase -= Math.PI * 200;
    }

    if (st.kickTimer > 0) {
      st.kickTimer = Math.max(0, st.kickTimer - dtSec / 0.24);
    }

    st.lastX = opts.x;
    st.lastY = opts.y;
    st.lastNow = now;
    return st;
  }

  public prune(activeIds: Set<string>): void {
    for (const key of this.states.keys()) {
      if (!activeIds.has(key)) this.states.delete(key);
    }
  }
}

const INK = '#151a26';

/** Helper: draws a cel-shaded rounded capsule between two 2D points. */
function drawCapsule(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  fill: string,
  outlineWidth = 1.15
): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = thickness + outlineWidth * 2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = fill;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** Draws an articulated leg (shorts thigh -> knee -> sock -> directional cleat). */
function drawDirectionalLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  kneeX: number,
  kneeY: number,
  footX: number,
  footY: number,
  fx: number,
  fy: number,
  shortsColor: string,
  skinColor: string,
  sockColor: string,
  shadeAmt: number
): void {
  const sCol = shadeAmt !== 0 ? shadeHexColor(shortsColor, shadeAmt) : shortsColor;
  const kCol = shadeAmt !== 0 ? shadeHexColor(skinColor, shadeAmt) : skinColor;
  const sockCol = shadeAmt !== 0 ? shadeHexColor(sockColor, shadeAmt) : sockColor;

  // 1. Thigh (Shorts)
  drawCapsule(ctx, hipX, hipY, kneeX, kneeY, 4.3, sCol, 1.1);

  // 2. Lower leg: bare knee top + team sock lower 65%
  const sockStartX = kneeX + (footX - kneeX) * 0.34;
  const sockStartY = kneeY + (footY - kneeY) * 0.34;
  drawCapsule(ctx, kneeX, kneeY, sockStartX, sockStartY, 3.1, kCol, 1.0);
  drawCapsule(ctx, sockStartX, sockStartY, footX, footY, 3.1, sockCol, 1.0);

  // White sock cuff band perpendicular to lower leg
  const legAng = Math.atan2(footY - kneeY, footX - kneeX);
  const cpx = -Math.sin(legAng) * 1.45;
  const cpy = Math.cos(legAng) * 1.45;
  ctx.strokeStyle = shadeAmt < -0.1 ? 'rgba(226,232,240,0.75)' : '#f8fafc';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(sockStartX - cpx, sockStartY - cpy);
  ctx.lineTo(sockStartX + cpx, sockStartY + cpy);
  ctx.stroke();

  // 3. Directional Football Cleat (points cleanly along fx/fy!)
  ctx.save();
  ctx.translate(footX, footY);
  const toeX = fx * 3.4;
  const toeY = fy * 1.8;
  ctx.fillStyle = shadeAmt < -0.1 ? '#1e2533' : '#2c3649';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(toeX * 0.35, toeY * 0.35, 2.7 + Math.abs(fx) * 1.1, 2.0 + Math.abs(fy) * 0.7, Math.atan2(toeY, toeX) * 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Sole / lace highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(-toeX * 0.15, -toeY * 0.15);
  ctx.lineTo(toeX * 0.65, toeY * 0.55);
  ctx.stroke();
  ctx.restore();
}

/** Draws an articulated arm (short jersey sleeve + cuff line + forearm + fist). */
function drawDirectionalArm(
  ctx: CanvasRenderingContext2D,
  shX: number,
  shY: number,
  elbowX: number,
  elbowY: number,
  handX: number,
  handY: number,
  jerseyColor: string,
  skinColor: string,
  shadeAmt: number
): void {
  const jCol = shadeAmt !== 0 ? shadeHexColor(jerseyColor, shadeAmt) : jerseyColor;
  const sCol = shadeAmt !== 0 ? shadeHexColor(skinColor, shadeAmt) : skinColor;

  const sleeveEndX = shX + (elbowX - shX) * 0.58;
  const sleeveEndY = shY + (elbowY - shY) * 0.58;

  // Forearm
  drawCapsule(ctx, sleeveEndX, sleeveEndY, elbowX, elbowY, 2.6, sCol, 0.95);
  drawCapsule(ctx, elbowX, elbowY, handX, handY, 2.4, sCol, 0.95);

  // Short jersey sleeve
  drawCapsule(ctx, shX, shY, sleeveEndX, sleeveEndY, 3.5, jCol, 1.05);

  // Clean perpendicular white sleeve cuff line
  const ang = Math.atan2(sleeveEndY - shY, sleeveEndX - shX);
  const px = -Math.sin(ang) * 1.65;
  const py = Math.cos(ang) * 1.65;
  ctx.strokeStyle = shadeAmt < -0.1 ? 'rgba(241,245,249,0.72)' : '#ffffff';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(sleeveEndX - px, sleeveEndY - py);
  ctx.lineTo(sleeveEndX + px, sleeveEndY + py);
  ctx.stroke();

  // Clenched fist
  ctx.fillStyle = sCol;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.arc(handX, handY, 1.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/**
 * Renders a true 8-directional / 360° cel-shaded 2.5D animated footballer!
 * - Facing Up (N / NE / NW): authentic back view showing full back hair & bold back jersey number.
 * - Facing Down (S / SE / SW): authentic front view showing eyes, face, chest collar & front strides.
 * - Facing Left / Right (E / W): athletic side-profile sprint with leaning torso & wind streaks.
 * - 360° Zero-Gap Ball Contact IK: front cleat physically touches the ball from EVERY angle!
 */
export function draw25DFootballer(
  ctx: CanvasRenderingContext2D,
  opts: FootballerRenderOptions,
  tracker: FootballerAnimTracker
): void {
  const r = PHYSICS.PLAYER_RADIUS;
  const bR = PHYSICS.BALL_RADIUS;
  const { x, y } = opts;
  const st = tracker.step(opts);
  const traits = getAppearance(opts.id || opts.label);

  const yaw = st.facingAngle;
  const fx = Math.cos(yaw); // +1 right, -1 left
  const fy = Math.sin(yaw); // +1 front (down), -1 back (up)
  const facingFront = fy > 0.18;

  const isKicking = opts.kickActive || opts.kickFlash || st.kickTimer > 0.15;
  const kickArc = Math.sin(st.kickTimer * Math.PI);
  const blend = st.speedBlend;
  const phase = st.runPhase;
  const idleBreath = Math.sin(opts.now * 0.0042 + (x + y) * 0.03) * (1 - blend);

  const jerseyMain = opts.primaryColor;
  const jerseyDark = shadeHexColor(jerseyMain, -0.26);
  const jerseyLight = shadeHexColor(jerseyMain, 0.18);
  const shortsColor =
    opts.isClubJersey && opts.secondaryColor
      ? opts.secondaryColor
      : shadeHexColor(jerseyMain, -0.22);

  ctx.save();

  // 1. TRUE 1:1 Physics-Locked Segmented Ground Ring (Exact PLAYER_RADIUS in ALL 360° — ZERO gap!)
  const ringR = r - 0.3;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = isKicking
    ? 'rgba(255, 255, 255, 0.95)'
    : opts.isLocal
      ? 'rgba(255, 255, 255, 0.65)'
      : 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = isKicking ? 2.2 : opts.isLocal ? 1.65 : 1.15;
  ctx.lineCap = 'round';
  const segCount = 4;
  const gap = 0.22;
  const segSpan = (Math.PI * 2) / segCount - gap;
  const rotOffset = opts.isLocal ? 0.35 : 0.75;
  for (let i = 0; i < segCount; i++) {
    const a0 = rotOffset + i * (segSpan + gap);
    ctx.beginPath();
    ctx.arc(0, 0, ringR, a0, a0 + segSpan);
    ctx.stroke();
  }
  ctx.restore();

  // 2. Compute 360° Ball Proximity & Exact Contact Point (Zero-Gap Dribbling & Kicking!)
  let ballDist = 9999;
  let contactWorldX = fx * 14;
  let contactWorldY = fy * 14;
  let dribbleBlend = 0;
  if (typeof opts.ballX === 'number' && typeof opts.ballY === 'number') {
    const bdx = opts.ballX - x;
    const bdy = opts.ballY - y;
    ballDist = Math.hypot(bdx, bdy);
    if (ballDist > 0.001) {
      const contactDist = Math.max(4, Math.min(r + 2.5, ballDist - bR + 1.8));
      contactWorldX = (bdx / ballDist) * contactDist;
      contactWorldY = (bdy / ballDist) * contactDist;
      const touchMax = r + bR + 8.5;
      const touchFull = r + bR + 1.5;
      dribbleBlend = Math.max(0, Math.min(1, (touchMax - ballDist) / (touchMax - touchFull)));
    }
  }

  // Subtle body shift toward the ball when dribbling closely so torso & feet hug the ball in all 8 directions
  const bodyScale = 1.14;
  const shiftWorldX =
    dribbleBlend > 0 && typeof opts.ballX === 'number'
      ? ((opts.ballX - x) / Math.max(1, ballDist)) * 3.8 * dribbleBlend
      : 0;
  const shiftWorldY =
    dribbleBlend > 0 && typeof opts.ballY === 'number'
      ? ((opts.ballY - y) / Math.max(1, ballDist)) * 5.2 * dribbleBlend
      : 0;

  // 3. Soft 2.5D Ground Contact Shadow
  ctx.save();
  const shadowScale = 1 - Math.abs(Math.sin(phase)) * 0.1 * blend;
  ctx.fillStyle = 'rgba(6, 12, 18, 0.36)';
  ctx.beginPath();
  ctx.ellipse(
    x + shiftWorldX * 0.6,
    y + 4.2 + shiftWorldY * 0.5,
    r * 0.72 * shadowScale,
    r * 0.44 * shadowScale,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.restore();

  // 4. 360° Directional Sprint Wind-Lines trailing directly behind movement direction!
  if (blend > 0.55) {
    const streakAlpha = (blend - 0.55) * 0.72;
    ctx.save();
    ctx.translate(x, y - 6);
    ctx.rotate(yaw);
    ctx.strokeStyle = `rgba(255, 255, 255, ${streakAlpha.toFixed(2)})`;
    ctx.lineCap = 'round';
    const lengths = [11, 15, 9];
    const offsets = [-6, 0, 6];
    for (let i = 0; i < 3; i++) {
      const jitter = Math.sin(opts.now * 0.025 + i * 2.1) * 2.0;
      ctx.lineWidth = i === 1 ? 1.35 : 0.95;
      ctx.beginPath();
      ctx.moveTo(-11 - jitter, offsets[i]);
      ctx.lineTo(-11 - lengths[i] - jitter, offsets[i]);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 5. 360° Directional Kick Motion Swoosh Arc (aligned directly toward ball / facing!)
  if (kickArc > 0.08) {
    const kickAngle =
      typeof opts.ballX === 'number' && typeof opts.ballY === 'number' && ballDist < 70
        ? Math.atan2(opts.ballY - y, opts.ballX - x)
        : yaw;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(kickAngle);
    ctx.strokeStyle = `rgba(255, 255, 255, ${(kickArc * 0.8).toFixed(2)})`;
    ctx.lineWidth = 2.6 * kickArc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r + 1.2, -0.6, 0.6);
    ctx.stroke();

    ctx.strokeStyle = `rgba(250, 204, 21, ${(kickArc * 0.48).toFixed(2)})`;
    ctx.lineWidth = 1.4 * kickArc;
    ctx.beginPath();
    ctx.arc(0, 0, r - 1.6, -0.45, 0.45);
    ctx.stroke();
    ctx.restore();
  }

  // 6. FULL 8-DIRECTIONAL / 360° 2.5D ARTICULATED FOOTBALLER FIGURE
  ctx.save();
  ctx.translate(x + shiftWorldX, y + 3.6 + shiftWorldY);
  ctx.scale(bodyScale, bodyScale);

  const strideBounce = Math.abs(Math.sin(phase)) * 2.1 * blend;
  const bodyLift = -strideBounce + idleBreath * 0.48;

  // Forward lean vector in screen space (leans into the exact direction of travel!)
  const leanStrength = blend * 3.4 + kickArc * 1.6;
  const hipX = fx * blend * 1.1;
  const hipY = -7.6 + bodyLift;
  const shX = hipX + fx * leanStrength;
  const shY = hipY - 9.8 + fy * leanStrength * 0.35;

  // Right & Left anatomical lateral vectors perpendicular to facing direction (fx, fy)
  // In screen coords: character's anatomical RIGHT is (-fy, +fx * 0.25)
  const rightVecX = -fy;
  const rightVecY = fx * 0.24;

  // Shoulder & hip anchors for Left (-1) and Right (+1) sides
  const shoulderSpread = 4.6;
  const hipSpread = 3.2;

  const rShX = shX + rightVecX * shoulderSpread;
  const rShY = shY + rightVecY * shoulderSpread + 1.2;
  const lShX = shX - rightVecX * shoulderSpread;
  const lShY = shY - rightVecY * shoulderSpread + 1.2;

  const rHipX = hipX + rightVecX * hipSpread;
  const rHipY = hipY + rightVecY * hipSpread + 0.5;
  const lHipX = hipX - rightVecX * hipSpread;
  const lHipY = hipY - rightVecY * hipSpread + 0.5;

  // True 3D Z-depth for Left & Right sides (+ = closer to camera, - = further from camera)
  // Right side is closer to camera when facing Left (fx < 0); Left side is closer when facing Right (fx > 0)
  const rSideZ = -fx * 0.8;
  const lSideZ = fx * 0.8;

  // --- 360° Stride Kinematics for Right (+stride) & Left (-stride) Legs ---
  const stride = Math.sin(phase);
  const strideCos = Math.cos(phase);

  const buildLeg = (side: 1 | -1, hX: number, hY: number, phaseSign: number) => {
    const s = stride * phaseSign;
    const sc = strideCos * phaseSign;
    // Idle stance: feet planted shoulder-width apart with slight athletic offset
    const idleKneeX = hX + rightVecX * side * 0.7 + fx * 1.2;
    const idleKneeY = hY + 4.3 + fy * 0.6;
    const idleFootX = hX + rightVecX * side * 1.2 + fx * 1.8;
    const idleFootY = 0.8 + rightVecY * side * 1.2 + fy * 1.2;

    // Running stride projected cleanly along the exact 360° direction (fx, fy)!
    const stepForward = s * 8.6;
    const kneeForward = s * 5.2 + 1.1;
    const liftFoot = Math.max(0, -sc) * 4.2;
    const liftKnee = Math.max(0, s) * 2.2;

    const runKneeX = hX + fx * kneeForward;
    const runKneeY = hY + 4.5 + fy * kneeForward * 0.52 - liftKnee;
    const runFootX = hX + fx * stepForward - fx * Math.max(0, -sc) * 1.6;
    const runFootY = 0.8 + fy * stepForward * 0.58 - liftFoot;

    return {
      hipX: hX,
      hipY: hY,
      kneeX: idleKneeX + (runKneeX - idleKneeX) * blend,
      kneeY: idleKneeY + (runKneeY - idleKneeY) * blend,
      footX: idleFootX + (runFootX - idleFootX) * blend,
      footY: idleFootY + (runFootY - idleFootY) * blend,
      z: (side === 1 ? rSideZ : lSideZ) + s * fy * 0.7,
    };
  };

  const rightLeg = buildLeg(1, rHipX, rHipY, 1);
  const leftLeg = buildLeg(-1, lHipX, lHipY, -1);

  // --- 360° Kick Strike ONLY (During dribbling, footballer keeps their natural smooth running/walking stride!) ---
  if (kickArc > 0.02) {
    const targetFootX = (contactWorldX - shiftWorldX) / bodyScale;
    const targetFootY = (contactWorldY - 3.6 - shiftWorldY) / bodyScale;

    // Pick whichever leg is closer to the ball so kicking never crosses awkwardly
    const distR = Math.hypot(targetFootX - rightLeg.hipX, targetFootY - rightLeg.hipY);
    const distL = Math.hypot(targetFootX - leftLeg.hipX, targetFootY - leftLeg.hipY);
    const activeLeg = distR <= distL ? rightLeg : leftLeg;
    const plantLeg = activeLeg === rightLeg ? leftLeg : rightLeg;

    const dxH = targetFootX - activeLeg.hipX;
    const dyH = targetFootY - activeLeg.hipY;
    const distH = Math.hypot(dxH, dyH);
    const maxKickLeg = 13.0;
    const clampedX = distH > maxKickLeg ? activeLeg.hipX + (dxH / distH) * maxKickLeg : targetFootX;
    const clampedY = distH > maxKickLeg ? activeLeg.hipY + (dyH / distH) * maxKickLeg : targetFootY;

    const ikKneeX = activeLeg.hipX + (clampedX - activeLeg.hipX) * 0.52 + fx * 1.1;
    const ikKneeY = activeLeg.hipY + (clampedY - activeLeg.hipY) * 0.48 - 1.2;

    activeLeg.kneeX += (ikKneeX - activeLeg.kneeX) * kickArc;
    activeLeg.kneeY += (ikKneeY - activeLeg.kneeY) * kickArc;
    activeLeg.footX += (clampedX - activeLeg.footX) * kickArc;
    activeLeg.footY += (clampedY - activeLeg.footY) * kickArc;
    if (fy >= -0.25) activeLeg.z += 0.65 * kickArc;

    // Plant support leg firmly on the turf during the strike
    plantLeg.kneeX += (plantLeg.hipX - fx * 2.0 - plantLeg.kneeX) * kickArc;
    plantLeg.kneeY += (plantLeg.hipY + 4.4 - plantLeg.kneeY) * kickArc;
    plantLeg.footX += (plantLeg.hipX - fx * 3.4 - plantLeg.footX) * kickArc;
    plantLeg.footY += (0.8 - plantLeg.footY) * kickArc;
  }

  // --- 360° Arm Kinematics (Pumping Opposite to Legs in ALL 8 Directions!) ---
  const buildArm = (side: 1 | -1, sX: number, sY: number, phaseSign: number) => {
    const swing = -stride * phaseSign; // opposite to same-side leg
    const outX = rightVecX * side;
    const outY = rightVecY * side;

    const idleElbowX = sX + outX * 2.4 - fx * 1.0;
    const idleElbowY = sY + 3.6 + outY * 1.2;
    const idleHandX = idleElbowX + outX * 1.2 + fx * 2.6;
    const idleHandY = idleElbowY + 2.4 + fy * 1.1;

    const runElbowX = sX + outX * 2.6 + fx * (swing * 4.4);
    const runElbowY = sY + 3.0 + fy * (swing * 2.4) - Math.max(0, swing) * 1.2;
    const runHandX = runElbowX + outX * 0.9 + fx * (2.6 + swing * 2.2);
    const runHandY = runElbowY + 1.2 - Math.max(0, swing) * 2.4 + fy * (1.2 + swing * 1.4);

    // Extra athletic counterbalance during kick
    const kickSpread = kickArc * side * 2.2;

    return {
      shX: sX,
      shY: sY,
      elbowX: idleElbowX + (runElbowX - idleElbowX) * blend + outX * kickSpread,
      elbowY: idleElbowY + (runElbowY - idleElbowY) * blend - kickArc * 0.8,
      handX: idleHandX + (runHandX - idleHandX) * blend + outX * kickSpread * 1.4,
      handY: idleHandY + (runHandY - idleHandY) * blend - kickArc * 1.2,
      z: (side === 1 ? rSideZ : lSideZ) + swing * fy * 0.45,
    };
  };

  const rightArm = buildArm(1, rShX, rShY, 1);
  const leftArm = buildArm(-1, lShX, lShY, -1);

  // Helper closures for drawing torso, head, and limbs in TRUE 3D Z-ORDER!
  const drawTorsoAndPelvis = () => {
    // Shorts Pelvis
    ctx.save();
    ctx.translate(hipX, hipY);
    ctx.fillStyle = shortsColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0.4, 4.6 + Math.abs(fy) * 1.2, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // True 3D-Rotating Athletic Jersey Torso (asymmetric chest/back profile in side views, wide shoulders front/back!)
    const torsoW = 4.6 + Math.abs(fy) * 2.2;
    const torsoH = 6.2;
    const midX = (hipX + shX) * 0.5;
    const midY = (hipY + shY) * 0.5;
    const tiltAngle = fx * (blend * 0.3 + kickArc * 0.14);

    // Subtle chest bulge on the forward-facing side (+fx) when viewed from the side!
    const sideAmount = Math.abs(fx);
    const chestBulge = fx * 1.35 * sideAmount;

    ctx.save();
    ctx.translate(midX, midY);
    ctx.rotate(tiltAngle);

    ctx.beginPath();
    ctx.moveTo(-torsoW + 1.0, -torsoH);
    ctx.quadraticCurveTo(chestBulge * 0.4, -torsoH - 1.1, torsoW - 1.0, -torsoH);
    ctx.quadraticCurveTo(torsoW + 0.9 + Math.max(0, chestBulge), -0.8, torsoW - 1.0, torsoH);
    ctx.quadraticCurveTo(0, torsoH + 1.3, -torsoW + 1.0, torsoH);
    ctx.quadraticCurveTo(-torsoW - 0.9 + Math.min(0, chestBulge), -0.8, -torsoW + 1.0, -torsoH);
    ctx.closePath();

    // Directional 3D lighting gradient shifts with facing angle so torso genuinely turns in 3D!
    const lightShift = fx * 2.4;
    const torsoGrad = ctx.createLinearGradient(-torsoW + lightShift, -torsoH, torsoW + lightShift, torsoH);
    torsoGrad.addColorStop(0, jerseyLight);
    torsoGrad.addColorStop(0.55, jerseyMain);
    torsoGrad.addColorStop(1, jerseyDark);
    ctx.fillStyle = torsoGrad;
    ctx.fill();

    ctx.save();
    ctx.clip();

    // Optional vertical club stripe shifts across the cylindrical torso as it rotates!
    if (opts.isClubJersey && opts.secondaryColor) {
      const stripeShift = fx * (facingFront ? 2.2 : -2.2);
      ctx.fillStyle = opts.secondaryColor;
      ctx.fillRect(-1.7 + stripeShift, -torsoH - 2, 3.4, torsoH * 2 + 4);
    }

    // Side seam stripe (visible in side & 3/4 views so torso rotation is immediately readable!)
    if (sideAmount > 0.25) {
      const seamX = -fx * 0.35;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(seamX, -torsoH + 1);
      ctx.quadraticCurveTo(seamX - fx * 0.8, 0, seamX, torsoH - 1);
      ctx.stroke();
    }

    // Front Jersey Details (ONLY visible when facing Down / Front 3/4: fy > 0.15!)
    if (fy > 0.15) {
      const frontVis = Math.min(1, (fy - 0.15) / 0.55);
      ctx.globalAlpha = frontVis;

      // Crisp athletic V-neck front collar (rotates horizontally with fx!)
      const collarX = fx * 2.2;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(collarX - 2.6 * Math.max(0.55, fy), -torsoH + 0.1);
      ctx.lineTo(collarX, -torsoH + 3.1);
      ctx.lineTo(collarX + 2.6 * Math.max(0.55, fy), -torsoH + 0.1);
      ctx.stroke();

      // Small gleaming team/club crest badge on left chest (rotates with torso!)
      const crestX = collarX + 2.2 * Math.max(0.4, fy);
      const crestY = -1.6;
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(crestX, crestY, 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle front jersey sponsor/chest horizontal accent band
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(collarX - 3.6, 1.0, 7.2, 1.8);
      ctx.globalAlpha = 1;
    }

    // Back Jersey Details + TRUE 3D-ROTATING JERSEY NUMBER (ONLY visible from Back / Back 3/4 / Side — NEVER on front chest!)
    if (fy < 0.25) {
      // backVis = 1.0 when facing straight up (fy=-1), ~0.75 in side profile (fy=0), 0.0 when facing front (fy>=0.25)
      const backVis = Math.min(1, Math.max(0, (0.25 - fy) / 0.65));
      // Horizontal foreshortening of the number as the back turns away toward side profile!
      const numScaleX = 0.52 + Math.max(0, -fy) * 0.48;
      // Number slides cleanly toward the back edge of the torso when viewed from the side!
      const numX = -fx * (1 - Math.max(0, -fy)) * 2.15;

      // Clean rounded back collar
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(-fx * 1.4, -torsoH + 0.2, 2.6, 0.15, Math.PI - 0.15);
      ctx.stroke();

      ctx.save();
      ctx.globalAlpha = backVis;
      ctx.translate(numX, 0.7);
      ctx.scale(numScaleX, 1);
      ctx.font = '900 7.6px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.74)';
      ctx.strokeText(String(opts.jerseyNumber), 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(opts.jerseyNumber), 0, 0);
      ctx.restore();
    }

    ctx.restore(); // end torso clip

    // Outer dark ink torso outline
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-torsoW + 1.0, -torsoH);
    ctx.quadraticCurveTo(chestBulge * 0.4, -torsoH - 1.1, torsoW - 1.0, -torsoH);
    ctx.quadraticCurveTo(torsoW + 0.9 + Math.max(0, chestBulge), -0.8, torsoW - 1.0, torsoH);
    ctx.quadraticCurveTo(0, torsoH + 1.3, -torsoW + 1.0, torsoH);
    ctx.quadraticCurveTo(-torsoW - 0.9 + Math.min(0, chestBulge), -0.8, -torsoW + 1.0, -torsoH);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
  };

  const drawHeadAndHair = () => {
    const headX = shX + fx * (1.2 + blend * 0.9);
    const headY = shY - 5.1 + fy * 0.6;
    const headR = 5.2;

    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(fx * blend * 0.14);

    // Side ears (visible on both sides when facing straight up or straight down!)
    if (Math.abs(fy) > 0.35) {
      ctx.fillStyle = traits.skin;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(-headR + 0.2, 0.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(headR - 0.2, 0.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Head base sphere with warm cel shading
    const faceGrad = ctx.createRadialGradient(fx * 1.4, -1.2, 0.7, 0, 0, headR * 1.15);
    faceGrad.addColorStop(0, traits.skin);
    faceGrad.addColorStop(0.75, traits.skin);
    faceGrad.addColorStop(1, traits.skinShadow);
    ctx.fillStyle = faceGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0, 0, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // --- DIRECTIONAL HAIR & FACE DETAILS ---
    if (fy < -0.45) {
      // === BACK VIEW (ÜST / N, NE, NW): Full hair covering the back of the head! ===
      ctx.fillStyle = traits.hair;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(0, -0.4, headR + 0.3, Math.PI * 0.88, Math.PI * 2.12);
      ctx.quadraticCurveTo(headR * 0.6, headR * 0.65, 0, headR * 0.45);
      ctx.quadraticCurveTo(-headR * 0.6, headR * 0.65, -headR - 0.2, 1.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Top hair spikes / tuft silhouette
      if (traits.hairStyle === 0) {
        ctx.beginPath();
        ctx.moveTo(-3.2, -headR + 0.6);
        ctx.lineTo(-1.4, -headR - 1.9);
        ctx.lineTo(0.4, -headR + 0.2);
        ctx.lineTo(2.2, -headR - 1.5);
        ctx.lineTo(3.6, -headR + 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Subtle back-of-head hair sheen
      ctx.strokeStyle = traits.hairHighlight;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(0, -1.0, headR * 0.62, -Math.PI * 0.8, -Math.PI * 0.2);
      ctx.stroke();
    } else if (fy > 0.42) {
      // === FRONT / 3/4 FRONT VIEW (AŞAĞI / S, SE, SW): Expressive Eyes + Front Hair Fringe! ===
      const eyeCenterX = fx * 1.9;
      const eyeY = 0.8;
      const eyeSpread = 1.9 * (1 - Math.abs(fx) * 0.22);

      // Crisp athletic dark eyes
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(eyeCenterX - eyeSpread, eyeY, 0.95, 0, Math.PI * 2);
      ctx.arc(eyeCenterX + eyeSpread, eyeY, 0.95, 0, Math.PI * 2);
      ctx.fill();

      // Tiny white eye catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(eyeCenterX - eyeSpread + 0.28, eyeY - 0.28, 0.32, 0, Math.PI * 2);
      ctx.arc(eyeCenterX + eyeSpread + 0.28, eyeY - 0.28, 0.32, 0, Math.PI * 2);
      ctx.fill();

      // Front Hair Crown & Swept Bangs
      ctx.fillStyle = traits.hair;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, -0.6, headR + 0.25, Math.PI * 1.06, Math.PI * 1.94);
      if (traits.hairStyle === 0) {
        // Spiky front bangs
        ctx.lineTo(3.4, -1.4);
        ctx.lineTo(1.6, -2.8);
        ctx.lineTo(0.2, -1.0);
        ctx.lineTo(-1.8, -2.8);
        ctx.lineTo(-4.2, -1.2);
      } else {
        ctx.quadraticCurveTo(0, -3.2, -headR, -1.2);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Top hair highlight
      ctx.strokeStyle = traits.hairHighlight;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(-2.4, -headR + 1.2);
      ctx.quadraticCurveTo(0, -headR + 0.2, 2.4, -headR + 1.2);
      ctx.stroke();
    } else {
      // === SIDE / 3/4 SIDE PROFILE (SAĞ / SOL / E, W, NE, SE, NW, SW) ===
      const dir = fx >= 0 ? 1 : -1;
      ctx.save();
      ctx.scale(dir, 1);

      // Profile eye on front side of face (subtle & crisp)
      if (fy > -0.25) {
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(2.6, 0.4, 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      // Dynamic Profile Hair
      ctx.fillStyle = traits.hair;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      if (traits.hairStyle === 0) {
        ctx.moveTo(-headR + 0.2, 1.6);
        ctx.quadraticCurveTo(-headR - 1.3, -2.2, -3.2, -headR - 0.8);
        ctx.lineTo(-1.0, -headR + 0.4);
        ctx.lineTo(1.2, -headR - 1.7);
        ctx.lineTo(2.4, -headR + 0.4);
        ctx.lineTo(5.0, -headR - 0.3);
        ctx.quadraticCurveTo(headR + 0.6, -1.6, 3.5, -0.7);
        ctx.quadraticCurveTo(1.0, -2.2, -1.2, -0.2);
        ctx.quadraticCurveTo(-2.4, 2.2, -4.4, 2.6);
        ctx.closePath();
      } else if (traits.hairStyle === 1) {
        ctx.moveTo(-headR + 0.2, 1.6);
        ctx.quadraticCurveTo(-headR - 0.8, -3.5, -0.8, -headR - 1.0);
        ctx.quadraticCurveTo(4.2, -headR - 1.2, headR + 0.3, -1.6);
        ctx.quadraticCurveTo(2.5, -2.5, -0.6, -1.2);
        ctx.quadraticCurveTo(-2.4, 1.8, -4.4, 2.4);
        ctx.closePath();
      } else {
        ctx.moveTo(-headR - 2.2, 0.2);
        ctx.quadraticCurveTo(-headR - 1.2, -3.6, -1.0, -headR - 0.8);
        ctx.quadraticCurveTo(3.4, -headR - 0.8, headR - 0.2, -2.0);
        ctx.quadraticCurveTo(1.8, -2.4, -1.2, -0.8);
        ctx.quadraticCurveTo(-3.4, 1.8, -headR - 2.2, 0.2);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();

      // Hair highlight
      ctx.strokeStyle = traits.hairHighlight;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(-1.8, -headR + 1.0);
      ctx.quadraticCurveTo(0.8, -headR + 0.2, 2.8, -headR + 1.3);
      ctx.stroke();

      // Side ear
      ctx.fillStyle = traits.skin;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(-1.8, 0.8, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    // Active 24h Tournament Champion Golden Crown above head
    if (opts.championStreak > 0) {
      const crownBob = Math.sin(opts.now * 0.006) * 1.4;
      ctx.save();
      ctx.translate(0, -headR - 6.2 + crownBob);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.0;
      ctx.shadowColor = 'rgba(250, 204, 21, 0.85)';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(-4.4, 2.4);
      ctx.lineTo(-5.0, -2.4);
      ctx.lineTo(-2.0, -0.2);
      ctx.lineTo(0, -3.5);
      ctx.lineTo(2.0, -0.2);
      ctx.lineTo(5.0, -2.4);
      ctx.lineTo(4.4, 2.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  };

  // === PAINTER'S Z-DEPTH RENDERING OF ALL LIMBS + TORSO + HEAD ===
  // Legs sorted by Z (back leg first, front leg second)
  const legs = [rightLeg, leftLeg].sort((a, b) => a.z - b.z);
  const arms = [rightArm, leftArm].sort((a, b) => a.z - b.z);

  // 1. Back Arm(s) behind torso (z < 0)
  for (const a of arms) {
    if (a.z < 0) {
      drawDirectionalArm(ctx, a.shX, a.shY, a.elbowX, a.elbowY, a.handX, a.handY, jerseyMain, traits.skin, -0.15);
    }
  }

  // 2. Both Legs (back leg behind, front leg on top)
  legs.forEach((leg, idx) => {
    const shade = idx === 0 && Math.abs(fx) > 0.35 ? -0.16 : 0;
    drawDirectionalLeg(
      ctx,
      leg.hipX,
      leg.hipY,
      leg.kneeX,
      leg.kneeY,
      leg.footX,
      leg.footY,
      fx,
      fy,
      shortsColor,
      traits.skin,
      jerseyMain,
      shade
    );
  });

  // 3. Torso + Shorts Pelvis + Jersey Number
  drawTorsoAndPelvis();

  // 4. Head + Directional Face/Hair
  drawHeadAndHair();

  // 5. Front Arm(s) in front of torso (z >= 0)
  for (const a of arms) {
    if (a.z >= 0) {
      drawDirectionalArm(ctx, a.shX, a.shY, a.elbowX, a.elbowY, a.handX, a.handY, jerseyMain, traits.skin, 0);
    }
  }

  ctx.restore(); // end body scale/translate

  // Optional Nickname Label (HomeView freeplay; CanvasRenderer draws nicknames in Pass 1)
  if (opts.drawLabel !== false) {
    drawPlayerNickname(ctx, x, y, opts.label, opts.isLocal, r);
  }

  ctx.restore();
}
