import type { AvatarEmblemId, ProfileBannerId } from '@haxarena/shared';
import type { CSSProperties } from 'react';

/* ============================================================================
 * 1) RICH PROFILE FRAME DEFINITIONS (Animated Multi-Layer Rings — Zero Flat!)
 * ============================================================================ */

export interface FrameVisualSpec {
  key: string;
  label: string;
  tierHint: string;
  outerConic: string;
  innerConic?: string;
  glowColor: string;
  spinClass: string;
  isBlazing?: boolean;
  hasCrown?: boolean;
  hasSparkles?: boolean;
  accentHex: string;
}

export const FRAME_STYLES: Record<string, FrameVisualSpec> = {
  frame_inferno: {
    key: 'frame_inferno',
    label: 'Alev Çemberi',
    tierHint: 'Ateş Halkası',
    outerConic:
      'conic-gradient(from 0deg, #7c2d12, #ea580c, #fde047, #f97316, #dc2626, #fef08a, #ea580c, #9a3412, #f97316, #fde047, #7c2d12)',
    innerConic:
      'conic-gradient(from 180deg, #f97316, #fef9c3, #dc2626, #fb923c, #fde047, #9a3412, #f97316)',
    glowColor: 'rgba(249, 115, 22, 0.85)',
    spinClass: 'hax-spin-fast',
    isBlazing: true,
    accentHex: '#f97316',
  },
  frame_bronze: {
    key: 'frame_bronze',
    label: 'Bronz Dövme',
    tierHint: 'Bronz',
    outerConic:
      'conic-gradient(from 45deg, #5c3317, #cd7f32, #f5cfa0, #9a5b25, #4a2710, #d98c44, #f5cfa0, #5c3317)',
    glowColor: 'rgba(205, 127, 50, 0.55)',
    spinClass: 'hax-spin-slow',
    accentHex: '#cd7f32',
  },
  frame_silver: {
    key: 'frame_silver',
    label: 'Gümüş Krom',
    tierHint: 'Gümüş',
    outerConic:
      'conic-gradient(from 0deg, #475569, #e2e8f0, #ffffff, #94a3b8, #334155, #cbd5e1, #ffffff, #64748b, #475569)',
    glowColor: 'rgba(203, 213, 225, 0.65)',
    spinClass: 'hax-spin-slow',
    accentHex: '#cbd5e1',
  },
  frame_gold: {
    key: 'frame_gold',
    label: 'Altın Kraliyet',
    tierHint: 'Altın',
    outerConic:
      'conic-gradient(from 0deg, #854d0e, #facc15, #fef9c3, #d97706, #713f12, #fde047, #ffffff, #ca8a04, #854d0e)',
    innerConic: 'conic-gradient(from 90deg, #facc15, #78350f, #fef08a, #ca8a04, #facc15)',
    glowColor: 'rgba(250, 204, 21, 0.78)',
    spinClass: 'hax-spin-slow',
    hasSparkles: true,
    accentHex: '#facc15',
  },
  frame_platinum: {
    key: 'frame_platinum',
    label: 'Platin Buzul',
    tierHint: 'Platin',
    outerConic:
      'conic-gradient(from 0deg, #0e7490, #22d3ee, #ecfeff, #06b6d4, #164e63, #67e8f9, #ffffff, #0891b2, #0e7490)',
    innerConic: 'conic-gradient(from 120deg, #67e8f9, #083344, #cffafe, #06b6d4, #67e8f9)',
    glowColor: 'rgba(34, 211, 238, 0.78)',
    spinClass: 'hax-spin-slow',
    hasSparkles: true,
    accentHex: '#22d3ee',
  },
  frame_diamond: {
    key: 'frame_diamond',
    label: 'Elmas Prizma',
    tierHint: 'Elmas',
    outerConic:
      'conic-gradient(from 0deg, #312e81, #60a5fa, #ffffff, #818cf8, #1e1b4b, #38bdf8, #e0e7ff, #6366f1, #312e81)',
    innerConic: 'conic-gradient(from 180deg, #93c5fd, #312e81, #ffffff, #818cf8, #93c5fd)',
    glowColor: 'rgba(99, 102, 241, 0.85)',
    spinClass: 'hax-spin-fast',
    hasSparkles: true,
    accentHex: '#818cf8',
  },
  frame_master: {
    key: 'frame_master',
    label: 'Usta Plazma',
    tierHint: 'Usta',
    outerConic:
      'conic-gradient(from 0deg, #581c87, #e879f9, #fdf4ff, #a855f7, #3b0764, #f0abfc, #ffffff, #c026d3, #581c87)',
    innerConic: 'conic-gradient(from 60deg, #f0abfc, #4a044e, #ffffff, #a855f7, #f0abfc)',
    glowColor: 'rgba(217, 70, 239, 0.85)',
    spinClass: 'hax-spin-fast',
    hasSparkles: true,
    accentHex: '#e879f9',
  },
  frame_grandmaster: {
    key: 'frame_grandmaster',
    label: 'Büyük Usta Lav',
    tierHint: 'Büyük Usta',
    outerConic:
      'conic-gradient(from 0deg, #881337, #fb7185, #fef08a, #e11d48, #4c0519, #f97316, #fff1f2, #be123c, #881337)',
    innerConic: 'conic-gradient(from 180deg, #fda4af, #881337, #fde047, #f43f5e, #fda4af)',
    glowColor: 'rgba(244, 63, 94, 0.88)',
    spinClass: 'hax-spin-fast',
    isBlazing: true,
    accentHex: '#fb7185',
  },
  frame_champion: {
    key: 'frame_champion',
    label: 'Şampiyon Güneş',
    tierHint: 'Şampiyon',
    outerConic:
      'conic-gradient(from 0deg, #b45309, #fde047, #ffffff, #fb923c, #fef08a, #ea580c, #ffffff, #facc15, #b45309)',
    innerConic: 'conic-gradient(from 120deg, #ffffff, #f97316, #fef08a, #ca8a04, #ffffff)',
    glowColor: 'rgba(253, 224, 71, 0.95)',
    spinClass: 'hax-spin-fast',
    isBlazing: true,
    hasCrown: true,
    hasSparkles: true,
    accentHex: '#fde047',
  },
};

