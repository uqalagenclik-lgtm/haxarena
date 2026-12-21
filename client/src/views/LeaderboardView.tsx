import { useEffect, useState } from 'react';
import { Trophy, Shield, RefreshCw, Calendar, Crown } from 'lucide-react';
import {
  CHAMPION_RANK_INDEX,
  getRankStep,
  type ClubSummary,
  type LeaderboardEntry,
  type RankedMode,
  type SeasonInfo,
} from '@haxarena/shared';
import { api } from '../services/api';
import { LeagueCrest } from '../components/LeagueCrest';
import { RankBadge } from '../components/RankBadge';
import { ChampionCupBadge } from '../components/ChampionCupBadge';

interface LeaderboardViewProps {
  onInspectPlayer?: (username: string) => void;
}

type LeaderboardTab = 'RANKED_3V3' | 'RANKED_5V5' | 'clubs';

export function LeaderboardView({ onInspectPlayer }: LeaderboardViewProps) {
  const [tab, setTab] = useState<LeaderboardTab>('RANKED_3V3');
  const [players, setPlayers] = useState<LeaderboardEntry[]>([]);
  const [season, setSeason] = useState<SeasonInfo | null>(null);
  const [clubs, setClubs] = useState<ClubSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async (activeTab: LeaderboardTab = tab) => {
    setLoading(true);
    try {
      if (activeTab === 'clubs') {
        const cRes = await api.getClubLeaderboard();
        setClubs(cRes.leaderboard);
      } else {
        const pRes = await api.getPlayerLeaderboard(activeTab as RankedMode);
        setPlayers(pRes.leaderboard);
        setSeason(pRes.season);
      }
    } catch (err) {
      console.error('Leaderboard load error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(tab);
  }, [tab]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-black text-white">Sıralama</h2>
          {season && tab !== 'clubs' && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-300">
              <Calendar className="h-3.5 w-3.5" />
              {season.name} • {season.daysRemaining} gün kaldı
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-slate-800 bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setTab('RANKED_3V3')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                tab === 'RANKED_3V3'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" /> 3v3
            </button>
            <button
              type="button"
              onClick={() => setTab('RANKED_5V5')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                tab === 'RANKED_5V5'
                  ? 'bg-pink-400 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" /> 5v5
            </button>
            <button
              type="button"
              onClick={() => setTab('clubs')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                tab === 'clubs'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Shield className="h-3.5 w-3.5" /> Kulüpler
            </button>
          </div>
          <button
            type="button"
            onClick={() => void load(tab)}
            className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white transition"
            title="Yenile"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {tab !== 'clubs' ? (
        <div className="space-y-5">
          {/* 3D ESPORTS TOP-3 PODIUM SHOWCASE */}
          {!loading && players.length >= 1 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              {[players[1], players[0], players[2]].map((p, slotIdx) => {
                if (!p) return <div key={slotIdx} className="hidden md:block" />;
                const isFirst = p.rank === 1;
                const isSecond = p.rank === 2;
                const step = getRankStep(p.rankIndex);
                const isChamp = p.rankIndex === CHAMPION_RANK_INDEX;
                const accent = isFirst ? '#facc15' : isSecond ? '#cbd5e1' : '#fb923c';

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onInspectPlayer?.(p.username)}
                    className={`hax-card-3d relative overflow-hidden rounded-2xl border p-5 text-center transition hover:-translate-y-1 ${
                      isFirst
                        ? 'order-first md:order-none border-amber-400/55 bg-gradient-to-b from-amber-500/[0.15] via-[#11192c] to-[#0a101d] md:pb-7 shadow-xl shadow-amber-500/10'
                        : isSecond
                          ? 'border-slate-400/35 bg-gradient-to-b from-slate-400/[0.10] via-[#0f1728] to-[#0a101d]'
                          : 'border-orange-400/35 bg-gradient-to-b from-orange-500/[0.10] via-[#0f1728] to-[#0a101d]'
                    }`}
                  >
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 h-0.5"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
                      }}
                    />
                    <div className="flex items-center justify-between text-[11px] font-black mb-2">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 border"
                        style={{
                          color: accent,
                          borderColor: `${accent}55`,
                          backgroundColor: `${accent}18`,
                        }}
                      >
                        {isFirst && <Crown className="h-3 w-3" />}#{p.rank}
                      </span>
                      <span className="font-mono text-slate-400">
                        {isChamp ? `${p.mmr} MMR` : `${p.rp} RP`}
                      </span>
                    </div>

                    <div className="flex flex-col items-center">
                      <LeagueCrest
                        leagueId={step.league.id}
                        division={step.division}
                        size={isFirst ? 'lg' : 'md'}
                        showDivision
                      />
                      <div className="mt-3 flex items-center justify-center gap-1.5">
                        <span
                          className="text-base font-black truncate max-w-[170px]"
                          style={{ color: p.equippedNameColor || '#ffffff' }}
                        >
                          {p.clubTag ? `[${p.clubTag}] ` : ''}
                          {p.username}
                        </span>
                        <ChampionCupBadge streak={p.championStreak} />
                      </div>
                      {p.equippedTitle && (
                        <div className="mt-1 inline-flex items-center rounded-md border border-amber-400/35 bg-amber-400/10 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                          {p.equippedTitle}
                        </div>
                      )}
                      <div className="mt-1 text-xs font-semibold text-slate-400">
                        {step.label} •{' '}
                        <span className="text-emerald-400">{p.wins}G</span> /{' '}
                        <span className="text-rose-400">{p.losses}M</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="hax-card-3d overflow-x-auto rounded-2xl border border-slate-800/90 bg-[#0d1424]">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400 bg-slate-900/60">
                <th className="px-4 py-3.5 w-16">Sıra</th>
                <th className="px-4 py-3.5">Oyuncu</th>
                <th className="px-4 py-3.5">Kulüp</th>
                <th className="px-4 py-3.5">Lig</th>
                <th className="px-4 py-3.5 text-right">Puan</th>
                <th className="px-4 py-3.5 text-right">Kupa</th>
                <th className="px-4 py-3.5 text-right">G / M</th>
                <th className="px-4 py-3.5 text-right">Oran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {players.map((p) => {
                const total = p.wins + p.losses;
                const wr = total > 0 ? Math.round((p.wins / total) * 100) : 0;
                const isChamp = p.rankIndex === CHAMPION_RANK_INDEX;
                return (
                  <tr
                    key={p.id}
                    onClick={() => onInspectPlayer?.(p.username)}
                    className="hover:bg-slate-900/50 transition cursor-pointer"
                  >
                    <td className="px-4 py-3 font-mono font-bold">
                      {p.rank <= 3 ? (
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-black border ${
                            p.rank === 1
                              ? 'bg-amber-400/20 border-amber-400/60 text-amber-300'
                              : p.rank === 2
                                ? 'bg-slate-300/15 border-slate-300/50 text-slate-200'
                                : 'bg-orange-500/15 border-orange-400/50 text-orange-300'
                          }`}
                        >
                          {p.rank}
                        </span>
                      ) : (
                        <span className="text-slate-400">#{p.rank}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-7 w-7 items-center justify-center rounded-full border-2 text-[10px] font-black text-white shrink-0 bg-slate-900"
                          style={{
                            borderColor: p.equippedFrame || p.avatarColor,
                            boxShadow: p.equippedFrame ? `0 0 10px ${p.equippedFrame}66` : undefined,
                          }}
                        >
                          {p.jerseyNumber}
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className="font-bold"
                              style={{ color: p.equippedNameColor || '#ffffff' }}
                            >
                              {p.username}
                            </span>
                            <ChampionCupBadge streak={p.championStreak} />
                          </div>
                          {p.equippedTitle && (
                            <div className="text-[10px] font-semibold text-amber-300/80">
                              {p.equippedTitle}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {p.clubTag ? (
                        <span className="rounded bg-slate-800 border border-slate-700 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300">
                          [{p.clubTag}]
                        </span>
                      ) : (
                        <span className="text-xs text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <RankBadge
                        rankIndex={p.rankIndex}
                        rp={p.rp}
                        championMmr={isChamp ? p.mmr : undefined}
                        showDetail={false}
                        size="sm"
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-white">
                      {isChamp ? (
                        <span className="text-amber-300">{p.mmr} MMR</span>
                      ) : (
                        <span>{p.rp} RP</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-amber-300">
                      {p.trophies > 0 ? (
                        <span className="inline-flex items-center justify-end gap-1">
                          <Trophy className="h-3.5 w-3.5" /> {p.trophies}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs">
                      <span className="text-emerald-400">{p.wins}</span>
                      <span className="text-slate-600"> / </span>
                      <span className="text-red-400">{p.losses}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-300">
                      %{wr}
                    </td>
                  </tr>
                );
              })}
              {!loading && players.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    Bu modda henüz sıralamaya giren oyuncu yok.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-[#0e1524]">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400 bg-slate-900/60">
                <th className="px-4 py-3.5 w-16">Sıra</th>
                <th className="px-4 py-3.5">Kulüp</th>
                <th className="px-4 py-3.5">Etiket</th>
                <th className="px-4 py-3.5 text-right">Üye</th>
                <th className="px-4 py-3.5 text-right">Kupa</th>
                <th className="px-4 py-3.5 text-right">G / M</th>
                <th className="px-4 py-3.5 text-right">Kulüp Puanı</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {clubs.map((c, idx) => (
                <tr key={c.id} className="hover:bg-slate-900/50 transition">
                  <td className="px-4 py-3 font-mono font-bold">
                    {idx < 3 ? (
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-black border ${
                          idx === 0
                            ? 'bg-amber-400/20 border-amber-400/60 text-amber-300'
                            : idx === 1
                              ? 'bg-slate-300/15 border-slate-300/50 text-slate-200'
                              : 'bg-orange-500/15 border-orange-400/50 text-orange-300'
                        }`}
                      >
                        {idx + 1}
                      </span>
                    ) : (
                      <span className="text-slate-400">#{idx + 1}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-4 w-4 rounded-full border-2 shrink-0"
                        style={{
                          backgroundColor: c.primaryColor,
                          borderColor: c.secondaryColor,
                        }}
                      />
                      <span className="font-bold text-white">{c.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-800 border border-slate-700 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                      [{c.tag}]
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-300">
                    {c.memberCount}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-amber-300">
                    {c.trophies > 0 ? (
                      <span className="inline-flex items-center justify-end gap-1">
                        <Trophy className="h-3.5 w-3.5" /> {c.trophies}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs">
                    <span className="text-emerald-400">{c.wins}</span>
                    <span className="text-slate-600"> / </span>
                    <span className="text-red-400">{c.losses}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-emerald-400">
                    {c.points} puan
                  </td>
                </tr>
              ))}
              {!loading && clubs.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    Henüz kurulmuş kulüp yok.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
