import { useEffect, useState } from 'react';
import {
  AVATAR_COLORS,
  AVATAR_EMBLEMS,
  CHAMPION_RANK_INDEX,
  CURRENT_SEASON,
  getRankStep,
  GOAL_CELEBRATIONS,
  KICK_EFFECTS,
  PROFILE_BANNERS,
  type AvatarEmblemId,
  type GoalCelebrationId,
  type KickEffectId,
  type ModeRatingDTO,
  type PlayerRewardDTO,
  type ProfileBannerId,
  type ProfileDetailResponse,
  type UserProfile,
} from '@haxarena/shared';
import { api } from '../services/api';
import { ChampionCupBadge } from '../components/ChampionCupBadge';
import { LeagueCrest } from '../components/LeagueCrest';
import {
  AvatarEmblemGraphic,
  FRAME_STYLES,
  getBannerBorderColor,
  NAME_STYLES,
  ProfileAvatarFrame,
  ProfileBannerBackdrop,
  StyledPlayerName,
  StyledTitlePlate,
} from '../components/ProfileCosmetics';
import {
  ArrowLeft,
  Award,
  Calendar,
  Check,
  Crown,
  Lock,
  Medal,
  Palette,
  Pencil,
  Shield,
  Sparkles,
  Star,
  Swords,
  Trophy,
  X,
} from 'lucide-react';

export type ProfileSubTab = 'overview' | 'showcase' | 'matches' | 'appearance';

interface ProfileViewProps {
  currentUser: UserProfile;
  inspectUsername?: string | null;
  initialSubTab?: ProfileSubTab;
  onClearInspect?: () => void;
  onProfileUpdated: (profile: UserProfile) => void;
}

function WinrateRing({
  winRate,
  wins,
  losses,
}: {
  winRate: number;
  wins: number;
  losses: number;
}) {
  const r = 34;
  const circ = 2 * Math.PI * r;
  const dash = circ * (Math.min(100, Math.max(0, winRate)) / 100);

  return (
    <div className="relative flex flex-col items-center justify-center shrink-0">
      <svg width="88" height="88" viewBox="0 0 88 88" className="-rotate-90">
        <defs>
          <linearGradient id="wrRingGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
        <circle
          cx="44"
          cy="44"
          r={r}
          fill="none"
          stroke="rgba(30,41,59,0.9)"
          strokeWidth="7"
        />
        <circle
          cx="44"
          cy="44"
          r={r}
          fill="none"
          stroke="url(#wrRingGrad)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`}
          style={{ filter: 'drop-shadow(0 0 6px rgba(52,211,153,0.45))' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-lg font-black font-mono text-white leading-none">%{winRate}</span>
        <span className="mt-0.5 text-[10px] font-mono text-slate-400">
          <span className="text-emerald-400">{wins}G</span>·
          <span className="text-rose-400">{losses}M</span>
        </span>
      </div>
    </div>
  );
}

function ModeRankShowcaseCard({ rating }: { rating: ModeRatingDTO }) {
  const step = getRankStep(rating.rankIndex);
  const isChamp = rating.rankIndex === CHAMPION_RANK_INDEX;
  const total = rating.wins + rating.losses;
  const wr = total > 0 ? Math.round((rating.wins / total) * 100) : 0;
  const is3v3 = rating.mode === 'RANKED_3V3';
  const modeAccent = is3v3 ? '#22d3ee' : '#f472b6';

  return (
    <div
      className="relative overflow-hidden rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#10182b] via-[#0c1322] to-[#090e1a] p-5 shadow-xl"
      style={{
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.06), 0 10px 30px -15px ${step.league.color}40`,
      }}
    >
      {/* Top metallic hairline */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-80"
        style={{
          background: `linear-gradient(90deg, transparent, ${modeAccent}, ${step.league.color}, transparent)`,
        }}
      />
      {/* Soft radial league glow */}
      <div
        className="pointer-events-none absolute -left-10 -bottom-10 h-40 w-40 rounded-full opacity-15 blur-2xl"
        style={{ backgroundColor: step.league.color }}
      />

      {/* Card Header */}
      <div className="relative flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-black tracking-wider border"
            style={{
              backgroundColor: `${modeAccent}18`,
              borderColor: `${modeAccent}45`,
              color: modeAccent,
            }}
          >
            <Swords className="h-3 w-3" />
            {is3v3 ? '3V3 DERECELİ' : '5V5 DERECELİ'}
          </span>
          {rating.demotionShield > 0 && (
            <span
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/10 px-2 py-1 text-[10px] font-bold text-sky-300"
              title={`Düşme Koruması: ${rating.demotionShield} maç`}
            >
              <Shield className="h-3 w-3" /> {rating.demotionShield}
            </span>
          )}
        </div>
        <span className="text-[11px] text-slate-400">
          Zirve <strong className="text-slate-200 font-semibold">{rating.peakRankLabel}</strong>
        </span>
      </div>

      {/* Main Crest + Rank Info (Zero Repetition!) */}
      <div className="relative flex items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-4">
          <LeagueCrest
            leagueId={step.league.id}
            division={step.division}
            size="lg"
            showDivision
          />
          <div>
            <div
              className="text-xl font-black tracking-tight leading-tight"
              style={{ color: step.league.color }}
            >
              {step.label}
            </div>
            <div className="mt-1 text-xs font-mono text-slate-400">
              {isChamp ? (
                <span className="font-bold text-amber-300">{rating.championMmr ?? 0} MMR</span>
              ) : (
                <span>
                  <strong className="text-white">{rating.rp}</strong> / 100 RP
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="text-right font-mono">
          <div className="text-sm font-black text-white">
            <span className="text-emerald-400">{rating.wins}G</span>
            <span className="text-slate-600 mx-1">/</span>
            <span className="text-rose-400">{rating.losses}M</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {total > 0 ? `%${wr} oran` : 'Maç yok'}
          </div>
        </div>
      </div>

      {/* Segmented RP Bar / Champion Banner */}
      {!isChamp ? (
        <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-950/90 border border-slate-800/90">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${Math.min(100, Math.max(0, rating.rp))}%`,
              background: `linear-gradient(90deg, ${step.league.color}aa, ${step.league.color})`,
              boxShadow: `0 0 12px ${step.league.color}88`,
            }}
          />
          {/* Subtle 25 / 50 / 75 segment ticks */}
          <span className="pointer-events-none absolute top-0 bottom-0 left-1/4 w-px bg-slate-900/70" />
          <span className="pointer-events-none absolute top-0 bottom-0 left-2/4 w-px bg-slate-900/70" />
          <span className="pointer-events-none absolute top-0 bottom-0 left-3/4 w-px bg-slate-900/70" />
        </div>
      ) : (
        <div className="rounded-xl border border-amber-400/35 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-rose-500/15 px-3 py-1.5 flex items-center justify-between text-[11px]">
          <span className="font-bold text-amber-200 tracking-wide">ŞAMPİYON LİGİ</span>
          <span className="font-mono font-black text-amber-300">
            {rating.championMmr ?? 0} MMR
          </span>
        </div>
      )}
    </div>
  );
}

