import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  LayoutGrid,
  Target,
  Loader2,
  X,
  Trophy,
  Users,
  DoorOpen,
} from 'lucide-react';
import {
  KICK_EFFECTS,
  type KickEffectId,
  type PartyState,
  type QueueStatus,
  type RankedMode,
  type RoomState,
  type RoomSummary,
  type TournamentSummary,
  type UserProfile,
} from '@haxarena/shared';
import type { TypedSocket } from '../services/socket';
import { drawChampionDiscAura, drawInDiscChampionCup } from '../game/championCupCanvas';
import {
  getBannerBorderColor,
  ProfileAvatarFrame,
  ProfileBannerBackdrop,
  StyledPlayerName,
  StyledTitlePlate,
} from '../components/ProfileCosmetics';
import { ChampionCupBadge } from '../components/ChampionCupBadge';
import { RankBadge } from '../components/RankBadge';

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
    subtitle: '4 / 8 kişilik eleme',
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

interface HomeViewProps {
  socket: TypedSocket;
  user: UserProfile;
  party: PartyState | null;
  queueStatus: QueueStatus;
  rooms: RoomSummary[];
  tournaments: TournamentSummary[];
  onNavigate: (tab: MainNavTarget) => void;
  onEnteredRoom: (room: RoomState) => void;
  onRequireLogin: () => void;
}