export function resolveFrameSpec(
  frameKey?: string | null,
  fallbackHex?: string | null
): FrameVisualSpec | null {
  if (frameKey && FRAME_STYLES[frameKey]) return FRAME_STYLES[frameKey];
  if (!fallbackHex) return null;
  const lower = fallbackHex.toLowerCase();
  const matched = Object.values(FRAME_STYLES).find((f) => f.accentHex.toLowerCase() === lower);
  return matched ?? null;
}

/* ============================================================================
 * 2) METALLIC GRADIENT NAME STYLES (Bold Esports Typography — Zero Flat!)
 * ============================================================================ */

export interface NameVisualSpec {
  key: string;
  label: string;
  gradient: string;
  glow: string;
  italic?: boolean;
  animated?: boolean;
  accentHex: string;
}

export const NAME_STYLES: Record<string, NameVisualSpec> = {
  color_inferno: {
    key: 'color_inferno',
    label: 'Alev Gradyan',
    gradient: 'linear-gradient(125deg, #dc2626 0%, #f97316 32%, #fef08a 52%, #ea580c 74%, #ef4444 100%)',
    glow: '0 0 18px rgba(249, 115, 22, 0.72), 0 2px 6px rgba(0, 0, 0, 0.85)',
    italic: true,
    animated: true,
    accentHex: '#f97316',
  },
  color_gold: {
    key: 'color_gold',
    label: 'Altın Şampiyon',
    gradient: 'linear-gradient(135deg, #b45309 0%, #facc15 35%, #fffbeb 54%, #eab308 75%, #ca8a04 100%)',
    glow: '0 0 16px rgba(250, 204, 21, 0.65), 0 2px 6px rgba(0, 0, 0, 0.85)',
    animated: true,
    accentHex: '#facc15',
  },
  color_platinum: {
    key: 'color_platinum',
    label: 'Platin Buz',
    gradient: 'linear-gradient(135deg, #0891b2 0%, #22d3ee 35%, #ecfeff 54%, #06b6d4 78%, #0284c7 100%)',
    glow: '0 0 16px rgba(34, 211, 238, 0.65), 0 2px 6px rgba(0, 0, 0, 0.85)',
    animated: true,
    accentHex: '#22d3ee',
  },
  color_diamond: {
    key: 'color_diamond',
    label: 'Elmas Prizma',
    gradient: 'linear-gradient(135deg, #4f46e5 0%, #60a5fa 32%, #ffffff 52%, #818cf8 74%, #38bdf8 100%)',
    glow: '0 0 18px rgba(99, 102, 241, 0.72), 0 2px 6px rgba(0, 0, 0, 0.85)',
    animated: true,
    accentHex: '#818cf8',
  },
  color_master: {
    key: 'color_master',
    label: 'Usta Nebula',
    gradient: 'linear-gradient(135deg, #9333ea 0%, #e879f9 35%, #fdf4ff 52%, #c026d3 76%, #7e22ce 100%)',
    glow: '0 0 18px rgba(217, 70, 239, 0.72), 0 2px 6px rgba(0, 0, 0, 0.85)',
    animated: true,
    accentHex: '#e879f9',
  },
  color_grandmaster: {
    key: 'color_grandmaster',
    label: 'Büyük Usta Kor',
    gradient: 'linear-gradient(125deg, #be123c 0%, #fb7185 30%, #fef08a 52%, #f43f5e 74%, #ea580c 100%)',
    glow: '0 0 20px rgba(244, 63, 94, 0.78), 0 2px 6px rgba(0, 0, 0, 0.85)',
    italic: true,
    animated: true,
    accentHex: '#fb7185',
  },
  color_champion: {
    key: 'color_champion',
    label: 'Şampiyon Efsane',
    gradient: 'linear-gradient(120deg, #f97316 0%, #fde047 28%, #ffffff 50%, #38bdf8 72%, #facc15 100%)',
    glow: '0 0 22px rgba(253, 224, 71, 0.85), 0 2px 6px rgba(0, 0, 0, 0.9)',
    italic: true,
    animated: true,
    accentHex: '#fde047',
  },
};

