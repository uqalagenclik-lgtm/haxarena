import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Crown,
  UserX,
  Trophy,
  RotateCcw,
  ArrowLeft,
  Shield,
  Copy,
  Check,
  Sparkles,
  Swords,
  Users,
  Eye,
  Plus,
  Bot,
  Loader2,
} from 'lucide-react';
import {
  getRankStep,
  getRankTier,
  PICK_PHASE_DURATION_SEC,
  PUBLIC_SKILL_TIERS,
  STADIUM_THEMES,
  STADIUMS,
  type GameSnapshot,
  type MatchEndSummary,
  type RoomChatMessage,
  type RoomPlayerSlot,
  type RoomState,
  type SlotTeam,
  type StadiumSize,
  type StadiumThemeId,
  type UserProfile,
} from '@haxarena/shared';
import type { TypedSocket } from '../services/socket';
import { GameHUD } from '../components/GameHUD';
import { GameCanvas } from '../game/GameCanvas';
import type { CameraZoomMode } from '../game/CanvasRenderer';
import { RoomChatBox } from '../components/RoomChatBox';
import { CustomRoomLobby } from '../components/CustomRoomLobby';
import { LeagueCrest } from '../components/LeagueCrest';
import { ChampionCupBadge } from '../components/ChampionCupBadge';
import { soundEngine } from '../audio/SoundEngine';
import { P2PTransport, type P2PConnectionStatus } from '../p2p/P2PTransport';

interface MatchViewProps {
  socket: TypedSocket;
  user: UserProfile;
  localPlayerId: string;
  room: RoomState;
  pingMs: number;
  onOpenHowToPlay: () => void;
  onLeaveRoom: () => void;
}

