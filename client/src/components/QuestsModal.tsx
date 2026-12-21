import { useEffect, useState } from 'react';
import {
  Award,
  Check,
  Clock,
  Crown,
  Flame,
  Gift,
  Loader2,
  Lock,
  Shield,
  Sparkles,
  Swords,
  Target,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type {
  AchievementItemDTO,
  ProgressionOverviewDTO,
  UserProfile,
} from '@haxarena/shared';
import { api } from '../services/api';
import { soundEngine } from '../audio/SoundEngine';
import { StyledPlayerName, StyledTitlePlate } from './ProfileCosmetics';

type QuestModalTab = 'daily' | 'achievements' | 'titles';

interface QuestsModalProps {
  open: boolean;
  initialTab?: QuestModalTab;
  user: UserProfile;
  progression: ProgressionOverviewDTO | null;
  onClose: () => void;
  onProgressionUpdated: (next: ProgressionOverviewDTO, profile?: UserProfile) => void;
  onRequireLogin: () => void;
}

function formatResetCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function AchievementIcon({
  icon,
  color,
  unlocked,
}: {
  icon: AchievementItemDTO['icon'];
  color: string;
  unlocked: boolean;
}) {
  const cls = 'h-4 w-4';
  const style = unlocked ? { color } : undefined;
  if (!unlocked) return <Lock className="h-3.5 w-3.5 text-slate-600" />;
  switch (icon) {
    case 'trophy':
      return <Trophy className={cls} style={style} />;
    case 'flame':
      return <Flame className={cls} style={style} />;
    case 'target':
      return <Target className={cls} style={style} />;
    case 'shield':
      return <Shield className={cls} style={style} />;
    case 'zap':
      return <Zap className={cls} style={style} />;
    case 'crown':
      return <Crown className={cls} style={style} />;
    case 'swords':
      return <Swords className={cls} style={style} />;
    default:
      return <Sparkles className={cls} style={style} />;
  }
}

export function QuestsModal({
  open,
  initialTab = 'daily',
  user,
  progression,
  onClose,
  onProgressionUpdated,
  onRequireLogin,
}: QuestsModalProps) {
  const [tab, setTab] = useState<QuestModalTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [claimingKey, setClaimingKey] = useState<string | null>(null);
  const [equippingId, setEquippingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msLeft, setMsLeft] = useState<number>(progression?.msUntilReset ?? 0);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError(null);
      setFeedback(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open || user.isGuest) return;
    setLoading(true);
    void api
      .getMyProgression()
      .then((res) => {
        onProgressionUpdated(res.progression);
        setMsLeft(res.progression.msUntilReset);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Görevler yüklenemedi.');
      })
      .finally(() => setLoading(false));
  }, [open, user.isGuest]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !progression) return;
    setMsLeft(progression.msUntilReset);
    const id = window.setInterval(() => {
      setMsLeft((prev) => Math.max(0, prev - 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, progression?.msUntilReset, progression?.dateKey]);

  if (!open) return null;

  const handleClaim = async (questKey: string) => {
    setClaimingKey(questKey);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.claimDailyQuest(questKey);
      soundEngine.play('quest_complete');
      onProgressionUpdated(res.progression, res.profile);
      setFeedback(
        res.bonusAwarded > 0
          ? `+${res.xpAwarded} XP alındı ve 4/4 Günlük Bonus (+${res.bonusAwarded} XP) kazanıldı!`
          : `+${res.xpAwarded} Arena XP hesabına eklendi!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ödül alınamadı.');
    } finally {
      setClaimingKey(null);
    }
  };

  const handleEquipTitle = async (rewardId: string | null) => {
    setEquippingId(rewardId ?? 'none');
    setError(null);
    setFeedback(null);
    try {
      const res = await api.equipTitle(rewardId);
      soundEngine.playQuickChat();
      onProgressionUpdated(res.progression, res.profile);
      setFeedback(rewardId ? 'Yeni unvanın kuşanıldı!' : 'Aktif unvan kaldırıldı.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unvan güncellenemedi.');
    } finally {
      setEquippingId(null);
    }
  };

  const claimedDailyCount = progression
    ? progression.dailyQuests.filter((q) => q.claimed).length
    : 0;
  const totalDailyCount = progression?.dailyQuests.length ?? 4;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-b from-[#111a2e] via-[#0c1322] to-[#080d18] shadow-2xl"
        style={{
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12), 0 28px 70px rgba(0,0,0,0.8)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top metallic gold/cyan accent line */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
          style={{
            background: 'linear-gradient(90deg, #facc15 0%, #f97316 45%, #22d3ee 100%)',
          }}
        />

        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 sm:px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/40 bg-gradient-to-br from-amber-400/20 to-orange-500/15 text-amber-300 shadow-lg">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black tracking-wide text-white">
                GÖREVLER, BAŞARIMLAR & UNVANLAR
              </h2>
              <p className="text-xs text-slate-400">
                Günlük görevleri tamamla, Arena XP topla ve kalıcı unvanların kilidini aç
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-800 bg-slate-900/80 p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Guest Gate */}
        {user.isGuest ? (
          <div className="p-8 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/10 text-amber-300">
              <Lock className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-black text-white">
                Görev ve Unvanlar Kayıtlı Oyuncular İçindir
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Ücretsiz hesap oluşturarak her gün yenilenen 4 günlük görevi tamamlayabilir, 12 kalıcı
                başarım rozetini ve özel profil unvanlarını hesabında saklayabilirsin.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequireLogin();
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-5 py-2.5 text-xs font-black text-slate-950 hover:brightness-110 transition shadow-lg shadow-amber-400/25"
            >
              Giriş Yap / Kayıt Ol
            </button>
          </div>
        ) : (
          <>
            {/* Arena Level Bar + Tab Strip */}
            <div className="border-b border-white/10 bg-slate-950/50 px-5 sm:px-6 pt-3.5 pb-0 space-y-3">
              {progression && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0d1527]/90 px-4 py-2.5">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/50 bg-gradient-to-b from-amber-400/25 to-orange-500/15 font-mono text-sm font-black text-amber-200 shadow-inner">
                      {progression.level}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-extrabold text-white">
                          Arena Seviyesi {progression.level}
                        </span>
                        <span className="font-mono text-[11px] text-amber-300 font-bold">
                          {progression.currentXpInLevel} / {progression.xpForNextLevel} XP
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-950 border border-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-cyan-400 transition-all duration-500"
                          style={{ width: `${Math.max(4, progression.progressPct)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-[11px] font-mono text-slate-300 shrink-0">
                    <Clock className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Yenilenme:</span>
                    <strong className="text-white">{formatResetCountdown(msLeft)}</strong>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-1">
                {(
                  [
                    {
                      id: 'daily',
                      label: 'Günlük Görevler',
                      badge: progression?.claimableCount || 0,
                      highlightBadge: true,
                    },
                    {
                      id: 'achievements',
                      label: 'Başarımlar',
                      sub: progression
                        ? `${progression.unlockedAchievementsCount}/${progression.achievements.length}`
                        : '',
                    },
                    {
                      id: 'titles',
                      label: 'Unvanlarım',
                      sub: progression ? `${progression.titles.length}` : '',
                    },
                  ] as const
                ).map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`relative flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold tracking-wide transition ${
                        active ? 'text-amber-300' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>{item.label}</span>
                      {'badge' in item && item.badge > 0 && (
                        <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 animate-pulse">
                          {item.badge}
                        </span>
                      )}
                      {'sub' in item && item.sub && (
                        <span className="rounded-md bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                          {item.sub}
                        </span>
                      )}
                      {active && (
                        <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(250,204,21,0.85)]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              {feedback && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-bold text-emerald-200">
                  <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>{feedback}</span>
                </div>
              )}
              {error && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/15 px-3.5 py-2.5 text-xs font-semibold text-red-200">
                  {error}
                </div>
              )}

              {loading && !progression ? (
                <div className="flex items-center justify-center py-12 gap-2 text-xs text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                  Görevler yükleniyor...
                </div>
              ) : !progression ? null : (
                <>
                  {/* TAB 1: DAILY QUESTS */}
                  {tab === 'daily' && (
                    <div className="space-y-4">
                      {/* 4/4 Daily Bonus Chest Banner */}
                      <div
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
                          progression.dailyAllClaimed
                            ? 'border-emerald-400/45 bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-slate-950/80'
                            : 'border-amber-400/30 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-slate-950/80'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                              progression.dailyAllClaimed
                                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                                : 'border-amber-400/40 bg-amber-400/15 text-amber-300'
                            }`}
                          >
                            <Gift className="h-5 w-5" />
                          </div>
                          <div>
                            <div className="text-xs font-black text-white">
                              Günlük Tamamlama Bonusu (+{progression.dailyBonusXp} XP)
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {progression.dailyAllClaimed
                                ? 'Bugünün tüm görev ödüllerini ve bonus sandığını topladın!'
                                : 'Bugünün 4 görevini de tamamlayıp ödüllerini aldığında otomatik eklenir.'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1">
                            {Array.from({ length: totalDailyCount }).map((_, idx) => (
                              <span
                                key={idx}
                                className={`h-2.5 w-6 rounded-full transition ${
                                  idx < claimedDailyCount
                                    ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                                    : 'bg-slate-800'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="font-mono text-xs font-black text-amber-300">
                            {claimedDailyCount}/{totalDailyCount}
                          </span>
                        </div>
                      </div>

                      {/* 4 Daily Quest Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {progression.dailyQuests.map((q) => {
                          const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
                          const canClaim = q.completed && !q.claimed;
                          return (
                            <div
                              key={q.key}
                              className={`relative overflow-hidden rounded-2xl border p-4 transition ${
                                canClaim
                                  ? 'border-amber-400/60 bg-gradient-to-br from-amber-500/15 via-[#11192d] to-[#0a101d] shadow-lg shadow-amber-500/10'
                                  : q.claimed
                                    ? 'border-emerald-500/30 bg-[#0b1322]/75 opacity-80'
                                    : 'border-slate-800/90 bg-[#0d1526]/90'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="text-sm font-black text-white">{q.title}</div>
                                  <div className="text-xs text-slate-400 mt-0.5">
                                    {q.description}
                                  </div>
                                </div>
                                <span
                                  className="shrink-0 rounded-lg border px-2 py-0.5 font-mono text-[11px] font-black"
                                  style={{
                                    backgroundColor: `${q.accentColor}18`,
                                    borderColor: `${q.accentColor}48`,
                                    color: q.accentColor,
                                  }}
                                >
                                  +{q.xpReward} XP
                                </span>
                              </div>

                              <div className="mt-3.5 space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] font-mono">
                                  <span className="text-slate-400">İlerleme</span>
                                  <span className="font-bold text-white">
                                    {q.progress} / {q.target}
                                  </span>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950 border border-slate-800">
                                  <div
                                    className="h-full rounded-full transition-all duration-500"
                                    style={{
                                      width: `${pct}%`,
                                      backgroundColor: q.claimed ? '#34d399' : q.accentColor,
                                    }}
                                  />
                                </div>
                              </div>

                              <div className="mt-3.5 flex justify-end">
                                {q.claimed ? (
                                  <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-bold text-emerald-300">
                                    <Check className="h-3.5 w-3.5" /> Ödül Alındı
                                  </span>
                                ) : canClaim ? (
                                  <button
                                    type="button"
                                    disabled={claimingKey === q.key}
                                    onClick={() => void handleClaim(q.key)}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-3.5 py-1.5 text-xs font-black text-slate-950 hover:brightness-110 transition shadow-md shadow-amber-400/30 disabled:opacity-60"
                                  >
                                    {claimingKey === q.key ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Gift className="h-3.5 w-3.5" />
                                    )}
                                    Ödülü Al
                                  </button>
                                ) : (
                                  <span className="text-[11px] font-semibold text-slate-500">
                                    Devam ediyor
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="text-[11px] text-slate-500 text-center">
                        Dereceli, Özel Oda, Kulüp ve Turnuva maçlarındaki tüm performansın otomatik
                        olarak sayılır.
                      </div>
                    </div>
                  )}

                  {/* TAB 2: ACHIEVEMENTS */}
                  {tab === 'achievements' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {progression.achievements.map((ach) => {
                        const pct = Math.min(100, Math.round((ach.progress / ach.target) * 100));
                        return (
                          <div
                            key={ach.key}
                            className={`rounded-2xl border p-4 transition ${
                              ach.unlocked
                                ? 'bg-[#0e172a]'
                                : 'border-slate-800/80 bg-slate-950/50 opacity-75'
                            }`}
                            style={
                              ach.unlocked
                                ? {
                                    borderColor: `${ach.accentColor}66`,
                                    boxShadow: `inset 0 -16px 26px -22px ${ach.accentColor}88`,
                                  }
                                : undefined
                            }
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                                  style={{
                                    backgroundColor: ach.unlocked
                                      ? `${ach.accentColor}20`
                                      : 'rgba(15,23,42,0.85)',
                                    borderColor: ach.unlocked
                                      ? `${ach.accentColor}65`
                                      : 'rgba(51,65,85,0.6)',
                                  }}
                                >
                                  <AchievementIcon
                                    icon={ach.icon}
                                    color={ach.accentColor}
                                    unlocked={ach.unlocked}
                                  />
                                </span>
                                <div>
                                  <div className="text-xs font-black text-white flex items-center gap-1.5">
                                    {ach.title}
                                    {ach.unlocked && (
                                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-400">{ach.description}</div>
                                </div>
                              </div>
                              <span
                                className="font-mono text-[11px] font-bold shrink-0"
                                style={{ color: ach.unlocked ? ach.accentColor : '#64748b' }}
                              >
                                {ach.progress}/{ach.target}
                              </span>
                            </div>

                            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-950 border border-slate-800">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{ width: `${pct}%`, backgroundColor: ach.accentColor }}
                              />
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                              <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-slate-900/90 px-2 py-0.5 text-slate-300">
                                Unvan:{' '}
                                <strong style={{ color: ach.accentColor }}>
                                  {ach.rewardTitle}
                                </strong>
                              </span>
                              <span className="font-mono font-bold text-amber-300/90">
                                +{ach.xpReward} XP
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* TAB 3: UNLOCKED TITLES */}
                  {tab === 'titles' && (
                    <div className="space-y-4">
                      {/* Live Preview Card */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3.5">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Aktif Görünüm Önizleme
                          </div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <StyledPlayerName
                              username={user.username}
                              nameKey={user.equippedNameKey}
                              fallbackColor={user.equippedNameColor}
                              className="text-lg font-black"
                            />
                            {user.equippedTitle ? (
                              <StyledTitlePlate
                                title={user.equippedTitle}
                                accentColor={
                                  progression.titles.find((t) => t.equipped)?.accentColor ||
                                  '#facc15'
                                }
                              />
                            ) : (
                              <span className="text-xs text-slate-500">Unvan seçili değil</span>
                            )}
                          </div>
                        </div>

                        {progression.equippedTitleId && (
                          <button
                            type="button"
                            disabled={equippingId !== null}
                            onClick={() => void handleEquipTitle(null)}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-300 hover:bg-slate-800 hover:text-white transition"
                          >
                            Unvanı Kaldır
                          </button>
                        )}
                      </div>

                      {progression.titles.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/40 p-8 text-center space-y-2">
                          <Crown className="h-7 w-7 text-slate-600 mx-auto" />
                          <div className="text-sm font-bold text-slate-300">
                            Henüz açık unvanın yok
                          </div>
                          <p className="text-xs text-slate-500 max-w-sm mx-auto">
                            İlk maçını kazanarak <strong>Arena Çaylağı</strong> unvanını açabilir,
                            başarımları tamamlayarak 12+ özel unvan toplayabilirsin.
                          </p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {progression.titles.map((t) => {
                            const active = t.equipped;
                            return (
                              <div
                                key={t.id}
                                className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                                  active
                                    ? 'border-amber-400/70 bg-amber-400/10 shadow-lg shadow-amber-400/10'
                                    : 'border-slate-800 bg-[#0d1424] hover:border-slate-700'
                                }`}
                              >
                                <div className="space-y-1 min-w-0">
                                  <StyledTitlePlate title={t.label} accentColor={t.accentColor} />
                                  <div className="text-[10px] text-slate-500">
                                    Kazanıldı: {new Date(t.unlockedAt).toLocaleDateString('tr-TR')}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={equippingId !== null}
                                  onClick={() => void handleEquipTitle(active ? null : t.id)}
                                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-black transition ${
                                    active
                                      ? 'border border-amber-400/50 bg-amber-400/20 text-amber-200 hover:bg-amber-400/30'
                                      : 'bg-slate-800 text-white hover:bg-amber-400 hover:text-slate-950'
                                  }`}
                                >
                                  {equippingId === t.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : active ? (
                                    'Aktif'
                                  ) : (
                                    'Kuşan'
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