export function ProfileView({
  currentUser,
  inspectUsername,
  initialSubTab = 'overview',
  onClearInspect,
  onProfileUpdated,
}: ProfileViewProps) {
  const [subTab, setSubTab] = useState<ProfileSubTab>(initialSubTab);
  const [matchFilter, setMatchFilter] = useState<'ALL' | 'RANKED_3V3' | 'RANKED_5V5' | 'OTHER'>('ALL');
  const [detail, setDetail] = useState<ProfileDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [showcaseSaving, setShowcaseSaving] = useState(false);

  const [draftColor, setDraftColor] = useState(currentUser.avatarColor);
  const [draftNumber, setDraftNumber] = useState(currentUser.jerseyNumber);
  const [draftKick, setDraftKick] = useState<KickEffectId>(currentUser.kickEffect);
  const [draftCelebration, setDraftCelebration] = useState<GoalCelebrationId>(
    currentUser.goalCelebration
  );
  const [draftBanner, setDraftBanner] = useState<ProfileBannerId>(
    currentUser.profileBanner || 'stadium_night'
  );
  const [draftEmblem, setDraftEmblem] = useState<AvatarEmblemId>(
    currentUser.avatarEmblem || 'number'
  );

  // 30-day Username Change Modal state
  const [nickModalOpen, setNickModalOpen] = useState(false);
  const [newNick, setNewNick] = useState('');
  const [nickSaving, setNickSaving] = useState(false);
  const [nickError, setNickError] = useState<string | null>(null);
  const [nickSuccess, setNickSuccess] = useState<string | null>(null);

  const isViewingSelf = !inspectUsername || inspectUsername === currentUser.username;

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        if (isViewingSelf && currentUser.isGuest) {
          setDetail({
            profile: currentUser,
            activeSeason: {
              id: 'guest',
              number: 1,
              name: 'Sezon 1',
              startsAt: new Date().toISOString(),
              endsAt: new Date(Date.now() + 90 * 86400000).toISOString(),
              daysRemaining: 90,
              isActive: true,
            },
            modeRatings: [],
            seasonHistory: [],
            rewards: [],
            recentMatches: [],
          });
        } else if (inspectUsername) {
          const data = await api.getProfileByUsername(inspectUsername);
          if (active) setDetail(data);
        } else {
          const data = await api.getMyProfile();
          if (active) {
            setDetail(data);
            setDraftColor(data.profile.avatarColor);
            setDraftNumber(data.profile.jerseyNumber);
            setDraftKick(data.profile.kickEffect);
            setDraftCelebration(data.profile.goalCelebration);
            setDraftBanner(data.profile.profileBanner || 'stadium_night');
            setDraftEmblem(data.profile.avatarEmblem || 'number');
            onProfileUpdated(data.profile);
          }
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Profil yüklenemedi.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [inspectUsername, currentUser.id, currentUser.isGuest]);

  const handleSaveAppearance = async () => {
    if (!isViewingSelf || currentUser.isGuest || saving) return;
    setSaving(true);
    try {
      const res = await api.updateProfileCustomization({
        avatarColor: draftColor,
        jerseyNumber: Math.max(1, Math.min(99, Number(draftNumber) || 10)),
        kickEffect: draftKick,
        goalCelebration: draftCelebration,
        profileBanner: draftBanner,
        avatarEmblem: draftEmblem,
      });
      setDetail((prev) => (prev ? { ...prev, profile: res.profile } : prev));
      onProfileUpdated(res.profile);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const quickSaveVisual = async (patch: {
    profileBanner?: ProfileBannerId;
    avatarEmblem?: AvatarEmblemId;
  }) => {
    if (!isViewingSelf || currentUser.isGuest || saving) return;
    if (patch.profileBanner) setDraftBanner(patch.profileBanner);
    if (patch.avatarEmblem) setDraftEmblem(patch.avatarEmblem);
    setSaving(true);
    try {
      const res = await api.updateProfileCustomization(patch);
      setDetail((prev) => (prev ? { ...prev, profile: res.profile } : prev));
      onProfileUpdated(res.profile);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleChangeUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isViewingSelf || currentUser.isGuest || nickSaving) return;
    const trimmed = newNick.trim();
    if (!trimmed) return;
    setNickSaving(true);
    setNickError(null);
    setNickSuccess(null);
    try {
      const res = await api.changeUsername(trimmed);
      setDetail((prev) => (prev ? { ...prev, profile: res.profile } : prev));
      onProfileUpdated(res.profile);
      setNickSuccess(`Kullanıcı adın "${res.profile.username}" olarak güncellendi.`);
      window.setTimeout(() => {
        setNickModalOpen(false);
        setNickSuccess(null);
      }, 1200);
    } catch (err) {
      setNickError(err instanceof Error ? err.message : 'Kullanıcı adı değiştirilemedi.');
    } finally {
      setNickSaving(false);
    }
  };

  const applyShowcasePatch = async (patch: {
    equipFrameId?: string | null;
    equipNameColorId?: string | null;
    equipTitleId?: string | null;
    showcasedIds?: string[];
  }) => {
    if (!isViewingSelf || currentUser.isGuest || showcaseSaving) return;
    setShowcaseSaving(true);
    try {
      const res = await api.updateShowcase(patch);
      setDetail((prev) =>
        prev ? { ...prev, profile: res.profile, rewards: res.rewards } : prev
      );
      onProfileUpdated(res.profile);
    } catch (err) {
      console.error('Showcase patch error:', err);
    } finally {
      setShowcaseSaving(false);
    }
  };

  if (loading) {
    return <div className="p-10 text-center text-slate-400 text-sm">Yükleniyor...</div>;
  }

  if (error || !detail) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center text-sm text-red-300">
        {error || 'Profil bulunamadı.'}
      </div>
    );
  }

  const { profile, activeSeason, modeRatings, seasonHistory, rewards, recentMatches } = detail;
  const totalMatches = profile.wins + profile.losses;
  const winRate = totalMatches > 0 ? Math.round((profile.wins / totalMatches) * 100) : 0;
  const goalsPerMatch = totalMatches > 0 ? (profile.goals / totalMatches).toFixed(1) : '0.0';
  const assistsPerMatch = totalMatches > 0 ? (profile.assists / totalMatches).toFixed(1) : '0.0';

  const frames = rewards.filter((r) => r.category === 'FRAME');
  const nameColors = rewards.filter((r) => r.category === 'NAME_COLOR');
  const titles = rewards.filter((r) => r.category === 'TITLE');
  const trophiesAndMedals = rewards.filter((r) => r.category === 'CUP' || r.category === 'MEDAL');
  const showcasedItems = trophiesAndMedals.filter((r) => r.showcased);

  const equippedTitleObj = titles.find((t) => t.equipped);

  const highestRating = [...modeRatings].sort(
    (a, b) => b.rankIndex - a.rankIndex || b.rp - a.rp
  )[0];
  const heroStep = highestRating ? getRankStep(highestRating.rankIndex) : null;
  const jerseyBg = profile.club?.primaryColor || '#e5534b';
  const activeNumber = isViewingSelf ? draftNumber : profile.jerseyNumber;
  const activeBanner: ProfileBannerId =
    (isViewingSelf ? draftBanner : profile.profileBanner) || 'stadium_night';
  const activeEmblem: AvatarEmblemId =
    (isViewingSelf ? draftEmblem : profile.avatarEmblem) || 'number';

  const serverAchievements = detail.progression?.achievements;
  const careerMilestones = serverAchievements
    ? serverAchievements.map((a) => ({
        id: a.key,
        label: a.title,
        desc: a.description,
        current: a.progress,
        target: a.target,
        color: a.accentColor,
        rewardTitle: a.rewardTitle,
        xpReward: a.xpReward,
      }))
    : [
        {
          id: 'first_win',
          label: 'İlk Zafer',
          desc: 'İlk galibiyetini al',
          current: profile.wins,
          target: 1,
          color: '#34d399',
          rewardTitle: 'Arena Çaylağı',
          xpReward: 100,
        },
        {
          id: 'ten_wins',
          label: 'Arena Savaşçısı',
          desc: '10 galibiyete ulaş',
          current: profile.wins,
          target: 10,
          color: '#22d3ee',
          rewardTitle: 'Arena Savaşçısı',
          xpReward: 240,
        },
        {
          id: 'goal_machine',
          label: 'Keskin Nişancı',
          desc: '10 gol at',
          current: profile.goals,
          target: 10,
          color: '#facc15',
          rewardTitle: 'Keskin Nişancı',
          xpReward: 180,
        },
        {
          id: 'legend_scorer',
          label: 'Efsane Golcü',
          desc: '50 gol barajını aş',
          current: profile.goals,
          target: 50,
          color: '#f97316',
          rewardTitle: 'Efsane Golcü',
          xpReward: 400,
        },
        {
          id: 'playmaker',
          label: 'Oyun Kurucu',
          desc: '10 asist yap',
          current: profile.assists,
          target: 10,
          color: '#818cf8',
          rewardTitle: 'Maestro',
          xpReward: 200,
        },
        {
          id: 'panther_gk',
          label: 'Çelik Duvar',
          desc: '15 kurtarış yap',
          current: profile.saves,
          target: 15,
          color: '#38bdf8',
          rewardTitle: 'Çelik Duvar',
          xpReward: 240,
        },
        {
          id: 'cup_winner',
          label: 'Kupa Fatihi',
          desc: 'Resmi kupa kaldır',
          current: profile.trophies,
          target: 1,
          color: '#fde047',
          rewardTitle: 'Kupa Fatihi',
          xpReward: 500,
        },
      ];
  const unlockedMilestoneCount = careerMilestones.filter((m) => m.current >= m.target).length;

  const seasonProgressPct = Math.min(
    100,
    Math.max(
      2,
      Math.round(
        ((CURRENT_SEASON.durationDays - activeSeason.daysRemaining) /
          CURRENT_SEASON.durationDays) *
          100
      )
    )
  );

  const filteredMatches = recentMatches.filter((m) => {
    if (matchFilter === 'ALL') return true;
    if (matchFilter === 'RANKED_3V3') return m.mode === 'RANKED_3V3';
    if (matchFilter === 'RANKED_5V5') return m.mode === 'RANKED_5V5';
    return m.mode !== 'RANKED_3V3' && m.mode !== 'RANKED_5V5';
  });

  const toggleShowcased = (reward: PlayerRewardDTO) => {
    const currentIds = trophiesAndMedals.filter((r) => r.showcased).map((r) => r.id);
    if (reward.showcased) {
      void applyShowcasePatch({ showcasedIds: currentIds.filter((id) => id !== reward.id) });
    } else if (currentIds.length < 6) {
      void applyShowcasePatch({ showcasedIds: [...currentIds, reward.id] });
    }
  };

  const navTabs: Array<{ id: ProfileSubTab; label: string; badge?: number; visible: boolean }> = [
    { id: 'overview', label: 'Genel', visible: true },
    {
      id: 'showcase',
      label: 'Başarı Vitrini',
      badge: trophiesAndMedals.length + unlockedMilestoneCount,
      visible: !profile.isGuest,
    },
    { id: 'matches', label: 'Maç Geçmişi', visible: true },
    { id: 'appearance', label: 'Görünüm', visible: isViewingSelf && !profile.isGuest },
  ];

  const equippedKickSpec = KICK_EFFECTS.find((k) => k.id === draftKick) ?? KICK_EFFECTS[0];

  return (
    <div className="space-y-5">
      {inspectUsername && onClearInspect && (
        <button
          type="button"
          onClick={onClearInspect}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 hover:text-amber-200 transition"
        >
          <ArrowLeft className="h-4 w-4" /> Profilime Dön
        </button>
      )}

      {/* ============ ESPORTS HERO PLAYER BANNER ============ */}
      <div
        className="relative overflow-hidden rounded-3xl border shadow-2xl transition-colors duration-300"
        style={{ borderColor: getBannerBorderColor(activeBanner) }}
      >
        <ProfileBannerBackdrop bannerId={activeBanner} />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6 px-6 py-6 sm:px-8 sm:py-7">
          {/* Left: Animated Framed Avatar + Metallic Name + Club/Title Row */}
          <div className="flex items-center gap-5 sm:gap-6">
            <ProfileAvatarFrame
              frameKey={profile.equippedFrameKey}
              fallbackColor={profile.equippedFrame}
              emblem={activeEmblem}
              jerseyNumber={activeNumber}
              jerseyBg={jerseyBg}
              size={94}
              championStreak={profile.championStreak}
              badge={
                profile.trophies > 0 ? (
                  <span
                    className="absolute -bottom-1 -right-1 z-20 inline-flex items-center gap-0.5 rounded-full border border-amber-300/70 bg-slate-950/95 px-2 py-0.5 text-[10px] font-black text-amber-300 shadow-lg"
                    title="Turnuva Şampiyonlukları"
                  >
                    <Crown className="h-2.5 w-2.5" /> {profile.trophies}
                  </span>
                ) : null
              }
            />

            <div className="min-w-0">
              {/* Big Metallic Gradient Username + Edit Nick Pencil + Active Champion Cup */}
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="truncate leading-none">
                  <StyledPlayerName
                    username={profile.username}
                    nameKey={profile.equippedNameKey}
                    fallbackColor={profile.equippedNameColor}
                    className="text-3xl sm:text-4xl font-black tracking-tight"
                  />
                </h2>
                {isViewingSelf && !profile.isGuest && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewNick(profile.username);
                      setNickError(null);
                      setNickSuccess(null);
                      setNickModalOpen(true);
                    }}
                    title="Kullanıcı Adını Değiştir (30 günde bir)"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-slate-950/70 text-amber-300/90 hover:border-amber-400/60 hover:text-amber-200 transition"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
                <ChampionCupBadge
                  streak={profile.championStreak}
                  championUntil={profile.championUntil}
                  showRemaining
                  size="md"
                />
              </div>

              {/* Clean Identity Chips Row: Club Shield + TAG + Title Plate */}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {profile.club && (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-black tracking-wide shadow-sm"
                    style={{
                      backgroundColor: 'rgba(9, 13, 22, 0.78)',
                      borderColor: `${profile.club.primaryColor}88`,
                      color: '#ffffff',
                    }}
                  >
                    <Shield
                      className="h-3.5 w-3.5"
                      style={{ color: profile.club.primaryColor, fill: `${profile.club.primaryColor}44` }}
                    />
                    {profile.club.tag}
                  </span>
                )}

                {profile.equippedTitle && (
                  <StyledTitlePlate
                    title={profile.equippedTitle}
                    accentColor={equippedTitleObj?.accentColor || '#facc15'}
                  />
                )}
                {!profile.isGuest && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 font-mono text-[11px] font-black text-amber-200">
                    SEVİYE {detail.progression?.level ?? profile.level ?? 1}
                  </span>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300/85">
                {profile.club && (
                  <span className="font-semibold text-slate-200">{profile.club.name}</span>
                )}
                {!profile.isGuest && (
                  <>
                    <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                      <Trophy className="h-3.5 w-3.5" /> {profile.trophies} Turnuva Kupası
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      {activeSeason.name} • {activeSeason.daysRemaining} gün
                    </span>
                  </>
                )}
                {profile.isGuest && <span className="text-slate-300">Misafir Hesap</span>}
              </div>
            </div>
          </div>

          {/* Right: Prestige Peak League Crest Spotlight */}
          {!profile.isGuest && heroStep && highestRating && (
            <div className="flex items-center gap-4 self-start md:self-center rounded-2xl border border-white/10 bg-slate-950/60 px-5 py-3 backdrop-blur-md">
              <LeagueCrest
                leagueId={heroStep.league.id}
                division={heroStep.division}
                size="xl"
                showDivision
              />
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  En Yüksek Lig ({highestRating.mode === 'RANKED_5V5' ? '5V5' : '3V3'})
                </div>
                <div
                  className="text-xl font-black tracking-tight mt-0.5"
                  style={{ color: heroStep.league.color }}
                >
                  {heroStep.label}
                </div>
                <div className="text-xs font-mono text-slate-300 mt-0.5">
                  {highestRating.rankIndex === CHAMPION_RANK_INDEX
                    ? `${highestRating.championMmr ?? 0} MMR`
                    : `${highestRating.rp} / 100 RP`}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sleek Bottom Underline Tabs */}
        <div className="relative flex items-center gap-1 border-t border-white/10 bg-slate-950/55 px-4 sm:px-6 overflow-x-auto">
          {navTabs
            .filter((t) => t.visible)
            .map((t) => {
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`relative flex items-center gap-2 px-4 py-3 text-xs font-extrabold tracking-wide transition whitespace-nowrap ${
                    active ? 'text-amber-300' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span>{t.label}</span>
                  {t.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono font-bold ${
                        active
                          ? 'bg-amber-400/20 text-amber-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {t.badge}
                    </span>
                  )}
                  {active && (
                    <span className="absolute bottom-0 left-3 right-3 h-[2.5px] rounded-full bg-amber-400 shadow-[0_0_10px_#facc15]" />
                  )}
                </button>
              );
            })}
        </div>
      </div>

      {/* ============ TAB: GENEL (2-COLUMN ESPORTS LAYOUT) ============ */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT MAIN COLUMN */}
          <div className="lg:col-span-8 space-y-5">
            {/* Independent 3v3 & 5v5 Ranked Showcase Cards */}
            {!profile.isGuest && modeRatings.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {modeRatings.map((mr) => (
                  <ModeRankShowcaseCard key={mr.mode} rating={mr} />
                ))}
              </div>
            )}

            {/* Unified Career Performance Card (No 5 Empty Boxes!) */}
            <div className="rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0f172a] to-[#0a101d] p-5 shadow-xl space-y-5">
              <div className="flex flex-col sm:flex-row items-center gap-6">
                <WinrateRing
                  winRate={winRate}
                  wins={profile.wins}
                  losses={profile.losses}
                />

                <div className="flex-1 w-full grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-4 py-3">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">Maç</div>
                    <div className="mt-1 text-2xl font-black font-mono text-white">
                      {totalMatches}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">Kariyer</div>
                  </div>

                  <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-4 py-3">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">Gol</div>
                    <div className="mt-1 text-2xl font-black font-mono text-emerald-400">
                      {profile.goals}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">
                      {goalsPerMatch} / maç
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-4 py-3">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">Asist</div>
                    <div className="mt-1 text-2xl font-black font-mono text-cyan-300">
                      {profile.assists}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">
                      {assistsPerMatch} / maç
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-4 py-3">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">
                      Kurtarış
                    </div>
                    <div className="mt-1 text-2xl font-black font-mono text-amber-300">
                      {profile.saves}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">Savunma</div>
                  </div>
                </div>
              </div>

              {/* Recent Form Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Son Maç Formu
                </span>
                {recentMatches.length === 0 ? (
                  <span className="text-xs text-slate-500">Henüz oynanmış maç yok</span>
                ) : (
                  <div className="flex items-center gap-1.5">
                    {recentMatches.slice(0, 10).map((m) => (
                      <span
                        key={m.id}
                        title={`${m.redScore}-${m.blueScore} (${m.won ? 'Galibiyet' : 'Mağlubiyet'})`}
                        className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-black font-mono border ${
                          m.won
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                        }`}
                      >
                        {m.won ? 'G' : 'M'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT SIDEBAR COLUMN: TROPHY SHELF + SEASON */}
          {!profile.isGuest && (
            <div className="lg:col-span-4 space-y-5">
              {/* 6-Slot Trophy & Medal Shelf */}
              <div className="rounded-2xl border border-slate-800/90 bg-gradient-to-b from-[#10182b] to-[#0a101d] p-5 shadow-xl">
                <div className="flex items-center justify-between mb-3.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    <Trophy className="h-3.5 w-3.5" /> Vitrin Rafı
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubTab('showcase')}
                    className="text-[11px] font-bold text-slate-400 hover:text-amber-300 transition"
                  >
                    {isViewingSelf ? 'Düzenle →' : 'Tümü →'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {Array.from({ length: 6 }).map((_, idx) => {
                    const item = showcasedItems[idx];
                    if (item) {
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSubTab('showcase')}
                          title={item.label}
                          className="group flex flex-col items-center justify-center gap-1.5 rounded-xl border bg-slate-950/80 p-3 text-center transition hover:scale-[1.03]"
                          style={{
                            borderColor: `${item.accentColor}66`,
                            boxShadow: `inset 0 -12px 20px -12px ${item.accentColor}44`,
                          }}
                        >
                          {item.category === 'CUP' ? (
                            <Trophy className="h-6 w-6" style={{ color: item.accentColor }} />
                          ) : item.category === 'MEDAL' ? (
                            <Medal className="h-6 w-6" style={{ color: item.accentColor }} />
                          ) : (
                            <Award className="h-6 w-6" style={{ color: item.accentColor }} />
                          )}
                          <span className="text-[10px] font-bold text-slate-200 line-clamp-1 w-full">
                            {item.label}
                          </span>
                        </button>
                      );
                    }
                    return (
                      <button
                        key={`empty_${idx}`}
                        type="button"
                        onClick={() => setSubTab('showcase')}
                        className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-800 bg-slate-950/35 p-3 text-slate-700 hover:border-slate-700 hover:text-slate-500 transition"
                        title="Boş vitrin yuvası"
                      >
                        <Lock className="h-4 w-4 opacity-50" />
                        <span className="text-[9px] font-semibold uppercase tracking-wider">
                          Boş
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Compact Season & Archive Card */}
              <div className="rounded-2xl border border-slate-800/90 bg-gradient-to-b from-[#0f172a] to-[#0a101d] p-5 shadow-xl space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="inline-flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-white">
                      <Calendar className="h-3.5 w-3.5 text-amber-400" /> {activeSeason.name}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-amber-300">
                      {activeSeason.daysRemaining} gün kaldı
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-950 border border-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                      style={{ width: `${seasonProgressPct}%` }}
                    />
                  </div>
                </div>

                <div className="border-t border-slate-800/80 pt-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Geçmiş Sezonlar
                  </div>
                  {seasonHistory.length === 0 ? (
                    <div className="text-xs text-slate-500">
                      Sezon 1 bitiminde arşivlenir.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {seasonHistory.map((sh) => (
                        <div
                          key={sh.id}
                          className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-bold text-white">{sh.seasonName}</span>
                            <span className="ml-1.5 text-[10px] font-mono text-slate-500">
                              {sh.mode === 'RANKED_5V5' ? '5v5' : '3v3'}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="font-bold text-amber-300">{sh.peakRankLabel}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============ TAB: BAŞARI VİTRİNİ (SADECE KUPA, MADALYA & BAŞARIMLAR) ============ */}
      {subTab === 'showcase' && !profile.isGuest && (
        <div className="space-y-5">
          {/* 1. Pinned 6-Slot Trophy Pedestal */}
          <div className="rounded-2xl border border-amber-400/25 bg-gradient-to-br from-[#121a2f] to-[#0a101d] p-5 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2 text-sm font-black text-white">
                <Trophy className="h-4 w-4 text-amber-400" />
                Vitrin Rafı ({showcasedItems.length}/6)
              </div>
              {isViewingSelf && (
                <span className="text-[11px] text-slate-400">
                  Kazanılan kupa ve madalyaları sabitle
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
              {Array.from({ length: 6 }).map((_, idx) => {
                const item = showcasedItems[idx];
                if (item) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!isViewingSelf || showcaseSaving}
                      onClick={() => toggleShowcased(item)}
                      className="flex flex-col items-center justify-center gap-1.5 rounded-xl border bg-slate-950/85 p-3.5 text-center transition hover:brightness-110 disabled:cursor-default"
                      style={{
                        borderColor: `${item.accentColor}88`,
                        boxShadow: `0 0 18px -6px ${item.accentColor}66`,
                      }}
                    >
                      {item.category === 'CUP' ? (
                        <Trophy className="h-7 w-7" style={{ color: item.accentColor }} />
                      ) : (
                        <Medal className="h-7 w-7" style={{ color: item.accentColor }} />
                      )}
                      <span className="text-[11px] font-bold text-white line-clamp-2 w-full leading-tight">
                        {item.label}
                      </span>
                    </button>
                  );
                }
                return (
                  <div
                    key={`slot_${idx}`}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-800 bg-slate-950/40 p-3.5 text-slate-700"
                  >
                    <Lock className="h-4 w-4 opacity-50" />
                    <span className="text-[10px] font-semibold">Boş Yuva</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Tournament & Season Trophies / Medals */}
          <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                <Crown className="h-4 w-4" /> Turnuva & Sezon Kupaları
              </span>
              {isViewingSelf && trophiesAndMedals.length > 0 && (
                <span className="text-[11px] text-slate-500">Yıldızla vitrine sabitle</span>
              )}
            </div>

            {profile.championStreak > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-slate-950/80 px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/20 border border-amber-400/40">
                    <Trophy className="h-5 w-5 text-amber-300" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-white">
                      Aktif 24 Saatlik Turnuva Şampiyonu
                    </div>
                    <div className="text-[11px] text-amber-200/80">
                      Sahadaki diskinde yanan şampiyon kupası aktif
                    </div>
                  </div>
                </div>
                <ChampionCupBadge
                  streak={profile.championStreak}
                  championUntil={profile.championUntil}
                  showRemaining
                  size="md"
                />
              </div>
            )}

            {trophiesAndMedals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 py-7 text-center text-xs text-slate-500">
                Resmi turnuvaları kazanarak ve sezon sonu ligine ulaşarak kalıcı kupa ve madalyalar topla.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {trophiesAndMedals.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    disabled={!isViewingSelf || showcaseSaving}
                    onClick={() => toggleShowcased(r)}
                    className={`flex items-center justify-between rounded-xl border px-4 py-3.5 text-left text-xs transition ${
                      r.showcased
                        ? 'border-amber-400 bg-amber-400/10 text-white font-bold shadow-lg shadow-amber-400/10'
                        : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="flex items-center gap-3 truncate">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
                        style={{
                          backgroundColor: `${r.accentColor}18`,
                          borderColor: `${r.accentColor}55`,
                        }}
                      >
                        {r.category === 'CUP' ? (
                          <Trophy className="h-4.5 w-4.5" style={{ color: r.accentColor }} />
                        ) : (
                          <Medal className="h-4.5 w-4.5" style={{ color: r.accentColor }} />
                        )}
                      </span>
                      <span className="truncate">
                        <span className="block truncate font-bold text-white">{r.label}</span>
                        <span className="text-[10px] text-slate-500">
                          {new Date(r.unlockedAt).toLocaleDateString('tr-TR')}
                        </span>
                      </span>
                    </span>
                    {isViewingSelf && (
                      <Star
                        className={`h-4 w-4 shrink-0 ${
                          r.showcased ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                        }`}
                      />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 3. Career Achievements / Milestone Badges */}
          <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-200">
                <Award className="h-4 w-4 text-emerald-400" /> Kariyer Başarımları
              </span>
              <span className="font-mono text-xs font-bold text-emerald-400">
                {unlockedMilestoneCount} / {careerMilestones.length}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {careerMilestones.map((m) => {
                const done = m.current >= m.target;
                const pct = Math.min(100, Math.round((m.current / m.target) * 100));
                return (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-3.5 transition ${
                      done
                        ? 'bg-slate-950/85'
                        : 'border-slate-800/80 bg-slate-950/40 opacity-65'
                    }`}
                    style={
                      done
                        ? {
                            borderColor: `${m.color}66`,
                            boxShadow: `inset 0 -14px 24px -18px ${m.color}66`,
                          }
                        : undefined
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-lg border"
                        style={{
                          backgroundColor: done ? `${m.color}20` : 'rgba(15,23,42,0.8)',
                          borderColor: done ? `${m.color}70` : 'rgba(51,65,85,0.6)',
                        }}
                      >
                        {done ? (
                          <Award className="h-4 w-4" style={{ color: m.color }} />
                        ) : (
                          <Lock className="h-3.5 w-3.5 text-slate-600" />
                        )}
                      </span>
                      <span
                        className="font-mono text-[10px] font-bold"
                        style={{ color: done ? m.color : '#64748b' }}
                      >
                        {Math.min(m.current, m.target)}/{m.target}
                      </span>
                    </div>
                    <div className="mt-2.5 text-xs font-extrabold text-white">{m.label}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{m.desc}</div>
                    {m.rewardTitle && (
                      <div className="mt-1.5 flex items-center justify-between text-[10px]">
                        <span className="text-slate-400 truncate">
                          Unvan: <strong style={{ color: m.color }}>{m.rewardTitle}</strong>
                        </span>
                        <span className="font-mono font-bold text-amber-300/80 shrink-0">
                          +{m.xpReward} XP
                        </span>
                      </div>
                    )}
                    <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-900">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: m.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ============ TAB: MAÇ GEÇMİŞİ ============ */}
      {subTab === 'matches' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: 'Tümü' },
                { id: 'RANKED_3V3', label: '3v3 Dereceli' },
                { id: 'RANKED_5V5', label: '5v5 Dereceli' },
                { id: 'OTHER', label: 'Diğer' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setMatchFilter(f.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  matchFilter === f.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] overflow-hidden">
            {filteredMatches.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">Kayıtlı maç yok.</div>
            ) : (
              <div className="divide-y divide-slate-800/70">
                {filteredMatches.map((m) => {
                  const hasRp = typeof m.rpDelta === 'number';
                  return (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs hover:bg-slate-900/40 transition"
                    >
                      <div className="flex items-center gap-3.5">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-xl font-black font-mono ${
                            m.won
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/35'
                              : 'bg-rose-500/15 text-rose-400 border border-rose-500/35'
                          }`}
                        >
                          {m.won ? 'G' : 'M'}
                        </span>
                        <div>
                          <div className="flex items-center gap-2 font-bold text-white">
                            <span>
                              {m.mode === 'RANKED_3V3'
                                ? 'Dereceli 3v3'
                                : m.mode === 'RANKED_5V5'
                                  ? 'Dereceli 5v5'
                                  : m.mode === 'RANKED_1V1'
                                    ? 'Eski 1v1'
                                    : m.mode === 'RANKED_2V2'
                                      ? 'Eski 2v2'
                                      : m.mode === 'CVC'
                                        ? 'Kulüp Maçı'
                                        : m.mode === 'TOURNAMENT'
                                          ? 'Turnuva'
                                          : 'Özel Maç'}
                            </span>
                            <span className="rounded bg-slate-950 border border-slate-800 px-2 py-0.5 font-mono text-slate-200">
                              {m.redScore} - {m.blueScore}
                            </span>
                            {m.isOvertime && (
                              <span className="text-[10px] text-amber-400 font-black">
                                ALTIN GOL
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500 mt-0.5 font-mono text-[11px]">
                            {m.goals}G • {m.assists}A • {m.saves}K •{' '}
                            {new Date(m.createdAt).toLocaleDateString('tr-TR')}
                          </div>
                        </div>
                      </div>

                      <div className="font-mono font-bold text-right">
                        {hasRp ? (
                          <div>
                            <span
                              className={
                                (m.rpDelta ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }
                            >
                              {(m.rpDelta ?? 0) >= 0 ? `+${m.rpDelta}` : m.rpDelta} RP
                            </span>
                            {typeof m.rankIndexAfter === 'number' && (
                              <div className="text-[10px] text-slate-400">
                                {getRankStep(m.rankIndexAfter).label} • {m.rpAfter} RP
                              </div>
                            )}
                          </div>
                        ) : m.mmrDelta !== 0 ? (
                          <span className={m.mmrDelta > 0 ? 'text-emerald-400' : 'text-rose-400'}>
                            {m.mmrDelta > 0 ? `+${m.mmrDelta}` : m.mmrDelta}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============ TAB: GÖRÜNÜM (KİŞİSEL STİL STÜDYOSU — SADECE SANA AÇIK) ============ */}
      {subTab === 'appearance' && isViewingSelf && !profile.isGuest && (
        <div className="space-y-5">
          {/* 1. Profile Banners (Instant Live Apply!) */}
          <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-white">
                <Sparkles className="h-3.5 w-3.5 text-purple-400" /> Profil Bannerı
              </span>
              <span className="text-[11px] text-slate-500">Tıkla, yukarıda anında değişsin</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {PROFILE_BANNERS.map((b) => {
                const selected = draftBanner === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={saving}
                    onClick={() => void quickSaveVisual({ profileBanner: b.id })}
                    className={`group relative h-16 overflow-hidden rounded-xl border text-left transition ${
                      selected
                        ? 'border-amber-400 ring-2 ring-amber-400/35 scale-[1.02]'
                        : 'border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <ProfileBannerBackdrop bannerId={b.id} compact />
                    <div className="relative z-10 flex h-full flex-col justify-between p-2.5">
                      <div className="flex justify-end">
                        {selected && (
                          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-black text-white drop-shadow">
                        {b.name}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Avatar Frames | Metallic Name Styles | Avatar Emblems */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Animated Avatar Frames */}
            <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                  Avatar Çerçevesi
                </span>
                {profile.equippedFrame && (
                  <button
                    type="button"
                    disabled={showcaseSaving}
                    onClick={() => void applyShowcasePatch({ equipFrameId: null })}
                    className="text-[11px] font-semibold text-slate-400 hover:text-white"
                  >
                    Kaldır
                  </button>
                )}
              </div>
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {frames.map((r) => {
                  const visual = FRAME_STYLES[r.rewardKey];
                  return (
                    <button
                      key={r.id}
                      type="button"
                      disabled={showcaseSaving}
                      onClick={() =>
                        void applyShowcasePatch({ equipFrameId: r.equipped ? null : r.id })
                      }
                      className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                        r.equipped
                          ? 'border-amber-400 bg-amber-400/10 text-white font-bold'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <ProfileAvatarFrame
                          frameKey={r.rewardKey}
                          fallbackColor={r.accentColor}
                          emblem={draftEmblem}
                          jerseyNumber={draftNumber}
                          jerseyBg={jerseyBg}
                          size={42}
                        />
                        <span className="text-left">
                          <span className="block font-bold text-white">
                            {visual?.label || r.label}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {visual?.tierHint || 'Özel'}
                          </span>
                        </span>
                      </span>
                      {r.equipped && <Check className="h-4 w-4 text-amber-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Metallic Gradient Name Styles */}
            <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                  İsim Stili
                </span>
                {profile.equippedNameColor && (
                  <button
                    type="button"
                    disabled={showcaseSaving}
                    onClick={() => void applyShowcasePatch({ equipNameColorId: null })}
                    className="text-[11px] font-semibold text-slate-400 hover:text-white"
                  >
                    Kaldır
                  </button>
                )}
              </div>
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {nameColors.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-8 text-center text-xs text-slate-500">
                    Henüz açılmış isim stilin yok. Özel ödüllerden ve yüksek liglerden kazanılır.
                  </div>
                ) : (
                  nameColors.map((r) => {
                    const visual = NAME_STYLES[r.rewardKey];
                    return (
                      <button
                        key={r.id}
                        type="button"
                        disabled={showcaseSaving}
                        onClick={() =>
                          void applyShowcasePatch({ equipNameColorId: r.equipped ? null : r.id })
                        }
                        className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs transition ${
                          r.equipped
                            ? 'border-amber-400 bg-amber-400/10'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-left">
                          <StyledPlayerName
                            username={profile.username}
                            nameKey={r.rewardKey}
                            fallbackColor={r.accentColor}
                            className="text-base font-black leading-tight"
                          />
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {visual?.label || r.label}
                          </div>
                        </div>
                        {r.equipped && <Check className="h-4 w-4 text-amber-400 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Avatar Emblems + Titles */}
            <div className="space-y-4">
              {/* Avatar Emblem Picker */}
              <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-4 space-y-3">
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                  Profil Avatarı
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {AVATAR_EMBLEMS.map((em) => {
                    const selected = draftEmblem === em.id;
                    return (
                      <button
                        key={em.id}
                        type="button"
                        disabled={saving}
                        onClick={() => void quickSaveVisual({ avatarEmblem: em.id })}
                        title={em.name}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition ${
                          selected
                            ? 'border-amber-400 bg-amber-400/10'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        }`}
                      >
                        <div className="h-10 w-10 rounded-full overflow-hidden border border-slate-700">
                          <AvatarEmblemGraphic
                            emblem={em.id}
                            jerseyNumber={draftNumber}
                            jerseyBg={jerseyBg}
                            sizePx={40}
                          />
                        </div>
                        <span className="text-[9px] font-bold text-slate-300 truncate w-full text-center">
                          {em.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Titles */}
              <div className="rounded-2xl border border-slate-800/90 bg-[#0d1424] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                    Unvan
                  </span>
                  {profile.equippedTitle && (
                    <button
                      type="button"
                      disabled={showcaseSaving}
                      onClick={() => void applyShowcasePatch({ equipTitleId: null })}
                      className="text-[11px] font-semibold text-slate-400 hover:text-white"
                    >
                      Kaldır
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {titles.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      disabled={showcaseSaving}
                      onClick={() =>
                        void applyShowcasePatch({ equipTitleId: r.equipped ? null : r.id })
                      }
                      className={`rounded-lg transition ${
                        r.equipped ? 'ring-2 ring-amber-400' : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      <StyledTitlePlate title={r.label} accentColor={r.accentColor} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 3. In-Match Pitch Disc & Effects Settings */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Live Pitch Preview Card */}
            <div className="lg:col-span-4 rounded-2xl border border-slate-800/90 bg-gradient-to-b from-[#173b26] via-[#133220] to-[#0d2217] p-6 flex flex-col items-center justify-center relative overflow-hidden min-h-[240px] shadow-xl">
              <div
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(90deg, rgba(255,255,255,0.12) 0px, rgba(255,255,255,0.12) 28px, transparent 28px, transparent 56px)',
                }}
              />
              <div className="relative flex flex-col items-center">
                <div
                  className="flex h-28 w-28 items-center justify-center rounded-full border-2 transition-all duration-300"
                  style={{
                    borderColor: equippedKickSpec.color,
                    boxShadow: `0 0 28px ${equippedKickSpec.color}66`,
                  }}
                >
                  <div
                    className="flex h-20 w-20 items-center justify-center rounded-full border-[4px] text-3xl font-black text-white shadow-2xl"
                    style={{
                      backgroundColor: jerseyBg,
                      borderColor: draftColor,
                    }}
                  >
                    {draftNumber}
                  </div>
                </div>
                <div className="mt-3 text-xs font-black text-white drop-shadow">
                  {profile.club ? `[${profile.club.tag}] ` : ''}
                  {profile.username}
                </div>
                <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-black/40 border border-white/10 px-3 py-0.5 text-[10px] font-bold text-slate-200">
                  <Palette className="h-3 w-3 text-amber-300" />
                  Saha Diski • {equippedKickSpec.name}
                </div>
              </div>
            </div>

            {/* Pitch Controls Card */}
            <div className="lg:col-span-8 rounded-2xl border border-slate-800/90 bg-[#0d1424] p-5 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">
                      Forma Numarası
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={draftNumber}
                      onChange={(e) => setDraftNumber(Number(e.target.value))}
                      className="w-24 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-lg font-black text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-2">Kenar Rengi</label>
                    <div className="flex flex-wrap gap-2">
                      {AVATAR_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setDraftColor(c)}
                          className={`h-7 w-7 rounded-full border-2 transition ${
                            draftColor === c
                              ? 'border-white scale-110'
                              : 'border-transparent opacity-70 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="text-xs font-bold text-slate-300 mb-2">Şut Efekti</div>
                  {KICK_EFFECTS.map((ef) => (
                    <button
                      key={ef.id}
                      type="button"
                      onClick={() => setDraftKick(ef.id)}
                      className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-xs transition ${
                        draftKick === ef.id
                          ? 'border-amber-400 bg-amber-400/10 text-white font-bold'
                          : 'border-slate-800 bg-slate-900/50 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: ef.color }}
                        />
                        {ef.name}
                      </span>
                      {draftKick === ef.id && <Check className="h-3.5 w-3.5 text-amber-400" />}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="text-xs font-bold text-slate-300 mb-2">Gol Sevinci</div>
                  {GOAL_CELEBRATIONS.map((cel) => (
                    <button
                      key={cel.id}
                      type="button"
                      onClick={() => setDraftCelebration(cel.id)}
                      className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-xs transition ${
                        draftCelebration === cel.id
                          ? 'border-amber-400 bg-amber-400/10 text-white font-bold'
                          : 'border-slate-800 bg-slate-900/50 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: cel.color }}
                        />
                        {cel.name}
                      </span>
                      {draftCelebration === cel.id && <Check className="h-3.5 w-3.5 text-amber-400" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveAppearance()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-6 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300 disabled:opacity-50 transition shadow-lg shadow-amber-400/20"
                >
                  {savedToast ? (
                    <>
                      <Check className="h-4 w-4" /> Kaydedildi
                    </>
                  ) : saving ? (
                    'Kaydediliyor...'
                  ) : (
                    'Saha Ayarlarını Kaydet'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============ 30-DAY USERNAME CHANGE MODAL ============ */}
      {nickModalOpen && isViewingSelf && !profile.isGuest && (() => {
        const nextAllowedMs = profile.nextUsernameChangeAt
          ? new Date(profile.nextUsernameChangeAt).getTime()
          : 0;
        const remainingMs = Math.max(0, nextAllowedMs - Date.now());
        const onCooldown = remainingMs > 0;
        const remDays = Math.floor(remainingMs / (24 * 60 * 60 * 1000));
        const remHours = Math.ceil((remainingMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            onClick={() => setNickModalOpen(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0e1524] p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Pencil className="h-4 w-4 text-amber-400" />
                  <h3 className="text-base font-black text-white">Kullanıcı Adını Değiştir</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setNickModalOpen(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {onCooldown ? (
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 space-y-1.5 text-xs">
                  <div className="font-black text-amber-300">
                    30 Günlük Bekleme Süresi Aktif
                  </div>
                  <p className="text-slate-300">
                    Kullanıcı adını 30 günde bir değiştirebilirsin. Kalan süre:{' '}
                    <strong className="text-white font-mono">
                      {remDays > 0 ? `${remDays} gün ${remHours} saat` : `${Math.max(1, remHours)} saat`}
                    </strong>
                    .
                  </p>
                  <div className="text-[11px] font-mono text-slate-400">
                    Sonraki değişim tarihi:{' '}
                    {new Date(nextAllowedMs).toLocaleDateString('tr-TR')}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleChangeUsername} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-300">
                      Yeni Kullanıcı Adı
                    </label>
                    <input
                      type="text"
                      value={newNick}
                      onChange={(e) => setNewNick(e.target.value)}
                      minLength={3}
                      maxLength={18}
                      required
                      placeholder="3-18 karakter (harf, rakam, _)"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
                    />
                    <p className="text-[11px] text-slate-400">
                      Değiştirdikten sonra tekrar değiştirmek için <strong className="text-slate-200">30 gün</strong> beklemen gerekir.
                    </p>
                  </div>

                  {nickError && (
                    <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs text-red-300">
                      {nickError}
                    </div>
                  )}

                  {nickSuccess && (
                    <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-300 font-semibold">
                      {nickSuccess}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setNickModalOpen(false)}
                      className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800"
                    >
                      İptal
                    </button>
                    <button
                      type="submit"
                      disabled={nickSaving || !newNick.trim() || newNick.trim() === profile.username}
                      className="rounded-xl bg-amber-400 px-5 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 disabled:opacity-40 transition"
                    >
                      {nickSaving ? 'Kaydediliyor...' : 'Değiştir'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