export function resolveNameSpec(
  nameKey?: string | null,
  fallbackHex?: string | null
): NameVisualSpec | null {
  if (nameKey && NAME_STYLES[nameKey]) return NAME_STYLES[nameKey];
  if (!fallbackHex) return null;
  const lower = fallbackHex.toLowerCase();
  return Object.values(NAME_STYLES).find((n) => n.accentHex.toLowerCase() === lower) ?? null;
}

export function StyledPlayerName({
  username,
  nameKey,
  fallbackColor,
  className = 'text-3xl sm:text-4xl font-black tracking-tight',
}: {
  username: string;
  nameKey?: string | null;
  fallbackColor?: string | null;
  className?: string;
}) {
  const spec = resolveNameSpec(nameKey, fallbackColor);
  if (!spec) {
    return (
      <span
        className={`${className} text-white`}
        style={{ textShadow: '0 2px 10px rgba(0,0,0,0.75)' }}
      >
        {username}
      </span>
    );
  }

  const style: CSSProperties = {
    backgroundImage: spec.gradient,
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    color: 'transparent',
    filter: `drop-shadow(${spec.glow.split(',')[0]}) drop-shadow(0 2px 4px rgba(0,0,0,0.85))`,
  };

  return (
    <span
      className={`${className} ${spec.italic ? 'italic pr-1' : ''} ${spec.animated ? 'hax-text-shimmer' : ''} inline-block`}
      style={style}
    >
      {username}
    </span>
  );
}

/* ============================================================================
 * 3) BESPOKE VECTOR AVATAR EMBLEMS (Yin-Yang Koi, Phoenix, Wolf, Crown, etc.)
 * ============================================================================ */

