import { useEffect, useRef, useState } from 'react';
import {
  ChevronsRight,
  LayoutGrid,
  Loader2,
  X,
  Trophy,
  Users,
  DoorOpen,
  Shield,
  Award,
  Gift,
} from 'lucide-react';
import {
  PHYSICS,
  STADIUMS,
  type ClubSummary,
  type GlobalChatMessage,
  type KickEffectId,
  type PartyState,
  type ProgressionOverviewDTO,
  type QueueStatus,
  type RankedMode,
  type RoomState,
  type RoomSummary,
  type TournamentSummary,
  type UserProfile,
  type WhisperMessage,
} from '@haxarena/shared';
import type { TypedSocket } from '../services/socket';
import { api } from '../services/api';
import {
  PrismaticBallFlameTrail,
  StadiumBackdropCache,
  draw3DGoalPosts,
  draw3DRollingBall,
  drawArtworkGoalFlash,
  drawStadiumAtmosphereOverlay,
} from '../game/stadiumVisuals';
import { FootballerAnimTracker, draw25DFootballer } from '../game/footballerRenderer';
import { soundEngine } from '../audio/SoundEngine';
import {
  getBannerBorderColor,
  ProfileAvatarFrame,
  ProfileBannerBackdrop,
  StyledPlayerName,
  StyledTitlePlate,
} from '../components/ProfileCosmetics';
import { ChampionCupBadge } from '../components/ChampionCupBadge';
import { RankBadge } from '../components/RankBadge';
import { MenuChatPanel } from '../components/MenuChatPanel';

export type MainNavTarget =
  | 'home'
  | 'rooms'
  | 'tournament'
  | 'clubs'
  | 'leaderboard'
  | 'profile'
  | 'practice'
  | 'admin';

type PlayModeId = RankedMode | 'TOURNAMENT' | 'CUSTOM';

const PLAY_MODES: Array<{
  id: PlayModeId;
  title: string;
  subtitle: string;
  maxPartySize: number;
  accent: string;
}> = [
  {
    id: 'RANKED_3V3',
    title: 'DERECELİ 3V3',
    subtitle: '3v3 Büyük Saha',
    maxPartySize: 3,
    accent: '#06b6d4',
  },
  {
    id: 'RANKED_5V5',
    title: 'DERECELİ 5V5',
    subtitle: '5v5 Stadyum',
    maxPartySize: 5,
    accent: '#ec4899',
  },
  {
    id: 'TOURNAMENT',
    title: 'TURNUVA',
    subtitle: 'Resmi & özel eleme',
    maxPartySize: 1,
    accent: '#facc15',
  },
  {
    id: 'CUSTOM',
    title: 'ÖZEL ODA',
    subtitle: 'Arkadaşlarınla oyna',
    maxPartySize: 5,
    accent: '#10b981',
  },
];

const KICK_COLORS: Record<KickEffectId, string> = {
  classic: '#ffffff',
  flame: '#f97316',
  electric: '#38bdf8',
  emerald: '#10b981',
  gold: '#facc15',
};

const CONTROL_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'Space',
  'KeyX',
  'KeyF',
  'KeyZ',
  'KeyC',
]);

function isTypingInInput(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    (el as HTMLElement).isContentEditable
  );
}

interface HomeViewProps {
  socket: TypedSocket;
  user: UserProfile;
  party: PartyState | null;
  queueStatus: QueueStatus;
  rooms: RoomSummary[];
  tournaments: TournamentSummary[];
  globalMessages: GlobalChatMessage[];
  whisperMessages: WhisperMessage[];
  onlineCount: number;
  menuHidden: boolean;
  onToggleMenuHidden: () => void;
  onNavigate: (tab: MainNavTarget) => void;
  onEnteredRoom: (room: RoomState) => void;
  onInspectPlayer: (username: string) => void;
  onRequireLogin: () => void;
  progression?: ProgressionOverviewDTO | null;
  onOpenQuests?: (tab?: 'daily' | 'achievements' | 'titles') => void;
  whisperTargetRequest?: { username: string; nonce: number } | null;
}

