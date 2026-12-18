import { useEffect, useRef, useState } from 'react';
import {
  Award,
  Check,
  Crown,
  Lock,
  LogOut,
  Mail,
  Medal,
  Plus,
  Search,
  Send,
  Settings,
  Shield,
  Sparkles,
  Star,
  Swords,
  Trash2,
  Trophy,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import {
  CLUB_MILESTONES,
  getClubTierInfo,
  getRankStep,
  type ClubChatMessage,
  type ClubDetail,
  type ClubInviteDTO,
  type ClubRole,
  type ClubSummary,
  type RoomState,
  type UserProfile,
} from '@haxarena/shared';
import { api } from '../services/api';
import type { TypedSocket } from '../services/socket';
import { ClubShield } from '../components/ClubShield';
import { LeagueCrest } from '../components/LeagueCrest';

interface ClubsViewProps {
  socket: TypedSocket;
  user: UserProfile;
  onProfileUpdated: (profile: UserProfile) => void;
  onEnteredRoom: (room: RoomState) => void;
  onOpenTournament?: () => void;
  onRequireLogin?: () => void;
}

type ClubSubTab = 'roster' | 'showcase' | 'requests' | 'settings' | 'browse';

export function ClubsView({
  socket,
  user,
  onProfileUpdated,
  onEnteredRoom,
  onOpenTournament,
  onRequireLogin,
}: ClubsViewProps) {
  const [subTab, setSubTab] = useState<ClubSubTab>(user.club ? 'roster' : 'browse');
  const [clubs, setClubs] = useState<ClubSummary[]>([]);
  const [search, setSearch] = useState('');
  const [myClub, setMyClub] = useState<ClubDetail | null>(null);
  const [invites, setInvites] = useState<ClubInviteDTO[]>([]);
  const [messages, setMessages] = useState<ClubChatMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [inviteUsername, setInviteUsername] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create Club Modal
  const [showCreate, setShowCreate] = useState(false);
  const [cName, setCName] = useState('');
  const [cTag, setCTag] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cPrimary, setCPrimary] = useState('#ef4444');
  const [cSecondary, setCSecondary] = useState('#facc15');

  // Edit Club Form
  const [eName, setEName] = useState('');
  const [eTag, setETag] = useState('');
  const [eDesc, setEDesc] = useState('');
  const [ePrimary, setEPrimary] = useState('#ef4444');
  const [eSecondary, setESecondary] = useState('#facc15');

  // Apply Modal
  const [applyTarget, setApplyTarget] = useState<ClubSummary | null>(null);
  const [applyMsg, setApplyMsg] = useState('');

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const loadClubs = async (query = search) => {
    try {
      const res = await api.listClubs(query);
      setClubs(res.clubs);
    } catch (err) {
      console.error(err);
    }
  };

  const loadMyClub = async (clubId: string) => {
    try {
      const [detailRes, msgRes] = await Promise.all([
        api.getClubDetail(clubId),
        api.getClubMessages(clubId),
      ]);
      setMyClub(detailRes.club);
      setEName(detailRes.club.name);
      setETag(detailRes.club.tag);
      setEDesc(detailRes.club.description);
      setEPrimary(detailRes.club.primaryColor);
      setESecondary(detailRes.club.secondaryColor);
      setMessages(msgRes.messages);
    } catch (err) {
      console.error(err);
    }
  };

  const loadInvites = async () => {
    if (user.isGuest) return;
    try {
      const res = await api.getMyInvites();
      setInvites(res.invites);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    void loadClubs('');
    void loadInvites();
  }, [user.id, user.isGuest]);

  useEffect(() => {
    if (user.club) {
      void loadMyClub(user.club.id);
      setSubTab((prev) => (prev === 'browse' ? 'roster' : prev));
    } else {
      setMyClub(null);
      setMessages([]);
      setSubTab('browse');
    }
  }, [user.club?.id]);

  // Real-time Club Chat Socket subscription
  useEffect(() => {
    const clubId = user.club?.id;
    if (!clubId) return;

    socket.emit('club:joinChannel', clubId);
    const onMessage = (msg: ClubChatMessage) => {
      if (msg.clubId === clubId) {
        setMessages((prev) => [...prev.slice(-100), msg]);
      }
    };
    socket.on('club:message', onMessage);
    return () => {
      socket.emit('club:leaveChannel', clubId);
      socket.off('club:message', onMessage);
    };
  }, [socket, user.club?.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleCreateClub = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.createClub({
        name: cName,
        tag: cTag.toUpperCase(),
        description: cDesc,
        primaryColor: cPrimary,
        secondaryColor: cSecondary,
      });
      onProfileUpdated(res.profile);
      setMyClub(res.club);
      setShowCreate(false);
      setSubTab('roster');
      void loadClubs('');
      flashNotice(`[${res.club.tag}] ${res.club.name} kulübü kuruldu!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kulüp kurulamadı.');
    }
  };

  const handleUpdateClub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myClub) return;
    setError(null);
    try {
      const res = await api.updateClub(myClub.id, {
        name: eName,
        tag: eTag.toUpperCase(),
        description: eDesc,
        primaryColor: ePrimary,
        secondaryColor: eSecondary,
      });
      setMyClub(res.club);
      const meRes = await api.me();
      onProfileUpdated(meRes.user);
      void loadClubs('');
      flashNotice('Kulüp bilgileri güncellendi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Güncelleme başarısız.');
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyTarget) return;
    setError(null);
    try {
      await api.applyToClub(applyTarget.id, applyMsg);
      setApplyTarget(null);
      setApplyMsg('');
      flashNotice(`[${applyTarget.tag}] kulübüne başvuru gönderildi.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Başvuru gönderilemedi.');
    }
  };

  const handleApplicationAction = async (appId: string, action: 'ACCEPT' | 'REJECT') => {
    if (!myClub) return;
    setError(null);
    try {
      await api.handleApplication(myClub.id, appId, action);
      await loadMyClub(myClub.id);
      flashNotice(action === 'ACCEPT' ? 'Başvuru onaylandı.' : 'Başvuru reddedildi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem başarısız.');
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myClub || !inviteUsername.trim()) return;
    setError(null);
    try {
      await api.inviteToClub(myClub.id, inviteUsername.trim());
      setInviteUsername('');
      await loadMyClub(myClub.id);
      flashNotice('Kulüp daveti gönderildi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Davet gönderilemedi.');
    }
  };

  const handleRespondInvite = async (inviteId: string, action: 'ACCEPT' | 'REJECT') => {
    setError(null);
    try {
      const res = await api.respondToInvite(inviteId, action);
      if (res.profile) onProfileUpdated(res.profile);
      await loadInvites();
      void loadClubs('');
      flashNotice(action === 'ACCEPT' ? 'Kulübe katıldın!' : 'Davet reddedildi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Davet yanıtlanamadı.');
    }
  };

  const handleRoleChange = async (memberId: string, role: ClubRole) => {
    if (!myClub) return;
    setError(null);
    try {
      await api.updateMemberRole(myClub.id, memberId, role);
      const meRes = await api.me();
      onProfileUpdated(meRes.user);
      await loadMyClub(myClub.id);
      flashNotice('Rol güncellendi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rol değiştirilemedi.');
    }
  };

  const handleKickMember = async (memberId: string) => {
    if (!myClub) return;
    setError(null);
    try {
      await api.kickClubMember(myClub.id, memberId);
      await loadMyClub(myClub.id);
      flashNotice('Üye kulüpten çıkarıldı.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Üye çıkarılamadı.');
    }
  };

  const handleLeaveClub = async () => {
    if (!myClub) return;
    setError(null);
    try {
      const res = await api.leaveClub(myClub.id);
      onProfileUpdated(res.profile);
      setMyClub(null);
      setSubTab('browse');
      void loadClubs('');
      flashNotice('Kulüpten ayrıldın.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ayrılma işlemi başarısız.');
    }
  };

  const handleDisbandClub = async () => {
    if (!myClub) return;
    if (!window.confirm(`[${myClub.tag}] ${myClub.name} kulübünü kalıcı olarak kapatmak istiyor musun?`)) {
      return;
    }
    setError(null);
    try {
      const res = await api.disbandClub(myClub.id);
      onProfileUpdated(res.profile);
      setMyClub(null);
      setSubTab('browse');
      void loadClubs('');
      flashNotice('Kulüp kapatıldı.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kulüp kapatılamadı.');
    }
  };

  const handleStartClubMatch = () => {
    if (!myClub) return;
    setError(null);
    socket.emit(
      'room:create',
      {
        name: `[${myClub.tag}] 5v5 Kulüp Maçı`,
        maxPlayersPerTeam: 5,
        stadiumSize: 'stadium',
        stadiumTheme: 'night_arena',
        scoreLimit: 5,
        timeLimitSec: 240,
        mode: 'CVC',
      },
      (res) => {
        if (res.ok && res.room) onEnteredRoom(res.room);
        else setError(res.error || 'Kulüp maçı açılamadı.');
      }
    );
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!myClub || !chatText.trim()) return;
    const text = chatText.trim();
    setChatText('');
    socket.emit('club:sendMessage', { clubId: myClub.id, content: text }, (res) => {
      if (res && !res.ok && res.error) setError(res.error);
    });
  };

  const isLeader = user.clubRole === 'LEADER';
  const canManage = user.clubRole === 'LEADER' || user.clubRole === 'CAPTAIN';
  const tierInfo = myClub ? getClubTierInfo(myClub.points) : null;
  const unlockedKeys = new Set(myClub?.rewards.map((r) => r.rewardKey) ?? []);
  const cupRewards = myClub?.rewards.filter((r) => r.category === 'CUP' || r.category === 'MEDAL') ?? [];

  return (
    <div className="space-y-5">
      {/* Guest Notice */}
      {user.isGuest && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5">
          <div className="flex items-center gap-3">
            <Lock className="h-5 w-5 text-amber-400 shrink-0" />
            <div className="text-xs font-bold text-amber-200">
              Kulüp kurmak, katılmak ve 21:00 Kulüpler Kupasında oynamak için hesapla giriş yap.
            </div>
          </div>
          {onRequireLogin && (
            <button
              type="button"
              onClick={onRequireLogin}
              className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300"
            >
              Giriş / Kayıt
            </button>
          )}
        </div>
      )}

      {/* Pending Invites Strip */}
      {invites.length > 0 && (
        <div className="rounded-2xl border border-amber-400/35 bg-amber-400/[0.08] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
            <Mail className="h-4 w-4" /> Kulüp Davetlerin ({invites.length})
          </div>
          <div className="space-y-2">
            {invites.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-amber-300">[{inv.clubTag}]</span>{' '}
                  <strong className="text-white">{inv.clubName}</strong> — davet eden:{' '}
                  <span className="text-slate-300">{inv.inviterUsername}</span>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleRespondInvite(inv.id, 'ACCEPT')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1 font-black text-slate-950 hover:bg-emerald-400"
                  >
                    <Check className="h-3.5 w-3.5" /> Kabul
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRespondInvite(inv.id, 'REJECT')}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1 font-semibold text-slate-300 hover:bg-slate-700"
                  >
                    <X className="h-3.5 w-3.5" /> Reddet
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      {/* ============ IF USER IS IN A CLUB: FULL CLUB HQ ============ */}
      {myClub && tierInfo ? (
        <div className="space-y-5">
          {/* HERO CLUB BANNER */}
          <div
            className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0b1120] shadow-2xl"
            style={{
              boxShadow:
                myClub.points >= 500
                  ? '0 0 36px -12px rgba(250, 204, 21, 0.35)'
                  : `0 0 36px -16px ${myClub.primaryColor}55`,
            }}
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.06]"
              style={{
                backgroundImage: `repeating-linear-gradient(125deg, ${myClub.primaryColor} 0px, ${myClub.primaryColor} 2px, transparent 2px, transparent 34px)`,
              }}
            />
            <div
              className="pointer-events-none absolute -top-24 -left-16 h-64 w-64 rounded-full opacity-25 blur-3xl"
              style={{ backgroundColor: myClub.primaryColor }}
            />
            <div
              className="pointer-events-none absolute -bottom-24 right-8 h-60 w-60 rounded-full opacity-20 blur-3xl"
              style={{ backgroundColor: myClub.secondaryColor }}
            />
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px]"
              style={{
                background: `linear-gradient(90deg, transparent, ${myClub.primaryColor}, ${
                  myClub.points >= 500 ? '#facc15' : myClub.secondaryColor
                }, transparent)`,
              }}
            />

            <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6 px-6 py-6 sm:px-8">
              {/* Left: Evolving SVG Shield + Club Identity & Tier Bar */}
              <div className="flex items-center gap-5 min-w-0">
                <ClubShield
                  tag={myClub.tag}
                  primaryColor={myClub.primaryColor}
                  secondaryColor={myClub.secondaryColor}
                  points={myClub.points}
                  trophies={myClub.trophies}
                  size="xl"
                />

                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="rounded-md border px-2 py-0.5 font-mono text-xs font-black"
                      style={{
                        backgroundColor: `${myClub.primaryColor}28`,
                        borderColor: `${myClub.primaryColor}70`,
                        color: '#ffffff',
                        boxShadow:
                          myClub.points >= 1500 ? `0 0 12px ${myClub.primaryColor}88` : undefined,
                      }}
                    >
                      [{myClub.tag}]
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-black text-white truncate">
                      {myClub.name}
                    </h2>
                    <span
                      className="rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider"
                      style={{
                        backgroundColor: `${tierInfo.current.color}1c`,
                        borderColor: `${tierInfo.current.color}55`,
                        color: tierInfo.current.color,
                      }}
                    >
                      {tierInfo.current.name}
                    </span>
                  </div>

                  {myClub.description && (
                    <p className="text-xs text-slate-300/85 max-w-xl truncate">
                      {myClub.description}
                    </p>
                  )}

                  {/* Stats Row */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono pt-0.5">
                    <span className="font-black text-emerald-400">{myClub.points} Puan</span>
                    <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                      <Trophy className="h-3.5 w-3.5" /> {myClub.trophies} Kupa
                    </span>
                    <span className="text-slate-300">
                      <span className="text-emerald-400">{myClub.wins}G</span> /{' '}
                      <span className="text-rose-400">{myClub.losses}M</span>
                    </span>
                    <span className="text-slate-400">{myClub.memberCount} Üye</span>
                  </div>

                  {/* Compact Club Tier Progress Bar */}
                  <div className="max-w-xs pt-1">
                    <div className="flex justify-between text-[10px] font-mono text-slate-400 mb-1">
                      <span>{tierInfo.current.name}</span>
                      <span>
                        {tierInfo.next
                          ? `${myClub.points} / ${tierInfo.next.minPoints} (${tierInfo.next.name})`
                          : 'Maksimum Seviye'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-950 border border-slate-800">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${tierInfo.progressPercent}%`,
                          backgroundColor: tierInfo.current.color,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Quick Club Actions */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOpenTournament && (
                  <button
                    type="button"
                    onClick={onOpenTournament}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300 transition"
                  >
                    <Trophy className="h-4 w-4" /> Kulüpler Kupası
                  </button>
                )}
                {canManage && (
                  <button
                    type="button"
                    onClick={handleStartClubMatch}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:border-slate-600 hover:text-white transition"
                  >
                    <Swords className="h-3.5 w-3.5" /> Özel Maç
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleLeaveClub()}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-500/20 transition"
                  title="Kulüpten Ayrıl"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Underline Navigation Tabs */}
            <div className="relative flex items-center gap-1 border-t border-white/10 bg-slate-950/55 px-4 sm:px-6 overflow-x-auto">
              {(
                [
                  { id: 'roster', label: `Kadro (${myClub.memberCount})` },
                  { id: 'showcase', label: `Kulüp Vitrini (${myClub.rewards.length})` },
                  ...(canManage
                    ? [
                        {
                          id: 'requests',
                          label: `Başvuru & Davet${
                            myClub.applications.length > 0 ? ` (${myClub.applications.length})` : ''
                          }`,
                        },
                      ]
                    : []),
                  ...(isLeader ? [{ id: 'settings', label: 'Ayarlar' }] : []),
                  { id: 'browse', label: 'Tüm Kulüpler' },
                ] as Array<{ id: ClubSubTab; label: string }>
              ).map((t) => {
                const active = subTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`relative px-4 py-3 text-xs font-extrabold tracking-wide transition whitespace-nowrap ${
                      active ? 'text-amber-300' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.label}
                    {active && (
                      <span className="absolute bottom-0 left-3 right-3 h-[2.5px] rounded-full bg-amber-400 shadow-[0_0_10px_#facc15]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* TWO-COLUMN HQ BODY */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT COLUMN (7/12): Active Tab Content */}
            <div className="lg:col-span-7 space-y-4">
              {/* TAB: KADRO */}
              {subTab === 'roster' && (
                <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] overflow-hidden divide-y divide-slate-800/70 shadow-xl">
                  {myClub.members.map((m) => {
                    const step = getRankStep(m.rankIndex ?? 4);
                    return (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-900/40 transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <span
                              className="flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-black text-white shadow"
                              style={{
                                backgroundColor: myClub.primaryColor,
                                borderColor: m.avatarColor,
                              }}
                            >
                              {m.jerseyNumber}
                            </span>
                            <span
                              title={m.isOnline ? 'Çevrimiçi' : 'Çevrimdışı'}
                              className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0d1424] ${
                                m.isOnline ? 'bg-emerald-400' : 'bg-slate-600'
                              }`}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-white text-sm truncate">
                                {m.username}
                              </span>
                              {m.role === 'LEADER' && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                                  <Crown className="h-3 w-3" /> Başkan
                                </span>
                              )}
                              {m.role === 'CAPTAIN' && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 border border-sky-500/35 px-1.5 py-0.5 text-[10px] font-black text-sky-300">
                                  <Star className="h-3 w-3" /> Kaptan
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] font-mono text-slate-400">
                              <span>
                                <span className="text-emerald-400">{m.wins}G</span> /{' '}
                                <span className="text-rose-400">{m.losses}M</span>
                              </span>
                              <span>•</span>
                              <span className={m.isOnline ? 'text-emerald-400' : 'text-slate-500'}>
                                {m.isOnline ? 'Çevrimiçi' : 'Çevrimdışı'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/80 px-2.5 py-1 text-xs font-bold text-slate-200">
                            <LeagueCrest leagueId={step.league.id} size="xs" />
                            <span>{step.label}</span>
                          </span>

                          {isLeader && m.id !== user.id && (
                            <div className="flex items-center gap-1">
                              {m.role === 'MEMBER' ? (
                                <button
                                  type="button"
                                  onClick={() => void handleRoleChange(m.id, 'CAPTAIN')}
                                  className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-semibold text-sky-300 hover:bg-slate-700"
                                >
                                  Kaptan Yap
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleRoleChange(m.id, 'MEMBER')}
                                  className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-300 hover:bg-slate-700"
                                >
                                  Üye Yap
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleRoleChange(m.id, 'LEADER')}
                                className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-semibold text-amber-300 hover:bg-slate-700"
                                title="Başkanlığı Devret"
                              >
                                Devret
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleKickMember(m.id)}
                                className="rounded-lg p-1.5 text-red-400 hover:bg-red-500/15"
                                title="Kulüpten Çıkar"
                              >
                                <UserMinus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* TAB: KULÜP VİTRİNİ (TROPHY MUSEUM & MILESTONE PERKS) */}
              {subTab === 'showcase' && (
                <div className="space-y-4">
                  {/* Trophy Cabinet */}
                  <div className="rounded-2xl border border-amber-400/25 bg-gradient-to-b from-[#121a2f] to-[#0a101d] p-5 shadow-xl space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-300">
                        <Trophy className="h-4 w-4" /> Kulüp Kupa Müzesi ({myClub.trophies} Kupa)
                      </span>
                      <span className="text-[11px] text-slate-400">21:00 Kupası & Sezon Ödülleri</span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {Array.from({ length: Math.max(6, cupRewards.length) })
                        .slice(0, 6)
                        .map((_, idx) => {
                          const rw = cupRewards[idx];
                          if (rw) {
                            return (
                              <div
                                key={rw.id}
                                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border bg-slate-950/80 p-3.5 text-center"
                                style={{
                                  borderColor: `${rw.accentColor}77`,
                                  boxShadow: `inset 0 -14px 22px -14px ${rw.accentColor}55`,
                                }}
                              >
                                {rw.category === 'CUP' ? (
                                  <Trophy className="h-6 w-6" style={{ color: rw.accentColor }} />
                                ) : (
                                  <Medal className="h-6 w-6" style={{ color: rw.accentColor }} />
                                )}
                                <div className="text-xs font-bold text-white line-clamp-1">
                                  {rw.label}
                                </div>
                                <div className="text-[10px] text-slate-400 line-clamp-1">
                                  {rw.description}
                                </div>
                              </div>
                            );
                          }
                          return (
                            <div
                              key={`empty_cup_${idx}`}
                              className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-800 bg-slate-950/35 p-3.5 text-slate-700"
                            >
                              <Lock className="h-4 w-4 opacity-50" />
                              <span className="text-[10px] font-semibold">Kupa Yuvası</span>
                            </div>
                          );
                        })}
                    </div>
                  </div>

                  {/* Milestone Perks Checklist */}
                  <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-5 space-y-3 shadow-xl">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-200">
                        <Award className="h-4 w-4 text-emerald-400" /> Kulüp Seviye Ödülleri
                      </span>
                      <span className="font-mono text-xs text-emerald-400 font-bold">
                        {myClub.points} Puan
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {CLUB_MILESTONES.map((ms) => {
                        const unlocked = unlockedKeys.has(ms.key);
                        return (
                          <div
                            key={ms.key}
                            className={`flex items-start justify-between gap-2.5 rounded-xl border p-3.5 transition ${
                              unlocked
                                ? 'bg-slate-950/85'
                                : 'border-slate-800/80 bg-slate-950/40 opacity-65'
                            }`}
                            style={{
                              borderColor: unlocked ? `${ms.accentColor}66` : undefined,
                            }}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: ms.accentColor }}
                                />
                                <span className="text-xs font-bold text-white truncate">
                                  {ms.label}
                                </span>
                              </div>
                              <div className="mt-1 text-[11px] text-slate-400">
                                {ms.description}
                              </div>
                            </div>
                            {unlocked ? (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-black text-emerald-300 shrink-0">
                                <Check className="h-3 w-3" /> AÇIK
                              </span>
                            ) : (
                              <Lock className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: BAŞVURU & DAVET */}
              {subTab === 'requests' && canManage && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-5">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-white mb-3">
                      Oyuncu Davet Et
                    </h4>
                    <form onSubmit={handleSendInvite} className="flex gap-2">
                      <input
                        type="text"
                        value={inviteUsername}
                        onChange={(e) => setInviteUsername(e.target.value)}
                        placeholder="Kullanıcı adı..."
                        className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300"
                      >
                        Davet Gönder
                      </button>
                    </form>
                  </div>

                  <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-5 space-y-3">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">
                      Bekleyen Başvurular ({myClub.applications.length})
                    </h4>
                    {myClub.applications.length === 0 ? (
                      <div className="text-xs text-slate-500 py-3">Bekleyen başvuru yok.</div>
                    ) : (
                      myClub.applications.map((a) => (
                        <div
                          key={a.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <div className="font-bold text-white">{a.username}</div>
                            {a.message && (
                              <div className="text-slate-400 mt-0.5">&ldquo;{a.message}&rdquo;</div>
                            )}
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleApplicationAction(a.id, 'ACCEPT')}
                              className="rounded-lg bg-emerald-500 px-3 py-1 font-black text-slate-950 hover:bg-emerald-400"
                            >
                              Onayla
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleApplicationAction(a.id, 'REJECT')}
                              className="rounded-lg bg-slate-800 px-3 py-1 font-semibold text-slate-300 hover:bg-slate-700"
                            >
                              Reddet
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB: AYARLAR */}
              {subTab === 'settings' && isLeader && (
                <form
                  onSubmit={handleUpdateClub}
                  className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-5 space-y-4 text-sm"
                >
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white">
                    <Settings className="h-4 w-4 text-amber-400" /> Kulüp Ayarları
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Kulüp Adı</label>
                      <input
                        type="text"
                        value={eName}
                        onChange={(e) => setEName(e.target.value)}
                        maxLength={32}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Etiket (2-4 Harf)</label>
                      <input
                        type="text"
                        value={eTag}
                        onChange={(e) => setETag(e.target.value.toUpperCase())}
                        maxLength={4}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono uppercase text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Açıklama</label>
                    <textarea
                      rows={2}
                      value={eDesc}
                      onChange={(e) => setEDesc(e.target.value)}
                      maxLength={240}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div className="flex items-center gap-6">
                    <label className="flex items-center gap-2 text-xs text-slate-300">
                      Ana Renk
                      <input
                        type="color"
                        value={ePrimary}
                        onChange={(e) => setEPrimary(e.target.value)}
                        className="h-8 w-10 rounded bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-300">
                      İkincil Renk
                      <input
                        type="color"
                        value={eSecondary}
                        onChange={(e) => setESecondary(e.target.value)}
                        className="h-8 w-10 rounded bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => void handleDisbandClub()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Kulübü Kapat
                    </button>
                    <button
                      type="submit"
                      className="rounded-xl bg-amber-400 px-5 py-2 text-xs font-black text-slate-950 hover:bg-amber-300"
                    >
                      Kaydet
                    </button>
                  </div>
                </form>
              )}

              {/* TAB: TÜM KULÜPLER (INSIDE CLUB) */}
              {subTab === 'browse' && (
                <div className="space-y-3">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void loadClubs(search);
                    }}
                    className="flex gap-2"
                  >
                    <div className="relative flex-1">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Kulüp adı veya etiket ara..."
                        className="w-full rounded-xl border border-slate-800 bg-slate-950/75 pl-10 pr-4 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-xl border border-slate-700 bg-slate-900 px-4 text-xs font-bold text-slate-200 hover:bg-slate-800"
                    >
                      Ara
                    </button>
                  </form>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {clubs.map((c) => (
                      <div
                        key={c.id}
                        className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#0d1424] p-4 flex items-center justify-between gap-3"
                      >
                        <div
                          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                          style={{
                            background: `linear-gradient(90deg, transparent, ${c.primaryColor}, transparent)`,
                          }}
                        />
                        <div className="flex items-center gap-3 min-w-0">
                          <ClubShield
                            tag={c.tag}
                            primaryColor={c.primaryColor}
                            secondaryColor={c.secondaryColor}
                            points={c.points}
                            trophies={c.trophies}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-white text-sm truncate">{c.name}</div>
                            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400 mt-0.5">
                              <span className="text-emerald-400 font-bold">{c.points}p</span>
                              <span className="inline-flex items-center gap-1 text-amber-300">
                                <Trophy className="h-3 w-3" /> {c.trophies}
                              </span>
                              <span>{c.memberCount} üye</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT COLUMN (5/12): ALWAYS-LIVE CLUB CHAT */}
            <div className="lg:col-span-5">
              {/* Always-Open Real-Time Club Chat */}
              <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] flex flex-col h-[460px] overflow-hidden shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-800/90 bg-slate-950/60 px-4 py-3">
                  <span className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    Kulüp Sohbeti
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">[{myClub.tag}]</span>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 text-xs">
                  {messages.length === 0 ? (
                    <div className="text-center text-slate-500 py-14">
                      Henüz mesaj yok. İlk mesajı gönder!
                    </div>
                  ) : (
                    messages.map((m) => (
                      <div key={m.id} className="flex items-start gap-2.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full mt-1.5 shrink-0"
                          style={{ backgroundColor: m.avatarColor }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2">
                            <span className="font-bold text-white">{m.username}</span>
                            {m.role === 'LEADER' && (
                              <span className="text-[10px] font-bold text-amber-400">Başkan</span>
                            )}
                            {m.role === 'CAPTAIN' && (
                              <span className="text-[10px] font-bold text-sky-400">Kaptan</span>
                            )}
                            <span className="text-[10px] text-slate-600 font-mono">
                              {new Date(m.createdAt).toLocaleTimeString('tr-TR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="text-slate-300 break-words mt-0.5">{m.content}</p>
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form
                  onSubmit={handleSendChat}
                  className="flex items-center gap-2 border-t border-slate-800 bg-slate-950/75 p-2.5"
                >
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    maxLength={300}
                    placeholder="Kulüp sohbetine yaz..."
                    className="flex-1 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-amber-400 p-2 text-slate-950 hover:bg-amber-300 transition"
                    aria-label="Gönder"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ============ NO CLUB YET: CLUB DISCOVERY & CREATE ============ */
        <div className="space-y-5">
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#121c2e] via-[#0d1424] to-[#080d17] p-6 sm:p-7 shadow-2xl flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-0.5 text-[11px] font-black tracking-wider text-emerald-300">
                <Shield className="h-3.5 w-3.5" /> KULÜPLER
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                Kulübünü Kur veya Bir Takıma Katıl
              </h2>
              <p className="text-xs text-slate-400">
                Her akşam <strong className="text-rose-300">21:00 Kulüpler Kupasında</strong> kulüp formanla sahaya çık, kupa müzeni doldur.
              </p>
            </div>
            {!user.isGuest && (
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-5 py-2.5 text-xs font-black text-slate-950 hover:brightness-110 transition shadow-lg shadow-amber-400/20"
              >
                <Plus className="h-4 w-4" /> Kulüp Kur
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadClubs(search);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Kulüp adı veya [TAG] ara..."
                className="w-full rounded-xl border border-slate-800 bg-slate-900/75 pl-10 pr-4 py-2.5 text-xs text-white focus:border-amber-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 text-xs font-bold text-slate-200 hover:bg-slate-800"
            >
              Ara
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {clubs.map((c) => {
              const tInfo = getClubTierInfo(c.points);
              return (
                <div
                  key={c.id}
                  className="relative overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0d1424] p-5 flex items-center justify-between gap-4 shadow-xl"
                >
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                    style={{
                      background: `linear-gradient(90deg, transparent, ${c.primaryColor}, transparent)`,
                    }}
                  />
                  <div className="flex items-center gap-4 min-w-0">
                    <ClubShield
                      tag={c.tag}
                      primaryColor={c.primaryColor}
                      secondaryColor={c.secondaryColor}
                      points={c.points}
                      trophies={c.trophies}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-white text-base truncate">{c.name}</span>
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: `${tInfo.current.color}20`,
                            color: tInfo.current.color,
                          }}
                        >
                          {tInfo.current.name}
                        </span>
                      </div>
                      {c.description && (
                        <p className="text-xs text-slate-400 truncate mt-0.5">{c.description}</p>
                      )}
                      <div className="mt-1.5 flex items-center gap-3 text-[11px] font-mono text-slate-400">
                        <span className="text-emerald-400 font-bold">{c.points} Puan</span>
                        <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                          <Trophy className="h-3 w-3" /> {c.trophies}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3" /> {c.memberCount}
                        </span>
                      </div>
                    </div>
                  </div>

                  {!user.isGuest && !user.club && (
                    <button
                      type="button"
                      onClick={() => setApplyTarget(c)}
                      className="shrink-0 rounded-xl bg-amber-400/15 border border-amber-400/40 px-4 py-2 text-xs font-black text-amber-300 hover:bg-amber-400 hover:text-slate-950 transition"
                    >
                      Başvur
                    </button>
                  )}
                </div>
              );
            })}
            {clubs.length === 0 && (
              <div className="col-span-full rounded-2xl border border-dashed border-slate-800 p-10 text-center text-xs text-slate-500">
                Henüz kurulmuş kulüp yok — ilk kulübü sen kur!
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Club Modal */}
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
              <h3 className="text-lg font-black text-white">Yeni Kulüp Kur</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex justify-center mb-4">
              <ClubShield
                tag={cTag || 'TAG'}
                primaryColor={cPrimary}
                secondaryColor={cSecondary}
                size="lg"
              />
            </div>

            <form onSubmit={handleCreateClub} className="space-y-4 text-sm">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs text-slate-400 mb-1">Kulüp Adı</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={32}
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                    placeholder="Örn: Boğaz Kartalları"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Etiket</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={4}
                    value={cTag}
                    onChange={(e) => setCTag(e.target.value.toUpperCase())}
                    placeholder="BJK"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono uppercase text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Açıklama</label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={cDesc}
                  onChange={(e) => setCDesc(e.target.value)}
                  placeholder="Kulübünüz hakkında kısa bilgi..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-6">
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  Ana Renk
                  <input
                    type="color"
                    value={cPrimary}
                    onChange={(e) => setCPrimary(e.target.value)}
                    className="h-8 w-10 rounded bg-transparent cursor-pointer"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  İkincil Renk
                  <input
                    type="color"
                    value={cSecondary}
                    onChange={(e) => setCSecondary(e.target.value)}
                    className="h-8 w-10 rounded bg-transparent cursor-pointer"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-black text-slate-950 hover:bg-amber-300 transition"
              >
                Kulübü Oluştur
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Apply Modal */}
      {applyTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setApplyTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#0e1524] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black text-white mb-1">
              [{applyTarget.tag}] {applyTarget.name}
            </h3>
            <p className="text-xs text-slate-400 mb-3">
              Başkan veya Kaptana kısa bir başvuru notu bırakabilirsin.
            </p>
            <form onSubmit={handleApply} className="space-y-3">
              <textarea
                rows={3}
                maxLength={180}
                value={applyMsg}
                onChange={(e) => setApplyMsg(e.target.value)}
                placeholder="Mevkim kaleci/forvet, her akşam 21:00 kupasındayım..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setApplyTarget(null)}
                  className="rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-300"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300"
                >
                  Başvuruyu Gönder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
