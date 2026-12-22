import { useEffect, useRef, useState } from 'react';
import {
  Award,
  Gift,
  HelpCircle,
  LogOut,
  Megaphone,
  Wifi,
  Loader2,
  Palette,
  Radio,
  Users,
  UserPlus,
  Crown,
  Check,
  X,
} from 'lucide-react';
import {
  DEFAULT_MMR,
  getRankTier,
  type GlobalChatMessage,
  type PartyInviteDTO,
  type PartyState,
  type ProgressionOverviewDTO,
  type ProgressionUnlockNotice,
  type QueueStatus,
  type RoomState,
  type RoomSummary,
  type SystemAnnouncementDTO,
  type TournamentSummary,
  type UserProfile,
  type WhisperMessage,
} from '@haxarena/shared';
import { api, getAuthToken, setAuthToken } from './services/api';
import { connectSocket, disconnectSocket, type TypedSocket } from './services/socket';
import { AuthView } from './views/AuthView';
import { HomeView, type MainNavTarget } from './views/HomeView';
import { CustomRoomsView } from './views/CustomRoomsView';
import { TournamentView } from './views/TournamentView';
import { ClubsView } from './views/ClubsView';
import { LeaderboardView } from './views/LeaderboardView';
import { ProfileView, type ProfileSubTab } from './views/ProfileView';
import { PracticeView } from './views/PracticeView';
import { AdminView } from './views/AdminView';
import { MatchView } from './views/MatchView';
import { HowToPlayModal } from './components/HowToPlayModal';
import { FriendsPartyModal } from './components/FriendsPartyModal';
import { RankBadge } from './components/RankBadge';
import { ChampionCupBadge } from './components/ChampionCupBadge';
import { AudioMixerControl } from './components/AudioMixerControl';
import { QuestsModal } from './components/QuestsModal';
import { soundEngine } from './audio/SoundEngine';

