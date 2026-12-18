import {
  Eye,
  Flame,
  HelpCircle,
  LogOut,
  Volume2,
  VolumeX,
  Wifi,
  Copy,
  Check,
  ZoomIn,
} from 'lucide-react';
import { useState } from 'react';
import type { RoomState, UserProfile } from '@haxarena/shared';
import type { CameraZoomMode } from '../game/CanvasRenderer';
import { RankBadge } from './RankBadge';

interface GameHUDProps {
  user: UserProfile;
  room: RoomState;
  redScore: number;
  blueScore: number;
  timeRemainingSec: number;
  isOvertime: boolean;
  pingMs: number;
  fps?: number;
  cameraZoom?: CameraZoomMode;
  onCycleZoom?: () => void;
  muted: boolean;
  onToggleMute: () => void;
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
  fps,
  cameraZoom,
  onCycleZoom,
  muted,
  onToggleMute,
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
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0b111e]/95 px-3 sm:px-5 py-2.5 backdrop-blur">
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
        <span
          className="hidden md:inline-block truncate text-xs font-medium"
          style={{ color: user.equippedNameColor || '#94a3b8' }}
        >
          {user.club ? `[${user.club.tag}] ` : ''}
          {user.username}
        </span>
      </div>

      {/* Center: Red / Blue Scoreboard & Countdown Timer */}
      <div className="flex items-center gap-2 sm:gap-3 rounded-xl border border-slate-800 bg-slate-950/90 px-3 sm:px-4 py-1.5 shadow-inner">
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
            <span className="text-sm font-bold font-mono text-slate-100 tabular-nums">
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

        {onCycleZoom && cameraZoom && (
          <button
            type="button"
            onClick={onCycleZoom}
            className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/80 px-2 py-1.5 text-xs font-semibold text-slate-300 hover:border-slate-700 hover:text-white transition"
            title="Kamera Yakınlığı Değiştir"
          >
            <ZoomIn className="h-3.5 w-3.5 text-emerald-400" />
            <span>
              {cameraZoom === 'close' ? 'Yakın' : cameraZoom === 'normal' ? 'Normal' : 'Geniş'}
            </span>
          </button>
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
          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/80 px-2 py-1.5 text-xs font-mono"
          title="Canlı Ping"
        >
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

        <button
          type="button"
          onClick={onToggleMute}
          className="rounded-lg border border-slate-800 bg-slate-900/80 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition"
          title={muted ? 'Sesi Aç' : 'Sesi Kapat'}
          aria-label={muted ? 'Sesi Aç' : 'Sesi Kapat'}
        >
          {muted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4" />}
        </button>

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
