import { useEffect, useState } from 'react';
import {
  Clock,
  Crown,
  Eye,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  STADIUM_THEMES,
  type ActiveChampionDTO,
  type CreateTournamentPayload,
  type RoomState,
  type StadiumThemeId,
  type TournamentDetail,
  type TournamentFormat,
  type TournamentSummary,
  type UserProfile,
} from '@haxarena/shared';
import type { TypedSocket } from '../services/socket';
import { ChampionCupBadge } from '../components/ChampionCupBadge';

interface TournamentViewProps {
  socket: TypedSocket;
  user: UserProfile;
  tournaments: TournamentSummary[];
  onEnteredRoom: (room: RoomState) => void;
  onRequireLogin: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s === 0 ? `${m} dk` : `${m}:${s < 10 ? '0' : ''}${s} dk`;
}

function formatCountdown(targetMs: number | null, nowMs: number): string {
  if (!targetMs) return 'Dolunca Başlar';
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

function formatMeta(format: TournamentFormat): {
  label: string;
  accent: string;
  bgFrom: string;
  icon: 'swords' | 'users' | 'shield';
} {
  if (format === 'CLUB_5V5') {
    return {
      label: '5V5 KULÜP',
      accent: '#fb7185',
      bgFrom: '#29101a',
      icon: 'shield',
    };
  }
  if (format === '3V3') {
    return {
      label: '3V3 TAKIM',
      accent: '#22d3ee',
      bgFrom: '#0d222c',
      icon: 'users',
    };
  }
  return {
    label: '1V1',
    accent: '#facc15',
    bgFrom: '#241d0d',
    icon: 'swords',
  };
}

export function TournamentView({
  socket,
  user,
  tournaments,
  onEnteredRoom,
  onRequireLogin,
}: TournamentViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [listTab, setListTab] = useState<'official' | 'custom'>('official');
  const [detail, setDetail] = useState<TournamentDetail | null>(null);
  const [champions, setChampions] = useState<ActiveChampionDTO[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);

  // Create custom tournament modal
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState(`${user.username} Kupası`);
  const [format, setFormat] = useState<TournamentFormat>('1V1');
  const [maxPlayers, setMaxPlayers] = useState<4 | 8>(8);
  const [stadiumTheme, setStadiumTheme] = useState<StadiumThemeId>('street_cage');
  const [scoreLimit, setScoreLimit] = useState(3);
  const [timeLimitSec, setTimeLimitSec] = useState(150);

  // 1-second live countdown clock
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const refreshList = () => {
    socket.emit('tournament:list', () => {});
    socket.emit('tournament:champions', (list) => setChampions(list));
  };

  useEffect(() => {
    refreshList();
  }, [socket]);

  // Auto-select first official/available tournament
  useEffect(() => {
    if (!selectedId && tournaments.length > 0) {
      setSelectedId(tournaments[0].id);
    } else if (selectedId && !tournaments.some((t) => t.id === selectedId)) {
      setSelectedId(tournaments[0]?.id ?? null);
    }
  }, [tournaments, selectedId]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    socket.emit('tournament:get', selectedId, (res) => {
      if (res.ok && res.tournament) setDetail(res.tournament);
    });
  }, [socket, selectedId]);

  useEffect(() => {
    const onUpdated = (d: TournamentDetail) => {
      if (d.id === selectedId) {
        setDetail(d);
      }
      if (d.status === 'FINISHED') {
        socket.emit('tournament:champions', (list) => setChampions(list));
      }
    };
    socket.on('tournament:updated', onUpdated);
    return () => {
      socket.off('tournament:updated', onUpdated);
    };
  }, [socket, selectedId]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (user.isGuest) {
      onRequireLogin();
      return;
    }
    const payload: CreateTournamentPayload = {
      name,
      format,
      maxPlayers,
      stadiumTheme,
      scoreLimit,
      timeLimitSec,
    };
    socket.emit('tournament:create', payload, (res) => {
      if (res.ok && res.tournament) {
        setShowCreate(false);
        setSelectedId(res.tournament.id);
        setDetail(res.tournament);
      } else {
        setError(res.error || 'Turnuva açılamadı.');
      }
    });
  };

  const handleJoin = (id: string) => {
    setError(null);
    if (user.isGuest) {
      onRequireLogin();
      return;
    }
    socket.emit('tournament:join', id, (res) => {
      if (res.ok && res.tournament) {
        setSelectedId(res.tournament.id);
        setDetail(res.tournament);
      } else {
        setError(res.error || 'Turnuvaya katılınamadı.');
      }
    });
  };

  const handleLeave = (id: string) => {
    setError(null);
    socket.emit('tournament:leave', id, (res) => {
      if (!res.ok) setError(res.error || 'Kayıt iptal edilemedi.');
    });
  };

  const handleSpectate = (tournamentId: string, matchId: string) => {
    setError(null);
    socket.emit('tournament:spectate', { tournamentId, matchId }, (res) => {
      if (res.ok && res.room) onEnteredRoom(res.room);
      else setError(res.error || 'Maç izlenemedi.');
    });
  };

  const handleRejoinMatch = (tournamentId: string, matchId: string) => {
    setError(null);
    socket.emit('tournament:rejoinMatch', { tournamentId, matchId }, (res) => {
      if (res.ok && res.room) onEnteredRoom(res.room);
      else setError(res.error || 'Maça bağlanılamadı.');
    });
  };

  const handleStartNow = (tournamentId: string) => {
    setError(null);
    socket.emit('tournament:startNow', tournamentId, (res) => {
      if (!res.ok) setError(res.error || 'Turnuva başlatılamadı.');
    });
  };

  const officialTournaments = tournaments.filter((t) => t.isOfficial);
  const customTournaments = tournaments.filter((t) => !t.isOfficial);
  const visibleList = listTab === 'official' ? officialTournaments : customTournaments;

  const isInSelected = Boolean(detail?.participants.some((p) => p.userId === user.id));
  const myClubRegisteredInSelected = Boolean(
    detail && user.club && detail.entries.some((e) => e.clubId === user.club!.id)
  );
  const myLiveMatch =
    detail?.matches.find(
      (m) =>
        m.status === 'LIVE' &&
        Boolean(m.roomId) &&
        (m.entryA?.members.some((mem) => mem.userId === user.id) ||
          m.entryB?.members.some((mem) => mem.userId === user.id))
    ) ?? null;

  const canStartSelectedNow = Boolean(
    detail &&
      detail.status === 'REGISTERING' &&
      ((detail.isOfficial && user.isAdmin) ||
        (!detail.isOfficial && (detail.hostUserId === user.id || user.isAdmin))) &&
      (detail.format === 'CLUB_5V5' ? detail.entries.length >= 2 : detail.participants.length >= 2)
  );

  const groupedRounds = detail
    ? Array.from(new Set(detail.matches.map((m) => m.roundIndex)))
        .sort((a, b) => a - b)
        .map((rIdx) => ({
          roundIndex: rIdx,
          label: detail.matches.find((m) => m.roundIndex === rIdx)?.roundLabel || `Tur ${rIdx + 1}`,
          matches: detail.matches
            .filter((m) => m.roundIndex === rIdx)
            .sort((a, b) => a.matchIndex - b.matchIndex),
        }))
    : [];

  return (
    <div className="space-y-4">
      {/* ============ CLEAN TOP HEADER BAR (ZERO CLUTTER) ============ */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-black tracking-tight text-white">Turnuvalar</h2>
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950/80 p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setListTab('official');
                if (officialTournaments[0]) setSelectedId(officialTournaments[0].id);
              }}
              className={`rounded-lg px-3 py-1 font-bold transition ${
                listTab === 'official'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Resmi
            </button>
            <button
              type="button"
              onClick={() => {
                setListTab('custom');
                if (customTournaments[0]) setSelectedId(customTournaments[0].id);
              }}
              className={`rounded-lg px-3 py-1 font-bold transition ${
                listTab === 'custom'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Özel ({customTournaments.length})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {champions.length > 0 && (
            <div className="hidden xl:flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0d1424] px-3 py-1.5 text-xs">
              <Crown className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-slate-400 mr-1">Şampiyonlar:</span>
              {champions.slice(0, 3).map((c) => (
                <span key={c.userId} className="inline-flex items-center gap-1 font-bold text-white">
                  {c.clubTag ? `[${c.clubTag}] ` : ''}
                  {c.username}
                  <ChampionCupBadge streak={c.championStreak} />
                </span>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={refreshList}
            className="rounded-xl border border-slate-800 bg-[#0d1424] p-2 text-slate-400 hover:text-white transition"
            title="Yenile"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => (user.isGuest ? onRequireLogin() : setShowCreate(true))}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 transition"
          >
            <Plus className="h-4 w-4" /> Özel Turnuva
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* ============ PRO 2-COLUMN LAYOUT (LEFT LIST • RIGHT DETAIL/BRACKET) ============ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: TOURNAMENT LIST */}
        <div className="lg:col-span-4 space-y-2.5">
          {visibleList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0d1424]/70 p-8 text-center space-y-3">
              <Trophy className="h-7 w-7 text-slate-600 mx-auto" />
              <div className="text-xs text-slate-400">
                {listTab === 'custom'
                  ? 'Henüz açık özel turnuva yok.'
                  : 'Aktif turnuva bulunamadı.'}
              </div>
              {listTab === 'custom' && (
                <button
                  type="button"
                  onClick={() => (user.isGuest ? onRequireLogin() : setShowCreate(true))}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300"
                >
                  <Plus className="h-3.5 w-3.5" /> Turnuva Oluştur
                </button>
              )}
            </div>
          ) : (
            visibleList.map((t) => {
              const meta = formatMeta(t.format);
              const active = selectedId === t.id;
              const isClub = t.format === 'CLUB_5V5';
              const is3v3 = t.format === '3V3';
              const countLabel = isClub
                ? `${t.entryCount}/${t.maxEntries} Kulüp`
                : is3v3
                  ? `${t.playerCount}/${t.maxEntries * 3} Oyuncu`
                  : `${t.playerCount}/${t.maxEntries} Oyuncu`;

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full relative overflow-hidden rounded-2xl border p-4 text-left transition ${
                    active
                      ? 'border-amber-400/75 bg-[#121a2d] shadow-lg shadow-amber-400/5'
                      : 'border-slate-800/90 bg-[#0d1424] hover:border-slate-700'
                  }`}
                >
                  {active && (
                    <span
                      className="absolute inset-y-3 left-0 w-1 rounded-r-full"
                      style={{ backgroundColor: meta.accent }}
                    />
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-black tracking-wider"
                      style={{
                        backgroundColor: `${meta.accent}1a`,
                        borderColor: `${meta.accent}44`,
                        color: meta.accent,
                      }}
                    >
                      {meta.icon === 'shield' ? (
                        <Shield className="h-3 w-3" />
                      ) : meta.icon === 'users' ? (
                        <Users className="h-3 w-3" />
                      ) : (
                        <Swords className="h-3 w-3" />
                      )}
                      {meta.label}
                    </span>

                    <span
                      className={`text-[10px] font-bold ${
                        t.status === 'IN_PROGRESS'
                          ? 'text-emerald-400'
                          : t.status === 'FINISHED'
                            ? 'text-slate-500'
                            : 'text-amber-300'
                      }`}
                    >
                      {t.status === 'IN_PROGRESS'
                        ? '● Canlı'
                        : t.status === 'FINISHED'
                          ? 'Bitti'
                          : t.scheduledStartAt && t.scheduledStartAt - nowMs > 30 * 60 * 1000
                            ? 'Ön Kayıt'
                            : '● Kayıt Açık'}
                    </span>
                  </div>

                  <div className="mt-2 text-base font-black text-white truncate">{t.name}</div>

                  <div className="mt-2.5 flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-400">{countLabel}</span>
                    {t.status === 'REGISTERING' && (
                      <span className="inline-flex items-center gap-1 font-bold text-amber-300 tabular-nums">
                        <Clock className="h-3 w-3 opacity-80" />
                        {formatCountdown(t.scheduledStartAt, nowMs)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* RIGHT COLUMN: SELECTED TOURNAMENT DETAIL & LIVE BRACKET */}
        <div className="lg:col-span-8">
          {!detail ? (
            <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-12 text-center text-xs text-slate-500">
              Soldan bir turnuva seç.
            </div>
          ) : (
            <section className="rounded-2xl border border-slate-800/90 bg-gradient-to-b from-[#0f172a] to-[#0a101d] p-5 sm:p-6 shadow-xl space-y-5">
              {/* Detail Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                <div>
                  <h3 className="text-xl font-black text-white">{detail.name}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 font-mono">
                    <span>{STADIUM_THEMES[detail.stadiumTheme]?.name || 'Klasik'}</span>
                    <span>•</span>
                    <span>{detail.scoreLimit} Gol</span>
                    <span>•</span>
                    <span>{formatDuration(detail.timeLimitSec)}</span>
                    {detail.status === 'REGISTERING' && detail.scheduledStartAt && (
                      <>
                        <span>•</span>
                        <span className="text-amber-300 font-bold tabular-nums">
                          {formatCountdown(detail.scheduledStartAt, nowMs)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {detail.status === 'REGISTERING' && (
                  <div className="flex flex-wrap items-center gap-2">
                    {canStartSelectedNow && (
                      <button
                        type="button"
                        onClick={() => handleStartNow(detail.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 transition shadow-lg shadow-emerald-500/20"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" /> Şimdi Başlat
                      </button>
                    )}
                    {isInSelected ? (
                      <button
                        type="button"
                        onClick={() => handleLeave(detail.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20 transition"
                      >
                        <UserMinus className="h-4 w-4" /> Ayrıl
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleJoin(detail.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300 transition shadow-lg shadow-amber-400/15"
                      >
                        <UserPlus className="h-4 w-4" />
                        {detail.format === 'CLUB_5V5'
                          ? myClubRegisteredInSelected
                            ? `[${user.club?.tag}] Kadrosuna Katıl`
                            : 'Kulübü Kaydet'
                          : 'Katıl'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* ACTIVE MATCH QUICK-JOIN BANNER (Never miss your bracket game!) */}
              {myLiveMatch && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/60 bg-gradient-to-r from-emerald-500/20 via-cyan-500/15 to-emerald-500/10 px-4 py-3 shadow-lg shadow-emerald-500/10">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 animate-pulse">
                      <Swords className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                        {myLiveMatch.roundLabel} • CANLI MAÇIN HAZIR
                      </div>
                      <div className="text-sm font-black text-white">
                        {myLiveMatch.entryA?.name} vs {myLiveMatch.entryB?.name}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRejoinMatch(detail.id, myLiveMatch.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-emerald-300 transition shadow-lg shadow-emerald-400/25"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" /> Maça Gir
                  </button>
                </div>
              )}

              {/* CLEAN RULES & REWARD STRIP */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-slate-950/60 px-3.5 py-2 text-[11px] text-slate-400">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-semibold text-slate-300">Tek Eleme • Altın Gol</span>
                  <span>•</span>
                  <span>Min. 2 {detail.format === 'CLUB_5V5' ? 'Kulüp' : 'Oyuncu'} ile başlar</span>
                  <span>•</span>
                  <span>Eksik slotlar otomatik BAY</span>
                </div>
                {detail.isOfficial && (
                  <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                    <Sparkles className="h-3 w-3" /> Şampiyona 24 Saat Alevli Kupa
                  </span>
                )}
              </div>

              {/* Champion Celebration Banner */}
              {detail.status === 'FINISHED' && detail.championUsername && (
                <div className="rounded-2xl border border-amber-400/45 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-300">
                      <Crown className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                        ŞAMPİYON
                      </div>
                      <div className="text-lg font-black text-white">{detail.championUsername}</div>
                    </div>
                  </div>
                  {detail.isOfficial && detail.championStreak > 0 && (
                    <ChampionCupBadge streak={detail.championStreak} size="md" />
                  )}
                </div>
              )}

              {/* REGISTRATION ROSTER (Clean, No Wall of Empty Boxes!) */}
              {detail.status === 'REGISTERING' && (
                <div className="space-y-3">
                  {detail.format === 'CLUB_5V5' ? (
                    <>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span className="font-semibold text-slate-300">
                          Kayıtlı Kulüpler ({detail.entries.length}/{detail.maxEntries})
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          5v5 • Min. 2 kulüp
                        </span>
                      </div>

                      {detail.entries.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/35 py-10 text-center text-xs text-slate-500">
                          Henüz kayıtlı kulüp yok.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {detail.entries.map((club) => (
                            <div
                              key={club.id}
                              className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 space-y-2"
                              style={{ borderTopColor: club.primaryColor, borderTopWidth: 3 }}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-black text-white truncate">
                                  {club.name}
                                </span>
                                <span className="font-mono text-[11px] text-emerald-400">
                                  {club.members.length}/5
                                </span>
                              </div>
                              <div className="space-y-1">
                                {club.members.map((m) => (
                                  <div
                                    key={m.userId}
                                    className="flex items-center gap-2 text-[11px] text-slate-300"
                                  >
                                    <span
                                      className="flex h-5 w-5 items-center justify-center rounded-full border text-[9px] font-black text-white"
                                      style={{ borderColor: m.avatarColor }}
                                    >
                                      {m.jerseyNumber}
                                    </span>
                                    <span className="truncate">{m.username}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span className="font-semibold text-slate-300">
                          Katılımcılar ({detail.participants.length}/
                          {detail.format === '3V3' ? detail.maxEntries * 3 : detail.maxEntries})
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          Min. 2 oyuncu
                        </span>
                      </div>

                      {/* Capacity Progress Bar */}
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900 border border-white/5">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                (detail.participants.length /
                                  (detail.format === '3V3'
                                    ? detail.maxEntries * 3
                                    : detail.maxEntries)) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>

                      {detail.participants.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/35 py-10 text-center text-xs text-slate-500">
                          Henüz kayıtlı oyuncu yok.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {detail.participants.map((p) => (
                            <div
                              key={p.userId}
                              className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-2.5 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className="flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-black text-white bg-slate-900 shrink-0"
                                  style={{ borderColor: p.avatarColor }}
                                >
                                  {p.jerseyNumber}
                                </span>
                                <span className="font-bold text-white truncate">
                                  {p.clubTag ? `[${p.clubTag}] ` : ''}
                                  {p.username}
                                </span>
                              </div>
                              <ChampionCupBadge streak={p.championStreak} />
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* LIVE CONNECTED BRACKET TREE WITH VISUAL CONNECTORS */}
              {groupedRounds.length > 0 && (
                <div className="overflow-x-auto pb-2">
                  <div className="flex items-stretch gap-7 min-w-max">
                    {groupedRounds.map((round, rColIdx) => (
                      <div
                        key={round.roundIndex}
                        className="w-64 flex flex-col justify-around gap-4 relative"
                      >
                        <div className="text-[11px] font-black uppercase tracking-widest text-amber-300 text-center pb-1.5 border-b border-white/10">
                          {round.label}
                        </div>
                        <div className="flex-1 flex flex-col justify-around gap-4">
                          {round.matches.map((m) => {
                            const nameA = m.entryA?.name ?? m.playerA?.username ?? 'Bekleniyor';
                            const nameB = m.isBye
                              ? 'BAY'
                              : m.entryB?.name ?? m.playerB?.username ?? 'Bekleniyor';
                            const winA = Boolean(
                              m.winnerEntryId && m.entryA && m.winnerEntryId === m.entryA.id
                            );
                            const winB = Boolean(
                              m.winnerEntryId && m.entryB && m.winnerEntryId === m.entryB.id
                            );
                            const isMyA = Boolean(
                              m.entryA?.members.some((mem) => mem.userId === user.id)
                            );
                            const isMyB = Boolean(
                              m.entryB?.members.some((mem) => mem.userId === user.id)
                            );
                            const isMyLive = m.status === 'LIVE' && (isMyA || isMyB);

                            return (
                              <div key={m.id} className="relative">
                                <div
                                  className={`hax-card-3d rounded-xl border p-2.5 space-y-1.5 text-xs transition ${
                                    isMyLive
                                      ? 'border-amber-400/80 bg-amber-500/[0.10] shadow-lg shadow-amber-400/10'
                                      : m.status === 'LIVE'
                                        ? 'border-emerald-400/60 bg-emerald-500/[0.08]'
                                        : 'border-slate-800 bg-slate-950/85'
                                  }`}
                                >
                                  <div className="flex items-center justify-between text-[10px]">
                                    <span
                                      className={
                                        m.status === 'LIVE'
                                          ? 'text-emerald-400 font-black animate-pulse'
                                          : 'text-slate-500 font-semibold'
                                      }
                                    >
                                      {m.status === 'LIVE'
                                        ? '● CANLI'
                                        : m.isBye
                                          ? 'BAY'
                                          : m.status === 'FINISHED'
                                            ? 'BİTTİ'
                                            : 'SIRADA'}
                                    </span>
                                    {m.status === 'LIVE' && m.roomId && (
                                      isMyLive ? (
                                        <button
                                          type="button"
                                          onClick={() => handleRejoinMatch(detail.id, m.id)}
                                          className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 hover:bg-amber-300"
                                        >
                                          <Play className="h-2.5 w-2.5 fill-current" /> Maça Gir
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handleSpectate(detail.id, m.id)}
                                          className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                                        >
                                          <Eye className="h-3 w-3" /> İzle
                                        </button>
                                      )
                                    )}
                                  </div>

                                  <div
                                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 ${
                                      winA
                                        ? 'bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-400/30'
                                        : isMyA
                                          ? 'bg-amber-400/15 text-amber-200 font-bold border border-amber-400/30'
                                          : 'bg-slate-900/90 text-slate-200'
                                    }`}
                                  >
                                    <span className="truncate">{nameA}</span>
                                    <span className="font-mono font-black ml-2">
                                      {m.status === 'PENDING' || m.isBye ? '—' : m.scoreA}
                                    </span>
                                  </div>

                                  <div
                                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 ${
                                      winB
                                        ? 'bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-400/30'
                                        : isMyB
                                          ? 'bg-amber-400/15 text-amber-200 font-bold border border-amber-400/30'
                                          : 'bg-slate-900/90 text-slate-200'
                                    }`}
                                  >
                                    <span className="truncate">{nameB}</span>
                                    <span className="font-mono font-black ml-2">
                                      {m.status === 'PENDING' || m.isBye ? '—' : m.scoreB}
                                    </span>
                                  </div>
                                </div>

                                {/* Horizontal bracket connector stem pointing to next round */}
                                {rColIdx < groupedRounds.length - 1 && (
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute top-1/2 -right-7 w-7 h-0.5 bg-gradient-to-r from-amber-400/45 to-slate-700/70"
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Create Custom Tournament Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShowCreate(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0e1524] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-black text-white">Özel Turnuva Aç</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Turnuva Adı</label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Format</label>
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value as TournamentFormat)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="1V1">1v1 Eleme</option>
                    <option value="3V3">3v3 Takım</option>
                    {user.club && (user.clubRole === 'LEADER' || user.clubRole === 'CAPTAIN') && (
                      <option value="CLUB_5V5">5v5 Kulüpler Kupası</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    {format === 'CLUB_5V5'
                      ? 'Kulüp Sayısı'
                      : format === '3V3'
                        ? 'Takım Sayısı'
                        : 'Oyuncu Sayısı'}
                  </label>
                  <select
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value) as 4 | 8)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value={8}>
                      {format === 'CLUB_5V5' ? '8 Kulüp' : format === '3V3' ? '8 Takım' : '8 Oyuncu'}
                    </option>
                    <option value={4}>
                      {format === 'CLUB_5V5' ? '4 Kulüp' : format === '3V3' ? '4 Takım' : '4 Oyuncu'}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Gol Limiti</label>
                  <select
                    value={scoreLimit}
                    onChange={(e) => setScoreLimit(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value={3}>3 Gol</option>
                    <option value={5}>5 Gol</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Maç Süresi</label>
                  <select
                    value={timeLimitSec}
                    onChange={(e) => setTimeLimitSec(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value={120}>2 Dakika</option>
                    <option value={150}>2.5 Dakika</option>
                    <option value={180}>3 Dakika</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Saha Teması</label>
                <select
                  value={stadiumTheme}
                  onChange={(e) => setStadiumTheme(e.target.value as StadiumThemeId)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                >
                  {(Object.keys(STADIUM_THEMES) as StadiumThemeId[]).map((tid) => (
                    <option key={tid} value={tid}>
                      {STADIUM_THEMES[tid].name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-black text-slate-950 hover:bg-amber-300 transition"
              >
                Turnuvayı Aç
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
