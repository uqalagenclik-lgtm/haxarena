import { Trophy, Flame } from 'lucide-react';

interface ChampionCupBadgeProps {
  streak: number;
  championUntil?: string | null;
  showRemaining?: boolean;
  size?: 'sm' | 'md';
}

export function formatChampionRemaining(championUntil: string | null | undefined): string | null {
  if (!championUntil) return null;
  const diff = Date.parse(championUntil) - Date.now();
  if (Number.isNaN(diff) || diff <= 0) return null;
  const totalMin = Math.floor(diff / 60000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return hours > 0 ? `${hours}s ${mins}dk` : `${mins}dk`;
}

export function ChampionCupBadge({
  streak,
  championUntil,
  showRemaining = false,
  size = 'sm',
}: ChampionCupBadgeProps) {
  if (!streak || streak <= 0) return null;

  const remaining = showRemaining ? formatChampionRemaining(championUntil) : null;

  let styleClass =
    'border-amber-700/50 bg-amber-900/30 text-amber-300/85';
  let shadow = 'none';

  if (streak >= 50) {
    styleClass =
      'border-yellow-300 bg-gradient-to-r from-red-600 via-orange-500 to-amber-400 text-white font-black';
    shadow = '0 0 18px rgba(249, 115, 22, 0.9), 0 0 8px rgba(250, 204, 21, 0.8)';
  } else if (streak >= 25) {
    styleClass =
      'border-orange-400 bg-gradient-to-r from-orange-600/80 to-amber-500/80 text-white font-extrabold';
    shadow = '0 0 14px rgba(249, 115, 22, 0.75)';
  } else if (streak >= 10) {
    styleClass =
      'border-amber-400/80 bg-gradient-to-r from-amber-500/35 to-orange-500/35 text-amber-200 font-bold';
    shadow = '0 0 10px rgba(251, 191, 36, 0.55)';
  } else if (streak >= 5) {
    styleClass = 'border-yellow-400/60 bg-yellow-500/20 text-yellow-200 font-bold';
    shadow = '0 0 8px rgba(250, 204, 21, 0.4)';
  } else if (streak >= 2) {
    styleClass = 'border-amber-400/50 bg-amber-500/15 text-amber-300 font-semibold';
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border ${styleClass} ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
      style={{ boxShadow: shadow }}
      title={`Turnuva Şampiyonu (${streak} seri)`}
    >
      {streak >= 10 ? (
        <Flame className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
      ) : (
        <Trophy className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
      )}
      <span>{streak > 1 ? `×${streak}` : 'Şampiyon'}</span>
      {remaining && <span className="opacity-80 font-mono text-[10px]">• {remaining}</span>}
    </span>
  );
}