export function MatchView({
  socket,
  user,
  localPlayerId,
  room,
  pingMs,
  onOpenHowToPlay,
  onLeaveRoom,
}: MatchViewProps) {
  const [liveScore, setLiveScore] = useState({
    red: room.redScore,
    blue: room.blueScore,
    time: room.timeRemainingSec,
    overtime: room.isOvertime,
  });
  const [messages, setMessages] = useState<RoomChatMessage[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatFocusTrigger, setChatFocusTrigger] = useState(0);
  const [matchSummary, setMatchSummary] = useState<MatchEndSummary | null>(null);
  const [fps, setFps] = useState<number>(60);
  const [cameraZoom, setCameraZoom] = useState<CameraZoomMode>(() => {
    try {
      const saved = localStorage.getItem('haxarena_zoom');
      if (saved === '1' || saved === '2' || saved === '3' || saved === '4') return saved;
    } catch {
      // ignore storage errors
    }
    return '2';
  });
  const handleSelectZoom = useCallback((lvl: CameraZoomMode) => {
    setCameraZoom(lvl);
    try {
      localStorage.setItem('haxarena_zoom', lvl);
    } catch {
      // ignore storage errors
    }
  }, []);
  const [shakeEnabled, setShakeEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('haxarena_shake') !== '0';
    } catch {
      return true;
    }
  });
  const [warmupMode, setWarmupMode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [pickSecLeft, setPickSecLeft] = useState<number>(PICK_PHASE_DURATION_SEC);

  // True WebRTC P2P Host & Peer Transport (active for Custom P2P rooms)
  const [p2pStatus, setP2pStatus] = useState<P2PConnectionStatus | null>(null);
  const [p2pPingMs, setP2pPingMs] = useState<number | null>(null);
  const p2pTransportRef = useRef<P2PTransport | null>(null);
  const p2pSnapListenersRef = useRef<Set<(snap: GameSnapshot) => void>>(new Set());

  const subscribeP2PSnapshot = useCallback((cb: (snap: GameSnapshot) => void) => {
    p2pSnapListenersRef.current.add(cb);
    return () => {
      p2pSnapListenersRef.current.delete(cb);
    };
  }, []);

  const handleP2PInput = useCallback((input: Parameters<P2PTransport['sendInput']>[0]) => {
    p2pTransportRef.current?.sendInput(input);
  }, []);

  useEffect(() => {
    if (!room.isP2PHosted) {
      setP2pStatus(null);
      setP2pPingMs(null);
      return;
    }

    const transport = new P2PTransport(socket, localPlayerId, {
      onSnapshot: (snap) => {
        for (const fn of p2pSnapListenersRef.current) {
          fn(snap);
        }
        setLiveScore((prev) => {
          if (
            prev.red === snap.redScore &&
            prev.blue === snap.blueScore &&
            prev.time === snap.timeRemainingSec &&
            prev.overtime === snap.isOvertime
          ) {
            return prev;
          }
          return {
            red: snap.redScore,
            blue: snap.blueScore,
            time: snap.timeRemainingSec,
            overtime: snap.isOvertime,
          };
        });
      },
      onSound: (sound) => {
        soundEngine.play(sound);
      },
      onStatusChange: (status, ms) => {
        setP2pStatus(status);
        if (ms !== null) setP2pPingMs(ms);
      },
    });
    p2pTransportRef.current = transport;
    return () => {
      transport.destroy();
      p2pTransportRef.current = null;
    };
  }, [socket, room.id, room.isP2PHosted, localPlayerId]);

  useEffect(() => {
    if (room.isP2PHosted && p2pTransportRef.current) {
      p2pTransportRef.current.syncRoom(room);
    }
  }, [room]);

  // Live 1s ticking countdown during 30s Captain Pick Phase
  useEffect(() => {
    if (!room.pickPhase) return;
    const update = () => {
      const left = Math.max(0, Math.ceil((room.pickPhase!.deadlineTimestamp - Date.now()) / 1000));
      setPickSecLeft(left);
    };
    update();
    const id = window.setInterval(update, 300);
    return () => window.clearInterval(id);
  }, [room.pickPhase?.deadlineTimestamp, Boolean(room.pickPhase)]);

  useEffect(() => {
    setLiveScore({
      red: room.redScore,
      blue: room.blueScore,
      time: room.timeRemainingSec,
      overtime: room.isOvertime,
    });
    if (room.phase === 'KICKOFF' || room.phase === 'PLAYING') {
      setMatchSummary(null);
      setWarmupMode(false);
    }
  }, [room.id, room.phase, room.redScore, room.blueScore, room.timeRemainingSec, room.isOvertime]);

  // Tab key toggles between VS Lobby and live pitch Warmup during WAITING phase
  useEffect(() => {
    if (room.phase !== 'WAITING' || matchSummary) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Tab') {
        e.preventDefault();
        setWarmupMode((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [room.phase, matchSummary]);

  // Pro Host hotkey: Press 'P' during active Custom/CvC match to Pause/Resume instantly!
  useEffect(() => {
    const canPause =
      (room.hostId === localPlayerId ||
        Boolean(room.players.find((p) => p.id === localPlayerId)?.isAdmin)) &&
      (room.config.mode === 'CUSTOM' || room.config.mode === 'CVC') &&
      (room.phase === 'KICKOFF' ||
        room.phase === 'PLAYING' ||
        room.phase === 'GOAL_SCORED' ||
        room.phase === 'OVERTIME');
    if (!canPause) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyP' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        socket.emit('room:togglePause');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [socket, room.hostId, room.players, room.config.mode, room.phase, localPlayerId]);

  useEffect(() => {
    const onSnapshot = (snap: GameSnapshot) => {
      setLiveScore((prev) => {
        if (
          prev.red === snap.redScore &&
          prev.blue === snap.blueScore &&
          prev.time === snap.timeRemainingSec &&
          prev.overtime === snap.isOvertime
        ) {
          return prev;
        }
        return {
          red: snap.redScore,
          blue: snap.blueScore,
          time: snap.timeRemainingSec,
          overtime: snap.isOvertime,
        };
      });
    };
    const onSound = (sound: Parameters<typeof soundEngine.play>[0]) => {
      soundEngine.play(sound);
    };
    const onChat = (msg: RoomChatMessage) => {
      setMessages((prev) => [...prev.slice(-80), msg]);
    };
    const onEnded = (summary: MatchEndSummary) => {
      setMatchSummary(summary);
    };

    socket.on('game:snapshot', onSnapshot);
    socket.on('game:sound', onSound);
    socket.on('chat:message', onChat);
    socket.on('game:ended', onEnded);

    return () => {
      socket.off('game:snapshot', onSnapshot);
      socket.off('game:sound', onSound);
      socket.off('chat:message', onChat);
      socket.off('game:ended', onEnded);
    };
  }, [socket]);

  // Live stadium crowd atmosphere while inside a match room
  useEffect(() => {
    soundEngine.startAmbience(room.config.stadiumTheme || 'street_cage');
    return () => {
      soundEngine.stopAmbience();
    };
  }, [room.config.stadiumTheme]);

  const handleToggleShake = () => {
    setShakeEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('haxarena_shake', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleOpenChatHotkey = useCallback(() => {
    setChatOpen(true);
    setChatFocusTrigger((n) => n + 1);
  }, []);

  const handleSendChat = (text: string) => {
    socket.emit('chat:send', text);
  };

  const mySlot = room.players.find((p) => p.id === localPlayerId);
  const isPrimaryHost = room.hostId === localPlayerId;
  const isHost = isPrimaryHost || Boolean(mySlot?.isAdmin);
  const isRanked =
    room.config.mode === 'RANKED_3V3' ||
    room.config.mode === 'RANKED_5V5' ||
    room.config.mode === 'RANKED_1V1' ||
    room.config.mode === 'RANKED_2V2';
  const isPlaying = room.phase !== 'WAITING' && room.phase !== 'FINISHED';
  const isWarmingUp = room.phase === 'WAITING' && warmupMode && !matchSummary;
  const canControl = Boolean(mySlot && mySlot.team !== 'SPECTATOR' && (isPlaying || isWarmingUp));

  const redPlayers = room.players.filter((p) => p.team === 'RED');
  const bluePlayers = room.players.filter((p) => p.team === 'BLUE');
  const spectators = room.players.filter((p) => p.team === 'SPECTATOR');

  const switchTeam = (team: SlotTeam, targetPlayerId?: string) => {
    socket.emit('room:switchTeam', { team, targetPlayerId });
  };

  const handleCopyRoomCode = () => {
    void navigator.clipboard?.writeText(room.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const renderRosterRow = (p: RoomPlayerSlot, teamAccent: 'RED' | 'BLUE') => {
    const tier = getRankTier(p.mmr);
    const isMe = p.id === localPlayerId;
    return (
      <div
        key={p.id}
        className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 transition ${
          isMe
            ? teamAccent === 'RED'
              ? 'border-red-400/50 bg-red-500/15'
              : 'border-blue-400/50 bg-blue-500/15'
            : 'border-slate-800/90 bg-slate-950/75'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-black text-white shrink-0 shadow"
            style={{
              backgroundColor: teamAccent === 'RED' ? '#dc2626' : '#2563eb',
              borderColor: p.avatarColor,
            }}
          >
            {p.jerseyNumber}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {p.clubTag && (
                <span className="rounded bg-slate-800 border border-slate-700 px-1.5 py-0.2 font-mono text-[10px] font-bold text-emerald-300 shrink-0">
                  [{p.clubTag}]
                </span>
              )}
              <span className="text-xs font-bold text-white truncate">{p.username}</span>
              {p.isHost && <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
              <ChampionCupBadge streak={p.championStreak} />
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
              {!p.isGuest && !p.isBot && (
                <span className="inline-flex items-center gap-1">
                  <LeagueCrest leagueId={tier.id} size="xs" />
                  <span>{tier.name}</span>
                </span>
              )}
              {p.isGuest && <span>Misafir</span>}
              {isMe && <span className="text-amber-300 font-bold">• Sen</span>}
            </div>
          </div>
        </div>

        {isHost && p.id !== localPlayerId && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => switchTeam('SPECTATOR', p.id)}
              className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-300 hover:text-white"
            >
              İzleyici
            </button>
            <button
              type="button"
              onClick={() => socket.emit('room:kickPlayer', { targetPlayerId: p.id })}
              className="rounded-lg p-1 text-red-400 hover:bg-red-500/15 hover:text-red-300"
              title="Odadan At"
            >
              <UserX className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-screen flex-col bg-[#090d16] overflow-hidden select-none">
      <GameHUD
        user={user}
        room={room}
        redScore={liveScore.red}
        blueScore={liveScore.blue}
        timeRemainingSec={liveScore.time}
        isOvertime={liveScore.overtime}
        pingMs={room.isP2PHosted && p2pPingMs !== null ? p2pPingMs : pingMs}
        p2pStatus={room.isP2PHosted ? p2pStatus : null}
        fps={fps}
        cameraZoom={cameraZoom}
        onSelectZoom={handleSelectZoom}
        shakeEnabled={shakeEnabled}
        onToggleShake={handleToggleShake}
        onOpenHowToPlay={onOpenHowToPlay}
        onLeaveRoom={onLeaveRoom}
      />

      {/* Full-Bleed Edge-to-Edge Arena Area */}
      <main className="relative flex-1 flex items-center justify-center overflow-hidden">
        <div className="relative w-full h-full">
          <GameCanvas
            socket={socket}
            stadiumSize={room.config.stadiumSize}
            stadiumTheme={room.config.stadiumTheme || 'street_cage'}
            localPlayerId={localPlayerId}
            cameraZoom={cameraZoom}
            onSelectZoom={handleSelectZoom}
            shakeEnabled={shakeEnabled}
            redClub={room.config.redClub}
            blueClub={room.config.blueClub}
            canControl={canControl}
            onOpenChatHotkey={handleOpenChatHotkey}
            onFpsUpdate={setFps}
            pingMs={room.isP2PHosted && p2pPingMs !== null ? p2pPingMs : pingMs}
            subscribeP2PSnapshot={room.isP2PHosted ? subscribeP2PSnapshot : undefined}
            onP2PInput={room.isP2PHosted ? handleP2PInput : undefined}
          />

          {/* Pro Host In-Match Floating Control Bar (Pause [P], Restart, Return to Lobby) */}
          {isHost && !isRanked && isPlaying && (
            <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/85 p-1 backdrop-blur-md shadow-xl">
              {(room.config.mode === 'CUSTOM' || room.config.mode === 'CVC') && (
                <>
                  <button
                    type="button"
                    onClick={() => socket.emit('room:togglePause')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                      room.paused
                        ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        : 'bg-slate-800/90 text-amber-200 hover:bg-slate-700'
                    }`}
                    title="Maçı Duraklat / Devam Ettir (P veya !p)"
                  >
                    {room.paused ? (
                      <>
                        <Play className="h-3 w-3 fill-current" /> Devam
                      </>
                    ) : (
                      <>
                        <Pause className="h-3 w-3" /> Duraklat (P)
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => socket.emit('room:restartMatch')}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800/90 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-slate-700 transition"
                    title="Maçı Sıfırla ve Yeniden Başlat (!rr)"
                  >
                    <RotateCcw className="h-3 w-3" /> Sıfırla
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => socket.emit('room:stopMatch')}
                className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 border border-red-500/30 px-2.5 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/25 transition"
                title="Maçı Durdur ve Lobiye Dön"
              >
                <Square className="h-3 w-3 fill-current" /> Lobi
              </button>
            </div>
          )}

          {/* Live Pause Overlay */}
          {room.paused && isPlaying && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] pointer-events-none">
              <div className="pointer-events-auto rounded-2xl border border-amber-400/45 bg-[#0c1322]/95 px-7 py-5 text-center shadow-2xl space-y-3">
                <div className="inline-flex items-center gap-2 text-amber-300 font-black tracking-wider text-base">
                  <Pause className="h-5 w-5" /> MAÇ DURAKLATILDI
                </div>
                <p className="text-xs text-slate-300">
                  {room.pausedBy
                    ? `${room.pausedBy} tarafından duraklatıldı.`
                    : 'Oda kurucusu maçı duraklattı.'}
                </p>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => socket.emit('room:togglePause')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 transition shadow-lg shadow-emerald-500/25"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" /> Devam Ettir (P)
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Floating Top Warmup Bar while dribbling freely on the pitch */}
          {isWarmingUp && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-amber-400/35 bg-[#0b1220]/90 px-4 py-2 backdrop-blur-md shadow-2xl">
              <span className="inline-flex items-center gap-1.5 text-xs font-black tracking-wide text-amber-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                ISINMA SAHASI
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-xs text-slate-300">
                {room.config.autoPlay
                  ? `Rakip bekleniyor (${redPlayers.length + bluePlayers.length}/${room.config.maxPlayersPerTeam * 2})`
                  : `Lobi bekleniyor (${redPlayers.length}v${bluePlayers.length})`}
              </span>
              <button
                type="button"
                onClick={() => setWarmupMode(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-800/90 px-3 py-1 text-xs font-bold text-white hover:bg-slate-700 transition"
              >
                <Users className="h-3.5 w-3.5 text-amber-400" /> Kadro / Lobi (Tab)
              </button>
              <button
                type="button"
                onClick={handleCopyRoomCode}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-xs font-mono font-bold text-emerald-300 hover:bg-emerald-500/20 transition"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                #{room.code}
              </button>
              {isHost && redPlayers.length > 0 && bluePlayers.length > 0 && (
                <button
                  type="button"
                  onClick={() => socket.emit('room:startMatch')}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1 text-xs font-black text-slate-950 hover:bg-emerald-400 transition"
                >
                  <Play className="h-3 w-3 fill-current" /> Başlat
                </button>
              )}
            </div>
          )}

          {/* Dedicated Drag-and-Drop Custom Room Lobby (Host controls, Center Spectators, Bot Add & Live Chat) */}
          {room.phase === 'WAITING' &&
            !matchSummary &&
            !warmupMode &&
            room.config.mode === 'CUSTOM' &&
            !room.config.autoPlay && (
              <CustomRoomLobby
                socket={socket}
                room={room}
                localPlayerId={localPlayerId}
                isHost={isHost}
                isPrimaryHost={isPrimaryHost}
                messages={messages}
                onSendChat={handleSendChat}
                onEnterWarmup={() => setWarmupMode(true)}
                onLeaveRoom={onLeaveRoom}
              />
            )}

          {/* Esports "KIRMIZI VS MAVİ" Pre-Match Lobby Overlay (CvC / Auto-Play / Tournament / Ranked) */}
          {room.phase === 'WAITING' &&
            !matchSummary &&
            !warmupMode &&
            !(room.config.mode === 'CUSTOM' && !room.config.autoPlay) && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#060a12]/72 backdrop-blur-sm p-4 overflow-y-auto">
              <div className="relative w-full max-w-4xl overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-b from-[#10182a]/95 via-[#0c1322]/95 to-[#090e1a]/95 shadow-2xl">
                {/* Red -> Gold -> Blue top metallic hairline */}
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
                  style={{
                    background:
                      'linear-gradient(90deg, #ef4444 0%, #facc15 50%, #3b82f6 100%)',
                  }}
                />

                <div className="p-5 sm:p-6 space-y-5">
                  {/* Top Arena Header */}
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        {room.config.skillTier && PUBLIC_SKILL_TIERS[room.config.skillTier] && (
                          <span
                            className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-black tracking-wider"
                            style={{
                              backgroundColor: `${PUBLIC_SKILL_TIERS[room.config.skillTier].color}22`,
                              borderColor: `${PUBLIC_SKILL_TIERS[room.config.skillTier].color}66`,
                              color: PUBLIC_SKILL_TIERS[room.config.skillTier].color,
                            }}
                          >
                            {room.config.skillTier === 'OPEN' ? (
                              <Swords className="h-3 w-3 shrink-0" />
                            ) : (
                              <span
                                className="h-1.5 w-1.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor: PUBLIC_SKILL_TIERS[room.config.skillTier].color,
                                }}
                              />
                            )}{' '}
                            {PUBLIC_SKILL_TIERS[room.config.skillTier].label} •{' '}
                            {PUBLIC_SKILL_TIERS[room.config.skillTier].rangeLabel}
                          </span>
                        )}
                        {room.config.isOfficial && !room.config.skillTier && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-black tracking-wider text-amber-300">
                            <Sparkles className="h-2.5 w-2.5" /> RESMİ PUBLİC
                          </span>
                        )}
                        {room.config.autoPlay && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            OTO-MAÇ & SIRA
                          </span>
                        )}
                        {room.config.fillWithBots && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-cyan-400/35 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                            <Bot className="h-2.5 w-2.5" /> BOT DOLDURMA
                          </span>
                        )}
                        {room.config.mode === 'CVC' && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 text-[10px] font-black text-amber-300">
                            <Shield className="h-3 w-3" /> KULÜP MAÇI
                          </span>
                        )}
                      </div>
                      <h2 className="text-2xl font-black tracking-tight text-white">
                        {room.config.name}
                      </h2>
                      <p className="text-xs text-slate-400 mt-1">
                        {room.config.maxPlayersPerTeam}v{room.config.maxPlayersPerTeam} •{' '}
                        {STADIUMS[room.config.stadiumSize].label} •{' '}
                        <span className="text-slate-300">
                          {STADIUM_THEMES[room.config.stadiumTheme]?.name || 'Klasik'}
                        </span>{' '}
                        • {room.config.scoreLimit || 'Sınırsız'} Gol •{' '}
                        {Math.floor(room.config.timeLimitSec / 60)} dk
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyRoomCode}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs font-mono font-bold text-emerald-300 hover:border-emerald-500/50 transition"
                        title="Oda kodunu kopyala"
                      >
                        {copiedCode ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> Kopyalandı
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" /> #{room.code}
                          </>
                        )}
                      </button>

                      {mySlot && mySlot.team !== 'SPECTATOR' && (
                        <button
                          type="button"
                          onClick={() => setWarmupMode(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2 text-xs font-black text-slate-950 hover:brightness-110 transition shadow-lg shadow-amber-400/20"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" /> Sahada Isın
                        </button>
                      )}

                      {isHost && (
                        <button
                          type="button"
                          onClick={() => socket.emit('room:startMatch')}
                          disabled={redPlayers.length === 0 || bluePlayers.length === 0}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-lg shadow-emerald-500/20"
                        >
                          <Play className="h-4 w-4 fill-current" /> Maçı Başlat
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Live Matchmaking / Waiting Status Banner */}
                  {room.config.autoPlay && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.07] px-4 py-2.5 text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-amber-200">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                        Rakip bekleniyor — 2. oyuncu katıldığında maç otomatik başlayacak.
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Beklerken <strong className="text-white">Sahada Isın</strong> ile top oynayabilirsin!
                      </span>
                    </div>
                  )}

                  {/* KIRMIZI VS MAVİ Confrontation Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-stretch">
                    {/* RED TEAM CARD */}
                    <div className="relative overflow-hidden rounded-2xl border border-red-500/35 bg-gradient-to-b from-red-950/35 to-slate-950/70 p-4 flex flex-col">
                      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-red-500 to-transparent" />
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <span className="h-3 w-3 rounded-full bg-red-500 shadow-[0_0_8px_#ef4444]" />
                          <span className="text-sm font-black tracking-wide text-red-400">
                            {room.config.redClub
                              ? `[${room.config.redClub.tag}] ${room.config.redClub.name}`
                              : 'KIRMIZI TAKIM'}
                          </span>
                          <span className="font-mono text-xs text-slate-400">
                            ({redPlayers.length}/{room.config.maxPlayersPerTeam})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => switchTeam('RED')}
                          disabled={
                            mySlot?.team === 'RED' ||
                            redPlayers.length >= room.config.maxPlayersPerTeam
                          }
                          className="rounded-lg bg-red-500/20 border border-red-500/45 px-3 py-1 text-xs font-bold text-red-300 hover:bg-red-500/35 disabled:opacity-35 transition"
                        >
                          Katıl
                        </button>
                      </div>

                      <div className="space-y-2 flex-1">
                        {redPlayers.map((p) => renderRosterRow(p, 'RED'))}
                        {Array.from({
                          length: Math.max(0, room.config.maxPlayersPerTeam - redPlayers.length),
                        }).map((_, idx) => (
                          <button
                            key={`red_empty_${idx}`}
                            type="button"
                            disabled={mySlot?.team === 'RED'}
                            onClick={() => switchTeam('RED')}
                            className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-red-500/20 bg-slate-950/30 py-3 text-xs font-semibold text-slate-500 hover:border-red-500/45 hover:text-red-300 disabled:hover:border-red-500/20 disabled:hover:text-slate-500 transition"
                          >
                            <Plus className="h-3.5 w-3.5 opacity-60" /> Boş Slot
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* CENTER VS CREST */}
                    <div className="flex items-center justify-center py-1">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-gradient-to-br from-red-500/25 via-slate-950 to-blue-500/25 text-sm font-black tracking-widest text-white shadow-xl">
                        VS
                      </div>
                    </div>

                    {/* BLUE TEAM CARD */}
                    <div className="relative overflow-hidden rounded-2xl border border-blue-500/35 bg-gradient-to-b from-blue-950/35 to-slate-950/70 p-4 flex flex-col">
                      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-blue-500 to-transparent" />
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <span className="h-3 w-3 rounded-full bg-blue-500 shadow-[0_0_8px_#3b82f6]" />
                          <span className="text-sm font-black tracking-wide text-blue-400">
                            {room.config.blueClub
                              ? `[${room.config.blueClub.tag}] ${room.config.blueClub.name}`
                              : 'MAVİ TAKIM'}
                          </span>
                          <span className="font-mono text-xs text-slate-400">
                            ({bluePlayers.length}/{room.config.maxPlayersPerTeam})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => switchTeam('BLUE')}
                          disabled={
                            mySlot?.team === 'BLUE' ||
                            bluePlayers.length >= room.config.maxPlayersPerTeam
                          }
                          className="rounded-lg bg-blue-500/20 border border-blue-500/45 px-3 py-1 text-xs font-bold text-blue-300 hover:bg-blue-500/35 disabled:opacity-35 transition"
                        >
                          Katıl
                        </button>
                      </div>

                      <div className="space-y-2 flex-1">
                        {bluePlayers.map((p) => renderRosterRow(p, 'BLUE'))}
                        {Array.from({
                          length: Math.max(0, room.config.maxPlayersPerTeam - bluePlayers.length),
                        }).map((_, idx) => (
                          <button
                            key={`blue_empty_${idx}`}
                            type="button"
                            disabled={mySlot?.team === 'BLUE'}
                            onClick={() => switchTeam('BLUE')}
                            className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-blue-500/20 bg-slate-950/30 py-3 text-xs font-semibold text-slate-500 hover:border-blue-500/45 hover:text-blue-300 disabled:hover:border-blue-500/20 disabled:hover:text-slate-500 transition"
                          >
                            <Plus className="h-3.5 w-3.5 opacity-60" /> Boş Slot
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Compact Bottom Spectators / Queue Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-950/60 px-4 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-300 shrink-0">
                        <Eye className="h-3.5 w-3.5 text-slate-400" />
                        {room.config.autoPlay ? 'İzleyici & Sıra' : 'İzleyiciler'} ({spectators.length})
                      </span>
                      {spectators.length === 0 ? (
                        <span className="text-slate-500">Bekleyen yok</span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {spectators.map((p) => (
                            <span
                              key={p.id}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200"
                            >
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: p.avatarColor }}
                              />
                              {p.clubTag ? `[${p.clubTag}] ` : ''}
                              {p.username}
                              {isHost && p.id !== localPlayerId && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    socket.emit('room:kickPlayer', { targetPlayerId: p.id })
                                  }
                                  className="text-red-400 hover:text-red-300 ml-0.5"
                                  title="Odadan At"
                                >
                                  <UserX className="h-3 w-3" />
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => switchTeam('SPECTATOR')}
                      disabled={mySlot?.team === 'SPECTATOR'}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-bold text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-35 transition"
                    >
                      İzleyiciye Geç
                    </button>
                  </div>

                  {/* Host Match Settings Bar */}
                  {isHost && (
                    <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
                      <span className="font-bold text-slate-400">Oda Ayarları:</span>
                      <select
                        value={room.config.stadiumSize}
                        onChange={(e) =>
                          socket.emit('room:updateConfig', {
                            stadiumSize: e.target.value as StadiumSize,
                          })
                        }
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-200"
                      >
                        <option value="small">Saha: Küçük</option>
                        <option value="classic">Saha: Klasik</option>
                        <option value="big">Saha: Büyük (3v3)</option>
                        <option value="stadium">Saha: Stadyum (5v5)</option>
                      </select>

                      <select
                        value={room.config.stadiumTheme || 'street_cage'}
                        onChange={(e) =>
                          socket.emit('room:updateConfig', {
                            stadiumTheme: e.target.value as StadiumThemeId,
                          })
                        }
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-200"
                      >
                        {(Object.keys(STADIUM_THEMES) as StadiumThemeId[]).map((tid) => (
                          <option key={tid} value={tid}>
                            Tema: {STADIUM_THEMES[tid].name}
                          </option>
                        ))}
                      </select>

                      <select
                        value={room.config.scoreLimit}
                        onChange={(e) =>
                          socket.emit('room:updateConfig', {
                            scoreLimit: Number(e.target.value),
                          })
                        }
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-200"
                      >
                        <option value={3}>Skor Limiti: 3</option>
                        <option value={5}>Skor Limiti: 5</option>
                        <option value={7}>Skor Limiti: 7</option>
                        <option value={0}>Skor Limiti: Sınırsız</option>
                      </select>

                      <select
                        value={room.config.timeLimitSec}
                        onChange={(e) =>
                          socket.emit('room:updateConfig', {
                            timeLimitSec: Number(e.target.value),
                          })
                        }
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-200"
                      >
                        <option value={120}>Süre: 2 dk</option>
                        <option value={180}>Süre: 3 dk</option>
                        <option value={300}>Süre: 5 dk</option>
                        <option value={420}>Süre: 7 dk</option>
                      </select>

                      <select
                        value={room.config.maxPlayersPerTeam}
                        onChange={(e) =>
                          socket.emit('room:updateConfig', {
                            maxPlayersPerTeam: Number(e.target.value) as 1 | 2 | 3 | 5,
                          })
                        }
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-slate-200"
                      >
                        <option value={1}>Format: 1v1</option>
                        <option value={2}>Format: 2v2</option>
                        <option value={3}>Format: 3v3</option>
                        <option value={5}>Format: 5v5</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 30-Second Captain Pick Phase Overlay (Winner Stays Draft!) */}
          {room.pickPhase && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/82 backdrop-blur-sm p-4 overflow-y-auto">
              <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-amber-400/40 bg-gradient-to-b from-[#121a2f] to-[#0a101d] p-6 shadow-2xl space-y-5">
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
                  style={{
                    background:
                      room.pickPhase.pickingTeam === 'RED'
                        ? 'linear-gradient(90deg, transparent, #ef4444, #facc15, transparent)'
                        : 'linear-gradient(90deg, transparent, #3b82f6, #facc15, transparent)',
                  }}
                />

                {/* Pick Header & Live Countdown */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-0.5 text-[11px] font-black tracking-wider text-amber-300 mb-1.5">
                      <Sparkles className="h-3 w-3" /> KAZANAN SAHADA • OYUNCU SEÇİMİ
                    </div>
                    <h2 className="text-xl font-black text-white">
                      {room.pickPhase.captainId === localPlayerId
                        ? `Sıra Sende! Takımına ${room.pickPhase.picksRemaining} Oyuncu Seç`
                        : `${room.pickPhase.captainName} Oyuncu Seçiyor (${room.pickPhase.picksRemaining} kaldı)`}
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Süre dolarsa az önceki maçın en yüksek puanlı oyuncusu otomatik seçilir.
                    </p>
                  </div>

                  <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-400/40 bg-slate-950/90 px-4 py-2 min-w-[78px]">
                    <span className="text-2xl font-black font-mono text-amber-300 leading-none">
                      {pickSecLeft}s
                    </span>
                    <span className="text-[10px] font-bold uppercase text-slate-500 mt-0.5">
                      Kalan
                    </span>
                  </div>
                </div>

                {/* Animated Countdown Progress Bar */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950 border border-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(0, (pickSecLeft / PICK_PHASE_DURATION_SEC) * 100))}%`,
                    }}
                  />
                </div>

                {/* Candidate Cards (Losers sorted by previous match points) */}
                <div className="space-y-2.5">
                  {room.pickPhase.candidates.map((c, idx) => {
                    const isCaptain = room.pickPhase!.captainId === localPlayerId;
                    const step =
                      typeof c.rankIndex === 'number' ? getRankStep(c.rankIndex) : null;
                    const leagueId = step ? step.league.id : getRankTier(c.mmr).id;
                    const rankLabel = step ? step.label : getRankTier(c.mmr).name;

                    return (
                      <div
                        key={c.id}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition ${
                          idx === 0
                            ? 'border-amber-400/45 bg-amber-400/[0.06]'
                            : 'border-slate-800 bg-slate-950/75'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="flex h-10 w-10 items-center justify-center rounded-full border-2 text-sm font-black text-white bg-slate-900 shrink-0"
                            style={{ borderColor: c.avatarColor }}
                          >
                            {c.jerseyNumber}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {c.clubTag && (
                                <span className="rounded bg-slate-800 border border-slate-700 px-1.5 py-0.2 font-mono text-[10px] font-bold text-emerald-300">
                                  [{c.clubTag}]
                                </span>
                              )}
                              <span className="text-sm font-black text-white truncate">
                                {c.username}
                              </span>
                              {idx === 0 && (
                                <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                                  ⭐ EN İYİ PUAN
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400 font-mono">
                              <span className="inline-flex items-center gap-1 text-slate-300 font-sans">
                                <LeagueCrest leagueId={leagueId} size="xs" /> {rankLabel}
                              </span>
                              <span>•</span>
                              <span>{c.goals}G</span>
                              <span>{c.assists}A</span>
                              <span className="text-cyan-300">{c.saves}K</span>
                              <span className="text-emerald-300">{c.interceptions}D</span>
                              <span className="text-amber-300 font-bold">
                                {c.totalPoints} Puan
                              </span>
                            </div>
                          </div>
                        </div>

                        {isCaptain ? (
                          <button
                            type="button"
                            onClick={() =>
                              socket.emit('room:pickPlayer', { candidateId: c.id })
                            }
                            className="rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2 text-xs font-black text-slate-950 hover:brightness-110 transition shadow-lg shadow-amber-400/20"
                          >
                            TAKIMA SEÇ
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-500">
                            Aday #{idx + 1}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Match End Full Scoreboard & Stats Overlay */}
          {matchSummary && !room.pickPhase && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
              <div className="w-full max-w-3xl rounded-2xl border border-slate-700 bg-[#0d1424] p-6 shadow-2xl">
                <div className="text-center mb-5">
                  <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-500/30 mb-2.5">
                    <Trophy className="h-6 w-6" />
                  </div>
                  <h2 className="text-2xl font-black text-white">
                    {matchSummary.winnerTeam === 'RED' ? 'KIRMIZI TAKIM KAZANDI!' : 'MAVİ TAKIM KAZANDI!'}
                  </h2>
                  <p className="text-base font-mono font-bold text-slate-300 mt-1">
                    <span className="text-red-400">{matchSummary.redScore}</span> -{' '}
                    <span className="text-blue-400">{matchSummary.blueScore}</span>
                    {matchSummary.isOvertime && (
                      <span className="ml-2 text-xs text-amber-400">ALTIN GOL</span>
                    )}
                    {matchSummary.forfeited && (
                      <span className="ml-2 text-xs text-slate-400">(Hükmen)</span>
                    )}
                  </p>
                </div>

                {/* Full Post-Match Scoreboard Table */}
                {matchSummary.scoreboard && matchSummary.scoreboard.length > 0 && (
                  <div className="mb-5 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/70">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
                          <th className="px-3.5 py-2.5">Oyuncu</th>
                          <th className="px-2.5 py-2.5 text-center">Gol</th>
                          <th className="px-2.5 py-2.5 text-center">Asist</th>
                          <th className="px-2.5 py-2.5 text-center">Kurtarış</th>
                          <th className="px-2.5 py-2.5 text-center">Durdurma</th>
                          <th className="px-3 py-2.5 text-right text-amber-300">Puan</th>
                          {matchSummary.mmrChanges.length > 0 && (
                            <th className="px-3 py-2.5 text-right">
                              {matchSummary.mode === 'RANKED_3V3' || matchSummary.mode === 'RANKED_5V5'
                                ? 'Lig / RP'
                                : 'MMR'}
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {matchSummary.scoreboard.map((row) => (
                          <tr
                            key={row.id}
                            className={row.isMvp ? 'bg-amber-500/[0.07]' : 'hover:bg-slate-900/40'}
                          >
                            <td className="px-3.5 py-2.5">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                                    row.team === 'RED' ? 'bg-red-500' : 'bg-blue-500'
                                  }`}
                                />
                                <span
                                  className="flex h-5 w-5 items-center justify-center rounded-full border text-[9px] font-black text-white bg-slate-900 shrink-0"
                                  style={{ borderColor: row.avatarColor }}
                                >
                                  {row.jerseyNumber}
                                </span>
                                <span className="font-bold text-white truncate max-w-[160px]">
                                  {row.clubTag ? `[${row.clubTag}] ` : ''}
                                  {row.username}
                                </span>
                                {row.isMvp && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                                    <Crown className="h-2.5 w-2.5" /> MVP
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-2.5 py-2.5 text-center font-mono font-bold text-white">
                              {row.goals}
                            </td>
                            <td className="px-2.5 py-2.5 text-center font-mono text-slate-300">
                              {row.assists}
                            </td>
                            <td className="px-2.5 py-2.5 text-center font-mono text-cyan-300">
                              {row.saves}
                            </td>
                            <td className="px-2.5 py-2.5 text-center font-mono text-emerald-300">
                              {row.interceptions}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-black text-amber-300">
                              {row.totalPoints}
                            </td>
                            {matchSummary.mmrChanges.length > 0 && (
                              <td className="px-3 py-2.5 text-right font-mono font-bold">
                                {typeof row.rpDelta === 'number' && row.rankLabelAfter ? (
                                  <div className="flex flex-col items-end gap-0.5">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-slate-200">{row.rankLabelAfter}</span>
                                      <span className="text-slate-400">• {row.rpAfter} RP</span>
                                      <span
                                        className={
                                          row.rpDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
                                        }
                                      >
                                        ({row.rpDelta >= 0 ? `+${row.rpDelta}` : row.rpDelta})
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1">
                                      {row.promoted && (
                                        <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                                          TERFİ!
                                        </span>
                                      )}
                                      {row.shieldSaved && (
                                        <span className="rounded bg-sky-500/20 border border-sky-400/40 px-1.5 py-0.5 text-[9px] font-bold text-sky-300">
                                          KALKAN KORUDU
                                        </span>
                                      )}
                                      {row.demoted && (
                                        <span className="rounded bg-red-500/20 border border-red-400/40 px-1.5 py-0.5 text-[9px] font-bold text-red-300">
                                          KÜME DÜŞTÜ
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                ) : row.mmrAfter !== undefined ? (
                                  <>
                                    <span className="text-slate-300">{row.mmrAfter}</span>{' '}
                                    {row.mmrDelta !== undefined && row.mmrDelta !== 0 && (
                                      <span
                                        className={
                                          row.mmrDelta > 0 ? 'text-emerald-400' : 'text-red-400'
                                        }
                                      >
                                        ({row.mmrDelta > 0 ? `+${row.mmrDelta}` : row.mmrDelta})
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-slate-600">—</span>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {matchSummary.trophyAwarded && (
                  <div className="mb-5 flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 p-3.5 text-center text-xs font-bold text-amber-200">
                    <Trophy className="h-4 w-4 text-amber-300 shrink-0" />
                    <span>Turnuva Şampiyonu! 24 saatlik Şampiyon Kupası aktif.</span>
                  </div>
                )}

                {matchSummary.clubPointsAwarded && (
                  <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-center text-xs text-amber-200">
                    Kulüp Puanları:{' '}
                    <strong>[{matchSummary.clubPointsAwarded.redClubTag}]</strong> +
                    {matchSummary.clubPointsAwarded.redPoints} •{' '}
                    <strong>[{matchSummary.clubPointsAwarded.blueClubTag}]</strong> +
                    {matchSummary.clubPointsAwarded.bluePoints}
                  </div>
                )}

                {room.config.autoPlay && (
                  <div className="mb-4 text-center text-xs font-semibold text-amber-300">
                    Kazanan sahada kalıyor — 5 saniye içinde yeni maç otomatik başlayacak...
                  </div>
                )}

                <div className="flex flex-wrap justify-center gap-3">
                  {room.config.mode === 'PRACTICE' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMatchSummary(null);
                        socket.emit('room:startMatch');
                      }}
                      className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-black text-slate-950 hover:bg-amber-300 transition"
                    >
                      <RotateCcw className="h-4 w-4" /> Tekrar Oyna
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 transition"
                  >
                    <ArrowLeft className="h-4 w-4" /> Lobiye Dön
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Bottom-left Toggleable Semi-transparent Chat */}
      <RoomChatBox
        messages={messages}
        isOpen={chatOpen}
        onToggleOpen={setChatOpen}
        onSend={handleSendChat}
        focusTrigger={chatFocusTrigger}
      />
    </div>
  );
}
