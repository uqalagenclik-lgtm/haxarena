import { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Eye,
  Link2,
  Lock,
  LogOut,
  Map as MapIcon,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Shuffle,
  Star,
  Target,
  Unlock,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  STADIUM_THEMES,
  STADIUMS,
  type RoomChatMessage,
  type RoomPlayerSlot,
  type RoomState,
  type SlotTeam,
  type StadiumSize,
  type StadiumThemeId,
} from '@haxarena/shared';
import type { TypedSocket } from '../services/socket';

interface CustomRoomLobbyProps {
  socket: TypedSocket;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  isPrimaryHost: boolean;
  messages: RoomChatMessage[];
  onSendChat: (text: string) => void;
  onEnterWarmup: () => void;
  onLeaveRoom: () => void;
}

function formatClock(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function CustomRoomLobby({
  socket,
  room,
  localPlayerId,
  isHost,
  isPrimaryHost,
  messages,
  onSendChat,
  onEnterWarmup,
  onLeaveRoom,
}: CustomRoomLobbyProps) {
  const [dragPlayerId, setDragPlayerId] = useState<string | null>(null);
  const [dropHover, setDropHover] = useState<SlotTeam | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [chatText, setChatText] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const redPlayers = room.players.filter((p) => p.team === 'RED');
  const bluePlayers = room.players.filter((p) => p.team === 'BLUE');
  const spectators = room.players.filter((p) => p.team === 'SPECTATOR');
  const hostSlot = room.players.find((p) => p.id === room.hostId) ?? room.players[0];
  const mySlot = room.players.find((p) => p.id === localPlayerId);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const movePlayer = (targetTeam: SlotTeam, targetPlayerId?: string) => {
    if (!isHost && room.teamLocked) return;
    socket.emit('room:switchTeam', { team: targetTeam, targetPlayerId });
  };

  const handleCopyCode = () => {
    void navigator.clipboard?.writeText(room.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1600);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatText('');
  };

  const handleDropOn = (destTeam: SlotTeam) => (e: React.DragEvent) => {
    e.preventDefault();
    setDropHover(null);
    if (!isHost) return;
    const pid = e.dataTransfer.getData('text/plain') || dragPlayerId;
    setDragPlayerId(null);
    if (!pid) return;
    movePlayer(destTeam, pid);
  };

  const handleDragOver = (destTeam: SlotTeam) => (e: React.DragEvent) => {
    if (!isHost) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropHover !== destTeam) setDropHover(destTeam);
  };

  const moveTeamToSpectators = (teamPlayers: RoomPlayerSlot[]) => {
    if (!isHost) return;
    for (const p of teamPlayers) {
      movePlayer('SPECTATOR', p.id);
    }
  };

  const renderPlayerRow = (p: RoomPlayerSlot) => {
    const isMe = p.id === localPlayerId;
    const ping = typeof p.pingMs === 'number' ? p.pingMs : null;
    const pingClass =
      ping === null
        ? 'text-slate-600'
        : ping < 60
          ? 'text-emerald-400'
          : ping < 120
            ? 'text-amber-400'
            : 'text-rose-400';

    return (
      <div
        key={p.id}
        draggable={isHost}
        onDragStart={(e) => {
          if (!isHost) return;
          setDragPlayerId(p.id);
          e.dataTransfer.setData('text/plain', p.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => {
          setDragPlayerId(null);
          setDropHover(null);
        }}
        className={`group flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
          isHost ? 'cursor-grab active:cursor-grabbing' : ''
        } ${
          dragPlayerId === p.id
            ? 'opacity-45 border-amber-400/60 bg-slate-800/90'
            : isMe
              ? 'border-white/15 bg-[#162136]/95'
              : 'border-white/[0.07] bg-[#11192b]/90 hover:border-white/15 hover:bg-[#152036]/95'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[10px] font-black tracking-tighter text-slate-400 shrink-0">
            TR
          </span>
          <span className="font-bold text-slate-100 truncate">
            {p.clubTag ? `[${p.clubTag}] ` : ''}
            {p.username}
          </span>
          {p.isHost && (
            <span className="inline-flex items-center gap-0.5 rounded-md border border-amber-400/35 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-black text-amber-300 shrink-0">
              <Crown className="h-2.5 w-2.5" /> Kurucu
            </span>
          )}
          {!p.isHost && p.isAdmin && (
            <span className="inline-flex items-center gap-0.5 rounded-md border border-cyan-400/35 bg-cyan-400/15 px-1.5 py-0.5 text-[10px] font-black text-cyan-300 shrink-0">
              <Star className="h-2.5 w-2.5 fill-current" /> Admin
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {ping !== null && (
            <span className={`font-mono text-[10px] font-bold mr-0.5 ${pingClass}`} title="Canlı Ping">
              {ping}ms
            </span>
          )}
          {isHost && (
            <div className="flex items-center gap-0.5">
              {p.team !== 'RED' && (
                <button
                  type="button"
                  onClick={() => movePlayer('RED', p.id)}
                  className="rounded-md border border-red-500/35 bg-red-500/15 px-1.5 py-0.5 text-[10px] font-black text-red-300 hover:bg-red-500 hover:text-white transition"
                  title="Kırmızı Takıma Al"
                >
                  K
                </button>
              )}
              {p.team !== 'SPECTATOR' && (
                <button
                  type="button"
                  onClick={() => movePlayer('SPECTATOR', p.id)}
                  className="rounded-md border border-slate-600/60 bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 hover:bg-slate-700 hover:text-white transition"
                  title="İzleyiciye Al"
                >
                  İ
                </button>
              )}
              {p.team !== 'BLUE' && (
                <button
                  type="button"
                  onClick={() => movePlayer('BLUE', p.id)}
                  className="rounded-md border border-blue-500/35 bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-black text-blue-300 hover:bg-blue-500 hover:text-white transition"
                  title="Mavi Takıma Al"
                >
                  M
                </button>
              )}
              {isPrimaryHost && !p.isHost && !p.isBot && (
                <button
                  type="button"
                  onClick={() => socket.emit('room:toggleAdmin', { targetPlayerId: p.id })}
                  className={`rounded-md p-0.5 transition ${
                    p.isAdmin
                      ? 'text-cyan-300 bg-cyan-500/20 hover:bg-cyan-500/30'
                      : 'text-slate-500 hover:text-cyan-300 hover:bg-cyan-500/15'
                  }`}
                  title={p.isAdmin ? 'Admin Yetkisini Al' : 'Yardımcı Kurucu (Admin) Yap'}
                >
                  <Star className={`h-3 w-3 ${p.isAdmin ? 'fill-current' : ''}`} />
                </button>
              )}
              {!p.isHost && (
                <button
                  type="button"
                  onClick={() =>
                    p.isBot
                      ? socket.emit('room:removeBot', { botId: p.id })
                      : socket.emit('room:kickPlayer', { targetPlayerId: p.id })
                  }
                  className="rounded-md p-0.5 text-slate-500 hover:bg-amber-500/20 hover:text-amber-300 transition"
                  title={p.isBot ? 'Botu Kaldır' : 'Odadan At (Kick)'}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              {!p.isHost && !p.isBot && (
                <button
                  type="button"
                  onClick={() => socket.emit('room:banPlayer', { targetPlayerId: p.id })}
                  className="rounded-md p-0.5 text-slate-500 hover:bg-red-500/25 hover:text-red-300 transition"
                  title="Odadan Yasakla (Ban)"
                >
                  <Ban className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const canStart = redPlayers.length > 0 && bluePlayers.length > 0;

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#060c18]/78 backdrop-blur-md p-3 sm:p-5 overflow-y-auto">
      <div
        className="relative w-full max-w-5xl rounded-3xl border border-white/12 bg-gradient-to-b from-[#111a2c]/96 via-[#0d1525]/96 to-[#0a101d]/96 shadow-2xl overflow-hidden"
        style={{
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08), 0 28px 70px rgba(0,0,0,0.75)',
        }}
      >
        {/* TOP BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4">
          <div className="flex flex-wrap items-baseline gap-3 min-w-0">
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white truncate">
              {room.config.name}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-extrabold tracking-wider text-slate-300">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                ODA LOBİSİ
              </span>
              <span className="text-slate-700">|</span>
              <span>
                Kurucu:{' '}
                <strong className="text-slate-200">{hostSlot?.username ?? 'Host'}</strong>
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                <ShieldCheck className="h-3 w-3" /> Alt-Tab Korumalı • 120 Hz
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mySlot && mySlot.team !== 'SPECTATOR' && (
              <button
                type="button"
                onClick={onEnterWarmup}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/12 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400/20 transition"
                title="Sahada Isın (Tab)"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> Isınma
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-emerald-400/40 hover:text-emerald-200 transition"
              title="Oda kodunu kopyala"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" /> Kopyalandı (#{room.code})
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5 text-slate-400" /> Oda Kodu: #{room.code}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/15 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/25 transition"
            >
              <LogOut className="h-3.5 w-3.5" /> Çık
            </button>
          </div>
        </div>

        {/* Sleek Red -> Center -> Blue Divider */}
        <div
          className="h-[1px] w-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(239,68,68,0.15) 0%, rgba(239,68,68,0.65) 35%, rgba(148,163,184,0.2) 55%, rgba(59,130,246,0.5) 100%)',
          }}
        />

        {/* MAIN 3-COLUMN BOARD + LEFT HOST CONTROLS */}
        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row gap-4">
            {/* LEFT HOST CONTROL SIDEBAR */}
            <div className="flex lg:flex-col flex-wrap gap-2 lg:w-36 shrink-0 lg:pt-11">
              <button
                type="button"
                disabled={!isHost}
                onClick={() => socket.emit('room:autoAssign')}
                className="flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-35 disabled:cursor-not-allowed transition"
                title="Bekleyen oyuncuları Kırmızı ve Mavi takımlara dengeli dağıt"
              >
                <Users className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
                <span>Otomatik</span>
              </button>

              <button
                type="button"
                disabled={!isHost}
                onClick={() => socket.emit('room:addBot', { team: 'SPECTATOR' })}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#141f34] px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-amber-400/45 hover:bg-[#1a2742] hover:text-amber-200 disabled:opacity-35 disabled:cursor-not-allowed transition"
                title="Rastgele gerçekçi isimle test botu ekle"
              >
                <UserPlus className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                <span>Bot Ekle</span>
              </button>

              <button
                type="button"
                disabled={!isHost}
                onClick={() => socket.emit('room:shuffleTeams')}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#141f34] px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-white/20 hover:bg-[#1a2742] disabled:opacity-35 disabled:cursor-not-allowed transition"
                title="Tüm oyuncuları rastgele takımlara karıştır"
              >
                <Shuffle className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>Rastgele</span>
              </button>

              <button
                type="button"
                disabled={!isHost}
                onClick={() => socket.emit('room:toggleTeamLock')}
                className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold disabled:opacity-35 disabled:cursor-not-allowed transition ${
                  room.teamLocked
                    ? 'border-amber-400/55 bg-amber-400/15 text-amber-200'
                    : 'border-white/10 bg-[#141f34] text-slate-200 hover:border-white/20 hover:bg-[#1a2742]'
                }`}
                title="Takım değiştirmeyi kilitle / aç"
              >
                {room.teamLocked ? (
                  <Lock className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                ) : (
                  <Unlock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                )}
                <span>{room.teamLocked ? 'Kilitli' : 'Kilitle'}</span>
              </button>

              <button
                type="button"
                disabled={!isHost}
                onClick={() => socket.emit('room:resetTeams')}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#141f34] px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-white/20 hover:bg-[#1a2742] disabled:opacity-35 disabled:cursor-not-allowed transition"
                title="Herkesi orta İzleyiciler alanına al"
              >
                <RotateCcw className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>Sıfırla</span>
              </button>

              {isHost && (room.bannedCount ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => socket.emit('room:clearBans')}
                  className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 transition"
                  title="Odadan yasaklanan herkesin banını kaldır"
                >
                  <Ban className="h-3.5 w-3.5 text-rose-300 shrink-0" />
                  <span>Ban Aç ({room.bannedCount})</span>
                </button>
              )}
            </div>

            {/* 3 TEAM COLUMNS: RED | SPECTATORS | BLUE */}
            <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-4 min-w-0">
              {/* RED COLUMN */}
              <div className="flex flex-col gap-2.5 min-w-0">
                <div className="flex items-center justify-center gap-1.5">
                  <button
                    type="button"
                    disabled={!isHost && room.teamLocked}
                    onClick={() => movePlayer('RED')}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-red-500 to-red-600 px-4 py-1.5 text-xs font-black tracking-wide text-white shadow-lg shadow-red-600/25 hover:brightness-110 disabled:opacity-60 transition"
                    title="Kırmızı Takıma Katıl"
                  >
                    <span className="h-2 w-2 rounded-full bg-white/90" />
                    KIRMIZI ({redPlayers.length}/{room.config.maxPlayersPerTeam})
                  </button>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => moveTeamToSpectators(redPlayers)}
                      className="rounded-lg border border-white/10 bg-slate-900/80 p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 transition"
                      title="Kırmızı takımı İzleyicilere gönder"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div
                  onDragOver={handleDragOver('RED')}
                  onDragLeave={() => setDropHover((h) => (h === 'RED' ? null : h))}
                  onDrop={handleDropOn('RED')}
                  className={`flex-1 min-h-[240px] max-h-[280px] overflow-y-auto rounded-2xl border p-2.5 space-y-2 transition ${
                    dropHover === 'RED'
                      ? 'border-red-400 bg-red-500/15 shadow-inner shadow-red-500/25'
                      : 'border-red-500/25 bg-gradient-to-b from-red-950/35 to-[#0c1220]/90'
                  }`}
                >
                  {redPlayers.length === 0 ? (
                    <div className="h-full min-h-[216px] rounded-xl border border-dashed border-red-400/20 flex flex-col items-center justify-center gap-2 text-center px-3 text-slate-500">
                      <span className="h-7 w-7 rounded-full border-2 border-slate-600/70 bg-slate-800/40" />
                      <span className="text-[11px] font-medium">
                        {isHost
                          ? 'Oyuncuları buraya sürükleyin'
                          : 'Kırmızı takım boş'}
                      </span>
                    </div>
                  ) : (
                    redPlayers.map(renderPlayerRow)
                  )}
                </div>
              </div>

              {/* CENTER: SPECTATORS WAITING AREA */}
              <div className="flex flex-col gap-2.5 min-w-0">
                <div className="flex items-center justify-center">
                  <button
                    type="button"
                    disabled={!isHost && room.teamLocked}
                    onClick={() => movePlayer('SPECTATOR')}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-[#162033] px-4 py-1.5 text-xs font-extrabold text-slate-200 hover:bg-[#1d2a42] disabled:opacity-60 transition"
                    title="İzleyici bekleme alanına geç"
                  >
                    <Eye className="h-3.5 w-3.5 text-slate-400" />
                    İzleyiciler ({spectators.length})
                  </button>
                </div>

                <div
                  onDragOver={handleDragOver('SPECTATOR')}
                  onDragLeave={() => setDropHover((h) => (h === 'SPECTATOR' ? null : h))}
                  onDrop={handleDropOn('SPECTATOR')}
                  className={`flex-1 min-h-[240px] max-h-[280px] overflow-y-auto rounded-2xl border p-2.5 space-y-2 transition ${
                    dropHover === 'SPECTATOR'
                      ? 'border-amber-400/70 bg-amber-500/10'
                      : 'border-white/10 bg-[#0d1525]/95'
                  }`}
                >
                  {spectators.length === 0 ? (
                    <div className="h-full min-h-[216px] flex flex-col items-center justify-center gap-1.5 text-center px-3 text-slate-600 text-[11px]">
                      <Eye className="h-5 w-5 opacity-50" />
                      <span>Bekleyen oyuncu yok</span>
                    </div>
                  ) : (
                    spectators.map(renderPlayerRow)
                  )}
                </div>
              </div>

              {/* BLUE COLUMN */}
              <div className="flex flex-col gap-2.5 min-w-0">
                <div className="flex items-center justify-center gap-1.5">
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => moveTeamToSpectators(bluePlayers)}
                      className="rounded-lg border border-white/10 bg-slate-900/80 p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 transition"
                      title="Mavi takımı İzleyicilere gönder"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!isHost && room.teamLocked}
                    onClick={() => movePlayer('BLUE')}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-blue-500 to-blue-600 px-4 py-1.5 text-xs font-black tracking-wide text-white shadow-lg shadow-blue-600/25 hover:brightness-110 disabled:opacity-60 transition"
                    title="Mavi Takıma Katıl"
                  >
                    <span className="h-2 w-2 rounded-full bg-white/90" />
                    MAVİ ({bluePlayers.length}/{room.config.maxPlayersPerTeam})
                  </button>
                </div>

                <div
                  onDragOver={handleDragOver('BLUE')}
                  onDragLeave={() => setDropHover((h) => (h === 'BLUE' ? null : h))}
                  onDrop={handleDropOn('BLUE')}
                  className={`flex-1 min-h-[240px] max-h-[280px] overflow-y-auto rounded-2xl border p-2.5 space-y-2 transition ${
                    dropHover === 'BLUE'
                      ? 'border-blue-400 bg-blue-500/15 shadow-inner shadow-blue-500/25'
                      : 'border-blue-500/25 bg-gradient-to-b from-blue-950/35 to-[#0c1220]/90'
                  }`}
                >
                  {bluePlayers.length === 0 ? (
                    <div className="h-full min-h-[216px] rounded-xl border border-dashed border-blue-400/20 flex flex-col items-center justify-center gap-2 text-center px-3 text-slate-500">
                      <span className="h-7 w-7 rounded-full border-2 border-slate-600/70 bg-slate-800/40" />
                      <span className="text-[11px] font-medium">
                        {isHost
                          ? 'Oyuncuları buraya sürükleyin'
                          : 'Mavi takım boş'}
                      </span>
                    </div>
                  ) : (
                    bluePlayers.map(renderPlayerRow)
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* BOTTOM 2-COLUMN STRIP: EMBEDDED CHAT (LEFT) + MATCH SETTINGS & START (RIGHT) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
            {/* Embedded Lobby Chat */}
            <div className="lg:col-span-7 flex flex-col rounded-2xl border border-white/10 bg-[#0b1220]/95 overflow-hidden h-[178px]">
              <div className="flex-1 overflow-y-auto px-3.5 py-2.5 space-y-1.5 text-xs">
                {messages.length === 0 ? (
                  <div className="text-slate-500 italic text-[11px]">
                    Oda sohbeti hazır. Oyuncuları takımlara yerleştirip maçı başlatabilirsin.
                  </div>
                ) : (
                  messages.slice(-40).map((m) => (
                    <div key={m.id} className="leading-snug break-words">
                      <span className="font-mono text-[10px] text-slate-500 mr-1.5">
                        {formatClock(m.timestamp)}
                      </span>
                      {m.team === 'SYSTEM' ? (
                        <span className="italic text-amber-300/90">{m.content}</span>
                      ) : (
                        <>
                          <span
                            className={`font-bold mr-1.5 ${
                              m.team === 'RED'
                                ? 'text-red-400'
                                : m.team === 'BLUE'
                                  ? 'text-blue-400'
                                  : 'text-slate-300'
                            }`}
                          >
                            {m.senderName}:
                          </span>
                          <span className="text-slate-200">{m.content}</span>
                        </>
                      )}
                    </div>
                  ))
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={handleChatSubmit}
                className="flex items-center gap-2 border-t border-white/10 bg-[#0e1729] px-3 py-2"
              >
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  maxLength={180}
                  placeholder="Sohbete yaz..."
                  className="flex-1 bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-emerald-500 hover:text-slate-950 transition"
                  aria-label="Gönder"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>

            {/* Right: Match Settings + Big Green Start Button */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-2.5">
              <div className="space-y-2 text-xs">
                {/* Time Limit */}
                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 inline-flex items-center gap-1.5 text-slate-400 font-semibold">
                    <Clock className="h-3.5 w-3.5 text-slate-500" /> Süre limiti
                  </span>
                  <div className="col-span-8 flex items-center gap-2">
                    <select
                      disabled={!isHost}
                      value={Math.max(1, Math.round(room.config.timeLimitSec / 60))}
                      onChange={(e) =>
                        socket.emit('room:updateConfig', {
                          timeLimitSec: Number(e.target.value) * 60,
                        })
                      }
                      className="flex-1 rounded-xl border border-white/10 bg-[#0b1220] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60 focus:border-emerald-400/50 focus:outline-none"
                    >
                      {[1, 2, 3, 4, 5, 7, 10, 15].map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <span className="text-[11px] text-slate-500 w-6">dk</span>
                  </div>
                </div>

                {/* Score Limit */}
                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 inline-flex items-center gap-1.5 text-slate-400 font-semibold">
                    <Target className="h-3.5 w-3.5 text-slate-500" /> Skor limiti
                  </span>
                  <div className="col-span-8 flex items-center gap-2">
                    <select
                      disabled={!isHost}
                      value={room.config.scoreLimit}
                      onChange={(e) =>
                        socket.emit('room:updateConfig', {
                          scoreLimit: Number(e.target.value),
                        })
                      }
                      className="flex-1 rounded-xl border border-white/10 bg-[#0b1220] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60 focus:border-emerald-400/50 focus:outline-none"
                    >
                      <option value={0}>Sınırsız</option>
                      {[1, 2, 3, 5, 7, 10, 15].map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                    <span className="text-[11px] text-slate-500 w-6">gol</span>
                  </div>
                </div>

                {/* Stadium Size & Theme */}
                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 inline-flex items-center gap-1.5 text-slate-400 font-semibold">
                    <MapIcon className="h-3.5 w-3.5 text-slate-500" /> Stadyum
                  </span>
                  <div className="col-span-8 grid grid-cols-2 gap-1.5">
                    <select
                      disabled={!isHost}
                      value={room.config.stadiumSize}
                      onChange={(e) => {
                        const sz = e.target.value as StadiumSize;
                        const maxP: 1 | 2 | 3 | 5 =
                          sz === 'small' ? 1 : sz === 'classic' ? 2 : sz === 'big' ? 3 : 5;
                        socket.emit('room:updateConfig', {
                          stadiumSize: sz,
                          maxPlayersPerTeam: maxP,
                        });
                      }}
                      className="rounded-xl border border-white/10 bg-[#0b1220] px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-60 focus:border-emerald-400/50 focus:outline-none"
                    >
                      {(Object.keys(STADIUMS) as StadiumSize[]).map((sz) => (
                        <option key={sz} value={sz}>
                          {STADIUMS[sz].label}
                        </option>
                      ))}
                    </select>

                    <select
                      disabled={!isHost}
                      value={room.config.stadiumTheme || 'street_cage'}
                      onChange={(e) =>
                        socket.emit('room:updateConfig', {
                          stadiumTheme: e.target.value as StadiumThemeId,
                        })
                      }
                      className="rounded-xl border border-white/10 bg-[#0b1220] px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-60 focus:border-emerald-400/50 focus:outline-none"
                    >
                      {(Object.keys(STADIUM_THEMES) as StadiumThemeId[]).map((th) => (
                        <option key={th} value={th}>
                          {STADIUM_THEMES[th].name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Big Emerald Start Button */}
              {isHost ? (
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={() => socket.emit('room:startMatch')}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-green-400 py-3 text-sm font-black tracking-wide text-slate-950 shadow-xl shadow-emerald-500/25 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <Zap className="h-4 w-4 fill-current" />
                  {canStart
                    ? 'Oyunu Başlat'
                    : 'Başlatmak için her iki takıma oyuncu al'}
                </button>
              ) : (
                <div className="w-full rounded-xl border border-white/10 bg-slate-900/80 py-3 text-center text-xs font-bold text-slate-400">
                  Oda kurucusunun maçı başlatması bekleniyor...
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
