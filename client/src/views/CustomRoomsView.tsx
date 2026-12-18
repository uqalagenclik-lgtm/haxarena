import { useEffect, useState } from 'react';
import {
  Bot,
  Eye,
  Flame,
  KeyRound,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  getRankIndexFromMmr,
  PUBLIC_SKILL_TIERS,
  STADIUM_THEMES,
  STADIUMS,
  type CreateRoomPayload,
  type PublicSkillTier,
  type RoomState,
  type RoomSummary,
  type StadiumSize,
  type StadiumThemeId,
  type UserProfile,
} from '@haxarena/shared';
import type { TypedSocket } from '../services/socket';

interface CustomRoomsViewProps {
  socket: TypedSocket;
  user: UserProfile;
  onEnteredRoom: (room: RoomState) => void;
}

type RoomFilter =
  | 'ALL'
  | 'OPEN_TIER'
  | 'ACEMI'
  | 'ORTA'
  | 'PRO'
  | 'HARDPRO'
  | 'PLAYER'
  | 'OPEN';

function checkUserRoomEligibility(user: UserProfile, tier?: PublicSkillTier): boolean {
  if (!tier || tier === 'OPEN') return true;
  const spec = PUBLIC_SKILL_TIERS[tier];
  if (!spec) return true;
  if (user.isGuest) return spec.allowGuests;
  const rankIdx =
    user.modeRatings && user.modeRatings.length > 0
      ? Math.max(...user.modeRatings.map((r) => r.rankIndex))
      : getRankIndexFromMmr(user.mmr);
  return rankIdx >= spec.minRankIndex && rankIdx <= spec.maxRankIndex;
}

const THEME_ACCENTS: Record<
  StadiumThemeId,
  { accent: string; bgFrom: string; stripeColor: string }
> = {
  classic_day: {
    accent: '#22c55e',
    bgFrom: '#10261c',
    stripeColor: 'rgba(34, 197, 94, 0.08)',
  },
  night_arena: {
    accent: '#38bdf8',
    bgFrom: '#0c1e2e',
    stripeColor: 'rgba(56, 189, 248, 0.08)',
  },
  futsal_court: {
    accent: '#f59e0b',
    bgFrom: '#291c0e',
    stripeColor: 'rgba(245, 158, 11, 0.08)',
  },
  snow_pitch: {
    accent: '#93c5fd',
    bgFrom: '#162231',
    stripeColor: 'rgba(147, 197, 253, 0.09)',
  },
};

function TeamSlotDots({
  maxPerTeam,
  humanCount,
  botCount,
  team,
}: {
  maxPerTeam: number;
  humanCount: number;
  botCount: number;
  team: 'RED' | 'BLUE';
}) {
  const fillClass = team === 'RED' ? 'bg-red-500 shadow-red-500/50' : 'bg-blue-500 shadow-blue-500/50';
  const botClass =
    team === 'RED'
      ? 'bg-red-500/25 border border-red-400/50'
      : 'bg-blue-500/25 border border-blue-400/50';

  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: maxPerTeam }).map((_, i) => {
        if (i < humanCount) {
          return (
            <span
              key={i}
              title={team === 'RED' ? 'Kırmızı Oyuncu' : 'Mavi Oyuncu'}
              className={`h-2.5 w-2.5 rounded-full shadow-sm ${fillClass}`}
            />
          );
        }
        if (i < humanCount + botCount) {
          return (
            <span
              key={i}
              title="Geçici Bot (Gerçek oyuncu girince yerini verir)"
              className={`h-2.5 w-2.5 rounded-full ${botClass}`}
            />
          );
        }
        return (
          <span
            key={i}
            title="Boş Yer"
            className="h-2.5 w-2.5 rounded-full border border-slate-700 bg-slate-950/80"
          />
        );
      })}
    </div>
  );
}

