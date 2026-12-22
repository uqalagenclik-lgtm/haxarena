import { PHYSICS, type StadiumSpec } from '../constants';
import type { InputState, MatchPhase, Team } from '../types';

export type BotRole = 'GK' | 'DEF' | 'WING_TOP' | 'WING_BOT' | 'FWD';

export interface BotPlayerView {
  id: string;
  username: string;
  team: Team;
  isBot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kickArmed: boolean;
  stamina: number;
  staminaExhausted: boolean;
}

export interface BotContext {
  player: BotPlayerView;
  allPlayers: BotPlayerView[];
  ball: {
    x: number;
    y: number;
    vx: number;
    vy: number;
  };
  stadium: StadiumSpec;
  phase: MatchPhase;
  kickoffTeam: Team | null;
  kickoffTouched: boolean;
  role: BotRole;
  isPrimaryChaser: boolean;
  tick: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Assigns tactical roles (GK, DEF, WING_TOP, WING_BOT, FWD) for a team's bots
 * and chooses AT MOST ONE primary ball-chaser per team so bots never clump.
 */
export function computeTeamBotAssignments(
  teamPlayers: BotPlayerView[],
  ball: { x: number; y: number; vx: number; vy: number },
  stadium: StadiumSpec
): {
  roles: Map<string, BotRole>;
  primaryChaserId: string | null;
} {
  const roles = new Map<string, BotRole>();
  const bots = teamPlayers.filter((p) => p.isBot);
  if (bots.length === 0) return { roles, primaryChaserId: null };

  const teamSize = teamPlayers.length;
  const usedRoles = new Set<BotRole>();

  // 1. First assign explicit roles from bot names if present (Practice 2v2/3v3/5v5 bots)
  for (const b of bots) {
    const n = b.username.toLowerCase();
    if (n.includes('kaleci') && !usedRoles.has('GK')) {
      roles.set(b.id, 'GK');
      usedRoles.add('GK');
    } else if (n.includes('defans') && !usedRoles.has('DEF')) {
      roles.set(b.id, 'DEF');
      usedRoles.add('DEF');
    } else if ((n.includes('kanat 1') || n.includes('orta 1')) && !usedRoles.has('WING_TOP')) {
      roles.set(b.id, 'WING_TOP');
      usedRoles.add('WING_TOP');
    } else if ((n.includes('kanat 2') || n.includes('orta 2')) && !usedRoles.has('WING_BOT')) {
      roles.set(b.id, 'WING_BOT');
      usedRoles.add('WING_BOT');
    } else if (n.includes('forvet') && !usedRoles.has('FWD')) {
      roles.set(b.id, 'FWD');
      usedRoles.add('FWD');
    }
  }

  // 2. Fill remaining bots cleanly by team size priority
  const preferredOrder: BotRole[] =
    teamSize === 1
      ? ['FWD']
      : teamSize === 2
        ? ['GK', 'FWD']
        : teamSize === 3
          ? ['GK', 'DEF', 'FWD']
          : ['GK', 'DEF', 'WING_TOP', 'WING_BOT', 'FWD'];

  const unassigned = bots.filter((b) => !roles.has(b.id));
  for (const b of unassigned) {
    const nextRole = preferredOrder.find((r) => !usedRoles.has(r)) ?? 'DEF';
    roles.set(b.id, nextRole);
    usedRoles.add(nextRole);
  }

  // 3. Pick ONE primary ball-chaser (outfield only unless team has only 1 bot)
  const predX = ball.x + ball.vx * 14;
  const predY = ball.y + ball.vy * 14;
  const team = teamPlayers[0]?.team ?? 'RED';
  const attackDir = team === 'RED' ? 1 : -1;
  const ownGoalX = -attackDir * stadium.pitchHalfWidth;

  // Check if a HUMAN teammate is already right on the ball — if so, let the human play it
  // while bots hold passing positions and support lanes!
  const humanClose = teamPlayers.some(
    (p) => !p.isBot && Math.hypot(predX - p.x, predY - p.y) < 92
  );
  if (humanClose) {
    return { roles, primaryChaserId: null };
  }

  let bestBotId: string | null = null;
  let bestScore = Infinity;

  for (const b of bots) {
    const role = roles.get(b.id) ?? 'FWD';
    // Goalkeeper only becomes primary chaser if ball is deep inside own penalty box
    if (role === 'GK' && teamSize >= 2) {
      const distFromOwnGoal = Math.abs(predX - ownGoalX);
      const inOwnBox =
        distFromOwnGoal < stadium.penaltyWidth * 0.92 &&
        Math.abs(predY) < stadium.penaltyHalfHeight * 1.05;
      if (!inOwnBox) continue;
    }

    const dist = Math.hypot(predX - b.x, predY - b.y);
    // Slight tactical bias: defenders prefer balls in own half, forwards prefer balls in opp half
    const ballInOwnHalf = attackDir === 1 ? predX < 0 : predX > 0;
    let bias = 0;
    if (role === 'DEF' && !ballInOwnHalf) bias += 70;
    if (role === 'FWD' && ballInOwnHalf && teamSize >= 3) bias += 45;
    if (role === 'GK') bias += 35;

    const score = dist + bias;
    if (score < bestScore) {
      bestScore = score;
      bestBotId = b.id;
    }
  }

  return { roles, primaryChaserId: bestBotId };
}

/**
 * Computes the natural tactical home anchor (x, y) for each role,
 * dynamically shifting with ball position like a real football formation.
 */
function getFormationAnchor(
  role: BotRole,
  attackDir: 1 | -1,
  ballX: number,
  ballY: number,
  stadium: StadiumSpec
): { x: number; y: number } {
  const pw = stadium.pitchHalfWidth;
  const ph = stadium.pitchHalfHeight;
  // Normalized ball progress from own goal (-1) to opp goal (+1)
  const ballProg = clamp((ballX * attackDir) / pw, -1, 1);

  switch (role) {
    case 'GK': {
      // Stay near goal line, slightly stepping out when ball is in midfield
      const depth = pw - clamp(36 + (ballProg + 1) * 26, 36, Math.min(82, stadium.penaltyWidth * 0.72));
      const yTrack = clamp(ballY * 0.52, -stadium.goalHalfHeight * 0.78, stadium.goalHalfHeight * 0.78);
      return { x: -attackDir * depth, y: yTrack };
    }

    case 'DEF': {
      // Hold defensive line between own goal and the ball, never abandoning the back
      const xShift = clamp(ballProg * 0.45 - 0.35, -0.76, 0.14);
      const yShift = clamp(ballY * 0.55, -ph * 0.58, ph * 0.58);
      return { x: attackDir * pw * xShift, y: yShift };
    }

    case 'WING_TOP': {
      // Upper flank support lane: push up when attacking, track back when defending
      const xShift = clamp(ballProg * 0.62 + 0.08, -0.45, 0.66);
      const yBase = -ph * 0.54 + clamp(ballY * 0.22, -ph * 0.14, ph * 0.2);
      return { x: attackDir * pw * xShift, y: clamp(yBase, -ph + 34, -28) };
    }

    case 'WING_BOT': {
      // Lower flank support lane
      const xShift = clamp(ballProg * 0.62 + 0.08, -0.45, 0.66);
      const yBase = ph * 0.54 + clamp(ballY * 0.22, -ph * 0.2, ph * 0.14);
      return { x: attackDir * pw * xShift, y: clamp(yBase, 28, ph - 34) };
    }

    case 'FWD':
    default: {
      // Lead striker: stay high for counter-attacks & open passes, opposite side of ball Y slightly
      const xShift = clamp(ballProg * 0.58 + 0.28, -0.18, 0.78);
      const yOpposite = ballY > 30 ? -ph * 0.26 : ballY < -30 ? ph * 0.26 : 0;
      return { x: attackDir * pw * xShift, y: yOpposite };
    }
  }
}

/**
 * Tactical, role-based 2D football AI with anti-clumping spacing,
 * single-presser coordination, goalkeeper positioning, and passing/shooting.
 */
export function computeBotInput(ctx: BotContext): InputState {
  const {
    player,
    allPlayers,
    ball,
    stadium,
    phase,
    kickoffTeam,
    kickoffTouched,
    role,
    isPrimaryChaser,
    tick,
  } = ctx;

  const attackDir: 1 | -1 = player.team === 'RED' ? 1 : -1;
  const ownGoalX = -attackDir * stadium.pitchHalfWidth;
  const oppGoalX = attackDir * stadium.pitchHalfWidth;
  const pw = stadium.pitchHalfWidth;
  const ph = stadium.pitchHalfHeight;

  const predBallX = clamp(ball.x + ball.vx * 14, -pw + 12, pw - 12);
  const predBallY = clamp(ball.y + ball.vy * 14, -ph + 12, ph - 12);

  const teammates = allPlayers.filter((p) => p.team === player.team && p.id !== player.id);
  const opponents = allPlayers.filter((p) => p.team !== player.team);

  let targetX: number;
  let targetY: number;

  // 1. Kickoff discipline
  if (phase === 'KICKOFF' && !kickoffTouched) {
    if (kickoffTeam === player.team && isPrimaryChaser) {
      targetX = ball.x - attackDir * 16;
      targetY = ball.y;
    } else {
      const anchor = getFormationAnchor(role, attackDir, 0, 0, stadium);
      targetX = anchor.x;
      targetY = anchor.y;
      // Keep non-kickoff players cleanly in own half outside center circle
      if (attackDir === 1 && targetX > -45) targetX = -55;
      if (attackDir === -1 && targetX < 45) targetX = 55;
    }
  } else if (role === 'GK' && !isPrimaryChaser) {
    // 2. Disciplined Goalkeeper: guard goal line & intercept shots heading into goal
    const anchor = getFormationAnchor('GK', attackDir, predBallX, predBallY, stadium);
    const ballMovingTowardOwnGoal = attackDir === 1 ? ball.vx < -0.55 : ball.vx > 0.55;
    const ballNearBox =
      Math.abs(predBallX - ownGoalX) < stadium.penaltyWidth * 1.15 &&
      Math.abs(predBallY) < stadium.penaltyHalfHeight * 1.1;

    if (ballNearBox && ballMovingTowardOwnGoal) {
      // Intercept shot trajectory on the goal-line X plane
      const tToLine = Math.abs((anchor.x - ball.x) / (ball.vx || 0.001));
      const interceptY = clamp(
        ball.y + ball.vy * Math.min(35, tToLine),
        -stadium.goalHalfHeight * 0.9,
        stadium.goalHalfHeight * 0.9
      );
      targetX = anchor.x;
      targetY = interceptY;
    } else {
      targetX = anchor.x;
      targetY = anchor.y;
    }
  } else if (isPrimaryChaser) {
    // 3. Primary Ball-Chaser: choose aim target (shoot at open corner OR pass to open teammate)
    let aimX = oppGoalX;
    let aimY = 0;

    // Pick corner furthest from opponent goalkeeper
    const oppGoalie = opponents.reduce<BotPlayerView | null>((best, op) => {
      if (!best) return op;
      return Math.abs(op.x - oppGoalX) < Math.abs(best.x - oppGoalX) ? op : best;
    }, null);
    if (oppGoalie) {
      aimY = oppGoalie.y >= 0 ? -stadium.goalHalfHeight * 0.58 : stadium.goalHalfHeight * 0.58;
    }

    // If deep in own half or midfield, check for an open forward teammate to pass to
    const distToOppGoal = Math.abs(oppGoalX - predBallX);
    if (distToOppGoal > pw * 0.85 && teammates.length > 0) {
      let bestPass: BotPlayerView | null = null;
      let bestPassScore = -Infinity;
      for (const mate of teammates) {
        const ahead = (mate.x - player.x) * attackDir;
        if (ahead < 45) continue;
        const nearestOpp = opponents.reduce(
          (minD, op) => Math.min(minD, Math.hypot(op.x - mate.x, op.y - mate.y)),
          9999
        );
        // Prefer human teammates slightly so passing feels super rewarding!
        const humanBonus = !mate.isBot ? 45 : 0;
        const passScore = ahead * 0.4 + Math.min(180, nearestOpp) + humanBonus;
        if (passScore > bestPassScore) {
          bestPassScore = passScore;
          bestPass = mate;
        }
      }
      if (bestPass) {
        aimX = bestPass.x + attackDir * 25;
        aimY = bestPass.y;
      }
    }

    // Approach behind the ball along the aim line
    const aimDx = aimX - predBallX;
    const aimDy = aimY - predBallY;
    const aimDist = Math.hypot(aimDx, aimDy) || 1;
    const approachX = predBallX - (aimDx / aimDist) * 23;
    const approachY = predBallY - (aimDy / aimDist) * 23;

    const isWrongSide =
      (attackDir === 1 && player.x > ball.x + 8) ||
      (attackDir === -1 && player.x < ball.x - 8);

    if (isWrongSide) {
      // Wide arc around ball so bot never accidentally knocks it into own goal
      const sideOffset = player.y >= ball.y ? 38 : -38;
      targetX = ball.x - attackDir * 40;
      targetY = clamp(ball.y + sideOffset, -ph + 24, ph - 24);
    } else {
      targetX = approachX;
      targetY = approachY;
    }
  } else {
    // 4. Support / Formation Positioning (stay structured, open for passes, never clump!)
    const anchor = getFormationAnchor(role, attackDir, predBallX, predBallY, stadium);
    targetX = anchor.x;
    targetY = anchor.y;

    // Keep respectful distance from ball so non-chasers don't crowd the active play
    const bdx = targetX - predBallX;
    const bdy = targetY - predBallY;
    const bDist = Math.hypot(bdx, bdy);
    const minBallBubble = 95;
    if (bDist > 0.1 && bDist < minBallBubble) {
      targetX = predBallX + (bdx / bDist) * minBallBubble;
      targetY = predBallY + (bdy / bDist) * minBallBubble;
    }
  }

  // 5. Teammate Anti-Clumping Separation Force (keeps pitch spacing crisp!)
  const minSpacing = role === 'GK' ? 52 : 76;
  for (const mate of teammates) {
    const sdx = player.x - mate.x;
    const sdy = player.y - mate.y;
    const sDist = Math.hypot(sdx, sdy);
    if (sDist > 0.1 && sDist < minSpacing) {
      const push = (minSpacing - sDist) * 1.35;
      targetX += (sdx / sDist) * push;
      targetY += (sdy / sDist) * push;
    }
  }

  targetX = clamp(targetX, -pw + 18, pw - 18);
  targetY = clamp(targetY, -ph + 18, ph - 18);

  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const distToTarget = Math.hypot(dx, dy);
  const deadzone = isPrimaryChaser ? 5 : 10;

  const left = dx < -deadzone;
  const right = dx > deadzone;
  const up = dy < -deadzone;
  const down = dy > deadzone;

  // Smart sprint: sprint only when chasing ball or sprinting back on defense with stamina to spare
  const shouldSprint =
    !player.staminaExhausted &&
    player.stamina > 35 &&
    ((isPrimaryChaser && distToTarget > 85) || (!isPrimaryChaser && distToTarget > 155));

  // Kick logic: strike cleanly only when on the attacking side of the ball (never own-goal)
  const distToBall = Math.hypot(ball.x - player.x, ball.y - player.y);
  const ballTowardsOpponent =
    (attackDir === 1 && ball.x >= player.x - 3) ||
    (attackDir === -1 && ball.x <= player.x + 3);

  const shouldKick =
    distToBall <= PHYSICS.KICK_REACH + 2 &&
    ballTowardsOpponent &&
    (isPrimaryChaser || role === 'GK') &&
    tick % 10 !== 0;

  return {
    up,
    down,
    left,
    right,
    kick: shouldKick,
    sprint: shouldSprint,
  };
}
