interface ClubShieldProps {
  tag: string;
  primaryColor: string;
  secondaryColor: string;
  points?: number;
  trophies?: number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_PX: Record<NonNullable<ClubShieldProps['size']>, number> = {
  sm: 34,
  md: 48,
  lg: 68,
  xl: 92,
};

export function ClubShield({
  tag,
  primaryColor,
  secondaryColor,
  points = 0,
  trophies = 0,
  size = 'md',
  className = '',
}: ClubShieldProps) {
  const px = SIZE_PX[size];
  const hasGoldRim = points >= 500;
  const hasWings = points >= 3000;
  const hasCrown = trophies >= 1;
  const rimColor = hasGoldRim ? '#facc15' : secondaryColor;
  const uid = `cshield_${tag}_${size}_${primaryColor.replace('#', '')}`;

  const fontSize =
    tag.length >= 4 ? 19 : tag.length === 3 ? 22 : 26;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{
        width: px,
        height: px,
        filter:
          size === 'sm'
            ? undefined
            : `drop-shadow(0 0 ${hasGoldRim ? 14 : 8}px ${hasGoldRim ? '#facc1566' : `${primaryColor}55`})`,
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" width={px} height={px} className="overflow-visible">
        <defs>
          <linearGradient id={`${uid}_bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={primaryColor} />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
          <linearGradient id={`${uid}_rim`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="40%" stopColor={rimColor} />
            <stop offset="100%" stopColor={secondaryColor} />
          </linearGradient>
        </defs>

        {/* Legend Wings (3000+ Club Points) */}
        {hasWings && (
          <g>
            <path
              d="M20 34 L3 20 L9 44 L2 49 L15 62 L23 56 Z"
              fill={`url(#${uid}_rim)`}
              stroke="#090d16"
              strokeWidth="2"
            />
            <path
              d="M80 34 L97 20 L91 44 L98 49 L85 62 L77 56 Z"
              fill={`url(#${uid}_rim)`}
              stroke="#090d16"
              strokeWidth="2"
            />
          </g>
        )}

        {/* Champion Club Crown (1+ Club Cup Trophy) */}
        {hasCrown && (
          <path
            d="M28 21 L34 4 L44 15 L50 2 L56 15 L66 4 L72 21 Z"
            fill="#facc15"
            stroke="#78350f"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        )}

        {/* Outer Shield Frame */}
        <path
          d="M50 11 L84 22 L80 62 C78 77 63 87 50 94 C37 87 22 77 20 62 L16 22 Z"
          fill={`url(#${uid}_rim)`}
          stroke="#090d16"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* Inner Shield Body */}
        <path
          d="M50 17 L78 26.5 L74.5 60.5 C73 72.5 60.5 81 50 87 C39.5 81 27 72.5 25.5 60.5 L22 26.5 Z"
          fill={`url(#${uid}_bg)`}
          stroke="#090d16"
          strokeWidth="1.8"
        />

        {/* Subtle diagonal sash */}
        <path
          d="M24 38 L76 28 L75 40 L25 50 Z"
          fill={secondaryColor}
          fillOpacity="0.22"
        />

        {/* Crisp Club TAG */}
        <text
          x="50"
          y="58"
          textAnchor="middle"
          fill="#ffffff"
          fontWeight="900"
          fontFamily="Inter, system-ui, sans-serif"
          fontSize={fontSize}
          style={{ textShadow: '0 2px 4px rgba(0,0,0,0.65)' }}
        >
          {tag.slice(0, 4)}
        </text>
      </svg>
    </div>
  );
}