function RoomCard({
  room,
  eligible,
  onJoin,
}: {
  room: RoomSummary;
  eligible: boolean;
  onJoin: (room: RoomSummary) => void;
}) {
  const palette = THEME_ACCENTS[room.stadiumTheme] ?? THEME_ACCENTS.classic_day;
  const tierSpec = room.skillTier ? PUBLIC_SKILL_TIERS[room.skillTier] : null;
  const cardAccent = tierSpec ? tierSpec.color : palette.accent;
  const isLive = room.phase !== 'WAITING';
  const hasHumanSpot = room.playerCount < room.maxTotalPlayers;
  const isRankedLive = room.mode === 'RANKED_3V3' || room.mode === 'RANKED_5V5';
  const canDropInPlay =
    eligible &&
    !isRankedLive &&
    (room.autoPlay ? hasHumanSpot : room.phase === 'WAITING' && hasHumanSpot);

  return (
    <div
      className="group relative overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0c1322] p-4 sm:p-5 transition hover:border-white/20 shadow-xl"
      style={{
        backgroundImage: `linear-gradient(145deg, ${palette.bgFrom} 0%, #0b1120 62%, #080d17 100%)`,
      }}
    >
      {/* Subtle diagonal stadium stripe overlay */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `repeating-linear-gradient(125deg, ${palette.stripeColor} 0px, ${palette.stripeColor} 18px, transparent 18px, transparent 36px)`,
        }}
      />
      {/* Top metallic hairline */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] opacity-90"
        style={{
          background: `linear-gradient(90deg, transparent, ${cardAccent}, transparent)`,
        }}
      />

      <div className="relative flex flex-col justify-between gap-4 h-full">
        {/* Top Row: Badges + Title + Live Status */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              {tierSpec && (
                <span
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-black tracking-wider border"
                  style={{
                    backgroundColor: `${tierSpec.color}22`,
                    borderColor: `${tierSpec.color}66`,
                    color: tierSpec.color,
                  }}
                >
                  {tierSpec.id === 'OPEN' ? (
                    <Swords className="h-2.5 w-2.5 shrink-0" />
                  ) : (
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: tierSpec.color }}
                    />
                  )}{' '}
                  {tierSpec.label}
                  <span className="opacity-80 font-semibold hidden sm:inline">
                    • {tierSpec.rangeLabel}
                  </span>
                </span>
              )}
              {room.mode === 'CVC' && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-black text-amber-300">
                  <Shield className="h-2.5 w-2.5" /> Kulüp Maçı
                  {room.redClubTag ? ` [${room.redClubTag}]` : ''}
                  {room.blueClubTag ? ` vs [${room.blueClubTag}]` : ''}
                </span>
              )}
              {isRankedLive && (
                <span className="rounded-md bg-emerald-500/15 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-black text-emerald-300">
                  DERECELİ
                </span>
              )}
              {room.fillWithBots ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                  <Bot className="h-2.5 w-2.5" /> Bot Doldurma
                </span>
              ) : room.autoPlay ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                  <Users className="h-2.5 w-2.5" /> Kazanan Kalır
                </span>
              ) : null}
              {(room.winStreak ?? 0) >= 2 && (
                <span className="inline-flex items-center gap-0.5 rounded-md border border-orange-500/40 bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-black text-orange-300">
                  <Flame className="h-2.5 w-2.5" /> {room.winStreak} Seri
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {room.hasPassword && <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
              <h3 className="text-base font-black text-white truncate">{room.name}</h3>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span className="font-mono text-slate-500">#{room.code}</span>
              <span>•</span>
              <span className="font-semibold text-slate-300">
                {room.maxPlayersPerTeam}v{room.maxPlayersPerTeam}
              </span>
              <span>•</span>
              <span>{STADIUMS[room.stadiumSize].label}</span>
              <span>•</span>
              <span style={{ color: palette.accent }}>
                {STADIUM_THEMES[room.stadiumTheme]?.name || 'Klasik'}
              </span>
            </div>
          </div>

          {/* Live Scoreboard Pill */}
          <div className="shrink-0 text-right">
            {isLive ? (
              <div className="rounded-xl border border-white/10 bg-slate-950/85 px-3 py-1.5 shadow-inner">
                <div className="flex items-center justify-end gap-1.5 text-[9px] font-black tracking-wider text-rose-400 mb-0.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
                  CANLI
                </div>
                <div className="font-mono text-sm font-black leading-none">
                  <span className="text-red-400">{room.redScore}</span>
                  <span className="text-slate-600 mx-1">:</span>
                  <span className="text-blue-400">{room.blueScore}</span>
                </div>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-black tracking-wider text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                HAZIR
              </span>
            )}
          </div>
        </div>

        {/* Bottom Row: Visual Slot Dots + Spectator Count + Join CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/75 px-2.5 py-1.5">
              <TeamSlotDots
                maxPerTeam={room.maxPlayersPerTeam}
                humanCount={room.redHumanCount ?? 0}
                botCount={room.redBotCount ?? 0}
                team="RED"
              />
              <span className="text-[10px] font-black text-slate-600">VS</span>
              <TeamSlotDots
                maxPerTeam={room.maxPlayersPerTeam}
                humanCount={room.blueHumanCount ?? 0}
                botCount={room.blueBotCount ?? 0}
                team="BLUE"
              />
            </div>

            <div className="flex items-center gap-2.5 text-[11px] font-mono text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-emerald-400" />
                <strong className="text-white">{room.playerCount}</strong>/{room.maxTotalPlayers}
              </span>
              {room.spectatorCount > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Eye className="h-3.5 w-3.5" />
                  {room.spectatorCount} {room.autoPlay ? 'sırada' : ''}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!eligible && tierSpec && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950/80 px-2 py-1 text-[10px] font-semibold text-slate-400">
                <Lock className="h-2.5 w-2.5" /> Lig Sınırı
              </span>
            )}
            <button
              type="button"
              onClick={() => onJoin(room)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black tracking-wide transition shadow-lg ${
                canDropInPlay
                  ? 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 hover:brightness-110 shadow-amber-400/20'
                  : 'border border-slate-700 bg-slate-900/90 text-slate-200 hover:bg-slate-800'
              }`}
            >
              {canDropInPlay ? (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" /> OYNA
                </>
              ) : eligible && room.autoPlay ? (
                <>
                  <Eye className="h-3.5 w-3.5" /> SIRAYA GİR
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" /> İZLE
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CustomRoomsView({ socket, user, onEnteredRoom }: CustomRoomsViewProps) {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<RoomFilter>('ALL');
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Create room modal state
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState(`${user.username}'in Odası`);
  const [password, setPassword] = useState('');
  const [maxPlayersPerTeam, setMaxPlayersPerTeam] = useState<1 | 2 | 3 | 5>(3);
  const [stadiumSize, setStadiumSize] = useState<StadiumSize>('big');
  const [stadiumTheme, setStadiumTheme] = useState<StadiumThemeId>('classic_day');
  const [scoreLimit, setScoreLimit] = useState(3);
  const [timeLimitSec, setTimeLimitSec] = useState(180);
  const [mode, setMode] = useState<'CUSTOM' | 'CVC'>('CUSTOM');
  const [skillTier, setSkillTier] = useState<PublicSkillTier>('OPEN');
  const [autoPlay, setAutoPlay] = useState(true);
  const [fillWithBots, setFillWithBots] = useState(false);

  // Password prompt modal for joining locked rooms
  const [lockedRoomTarget, setLockedRoomTarget] = useState<RoomSummary | null>(null);
  const [joinPassword, setJoinPassword] = useState('');

  const canCreateCvc =
    !user.isGuest &&
    Boolean(user.club) &&
    (user.clubRole === 'LEADER' || user.clubRole === 'CAPTAIN');

  const fetchRooms = () => {
    socket.emit('rooms:list', (list) => {
      setRooms(list);
    });
  };

  useEffect(() => {
    fetchRooms();
    const onUpdated = (list: RoomSummary[]) => setRooms(list);
    socket.on('rooms:updated', onUpdated);
    return () => {
      socket.off('rooms:updated', onUpdated);
    };
  }, [socket]);

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const payload: CreateRoomPayload = {
      name,
      password: password.trim() || undefined,
      maxPlayersPerTeam,
      stadiumSize,
      stadiumTheme,
      scoreLimit,
      timeLimitSec,
      mode,
      skillTier: mode === 'CUSTOM' ? skillTier : undefined,
      autoPlay: mode === 'CUSTOM' ? autoPlay : false,
      fillWithBots: mode === 'CUSTOM' ? autoPlay && fillWithBots : false,
    };
    socket.emit('room:create', payload, (res) => {
      if (res.ok && res.room) {
        setShowCreate(false);
        onEnteredRoom(res.room);
      } else {
        setError(res.error || 'Oda oluşturulamadı.');
      }
    });
  };

  const handleJoinRoom = (roomIdOrCode: string, pwd?: string) => {
    setError(null);
    socket.emit('room:join', { roomIdOrCode, password: pwd }, (res) => {
      if (res.ok && res.room) {
        setLockedRoomTarget(null);
        setJoinPassword('');
        onEnteredRoom(res.room);
      } else {
        setError(res.error || 'Odaya katılınamadı.');
      }
    });
  };

  const handleCardJoin = (r: RoomSummary) => {
    if (r.hasPassword) {
      setLockedRoomTarget(r);
      setJoinPassword('');
    } else {
      handleJoinRoom(r.id);
    }
  };

  const handleQuickJoin = () => {
    const candidates = rooms
      .filter(
        (r) =>
          !r.hasPassword &&
          r.mode === 'CUSTOM' &&
          r.playerCount < r.maxTotalPlayers &&
          checkUserRoomEligibility(user, r.skillTier)
      )
      .sort((a, b) => {
        if (b.playerCount !== a.playerCount) return b.playerCount - a.playerCount;
        return Number(Boolean(b.fillWithBots)) - Number(Boolean(a.fillWithBots));
      });

    if (candidates[0]) {
      handleJoinRoom(candidates[0].id);
    } else if (rooms[0]) {
      handleCardJoin(rooms[0]);
    } else {
      setShowCreate(true);
    }
  };

  const totalOnlineInRooms = rooms.reduce((sum, r) => sum + r.playerCount + r.spectatorCount, 0);

  const matchesFilter = (r: RoomSummary) => {
    const q = search.trim().toLowerCase();
    if (
      q &&
      !r.name.toLowerCase().includes(q) &&
      !r.code.toLowerCase().includes(q) &&
      !r.hostName.toLowerCase().includes(q)
    ) {
      return false;
    }
    if (filter === 'OPEN_TIER') return r.skillTier === 'OPEN';
    if (filter === 'ACEMI') return r.skillTier === 'ACEMI';
    if (filter === 'ORTA') return r.skillTier === 'ORTA';
    if (filter === 'PRO') return r.skillTier === 'PRO';
    if (filter === 'HARDPRO') return r.skillTier === 'HARDPRO';
    if (filter === 'PLAYER') return !r.isOfficial;
    if (filter === 'OPEN') {
      return (
        !r.hasPassword &&
        r.playerCount < r.maxTotalPlayers &&
        checkUserRoomEligibility(user, r.skillTier)
      );
    }
    return true;
  };

  const filtered = rooms.filter(matchesFilter);
  const officialRooms = filtered.filter((r) => r.isOfficial);
  const playerRooms = filtered.filter((r) => !r.isOfficial);

  const filterChips: Array<{
    id: RoomFilter;
    label: string;
    dotColor?: string;
    isSwords?: boolean;
  }> = [
    { id: 'ALL', label: 'Tümü' },
    { id: 'OPEN_TIER', label: 'Er Meydanı', isSwords: true },
    { id: 'ACEMI', label: 'Acemi', dotColor: '#34d399' },
    { id: 'ORTA', label: 'Orta', dotColor: '#facc15' },
    { id: 'PRO', label: 'Pro', dotColor: '#a855f7' },
    { id: 'HARDPRO', label: 'Hardpro', dotColor: '#f43f5e' },
    { id: 'PLAYER', label: 'Oyuncu Odaları' },
    { id: 'OPEN', label: 'Uygun & Boş' },
  ];

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-black text-white">Odalar</h2>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            {rooms.length} Aktif Oda • {totalOnlineInRooms} Oyuncu
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleQuickJoin}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2 text-xs font-black text-slate-950 hover:brightness-110 transition shadow-lg shadow-amber-400/20"
          >
            <Zap className="h-3.5 w-3.5 fill-current" /> Hızlı Katıl
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 transition shadow-lg shadow-emerald-500/20"
          >
            <Plus className="h-4 w-4" /> Oda Kur
          </button>
          <button
            type="button"
            onClick={fetchRooms}
            className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white transition"
            title="Yenile"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Compact Search + Code + Filter Bar */}
      <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424]/90 p-3.5 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <div className="md:col-span-2 relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Oda adı, kurucu veya kod ara..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950/75 pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (joinCode.trim()) handleJoinRoom(joinCode.trim());
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              maxLength={8}
              placeholder="ODA KODU (TR3V3A)"
              className="flex-1 rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 text-xs font-mono uppercase text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition"
            >
              Katıl
            </button>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {filterChips.map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'border border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                {chip.isSwords && (
                  <Swords
                    className={`h-3.5 w-3.5 ${active ? 'text-slate-950' : 'text-amber-400'}`}
                  />
                )}
                {chip.dotColor && (
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: active ? '#0f172a' : chip.dotColor,
                      boxShadow: active ? undefined : `0 0 6px ${chip.dotColor}88`,
                    }}
                  />
                )}
                <span>{chip.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* SECTION 1: RESMİ PUBLİC ODALAR (7/24) */}
      {officialRooms.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-amber-300">
              <Sparkles className="h-3.5 w-3.5" /> Resmi Public Odalar (7/24)
            </span>
            <span className="text-[11px] text-slate-500">
              Kazanan sahada kalır • 30 sn kaptan seçimi
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {officialRooms.map((r) => (
              <RoomCard
                key={r.id}
                room={r}
                eligible={checkUserRoomEligibility(user, r.skillTier)}
                onJoin={handleCardJoin}
              />
            ))}
          </div>
        </section>
      )}

      {/* SECTION 2: OYUNCU ODALARI */}
      {filter === 'ALL' || filter === 'PLAYER' || filter === 'OPEN' ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-slate-300">
              <Users className="h-3.5 w-3.5 text-emerald-400" /> Oyuncu Odaları ({playerRooms.length})
            </span>
          </div>

          {playerRooms.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {playerRooms.map((r) => (
                <RoomCard
                  key={r.id}
                  room={r}
                  eligible={checkUserRoomEligibility(user, r.skillTier)}
                  onJoin={handleCardJoin}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-800 bg-[#0c1322]/60 px-5 py-4">
              <div className="text-xs text-slate-400">
                Şu an oyuncu tarafından açılmış özel oda yok. Kendi kurallarınla oda kurup kodla arkadaşlarını çağırabilirsin.
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 transition"
              >
                <Plus className="h-3.5 w-3.5" /> Oda Kur
              </button>
            </div>
          )}
        </section>
      ) : null}

      {/* Create Room Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShowCreate(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0e1524] p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-black text-white">Yeni Oda Kur</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRoom} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Oda Adı</label>
                <input
                  type="text"
                  required
                  maxLength={36}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2 text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Şifre (İsteğe bağlı)
                </label>
                <input
                  type="password"
                  maxLength={24}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Boş bırakırsan herkese açık olur"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2 text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {canCreateCvc && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Oda Türü</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMode('CUSTOM')}
                      className={`rounded-xl border py-2 text-xs font-semibold transition ${
                        mode === 'CUSTOM'
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                    >
                      Public / Özel
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('CVC')}
                      className={`rounded-xl border py-2 text-xs font-semibold transition ${
                        mode === 'CVC'
                          ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                    >
                      Kulüp Maçı
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Format</label>
                  <select
                    value={maxPlayersPerTeam}
                    onChange={(e) => {
                      const val = Number(e.target.value) as 1 | 2 | 3 | 5;
                      setMaxPlayersPerTeam(val);
                      if (val === 5) setStadiumSize('stadium');
                      else if (val === 3) setStadiumSize('big');
                      else if (val === 2) setStadiumSize('classic');
                      else setStadiumSize('small');
                    }}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value={1}>1v1</option>
                    <option value={2}>2v2</option>
                    <option value={3}>3v3</option>
                    <option value={5}>5v5</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Saha Boyutu</label>
                  <select
                    value={stadiumSize}
                    onChange={(e) => setStadiumSize(e.target.value as StadiumSize)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="small">Küçük (1v1)</option>
                    <option value="classic">Klasik (2v2)</option>
                    <option value="big">Büyük (3v3)</option>
                    <option value="stadium">Stadyum (5v5)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Skor Limiti</label>
                  <select
                    value={scoreLimit}
                    onChange={(e) => setScoreLimit(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value={3}>3 Gol</option>
                    <option value={5}>5 Gol</option>
                    <option value={7}>7 Gol</option>
                    <option value={0}>Sınırsız</option>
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
                    <option value={180}>3 Dakika</option>
                    <option value={300}>5 Dakika</option>
                    <option value={420}>7 Dakika</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Stadyum Teması</label>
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

              {/* Public Skill Tier + Auto-Play & Bot Fill Options */}
              {mode === 'CUSTOM' && (
                <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Seviye Kategorisi</label>
                    <select
                      value={skillTier}
                      onChange={(e) => setSkillTier(e.target.value as PublicSkillTier)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                    >
                      {(Object.keys(PUBLIC_SKILL_TIERS) as PublicSkillTier[]).map((t) => (
                        <option key={t} value={t}>
                          {PUBLIC_SKILL_TIERS[t].label} ({PUBLIC_SKILL_TIERS[t].rangeLabel})
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="flex items-center justify-between gap-3 cursor-pointer text-xs border-t border-slate-800 pt-2">
                    <div>
                      <div className="font-bold text-white">Kazanan Sahada & Oto-Sıra</div>
                      <div className="text-[11px] text-slate-400">
                        Bekleyenler sırayla girer, eksik kalırsa kaptan 30 sn seçim yapar
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoPlay}
                      onChange={(e) => {
                        setAutoPlay(e.target.checked);
                        if (!e.target.checked) setFillWithBots(false);
                      }}
                      className="h-4 w-4 accent-amber-400"
                    />
                  </label>

                  {autoPlay && (
                    <label className="flex items-center justify-between gap-3 cursor-pointer text-xs border-t border-slate-800 pt-2">
                      <div>
                        <div className="font-bold text-cyan-300">Eksiklere Bot Ekle</div>
                        <div className="text-[11px] text-slate-400">
                          Gerçek oyuncu katıldıkça botlar otomatik çıkar
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={fillWithBots}
                        onChange={(e) => setFillWithBots(e.target.checked)}
                        className="h-4 w-4 accent-cyan-400"
                      />
                    </label>
                  )}
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-400 transition"
              >
                Odayı Oluştur ve Katıl
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Password Prompt Modal */}
      {lockedRoomTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setLockedRoomTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#0e1524] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-400 font-bold mb-2">
              <KeyRound className="h-5 w-5" /> Şifreli Oda
            </div>
            <p className="text-xs text-slate-400 mb-4">
              <strong className="text-white">{lockedRoomTarget.name}</strong> odasına girmek için şifreyi gir.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleJoinRoom(lockedRoomTarget.id, joinPassword);
              }}
              className="space-y-3"
            >
              <input
                type="password"
                autoFocus
                value={joinPassword}
                onChange={(e) => setJoinPassword(e.target.value)}
                placeholder="Oda şifresi..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLockedRoomTarget(null)}
                  className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-300"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  Odaya Gir
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
