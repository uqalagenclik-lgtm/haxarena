import type { LeagueId } from '@haxarena/shared';

interface LeagueCrestProps {
  leagueId: LeagueId;
  division?: 'III' | 'II' | 'I' | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showDivision?: boolean;
  className?: string;
}

const SIZE_PX: Record<NonNullable<LeagueCrestProps['size']>, number> = {
  xs: 18,
  sm: 24,
  md: 40,
  lg: 60,
  xl: 88,
};

const PALETTES: Record<
  LeagueId,
  {
    primary: string;
    light: string;
    dark: string;
    gem: string;
    glow: string;
    wing: string;
  }
> = {
  BRONZE: {
    primary: '#c97a38',
    light: '#f3ba83',
    dark: '#6b3614',
    gem: '#fb923c',
    glow: 'rgba(205, 127, 50, 0.45)',
    wing: '#9a5422',
  },
  SILVER: {
    primary: '#94a3b8',
    light: '#f1f5f9',
    dark: '#334155',
    gem: '#e2e8f0',
    glow: 'rgba(203, 213, 225, 0.42)',
    wing: '#64748b',
  },
  GOLD: {
    primary: '#eab308',
    light: '#fef08a',
    dark: '#854d0e',
    gem: '#fde047',
    glow: 'rgba(250, 204, 21, 0.5)',
    wing: '#ca8a04',
  },
  PLATINUM: {
    primary: '#06b6d4',
    light: '#a5f3fc',
    dark: '#155e75',
    gem: '#67e8f9',
    glow: 'rgba(34, 211, 238, 0.55)',
    wing: '#0891b2',
  },
  DIAMOND: {
    primary: '#6366f1',
    light: '#c7d2fe',
    dark: '#312e81',
    gem: '#a5b4fc',
    glow: 'rgba(129, 140, 248, 0.6)',
    wing: '#4f46e5',
  },
  MASTER: {
    primary: '#d946ef',
    light: '#f5d0fe',
    dark: '#701a75',
    gem: '#f0abfc',
    glow: 'rgba(232, 121, 249, 0.65)',
    wing: '#a21caf',
  },
  GRANDMASTER: {
    primary: '#f43f5e',
    light: '#fecdd3',
    dark: '#881337',
    gem: '#fb7185',
    glow: 'rgba(251, 113, 133, 0.7)',
    wing: '#be123c',
  },
  CHAMPION: {
    primary: '#f59e0b',
    light: '#fef9c3',
    dark: '#7c2d12',
    gem: '#fde047',
    glow: 'rgba(253, 224, 71, 0.8)',
    wing: '#ea580c',
  },
};

