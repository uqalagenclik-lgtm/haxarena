import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  LayoutGrid,
  Loader2,
  X,
  Trophy,
  Users,
  DoorOpen,
} from 'lucide-react';
import {
  KICK_EFFECTS,
  PHYSICS,
  STADIUMS,
  type GlobalChatMessage,
  type KickEffectId,
  type PartyState,
  type QueueStatus,
  type RankedMode,
  type RoomState,
  type RoomSummary,
  type TournamentSummary,
  type UserProfile,
  type WhisperMessage,
} from '@haxarena/shared';
import type { TypedSocket } from '../services/socket';
import { drawChampionDiscAura, drawInDiscChampionCup } from '../game/championCupCanvas';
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
  'KeyZ',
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
}

export function HomeView({
  socket,
  user,
  party,
  queueStatus,
  rooms,
  tournaments,
  globalMessages,
  whisperMessages,
  onlineCount,
  menuHidden,
  onToggleMenuHidden,
  onNavigate,
  onEnteredRoom,
  onInspectPlayer,
  onRequireLogin,
}: HomeViewProps) {
  const [selectedMode, setSelectedMode] = useState<PlayModeId>(
    user.isGuest ? 'CUSTOM' : 'RANKED_3V3'
  );
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [liveIdx, setLiveIdx] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const menuVisibleRef = useRef(!menuHidden);
  const modeMenuOpenRef = useRef(false);
  const toggleMenuRef = useRef(onToggleMenuHidden);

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
  const safeLiveIdx = rooms.length > 0 ? liveIdx % rooms.length : 0;
  const featuredRoom = rooms[safeLiveIdx] ?? null;
  const openTournaments = tournaments.filter((t) => t.status !== 'FINISHED').length;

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

  const handleJoinFeatured = (room: RoomSummary) => {
    if (room.hasPassword) {
      onNavigate('rooms');
      return;
    }
    socket.emit('room:join', { roomIdOrCode: room.id }, (res) => {
      if (res.ok && res.room) {
        onEnteredRoom(res.room);
      } else {
        setActionError(res.error || 'Odaya katılınamadı.');
      }
    });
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
      centerCircleRadius: ccr,
      penaltyWidth: penW,
      penaltyHalfHeight: penH,
    } = stadium;

    const pR = PHYSICS.PLAYER_RADIUS;
    const bR = PHYSICS.BALL_RADIUS;
    const postR = PHYSICS.POST_RADIUS;

    const posts = [
      { x: -pw, y: -gh },
      { x: -pw, y: gh },
      { x: pw, y: -gh },
      { x: pw, y: gh },
    ];

    const player = { x: -105, y: 0, vx: 0, vy: 0, kickArmed: false, prevKick: false, kickFlash: 0 };
    const ball = { x: 0, y: 0, vx: 0, vy: 0 };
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

    const kickColor = KICK_COLORS[user.kickEffect] || '#ffffff';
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

      const playable = !isTypingInInput();
      const kickHeld = playable && (keys.has('Space') || keys.has('KeyX') || keys.has('KeyZ'));
      if (kickHeld && !player.prevKick) {
        player.kickArmed = true;
      } else if (!kickHeld) {
        player.kickArmed = false;
      }
      player.prevKick = kickHeld;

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
        const accel = kickHeld ? PHYSICS.PLAYER_KICKING_ACCEL : PHYSICS.PLAYER_ACCEL;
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

      // Integrate ball
      ball.vx *= PHYSICS.BALL_DAMPING;
      ball.vy *= PHYSICS.BALL_DAMPING;
      const bSpd = Math.hypot(ball.vx, ball.vy);
      if (bSpd > PHYSICS.BALL_MAX_SPEED) {
        ball.vx = (ball.vx / bSpd) * PHYSICS.BALL_MAX_SPEED;
        ball.vy = (ball.vy / bSpd) * PHYSICS.BALL_MAX_SPEED;
      }
      ball.x += ball.vx;
      ball.y += ball.vy;

      // Kick check
      if (player.kickArmed) {
        const dx = ball.x - player.x;
        const dy = ball.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= PHYSICS.KICK_REACH) {
          const nx = dist > 0.001 ? dx / dist : 1;
          const ny = dist > 0.001 ? dy / dist : 0;
          ball.vx += nx * (PHYSICS.KICK_STRENGTH * PHYSICS.BALL_INV_MASS);
          ball.vy += ny * (PHYSICS.KICK_STRENGTH * PHYSICS.BALL_INV_MASS);
          const ns = Math.hypot(ball.vx, ball.vy);
          if (ns > PHYSICS.BALL_MAX_SPEED) {
            ball.vx = (ball.vx / ns) * PHYSICS.BALL_MAX_SPEED;
            ball.vy = (ball.vy / ns) * PHYSICS.BALL_MAX_SPEED;
          }
          player.kickArmed = false;
          player.kickFlash = PHYSICS.KICK_FLASH_TICKS;
          soundEngine.play('kick');
          for (let i = 0; i < 12; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 0.8 + Math.random() * 2.4;
            sparks.push({
              x: ball.x,
              y: ball.y,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              r: 1.6 + Math.random() * 1.8,
              color: kickColor,
              life: 0,
              maxLife: 20,
            });
          }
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
          goalResetTicks = 135; // ~1.1s then center reset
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

      // 1. Calm Eye-Friendly Dark Night Arena Background (constant full-stadium framing — matches real games!)
      ctx.fillStyle = '#091512';
      ctx.fillRect(0, 0, w, h);

      const baseWorldW = (ow + 24) * 2;
      const baseWorldH = (oh + 24) * 2;
      const scale = Math.min(w / baseWorldW, h / baseWorldH);

      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(scale, scale);

      // 2. Night Pitch Turf (subtle calm dark emerald stripes)
      ctx.save();
      ctx.beginPath();
      ctx.rect(-pw, -ph, pw * 2, ph * 2);
      ctx.clip();

      const stripeCount = 12;
      const stripeW = (pw * 2) / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#103123' : '#0d291d';
        ctx.fillRect(-pw + i * stripeW, -ph, stripeW + 0.5, ph * 2);
      }

      // Soft ambient corner floodlights
      for (const [cx, cy] of [
        [-pw, -ph],
        [pw, -ph],
        [-pw, ph],
        [pw, ph],
      ]) {
        const light = ctx.createRadialGradient(cx, cy, 10, cx, cy, pw * 0.72);
        light.addColorStop(0, 'rgba(186, 230, 253, 0.065)');
        light.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.fillStyle = light;
        ctx.fillRect(-pw, -ph, pw * 2, ph * 2);
      }
      ctx.restore();

      // 3. Soft Off-White Pitch Lines
      ctx.strokeStyle = 'rgba(220, 238, 229, 0.7)';
      ctx.lineWidth = 3;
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
      ctx.moveTo(0, -ph);
      ctx.lineTo(0, ph);
      ctx.stroke();

      // Center circle & penalty boxes
      ctx.beginPath();
      ctx.arc(0, 0, ccr, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeRect(-pw, -penH, penW, penH * 2);
      ctx.strokeRect(pw - penW, -penH, penW, penH * 2);

      // Goals (Left & Right)
      const drawGoal = (side: -1 | 1) => {
        const gx = side * pw;
        const backX = side * (pw + gd);
        const cornerR = 12;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(gx, -gh);
        ctx.lineTo(backX - side * cornerR, -gh);
        ctx.quadraticCurveTo(backX, -gh, backX, -gh + cornerR);
        ctx.lineTo(backX, gh - cornerR);
        ctx.quadraticCurveTo(backX, gh, backX - side * cornerR, gh);
        ctx.lineTo(gx, gh);
        ctx.fillStyle =
          side === -1 ? 'rgba(239, 68, 68, 0.08)' : 'rgba(59, 130, 246, 0.08)';
        ctx.fill();
        if (goalFlash > 0) {
          ctx.fillStyle = `rgba(255, 255, 255, ${goalFlash * 0.35})`;
          ctx.fill();
        }
        ctx.strokeStyle = '#070b12';
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.restore();
      };
      drawGoal(-1);
      drawGoal(1);

      // Goal posts
      for (const post of posts) {
        ctx.fillStyle = post.x < 0 ? '#f4c7c3' : '#c7d2fe';
        ctx.strokeStyle = '#070b12';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(post.x, post.y, postR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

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

      // Draw YOUR Player Disc (ONLY YOU AND THE BALL!)
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.arc(player.x + 1.4, player.y + 2.4, pR, 0, Math.PI * 2);
      ctx.fill();

      // Local ring
      ctx.strokeStyle = 'rgba(255,255,255,0.38)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, pR + 7.5, 0, Math.PI * 2);
      ctx.stroke();

      if (streak >= 2) {
        drawChampionDiscAura(ctx, player.x, player.y, pR, streak, now);
      }

      ctx.fillStyle = jerseyColor;
      ctx.beginPath();
      ctx.arc(player.x, player.y, pR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.arc(player.x - pR * 0.2, player.y - pR * 0.22, pR * 0.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle =
        player.kickFlash > 0 ? kickColor : player.kickArmed ? '#ffffff' : '#0f172a';
      ctx.lineWidth = player.kickArmed || player.kickFlash > 0 ? 3.4 : 2.8;
      ctx.beginPath();
      ctx.arc(player.x, player.y, pR, 0, Math.PI * 2);
      ctx.stroke();

      if (streak > 0) {
        drawInDiscChampionCup(ctx, player.x, player.y, pR, streak, now);
      } else {
        ctx.font = '800 13.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillText(String(user.jerseyNumber), player.x + 0.7, player.y + 1.1);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(String(user.jerseyNumber), player.x, player.y + 0.5);
      }

      const nameLabel = user.club ? `[${user.club.tag}] ${user.username}` : user.username;
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillText(nameLabel, player.x + 0.9, player.y + pR + 8.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(nameLabel, player.x, player.y + pR + 7.5);
      ctx.restore();

      // Draw Smaller Crisp Football
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.beginPath();
      ctx.arc(ball.x + 1.2, ball.y + 2, bR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, bR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();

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

  const equippedKick = KICK_EFFECTS.find((k) => k.id === user.kickEffect) ?? KICK_EFFECTS[0];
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
          {/* LEFT COLUMN: PLAYER CARD (TOP) + PLAY STACK (BOTTOM) */}
          <div className="flex flex-col justify-between h-full min-w-0">
            {/* Top-Left: Rich Esports Player Banner Chip */}
            <div
              className="pointer-events-auto relative overflow-hidden flex items-center gap-3.5 rounded-2xl border px-4 py-3 backdrop-blur-md shadow-2xl w-fit max-w-[320px]"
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
                      showRemaining
                    />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {user.club && (
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-black tracking-wide border bg-slate-950/80 text-white"
                        style={{ borderColor: `${user.club.primaryColor}88` }}
                      >
                        {user.club.tag}
                      </span>
                    )}
                    {user.equippedTitle && (
                      <StyledTitlePlate title={user.equippedTitle} accentColor="#facc15" />
                    )}
                  </div>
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
                        <span className="text-slate-300/80">
                          {displayModeForBadge === 'RANKED_5V5' ? '5v5' : '3v3'} • {equippedKick.name}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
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

          {/* RIGHT COLUMN: COMPACT LIVE MATCHES + OPEN-BY-DEFAULT 3-TAB RIGHT CHAT */}
          <div className="hidden md:flex flex-col items-end justify-between gap-3 h-full">
            {/* Top-Right: Compact Canlı Maçlar Widget */}
            <div className="pointer-events-auto w-[340px] max-w-full rounded-2xl border border-white/10 bg-[#0c1322]/90 p-3 backdrop-blur-md shadow-2xl shrink-0">
              <div className="flex items-center justify-between text-[11px] mb-2">
                <div className="flex items-center gap-1.5 font-bold tracking-wide text-slate-200">
                  <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                  CANLI MAÇLAR
                </div>
                {rooms.length > 0 && (
                  <div className="flex items-center gap-1 text-slate-400 font-mono">
                    <button
                      type="button"
                      onClick={() => setLiveIdx((i) => (i - 1 + rooms.length) % rooms.length)}
                      className="rounded p-0.5 hover:bg-slate-800 hover:text-white"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span>
                      {safeLiveIdx + 1}/{rooms.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLiveIdx((i) => (i + 1) % rooms.length)}
                      className="rounded p-0.5 hover:bg-slate-800 hover:text-white"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {featuredRoom ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/75 border border-slate-800/90 px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{featuredRoom.name}</div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                      <span className="text-red-400 font-bold">{featuredRoom.redScore}</span> -{' '}
                      <span className="text-blue-400 font-bold">{featuredRoom.blueScore}</span> •{' '}
                      <span className="text-emerald-400">
                        {featuredRoom.playerCount}/{featuredRoom.maxTotalPlayers}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleJoinFeatured(featuredRoom)}
                    className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-300 transition"
                  >
                    {featuredRoom.phase === 'WAITING' ||
                    (featuredRoom.autoPlay && featuredRoom.playerCount < featuredRoom.maxTotalPlayers)
                      ? 'OYNA'
                      : 'İZLE'}
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2 text-xs">
                  <span className="text-slate-400">Şu an aktif oda yok</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('rooms')}
                    className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-slate-700"
                  >
                    Oda Kur
                  </button>
                </div>
              )}

              {openTournaments > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('tournament')}
                  className="mt-2 w-full flex items-center justify-between rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/20 transition"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Trophy className="h-3.5 w-3.5" /> {openTournaments} Aktif Turnuva
                  </span>
                  <span>Gör →</span>
                </button>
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
            />
          </div>
        </div>
      )}
    </div>
  );
}
