import {
  Activity,
  Eye,
  Flame,
  HelpCircle,
  LogOut,
  Wifi,
  Copy,
  Check,
  ZoomIn,
} from 'lucide-react';
import { useState } from 'react';
import type { RoomState, UserProfile } from '@haxarena/shared';
import type { CameraZoomMode } from '../game/CanvasRenderer';
import type { P2PConnectionStatus } from '../p2p/P2PTransport';
import { RankBadge } from './RankBadge';
import { AudioMixerControl } from './AudioMixerControl';

interface GameHUDProps {
  user: UserProfile;
  room: RoomState;
  redScore: number;
  blueScore: number;
  timeRemainingSec: number;
  isOvertime: boolean;
  pingMs: number;
  p2pStatus?: P2PConnectionStatus | null;
  fps?: number;
  cameraZoom?: CameraZoomMode;
  onSelectZoom?: (zoom: CameraZoomMode) => void;
  shakeEnabled?: boolean;
  onToggleShake?: () => void;
  onOpenHowToPlay: () => void;
  onLeaveRoom: () => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function GameHUD({
  user,
  room,
  redScore,
  blueScore,
  timeRemainingSec,
  isOvertime,
  pingMs,
  p2pStatus,
  fps,
  cameraZoom,
  onSelectZoom,
  shakeEnabled = true,
  onToggleShake,
  onOpenHowToPlay,
  onLeaveRoom,
}: GameHUDProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = () => {
    void navigator.clipboard?.writeText(room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const pingColor =
    pingMs < 60 ? 'text-emerald-400' : pingMs < 120 ? 'text-amber-400' : 'text-red-400';

  const redLabel = room.config.redClub ? `[${room.config.redClub.tag}]` : 'KIRMIZI';
  const blueLabel = room.config.blueClub ? `[${room.config.blueClub.tag}]` : 'MAVİ';

  const modeRating =
    room.config.mode === 'RANKED_3V3' || room.config.mode === 'RANKED_5V5'
      ? user.modeRatings?.find((r) => r.mode === room.config.mode)
      : [...(user.modeRatings ?? [])].sort((a, b) => b.rankIndex - a.rankIndex || b.rp - a.rp)[0];

  return (
    <header className="relative z-40 hax-glass-bar flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-gradient-to-b from-[#0e1628]/95 to-[#090e1a]/95 px-3 sm:px-5 py-2.5 backdrop-blur-xl">
      {/* Left: Player Rank Badge & League Name */}
      <div className="flex items-center gap-2.5 min-w-0">
        <RankBadge
          rankIndex={modeRating?.rankIndex}
          rp={modeRating?.rp}
          championMmr={modeRating?.championMmr}
          mmr={user.mmr}
          isGuest={user.isGuest}
          showMmr={!user.isGuest}
          size="md"
        />
        <div className="hidden md:flex flex-col min-w-0">
          <span
            className="truncate text-xs font-semibold leading-tight"
            style={{ color: user.equippedNameColor || '#e2e8f0' }}
          >
            {user.club ? `[${user.club.tag}] ` : ''}
            {user.username}
          </span>
          {user.equippedTitle && (
            <span className="truncate text-[10px] font-bold uppercase tracking-wider text-amber-300/85 leading-tight">
              {user.equippedTitle}
            </span>
          )}
        </div>
      </div>

      {/* Center: 3D Broadcast Glass Scoreboard & Countdown Timer */}
      <div
        className="flex items-center gap-2 sm:gap-3 rounded-xl border border-white/15 bg-gradient-to-b from-[#131d33] to-[#080d18] px-3.5 sm:px-4 py-1.5"
        style={{
          boxShadow:
            'inset 0 1px 0 rgba(255,255,255,0.12), 0 6px 18px rgba(0,0,0,0.55)',
        }}
      >
        <div className="flex items-center gap-2">
          <span
            className="h-3 w-3 rounded-full shadow-sm"
            style={{ backgroundColor: room.config.redClub?.primaryColor || '#ef4444' }}
          />
          <span className="hidden sm:inline text-xs font-bold tracking-wider text-red-400">
            {redLabel}
          </span>
          <span className="text-xl font-black font-mono text-white tabular-nums">
            {redScore}
          </span>
        </div>

        <div className="flex flex-col items-center px-2 border-x border-slate-800">
          {isOvertime ? (
            <span className="text-xs font-extrabold tracking-wide text-amber-400 animate-pulse">
              ALTIN GOL
            </span>
          ) : room.config.mode === 'PRACTICE' && room.config.practiceType === 'FREE' ? (
            <span className="text-xs font-semibold text-emerald-400">SERBEST</span>
          ) : (
            <span
              className={`text-sm font-bold font-mono tabular-nums transition ${
                room.phase === 'PLAYING' && timeRemainingSec > 0 && timeRemainingSec <= 10
                  ? timeRemainingSec <= 3
                    ? 'text-rose-400 animate-pulse drop-shadow-[0_0_8px_rgba(251,113,133,0.9)]'
                    : 'text-amber-300 animate-pulse drop-shadow-[0_0_6px_rgba(251,191,36,0.75)]'
                  : 'text-slate-100'
              }`}
            >
              {formatTime(timeRemainingSec)}
            </span>
          )}
          <span className="text-[10px] uppercase tracking-wider text-slate-500">
            {room.config.mode === 'RANKED_1V1'
              ? 'RANKED 1V1'
              : room.config.mode === 'RANKED_2V2'
                ? 'RANKED 2V2'
                : room.config.mode === 'RANKED_3V3'
                  ? 'RANKED 3V3'
                  : room.config.mode === 'RANKED_5V5'
                    ? 'RANKED 5V5'
                    : room.config.mode === 'CVC'
                      ? 'KULÜP MAÇI'
                      : room.config.mode === 'TOURNAMENT'
                        ? (room.config.tournamentRoundLabel || 'TURNUVA').toUpperCase()
                        : room.config.mode === 'PRACTICE'
                          ? 'ANTRENMAN'
                          : room.config.isOfficial
                            ? 'RESMİ PUBLİC'
                            : 'ÖZEL MAÇ'}
            {(room.winStreak ?? 0) >= 2 && (
              <span className="inline-flex items-center gap-0.5 ml-1.5 text-amber-400 font-bold">
                <Flame className="h-3 w-3" /> {room.winStreak}
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xl font-black font-mono text-white tabular-nums">
            {blueScore}
          </span>
          <span className="hidden sm:inline text-xs font-bold tracking-wider text-blue-400">
            {blueLabel}
          </span>
          <span
            className="h-3 w-3 rounded-full shadow-sm"
            style={{ backgroundColor: room.config.blueClub?.primaryColor || '#3b82f6' }}
          />
        </div>
      </div>

      {/* Right: ? Nasıl Oynanır, Live Ping, Room Code, Spectator Count, Audio & Leave */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onOpenHowToPlay}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Nasıl Oynanır</span>
        </button>

        {onSelectZoom && cameraZoom && (
          <div
            className="hidden sm:inline-flex items-center gap-0.5 rounded-lg border border-slate-800 bg-slate-900/90 p-0.5"
            title="Kamera Yakınlığı (1: En Yakın • 2: Yakın • 3: Orta • 4: Geniş)"
          >
            <ZoomIn className="h-3.5 w-3.5 text-emerald-400 mx-1.5" />
            {(['1', '2', '3', '4'] as CameraZoomMode[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => onSelectZoom(lvl)}
                className={`h-6 w-6 rounded-md text-xs font-bold transition ${
                  cameraZoom === lvl
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        )}

        {typeof fps === 'number' && (
          <div
            className="hidden xl:inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/80 px-2 py-1.5 text-xs font-mono text-cyan-300"
            title="Canlı Ekran Yenileme (FPS) • 120 Hz Fizik"
          >
            <span>{fps} FPS</span>
          </div>
        )}

        <div
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2 py-1.5 text-xs font-mono"
          title={
            p2pStatus === 'P2P_HOST'
              ? 'WebRTC P2P Host • 0 ms Yerel 120 Hz Fizik (Alt-Tab Korumalı)'
              : p2pStatus === 'P2P_UDP'
                ? 'Doğrudan WebRTC P2P UDP Bağlantısı'
                : p2pStatus === 'P2P_RELAY'
                  ? 'Otomatik Yedek Röle (NAT/CGNAT)'
                  : 'Canlı Ping'
          }
        >
          {p2pStatus === 'P2P_HOST' && (
            <span className="rounded bg-emerald-500/20 px-1 py-0.5 text-[10px] font-extrabold text-emerald-300 tracking-wide">
              P2P HOST
            </span>
          )}
          {p2pStatus === 'P2P_UDP' && (
            <span className="rounded bg-cyan-500/20 px-1 py-0.5 text-[10px] font-extrabold text-cyan-300 tracking-wide">
              P2P UDP
            </span>
          )}
          {p2pStatus === 'P2P_RELAY' && (
            <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[10px] font-extrabold text-amber-300 tracking-wide">
              RELAY
            </span>
          )}
          {p2pStatus === 'P2P_CONNECTING' && (
            <span className="rounded bg-slate-700/80 px-1 py-0.5 text-[10px] font-bold text-slate-300">
              P2P...
            </span>
          )}
          <Wifi className={`h-3.5 w-3.5 ${pingColor}`} />
          <span className={pingColor}>{pingMs} ms</span>
        </div>

        <button
          type="button"
          onClick={handleCopyCode}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/80 px-2 py-1.5 text-xs font-mono text-slate-300 hover:border-slate-700 hover:text-white transition"
          title="Oda kodunu kopyala"
        >
          <span>#{room.code}</span>
          {copied ? (
            <Check className="h-3 w-3 text-emerald-400" />
          ) : (
            <Copy className="h-3 w-3 text-slate-500" />
          )}
        </button>

        <div
          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/80 px-2 py-1.5 text-xs text-slate-300"
          title="İzleyici Sayısı"
        >
          <Eye className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-mono">{room.spectatorCount}</span>
        </div>

        {onToggleShake && (
          <button
            type="button"
            onClick={onToggleShake}
            className={`rounded-lg border p-1.5 transition ${
              shakeEnabled
                ? 'border-amber-400/40 bg-amber-400/15 text-amber-300 hover:bg-amber-400/25'
                : 'border-slate-800 bg-slate-900/80 text-slate-500 hover:bg-slate-800 hover:text-slate-300'
            }`}
            title={shakeEnabled ? 'Ekran Sarsıntısı: Açık (Kapatmak için tıkla)' : 'Ekran Sarsıntısı: Kapalı (Açmak için tıkla)'}
            aria-label="Ekran Sarsıntısı"
          >
            <Activity className="h-4 w-4" />
          </button>
        )}

        <AudioMixerControl placement="down" />

        <button
          type="button"
          onClick={onLeaveRoom}
          className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20 transition"
          title="Odadan Çık"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Çık</span>
        </button>
      </div>
    </header>
  );
}