export function HomeView({
  socket,
  user,
  party,
  queueStatus,
  rooms: _rooms,
  tournaments: _tournaments,
  globalMessages,
  whisperMessages,
  onlineCount,
  menuHidden,
  onToggleMenuHidden,
  onNavigate,
  onEnteredRoom: _onEnteredRoom,
  onInspectPlayer,
  onRequireLogin,
  progression,
  onOpenQuests,
  whisperTargetRequest,
}: HomeViewProps) {
  const [selectedMode, setSelectedMode] = useState<PlayModeId>(
    user.isGuest ? 'CUSTOM' : 'RANKED_3V3'
  );
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [topClubs, setTopClubs] = useState<ClubSummary[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const menuVisibleRef = useRef(!menuHidden);
  const modeMenuOpenRef = useRef(false);
  const toggleMenuRef = useRef(onToggleMenuHidden);

  useEffect(() => {
    let alive = true;
    void api
      .getClubLeaderboard()
      .then((res) => {
        if (alive) setTopClubs(res.leaderboard.slice(0, 10));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    menuVisibleRef.current = !menuHidden;
  }, [menuHidden]);

  useEffect(() => {
    toggleMenuRef.current = onToggleMenuHidden;
  }, [onToggleMenuHidden]);

  useEffect(() => {
    modeMenuOpenRef.current = modeMenuOpen;
  }, [modeMenuOpen]);

  const partySize = party?.members.length ?? 1;
  const isPartyLeaderOrSolo = !party || party.leaderUserId === user.id;

  useEffect(() => {
    const cur = PLAY_MODES.find((m) => m.id === selectedMode);
    if (cur && partySize > cur.maxPartySize) {
      if (partySize <= 3) setSelectedMode('RANKED_3V3');
      else setSelectedMode('RANKED_5V5');
    }
  }, [partySize, selectedMode]);

  const activeMode = PLAY_MODES.find((m) => m.id === selectedMode) ?? PLAY_MODES[0];

  const handlePlayClick = () => {
    setActionError(null);
    if (queueStatus.inQueue) {
      socket.emit('queue:leave');
      return;
    }

    if (selectedMode === 'RANKED_3V3' || selectedMode === 'RANKED_5V5') {
      if (user.isGuest) {
        onRequireLogin();
        return;
      }
      if (!isPartyLeaderOrSolo) {
        setActionError('Maçı parti lideri başlatabilir.');
        return;
      }
      socket.emit('queue:join', selectedMode, (res) => {
        if (!res.ok) setActionError(res.error || 'Sıraya girilemedi.');
      });
      return;
    }

    if (selectedMode === 'TOURNAMENT') {
      onNavigate('tournament');
      return;
    }

    onNavigate('rooms');
  };

  // LIVE PLAYABLE NIGHT STADIUM FREEPLAY RIGHT ON THE MAIN MENU (ONLY YOU & THE BALL — ESC TOGGLES MENU!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stadium = STADIUMS.classic;
    const {
      pitchHalfWidth: pw,
      pitchHalfHeight: ph,
      outerHalfWidth: ow,
      outerHalfHeight: oh,
      goalHalfHeight: gh,
      goalDepth: gd,
    } = stadium;

    const stadiumCache = new StadiumBackdropCache();
    let ballRollX = 0;
    let ballRollY = 0;
    let ballAlt = 0;
    let ballAltVel = 0;
    let menuShake = 0;
    let goalZoomMult = 1.0;
    let goalSide: 'LEFT' | 'RIGHT' | null = null;

    const pR = PHYSICS.PLAYER_RADIUS;
    const bR = PHYSICS.BALL_RADIUS;
    const postR = PHYSICS.POST_RADIUS;

    const posts = [
      { x: -pw, y: -gh },
      { x: -pw, y: gh },
      { x: pw, y: -gh },
      { x: pw, y: gh },
    ];

    const player = {
      x: -105,
      y: 0,
      vx: 0,
      vy: 0,
      kickArmed: false,
      prevKick: false,
      powerArmed: false,
      prevPower: false,
      powerCooldown: 0,
      kickFlash: 0,
      lastCurveDir: 0 as -1 | 0 | 1,
      curveGrace: 0,
    };
    const ball: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      spin: number;
      shotType: 'normal' | 'power' | 'curve';
      kickGrace: number;
    } = { x: 0, y: 0, vx: 0, vy: 0, spin: 0, shotType: 'normal', kickGrace: 0 };
    const ballFlameTrail = new PrismaticBallFlameTrail();
    const footballerAnim = new FootballerAnimTracker();
    const keys = new Set<string>();
    let goalFlash = 0;
    let goalResetTicks = 0;

    const sparks: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      color: string;
      life: number;
      maxLife: number;
    }> = [];

    const jerseyColor = user.club?.primaryColor || '#e5534b';
    const hasActiveChampion =
      user.championStreak > 0 &&
      Boolean(user.championUntil) &&
      new Date(user.championUntil!).getTime() > Date.now();
    const streak = hasActiveChampion ? user.championStreak : 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (isTypingInInput()) {
          (document.activeElement as HTMLElement)?.blur();
          return;
        }
        e.preventDefault();
        if (modeMenuOpenRef.current) {
          setModeMenuOpen(false);
          return;
        }
        toggleMenuRef.current();
        return;
      }

      if (isTypingInInput()) {
        keys.clear();
        return;
      }

      // Always playable right on the Main Menu pitch (both with & without ESC!)
      if (CONTROL_KEYS.has(e.code)) {
        e.preventDefault();
        keys.add(e.code);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (CONTROL_KEYS.has(e.code)) {
        keys.delete(e.code);
      }
    };

    const onBlur = () => keys.clear();

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = parent.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const obs = new ResizeObserver(resize);
    if (canvas.parentElement) obs.observe(canvas.parentElement);

    const stepPhysics = () => {
      if (goalFlash > 0) goalFlash = Math.max(0, goalFlash - 0.015);
      if (goalResetTicks > 0) {
        goalResetTicks--;
        if (goalResetTicks === 0) {
          ball.x = 0;
          ball.y = 0;
          ball.vx = 0;
          ball.vy = 0;
        }
      }

      if (player.kickFlash > 0) player.kickFlash--;
      if (player.powerCooldown > 0) player.powerCooldown--;
      if (player.curveGrace > 0) player.curveGrace--;
      if (ball.kickGrace > 0) ball.kickGrace--;

      const playable = !isTypingInInput();
      const kickHeld = playable && (keys.has('Space') || keys.has('KeyX'));
      const powerHeld = playable && keys.has('KeyF');
      const heldCurve: -1 | 0 | 1 =
        playable && keys.has('KeyZ') && !keys.has('KeyC')
          ? -1
          : playable && keys.has('KeyC') && !keys.has('KeyZ')
            ? 1
            : 0;
      if (heldCurve !== 0) {
        player.lastCurveDir = heldCurve;
        player.curveGrace = 15;
      }
      const curveDir: -1 | 0 | 1 =
        heldCurve !== 0 ? heldCurve : player.curveGrace > 0 ? player.lastCurveDir : 0;

      if (kickHeld && !player.prevKick) {
        player.kickArmed = true;
      } else if (!kickHeld) {
        player.kickArmed = false;
      }
      player.prevKick = kickHeld;

      if (powerHeld && !player.prevPower) {
        player.powerArmed = true;
      } else if (!powerHeld) {
        player.powerArmed = false;
      }
      player.prevPower = powerHeld;

      let ix = 0;
      let iy = 0;
      if (playable) {
        if (keys.has('ArrowLeft') || keys.has('KeyA')) ix -= 1;
        if (keys.has('ArrowRight') || keys.has('KeyD')) ix += 1;
        if (keys.has('ArrowUp') || keys.has('KeyW')) iy -= 1;
        if (keys.has('ArrowDown') || keys.has('KeyS')) iy += 1;
      }

      if (ix !== 0 || iy !== 0) {
        const len = Math.hypot(ix, iy);
        ix /= len;
        iy /= len;
        // Original HaxBall Classic: holding kick slows acceleration by 30%
        const accel = kickHeld || powerHeld ? PHYSICS.PLAYER_KICKING_ACCEL : PHYSICS.PLAYER_ACCEL;
        player.vx += ix * accel;
        player.vy += iy * accel;
      }

      player.vx *= PHYSICS.PLAYER_DAMPING;
      player.vy *= PHYSICS.PLAYER_DAMPING;
      const pSpd = Math.hypot(player.vx, player.vy);
      if (pSpd > PHYSICS.PLAYER_MAX_SPEED) {
        player.vx = (player.vx / pSpd) * PHYSICS.PLAYER_MAX_SPEED;
        player.vy = (player.vy / pSpd) * PHYSICS.PLAYER_MAX_SPEED;
      }
      player.x += player.vx;
      player.y += player.vy;

      // Clamp player to outer stadium bounds
      if (player.x < -ow + pR) {
        player.x = -ow + pR;
        player.vx = 0;
      } else if (player.x > ow - pR) {
        player.x = ow - pR;
        player.vx = 0;
      }
      if (player.y < -oh + pR) {
        player.y = -oh + pR;
        player.vy = 0;
      } else if (player.y > oh - pR) {
        player.y = oh - pR;
        player.vy = 0;
      }

      // Integrate ball + Magnus Falso (Curve)
      const preSpd = Math.hypot(ball.vx, ball.vy);
      if (Math.abs(ball.spin) > 0.015 && preSpd > 0.28) {
        const ux = ball.vx / preSpd;
        const uy = ball.vy / preSpd;
        const magAccel = PHYSICS.CURVE_ACCEL * (Math.min(preSpd, 4.2) / 2.0);
        ball.vx += -uy * ball.spin * magAccel;
        ball.vy += ux * ball.spin * magAccel;
        ball.spin *= PHYSICS.CURVE_SPIN_DECAY;
        if (Math.abs(ball.spin) < 0.015) ball.spin = 0;
      } else {
        ball.spin = 0;
      }

      ball.vx *= PHYSICS.BALL_DAMPING;
      ball.vy *= PHYSICS.BALL_DAMPING;
      const bSpd = Math.hypot(ball.vx, ball.vy);
      if (bSpd > PHYSICS.BALL_MAX_SPEED) {
        ball.vx = (ball.vx / bSpd) * PHYSICS.BALL_MAX_SPEED;
        ball.vy = (ball.vy / bSpd) * PHYSICS.BALL_MAX_SPEED;
      }
      if (bSpd < 0.72 && ball.kickGrace <= 0) {
        ball.shotType = 'normal';
      }
      ball.x += ball.vx;
      ball.y += ball.vy;
      ballRollX += ball.vx / bR;
      ballRollY -= ball.vy / bR;

      // Kick check (Normal Pass [Space/X], Power Shot [F], Left/Right Falso [Z/C + Kick])
      if (player.kickArmed || player.powerArmed) {
        const dx = ball.x - player.x;
        const dy = ball.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= PHYSICS.KICK_REACH) {
          const nx = dist > 0.001 ? dx / dist : 1;
          const ny = dist > 0.001 ? dy / dist : 0;
          const isPower = player.powerArmed && player.powerCooldown <= 0;
          const strength = isPower ? PHYSICS.POWER_KICK_STRENGTH : PHYSICS.KICK_STRENGTH;
          ball.vx += nx * (strength * PHYSICS.BALL_INV_MASS);
          ball.vy += ny * (strength * PHYSICS.BALL_INV_MASS);
          const ns = Math.hypot(ball.vx, ball.vy);
          if (ns > PHYSICS.BALL_MAX_SPEED) {
            ball.vx = (ball.vx / ns) * PHYSICS.BALL_MAX_SPEED;
            ball.vy = (ball.vy / ns) * PHYSICS.BALL_MAX_SPEED;
          }
          ball.spin = curveDir;
          ball.shotType = isPower ? 'power' : curveDir !== 0 ? 'curve' : 'normal';
          ball.kickGrace = 20;
          player.kickArmed = false;
          player.powerArmed = false;
          if (isPower) player.powerCooldown = PHYSICS.POWER_KICK_COOLDOWN_TICKS;
          player.kickFlash = PHYSICS.KICK_FLASH_TICKS;
          ballFlameTrail.triggerKick(ball.shotType);
          ballAltVel = isPower ? 2.6 : 1.55;
          menuShake = Math.max(menuShake, isPower ? 4.4 : 2.0);
          soundEngine.play('kick');
        }
      }

      // Original HaxBall Classic ball-player collision (invMass 0.5 vs 1.0, bCoef 0.25)
      const dx = ball.x - player.x;
      const dy = ball.y - player.y;
      const dist = Math.hypot(dx, dy);
      const minD = pR + bR;
      if (dist > 0.0001 && dist < minD) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minD - dist;
        const totalInv = PHYSICS.PLAYER_INV_MASS + PHYSICS.BALL_INV_MASS;
        const ballShare = PHYSICS.BALL_INV_MASS / totalInv;
        const playerShare = PHYSICS.PLAYER_INV_MASS / totalInv;
        ball.x += nx * overlap * ballShare;
        ball.y += ny * overlap * ballShare;
        player.x -= nx * overlap * playerShare;
        player.y -= ny * overlap * playerShare;

        const rvx = ball.vx - player.vx;
        const rvy = ball.vy - player.vy;
        const velN = rvx * nx + rvy * ny;
        if (velN < 0) {
          const jImp = (-(1 + PHYSICS.PLAYER_BALL_BOUNCE) * velN) / totalInv;
          ball.vx += jImp * PHYSICS.BALL_INV_MASS * nx;
          ball.vy += jImp * PHYSICS.BALL_INV_MASS * ny;
          player.vx -= jImp * PHYSICS.PLAYER_INV_MASS * nx;
          player.vy -= jImp * PHYSICS.PLAYER_INV_MASS * ny;
        }
      }

      // Goalposts collisions
      for (const post of posts) {
        // Ball vs post
        const bdx = ball.x - post.x;
        const bdy = ball.y - post.y;
        const bdist = Math.hypot(bdx, bdy);
        if (bdist > 0.0001 && bdist < bR + postR) {
          const nx = bdx / bdist;
          const ny = bdy / bdist;
          ball.x = post.x + nx * (bR + postR);
          ball.y = post.y + ny * (bR + postR);
          const vn = ball.vx * nx + ball.vy * ny;
          if (vn < 0) {
            ball.vx -= (1 + PHYSICS.BALL_POST_BOUNCE) * vn * nx;
            ball.vy -= (1 + PHYSICS.BALL_POST_BOUNCE) * vn * ny;
            if (Math.abs(vn) > 0.9) soundEngine.play('post');
          }
        }
        // Player vs post
        const pdx = player.x - post.x;
        const pdy = player.y - post.y;
        const pdist = Math.hypot(pdx, pdy);
        if (pdist > 0.0001 && pdist < pR + postR) {
          const nx = pdx / pdist;
          const ny = pdy / pdist;
          player.x = post.x + nx * (pR + postR);
          player.y = post.y + ny * (pR + postR);
          const vn = player.vx * nx + player.vy * ny;
          if (vn < 0) {
            player.vx -= (1 + PHYSICS.PLAYER_POST_BOUNCE) * vn * nx;
            player.vy -= (1 + PHYSICS.PLAYER_POST_BOUNCE) * vn * ny;
          }
        }
      }

      // Bulletproof one-sided pitch & goal-net boundaries for ball (matches PhysicsEngine 1:1)
      let ballHitWall = false;
      if (ball.y < -ph + bR) {
        ball.y = -ph + bR;
        if (ball.vy < 0) ball.vy = -ball.vy * PHYSICS.BALL_WALL_BOUNCE;
        ballHitWall = true;
      } else if (ball.y > ph - bR) {
        ball.y = ph - bR;
        if (ball.vy > 0) ball.vy = -ball.vy * PHYSICS.BALL_WALL_BOUNCE;
        ballHitWall = true;
      }

      const insideGoalMouthY = Math.abs(ball.y) < gh;
      if (!insideGoalMouthY) {
        if (ball.x < -pw + bR) {
          ball.x = -pw + bR;
          if (ball.vx < 0) ball.vx = -ball.vx * PHYSICS.BALL_WALL_BOUNCE;
          ballHitWall = true;
        } else if (ball.x > pw - bR) {
          ball.x = pw - bR;
          if (ball.vx > 0) ball.vx = -ball.vx * PHYSICS.BALL_WALL_BOUNCE;
          ballHitWall = true;
        }
      } else if (Math.abs(ball.x) > pw) {
        if (ball.x < -pw - gd + bR) {
          ball.x = -pw - gd + bR;
          if (ball.vx < 0) ball.vx = -ball.vx * 0.2;
          ballHitWall = true;
        } else if (ball.x > pw + gd - bR) {
          ball.x = pw + gd - bR;
          if (ball.vx > 0) ball.vx = -ball.vx * 0.2;
          ballHitWall = true;
        }
        if (ball.y < -gh + bR) {
          ball.y = -gh + bR;
          if (ball.vy < 0) ball.vy = -ball.vy * 0.2;
          ballHitWall = true;
        } else if (ball.y > gh - bR) {
          ball.y = gh - bR;
          if (ball.vy > 0) ball.vy = -ball.vy * 0.2;
          ballHitWall = true;
        }

        // Goal scored!
        if (goalResetTicks === 0 && Math.abs(ball.x) > pw + bR * 0.85) {
          goalFlash = 0.85;
          goalSide = ball.x > 0 ? 'RIGHT' : 'LEFT';
          goalResetTicks = 175; // ~1.45s dramatic celebration + smooth zoom-out
          menuShake = 14.0;
          soundEngine.play('goal');
        }
      }

      // Anti-pinch wall resolve so player cannot push ball through pitch lines
      if (ballHitWall) {
        const bdx = ball.x - player.x;
        const bdy = ball.y - player.y;
        const bdist = Math.hypot(bdx, bdy);
        if (bdist > 0.0001 && bdist < minD) {
          const nx = bdx / bdist;
          const ny = bdy / bdist;
          const overlap = minD - bdist;
          player.x -= nx * overlap;
          player.y -= ny * overlap;
          if (player.x < -ow + pR) player.x = -ow + pR;
          else if (player.x > ow - pR) player.x = ow - pR;
          if (player.y < -oh + pR) player.y = -oh + pR;
          else if (player.y > oh - pR) player.y = oh - pR;
        }
      }
    };

    let rafId = 0;
    let lastTime = performance.now();
    let acc = 0;

    const draw = (now: number) => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const h = parent.clientHeight;

      const dt = Math.min(48, now - lastTime);
      lastTime = now;
      acc += dt;
      while (acc >= PHYSICS.TICK_MS) {
        stepPhysics();
        acc -= PHYSICS.TICK_MS;
      }

      // 1. Deep 2.5D Stadium Bowl Background + Smooth Dramatic Goal Zoom-Out (refresh-rate independent!)
      const dtScale = dt / 16.67;
      const isGoalActive = goalResetTicks > 0 || goalFlash > 0.1;
      const targetGZ = isGoalActive ? 0.84 : 1.0;
      const gzEase = 1 - Math.pow(isGoalActive ? 0.92 : 0.90, dtScale);
      goalZoomMult += (targetGZ - goalZoomMult) * gzEase;

      ctx.fillStyle = '#060c12';
      ctx.fillRect(0, 0, w, h);

      const baseWorldW = (ow + 108) * 2;
      const baseWorldH = (oh + 96) * 2;
      const scale = Math.min(w / baseWorldW, h / baseWorldH) * goalZoomMult;

      // Smooth 3D ball lift gravity & subtle bounce on the Main Menu pitch (refresh-rate independent!)
      if (ballAlt > 0 || ballAltVel > 0) {
        ballAlt += ballAltVel * dtScale;
        ballAltVel -= 0.17 * dtScale;
        if (ballAlt <= 0) {
          ballAlt = 0;
          ballAltVel = Math.abs(ballAltVel) > 0.65 ? -ballAltVel * 0.38 : 0;
        }
      }
      menuShake *= Math.pow(0.90, dtScale);
      if (menuShake < 0.15) menuShake = 0;
      const msx = menuShake > 0 ? (Math.random() - 0.5) * menuShake * 1.65 : 0;
      const msy = menuShake > 0 ? (Math.random() - 0.5) * menuShake * 1.65 : 0;

      ctx.save();
      ctx.translate(w / 2 + msx, h / 2 + msy);
      ctx.scale(scale, scale);

      // 2. Cached High-Res Artwork Stadium (Mahalle Halı Saha default) + Live Floodlights
      stadiumCache.draw(ctx, stadium, 'street_cage', user.club ?? null, null);
      drawStadiumAtmosphereOverlay(ctx, stadium, 'street_cage', now);

      // 3. Artwork Goal Flash & Metallic Goal Posts
      if (goalSide === 'LEFT' && goalFlash > 0) {
        drawArtworkGoalFlash(ctx, -pw, gh, gd, 'LEFT', goalFlash, 'street_cage');
      } else if (goalSide === 'RIGHT' && goalFlash > 0) {
        drawArtworkGoalFlash(ctx, pw, gh, gd, 'RIGHT', goalFlash, 'street_cage');
      }
      draw3DGoalPosts(ctx, pw, gh, '#fecaca', '#bfdbfe');

      // Champion flame sparks if user has 5+ streak
      if (streak >= 5 && Math.random() < (streak >= 50 ? 0.85 : streak >= 25 ? 0.5 : 0.2)) {
        const ang = Math.random() * Math.PI * 2;
        const emitR = pR * (0.45 + Math.random() * 0.65);
        const palette =
          streak >= 50
            ? ['#ffffff', '#fef08a', '#fb923c', '#ef4444']
            : streak >= 25
              ? ['#fef08a', '#f97316', '#ef4444']
              : ['#fde047', '#fb923c'];
        sparks.push({
          x: player.x + Math.cos(ang) * emitR,
          y: player.y + Math.sin(ang) * emitR,
          vx: Math.cos(ang) * 0.4,
          vy: -(0.5 + Math.random() * 1.2),
          r: 1.7 + Math.random() * 1.4,
          color: palette[Math.floor(Math.random() * palette.length)],
          life: 0,
          maxLife: 20,
        });
      }

      // Draw Sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life++;
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vx *= 0.94;
        sp.vy *= 0.94;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - sp.life / sp.maxLife);
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (sp.life >= sp.maxLife) sparks.splice(i, 1);
      }

      // 4 & 5. Y-Sorted 2.5D Animated Footballer + Wind / Power Flame Ball Trail + 3D Rolling Ball
      const nameLabel = user.club ? `[${user.club.tag}] ${user.username}` : user.username;
      ballFlameTrail.step(ball.x, ball.y, now, ball.shotType, ball.spin);
      ballFlameTrail.draw(ctx, ball.x, ball.y, now);

      const drawLocalFootballer = () => {
        draw25DFootballer(
          ctx,
          {
            id: user.id || 'home_local',
            x: player.x,
            y: player.y,
            vx: player.vx,
            vy: player.vy,
            ballX: ball.x,
            ballY: ball.y,
            primaryColor: jerseyColor,
            secondaryColor: user.club?.secondaryColor ?? null,
            isClubJersey: Boolean(user.club),
            jerseyNumber: user.jerseyNumber,
            label: nameLabel,
            isLocal: true,
            kickActive: player.kickArmed || player.powerArmed,
            kickFlash: player.kickFlash > 0,
            championStreak: streak,
            now,
          },
          footballerAnim
        );
      };

      if (player.y <= ball.y) {
        drawLocalFootballer();
        draw3DRollingBall(ctx, ball.x, ball.y, ballRollX, ballRollY, 'street_cage', ballAlt);
      } else {
        draw3DRollingBall(ctx, ball.x, ball.y, ballRollX, ballRollY, 'street_cage', ballAlt);
        drawLocalFootballer();
      }

      ctx.restore();

      // Subtle vignette ONLY when menu overlay is visible
      if (menuVisibleRef.current) {
        const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.18, w * 0.5, h * 0.5, w * 0.78);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(4, 10, 14, 0.55)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      obs.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    user.jerseyNumber,
    user.kickEffect,
    user.club?.primaryColor,
    user.club?.tag,
    user.username,
    user.championStreak,
    user.championUntil,
  ]);

  const displayModeForBadge: RankedMode =
    selectedMode === 'RANKED_5V5' ? 'RANKED_5V5' : 'RANKED_3V3';
  const activeModeRating = user.modeRatings?.find((r) => r.mode === displayModeForBadge);

  return (
    <div className="relative flex-1 w-full h-full overflow-hidden select-none">
      {/* FULL-SCREEN LIVE PLAYABLE NIGHT STADIUM (ONLY YOU & THE BALL!) */}
      <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" />

      {/* MAIN MENU OVERLAY (100% hidden when ESC is pressed — zero UI clutter!) */}
      {!menuHidden && (
        <div className="relative z-10 flex justify-between gap-4 h-full p-5 sm:p-7 pointer-events-none">
          {/* LEFT COLUMN: PLAYER CARD + COMPACT QUESTS PILL (TOP) + PLAY STACK (BOTTOM) */}
          <div className="flex flex-col justify-between h-full min-w-0">
            <div className="space-y-2.5">
            {/* Top-Left: Clean Player Card (Avatar, Nick, Title, Level & Rank) */}
            <div
              onClick={() => onNavigate('profile')}
              className="pointer-events-auto cursor-pointer relative overflow-hidden flex items-center gap-3.5 rounded-2xl border px-4 py-3 backdrop-blur-md shadow-2xl w-fit max-w-[320px] hover:brightness-110 transition"
              style={{ borderColor: getBannerBorderColor(user.profileBanner) }}
            >
              <ProfileBannerBackdrop bannerId={user.profileBanner} compact />
              <div className="relative z-10 flex items-center gap-3.5 w-full">
                <ProfileAvatarFrame
                  frameKey={user.equippedFrameKey}
                  fallbackColor={user.equippedFrame}
                  emblem={user.avatarEmblem}
                  jerseyNumber={user.jerseyNumber}
                  jerseyBg={user.club?.primaryColor || '#e5534b'}
                  size={50}
                  championStreak={user.championStreak}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StyledPlayerName
                      username={user.username}
                      nameKey={user.equippedNameKey}
                      fallbackColor={user.equippedNameColor}
                      className="text-base font-black tracking-tight"
                    />
                    <ChampionCupBadge
                      streak={user.championStreak}
                      championUntil={user.championUntil}
                    />
                  </div>
                  {user.equippedTitle && (
                    <div className="mt-1">
                      <StyledTitlePlate title={user.equippedTitle} accentColor="#facc15" />
                    </div>
                  )}
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-300 font-mono">
                    {user.isGuest ? (
                      <span>Misafir</span>
                    ) : (
                      <>
                        <RankBadge
                          rankIndex={activeModeRating?.rankIndex}
                          rp={activeModeRating?.rp}
                          championMmr={activeModeRating?.championMmr}
                          mmr={user.mmr}
                          size="sm"
                        />
                        <span
                          className="rounded-md border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-black text-amber-300"
                          title="Arena Seviyesi"
                        >
                          Sv.{progression?.level ?? user.level ?? 1}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Daily Quests & Achievements Quick Trigger */}
            {onOpenQuests && (
              <button
                type="button"
                onClick={() => onOpenQuests('daily')}
                className={`pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-xs backdrop-blur-md shadow-xl transition w-fit min-w-[232px] ${
                  (progression?.claimableCount ?? 0) > 0
                    ? 'border-amber-400/65 bg-gradient-to-r from-amber-500/20 via-[#121a2d]/95 to-[#0d1424]/95 text-amber-200 hover:brightness-110'
                    : 'border-white/12 bg-[#0c1322]/88 text-slate-200 hover:border-amber-400/40 hover:bg-[#111a2e]/95'
                }`}
              >
                <span className="inline-flex items-center gap-2 font-extrabold tracking-wide">
                  {(progression?.claimableCount ?? 0) > 0 ? (
                    <Gift className="h-4 w-4 text-amber-300 animate-bounce" />
                  ) : (
                    <Award className="h-4 w-4 text-amber-400" />
                  )}
                  <span>
                    {(progression?.claimableCount ?? 0) > 0
                      ? 'GÖREV ÖDÜLÜ HAZIR!'
                      : 'GÜNLÜK GÖREVLER'}
                  </span>
                </span>
                <span className="font-mono text-[11px] font-black">
                  {user.isGuest ? (
                    <span className="text-slate-400">Giriş</span>
                  ) : (progression?.claimableCount ?? 0) > 0 ? (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] text-slate-950">
                      +{progression!.claimableCount}
                    </span>
                  ) : progression ? (
                    <span className="text-emerald-300">
                      {progression.dailyQuests.filter((q) => q.completed).length}/
                      {progression.dailyQuests.length}
                    </span>
                  ) : (
                    <span className="text-slate-400">0/4</span>
                  )}
                </span>
              </button>
            )}
            </div>

            {/* Bottom-Left: Play Stack (Clean — SERBEST SAHA removed, ESC enters freeplay!) */}
            <div className="pointer-events-auto relative w-[290px] max-w-full space-y-2.5 mb-1">
              <div className="flex items-center gap-3 px-1 mb-1">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-950/80 shadow-lg"
                  style={{ color: activeMode.accent }}
                >
                  {selectedMode === 'TOURNAMENT' ? (
                    <Trophy className="h-5 w-5" />
                  ) : selectedMode === 'CUSTOM' ? (
                    <DoorOpen className="h-5 w-5" />
                  ) : (
                    <Users className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <div className="text-lg font-black tracking-wide text-white leading-tight drop-shadow">
                    {activeMode.title}
                  </div>
                  <div className="text-xs text-slate-300/90 drop-shadow">{activeMode.subtitle}</div>
                </div>
              </div>

              {actionError && (
                <div className="rounded-xl border border-red-500/50 bg-red-950/80 px-3 py-2 text-xs text-red-200 backdrop-blur">
                  {actionError}
                </div>
              )}

              <button
                type="button"
                onClick={handlePlayClick}
                className={`w-full flex items-center justify-between rounded-2xl px-6 py-4 text-lg font-black tracking-wider transition shadow-2xl ${
                  queueStatus.inQueue
                    ? 'bg-red-500 text-white hover:bg-red-400 shadow-red-500/30'
                    : 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-slate-950 hover:brightness-110 shadow-amber-400/30'
                }`}
              >
                {queueStatus.inQueue ? (
                  <>
                    <span className="inline-flex items-center gap-2 text-sm">
                      <Loader2 className="h-5 w-5 animate-spin" />
                      ARANIYOR ({queueStatus.elapsedSec}s)
                    </span>
                    <X className="h-5 w-5" />
                  </>
                ) : (
                  <>
                    <span>OYNA</span>
                    <ChevronsRight className="h-6 w-6" />
                  </>
                )}
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setModeMenuOpen((o) => !o)}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0e1626]/90 py-3 text-xs font-extrabold tracking-wider text-slate-100 hover:bg-slate-800/95 backdrop-blur transition"
                >
                  <LayoutGrid className="h-4 w-4 text-amber-400" />
                  MOD DEĞİŞTİR
                </button>

                {modeMenuOpen && (
                  <div className="absolute bottom-full left-0 mb-2 w-full rounded-2xl border border-slate-700 bg-[#0c1322]/95 p-2 shadow-2xl backdrop-blur-xl space-y-1 z-30">
                    {PLAY_MODES.map((m) => {
                      const lockedByParty = partySize > m.maxPartySize;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={lockedByParty}
                          onClick={() => {
                            setSelectedMode(m.id);
                            setModeMenuOpen(false);
                            setActionError(null);
                          }}
                          className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2 text-left transition ${
                            lockedByParty
                              ? 'opacity-35 cursor-not-allowed text-slate-500 border border-transparent'
                              : selectedMode === m.id
                                ? 'bg-amber-400/15 border border-amber-400/40 text-white'
                                : 'hover:bg-slate-800/80 text-slate-300 border border-transparent'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-extrabold">{m.title}</div>
                            <div className="text-[11px] text-slate-400">
                              {lockedByParty ? `En fazla ${m.maxPartySize} kişi` : m.subtitle}
                            </div>
                          </div>
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: m.accent }}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('practice')}
                className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0e1626]/85 py-2.5 text-xs font-bold tracking-wide text-slate-200 hover:bg-slate-800/95 backdrop-blur transition"
              >
                BOT MAÇI
              </button>
            </div>
          </div>

          {/* RIGHT COLUMN: TOP 10 CLUBS + OPEN-BY-DEFAULT 3-TAB RIGHT CHAT */}
          <div className="hidden md:flex flex-col items-end justify-between gap-3 h-full min-h-0">
            {/* Top-Right: Top 10 Kulüpler Widget */}
            <div className="pointer-events-auto w-[340px] max-w-full rounded-2xl border border-white/10 bg-[#0c1322]/90 p-3 backdrop-blur-md shadow-2xl shrink-0">
              <div className="flex items-center justify-between text-[11px] mb-2">
                <div className="flex items-center gap-1.5 font-extrabold tracking-wide text-amber-300">
                  <Shield className="h-3.5 w-3.5 text-amber-400" />
                  TOP 10 KULÜPLER
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('clubs')}
                  className="text-[10px] font-bold text-slate-400 hover:text-amber-300 transition"
                >
                  Tümünü Gör →
                </button>
              </div>

              {topClubs.length === 0 ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2 text-xs">
                  <span className="text-slate-400">Henüz kayıtlı kulüp yok</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('clubs')}
                    className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-slate-700"
                  >
                    Kulüp Kur
                  </button>
                </div>
              ) : (
                <div className="max-h-[168px] overflow-y-auto pr-0.5 space-y-1">
                  {topClubs.map((club, idx) => (
                    <button
                      key={club.id}
                      type="button"
                      onClick={() => onNavigate('clubs')}
                      className="w-full flex items-center justify-between gap-2 rounded-lg bg-slate-950/70 hover:bg-slate-900/90 border border-slate-800/80 px-2.5 py-1.5 text-left transition"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-4 text-center font-mono text-[10px] font-black shrink-0 ${
                            idx === 0
                              ? 'text-amber-300'
                              : idx === 1
                                ? 'text-slate-200'
                                : idx === 2
                                  ? 'text-orange-400'
                                  : 'text-slate-500'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: club.primaryColor }}
                        />
                        <span className="text-[10px] font-black text-amber-300/90 shrink-0">
                          [{club.tag}]
                        </span>
                        <span className="text-[11px] font-bold text-white truncate">
                          {club.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono text-[10px]">
                        {club.trophies > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-amber-300 font-bold">
                            <Trophy className="h-2.5 w-2.5" />
                            {club.trophies}
                          </span>
                        )}
                        <span className="text-emerald-300 font-bold">{club.points}p</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right-Docked 3-Tab Live Chat (Dünya | Kulüp | Özel — Open by Default, Collapsible!) */}
            <MenuChatPanel
              socket={socket}
              user={user}
              globalMessages={globalMessages}
              whisperMessages={whisperMessages}
              onlineCount={onlineCount}
              onInspectPlayer={onInspectPlayer}
              whisperTargetRequest={whisperTargetRequest}
            />
          </div>
        </div>
      )}
    </div>
  );
}