export function HomeView({
  socket,
  user,
  party,
  queueStatus,
  rooms,
  tournaments,
  onNavigate,
  onEnteredRoom,
  onRequireLogin,
}: HomeViewProps) {
  const [selectedMode, setSelectedMode] = useState<PlayModeId>(
    user.isGuest ? 'CUSTOM' : 'RANKED_3V3'
  );
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [liveIdx, setLiveIdx] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const partySize = party?.members.length ?? 1;
  const isPartyLeaderOrSolo = !party || party.leaderUserId === user.id;

  // Auto-switch selected mode if party grows larger than current mode's team limit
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

  const handleQuickPractice = () => {
    socket.emit(
      'room:practice',
      { practiceType: 'FREE', stadiumSize: 'classic', stadiumTheme: 'classic_day' },
      (res) => {
        if (res.ok && res.room) onEnteredRoom(res.room);
      }
    );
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

  // Live animated stadium pitch showcase behind the main menu (shows YOUR player, number, kick effect, & blazing cup!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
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

    const kickColor = KICK_COLORS[user.kickEffect] || '#ffffff';
    const jerseyColor = user.club?.primaryColor || '#e5534b';
    const hasActiveChampion =
      user.championStreak > 0 &&
      Boolean(user.championUntil) &&
      new Date(user.championUntil!).getTime() > Date.now();
    const streak = hasActiveChampion ? user.championStreak : 0;

    // Animated demo entities in normalized pitch coordinates
    let lastShotCycle = -1;

    const draw = (now: number) => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      const t = now / 1000;

      // 1. Lush stadium striped grass background
      ctx.fillStyle = '#1b472d';
      ctx.fillRect(0, 0, w, h);

      const stripeCount = 11;
      const stripeW = w / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#235939' : '#1d4d31';
        ctx.fillRect(i * stripeW, 0, stripeW + 1, h);
      }

      // Subtle dark vignette around edges so floating buttons pop cleanly
      const vig = ctx.createRadialGradient(w * 0.56, h * 0.5, h * 0.15, w * 0.5, h * 0.5, w * 0.78);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(0.65, 'rgba(7, 13, 22, 0.25)');
      vig.addColorStop(1, 'rgba(5, 10, 18, 0.72)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      // 2. Crisp stadium pitch lines (shifted right to frame the action next to left menu)
      const pitchLeft = w * 0.18;
      const pitchRight = w * 0.92;
      const pitchTop = h * 0.1;
      const pitchBot = h * 0.9;
      const pitchMidX = (pitchLeft + pitchRight) * 0.44;
      const pitchMidY = h * 0.5;
      const pitchH = pitchBot - pitchTop;

      ctx.strokeStyle = 'rgba(226, 245, 232, 0.45)';
      ctx.lineWidth = 2.6;

      // Outer lines
      ctx.strokeRect(pitchLeft, pitchTop, pitchRight - pitchLeft, pitchH);
      // Center line & circle
      ctx.beginPath();
      ctx.moveTo(pitchMidX, pitchTop);
      ctx.lineTo(pitchMidX, pitchBot);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pitchMidX, pitchMidY, Math.min(w, h) * 0.17, 0, Math.PI * 2);
      ctx.stroke();

      // Right Penalty box & arc
      const penW = (pitchRight - pitchLeft) * 0.24;
      const penH = pitchH * 0.56;
      ctx.strokeRect(pitchRight - penW, pitchMidY - penH / 2, penW, penH);
      ctx.beginPath();
      ctx.arc(pitchRight - penW, pitchMidY, penH * 0.22, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();

      // Right Goal Net
      const goalH = pitchH * 0.34;
      const goalD = 42;
      ctx.save();
      ctx.fillStyle = 'rgba(59, 130, 246, 0.14)';
      ctx.fillRect(pitchRight, pitchMidY - goalH / 2, goalD, goalH);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = pitchRight + 9; gx < pitchRight + goalD; gx += 9) {
        ctx.moveTo(gx, pitchMidY - goalH / 2);
        ctx.lineTo(gx, pitchMidY + goalH / 2);
      }
      for (let gy = pitchMidY - goalH / 2 + 9; gy < pitchMidY + goalH / 2; gy += 9) {
        ctx.moveTo(pitchRight, gy);
        ctx.lineTo(pitchRight + goalD, gy);
      }
      ctx.stroke();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(pitchRight, pitchMidY - goalH / 2, goalD, goalH);
      ctx.restore();

      // Goal posts
      for (const py of [pitchMidY - goalH / 2, pitchMidY + goalH / 2]) {
        ctx.fillStyle = '#bfdbfe';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(pitchRight, py, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 3. Smooth looped showcase: Player dribbles, shoots, keeper dives!
      const cycleSec = 4.2;
      const cycleNum = Math.floor(t / cycleSec);
      const phase = (t % cycleSec) / cycleSec; // 0..1

      const px = pitchMidX + Math.sin(t * 1.3) * 45 + (phase < 0.45 ? phase * 110 : (1 - phase) * 85);
      const py = pitchMidY + Math.sin(t * 1.7) * (pitchH * 0.17);

      let bx: number;
      let by: number;
      let kickFlash = false;

      if (phase < 0.44) {
        // Dribbling close to player
        bx = px + 36 + Math.sin(t * 5) * 4;
        by = py + Math.cos(t * 4) * 5;
      } else if (phase < 0.78) {
        // Shot toward goal!
        const shotT = (phase - 0.44) / 0.34;
        if (cycleNum !== lastShotCycle) {
          lastShotCycle = cycleNum;
          for (let i = 0; i < 16; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 1.5 + Math.random() * 3.8;
            sparks.push({
              x: px + 34,
              y: py,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              r: 2.5 + Math.random() * 2.5,
              color: kickColor,
              life: 0,
              maxLife: 24,
            });
          }
        }
        kickFlash = shotT < 0.18;
        const startX = px + 34;
        const endX = pitchRight - 22;
        const endY = pitchMidY + Math.sin(cycleNum * 2.1) * (goalH * 0.3);
        bx = startX + (endX - startX) * Math.min(1, shotT * 1.15);
        by = py + (endY - py) * Math.min(1, shotT * 1.15);
      } else {
        // Rebound return back to player
        const retT = (phase - 0.78) / 0.22;
        bx = pitchRight - 22 + (px + 36 - (pitchRight - 22)) * retT;
        by = pitchMidY + (py - pitchMidY) * retT;
      }

      // Blue Keeper defending the goal line
      const gx = pitchRight - 36;
      const gy = pitchMidY + Math.max(-goalH * 0.34, Math.min(goalH * 0.34, (by - pitchMidY) * 0.72));

      // Champion flame sparks emanating from the burning disc & in-disc cup (5+ streak)
      if (streak >= 5 && Math.random() < (streak >= 50 ? 0.9 : streak >= 25 ? 0.55 : 0.24)) {
        const ang = Math.random() * Math.PI * 2;
        const emitR = 26 * (0.45 + Math.random() * 0.68);
        const palette =
          streak >= 50
            ? ['#ffffff', '#fef08a', '#fb923c', '#ef4444']
            : streak >= 25
              ? ['#fef08a', '#f97316', '#ef4444']
              : ['#fde047', '#fb923c'];
        sparks.push({
          x: px + Math.cos(ang) * emitR,
          y: py + Math.sin(ang) * emitR,
          vx: Math.cos(ang) * (streak >= 50 ? 1.1 : 0.55) + (Math.random() - 0.5) * 0.7,
          vy: -(0.75 + Math.random() * (streak >= 50 ? 2.1 : 1.4)),
          r: streak >= 50 ? 2.6 + Math.random() * 2.4 : 2.0 + Math.random() * 1.8,
          color: palette[Math.floor(Math.random() * palette.length)],
          life: 0,
          maxLife: streak >= 25 ? 24 : 20,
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

      // Draw Blue Keeper Disc
      const pR = 26;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.arc(gx + 3, gy + 5, pR, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = 'rgba(59, 130, 246, 0.55)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath();
      ctx.arc(gx, gy, pR, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      ctx.font = '800 18px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('1', gx, gy + 1);
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(226,232,240,0.8)';
      ctx.fillText('Kaleci', gx, gy - pR - 10);
      ctx.restore();

      // Draw YOUR Player Disc (large, glowing, iconic!)
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.arc(px + 3, py + 5, pR, 0, Math.PI * 2);
      ctx.fill();

      // Kick Aura + Progressive Champion Fire Aura around disc
      if (streak >= 2) {
        drawChampionDiscAura(ctx, px, py, pR, streak, now);
      }

      ctx.shadowColor = kickColor;
      ctx.shadowBlur = kickFlash ? 28 : 14;
      ctx.strokeStyle = kickFlash ? kickColor : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = kickFlash ? 4 : 2.2;
      ctx.beginPath();
      ctx.arc(px, py, pR + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = jerseyColor;
      ctx.beginPath();
      ctx.arc(px, py, pR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = kickFlash ? '#ffffff' : '#0f172a';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Inside the disc: 24h Blazing Champion Cup avatar (replaces jersey number!) OR jersey number
      if (streak > 0) {
        drawInDiscChampionCup(ctx, px, py, pR, streak, now);
      } else {
        ctx.font = '900 20px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(String(user.jerseyNumber), px, py + 1);
      }

      // Name below disc
      ctx.font = '700 12px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(
        user.club ? `[${user.club.tag}] ${user.username}` : user.username,
        px,
        py + pR + 16
      );
      ctx.restore();

      // Draw Ball
      const bR = 14;
      ctx.save();
      ctx.shadowColor = 'rgba(255,255,255,0.5)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, by, bR, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      obs.disconnect();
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
      {/* FULL-SCREEN LIVE STADIUM BACKGROUND */}
      <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" />

      {/* LEFT FLOATING PLAY STACK (Ballistik-inspired clean esports layout) */}
      <div className="relative z-10 flex flex-col justify-between h-full p-5 sm:p-8 pointer-events-none">
        {/* Top Row: Left Quick Profile/Cosmetic Strip & Right Live Matches Widget */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          {/* Rich Esports Player Banner Chip (mirrors your Profile cosmetics!) */}
          <div
            className="pointer-events-auto relative overflow-hidden flex items-center gap-3.5 rounded-2xl border px-4 py-3 backdrop-blur-md shadow-2xl min-w-[270px]"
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
                size={52}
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

          {/* TOP-RIGHT: ● CANLI MAÇLAR WIDGET */}
          <div className="pointer-events-auto w-80 max-w-full rounded-2xl border border-white/10 bg-[#0c1322]/90 p-3.5 backdrop-blur-md shadow-2xl">
            <div className="flex items-center justify-between text-[11px] mb-2.5">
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
              <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2.5 text-xs">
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
        </div>

        {/* BOTTOM-LEFT: BIG BOLD ACTION BUTTONS */}
        <div className="pointer-events-auto relative w-full max-w-[300px] space-y-2.5 mb-2">
          {/* Selected Mode Title */}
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

          {/* BIG GOLDEN OYNA BUTTON */}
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

          {/* MOD DEĞİŞTİR */}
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

          {/* ANTRENMAN */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleQuickPractice}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0e1626]/85 py-2.5 text-xs font-bold tracking-wide text-slate-200 hover:bg-slate-800/95 backdrop-blur transition"
            >
              <Target className="h-3.5 w-3.5 text-emerald-400" />
              SERBEST SAHA
            </button>
            <button
              type="button"
              onClick={() => onNavigate('practice')}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0e1626]/85 py-2.5 text-xs font-bold tracking-wide text-slate-200 hover:bg-slate-800/95 backdrop-blur transition"
            >
              BOT MAÇI
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
