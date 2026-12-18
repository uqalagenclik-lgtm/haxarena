import { useEffect, useState } from 'react';
import { Swords, Users, Loader2, XCircle, Lock, Trophy } from 'lucide-react';
import { CURRENT_SEASON, getRankInfo, RANK_TIERS, type QueueStatus, type UserProfile } from '@haxarena/shared';
import type { TypedSocket } from '../services/socket';
import { RankBadge } from '../components/RankBadge';

interface RankedViewProps {
  socket: TypedSocket;
  user: UserProfile;
  queueStatus: QueueStatus;
  onRequireLogin?: () => void;
}

export function RankedView({ socket, user, queueStatus, onRequireLogin }: RankedViewProps) {
  const [error, setError] = useState<string | null>(null);
  const rankInfo = getRankInfo(user.mmr);

  useEffect(() => {
    setError(null);
  }, [queueStatus.inQueue]);

  const joinQueue = (mode: 'RANKED_3V3' | 'RANKED_5V5') => {
    setError(null);
    socket.emit('queue:join', mode, (res) => {
      if (!res.ok) {
        setError(res.error || 'Sıraya girilemedi.');
      }
    });
  };

  const leaveQueue = () => {
    socket.emit('queue:leave');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">Dereceli (Ranked) Maç</h2>
          <p className="text-sm text-slate-400">
            Benzer MMR seviyesindeki rakiplerle eşleş, Elo puanı kazan ve Usta ligine tırman
          </p>
        </div>
        <RankBadge mmr={user.mmr} isGuest={user.isGuest} size="lg" />
      </div>

      {user.isGuest && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5">
          <div className="flex items-center gap-3">
            <Lock className="h-6 w-6 text-amber-400 shrink-0" />
            <div>
              <div className="text-sm font-bold text-amber-200">
                Dereceli Mod Yalnızca Kayıtlı Oyunculara Açıktır
              </div>
              <p className="text-xs text-amber-200/75 mt-0.5">
                MMR puanı kazanmak, liderlik tablosuna girmek ve kulüplere katılmak için ücretsiz hesap oluştur.
              </p>
            </div>
          </div>
          {onRequireLogin && (
            <button
              type="button"
              onClick={onRequireLogin}
              className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 transition"
            >
              Giriş / Kayıt Ekranına Git
            </button>
          )}
        </div>
      )}

      {!user.isGuest && user.placementMatches < CURRENT_SEASON.placementMatchesRequired && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-emerald-300">
              {CURRENT_SEASON.name} — Yerleştirme Maçları ({user.placementMatches}/{CURRENT_SEASON.placementMatchesRequired})
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              İlk {CURRENT_SEASON.placementMatchesRequired} dereceli maçında daha yüksek Elo katsayısıyla hızla gerçek ligine yerleşirsin!
            </p>
          </div>
          <div className="flex gap-1.5">
            {Array.from({ length: CURRENT_SEASON.placementMatchesRequired }).map((_, i) => (
              <span
                key={i}
                className={`h-3 w-7 rounded-full border ${
                  i < user.placementMatches
                    ? 'bg-emerald-400 border-emerald-300'
                    : 'bg-slate-900 border-slate-700'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Active Queue Banner */}
      {queueStatus.inQueue && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <div>
              <div className="text-base font-bold text-white">
                {queueStatus.mode === 'RANKED_3V3' ? 'Dereceli 3v3' : 'Dereceli 5v5'} Rakip Aranıyor...
              </div>
              <div className="text-xs text-emerald-300/90 mt-0.5 font-mono">
                Geçen Süre: {queueStatus.elapsedSec} sn • Sırada {queueStatus.playersInQueue} oyuncu
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={leaveQueue}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-2 text-xs font-bold text-red-300 hover:bg-red-500/25 transition"
          >
            <XCircle className="h-4 w-4" /> Sıradan Çık
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* 1v1 & 2v2 Mode Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-800 bg-[#0e1524] p-6 flex flex-col justify-between hover:border-emerald-500/40 transition">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                <Swords className="h-6 w-6" />
              </div>
              <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-300">
                Klasik Saha • 3 Gol / 3 dk
              </span>
            </div>
            <h3 className="text-xl font-bold text-white">Dereceli 1v1</h3>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              Saf bireysel yetenek ve refleks testi. 3 gole ulaşan veya süre sonunda önde olan kazanır; beraberlikte Altın Gol oynanır.
            </p>
          </div>
          <button
            type="button"
            disabled={user.isGuest || queueStatus.inQueue}
            onClick={() => joinQueue('RANKED_3V3')}
            className="mt-6 w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-lg shadow-emerald-500/20"
          >
            3v3 Sırasına Gir
          </button>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0e1524] p-6 flex flex-col justify-between hover:border-blue-500/40 transition">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-400 border border-blue-500/30">
                <Users className="h-6 w-6" />
              </div>
              <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-300">
                Büyük Saha • 3 Gol / 3 dk
              </span>
            </div>
            <h3 className="text-xl font-bold text-white">Dereceli 2v2</h3>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              4 oyuncu MMR dengesine göre iki takıma ayrılır. Paslaşma, savunma rotasyonu ve takım ortalamasına göre Elo puanlaması.
            </p>
          </div>
          <button
            type="button"
            disabled={user.isGuest || queueStatus.inQueue}
            onClick={() => joinQueue('RANKED_5V5')}
            className="mt-6 w-full rounded-xl bg-blue-500 py-3 text-sm font-bold text-white hover:bg-blue-400 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-lg shadow-blue-500/20"
          >
            5v5 Sırasına Gir
          </button>
        </div>
      </div>

      {/* Rank Progress & Tiers */}
      {!user.isGuest && (
        <div className="rounded-2xl border border-slate-800 bg-[#0e1524] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-white">
              <Trophy className="h-5 w-5 text-amber-400" />
              <span>Lig İlerlemesi</span>
            </div>
            <div className="text-xs text-slate-400">
              {rankInfo.nextTier
                ? `Sonraki Lig: ${rankInfo.nextTier.name} (${rankInfo.nextTier.minMmr} MMR)`
                : 'En Yüksek Ligdesin: Usta!'}
            </div>
          </div>

          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-900 border border-slate-800">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${rankInfo.progressPercent}%`,
                backgroundColor: rankInfo.tier.color,
              }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1">
            {RANK_TIERS.map((tier) => {
              const active = tier.id === rankInfo.tier.id;
              return (
                <div
                  key={tier.id}
                  className={`rounded-xl border p-2.5 text-center transition ${
                    active
                      ? 'border-emerald-500/60 bg-emerald-500/10'
                      : 'border-slate-800 bg-slate-950/40 opacity-75'
                  }`}
                >
                  <div className="text-lg">{tier.badgeEmoji}</div>
                  <div className="text-xs font-bold text-white mt-0.5">{tier.name}</div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {tier.maxMmr !== null ? `${tier.minMmr}-${tier.maxMmr}` : `${tier.minMmr}+`}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
