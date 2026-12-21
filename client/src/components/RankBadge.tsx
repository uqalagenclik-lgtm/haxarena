import { CHAMPION_RANK_INDEX, getRankStep, getRankTier } from '@haxarena/shared';
import { LeagueCrest } from './LeagueCrest';

interface RankBadgeProps {
  mmr?: number;
  rankIndex?: number;
  rp?: number;
  championMmr?: number;
  isGuest?: boolean;
  showMmr?: boolean;
  showDetail?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function RankBadge({
  mmr = 1000,
  rankIndex,
  rp,
  championMmr,
  isGuest = false,
  showMmr = true,
  showDetail = true,
  size = 'md',
}: RankBadgeProps) {
  if (isGuest) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 text-slate-300 font-medium ${
          size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-xs'
        }`}
      >
        <span className="h-2 w-2 rounded-full bg-slate-400" />
        Misafir
      </span>
    );
  }

  const sizeClass =
    size === 'sm'
      ? 'px-2 py-0.5 text-xs gap-1.5'
      : size === 'lg'
        ? 'px-3.5 py-1.5 text-sm gap-2'
        : 'px-2.5 py-1 text-xs gap-1.5';
  const crestSize = size === 'lg' ? 'sm' : 'xs';

  // New 8-league mode-based badge (Bronz III .. Büyük Usta I + Şampiyon)
  if (typeof rankIndex === 'number') {
    const step = getRankStep(rankIndex);
    const isChamp = rankIndex === CHAMPION_RANK_INDEX;
    const detailText = !showDetail
      ? null
      : isChamp
        ? championMmr && championMmr > 0
          ? `${championMmr} MMR`
          : mmr > 0
            ? `${mmr} MMR`
            : null
        : typeof rp === 'number'
          ? `${rp} RP`
          : null;

    return (
      <span
        className={`inline-flex items-center rounded-full font-bold border border-white/25 bg-gradient-to-b ${step.league.bgClass} text-white whitespace-nowrap ${sizeClass}`}
        style={{
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.32), inset 0 -2px 4px rgba(0,0,0,0.3), 0 3px 10px rgba(0,0,0,0.38), 0 0 14px ${step.league.color}38`,
        }}
      >
        <LeagueCrest leagueId={step.league.id} size={crestSize} />
        <span className="drop-shadow-sm">{step.label}</span>
        {detailText && <span className="opacity-90 font-mono text-[11px]">• {detailText}</span>}
      </span>
    );
  }

  // Legacy fallback (non-mode views like club member list)
  const tier = getRankTier(mmr);
  return (
    <span
      className={`inline-flex items-center rounded-full font-bold border border-white/20 bg-gradient-to-b ${tier.bgClass} text-white whitespace-nowrap ${sizeClass}`}
      style={{
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -2px 4px rgba(0,0,0,0.3), 0 3px 10px rgba(0,0,0,0.35), 0 0 12px ${tier.color}32`,
      }}
    >
      <LeagueCrest leagueId={tier.id} size={crestSize} />
      <span className="drop-shadow-sm">{tier.name}</span>
      {showMmr && showDetail && <span className="opacity-85 font-mono text-[11px]">• {mmr}</span>}
    </span>
  );
}
