import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  Check,
  Crown,
  Megaphone,
  MessageSquareOff,
  Play,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  RANK_STEPS,
  type AdminOverviewDTO,
  type AdminSecurityLogDTO,
  type AdminUserRowDTO,
  type RankedMode,
  type RoomSummary,
  type TournamentSummary,
  type UserProfile,
} from '@haxarena/shared';
import { api } from '../services/api';

type AdminTab = 'overview' | 'users' | 'rooms' | 'tournaments' | 'security';

interface AdminViewProps {
  currentUser: UserProfile;
  onInspectPlayer: (username: string) => void;
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}s ${m}dk`;
  return `${m}dk`;
}

export function AdminView({ currentUser, onInspectPlayer }: AdminViewProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewDTO | null>(null);
  const [users, setUsers] = useState<AdminUserRowDTO[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [tournaments, setTournaments] = useState<TournamentSummary[]>([]);
  const [logs, setLogs] = useState<AdminSecurityLogDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Announcement form
  const [announcementText, setAnnouncementText] = useState('');
  const [sendingAnnouncement, setSendingAnnouncement] = useState(false);

  // Selected user moderation modal
  const [selectedUser, setSelectedUser] = useState<AdminUserRowDTO | null>(null);
  const [banReason, setBanReason] = useState('');
  const [muteMins, setMuteMins] = useState(15);
  const [champStreak, setChampStreak] = useState(1);
  const [rankMode, setRankMode] = useState<RankedMode>('RANKED_3V3');
  const [rankIdx, setRankIdx] = useState(0);
  const [rankRp, setRankRp] = useState(0);
  const [busyAction, setBusyAction] = useState(false);

  const flashNotice = (msg: string) => {
    setError(null);
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 4000);
  };

  const loadTabData = async (activeTab: AdminTab = tab, q = userSearch) => {
    setLoading(true);
    setError(null);
    try {
      if (activeTab === 'overview') {
        const data = await api.adminGetOverview();
        setOverview(data);
      } else if (activeTab === 'users') {
        const data = await api.adminListUsers(q);
        setUsers(data.users);
      } else if (activeTab === 'rooms') {
        const data = await api.adminListRooms();
        setRooms(data.rooms);
      } else if (activeTab === 'tournaments') {
        const data = await api.adminListTournaments();
        setTournaments(data.tournaments);
      } else if (activeTab === 'security') {
        const data = await api.adminGetSecurityLogs();
        setLogs(data.logs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Veriler yüklenemedi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTabData(tab);
  }, [tab]);

  const openModerate = (u: AdminUserRowDTO) => {
    setSelectedUser(u);
    setBanReason(u.banReason || '');
    setMuteMins(15);
    setChampStreak(Math.max(1, u.championStreak || 1));
    setRankMode('RANKED_3V3');
    setRankIdx(u.rank3v3Index);
    setRankRp(u.rp3v3);
  };

  const runModeration = async (
    body: Parameters<typeof api.adminModerateUser>[1]
  ) => {
    if (!selectedUser || busyAction) return;
    setBusyAction(true);
    setError(null);
    try {
      const res = await api.adminModerateUser(selectedUser.id, body);
      flashNotice(res.message);
      const refreshed = await api.adminListUsers(userSearch);
      setUsers(refreshed.users);
      const updated = refreshed.users.find((x) => x.id === selectedUser.id) ?? null;
      setSelectedUser(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem başarısız.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteUser = async (u: AdminUserRowDTO) => {
    if (
      !window.confirm(
        `"${u.username}" hesabını kalıcı olarak silmek istediğine emin misin? Bu işlem geri alınamaz.`
      )
    ) {
      return;
    }
    setBusyAction(true);
    setError(null);
    try {
      const res = await api.adminDeleteUser(u.id);
      flashNotice(res.message);
      setSelectedUser(null);
      await loadTabData('users', userSearch);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hesap silinemedi.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcementText.trim() || sendingAnnouncement) return;
    setSendingAnnouncement(true);
    setError(null);
    try {
      await api.adminSendAnnouncement(announcementText.trim());
      setAnnouncementText('');
      flashNotice('Genel duyuru tüm çevrimiçi oyunculara gönderildi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Duyuru gönderilemedi.');
    } finally {
      setSendingAnnouncement(false);
    }
  };

  const handleCloseRoom = async (room: RoomSummary) => {
    setError(null);
    try {
      await api.adminCloseRoom(room.id);
      flashNotice(
        room.isOfficial
          ? `${room.name} odası sıfırlandı.`
          : `${room.name} odası kapatıldı.`
      );
      await loadTabData('rooms');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Oda işlemi başarısız.');
    }
  };

  const handleForceStartTournament = async (t: TournamentSummary) => {
    setError(null);
    try {
      await api.adminForceStartTournament(t.id);
      flashNotice(`${t.name} başlatıldı.`);
      await loadTabData('tournaments');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Turnuva başlatılamadı.');
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Genel Bakış', icon: <Activity className="h-3.5 w-3.5" /> },
    { id: 'users', label: 'Üyeler', icon: <Users className="h-3.5 w-3.5" /> },
    { id: 'rooms', label: 'Canlı Odalar', icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
    { id: 'tournaments', label: 'Turnuvalar', icon: <Trophy className="h-3.5 w-3.5" /> },
    { id: 'security', label: 'Güvenlik', icon: <ShieldAlert className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-300">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-black tracking-tight text-white">Yönetim Paneli</h2>
            <p className="text-[11px] text-slate-400">
              Yetkili: <span className="font-bold text-white">{currentUser.username}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950/85 p-1 text-xs overflow-x-auto">
            {navItems.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setTab(n.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition whitespace-nowrap ${
                  tab === n.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {n.icon}
                <span>{n.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadTabData(tab)}
            className="rounded-xl border border-slate-800 bg-[#0d1424] p-2 text-slate-400 hover:text-white transition"
            title="Yenile"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-300">
          <Check className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ============ TAB 1: OVERVIEW ============ */}
      {tab === 'overview' && overview && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Çevrimiçi
              </div>
              <div className="mt-1.5 text-2xl font-black font-mono text-emerald-400">
                {overview.onlineCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {overview.activeRoomsCount} aktif oda
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Toplam Üye
              </div>
              <div className="mt-1.5 text-2xl font-black font-mono text-white">
                {overview.totalUsers}
              </div>
              <div className="text-[11px] text-emerald-400/90 mt-0.5">
                +{overview.registeredToday} bugün
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Kulüp & Maç
              </div>
              <div className="mt-1.5 text-2xl font-black font-mono text-amber-300">
                {overview.totalClubs}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {overview.totalMatches} tamamlanan maç
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Sunucu Durumu
              </div>
              <div className="mt-1.5 text-2xl font-black font-mono text-cyan-300">
                {overview.memoryMb} MB
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Açık: {formatUptime(overview.uptimeSec)} • {overview.suspiciousCount} güvenlik kaydı
              </div>
            </div>
          </div>

          {/* Live System Announcement Broadcaster */}
          <form
            onSubmit={handleSendAnnouncement}
            className="rounded-2xl border border-amber-400/30 bg-gradient-to-br from-[#141a2c] to-[#0b101d] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
                <Megaphone className="h-4 w-4" /> Canlı Genel Duyuru Yayınla
              </span>
              <span className="text-[11px] text-slate-500">
                Üst bildirim + Genel Sohbet
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                maxLength={220}
                placeholder="Örn: Kulüpler Kupası 10 dakika içinde başlıyor..."
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!announcementText.trim() || sendingAnnouncement}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300 disabled:opacity-40 transition"
              >
                <Megaphone className="h-3.5 w-3.5" />
                {sendingAnnouncement ? 'Gönderiliyor...' : 'Yayınla'}
              </button>
            </div>
          </form>

          {/* Season Info */}
          <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div>
              <div className="text-slate-400">Aktif Sezon</div>
              <div className="text-base font-black text-white mt-0.5">
                {overview.activeSeason.name}
              </div>
            </div>
            <div className="font-mono text-slate-300">
              Kalan süre:{' '}
              <strong className="text-amber-300">{overview.activeSeason.daysRemaining} gün</strong>
            </div>
          </div>
        </div>
      )}

      {/* ============ TAB 2: USERS & MODERATION ============ */}
      {tab === 'users' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadTabData('users', userSearch);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Kullanıcı adı veya kulüp ara..."
                className="w-full rounded-xl border border-slate-800 bg-[#0d1424] pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              Ara
            </button>
          </form>

          <div className="overflow-x-auto rounded-2xl border border-slate-800/90 bg-[#0d1424]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/60 text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3">Oyuncu</th>
                  <th className="px-4 py-3">Durum</th>
                  <th className="px-4 py-3">3v3 Lig / MMR</th>
                  <th className="px-4 py-3">5v5 Lig / MMR</th>
                  <th className="px-4 py-3 text-right">Kariyer</th>
                  <th className="px-4 py-3 text-right">Kayıt</th>
                  <th className="px-4 py-3 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-900/40 transition">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="relative flex h-7 w-7 items-center justify-center rounded-full border-2 text-[10px] font-black text-white bg-slate-900 shrink-0"
                          style={{ borderColor: u.avatarColor }}
                        >
                          {u.jerseyNumber}
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-slate-950 ${
                              u.isOnline ? 'bg-emerald-400' : 'bg-slate-600'
                            }`}
                          />
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5">
                            {u.clubTag && (
                              <span className="font-mono text-[10px] font-bold text-slate-400">
                                [{u.clubTag}]
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onInspectPlayer(u.username)}
                              className="font-bold text-white hover:text-amber-300 transition"
                            >
                              {u.username}
                            </button>
                            {u.isAdmin && (
                              <span className="rounded bg-rose-500/20 border border-rose-500/40 px-1.5 py-0.2 text-[9px] font-black text-rose-300">
                                ADMİN
                              </span>
                            )}
                          </div>
                          {u.championStreak > 0 && (
                            <div className="text-[10px] text-amber-300 font-mono">
                              Aktif Kupa ×{u.championStreak}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {u.isBanned ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-red-500/15 border border-red-500/40 px-2 py-0.5 text-[10px] font-bold text-red-300">
                          <Ban className="h-3 w-3" /> Yasaklı
                        </span>
                      ) : u.mutedUntil ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                          <MessageSquareOff className="h-3 w-3" /> Susturuldu
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {u.isOnline ? 'Çevrimiçi' : 'Normal'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <div className="text-white font-semibold">{u.rank3v3Label}</div>
                      <div className="text-[10px] text-slate-500">
                        {u.rp3v3} RP • MMR {u.mmr3v3}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <div className="text-white font-semibold">{u.rank5v5Label}</div>
                      <div className="text-[10px] text-slate-500">
                        {u.rp5v5} RP • MMR {u.mmr5v5}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-300">
                      <span className="text-emerald-400">{u.wins}G</span> /{' '}
                      <span className="text-rose-400">{u.losses}M</span>
                      <div className="text-[10px] text-slate-500">{u.goals} gol</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-500">
                      {new Date(u.createdAt).toLocaleDateString('tr-TR')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openModerate(u)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:border-amber-400/60 hover:text-white transition"
                      >
                        Yönet
                      </button>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      Eşleşen üye bulunamadı.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============ TAB 3: LIVE ROOMS ============ */}
      {tab === 'rooms' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {rooms.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-4 flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-bold text-amber-300">#{r.code}</span>
                  <span className="text-sm font-black text-white truncate">{r.name}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                  <span>{r.mode}</span>
                  <span>•</span>
                  <span>
                    {r.playerCount}/{r.maxTotalPlayers} oyuncu
                  </span>
                  <span>•</span>
                  <span>
                    {r.redScore}-{r.blueScore} ({r.phase})
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCloseRoom(r)}
                className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/20 transition"
              >
                <Trash2 className="h-3.5 w-3.5" /> {r.isOfficial ? 'Sıfırla' : 'Kapat'}
              </button>
            </div>
          ))}
          {rooms.length === 0 && (
            <div className="col-span-full rounded-2xl border border-dashed border-slate-800 p-10 text-center text-xs text-slate-500">
              Aktif oda yok.
            </div>
          )}
        </div>
      )}

      {/* ============ TAB 4: TOURNAMENTS ============ */}
      {tab === 'tournaments' && (
        <div className="space-y-3">
          {tournaments.map((t) => (
            <div
              key={t.id}
              className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    {t.format}
                  </span>
                  <span className="text-sm font-black text-white">{t.name}</span>
                </div>
                <div className="mt-1 text-xs font-mono text-slate-400">
                  Durum: {t.status} • Kayıtlı: {t.playerCount} oyuncu ({t.entryCount}/{t.maxEntries})
                </div>
              </div>
              {t.status === 'REGISTERING' && (
                <button
                  type="button"
                  onClick={() => void handleForceStartTournament(t)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 transition"
                >
                  <Play className="h-3.5 w-3.5 fill-current" /> Şimdi Başlat
                </button>
              )}
            </div>
          ))}
          {tournaments.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-800 p-10 text-center text-xs text-slate-500">
              Aktif turnuva yok.
            </div>
          )}
        </div>
      )}

      {/* ============ TAB 5: SECURITY / ANTI-BOOST LOGS ============ */}
      {tab === 'security' && (
        <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] overflow-hidden">
          {logs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Şüpheli maç veya AFK ihlali kaydı yok.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {logs.map((l) => (
                <div key={l.id} className="px-5 py-3.5 text-xs flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                        {l.reason}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">{l.mode}</span>
                    </div>
                    <div className="text-slate-300 mt-1">{l.details}</div>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {new Date(l.createdAt).toLocaleString('tr-TR')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ============ USER MODERATION MODAL ============ */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setSelectedUser(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#0e1524] p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-black text-white">{selectedUser.username}</h3>
                <p className="text-[11px] text-slate-400 font-mono">
                  3v3: {selectedUser.rank3v3Label} (MMR {selectedUser.mmr3v3}) • 5v5:{' '}
                  {selectedUser.rank5v5Label} (MMR {selectedUser.mmr5v5})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Role + Quick Actions */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busyAction}
                onClick={() =>
                  void runModeration({ action: 'SET_ADMIN', isAdmin: !selectedUser.isAdmin })
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/20 disabled:opacity-40"
              >
                <Shield className="h-3.5 w-3.5" />
                {selectedUser.isAdmin ? 'Admin Yetkisini Al' : 'Admin Yetkisi Ver'}
              </button>

              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleDeleteUser(selectedUser)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 py-2.5 text-xs font-bold text-red-300 hover:bg-red-500/20 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" /> Hesabı Sil
              </button>
            </div>

            {/* Mute */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-slate-200">Sohbet Susturma (Mute)</div>
              <div className="flex flex-wrap items-center gap-2">
                {[15, 60, 1440].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMuteMins(m)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold border ${
                      muteMins === m
                        ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                        : 'border-slate-800 bg-slate-900 text-slate-400'
                    }`}
                  >
                    {m === 1440 ? '24 Saat' : m === 60 ? '1 Saat' : '15 Dk'}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    void runModeration({ action: 'MUTE', durationMinutes: muteMins })
                  }
                  className="ml-auto rounded-lg bg-amber-400 px-3 py-1 text-xs font-black text-slate-950 hover:bg-amber-300"
                >
                  Sustur
                </button>
                {selectedUser.mutedUntil && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void runModeration({ action: 'UNMUTE' })}
                    className="rounded-lg border border-emerald-500/40 px-2.5 py-1 text-xs font-bold text-emerald-300"
                  >
                    Kaldır
                  </button>
                )}
              </div>
            </div>

            {/* Ban / Unban */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-slate-200">Hesap Yasaklama (Ban)</div>
              {selectedUser.isBanned ? (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void runModeration({ action: 'UNBAN' })}
                  className="w-full rounded-xl bg-emerald-500 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400"
                >
                  Yasağı Kaldır
                </button>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={banReason}
                    onChange={(e) => setBanReason(e.target.value)}
                    placeholder="Ban sebebi (opsiyonel)..."
                    className="flex-1 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-white focus:border-red-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void runModeration({ action: 'BAN', reason: banReason })}
                    className="rounded-lg bg-red-500 px-4 py-1.5 text-xs font-black text-white hover:bg-red-400"
                  >
                    Banla
                  </button>
                </div>
              )}
            </div>

            {/* 24h Champion Cup Grant */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Crown className="h-3.5 w-3.5 text-amber-400" /> 24s Şampiyon Kupası (Seri)
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={champStreak}
                  onChange={(e) => setChampStreak(Math.max(1, Number(e.target.value) || 1))}
                  className="w-20 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                />
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    void runModeration({ action: 'GRANT_CHAMPION', streak: champStreak })
                  }
                  className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-300"
                >
                  Kupa Ver (×{champStreak})
                </button>
                {selectedUser.championStreak > 0 && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void runModeration({ action: 'CLEAR_CHAMPION' })}
                    className="ml-auto rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
                  >
                    Temizle
                  </button>
                )}
              </div>
            </div>

            {/* Manual Rank Adjust */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-slate-200">Lig Düzenleme</div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={rankMode}
                  onChange={(e) => setRankMode(e.target.value as RankedMode)}
                  className="rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-white"
                >
                  <option value="RANKED_3V3">3v3</option>
                  <option value="RANKED_5V5">5v5</option>
                </select>
                <select
                  value={rankIdx}
                  onChange={(e) => setRankIdx(Number(e.target.value))}
                  className="rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-white"
                >
                  {RANK_STEPS.map((st) => (
                    <option key={st.index} value={st.index}>
                      {st.label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={rankRp}
                  onChange={(e) => setRankRp(Math.max(0, Math.min(99, Number(e.target.value) || 0)))}
                  placeholder="RP"
                  className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                />
              </div>
              <button
                type="button"
                disabled={busyAction}
                onClick={() =>
                  void runModeration({
                    action: 'SET_RANK',
                    mode: rankMode,
                    rankIndex: rankIdx,
                    rp: rankRp,
                  })
                }
                className="w-full rounded-lg border border-emerald-500/40 bg-emerald-500/15 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
              >
                Ligi Güncelle
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