export function AvatarEmblemGraphic({
  emblem = 'number',
  jerseyNumber,
  jerseyBg,
  sizePx = 76,
}: {
  emblem?: AvatarEmblemId;
  jerseyNumber: number;
  jerseyBg: string;
  sizePx?: number;
}) {
  if (emblem === 'number') {
    const fontSize = Math.round(sizePx * 0.36);
    return (
      <div
        className="flex h-full w-full items-center justify-center rounded-full font-black text-white shadow-inner select-none"
        style={{
          background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.22), transparent 55%), ${jerseyBg}`,
          fontSize,
          textShadow: '0 2px 6px rgba(0,0,0,0.55)',
        }}
      >
        {jerseyNumber}
      </div>
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-center rounded-full overflow-hidden bg-[#061822]">
      <svg viewBox="0 0 100 100" className="h-full w-full">
        {emblem === 'koi' && (
          <>
            <defs>
              <radialGradient id="koiBg" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#0f3d4c" />
                <stop offset="100%" stopColor="#041219" />
              </radialGradient>
            </defs>
            <circle cx="50" cy="50" r="50" fill="url(#koiBg)" />
            <circle cx="50" cy="50" r="36" fill="none" stroke="rgba(103,232,249,0.16)" strokeWidth="1.4" />
            <circle cx="50" cy="50" r="14" fill="none" stroke="rgba(103,232,249,0.2)" strokeWidth="1.2" />
            {/* Orange-Gold Koi (Left Curve Swimming Up) */}
            <path
              d="M36 74 C18 62 18 34 36 22 C44 17 50 24 44 33 C34 45 36 58 46 65 C43 72 40 76 36 74 Z"
              fill="#f97316"
            />
            <path d="M36 74 L24 84 L32 70 Z" fill="#fb923c" />
            <path d="M26 42 C18 39 18 49 25 50 Z" fill="#fdba74" />
            <circle cx="38" cy="27" r="2.2" fill="#0f172a" />
            <ellipse cx="32" cy="48" rx="4.5" ry="2.2" transform="rotate(-25 32 48)" fill="#fff7ed" opacity="0.85" />
            {/* White-Red Koi (Right Curve Swimming Down) */}
            <path
              d="M64 26 C82 38 82 66 64 78 C56 83 50 76 56 67 C66 55 64 42 54 35 C57 28 60 24 64 26 Z"
              fill="#f8fafc"
            />
            <path d="M64 26 L76 16 L68 30 Z" fill="#e2e8f0" />
            <path d="M74 58 C82 61 82 51 75 50 Z" fill="#cbd5e1" />
            <circle cx="62" cy="73" r="2.2" fill="#0f172a" />
            <ellipse cx="68" cy="52" rx="4.8" ry="2.5" transform="rotate(-25 68 52)" fill="#ef4444" />
            <circle cx="64" cy="40" r="2.6" fill="#f97316" />
          </>
        )}

        {emblem === 'phoenix' && (
          <>
            <defs>
              <radialGradient id="phxBg" cx="50%" cy="45%" r="58%">
                <stop offset="0%" stopColor="#431407" />
                <stop offset="100%" stopColor="#0f0705" />
              </radialGradient>
              <linearGradient id="phxFire" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="50%" stopColor="#f97316" />
                <stop offset="100%" stopColor="#dc2626" />
              </linearGradient>
            </defs>
            <circle cx="50" cy="50" r="50" fill="url(#phxBg)" />
            {/* Spread Wings */}
            <path
              d="M50 58 C34 52 16 42 14 26 C26 32 36 34 45 43 C42 32 45 20 50 14 C55 20 58 32 55 43 C64 34 74 32 86 26 C84 42 66 52 50 58 Z"
              fill="url(#phxFire)"
            />
            <path
              d="M50 54 C38 60 28 70 24 80 C36 74 44 72 50 84 C56 72 64 74 76 80 C72 70 62 60 50 54 Z"
              fill="#fb923c"
              opacity="0.9"
            />
            <circle cx="50" cy="34" r="4.5" fill="#fffbeb" />
          </>
        )}

        {emblem === 'wolf' && (
          <>
            <defs>
              <radialGradient id="wolfBg" cx="50%" cy="45%" r="56%">
                <stop offset="0%" stopColor="#0c2d48" />
                <stop offset="100%" stopColor="#050b14" />
              </radialGradient>
              <linearGradient id="wolfFur" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#e2e8f0" />
                <stop offset="100%" stopColor="#64748b" />
              </linearGradient>
            </defs>
            <circle cx="50" cy="50" r="50" fill="url(#wolfBg)" />
            <polygon points="24,20 38,34 26,44" fill="#94a3b8" />
            <polygon points="76,20 62,34 74,44" fill="#94a3b8" />
            <polygon points="50,82 22,52 28,32 50,28 72,32 78,52" fill="url(#wolfFur)" />
            <polygon points="50,82 36,56 50,48 64,56" fill="#0f172a" opacity="0.28" />
            <polygon points="34,45 44,48 37,51" fill="#38bdf8" />
            <polygon points="66,45 56,48 63,51" fill="#38bdf8" />
            <polygon points="46,66 54,66 50,73" fill="#0f172a" />
          </>
        )}

        {emblem === 'crown' && (
          <>
            <defs>
              <radialGradient id="crnBg" cx="50%" cy="45%" r="56%">
                <stop offset="0%" stopColor="#3b2607" />
                <stop offset="100%" stopColor="#0d0904" />
              </radialGradient>
              <linearGradient id="crnGold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fef9c3" />
                <stop offset="50%" stopColor="#facc15" />
                <stop offset="100%" stopColor="#b45309" />
              </linearGradient>
            </defs>
            <circle cx="50" cy="50" r="50" fill="url(#crnBg)" />
            <path
              d="M18 68 L24 34 L40 48 L50 24 L60 48 L76 34 L82 68 Z"
              fill="url(#crnGold)"
              stroke="#78350f"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <rect x="20" y="69" width="60" height="8" rx="3" fill="#eab308" stroke="#78350f" strokeWidth="1.8" />
            <circle cx="50" cy="55" r="4" fill="#ef4444" />
            <circle cx="33" cy="57" r="3" fill="#38bdf8" />
            <circle cx="67" cy="57" r="3" fill="#38bdf8" />
          </>
        )}

        {emblem === 'bolt' && (
          <>
            <defs>
              <radialGradient id="bltBg" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#0e3a52" />
                <stop offset="100%" stopColor="#040b14" />
              </radialGradient>
            </defs>
            <circle cx="50" cy="50" r="50" fill="url(#bltBg)" />
            <polygon
              points="58,14 26,54 48,54 40,86 74,44 52,44"
              fill="#22d3ee"
              stroke="#ecfeff"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </>
        )}

        {emblem === 'swords' && (
          <>
            <defs>
              <radialGradient id="swdBg" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#3b0b1a" />
                <stop offset="100%" stopColor="#0c0609" />
              </radialGradient>
            </defs>
            <circle cx="50" cy="50" r="50" fill="url(#swdBg)" />
            <g strokeLinecap="round" strokeLinejoin="round">
              <path d="M24 22 L74 72" stroke="#f8fafc" strokeWidth="6" />
              <path d="M76 22 L26 72" stroke="#e2e8f0" strokeWidth="6" />
              <path d="M22 62 L38 78" stroke="#facc15" strokeWidth="5" />
              <path d="M78 62 L62 78" stroke="#facc15" strokeWidth="5" />
              <path d="M20 76 L28 68" stroke="#f43f5e" strokeWidth="5.5" />
              <path d="M80 76 L72 68" stroke="#f43f5e" strokeWidth="5.5" />
            </g>
          </>
        )}
      </svg>
    </div>
  );
}

/* ============================================================================
 * 4) ANIMATED AVATAR FRAME COMPONENT
 * ============================================================================ */

export function ProfileAvatarFrame({
  frameKey,
  fallbackColor,
  emblem = 'number',
  jerseyNumber,
  jerseyBg,
  size = 92,
  badge,
  championStreak = 0,
}: {
  frameKey?: string | null;
  fallbackColor?: string | null;
  emblem?: AvatarEmblemId;
  jerseyNumber: number;
  jerseyBg: string;
  size?: number;
  badge?: React.ReactNode;
  championStreak?: number;
}) {
  const spec = resolveFrameSpec(frameKey, fallbackColor);
  const ringThickness = Math.max(4, Math.round(size * 0.085));
  const hasActiveCup = championStreak > 0;

  return (
    <div
      className="relative shrink-0 select-none"
      style={{ width: size, height: size }}
    >
      {/* Champion Crown Topper */}
      {spec?.hasCrown && (
        <svg
          viewBox="0 0 36 20"
          className="pointer-events-none absolute -top-3.5 left-1/2 -translate-x-1/2 z-20 drop-shadow-[0_0_8px_rgba(250,204,21,0.95)]"
          style={{ width: size * 0.42, height: size * 0.22 }}
        >
          <path
            d="M3 17 L6 5 L13 11 L18 2 L23 11 L30 5 L33 17 Z"
            fill="#fde047"
            stroke="#92400e"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {/* Outer Blazing Corona Aura for Inferno / GM / Champion or Active 24h Cup */}
      {(spec?.isBlazing || hasActiveCup) && (
        <div
          className="pointer-events-none absolute -inset-1.5 rounded-full hax-flame-pulse"
          style={{
            background: `radial-gradient(circle, transparent 58%, ${
              hasActiveCup ? 'rgba(250, 204, 21, 0.85)' : spec!.glowColor
            } 78%, transparent 100%)`,
          }}
        />
      )}

      {/* Animated Rotating Outer Cosmetic Ring */}
      <div
        className="relative h-full w-full rounded-full overflow-hidden flex items-center justify-center"
        style={{
          boxShadow: spec
            ? `0 0 ${Math.round(size * 0.34)}px ${spec.glowColor}, inset 0 0 10px rgba(0,0,0,0.6)`
            : '0 0 18px rgba(15,23,42,0.7)',
        }}
      >
        {spec ? (
          <>
            <div
              className={`absolute -inset-2 ${spec.spinClass}`}
              style={{ background: spec.outerConic }}
            />
            {spec.innerConic && (
              <div
                className="absolute -inset-2 hax-spin-reverse opacity-70 mix-blend-screen"
                style={{ background: spec.innerConic }}
              />
            )}
          </>
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background:
                'conic-gradient(from 180deg, #334155, #94a3b8, #1e293b, #64748b, #334155)',
            }}
          />
        )}

        {/* Inner Cutout Housing the Emblem / Jersey Number */}
        <div
          className="relative z-10 rounded-full border-[2.5px] border-[#070b14] overflow-hidden"
          style={{
            width: size - ringThickness * 2,
            height: size - ringThickness * 2,
          }}
        >
          <AvatarEmblemGraphic
            emblem={emblem}
            jerseyNumber={jerseyNumber}
            jerseyBg={jerseyBg}
            sizePx={size - ringThickness * 2}
          />
        </div>
      </div>

      {/* Sparkle Accent Glints for Gold/Plat/Diamond/Master/Champ */}
      {spec?.hasSparkles && (
        <>
          <span
            className="pointer-events-none absolute top-1 right-2 z-20 h-2 w-2 rounded-full bg-white animate-pulse"
            style={{ boxShadow: `0 0 8px 2px ${spec.accentHex}` }}
          />
          <span
            className="pointer-events-none absolute bottom-2 left-1 z-20 h-1.5 w-1.5 rounded-full bg-white animate-pulse"
            style={{ boxShadow: `0 0 6px 2px ${spec.accentHex}`, animationDelay: '0.6s' }}
          />
        </>
      )}

      {/* Active 24h Blazing Champion Cup Badge right on Avatar */}
      {hasActiveCup && (
        <div
          className="pointer-events-none absolute -top-1.5 -right-1.5 z-30 flex items-center justify-center rounded-full border border-amber-200/90 bg-gradient-to-br from-amber-300 via-orange-500 to-red-600 shadow-[0_0_12px_rgba(250,204,21,0.95)]"
          style={{
            width: Math.max(20, Math.round(size * 0.34)),
            height: Math.max(20, Math.round(size * 0.34)),
          }}
          title={`Aktif 24s Şampiyon Kupası (×${championStreak})`}
        >
          <svg
            viewBox="0 0 24 24"
            className="text-slate-950"
            style={{
              width: Math.max(12, Math.round(size * 0.2)),
              height: Math.max(12, Math.round(size * 0.2)),
            }}
            fill="currentColor"
          >
            <path d="M7 4h10v2h3a1 1 0 0 1 1 1v2a4 4 0 0 1-4 4h-.35A5.01 5.01 0 0 1 13 15.9V18h3v2H8v-2h3v-2.1A5.01 5.01 0 0 1 7.35 13H7a4 4 0 0 1-4-4V7a1 1 0 0 1 1-1h3V4zm-2 4v1a2 2 0 0 0 2 2V8H5zm14 0h-2v3a2 2 0 0 0 2-2V8z" />
          </svg>
        </div>
      )}

      {badge}
    </div>
  );
}

/* ============================================================================
 * 5) ATMOSPHERIC PROFILE BANNER + ORNATE CORNER FILIGREE
 * ============================================================================ */

const BANNER_META: Record<
  ProfileBannerId,
  { base: string; nebulaA: string; nebulaB: string; cornerColor: string; borderColor: string }
> = {
  stadium_night: {
    base: 'linear-gradient(125deg, #07131d 0%, #0b2232 45%, #071420 100%)',
    nebulaA: 'radial-gradient(ellipse at 20% 25%, rgba(16, 185, 129, 0.28), transparent 58%)',
    nebulaB: 'radial-gradient(ellipse at 82% 75%, rgba(56, 189, 248, 0.22), transparent 55%)',
    cornerColor: '#34d399',
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  cosmic_nebula: {
    base: 'linear-gradient(125deg, #120826 0%, #2a114f 45%, #160a33 100%)',
    nebulaA: 'radial-gradient(ellipse at 28% 35%, rgba(168, 85, 247, 0.48), transparent 56%)',
    nebulaB: 'radial-gradient(ellipse at 74% 62%, rgba(232, 121, 249, 0.34), transparent 58%)',
    cornerColor: '#facc15',
    borderColor: 'rgba(192, 132, 252, 0.45)',
  },
  inferno_blaze: {
    base: 'linear-gradient(125deg, #1f0807 0%, #451209 48%, #1c070a 100%)',
    nebulaA: 'radial-gradient(ellipse at 25% 40%, rgba(249, 115, 22, 0.46), transparent 55%)',
    nebulaB: 'radial-gradient(ellipse at 78% 55%, rgba(239, 68, 68, 0.38), transparent 56%)',
    cornerColor: '#fb923c',
    borderColor: 'rgba(249, 115, 22, 0.45)',
  },
  arctic_aurora: {
    base: 'linear-gradient(125deg, #061826 0%, #0d324d 50%, #0b1c36 100%)',
    nebulaA: 'radial-gradient(ellipse at 24% 30%, rgba(34, 211, 238, 0.42), transparent 56%)',
    nebulaB: 'radial-gradient(ellipse at 76% 68%, rgba(99, 102, 241, 0.34), transparent 56%)',
    cornerColor: '#67e8f9',
    borderColor: 'rgba(34, 211, 238, 0.4)',
  },
  royal_gold: {
    base: 'linear-gradient(125deg, #161106 0%, #302209 48%, #140f06 100%)',
    nebulaA: 'radial-gradient(ellipse at 28% 32%, rgba(250, 204, 21, 0.35), transparent 56%)',
    nebulaB: 'radial-gradient(ellipse at 80% 70%, rgba(245, 158, 11, 0.28), transparent 55%)',
    cornerColor: '#fde047',
    borderColor: 'rgba(250, 204, 21, 0.45)',
  },
  cyber_neon: {
    base: 'linear-gradient(125deg, #090b24 0%, #17194a 48%, #0b0e29 100%)',
    nebulaA: 'radial-gradient(ellipse at 25% 30%, rgba(99, 102, 241, 0.44), transparent 55%)',
    nebulaB: 'radial-gradient(ellipse at 78% 65%, rgba(236, 72, 153, 0.32), transparent 55%)',
    cornerColor: '#818cf8',
    borderColor: 'rgba(129, 140, 248, 0.42)',
  },
};

export function getBannerBorderColor(bannerId?: ProfileBannerId): string {
  return BANNER_META[bannerId || 'stadium_night'].borderColor;
}

export function ProfileBannerBackdrop({
  bannerId = 'stadium_night',
  compact = false,
}: {
  bannerId?: ProfileBannerId;
  compact?: boolean;
}) {
  const m = BANNER_META[bannerId] ?? BANNER_META.stadium_night;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: m.base }}>
      {/* Animated Atmospheric Nebula Clouds */}
      <div
        className="absolute -inset-6 hax-nebula-drift"
        style={{ backgroundImage: `${m.nebulaA}, ${m.nebulaB}` }}
      />

      {/* Subtle Smokey Swirl / Spotlight Texture */}
      <div
        className="absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            bannerId === 'cyber_neon'
              ? 'linear-gradient(rgba(129,140,248,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(129,140,248,0.16) 1px, transparent 1px)'
              : bannerId === 'stadium_night'
                ? 'repeating-linear-gradient(-32deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 26px, transparent 26px, transparent 52px)'
                : 'radial-gradient(circle at 52% 18%, rgba(255,255,255,0.14) 0%, transparent 45%), radial-gradient(circle at 18% 82%, rgba(255,255,255,0.08) 0%, transparent 40%)',
          backgroundSize: bannerId === 'cyber_neon' ? '28px 28px' : undefined,
        }}
      />

      {/* Dark Readability Scrim */}
      <div className="absolute inset-0 bg-gradient-to-r from-black/45 via-black/15 to-black/50" />

      {/* Ornate Corner Filigree Ornaments (All 4 Corners!) */}
      {!compact &&
        (['tl', 'tr', 'bl', 'br'] as const).map((corner) => {
          const pos =
            corner === 'tl'
              ? 'top-1.5 left-1.5'
              : corner === 'tr'
                ? 'top-1.5 right-1.5 -scale-x-100'
                : corner === 'bl'
                  ? 'bottom-1.5 left-1.5 -scale-y-100'
                  : 'bottom-1.5 right-1.5 -scale-x-100 -scale-y-100';
          return (
            <svg
              key={corner}
              viewBox="0 0 36 36"
              className={`absolute h-7 w-7 opacity-85 ${pos}`}
              style={{ filter: `drop-shadow(0 0 6px ${m.cornerColor}88)` }}
            >
              <path
                d="M2 28 C2 12 8 6 24 2 L16 6 C10 9 7 13 6 20 Z"
                fill={m.cornerColor}
              />
              <path
                d="M3 16 C4 8 9 4 17 3"
                fill="none"
                stroke="#fffbeb"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
            </svg>
          );
        })}
    </div>
  );
}

/* ============================================================================
 * 6) STYLED ESPORTS TITLE PLATE
 * ============================================================================ */

export function StyledTitlePlate({
  title,
  accentColor = '#facc15',
}: {
  title: string;
  accentColor?: string;
}) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider shadow-md"
      style={{
        background: `linear-gradient(135deg, rgba(15,23,42,0.92), ${accentColor}24)`,
        borderColor: `${accentColor}77`,
        color: '#f8fafc',
        boxShadow: `0 0 12px -3px ${accentColor}66`,
      }}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: accentColor, boxShadow: `0 0 6px ${accentColor}` }}
      />
      {title}
    </span>
  );
}