const EMPTY_QUEUE: QueueStatus = {
  inQueue: false,
  mode: null,
  elapsedSec: 0,
  playersInQueue: 0,
};

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string>('');
  const [socket, setSocket] = useState<TypedSocket | null>(null);
  const [pingMs, setPingMs] = useState<number>(0);

  const [activeTab, setActiveTab] = useState<MainNavTarget>('home');
  const [profileSubTab, setProfileSubTab] = useState<ProfileSubTab>('overview');
  const [inspectUsername, setInspectUsername] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<RoomState | null>(null);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [tournaments, setTournaments] = useState<TournamentSummary[]>([]);
  const [queueStatus, setQueueStatus] = useState<QueueStatus>(EMPTY_QUEUE);

  // Party & Friends state
  const [party, setParty] = useState<PartyState | null>(null);
  const [incomingPartyInvite, setIncomingPartyInvite] = useState<PartyInviteDTO | null>(null);
  const [socialModalOpen, setSocialModalOpen] = useState(false);
  const [socialInitialTab, setSocialInitialTab] = useState<'friends' | 'party'>('friends');
  const [friendsOnlineCount, setFriendsOnlineCount] = useState(0);
  const [incomingFriendReqs, setIncomingFriendReqs] = useState(0);

  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [questsInitialTab, setQuestsInitialTab] = useState<'daily' | 'achievements' | 'titles'>('daily');
  const [progression, setProgression] = useState<ProgressionOverviewDTO | null>(null);
  const [progressionToasts, setProgressionToasts] = useState<ProgressionUnlockNotice[]>([]);
  const [homeMenuHidden, setHomeMenuHidden] = useState(false);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [systemAnnouncement, setSystemAnnouncement] = useState<SystemAnnouncementDTO | null>(null);

  // Global Lobby Chat & Whisper state (rendered in HomeView right-side 3-tab panel)
  const [globalMessages, setGlobalMessages] = useState<GlobalChatMessage[]>([]);
  const [whisperMessages, setWhisperMessages] = useState<WhisperMessage[]>([]);
  const [whisperRequest, setWhisperRequest] = useState<{ username: string; nonce: number } | null>(null);
  const [onlineCount, setOnlineCount] = useState(1);

  const pingIntervalRef = useRef<number | null>(null);

  const refreshFriendCounts = async () => {
    try {
      const res = await api.getFriends();
      setFriendsOnlineCount(res.friends.filter((f) => f.status !== 'OFFLINE').length);
      setIncomingFriendReqs(res.requests.filter((r) => r.direction === 'INCOMING').length);
    } catch {
      // ignore if guest or offline
    }
  };

  const refreshProgression = async () => {
    if (!getAuthToken()) return;
    try {
      const res = await api.getMyProgression();
      setProgression(res.progression);
    } catch {
      // ignore if guest or offline
    }
  };

  const bindSocket = (
    authPayload: { token?: string | null; guestName?: string; guestId?: string },
    playerKey: string
  ) => {
    const s = connectSocket(authPayload);
    setLocalPlayerId(playerKey);
    setSocket(s);

    s.on('room:state', (state) => {
      setActiveRoom(state);
    });

    s.on('rooms:updated', (list: RoomSummary[]) => {
      setRooms(list);
    });

    s.on('tournaments:updated', (list: TournamentSummary[]) => {
      setTournaments(list);
    });

    s.on('tournament:matchReady', (room) => {
      setActiveRoom(room);
    });

    s.on('queue:status', (status) => {
      setQueueStatus(status);
    });

    s.on('queue:matched', (room) => {
      setQueueStatus(EMPTY_QUEUE);
      setActiveRoom(room);
    });

    s.on('party:state', (nextParty) => {
      setParty(nextParty);
    });

    s.on('party:inviteReceived', (inv) => {
      setIncomingPartyInvite(inv);
    });

    s.on('room:kicked', (reason) => {
      setActiveRoom(null);
      setBannerNotice(reason);
      setTimeout(() => setBannerNotice(null), 5000);
    });

    s.on('profile:updated', (updatedProfile) => {
      setUser(updatedProfile);
      if (!updatedProfile.isGuest) {
        void refreshProgression();
      }
    });

    s.on('progression:notify', (notices) => {
      if (!notices || notices.length === 0) return;
      soundEngine.play('quest_complete');
      setProgressionToasts((prev) => [...prev, ...notices].slice(-4));
      void refreshProgression();
      for (const n of notices) {
        window.setTimeout(() => {
          setProgressionToasts((curr) => curr.filter((x) => x.id !== n.id));
        }, 7000);
      }
    });

    s.on('globalChat:message', (msg) => {
      setGlobalMessages((prev) => [...prev.slice(-79), msg]);
    });

    s.on('globalChat:online', (count) => {
      setOnlineCount(count);
    });

    s.on('whisper:message', (msg) => {
      setWhisperMessages((prev) => [...prev.slice(-99), msg]);
    });

    s.on('system:announcement', (ann) => {
      setSystemAnnouncement(ann);
      window.setTimeout(() => {
        setSystemAnnouncement((curr) => (curr?.id === ann.id ? null : curr));
      }, 15000);
    });

    s.on('account:banned', (reason) => {
      disconnectSocket();
      setAuthToken(null);
      setActiveRoom(null);
      setUser(null);
      window.alert(reason);
    });

    if (pingIntervalRef.current) {
      window.clearInterval(pingIntervalRef.current);
    }

    const measurePing = () => {
      if (!s.connected) return;
      const sent = performance.now();
      s.emit('ping:check', sent, (echo) => {
        const rtt = Math.max(1, Math.round(performance.now() - echo));
        setPingMs(rtt);
        s.emit('ping:report', rtt);
      });
    };

    s.on('connect', () => {
      measurePing();
      s.emit('rooms:list', (list) => setRooms(list));
      s.emit('tournament:list', (list) => setTournaments(list));
      s.emit('party:get', (p) => setParty(p));
      s.emit('globalChat:history', (res) => {
        setGlobalMessages(res.messages);
        setOnlineCount(res.onlineCount);
      });
      s.emit('whisper:history', (msgs) => {
        setWhisperMessages(msgs);
      });
      if (authPayload.token) {
        void refreshFriendCounts();
        void refreshProgression();
      }
    });
    pingIntervalRef.current = window.setInterval(measurePing, 3000);
  };

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setBooting(false);
      return;
    }

    void api
      .me()
      .then((res) => {
        setUser(res.user);
        bindSocket({ token }, res.user.id);
      })
      .catch(() => {
        setAuthToken(null);
      })
      .finally(() => {
        setBooting(false);
      });

    return () => {
      if (pingIntervalRef.current) window.clearInterval(pingIntervalRef.current);
      disconnectSocket();
    };
  }, []);

  const handleAuthenticated = (profile: UserProfile, token: string) => {
    setUser(profile);
    setActiveTab('home');
    bindSocket({ token }, profile.id);
  };

  const handleContinueGuest = (guestName: string) => {
    const guestId = `guest_${Math.random().toString(36).slice(2, 10)}`;
    const guestProfile: UserProfile = {
      id: guestId,
      username: guestName,
      avatarColor: '#10b981',
      jerseyNumber: 10,
      kickEffect: 'classic',
      goalCelebration: 'confetti',
      mmr: DEFAULT_MMR,
      seasonMmrPeak: DEFAULT_MMR,
      placementMatches: 0,
      trophies: 0,
      championUntil: null,
      championStreak: 0,
      rankTier: getRankTier(DEFAULT_MMR).id,
      equippedFrame: null,
      equippedNameColor: null,
      equippedTitle: null,
      wins: 0,
      losses: 0,
      goals: 0,
      assists: 0,
      saves: 0,
      club: null,
      clubRole: null,
      createdAt: new Date().toISOString(),
      isGuest: true,
    };
    setAuthToken(null);
    setUser(guestProfile);
    setActiveTab('home');
    bindSocket({ guestName, guestId }, guestId);
  };

  const handleLogout = () => {
    if (pingIntervalRef.current) {
      window.clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    disconnectSocket();
    setSocket(null);
    setAuthToken(null);
    setActiveRoom(null);
    setParty(null);
    setIncomingPartyInvite(null);
    setQueueStatus(EMPTY_QUEUE);
    setProgression(null);
    setProgressionToasts([]);
    setQuestsOpen(false);
    setUser(null);
  };

  const handleLeaveRoom = () => {
    const wasTournament = activeRoom?.config.mode === 'TOURNAMENT';
    socket?.emit('room:leave');
    setActiveRoom(null);
    if (wasTournament) {
      setActiveTab('tournament');
    }
  };

  const handleRespondPartyInvite = (accept: boolean) => {
    if (!socket || !incomingPartyInvite) return;
    socket.emit(
      'party:respondInvite',
      { partyId: incomingPartyInvite.partyId, accept },
      (res) => {
        setIncomingPartyInvite(null);
        if (accept && res.ok && res.party) {
          setParty(res.party);
        } else if (!res.ok && res.error) {
          setBannerNotice(res.error);
          setTimeout(() => setBannerNotice(null), 4000);
        }
      }
    );
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#070b14] text-slate-300 gap-2.5">
        <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
        <span className="text-sm font-medium">Yükleniyor...</span>
      </div>
    );
  }

  if (!user || !socket) {
    return (
      <AuthView
        onAuthenticated={handleAuthenticated}
        onContinueGuest={handleContinueGuest}
      />
    );
  }

  const progressionToastStack = progressionToasts.length > 0 && (
    <div className="fixed top-16 right-4 z-[60] flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)] pointer-events-none">
      {progressionToasts.map((toast) => (
        <div
          key={toast.id}
          onClick={() => {
            setProgressionToasts((curr) => curr.filter((x) => x.id !== toast.id));
            if (!activeRoom) {
              setQuestsInitialTab(toast.kind === 'ACHIEVEMENT' ? 'achievements' : 'daily');
              setQuestsOpen(true);
            }
          }}
          className="pointer-events-auto cursor-pointer relative overflow-hidden rounded-2xl border bg-gradient-to-br from-[#131d33]/98 via-[#0d1527]/98 to-[#080d18]/98 p-3.5 shadow-2xl backdrop-blur-xl transition hover:brightness-110"
          style={{
            borderColor: `${toast.accentColor}88`,
            boxShadow: `0 12px 32px rgba(0,0,0,0.65), 0 0 18px -6px ${toast.accentColor}88`,
          }}
        >
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
            style={{ backgroundColor: toast.accentColor }}
          />
          <div className="flex items-start gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: `${toast.accentColor}22`,
                borderColor: `${toast.accentColor}66`,
                color: toast.accentColor,
              }}
            >
              {toast.kind === 'ACHIEVEMENT' ? (
                <Award className="h-4 w-4" />
              ) : (
                <Gift className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-black text-white leading-tight">{toast.title}</div>
              <div className="mt-0.5 text-[11px] text-slate-300 leading-snug">{toast.subtitle}</div>
              {toast.xpReward ? (
                <div className="mt-1 font-mono text-[10px] font-black text-amber-300">
                  +{toast.xpReward} Arena XP
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ))}
    </div>
  );

  if (activeRoom) {
    return (
      <>
        <MatchView
          socket={socket}
          user={user}
          localPlayerId={localPlayerId}
          room={activeRoom}
          pingMs={pingMs}
          onOpenHowToPlay={() => setHowToPlayOpen(true)}
          onLeaveRoom={handleLeaveRoom}
        />
        {progressionToastStack}
        <HowToPlayModal open={howToPlayOpen} onClose={() => setHowToPlayOpen(false)} />
      </>
    );
  }

  const topTabs: Array<{ id: MainNavTarget; label: string; dot?: boolean; adminOnly?: boolean }> = [
    { id: 'home', label: 'OYNA' },
    { id: 'rooms', label: 'ODALAR', dot: rooms.length > 0 },
    {
      id: 'tournament',
      label: 'TURNUVA',
      dot: tournaments.some((t) => t.status !== 'FINISHED'),
    },
    { id: 'clubs', label: 'KULÜP' },
    { id: 'leaderboard', label: 'SIRALAMA' },
    { id: 'profile', label: 'PROFİL' },
    ...(user.isAdmin ? [{ id: 'admin' as MainNavTarget, label: 'YÖNETİM', adminOnly: true }] : []),
  ];

  const pingColor =
    pingMs < 60 ? 'text-emerald-400' : pingMs < 120 ? 'text-amber-400' : 'text-red-400';

  const isPureHomePitch = activeTab === 'home' && homeMenuHidden;

  return (
    <div className="h-screen flex flex-col bg-[#080d17] text-slate-100 overflow-hidden">
      {/* SLEEK HORIZONTAL TOP GAME BAR (hidden completely when ESC pure-play mode is active on Home) */}
      {!isPureHomePitch && (
      <header className="hax-glass-bar shrink-0 z-30 border-b border-white/10 bg-gradient-to-b from-[#0f1729]/95 to-[#090f1d]/95 backdrop-blur-xl">
        <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6 h-full overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="flex items-center gap-2.5 text-lg font-black tracking-wider text-white shrink-0 group"
            >
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 text-slate-950 text-xs font-black border border-amber-200/60 transition group-hover:scale-105"
                style={{
                  boxShadow:
                    'inset 0 1px 0 rgba(255,255,255,0.65), 0 4px 12px rgba(245,158,11,0.38)',
                }}
              >
                HA
              </span>
              <span className="drop-shadow-sm">
                HAX<span className="text-amber-400">ARENA</span>
              </span>
            </button>

            <nav className="flex items-center gap-1 h-full">
              {topTabs.map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(t.id);
                      if (t.id === 'profile') {
                        setInspectUsername(null);
                        setProfileSubTab('overview');
                      }
                    }}
                    className={`relative h-full flex items-center px-3.5 text-xs font-extrabold tracking-wider transition whitespace-nowrap ${
                      active ? 'text-amber-300' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <span>{t.label}</span>
                    {t.dot && (
                      <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    )}
                    {active && (
                      <span
                        className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-amber-400"
                        style={{ boxShadow: '0 0 10px rgba(251, 191, 36, 0.85)' }}
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setQuestsInitialTab('daily');
                setQuestsOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold tracking-wide transition ${
                (progression?.claimableCount ?? 0) > 0
                  ? 'border-amber-400/60 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25 shadow-sm shadow-amber-400/20'
                  : 'border-white/10 bg-slate-900/90 text-slate-200 hover:border-amber-400/40 hover:text-amber-200'
              }`}
              title="Günlük Görevler, Başarımlar & Unvanlar"
            >
              <Award className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden xl:inline">GÖREVLER</span>
              {(progression?.claimableCount ?? 0) > 0 && (
                <span className="rounded-full bg-amber-400 px-1.5 py-0.2 text-[10px] font-black text-slate-950 animate-pulse">
                  {progression!.claimableCount}
                </span>
              )}
            </button>

            <span
              className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-mono font-bold text-emerald-300"
              title="Çevrimiçi Oyuncular"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {onlineCount}
            </span>

            <ChampionCupBadge streak={user.championStreak} />

            <div className="hidden md:block">
              {(() => {
                const topRating = [...(user.modeRatings ?? [])].sort(
                  (a, b) => b.rankIndex - a.rankIndex || b.rp - a.rp
                )[0];
                return (
                  <RankBadge
                    rankIndex={topRating?.rankIndex}
                    rp={topRating?.rp}
                    championMmr={topRating?.championMmr}
                    mmr={user.mmr}
                    isGuest={user.isGuest}
                    size="sm"
                  />
                );
              })()}
            </div>

            <button
              type="button"
              onClick={() => {
                setInspectUsername(null);
                setProfileSubTab('overview');
                setActiveTab('profile');
              }}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/90 px-2.5 py-1.5 hover:border-amber-400/40 transition"
            >
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-black text-white bg-slate-950"
                style={{
                  borderColor: user.equippedFrame || user.avatarColor,
                  boxShadow: user.equippedFrame ? `0 0 8px ${user.equippedFrame}66` : undefined,
                }}
              >
                {user.jerseyNumber}
              </span>
              <span
                className="hidden sm:inline text-xs font-bold"
                style={{ color: user.equippedNameColor || '#ffffff' }}
              >
                {user.club ? `[${user.club.tag}] ` : ''}
                {user.username}
              </span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-red-400 transition"
              title="Çıkış"
              aria-label="Çıkış"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>
      )}

      {/* SYSTEM ANNOUNCEMENT BANNER */}
      {!isPureHomePitch && systemAnnouncement && (
        <div className="shrink-0 z-30 flex items-center justify-between gap-3 border-b border-amber-400/40 bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-amber-500/20 px-4 sm:px-6 py-2 text-xs text-amber-100">
          <div className="flex items-center gap-2 min-w-0">
            <Megaphone className="h-4 w-4 text-amber-300 shrink-0" />
            <span className="font-black uppercase tracking-wider text-amber-300 shrink-0">
              DUYURU
            </span>
            <span className="truncate font-semibold text-white">{systemAnnouncement.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setSystemAnnouncement(null)}
            className="text-amber-300/80 hover:text-white shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* INCOMING PARTY INVITE POPUP TOAST */}
      {incomingPartyInvite && (
        <div className="fixed top-16 right-4 z-50 w-80 rounded-2xl border border-amber-400/50 bg-[#0d1424]/95 p-4 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-300 mb-1">
            <Crown className="h-4 w-4" /> Parti Daveti
          </div>
          <p className="text-xs text-slate-200 mb-3">
            <strong>{incomingPartyInvite.inviterUsername}</strong> seni partisine davet etti (
            {incomingPartyInvite.memberCount}/5).
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => handleRespondPartyInvite(false)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" /> Reddet
            </button>
            <button
              type="button"
              onClick={() => handleRespondPartyInvite(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-black text-slate-950 hover:bg-emerald-400"
            >
              <Check className="h-3.5 w-3.5" /> Kabul Et
            </button>
          </div>
        </div>
      )}

      {/* MAIN STAGE */}
      {activeTab === 'home' ? (
        <main className="relative flex-1 min-h-0 flex">
          {bannerNotice && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 rounded-xl border border-amber-500/40 bg-slate-950/90 px-4 py-2 text-xs font-medium text-amber-200 shadow-xl">
              {bannerNotice}
            </div>
          )}
          <HomeView
            socket={socket}
            user={user}
            party={party}
            queueStatus={queueStatus}
            rooms={rooms}
            tournaments={tournaments}
            globalMessages={globalMessages}
            whisperMessages={whisperMessages}
            onlineCount={onlineCount}
            menuHidden={homeMenuHidden}
            onToggleMenuHidden={() => setHomeMenuHidden((v) => !v)}
            onNavigate={(tab) => {
              setHomeMenuHidden(false);
              setActiveTab(tab);
            }}
            onEnteredRoom={(room) => {
              setHomeMenuHidden(false);
              setActiveRoom(room);
            }}
            onInspectPlayer={(username) => {
              setHomeMenuHidden(false);
              setInspectUsername(username);
              setProfileSubTab('overview');
              setActiveTab('profile');
            }}
            onRequireLogin={handleLogout}
            progression={progression}
            onOpenQuests={(tab = 'daily') => {
              setQuestsInitialTab(tab);
              setQuestsOpen(true);
            }}
            whisperTargetRequest={whisperRequest}
          />
        </main>
      ) : (
        <main className="flex-1 min-h-0 overflow-y-auto">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6">
            {bannerNotice && (
              <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-200">
                {bannerNotice}
              </div>
            )}

            {activeTab === 'rooms' && (
              <CustomRoomsView
                socket={socket}
                user={user}
                onEnteredRoom={(room) => setActiveRoom(room)}
              />
            )}

            {activeTab === 'tournament' && (
              <TournamentView
                socket={socket}
                user={user}
                tournaments={tournaments}
                onEnteredRoom={(room) => setActiveRoom(room)}
                onRequireLogin={handleLogout}
              />
            )}

            {activeTab === 'clubs' && (
              <ClubsView
                socket={socket}
                user={user}
                onProfileUpdated={(profile) => setUser(profile)}
                onEnteredRoom={(room) => setActiveRoom(room)}
                onOpenTournament={() => setActiveTab('tournament')}
                onRequireLogin={handleLogout}
              />
            )}

            {activeTab === 'leaderboard' && (
              <LeaderboardView
                onInspectPlayer={(username) => {
                  setInspectUsername(username);
                  setProfileSubTab('overview');
                  setActiveTab('profile');
                }}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileView
                currentUser={user}
                inspectUsername={inspectUsername}
                initialSubTab={profileSubTab}
                onClearInspect={() => setInspectUsername(null)}
                onProfileUpdated={(profile) => setUser(profile)}
              />
            )}

            {activeTab === 'practice' && (
              <PracticeView
                socket={socket}
                onEnteredRoom={(room) => setActiveRoom(room)}
              />
            )}

            {activeTab === 'admin' && user.isAdmin && (
              <AdminView
                currentUser={user}
                onInspectPlayer={(username) => {
                  setInspectUsername(username);
                  setProfileSubTab('overview');
                  setActiveTab('profile');
                }}
              />
            )}
          </div>
        </main>
      )}

      {/* BALLISTIK-INSPIRED BOTTOM PARTY & SOCIAL BAR (hidden completely in ESC pure-play mode) */}
      {!isPureHomePitch && (
      <footer className="shrink-0 z-30 flex items-center justify-between gap-3 border-t border-white/10 bg-[#0a101d]/95 px-4 sm:px-6 h-11 text-xs text-slate-300">
        <div className="flex items-center gap-3 overflow-x-auto">
          {/* PARTİ SLOT */}
          <div className="flex items-center gap-2">
            <span className="font-extrabold tracking-wider text-slate-400 text-[11px]">
              PARTİ
            </span>

            {party && (
              <div className="flex items-center gap-1">
                {party.members.map((m) => (
                  <span
                    key={m.userId}
                    title={`${m.username}${m.isLeader ? ' (Lider)' : ''}`}
                    className="flex h-6 w-6 items-center justify-center rounded-full border-2 text-[9px] font-black text-white bg-slate-900"
                    style={{ borderColor: m.avatarColor }}
                  >
                    {m.jerseyNumber}
                  </span>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setSocialInitialTab('party');
                setSocialModalOpen(true);
              }}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-800 transition"
            >
              {party ? `#${party.code}` : 'Katıl'}
            </button>

            <button
              type="button"
              onClick={() => {
                setSocialInitialTab('party');
                setSocialModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20 transition"
            >
              <UserPlus className="h-3 w-3" /> Davet Et
            </button>
          </div>

          <span className="hidden md:inline text-slate-700">|</span>

          <button
            type="button"
            onClick={() => {
              setSocialInitialTab('friends');
              setSocialModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 hover:text-white transition whitespace-nowrap"
          >
            <Users className="h-3.5 w-3.5 text-amber-400" />
            <span>Arkadaşlar</span>
            {friendsOnlineCount > 0 && (
              <span className="font-mono text-[10px] text-emerald-400">({friendsOnlineCount})</span>
            )}
            {incomingFriendReqs > 0 && (
              <span className="rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">
                {incomingFriendReqs}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setInspectUsername(null);
              setProfileSubTab('appearance');
              setActiveTab('profile');
            }}
            className="hidden sm:inline-flex items-center gap-1.5 hover:text-white transition whitespace-nowrap"
          >
            <Palette className="h-3.5 w-3.5 text-amber-400" />
            <span>Görünüm</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('rooms')}
            className="hidden lg:inline-flex items-center gap-1.5 hover:text-white transition whitespace-nowrap"
          >
            <Radio className="h-3.5 w-3.5 text-red-400" />
            <span>Canlı Maçlar ({rooms.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <AudioMixerControl placement="up" compact />

          <button
            type="button"
            onClick={() => setHowToPlayOpen(true)}
            className="inline-flex items-center gap-1 hover:text-white transition"
          >
            <HelpCircle className="h-3.5 w-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Nasıl Oynanır?</span>
          </button>

          <div className="inline-flex items-center gap-1.5 font-mono text-[11px]">
            <Wifi className={`h-3.5 w-3.5 ${pingColor}`} />
            <span className={pingColor}>TR ({pingMs} ms)</span>
          </div>
        </div>
      </footer>
      )}

      <FriendsPartyModal
        open={socialModalOpen}
        initialTab={socialInitialTab}
        socket={socket}
        user={user}
        party={party}
        onClose={() => setSocialModalOpen(false)}
        onPartyChanged={(next) => setParty(next)}
        onFriendsCountChange={(online, incoming) => {
          setFriendsOnlineCount(online);
          setIncomingFriendReqs(incoming);
        }}
        onMessageFriend={(username) => {
          setSocialModalOpen(false);
          setHomeMenuHidden(false);
          setActiveTab('home');
          setWhisperRequest({ username, nonce: Date.now() });
        }}
      />

      {progressionToastStack}

      <QuestsModal
        open={questsOpen}
        initialTab={questsInitialTab}
        user={user}
        progression={progression}
        onClose={() => setQuestsOpen(false)}
        onProgressionUpdated={(nextProg, updatedProfile) => {
          setProgression(nextProg);
          if (updatedProfile) setUser(updatedProfile);
        }}
        onRequireLogin={handleLogout}
      />

      <HowToPlayModal open={howToPlayOpen} onClose={() => setHowToPlayOpen(false)} />
    </div>
  );
}