export function LeagueCrest({
  leagueId,
  division = null,
  size = 'md',
  showDivision = false,
  className = '',
}: LeagueCrestProps) {
  const px = SIZE_PX[size];
  const p = PALETTES[leagueId] ?? PALETTES.SILVER;
  const uid = `crest_${leagueId}_${size}`;

  const hasWings =
    leagueId === 'GOLD' ||
    leagueId === 'PLATINUM' ||
    leagueId === 'DIAMOND' ||
    leagueId === 'MASTER' ||
    leagueId === 'GRANDMASTER' ||
    leagueId === 'CHAMPION';

  const hasUpperCrown =
    leagueId === 'MASTER' || leagueId === 'GRANDMASTER' || leagueId === 'CHAMPION';

  const isChampion = leagueId === 'CHAMPION';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{
        width: px,
        height: px,
        filter:
          size === 'xs' || size === 'sm'
            ? undefined
            : `drop-shadow(0 0 ${size === 'xl' ? 14 : 8}px ${p.glow})`,
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" width={px} height={px} className="overflow-visible">
        <defs>
          <linearGradient id={`${uid}_metal`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="18%" stopColor={p.light} />
            <stop offset="52%" stopColor={p.primary} />
            <stop offset="86%" stopColor={p.dark} />
            <stop offset="100%" stopColor={p.primary} />
          </linearGradient>
          <linearGradient id={`${uid}_inner`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="55%" stopColor="#0f172a" />
            <stop offset="100%" stopColor="#050811" />
          </linearGradient>
          <linearGradient id={`${uid}_facet`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.18" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.04" />
            <stop offset="50.1%" stopColor="#000000" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.08" />
          </linearGradient>
          <radialGradient id={`${uid}_gem`} cx="32%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="35%" stopColor={p.light} />
            <stop offset="68%" stopColor={p.gem} />
            <stop offset="100%" stopColor={p.dark} />
          </radialGradient>
        </defs>

        {/* Outer Wings for Gold+ */}
        {hasWings && (
          <g>
            <path
              d={
                isChampion || leagueId === 'GRANDMASTER'
                  ? 'M22 32 L4 20 L10 42 L3 46 L16 58 L24 54 Z'
                  : 'M24 36 L8 26 L14 48 L24 54 Z'
              }
              fill={`url(#${uid}_metal)`}
              stroke={p.dark}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d={
                isChampion || leagueId === 'GRANDMASTER'
                  ? 'M78 32 L96 20 L90 42 L97 46 L84 58 L76 54 Z'
                  : 'M76 36 L92 26 L86 48 L76 54 Z'
              }
              fill={`url(#${uid}_metal)`}
              stroke={p.dark}
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Top Crown / Flame Peaks for Master+ */}
        {hasUpperCrown && (
          <path
            d={
              isChampion
                ? 'M28 24 L34 6 L44 17 L50 3 L56 17 L66 6 L72 24 Z'
                : 'M32 24 L40 10 L50 18 L60 10 L68 24 Z'
            }
            fill={`url(#${uid}_metal)`}
            stroke={p.dark}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        )}

        {/* Main Shield Body + 3D Split-Facet Sculpting */}
        <path
          d="M50 12 L82 23 L78 62 C76 76 62 86 50 93 C38 86 24 76 22 62 L18 23 Z"
          fill={`url(#${uid}_metal)`}
          stroke={p.light}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M50 12 L82 23 L78 62 C76 76 62 86 50 93 C38 86 24 76 22 62 L18 23 Z"
          fill={`url(#${uid}_facet)`}
        />

        {/* Inner Dark Recess */}
        <path
          d="M50 20 L74 28.5 L71 60 C69.5 70.5 59 78.5 50 84 C41 78.5 30.5 70.5 29 60 L26 28.5 Z"
          fill={`url(#${uid}_inner)`}
          stroke={p.dark}
          strokeWidth="2"
        />
        {/* Crisp Vertical 3D Center Ridge Inside Shield */}
        <line
          x1="50"
          y1="21"
          x2="50"
          y2="83"
          stroke={p.light}
          strokeOpacity="0.16"
          strokeWidth="1.2"
        />

        {/* Subtle Inner V-Bevel */}
        <path
          d="M28 31 L50 42 L72 31"
          fill="none"
          stroke={p.primary}
          strokeOpacity="0.45"
          strokeWidth="2"
        />

        {/* Center Emblem Core */}
        {isChampion ? (
          <g>
            <polygon
              points="50,27 56,42 71,44 59,54 63,69 50,60 37,69 41,54 29,44 44,42"
              fill={`url(#${uid}_gem)`}
              stroke={p.light}
              strokeWidth="1.5"
            />
          </g>
        ) : leagueId === 'DIAMOND' || leagueId === 'PLATINUM' ? (
          <g>
            <polygon
              points="50,27 66,49 50,72 34,49"
              fill={`url(#${uid}_gem)`}
              stroke={p.light}
              strokeWidth="1.8"
            />
            <line x1="50" y1="27" x2="50" y2="72" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.2" />
          </g>
        ) : leagueId === 'GRANDMASTER' || leagueId === 'MASTER' ? (
          <g>
            <polygon
              points="50,26 65,44 58,69 42,69 35,44"
              fill={`url(#${uid}_gem)`}
              stroke={p.light}
              strokeWidth="1.8"
            />
            <polygon points="50,36 57,50 50,62 43,50" fill="#ffffff" fillOpacity="0.55" />
          </g>
        ) : leagueId === 'GOLD' ? (
          <polygon
            points="50,30 55,44 68,45 58,54 61,67 50,59 39,67 42,54 32,45 45,44"
            fill={`url(#${uid}_gem)`}
            stroke={p.light}
            strokeWidth="1.4"
          />
        ) : (
          <g>
            <polygon
              points="50,33 63,49 50,65 37,49"
              fill={`url(#${uid}_gem)`}
              stroke={p.light}
              strokeWidth="1.6"
            />
          </g>
        )}

        {/* Top Metallic Specular Highlight */}
        <path
          d="M23 25 L50 15 L77 25"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.65"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>

      {/* Optional Roman Division Ribbon */}
      {showDivision && division && (
        <span
          className="absolute -bottom-1.5 rounded-md border px-1.5 py-0.2 font-mono font-black tracking-wider text-white shadow-md"
          style={{
            fontSize: size === 'xl' ? 11 : size === 'lg' ? 10 : 8,
            backgroundColor: '#090d16',
            borderColor: p.primary,
            color: p.light,
          }}
        >
          {division}
        </span>
      )}
    </div>
  );
}
