import {
  PHYSICS,
  type ClubBadge,
  type StadiumSpec,
  type StadiumThemeId,
} from '@haxarena/shared';
import { drawChampionDiscAura, drawInDiscChampionCup } from './championCupCanvas';
import mapStreetUrl from '../assets/maps/map-street.webp';
import mapAtlantisUrl from '../assets/maps/map-atlantis.webp';
import mapFactoryUrl from '../assets/maps/map-factory.webp';

/* ============================================================================
 * 0) CUSTOM ARTWORK STADIUM MAPS (Pixel-aligned to physics -pw..pw, -ph..ph!)
 * ============================================================================ */

interface ArtworkMapSpec {
  url: string;
  bowlColor: string;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  leftPostColor: string;
  rightPostColor: string;
  postGlowLeft?: string;
  postGlowRight?: string;
  ledBorder: string;
  goalFlashTint: string;
}

const ARTWORK_MAP_SPECS: Record<StadiumThemeId, ArtworkMapSpec> = {
  street_cage: {
    url: mapStreetUrl,
    bowlColor: '#1e252e',
    u0: 0.1924,
    u1: 0.8096,
    v0: 0.1988,
    v1: 0.8051,
    leftPostColor: '#fb923c',
    rightPostColor: '#60a5fa',
    ledBorder: 'rgba(74, 222, 128, 0.55)',
    goalFlashTint: 'rgba(255, 250, 210, 0.5)',
  },
  atlantis_ruins: {
    url: mapAtlantisUrl,
    bowlColor: '#0e3c4c',
    u0: 0.1924,
    u1: 0.8096,
    v0: 0.1988,
    v1: 0.8051,
    leftPostColor: '#fde68a',
    rightPostColor: '#5eead4',
    postGlowLeft: 'rgba(250, 204, 21, 0.75)',
    postGlowRight: 'rgba(45, 212, 191, 0.85)',
    ledBorder: 'rgba(94, 234, 212, 0.65)',
    goalFlashTint: 'rgba(153, 246, 228, 0.55)',
  },
  cyber_factory: {
    url: mapFactoryUrl,
    bowlColor: '#252629',
    u0: 0.1924,
    u1: 0.8096,
    v0: 0.1988,
    v1: 0.8051,
    leftPostColor: '#facc15',
    rightPostColor: '#facc15',
    postGlowLeft: 'rgba(250, 204, 21, 0.65)',
    postGlowRight: 'rgba(250, 204, 21, 0.65)',
    ledBorder: 'rgba(250, 204, 21, 0.65)',
    goalFlashTint: 'rgba(254, 240, 138, 0.52)',
  },
};

const artworkImageCache = new Map<StadiumThemeId, HTMLImageElement>();

function getArtworkImage(theme: StadiumThemeId): HTMLImageElement | null {
  const spec = ARTWORK_MAP_SPECS[theme];
  if (!spec) return null;
  let img = artworkImageCache.get(theme);
  if (!img) {
    img = new Image();
    img.src = spec.url;
    artworkImageCache.set(theme, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function isArtworkMap(theme: StadiumThemeId): boolean {
  return Boolean(ARTWORK_MAP_SPECS[theme]);
}

/** Exact pixel-measured center circle radii (50px / 316px & 50px / 154px) matching all 4 artwork maps */
export function getArtworkCenterCircleRadii(
  stadium: StadiumSpec,
  theme: StadiumThemeId
): { rx: number; ry: number } {
  if (ARTWORK_MAP_SPECS[theme]) {
    return {
      rx: stadium.pitchHalfWidth * 0.1582,
      ry: stadium.pitchHalfHeight * 0.3247,
    };
  }
  return { rx: stadium.centerCircleRadius, ry: stadium.centerCircleRadius };
}

export function getArtworkMapUrl(theme: StadiumThemeId): string | null {
  return ARTWORK_MAP_SPECS[theme]?.url ?? null;
}

export function getThemeBowlColor(theme: StadiumThemeId): string {
  const art = ARTWORK_MAP_SPECS[theme];
  if (art) return art.bowlColor;
  return THEME_PALETTES[theme]?.bowlOuter ?? '#040811';
}

/* ============================================================================
 * 1) THEME PALETTES (Cyber-Esports Night Arena default + 3 classic themes)
 * ============================================================================ */

interface ThemeVisualPalette {
  bowlOuter: string;
  tierBase: string;
  tierEdge: string;
  aisleColor: string;
  apronBg: string;
  barrierOuter: string;
  barrierAccent: string;
  turfA: string;
  turfB: string;
  lineColor: string;
  lineGlow: string;
  floodlightColor: string;
  floodlightAlpha: number;
  roofShadowAlpha: number;
  isCyberNight: boolean;
}

const THEME_PALETTES: Record<StadiumThemeId, ThemeVisualPalette> = {
  street_cage: {
    bowlOuter: '#1a2129',
    tierBase: '#232c36',
    tierEdge: '#323f4d',
    aisleColor: '#3b4a59',
    apronBg: '#27422a',
    barrierOuter: '#27323d',
    barrierAccent: 'rgba(74, 222, 128, 0.5)',
    turfA: '#4b7a44',
    turfB: '#426d3c',
    lineColor: 'rgba(240, 250, 240, 0.86)',
    lineGlow: 'rgba(255, 255, 255, 0.2)',
    floodlightColor: '255, 248, 210',
    floodlightAlpha: 0.12,
    roofShadowAlpha: 0.34,
    isCyberNight: false,
  },
  atlantis_ruins: {
    bowlOuter: '#0b2d3a',
    tierBase: '#114152',
    tierEdge: '#1a5a6e',
    aisleColor: '#226f85',
    apronBg: '#1c5c69',
    barrierOuter: '#276a75',
    barrierAccent: 'rgba(94, 234, 212, 0.6)',
    turfA: '#3b848c',
    turfB: '#32767e',
    lineColor: 'rgba(224, 250, 248, 0.86)',
    lineGlow: 'rgba(45, 212, 191, 0.42)',
    floodlightColor: '153, 246, 228',
    floodlightAlpha: 0.14,
    roofShadowAlpha: 0.36,
    isCyberNight: false,
  },
  cyber_factory: {
    bowlOuter: '#1c1d21',
    tierBase: '#27292e',
    tierEdge: '#3a3d45',
    aisleColor: '#4a4e57',
    apronBg: '#363533',
    barrierOuter: '#2f3033',
    barrierAccent: 'rgba(250, 204, 21, 0.6)',
    turfA: '#5c5853',
    turfB: '#504c47',
    lineColor: 'rgba(248, 245, 236, 0.86)',
    lineGlow: 'rgba(250, 204, 21, 0.3)',
    floodlightColor: '255, 236, 185',
    floodlightAlpha: 0.13,
    roofShadowAlpha: 0.38,
    isCyberNight: false,
  },
};

/* ============================================================================
 * 2) OFFSCREEN-CACHED 2.5D CYBER-ESPORTS STADIUM BACKDROP
 * ============================================================================ */

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawHexCell(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
}

export interface StadiumFlashSpot {
  x: number;
  y: number;
  phase: number;
  speed: number;
  color: string;
}

export interface StadiumConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rot: number;
  vRot: number;
  life: number;
  maxLife: number;
}

const surfaceDetailTileCache = new Map<StadiumThemeId, HTMLCanvasElement>();

/** Cached 128x128 high-frequency surface detail map so zoomed-in camera shows crisp tactile micro-grain instead of soft pixels */
function getSurfaceDetailTile(theme: StadiumThemeId): HTMLCanvasElement {
  let tile = surfaceDetailTileCache.get(theme);
  if (tile) return tile;

  const size = 128;
  tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const g = tile.getContext('2d');
  if (g) {
    // Deterministic fast PRNG
    let seed = theme === 'street_cage' ? 1337 : theme === 'atlantis_ruins' ? 4207 : 9001;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    g.fillStyle = '#808080';
    g.fillRect(0, 0, size, size);

    if (theme === 'street_cage') {
      // Crisp micro grass blades & organic turf grain
      for (let i = 0; i < 1900; i++) {
        const x = rnd() * size;
        const y = rnd() * size;
        const bright = rnd() > 0.48;
        g.fillStyle = bright
          ? `rgba(225, 255, 215, ${(0.06 + rnd() * 0.12).toFixed(3)})`
          : `rgba(18, 42, 16, ${(0.06 + rnd() * 0.14).toFixed(3)})`;
        g.fillRect(x, y, 1 + rnd() * 1.4, 2 + rnd() * 3.5);
      }
    } else if (theme === 'atlantis_ruins') {
      // Crisp underwater stone grain & subtle mineral speckles
      for (let i = 0; i < 1500; i++) {
        const x = rnd() * size;
        const y = rnd() * size;
        const bright = rnd() > 0.5;
        g.fillStyle = bright
          ? `rgba(205, 252, 250, ${(0.05 + rnd() * 0.11).toFixed(3)})`
          : `rgba(8, 35, 42, ${(0.06 + rnd() * 0.12).toFixed(3)})`;
        g.fillRect(x, y, 1.2 + rnd() * 2.2, 1.2 + rnd() * 2.2);
      }
    } else {
      // Crisp brushed-steel directional micro-grain for Çelik Fabrika
      for (let i = 0; i < 950; i++) {
        const x = rnd() * size;
        const y = rnd() * size;
        const bright = rnd() > 0.5;
        g.fillStyle = bright
          ? `rgba(245, 245, 245, ${(0.05 + rnd() * 0.10).toFixed(3)})`
          : `rgba(20, 20, 24, ${(0.06 + rnd() * 0.11).toFixed(3)})`;
        g.fillRect(x, y, 4 + rnd() * 14, 1);
      }
    }
  }
  surfaceDetailTileCache.set(theme, tile);
  return tile;
}

/** Native-DPI vector pitch markings & crisp goal cages locked 1:1 over the artwork template so zoomed-in play stays razor-sharp */
function drawZoomCrispPitchDetails(
  ctx: CanvasRenderingContext2D,
  stadium: StadiumSpec,
  theme: StadiumThemeId
): void {
  const { pitchHalfWidth: pw, pitchHalfHeight: ph, goalHalfHeight: gh, goalDepth: gd } = stadium;

  // 1. High-Frequency Procedural Micro-Detail Texture over the pitch
  ctx.save();
  const detailTile = getSurfaceDetailTile(theme);
  const pattern = ctx.createPattern(detailTile, 'repeat');
  if (pattern) {
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = theme === 'street_cage' ? 0.32 : 0.24;
    ctx.beginPath();
    ctx.rect(-pw, -ph, pw * 2, ph * 2);
    ctx.clip();
    // 0.55x world scale keeps grass blades / stone pores / metal grain razor-fine at Zoom 1 & Zoom 2!
    ctx.scale(0.55, 0.55);
    ctx.fillStyle = pattern;
    ctx.fillRect((-pw - 10) / 0.55, (-ph - 10) / 0.55, (pw * 2 + 20) / 0.55, (ph * 2 + 20) / 0.55);
  }
  ctx.restore();

  // 2. Crisp Native-DPI Vector Chalk Pitch Lines (pixel-locked 1:1 to master artwork ratios)
  const lineCol =
    theme === 'atlantis_ruins'
      ? 'rgba(225, 252, 250, 0.62)'
      : theme === 'cyber_factory'
        ? 'rgba(248, 245, 232, 0.58)'
        : 'rgba(246, 253, 246, 0.68)';

  const penW = pw * 0.2516;
  const penH = ph * 0.5568;
  const sixW = pw * 0.0965;
  const sixH = ph * 0.3782;
  const spotDist = pw * 0.1835;
  const ccrX = pw * 0.1582;
  const ccrY = ph * 0.3247;
  const cornerR = ph * 0.068;

  ctx.save();
  ctx.strokeStyle = lineCol;
  ctx.fillStyle = lineCol;
  ctx.lineWidth = Math.max(1.8, ph * 0.0085);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer pitch rectangle
  ctx.strokeRect(-pw, -ph, pw * 2, ph * 2);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(0, -ph);
  ctx.lineTo(0, ph);
  ctx.stroke();

  // Center circle & center spot
  ctx.beginPath();
  ctx.ellipse(0, 0, ccrX, ccrY, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2.2, ph * 0.011), 0, Math.PI * 2);
  ctx.fill();

  // Left & right 18-yard penalty boxes + 6-yard goal boxes + penalty spots + penalty arcs
  for (const dir of [-1, 1] as const) {
    const goalX = dir * pw;
    const penFrontX = goalX - dir * penW;
    const sixFrontX = goalX - dir * sixW;
    const spotX = goalX - dir * spotDist;

    // 18-yard box
    ctx.beginPath();
    ctx.moveTo(goalX, -penH);
    ctx.lineTo(penFrontX, -penH);
    ctx.lineTo(penFrontX, penH);
    ctx.lineTo(goalX, penH);
    ctx.stroke();

    // 6-yard box
    ctx.beginPath();
    ctx.moveTo(goalX, -sixH);
    ctx.lineTo(sixFrontX, -sixH);
    ctx.lineTo(sixFrontX, sixH);
    ctx.lineTo(goalX, sixH);
    ctx.stroke();

    // Penalty spot
    ctx.beginPath();
    ctx.arc(spotX, 0, Math.max(1.9, ph * 0.0095), 0, Math.PI * 2);
    ctx.fill();

    // Penalty arc extending cleanly outside the 18-yard box
    const arcR = ph * 0.22;
    const dxToFront = Math.abs(penFrontX - spotX);
    if (arcR > dxToFront) {
      const halfAng = Math.acos(dxToFront / arcR);
      ctx.beginPath();
      if (dir === -1) {
        ctx.arc(spotX, 0, arcR, -halfAng, halfAng);
      } else {
        ctx.arc(spotX, 0, arcR, Math.PI - halfAng, Math.PI + halfAng);
      }
      ctx.stroke();
    }
  }

  // 4 Crisp Corner Arcs
  ctx.beginPath();
  ctx.arc(-pw, -ph, cornerR, 0, Math.PI * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pw, -ph, cornerR, Math.PI * 0.5, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pw, ph, cornerR, Math.PI, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-pw, ph, cornerR, Math.PI * 1.5, Math.PI * 2);
  ctx.stroke();

  // 3. Crisp Native-DPI Goal Mesh & Metallic Frame Highlight (keeps goal nets razor-sharp at Zoom 1!)
  const netStroke =
    theme === 'cyber_factory' ? 'rgba(226, 232, 240, 0.22)' : 'rgba(255, 255, 255, 0.22)';
  const frameStroke =
    theme === 'atlantis_ruins'
      ? 'rgba(204, 251, 241, 0.72)'
      : theme === 'cyber_factory'
        ? 'rgba(203, 213, 225, 0.68)'
        : 'rgba(241, 245, 249, 0.78)';

  for (const dir of [-1, 1] as const) {
    const xLine = dir * pw;
    const backX = xLine + dir * gd;
    const minX = Math.min(xLine, backX);
    const maxX = Math.max(xLine, backX);

    ctx.save();
    // 3D cast ground shadow behind & below the goal cage onto the arena apron
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.roundRect(minX + 3.5, -gh + 4.5, gd, gh * 2, 7);
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(minX, -gh, gd, gh * 2, 6);
    ctx.clip();

    ctx.strokeStyle = netStroke;
    ctx.lineWidth = 0.75;
    const step = Math.max(5.5, gd / 6.5);
    ctx.beginPath();
    for (let gx = minX + step; gx < maxX; gx += step) {
      ctx.moveTo(gx, -gh);
      ctx.lineTo(gx, gh);
    }
    for (let gy = -gh + step; gy < gh; gy += step) {
      ctx.moveTo(minX, gy);
      ctx.lineTo(maxX, gy);
    }
    ctx.stroke();
    ctx.restore();

    // Crisp outer goal frame tube
    ctx.strokeStyle = frameStroke;
    ctx.lineWidth = Math.max(1.8, ph * 0.009);
    ctx.beginPath();
    ctx.moveTo(xLine, -gh);
    ctx.lineTo(backX - dir * 5, -gh);
    ctx.quadraticCurveTo(backX, -gh, backX, -gh + 5);
    ctx.lineTo(backX, gh - 5);
    ctx.quadraticCurveTo(backX, gh, backX - dir * 5, gh);
    ctx.lineTo(xLine, gh);
    ctx.stroke();
  }

  ctx.restore();
}

export class StadiumBackdropCache {
  private canvas: HTMLCanvasElement | null = null;
  private cacheKey = '';
  public halfWorldW = 0;
  public halfWorldH = 0;
  public flashSpots: StadiumFlashSpot[] = [];

  public draw(
    ctx: CanvasRenderingContext2D,
    stadium: StadiumSpec,
    theme: StadiumThemeId,
    redClub?: ClubBadge | null,
    blueClub?: ClubBadge | null
  ): void {
    // 1. Custom Artwork Stadium Maps: pixel-aligned 1:1 to (-pw..pw, -ph..ph)!
    const artSpec = ARTWORK_MAP_SPECS[theme];
    if (artSpec) {
      const img = getArtworkImage(theme);
      if (img) {
        const { pitchHalfWidth: pw, pitchHalfHeight: ph } = stadium;
        const drawW = (pw * 2) / (artSpec.u1 - artSpec.u0);
        const drawH = (ph * 2) / (artSpec.v1 - artSpec.v0);
        const drawX = -pw - artSpec.u0 * drawW;
        const drawY = -ph - artSpec.v0 * drawH;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, drawX, drawY, drawW, drawH);

        // AAA Zoom-Crisp Micro-Texture & Native-DPI Vector Pitch Lines + Goal Nets!
        drawZoomCrispPitchDetails(ctx, stadium, theme);

        // Clean vector bottom "HAXARENA" plaque on street_cage (fixes HAXYRENA typo sharply!)
        if (theme === 'street_cage') {
          const signW = pw * 0.22;
          const signH = ph * 0.095;
          const signY = ph + ph * 0.088;
          ctx.fillStyle = '#1e2733';
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(-signW / 2, signY - signH / 2, signW, signH, 2.5);
          ctx.fill();
          ctx.stroke();

          ctx.font = `900 ${Math.max(9, Math.round(signH * 0.62))}px Inter, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#facc15';
          ctx.fillText('HAXARENA', 0, signY + 0.5);
        }
        ctx.restore();
        return;
      }
    }

    const redC1 = redClub?.primaryColor || '#ef4444';
    const redC2 = redClub?.secondaryColor || '#fca5a5';
    const blueC1 = blueClub?.primaryColor || '#3b82f6';
    const blueC2 = blueClub?.secondaryColor || '#93c5fd';

    const key = `${stadium.id}|${theme}|${redC1}|${redC2}|${blueC1}|${blueC2}`;
    if (!this.canvas || this.cacheKey !== key) {
      this.rebuild(stadium, theme, redC1, redC2, blueC1, blueC2, Boolean(redClub), Boolean(blueClub));
      this.cacheKey = key;
    }

    if (this.canvas) {
      ctx.drawImage(
        this.canvas,
        -this.halfWorldW,
        -this.halfWorldH,
        this.halfWorldW * 2,
        this.halfWorldH * 2
      );
    }
  }

  private rebuild(
    stadium: StadiumSpec,
    theme: StadiumThemeId,
    redC1: string,
    redC2: string,
    blueC1: string,
    blueC2: string,
    hasRedClub: boolean,
    hasBlueClub: boolean
  ): void {
    const pal = THEME_PALETTES[theme];
    const {
      pitchHalfWidth: pw,
      pitchHalfHeight: ph,
      outerHalfWidth: ow,
      outerHalfHeight: oh,
      goalHalfHeight: gh,
      centerCircleRadius: ccr,
      penaltyWidth: penW,
      penaltyHalfHeight: penH,
    } = stadium;

    const standDepthX = 225;
    const standDepthY = 185;
    this.halfWorldW = ow + standDepthX;
    this.halfWorldH = oh + standDepthY;

    // 1.25x supersampled offscreen cache for razor-sharp metallic bevels & hex grid at 144 FPS
    const cacheScale = 1.25;
    const c = document.createElement('canvas');
    c.width = Math.ceil(this.halfWorldW * 2 * cacheScale);
    c.height = Math.ceil(this.halfWorldH * 2 * cacheScale);
    const g = c.getContext('2d');
    if (!g) return;

    g.scale(cacheScale, cacheScale);
    g.translate(this.halfWorldW, this.halfWorldH);

    // 1. Midnight Arena Bowl Base
    g.fillStyle = pal.bowlOuter;
    g.fillRect(-this.halfWorldW, -this.halfWorldH, this.halfWorldW * 2, this.halfWorldH * 2);

    // 2. Stepped 3D Tiered Stadium Stands (6 concentric terraced concrete/steel rings)
    const wallX = ow + 14;
    const wallY = oh + 14;
    const tierCount = 6;
    const tierStepX = (standDepthX - 18) / tierCount;
    const tierStepY = (standDepthY - 18) / tierCount;

    for (let t = tierCount; t >= 1; t--) {
      const rx = wallX + t * tierStepX;
      const ry = wallY + t * tierStepY;
      const cornerR = 40 + t * 12;

      g.save();
      g.beginPath();
      g.roundRect(-rx, -ry, rx * 2, ry * 2, cornerR);
      g.fillStyle = t % 2 === 0 ? pal.tierBase : pal.bowlOuter;
      g.fill();
      g.strokeStyle = pal.tierEdge;
      g.lineWidth = 1.8;
      g.stroke();
      g.restore();
    }

    // 3. Sleek Illuminated Stairway Aisles
    g.save();
    const topAisles = [-pw * 0.72, -pw * 0.36, 0, pw * 0.36, pw * 0.72];
    const sideAisles = [-ph * 0.55, 0, ph * 0.55];
    g.fillStyle = pal.aisleColor;
    for (const ax of topAisles) {
      g.fillRect(ax - 7, -this.halfWorldH, 14, standDepthY - 8);
      g.fillRect(ax - 7, wallY, 14, standDepthY - 8);
    }
    for (const ay of sideAisles) {
      g.fillRect(-this.halfWorldW, ay - 6.5, standDepthX - 8, 13);
      g.fillRect(wallX, ay - 6.5, standDepthX - 8, 13);
    }
    if (pal.isCyberNight) {
      // Subtle cyan stair trim lines along aisles
      g.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      g.lineWidth = 1;
      for (const ax of topAisles) {
        g.beginPath();
        g.moveTo(ax, -this.halfWorldH);
        g.lineTo(ax, -wallY);
        g.moveTo(ax, wallY);
        g.lineTo(ax, this.halfWorldH);
        g.stroke();
      }
      for (const ay of sideAisles) {
        g.beginPath();
        g.moveTo(-this.halfWorldW, ay);
        g.lineTo(-wallX, ay);
        g.moveTo(wallX, ay);
        g.lineTo(this.halfWorldW, ay);
        g.stroke();
      }
    }
    g.restore();

    // 4. Cohesive Luxury Stadium Crowd Seats (Navy / Steel-Blue / Cool-White / Warm-Gold on Night Arena!)
    const rand = seededRand(stadium.pitchHalfWidth * 37 + theme.length * 101);
    const cyberPalette = ['#1e3a5f', '#274c77', '#38bdf8', '#64748b', '#cbd5e1', '#f8fafc', '#facc15', '#eab308'];
    const neutralSeats = ['#1e293b', '#334155', '#475569', '#0f172a'];
    const flashes: StadiumFlashSpot[] = [];

    const drawCrowdSeat = (x: number, y: number, isRedSide: boolean) => {
      if (Math.abs(y) > wallY - 4) {
        for (const ax of topAisles) {
          if (Math.abs(x - ax) < 9.5) return;
        }
      }
      if (Math.abs(x) > wallX - 4) {
        for (const ay of sideAisles) {
          if (Math.abs(y - ay) < 9) return;
        }
      }

      const roll = rand();
      let seatCol: string;

      if (pal.isCyberNight) {
        // Unified pro night-arena crowd: cool steel-blue, silver-white & occasional gold glow
        if ((isRedSide && hasRedClub) || (!isRedSide && hasBlueClub)) {
          if (roll < 0.28) seatCol = isRedSide ? redC1 : blueC1;
          else if (roll < 0.4) seatCol = isRedSide ? redC2 : blueC2;
          else if (roll < 0.65) seatCol = cyberPalette[Math.floor(rand() * 4)];
          else if (roll < 0.88) seatCol = '#e2e8f0';
          else seatCol = '#facc15';
        } else {
          if (roll < 0.34) seatCol = '#1e3a5f';
          else if (roll < 0.54) seatCol = '#3b82f6';
          else if (roll < 0.66) seatCol = '#38bdf8';
          else if (roll < 0.84) seatCol = '#e2e8f0';
          else if (roll < 0.94) seatCol = '#facc15';
          else seatCol = '#0f172a';
        }
      } else {
        if (roll < 0.34) seatCol = isRedSide ? redC1 : blueC1;
        else if (roll < 0.52) seatCol = isRedSide ? redC2 : blueC2;
        else if (roll < 0.65) seatCol = '#f8fafc';
        else seatCol = neutralSeats[Math.floor(rand() * neutralSeats.length)];
      }

      // Crisp rounded seat block
      g.fillStyle = seatCol;
      g.globalAlpha = roll < 0.85 ? 0.78 : 0.42;
      g.fillRect(x - 3, y - 2.2, 6, 4.4);

      if (rand() < 0.76) {
        g.globalAlpha = 0.85;
        g.fillStyle = '#f1f5f9';
        g.beginPath();
        g.arc(x, y - 0.5, 1.35, 0, Math.PI * 2);
        g.fill();
      }

      if (flashes.length < 46 && rand() < 0.012) {
        flashes.push({
          x,
          y,
          phase: rand() * Math.PI * 2,
          speed: 0.002 + rand() * 0.0036,
          color: rand() < 0.7 ? '#ffffff' : '#bae6fd',
        });
      }
    };

    g.save();
    const rowSpacing = 11.5;
    const colSpacing = 10;
    for (let row = 0; row < 13; row++) {
      const distY = wallY + 26 + row * rowSpacing;
      if (distY > this.halfWorldH - 8) break;
      const spanX = wallX + 10 + row * 7;
      for (let x = -spanX; x <= spanX; x += colSpacing) {
        drawCrowdSeat(x + (row % 2) * 3.5, -distY, x < 0);
        drawCrowdSeat(x + (row % 2) * 3.5, distY, x < 0);
      }
    }
    for (let col = 0; col < 15; col++) {
      const distX = wallX + 20 + col * 12;
      if (distX > this.halfWorldW - 8) break;
      const spanY = wallY - 8;
      for (let y = -spanY; y <= spanY; y += 10) {
        drawCrowdSeat(-distX, y + (col % 2) * 3.5, true);
        drawCrowdSeat(distX, y + (col % 2) * 3.5, false);
      }
    }

    // 4 Curved Corner Stands (packed radial seating with zero dark holes!)
    const cornerAnchors: Array<{ cx: number; cy: number; aStart: number; aEnd: number; isRed: boolean }> = [
      { cx: -wallX + 26, cy: -wallY + 26, aStart: Math.PI, aEnd: Math.PI * 1.5, isRed: true },
      { cx: wallX - 26, cy: -wallY + 26, aStart: Math.PI * 1.5, aEnd: Math.PI * 2, isRed: false },
      { cx: wallX - 26, cy: wallY - 26, aStart: 0, aEnd: Math.PI * 0.5, isRed: false },
      { cx: -wallX + 26, cy: wallY - 26, aStart: Math.PI * 0.5, aEnd: Math.PI, isRed: true },
    ];
    for (const ca of cornerAnchors) {
      for (let ring = 0; ring < 12; ring++) {
        const rad = 48 + ring * 12.5;
        const steps = Math.max(5, Math.floor((rad * (Math.PI * 0.46)) / 10));
        for (let s = 1; s < steps; s++) {
          const ang = ca.aStart + (s / steps) * (ca.aEnd - ca.aStart);
          const sx = ca.cx + Math.cos(ang) * rad;
          const sy = ca.cy + Math.sin(ang) * rad;
          if (Math.abs(sx) < this.halfWorldW - 6 && Math.abs(sy) < this.halfWorldH - 6) {
            drawCrowdSeat(sx, sy, ca.isRed);
          }
        }
      }
    }
    g.restore();
    this.flashSpots = flashes;

    // 5. Overhead Stadium Roof Depth Shadow over outer stands
    const roofGrad = g.createRadialGradient(
      0,
      0,
      Math.min(ow, oh) * 0.88,
      0,
      0,
      Math.max(this.halfWorldW, this.halfWorldH) * 1.08
    );
    roofGrad.addColorStop(0, 'rgba(2, 6, 14, 0)');
    roofGrad.addColorStop(0.68, `rgba(2, 6, 14, ${pal.roofShadowAlpha * 0.45})`);
    roofGrad.addColorStop(1, `rgba(2, 6, 14, ${pal.roofShadowAlpha})`);
    g.fillStyle = roofGrad;
    g.fillRect(-this.halfWorldW, -this.halfWorldH, this.halfWorldW * 2, this.halfWorldH * 2);

    // 6. TITANIUM & CYAN NEON FUTURISTIC STADIUM CHASSIS FRAME
    g.save();
    g.shadowColor = pal.isCyberNight ? 'rgba(14, 165, 233, 0.35)' : 'rgba(0, 0, 0, 0.72)';
    g.shadowBlur = 26;
    g.beginPath();
    g.roundRect(-wallX, -wallY, wallX * 2, wallY * 2, 30);
    const frameGrad = g.createLinearGradient(-wallX, -wallY, wallX, wallY);
    if (pal.isCyberNight) {
      frameGrad.addColorStop(0, '#1e334a');
      frameGrad.addColorStop(0.25, '#0f1c2d');
      frameGrad.addColorStop(0.5, '#253e59');
      frameGrad.addColorStop(0.75, '#0f1c2d');
      frameGrad.addColorStop(1, '#1e334a');
    } else {
      frameGrad.addColorStop(0, pal.barrierOuter);
      frameGrad.addColorStop(1, pal.tierBase);
    }
    g.fillStyle = frameGrad;
    g.fill();
    g.lineWidth = 2.4;
    g.strokeStyle = pal.isCyberNight ? 'rgba(125, 211, 252, 0.48)' : pal.barrierAccent;
    g.stroke();
    g.restore();

    // Inner Metallic Bevel Ring + Playable Apron Surface
    g.save();
    g.beginPath();
    g.roundRect(-ow, -oh, ow * 2, oh * 2, 22);
    g.fillStyle = pal.apronBg;
    g.fill();
    g.strokeStyle = pal.isCyberNight ? 'rgba(56, 189, 248, 0.65)' : pal.barrierAccent;
    g.lineWidth = 2.2;
    g.stroke();

    // Recessed inner lip shadow for crisp 3D depth
    g.strokeStyle = 'rgba(0, 0, 0, 0.52)';
    g.lineWidth = 9;
    g.beginPath();
    g.roundRect(-ow + 4.5, -oh + 4.5, (ow - 4.5) * 2, (oh - 4.5) * 2, 18);
    g.stroke();

    // Glowing Cyan Neon LED Energy Bars embedded in the Titanium Stadium Chassis!
    if (pal.isCyberNight) {
      const drawNeonBar = (x1: number, y1: number, x2: number, y2: number, thick = 4.2) => {
        g.save();
        g.shadowColor = '#38bdf8';
        g.shadowBlur = 14;
        g.strokeStyle = '#38bdf8';
        g.lineWidth = thick + 2;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();

        g.shadowBlur = 4;
        g.strokeStyle = '#e0f2fe';
        g.lineWidth = thick * 0.52;
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
        g.restore();
      };

      const midX = ow + 7;
      const midY = oh + 7;
      // Top & Bottom dual neon rails
      drawNeonBar(-ow * 0.72, -midY, -ow * 0.14, -midY);
      drawNeonBar(ow * 0.14, -midY, ow * 0.72, -midY);
      drawNeonBar(-ow * 0.72, midY, -ow * 0.14, midY);
      drawNeonBar(ow * 0.14, midY, ow * 0.72, midY);
      // Left & Right dual neon rails flanking goals
      drawNeonBar(-midX, -oh * 0.68, -midX, -gh - 18);
      drawNeonBar(-midX, gh + 18, -midX, oh * 0.68);
      drawNeonBar(midX, -oh * 0.68, midX, -gh - 18);
      drawNeonBar(midX, gh + 18, midX, oh * 0.68);

      // 4 Chamfered Titanium Corner Armor Clamps + Inner Corner Cyan Glows
      const cornerSigns: Array<[number, number]> = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ];
      for (const [sx, sy] of cornerSigns) {
        g.save();
        // Corner diagonal armor bracket
        g.strokeStyle = '#64748b';
        g.lineWidth = 3.5;
        g.beginPath();
        g.moveTo(sx * (ow - 12), sy * (oh + 14));
        g.lineTo(sx * (ow + 14), sy * (oh - 12));
        g.stroke();

        // Glowing cyan corner energy node
        const cx = sx * (ow - 2);
        const cy = sy * (oh - 2);
        const cGlow = g.createRadialGradient(cx, cy, 1, cx, cy, 24);
        cGlow.addColorStop(0, 'rgba(186, 230, 253, 0.92)');
        cGlow.addColorStop(0.35, 'rgba(56, 189, 248, 0.45)');
        cGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        g.fillStyle = cGlow;
        g.beginPath();
        g.arc(cx, cy, 24, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }

    // 6.5 Technical Team Dugouts / Glass-Roof Benches tucked neatly in top apron
    const apronGapTop = oh - ph;
    if (apronGapTop >= 26) {
      const benchW = Math.min(84, pw * 0.22);
      const benchH = Math.min(14, apronGapTop * 0.46);
      const benchY = -oh + Math.max(6, (apronGapTop - benchH) * 0.35);
      const benches: Array<{ bx: number; col: string }> = [
        { bx: -benchW - 22, col: pal.isCyberNight && !hasRedClub ? '#334155' : redC1 },
        { bx: 22, col: pal.isCyberNight && !hasBlueClub ? '#38bdf8' : blueC1 },
      ];
      for (const b of benches) {
        g.fillStyle = 'rgba(0, 0, 0, 0.45)';
        g.beginPath();
        g.roundRect(b.bx + 2, benchY + 2.5, benchW, benchH, 3);
        g.fill();

        g.fillStyle = '#091322';
        g.strokeStyle = pal.isCyberNight ? 'rgba(56, 189, 248, 0.42)' : 'rgba(203, 213, 225, 0.38)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.roundRect(b.bx, benchY, benchW, benchH, 3);
        g.fill();
        g.stroke();

        const seatGap = benchW / 6;
        g.fillStyle = b.col;
        for (let si = 1; si <= 5; si++) {
          g.fillRect(b.bx + si * seatGap - 3.5, benchY + 3, 7, benchH - 6);
        }

        const glassGrad = g.createLinearGradient(b.bx, benchY, b.bx, benchY + benchH);
        glassGrad.addColorStop(0, 'rgba(186, 230, 253, 0.25)');
        glassGrad.addColorStop(1, 'rgba(186, 230, 253, 0.03)');
        g.fillStyle = glassGrad;
        g.fillRect(b.bx + 1, benchY + 1, benchW - 2, benchH - 2);
      }
    }
    g.restore();

    // 7. Rich Mowed Turf Surface + Corner Hex-Grid Tech Texture + Holographic Center Crest
    g.save();
    g.beginPath();
    g.rect(-pw, -ph, pw * 2, ph * 2);
    g.clip();

    const stripeCount = 12;
    const stripeW = (pw * 2) / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      g.fillStyle = i % 2 === 0 ? pal.turfA : pal.turfB;
      g.fillRect(-pw + i * stripeW, -ph, stripeW + 0.5, ph * 2);
    }

    // Subtle cross-cut mow pattern
    const horizRows = 6;
    const hRow = (ph * 2) / horizRows;
    for (let r = 0; r < horizRows; r++) {
      if (r % 2 === 0) {
        g.fillStyle = 'rgba(255, 255, 255, 0.022)';
        g.fillRect(-pw, -ph + r * hRow, pw * 2, hRow);
      }
    }

    // Futuristic Hexagonal Honeycomb Grid near the 4 Corners & Penalty Areas (Night Arena signature!)
    if (pal.isCyberNight) {
      g.save();
      const hexR = 20;
      const hexW = Math.sqrt(3) * hexR;
      const hexH = 1.5 * hexR;
      g.lineWidth = 1.1;

      for (let gy = -ph - hexR; gy <= ph + hexR; gy += hexH) {
        const rowIdx = Math.round((gy + ph) / hexH);
        const xShift = (rowIdx % 2) * (hexW * 0.5);
        for (let gx = -pw - hexR; gx <= pw + hexR; gx += hexW) {
          const cx = gx + xShift;
          // Show subtle hex cells near left/right penalty wings & corners, fade cleanly toward center
          const edgeX = Math.abs(cx) / pw;
          const edgeY = Math.abs(gy) / ph;
          const cornerProximity = Math.max(0, edgeX - 0.42) * 1.4 + Math.max(0, edgeY - 0.58) * 0.9;
          if (cornerProximity <= 0.14) continue;
          const alpha = Math.min(0.11, cornerProximity * 0.1);
          g.strokeStyle = `rgba(125, 211, 252, ${alpha.toFixed(3)})`;
          drawHexCell(g, cx, gy, hexR - 1.2);
        }
      }
      g.restore();
    }

    // Subtle organic grass micro-grain
    g.fillStyle = 'rgba(255, 255, 255, 0.02)';
    for (let i = 0; i < 600; i++) {
      const gx = (rand() - 0.5) * pw * 2;
      const gy = (rand() - 0.5) * ph * 2;
      g.fillRect(gx, gy, 2, 1.2);
    }

    // 4-Corner Volumetric Floodlight Beams illuminating the turf
    const floodCorners: Array<[number, number]> = [
      [-pw - 18, -ph - 18],
      [pw + 18, -ph - 18],
      [-pw - 18, ph + 18],
      [pw + 18, ph + 18],
    ];
    for (const [fx, fy] of floodCorners) {
      const beam = g.createRadialGradient(fx, fy, 12, fx, fy, pw * 0.92);
      beam.addColorStop(0, `rgba(${pal.floodlightColor}, ${pal.floodlightAlpha})`);
      beam.addColorStop(0.45, `rgba(${pal.floodlightColor}, ${pal.floodlightAlpha * 0.32})`);
      beam.addColorStop(1, `rgba(${pal.floodlightColor}, 0)`);
      g.fillStyle = beam;
      g.fillRect(-pw, -ph, pw * 2, ph * 2);
    }

    // Subtle center glow + outer turf edge depth shadow
    const pitchRim = g.createRadialGradient(0, 0, Math.min(pw, ph) * 0.48, 0, 0, pw * 1.15);
    pitchRim.addColorStop(0, pal.isCyberNight ? 'rgba(56, 189, 248, 0.06)' : 'rgba(255, 255, 255, 0.025)');
    pitchRim.addColorStop(0.72, 'rgba(0, 0, 0, 0)');
    pitchRim.addColorStop(1, 'rgba(0, 0, 0, 0.30)');
    g.fillStyle = pitchRim;
    g.fillRect(-pw, -ph, pw * 2, ph * 2);

    g.restore();

    // 8. 4 Corner Floodlight Towers angled into the Titanium Stadium Corners
    const towerCoords: Array<[number, number, number, number]> = [
      [-wallX - 18, -wallY - 18, 1, 1],
      [wallX + 18, -wallY - 18, -1, 1],
      [-wallX - 18, wallY + 18, 1, -1],
      [wallX + 18, wallY + 18, -1, -1],
    ];
    for (const [tx, ty, dx, dy] of towerCoords) {
      g.save();
      const coneLen = 270;
      const coneGrad = g.createLinearGradient(tx, ty, tx + dx * coneLen, ty + dy * coneLen);
      coneGrad.addColorStop(0, `rgba(${pal.floodlightColor}, 0.28)`);
      coneGrad.addColorStop(0.5, `rgba(${pal.floodlightColor}, 0.07)`);
      coneGrad.addColorStop(1, `rgba(${pal.floodlightColor}, 0)`);
      g.fillStyle = coneGrad;
      g.beginPath();
      g.moveTo(tx, ty);
      g.lineTo(tx + dx * coneLen + dy * 92, ty + dy * coneLen - dx * 92);
      g.lineTo(tx + dx * coneLen - dy * 92, ty + dy * coneLen + dx * 92);
      g.closePath();
      g.fill();

      g.translate(tx, ty);
      g.rotate(Math.atan2(dy, dx));
      g.fillStyle = '#0f172a';
      g.strokeStyle = '#64748b';
      g.lineWidth = 1.6;
      g.beginPath();
      g.roundRect(-8, -16, 16, 32, 4);
      g.fill();
      g.stroke();

      g.shadowColor = `rgba(${pal.floodlightColor}, 0.98)`;
      g.shadowBlur = 16;
      g.fillStyle = '#ffffff';
      for (const ly of [-10, -3.5, 3.5, 10]) {
        g.beginPath();
        g.arc(3, ly, 2.4, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }

    // 9. Pro Pitch Markings + Holographic Tech Center Circle HUD!
    g.save();
    g.strokeStyle = pal.lineColor;
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (pal.isCyberNight) {
      g.shadowColor = pal.lineGlow;
      g.shadowBlur = 8;
    }

    // Outer pitch rectangle + halfway line
    g.beginPath();
    g.moveTo(-pw, -ph);
    g.lineTo(pw, -ph);
    g.moveTo(-pw, ph);
    g.lineTo(pw, ph);
    g.moveTo(-pw, -ph);
    g.lineTo(-pw, -gh);
    g.moveTo(-pw, gh);
    g.lineTo(-pw, ph);
    g.moveTo(pw, -ph);
    g.lineTo(pw, -gh);
    g.moveTo(pw, gh);
    g.lineTo(pw, ph);
    g.moveTo(0, -ph);
    g.lineTo(0, ph);
    g.stroke();

    // Primary center circle
    g.beginPath();
    g.arc(0, 0, ccr, 0, Math.PI * 2);
    g.stroke();

    // Holographic Cyber-HUD Center Circle Ring & Glowing "HA" Monogram
    if (pal.isCyberNight) {
      g.save();
      g.shadowColor = '#22d3ee';
      g.shadowBlur = 12;

      // Outer broken segmented holographic arcs
      g.strokeStyle = 'rgba(103, 232, 249, 0.52)';
      g.lineWidth = 1.6;
      const outerHudR = ccr + 10;
      for (let i = 0; i < 4; i++) {
        const baseA = i * (Math.PI / 2) + 0.24;
        g.beginPath();
        g.arc(0, 0, outerHudR, baseA, baseA + Math.PI / 2 - 0.48);
        g.stroke();
      }

      // 4 cardinal tech ticks (N, S, E, W)
      g.strokeStyle = 'rgba(165, 243, 252, 0.85)';
      g.lineWidth = 2.2;
      for (let i = 0; i < 4; i++) {
        const a = i * (Math.PI / 2);
        g.beginPath();
        g.moveTo(Math.cos(a) * (ccr - 5), Math.sin(a) * (ccr - 5));
        g.lineTo(Math.cos(a) * (ccr + 14), Math.sin(a) * (ccr + 14));
        g.stroke();
      }

      // Inner glowing ring & crisp "HA" emblem
      g.strokeStyle = 'rgba(103, 232, 249, 0.42)';
      g.lineWidth = 2.2;
      g.beginPath();
      g.arc(0, 0, ccr * 0.62, 0, Math.PI * 2);
      g.stroke();

      g.font = `900 ${Math.round(ccr * 0.46)}px Inter, system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = 'rgba(165, 243, 252, 0.22)';
      g.fillText('HA', 0, 2);
      g.restore();
    } else {
      g.save();
      g.globalAlpha = 0.11;
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, 0, ccr * 0.62, 0, Math.PI * 2);
      g.stroke();
      g.font = `900 ${Math.round(ccr * 0.44)}px Inter, system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#ffffff';
      g.fillText('HA', 0, 2);
      g.restore();
    }

    // Subtle goal lines between posts
    g.save();
    g.globalAlpha = 0.55;
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(-pw, -gh);
    g.lineTo(-pw, gh);
    g.moveTo(pw, -gh);
    g.lineTo(pw, gh);
    g.stroke();
    g.restore();

    // Glowing center spot
    g.fillStyle = pal.isCyberNight ? '#bae6fd' : pal.lineColor;
    g.beginPath();
    g.arc(0, 0, 4.8, 0, Math.PI * 2);
    g.fill();

    // 18-yard boxes, 6-yard boxes, penalty spots, D-arcs & 4 corner arcs
    g.save();
    g.globalAlpha = 0.84;
    g.lineWidth = 2.4;
    g.strokeRect(-pw, -penH, penW, penH * 2);
    g.strokeRect(pw - penW, -penH, penW, penH * 2);

    const sixW = Math.round(penW * 0.38);
    const sixH = Math.round(gh * 1.15);
    g.strokeRect(-pw, -sixH, sixW, sixH * 2);
    g.strokeRect(pw - sixW, -sixH, sixW, sixH * 2);

    const penSpotDist = Math.round(penW * 0.72);
    g.fillStyle = pal.isCyberNight ? '#bae6fd' : pal.lineColor;
    g.beginPath();
    g.arc(-pw + penSpotDist, 0, 3.6, 0, Math.PI * 2);
    g.arc(pw - penSpotDist, 0, 3.6, 0, Math.PI * 2);
    g.fill();

    const dRadius = Math.round(ccr * 0.65);
    const dOffset = penW - penSpotDist;
    if (dRadius > dOffset + 4) {
      const arcAng = Math.acos(dOffset / dRadius);
      g.beginPath();
      g.arc(-pw + penSpotDist, 0, dRadius, -arcAng, arcAng);
      g.stroke();
      g.beginPath();
      g.arc(pw - penSpotDist, 0, dRadius, Math.PI - arcAng, Math.PI + arcAng);
      g.stroke();
    }

    const cornerArcR = 16;
    g.beginPath();
    g.arc(-pw, -ph, cornerArcR, 0, Math.PI * 0.5);
    g.stroke();
    g.beginPath();
    g.arc(pw, -ph, cornerArcR, Math.PI * 0.5, Math.PI);
    g.stroke();
    g.beginPath();
    g.arc(pw, ph, cornerArcR, Math.PI, Math.PI * 1.5);
    g.stroke();
    g.beginPath();
    g.arc(-pw, ph, cornerArcR, Math.PI * 1.5, Math.PI * 2);
    g.stroke();

    g.restore();
    g.restore();

    this.canvas = c;
  }
}

/* ============================================================================
 * 3) DOT-MATRIX GLOWING DIGITAL LED SCOREBOARDS (Top 3 + Bottom 5)
 * ============================================================================ */

function drawLedDotMatrixAccent(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.save();
  ctx.fillStyle = color;
  for (let gx = x + 4; gx < x + w - 3; gx += 4.5) {
    for (let gy = y + 3.5; gy < y + h - 2.5; gy += 4.5) {
      ctx.fillRect(gx, gy, 1.8, 1.8);
    }
  }
  ctx.restore();
}

export function drawLiveLedScoreboards(
  ctx: CanvasRenderingContext2D,
  stadium: StadiumSpec,
  opts: {
    redLabel: string;
    blueLabel: string;
    redColor: string;
    blueColor: string;
    redScore?: number;
    blueScore?: number;
    timeRemainingSec?: number;
    isOvertime?: boolean;
    isMenuPreview?: boolean;
    goalBannerText?: string | null;
    goalTeamColor?: string | null;
    nowMs?: number;
  }
): void {
  const { pitchHalfWidth: pw, outerHalfHeight: oh } = stadium;
  const boardH = 22;
  const topY = -oh - boardH - 16;
  const botY = oh + 16;

  const panelCount = 3;
  const totalSpan = pw * 1.86;
  const gap = 14;
  const panelW = (totalSpan - gap * (panelCount - 1)) / panelCount;
  const startX = -totalSpan / 2;

  const formatTime = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  };

  const goalFlashOn = Boolean(opts.goalBannerText);
  const pulse = goalFlashOn ? 0.55 + 0.45 * Math.sin((opts.nowMs ?? 0) * 0.018) : 0;

  for (let i = 0; i < panelCount; i++) {
    const px = startX + i * (panelW + gap);
    const cx = px + panelW / 2;
    const cy = topY + boardH / 2;

    ctx.save();
    // Recessed metallic cyber LED frame
    ctx.fillStyle = '#071122';
    ctx.strokeStyle = goalFlashOn
      ? opts.goalTeamColor || '#facc15'
      : 'rgba(56, 189, 248, 0.58)';
    ctx.lineWidth = goalFlashOn ? 2.0 : 1.5;
    if (goalFlashOn) {
      ctx.shadowColor = opts.goalTeamColor || '#facc15';
      ctx.shadowBlur = 12 + pulse * 10;
    } else {
      ctx.shadowColor = 'rgba(56, 189, 248, 0.32)';
      ctx.shadowBlur = 8;
    }
    ctx.beginPath();
    ctx.roundRect(px, topY, panelW, boardH, 4);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Blue dot-matrix flank LEDs (matches the reference stadium boards!)
    const matrixW = Math.min(44, panelW * 0.22);
    const dotCol = goalFlashOn
      ? `${opts.goalTeamColor || '#facc15'}88`
      : 'rgba(56, 189, 248, 0.42)';
    drawLedDotMatrixAccent(ctx, px + 6, topY + 2, matrixW, boardH - 4, dotCol);
    drawLedDotMatrixAccent(ctx, px + panelW - matrixW - 6, topY + 2, matrixW, boardH - 4, dotCol);

    if (goalFlashOn) {
      ctx.fillStyle = `${opts.goalTeamColor || '#facc15'}${pulse > 0.72 ? '36' : '1c'}`;
      ctx.beginPath();
      ctx.roundRect(px + 1, topY + 1, panelW - 2, boardH - 2, 3);
      ctx.fill();
    }

    // Crisp side accent bars
    ctx.fillStyle = goalFlashOn ? opts.goalTeamColor || '#facc15' : '#38bdf8';
    ctx.fillRect(px + 2, topY + 2, 3, boardH - 4);
    ctx.fillRect(px + panelW - 5, topY + 2, 3, boardH - 4);

    if (goalFlashOn && opts.goalBannerText) {
      ctx.font = '900 10.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef9c3';
      ctx.fillText(opts.goalBannerText, cx, cy + 0.5);
    } else if (opts.isMenuPreview) {
      ctx.font = '900 10.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = i === 1 ? '#facc15' : '#e2e8f0';
      ctx.fillText(i === 1 ? 'HAXARENA' : 'GECE ARENASI', cx, cy + 0.5);
    } else {
      const rName = opts.redLabel.slice(0, 10).toUpperCase();
      const bName = opts.blueLabel.slice(0, 10).toUpperCase();
      const scoreText = `${opts.redScore ?? 0} : ${opts.blueScore ?? 0}`;
      const timeText = opts.isOvertime ? 'AG' : formatTime(opts.timeRemainingSec ?? 0);

      ctx.font = '800 9px Inter, system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(rName, cx - 32, cy + 0.5);

      ctx.fillStyle = '#0d1b33';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(cx - 26, topY + 3, 52, boardH - 6, 3);
      ctx.fill();
      ctx.stroke();

      ctx.font = '900 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#facc15';
      ctx.fillText(scoreText, cx, cy + 0.5);

      ctx.font = '800 9px Inter, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(bName, cx + 32, cy + 0.5);

      ctx.font = '800 8.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = opts.isOvertime ? '#facc15' : '#34d399';
      ctx.fillText(timeText, px + panelW - 10, cy + 0.5);
    }
    ctx.restore();
  }

  // Bottom 5 segmented dot-matrix LED sponsor boards!
  const botLabels = ['HAXARENA', 'ESPOR ARENASI', 'HAXARENA', 'REKABETÇİ LİG', 'HAXARENA'];
  const botGap = 10;
  const botTotalW = pw * 1.84;
  const botPanelW = (botTotalW - botGap * (botLabels.length - 1)) / botLabels.length;
  const botStartX = -botTotalW / 2;
  const botBoardH = 16;

  for (let i = 0; i < botLabels.length; i++) {
    const bx = botStartX + i * (botPanelW + botGap);
    ctx.save();
    ctx.fillStyle = '#071122';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.52)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, botY, botPanelW, botBoardH, 3);
    ctx.fill();
    ctx.stroke();

    drawLedDotMatrixAccent(ctx, bx + 4, botY + 2, 18, botBoardH - 4, 'rgba(56, 189, 248, 0.35)');
    drawLedDotMatrixAccent(
      ctx,
      bx + botPanelW - 22,
      botY + 2,
      18,
      botBoardH - 4,
      'rgba(56, 189, 248, 0.35)'
    );

    ctx.font = '800 8px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#e2e8f0';
    ctx.fillText(botLabels[i], bx + botPanelW / 2, botY + botBoardH / 2 + 0.5);
    ctx.restore();
  }
}

/* ============================================================================
 * 4) ANIMATED CROWD CAMERA FLASHES & CORNER BEACONS / FLAGS
 * ============================================================================ */

export function drawAnimatedCrowdFlashes(
  ctx: CanvasRenderingContext2D,
  flashes: StadiumFlashSpot[],
  nowMs: number,
  excitedBoost = false
): void {
  if (flashes.length === 0) return;
  const threshold = excitedBoost ? 0.72 : 0.92;

  ctx.save();
  for (const f of flashes) {
    const wave = Math.sin(nowMs * f.speed + f.phase);
    if (wave <= threshold) continue;
    const intensity = (wave - threshold) / (1 - threshold);
    const radius = 2.4 + intensity * (excitedBoost ? 7 : 4.6);

    ctx.globalAlpha = intensity * (excitedBoost ? 0.96 : 0.78);
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(f.x, f.y, radius * 0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = f.color;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(f.x - radius, f.y);
    ctx.lineTo(f.x + radius, f.y);
    ctx.moveTo(f.x, f.y - radius);
    ctx.lineTo(f.x, f.y + radius);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCornerFlags(
  ctx: CanvasRenderingContext2D,
  pw: number,
  ph: number,
  nowMs: number,
  redColor = '#ef4444',
  blueColor = '#3b82f6',
  theme: StadiumThemeId = 'street_cage'
): void {
  const isCyber = THEME_PALETTES[theme].isCyberNight;
  const corners: Array<{ x: number; y: number; dx: number; dy: number; col: string; phase: number }> = [
    { x: -pw, y: -ph, dx: -1, dy: -1, col: isCyber ? '#fb923c' : redColor, phase: 0 },
    { x: pw, y: -ph, dx: 1, dy: -1, col: isCyber ? '#38bdf8' : blueColor, phase: 1.4 },
    { x: pw, y: ph, dx: 1, dy: 1, col: isCyber ? '#38bdf8' : blueColor, phase: 2.7 },
    { x: -pw, y: ph, dx: -1, dy: 1, col: isCyber ? '#fb923c' : redColor, phase: 4.1 },
  ];

  for (const c of corners) {
    ctx.save();
    if (isCyber) {
      // Sleek pulsing holographic corner light pin matching cyber stadium corners
      const pulse = 0.65 + 0.35 * Math.sin(nowMs * 0.005 + c.phase);
      const glow = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, 11);
      glow.addColorStop(0, `rgba(224, 242, 254, ${(0.85 * pulse).toFixed(2)})`);
      glow.addColorStop(0.5, `${c.col}66`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = c.col;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      const flutter = Math.sin(nowMs * 0.0065 + c.phase) * 2.2;
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + c.dx * 4 + 2, c.y + c.dy * 4 + 3);
      ctx.stroke();

      const tipX = c.x + c.dx * 11 + flutter * 0.4;
      const tipY = c.y + c.dy * 3 + flutter;
      ctx.fillStyle = c.col;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(c.x + c.dx * 3, c.y + c.dy * 9);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ============================================================================
 * 5) HOLOGRAPHIC 3D GOAL NETS (with Live Ripple!) & GLOWING GOALPOSTS
 * ============================================================================ */

export function draw3DGoalNet(
  ctx: CanvasRenderingContext2D,
  xLine: number,
  gh: number,
  gd: number,
  side: 'LEFT' | 'RIGHT',
  flashAlpha: number,
  teamColor: string,
  nowMs = 0,
  theme: StadiumThemeId = 'street_cage'
): void {
  const isCyber = THEME_PALETTES[theme].isCyberNight;
  const dir = side === 'LEFT' ? -1 : 1;
  const rippleAmp = flashAlpha > 0.02 ? flashAlpha * 4.5 : 0;
  const backBulge = rippleAmp > 0 ? dir * Math.sin(nowMs * 0.032) * rippleAmp : 0;
  const backX = xLine + dir * gd + backBulge;
  const r = 13;

  ctx.save();

  // 1. Soft 2.5D ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.moveTo(xLine + 3, -gh + 4);
  ctx.lineTo(backX - dir * r + 3, -gh + 4);
  ctx.quadraticCurveTo(backX + 3, -gh + 4, backX + 3, -gh + r + 4);
  ctx.lineTo(backX + 3, gh - r + 4);
  ctx.quadraticCurveTo(backX + 3, gh + 4, backX - dir * r + 3, gh + 4);
  ctx.lineTo(xLine + 3, gh + 4);
  ctx.closePath();
  ctx.fill();

  // 2. Goal net path
  ctx.beginPath();
  ctx.moveTo(xLine, -gh);
  ctx.lineTo(backX - dir * r, -gh);
  ctx.quadraticCurveTo(backX, -gh, backX, -gh + r);
  ctx.lineTo(backX, gh - r);
  ctx.quadraticCurveTo(backX, gh, backX - dir * r, gh);
  ctx.lineTo(xLine, gh);
  ctx.closePath();

  ctx.fillStyle = isCyber ? 'rgba(8, 28, 42, 0.42)' : 'rgba(12, 18, 28, 0.32)';
  ctx.fill();

  const glowGrad = ctx.createLinearGradient(xLine, 0, backX, 0);
  glowGrad.addColorStop(0, isCyber ? 'rgba(56, 189, 248, 0.16)' : 'rgba(255,255,255,0.03)');
  glowGrad.addColorStop(1, isCyber ? 'rgba(34, 211, 238, 0.08)' : `${teamColor}26`);
  ctx.fillStyle = glowGrad;
  ctx.fill();

  // 3. Clipped crisp luminous 3D-perspective mesh netting
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = isCyber ? 'rgba(165, 243, 252, 0.36)' : 'rgba(226, 238, 245, 0.24)';
  ctx.lineWidth = 1;
  const step = 10;
  const minX = Math.min(xLine, backX);
  const maxX = Math.max(xLine, backX);
  for (let gx = minX; gx <= maxX; gx += step) {
    ctx.beginPath();
    ctx.moveTo(gx, -gh);
    ctx.lineTo(gx, gh);
    ctx.stroke();
  }
  for (let gy = -gh; gy <= gh; gy += step) {
    const waveY = rippleAmp > 0 ? Math.sin(nowMs * 0.03 + gy * 0.12) * rippleAmp * 0.65 : 0;
    ctx.beginPath();
    ctx.moveTo(xLine, gy);
    ctx.quadraticCurveTo((xLine + backX) * 0.5, gy + waveY, backX, gy * 0.94 + waveY * 0.6);
    ctx.stroke();
  }

  if (flashAlpha > 0.01) {
    ctx.fillStyle = `rgba(255, 250, 210, ${flashAlpha * 0.55})`;
    ctx.fillRect(minX, -gh, maxX - minX, gh * 2);
  }
  ctx.restore();

  // 4. Outer Luminous Cyan/Metallic Goal Bar
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(xLine, -gh);
  ctx.lineTo(backX - dir * r, -gh);
  ctx.quadraticCurveTo(backX, -gh, backX, -gh + r);
  ctx.lineTo(backX, gh - r);
  ctx.quadraticCurveTo(backX, gh, backX - dir * r, gh);
  ctx.lineTo(xLine, gh);

  if (isCyber) {
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ecfeff';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#090e17';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#d8e3ec';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  ctx.restore();
}

export function drawArtworkOverlayLed(
  ctx: CanvasRenderingContext2D,
  stadium: StadiumSpec,
  theme: StadiumThemeId,
  opts: {
    redLabel: string;
    blueLabel: string;
    redColor: string;
    blueColor: string;
    redScore: number;
    blueScore: number;
    timeRemainingSec: number;
    isOvertime: boolean;
    goalBannerText?: string | null;
    goalTeamColor?: string | null;
    nowMs: number;
  }
): void {
  const art = ARTWORK_MAP_SPECS[theme];
  const { pitchHalfHeight: ph } = stadium;
  // Sits cleanly over the top-center HAXARENA plate on the artwork without hiding any scenery!
  const panelW = 248;
  const panelH = 22;
  const px = -panelW / 2;
  const py = -ph - Math.round(ph * 0.215);
  const cy = py + panelH / 2;

  const formatTime = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  };

  const goalFlashOn = Boolean(opts.goalBannerText);
  const pulse = goalFlashOn ? 0.55 + 0.45 * Math.sin(opts.nowMs * 0.018) : 0;

  ctx.save();
  // Soft red & blue neon underglow spilling onto the stadium edge below the scoreboard
  const leftGlow = ctx.createRadialGradient(px + panelW * 0.22, cy + 4, 4, px + panelW * 0.22, cy + 4, 78);
  leftGlow.addColorStop(0, 'rgba(239, 68, 68, 0.32)');
  leftGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = leftGlow;
  ctx.fillRect(px - 20, py - 10, panelW * 0.65, panelH + 34);

  const rightGlow = ctx.createRadialGradient(px + panelW * 0.78, cy + 4, 4, px + panelW * 0.78, cy + 4, 78);
  rightGlow.addColorStop(0, 'rgba(56, 189, 248, 0.32)');
  rightGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = rightGlow;
  ctx.fillRect(px + panelW * 0.35, py - 10, panelW * 0.65 + 20, panelH + 34);

  // Dual-team tinted dark glass scoreboard body
  const bgGrad = ctx.createLinearGradient(px, py, px + panelW, py);
  bgGrad.addColorStop(0, 'rgba(92, 18, 26, 0.92)');
  bgGrad.addColorStop(0.36, 'rgba(13, 20, 34, 0.95)');
  bgGrad.addColorStop(0.64, 'rgba(13, 20, 34, 0.95)');
  bgGrad.addColorStop(1, 'rgba(14, 52, 102, 0.92)');
  ctx.fillStyle = bgGrad;

  const borderGrad = ctx.createLinearGradient(px, py, px + panelW, py);
  borderGrad.addColorStop(0, goalFlashOn ? opts.goalTeamColor || '#facc15' : '#f87171');
  borderGrad.addColorStop(0.45, 'rgba(148, 163, 184, 0.45)');
  borderGrad.addColorStop(0.55, 'rgba(148, 163, 184, 0.45)');
  borderGrad.addColorStop(1, goalFlashOn ? opts.goalTeamColor || '#facc15' : '#38bdf8');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = goalFlashOn ? 2.2 : 1.5;
  if (goalFlashOn) {
    ctx.shadowColor = opts.goalTeamColor || '#facc15';
    ctx.shadowBlur = 12 + pulse * 8;
  }
  ctx.beginPath();
  ctx.roundRect(px, py, panelW, panelH, 5);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Bright neon side caps
  ctx.fillStyle = goalFlashOn ? opts.goalTeamColor || '#facc15' : '#ef4444';
  ctx.fillRect(px + 2, py + 2, 3.5, panelH - 4);
  ctx.fillStyle = goalFlashOn ? opts.goalTeamColor || '#facc15' : '#38bdf8';
  ctx.fillRect(px + panelW - 5.5, py + 2, 3.5, panelH - 4);

  if (goalFlashOn && opts.goalBannerText) {
    ctx.font = '900 10.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef9c3';
    ctx.fillText(opts.goalBannerText, 0, cy + 0.5);
  } else {
    const rName = opts.redLabel.slice(0, 9).toUpperCase();
    const bName = opts.blueLabel.slice(0, 9).toUpperCase();
    const scoreText = `${opts.redScore} : ${opts.blueScore}`;
    const timeText = opts.isOvertime ? 'AG' : formatTime(opts.timeRemainingSec);

    ctx.font = '800 9px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(rName, -30, cy + 0.5);

    ctx.fillStyle = '#0f1c33';
    ctx.beginPath();
    ctx.roundRect(-24, py + 3, 48, panelH - 6, 3);
    ctx.fill();
    ctx.font = '900 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.fillText(scoreText, 0, cy + 0.5);

    ctx.font = '800 9px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(bName, 30, cy + 0.5);

    ctx.font = '800 8.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = opts.isOvertime ? '#facc15' : '#34d399';
    ctx.fillText(timeText, px + panelW - 9, cy + 0.5);
  }
  ctx.restore();
}

export function drawArtworkGoalFlash(
  ctx: CanvasRenderingContext2D,
  xLine: number,
  gh: number,
  gd: number,
  side: 'LEFT' | 'RIGHT',
  flashAlpha: number,
  theme: StadiumThemeId
): void {
  if (flashAlpha <= 0.01) return;
  const dir = side === 'LEFT' ? -1 : 1;
  const backX = xLine + dir * gd;
  const minX = Math.min(xLine, backX);
  const art = ARTWORK_MAP_SPECS[theme];

  ctx.save();
  ctx.globalAlpha = flashAlpha;
  ctx.fillStyle = art?.goalFlashTint || 'rgba(255, 250, 210, 0.55)';
  ctx.beginPath();
  ctx.roundRect(minX, -gh, gd, gh * 2, 8);
  ctx.fill();
  ctx.restore();
}

export function drawStadiumAtmosphereOverlay(
  ctx: CanvasRenderingContext2D,
  stadium: StadiumSpec,
  theme: StadiumThemeId,
  nowMs: number
): void {
  const { pitchHalfWidth: pw, pitchHalfHeight: ph, outerHalfWidth: ow, outerHalfHeight: oh } = stadium;
  const shimmer = 0.92 + 0.08 * Math.sin(nowMs * 0.0018);

  ctx.save();

  // 1. Vibrant center-pitch stadium floodlight pool (brings turf colors & texture to life!)
  ctx.globalCompositeOperation = 'screen';
  const centerGlow = ctx.createRadialGradient(0, 0, ph * 0.12, 0, 0, pw * 0.95);
  if (theme === 'atlantis_ruins') {
    centerGlow.addColorStop(0, 'rgba(165, 243, 252, 0.11)');
    centerGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  } else {
    centerGlow.addColorStop(0, 'rgba(235, 255, 225, 0.11)');
    centerGlow.addColorStop(0.55, 'rgba(200, 240, 215, 0.04)');
    centerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  }
  ctx.fillStyle = centerGlow;
  ctx.fillRect(-ow - 120, -oh - 120, (ow + 120) * 2, (oh + 120) * 2);

  // 2. 4 Corner Volumetric Stadium Floodlight Beams shining diagonally across the arena
  const cornerBeams: Array<{ x: number; y: number; tx: number; ty: number }> = [
    { x: -ow - 55, y: -oh - 48, tx: -pw * 0.32, ty: -ph * 0.25 },
    { x: ow + 55, y: -oh - 48, tx: pw * 0.32, ty: -ph * 0.25 },
    { x: -ow - 55, y: oh + 48, tx: -pw * 0.32, ty: ph * 0.25 },
    { x: ow + 55, y: oh + 48, tx: pw * 0.32, ty: ph * 0.25 },
  ];

  for (const b of cornerBeams) {
    // Bright floodlight source flare at the corner tower
    const flare = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, 145);
    flare.addColorStop(0, `rgba(230, 244, 255, ${0.34 * shimmer})`);
    flare.addColorStop(0.35, `rgba(195, 228, 255, ${0.14 * shimmer})`);
    flare.addColorStop(1, 'rgba(195, 228, 255, 0)');
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 145, 0, Math.PI * 2);
    ctx.fill();

    // Soft diagonal volumetric light cone
    const angle = Math.atan2(b.ty - b.y, b.tx - b.x);
    const len = Math.hypot(b.tx - b.x, b.ty - b.y) * 1.35;
    const spread = 0.28;
    const coneGrad = ctx.createLinearGradient(b.x, b.y, b.x + Math.cos(angle) * len, b.y + Math.sin(angle) * len);
    coneGrad.addColorStop(0, `rgba(225, 242, 255, ${0.16 * shimmer})`);
    coneGrad.addColorStop(0.5, `rgba(205, 232, 255, ${0.05 * shimmer})`);
    coneGrad.addColorStop(1, 'rgba(205, 232, 255, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x + Math.cos(angle - spread) * len, b.y + Math.sin(angle - spread) * len);
    ctx.lineTo(b.x + Math.cos(angle + spread) * len, b.y + Math.sin(angle + spread) * len);
    ctx.closePath();
    ctx.fill();
  }

  // 3. 4 Glowing Pitch Corner Light Markers (Warm Orange Left, Electric Cyan Right)
  const cornerNodes = [
    { x: -pw, y: -ph, color: 'rgba(255, 128, 56, 0.72)', core: '#fff3e0' },
    { x: -pw, y: ph, color: 'rgba(255, 128, 56, 0.72)', core: '#fff3e0' },
    { x: pw, y: -ph, color: 'rgba(56, 189, 248, 0.75)', core: '#e0f2fe' },
    { x: pw, y: ph, color: 'rgba(56, 189, 248, 0.75)', core: '#e0f2fe' },
  ];
  for (const cn of cornerNodes) {
    const cg = ctx.createRadialGradient(cn.x, cn.y, 0.5, cn.x, cn.y, 16);
    cg.addColorStop(0, cn.color);
    cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cn.x, cn.y, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = cn.core;
    ctx.beginPath();
    ctx.arc(cn.x, cn.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Subtle 3D Stadium Roof / Bowl Depth Vignette around outer stadium perimeter
  ctx.globalCompositeOperation = 'source-over';
  const bowlDepth = ctx.createRadialGradient(
    0,
    0,
    Math.min(pw, ph) * 0.85,
    0,
    0,
    Math.max(ow, oh) * 1.48
  );
  bowlDepth.addColorStop(0, 'rgba(0, 0, 0, 0)');
  bowlDepth.addColorStop(0.72, 'rgba(2, 6, 14, 0.08)');
  bowlDepth.addColorStop(1, 'rgba(2, 6, 14, 0.42)');
  ctx.fillStyle = bowlDepth;
  ctx.fillRect(-ow - 160, -oh - 160, (ow + 160) * 2, (oh + 160) * 2);

  ctx.restore();
}

export function draw3DGoalPosts(
  ctx: CanvasRenderingContext2D,
  pw: number,
  gh: number,
  _redColor = '#ff7838',
  _blueColor = '#38bdf8',
  _theme: StadiumThemeId = 'street_cage'
): void {
  const postR = PHYSICS.POST_RADIUS;
  const posts: Array<{ x: number; y: number; fill: string; halo: string; core: string }> = [
    { x: -pw, y: -gh, fill: '#ff7838', halo: 'rgba(255, 108, 36, 0.72)', core: '#fff7ed' },
    { x: -pw, y: gh, fill: '#ff7838', halo: 'rgba(255, 108, 36, 0.72)', core: '#fff7ed' },
    { x: pw, y: -gh, fill: '#38bdf8', halo: 'rgba(56, 189, 248, 0.78)', core: '#f0f9ff' },
    { x: pw, y: gh, fill: '#38bdf8', halo: 'rgba(56, 189, 248, 0.78)', core: '#f0f9ff' },
  ];

  for (const post of posts) {
    ctx.save();
    // 3D directional ground cast shadow from the vertical stadium goalpost
    const postShadow = ctx.createRadialGradient(
      post.x + 2.6,
      post.y + 4.4,
      postR * 0.15,
      post.x + 2.6,
      post.y + 4.4,
      postR * 1.35
    );
    postShadow.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
    postShadow.addColorStop(0.7, 'rgba(0, 0, 0, 0.22)');
    postShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = postShadow;
    ctx.beginPath();
    ctx.ellipse(post.x + 2.6, post.y + 4.4, postR * 1.3, postR * 1.0, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3D cylindrical steel stanchion base rising slightly above the grass
    const baseGrad = ctx.createLinearGradient(post.x - postR, post.y, post.x + postR, post.y);
    baseGrad.addColorStop(0, '#1e293b');
    baseGrad.addColorStop(0.42, '#94a3b8');
    baseGrad.addColorStop(0.78, '#334155');
    baseGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.arc(post.x, post.y + 2.4, postR * 0.96, 0, Math.PI * 2);
    ctx.fill();

    // Soft glowing neon light halo around each goalpost top cap
    const haloGrad = ctx.createRadialGradient(post.x, post.y - 0.6, postR * 0.4, post.x, post.y - 0.6, postR * 2.9);
    haloGrad.addColorStop(0, post.halo);
    haloGrad.addColorStop(0.5, post.halo.replace(/0\.\d+\)/, '0.24)'));
    haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(post.x, post.y - 0.6, postR * 2.9, 0, Math.PI * 2);
    ctx.fill();

    // Crisp elevated glowing 3D orb cap
    const grad = ctx.createRadialGradient(
      post.x - postR * 0.28,
      post.y - 0.6 - postR * 0.28,
      postR * 0.08,
      post.x,
      post.y - 0.6,
      postR
    );
    grad.addColorStop(0, post.core);
    grad.addColorStop(0.55, post.fill);
    grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(post.x, post.y - 0.6, postR, 0, Math.PI * 2);
    ctx.fill();

    const borderW = 1.4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.lineWidth = borderW;
    ctx.beginPath();
    ctx.arc(post.x, post.y - 0.6, postR - borderW * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/* ============================================================================
 * 6) 2.5D HAXARENA PLAYER DISC (Our signature discs + Club striped jersey)
 * ============================================================================ */

export function drawPlayerNickname(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  isLocal: boolean,
  radius: number = PHYSICS.PLAYER_RADIUS
): void {
  ctx.save();
  ctx.font = '500 10.5px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 2.5;
  ctx.shadowOffsetY = 1;
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.strokeText(label, x, y + radius + 6);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = isLocal ? '#fef9c3' : 'rgba(255, 255, 255, 0.95)';
  ctx.fillText(label, x, y + radius + 6);
  ctx.restore();
}

export function shadeHexColor(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return hex;
  let r = (num >> 16) & 255;
  let g = (num >> 8) & 255;
  let b = num & 255;
  if (amount >= 0) {
    r = Math.round(r + (255 - r) * amount);
    g = Math.round(g + (255 - g) * amount);
    b = Math.round(b + (255 - b) * amount);
  } else {
    const f = 1 + amount;
    r = Math.round(r * f);
    g = Math.round(g * f);
    b = Math.round(b * f);
  }
  const toHex = (v: number) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function draw25DPlayerDisc(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    radius?: number;
    primaryColor: string;
    secondaryColor?: string | null;
    isClubJersey?: boolean;
    jerseyNumber: number;
    label: string;
    drawLabel?: boolean;
    isLocal: boolean;
    kickActive: boolean;
    kickFlash: boolean;
    championStreak: number;
    now: number;
  }
): void {
  const r = opts.radius ?? PHYSICS.PLAYER_RADIUS;
  const { x, y } = opts;

  ctx.save();

  // 1. Clean 3D Directional Ground Shadow beneath the perfectly round metallic medallion
  const ambientShadow = ctx.createRadialGradient(
    x + 1.4,
    y + 2.8,
    r * 0.25,
    x + 1.4,
    y + 2.8,
    r * 1.18
  );
  ambientShadow.addColorStop(0, 'rgba(0, 0, 0, 0.46)');
  ambientShadow.addColorStop(0.65, 'rgba(0, 0, 0, 0.24)');
  ambientShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = ambientShadow;
  ctx.beginPath();
  ctx.ellipse(x + 1.4, y + 2.8, r * 1.16, r * 0.98, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Perfectly Centered Clean Local-Player Circle Ring
  if (opts.isLocal) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(x, y, r + 4.8, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Blazing Champion Aura (streak >= 2)
  if (opts.championStreak >= 2) {
    drawChampionDiscAura(ctx, x, y, r, opts.championStreak, opts.now);
  }

  // 3.5 Subtle 1.0px 3D Metallic Under-Lip (keeps silhouette 100% crisp & round, never egg-shaped!)
  const isKicking = opts.kickActive || opts.kickFlash;
  if (!isKicking) {
    ctx.fillStyle = 'rgba(24, 24, 28, 0.65)';
    ctx.beginPath();
    ctx.arc(x, y + 1.0, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Detailed Machined Brushed-Titanium / Champagne-Chrome Outer Bezel (Anisotropic Conic Sheen!)
  ctx.save();
  if (isKicking) {
    ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
    ctx.shadowBlur = 9;
  }

  // Base metallic disk with conic brushed-metal light bands (matches high-detail machined chrome!)
  if (isKicking) {
    const kickGrad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    kickGrad.addColorStop(0, '#ffffff');
    kickGrad.addColorStop(0.5, '#f1f5f9');
    kickGrad.addColorStop(1, '#ffffff');
    ctx.fillStyle = kickGrad;
  } else if (typeof ctx.createConicGradient === 'function') {
    const conic = ctx.createConicGradient(-Math.PI * 0.75, x, y);
    conic.addColorStop(0.0, '#fffef8');
    conic.addColorStop(0.11, '#ece8d8');
    conic.addColorStop(0.24, '#aba697');
    conic.addColorStop(0.36, '#8b8679');
    conic.addColorStop(0.49, '#dcd8c8');
    conic.addColorStop(0.61, '#f7f4e8');
    conic.addColorStop(0.74, '#a6a193');
    conic.addColorStop(0.86, '#908b7e');
    conic.addColorStop(0.94, '#e4e0d0');
    conic.addColorStop(1.0, '#fffef8');
    ctx.fillStyle = conic;
  } else {
    const fallbackGrad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    fallbackGrad.addColorStop(0, '#fffef8');
    fallbackGrad.addColorStop(0.4, '#c4bfb0');
    fallbackGrad.addColorStop(0.7, '#8d887b');
    fallbackGrad.addColorStop(1, '#eae6d8');
    ctx.fillStyle = fallbackGrad;
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  // Gentle top-down metallic lighting (keeps bottom-left bright & fully visible!)
  ctx.shadowBlur = 0;
  if (!isKicking) {
    const bevelLight = ctx.createLinearGradient(x, y - r, x, y + r);
    bevelLight.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
    bevelLight.addColorStop(0.4, 'rgba(255, 255, 255, 0.04)');
    bevelLight.addColorStop(0.8, 'rgba(0, 0, 0, 0.06)');
    bevelLight.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
    ctx.fillStyle = bevelLight;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer crisp metallic dark rim seam
  ctx.strokeStyle = isKicking ? '#ffffff' : 'rgba(18, 22, 28, 0.58)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(x, y, r - 0.4, 0, Math.PI * 2);
  ctx.stroke();

  // Seamless 360° polished metallic bevel rings (ZERO abrupt broken arc ends!)
  if (!isKicking) {
    const rimSheen = ctx.createLinearGradient(x, y - r, x, y + r);
    rimSheen.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
    rimSheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.16)');
    rimSheen.addColorStop(1, 'rgba(255, 255, 255, 0.28)');
    ctx.strokeStyle = rimSheen;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.arc(x, y, r - 1.15, 0, Math.PI * 2);
    ctx.stroke();

    // Fine concentric turned-metal groove line mid-bezel (continuous 360°)
    ctx.strokeStyle = 'rgba(35, 32, 26, 0.26)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.87, 0, Math.PI * 2);
    ctx.stroke();

    const innerRidgeSheen = ctx.createLinearGradient(x, y - r, x, y + r);
    innerRidgeSheen.addColorStop(0, 'rgba(255, 253, 244, 0.42)');
    innerRidgeSheen.addColorStop(1, 'rgba(255, 253, 244, 0.14)');
    ctx.strokeStyle = innerRidgeSheen;
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.84, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 5. Stepped Machined Recess Groove + Inner Reflective Chamfer Lip (Double-Ring Detail!)
  const grooveR = r * 0.785;
  const chamferR = r * 0.742;
  const innerR = r * 0.695;

  // Deep dark outer recessed trough
  ctx.fillStyle = isKicking ? '#cbd5e1' : '#1b1414';
  ctx.beginPath();
  ctx.arc(x, y, grooveR, 0, Math.PI * 2);
  ctx.fill();

  // Thin bright inner chamfered metallic lip reflecting a hint of team color!
  const chamferGrad = ctx.createLinearGradient(x - chamferR, y - chamferR, x + chamferR, y + chamferR);
  const tintMid = shadeHexColor(opts.primaryColor, 0.15);
  chamferGrad.addColorStop(0, isKicking ? '#ffffff' : '#f7f3e8');
  chamferGrad.addColorStop(0.4, isKicking ? '#f8fafc' : tintMid);
  chamferGrad.addColorStop(0.75, isKicking ? '#e2e8f0' : '#574a44');
  chamferGrad.addColorStop(1, isKicking ? '#ffffff' : '#c9c2b2');
  ctx.strokeStyle = chamferGrad;
  ctx.lineWidth = Math.max(0.95, r * 0.068);
  ctx.beginPath();
  ctx.arc(x, y, chamferR, 0, Math.PI * 2);
  ctx.stroke();

  // Deep inner contact seam directly framing the enamel core
  ctx.strokeStyle = 'rgba(12, 8, 8, 0.82)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.arc(x, y, innerR + 0.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 6. Rich Jewel / Enamel Inner Core Disc (Bright vivid center -> deep dark crimson/navy rim!)
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, innerR, 0, Math.PI * 2);
  ctx.clip();

  const coreLight = shadeHexColor(opts.primaryColor, 0.22);
  const coreMid = opts.primaryColor;
  const coreDark = shadeHexColor(opts.primaryColor, -0.44);
  const coreDeep = shadeHexColor(opts.primaryColor, -0.64);

  const coreGrad = ctx.createRadialGradient(
    x - innerR * 0.14,
    y - innerR * 0.24,
    innerR * 0.08,
    x,
    y,
    innerR * 1.04
  );
  coreGrad.addColorStop(0, coreLight);
  coreGrad.addColorStop(0.48, coreMid);
  coreGrad.addColorStop(0.84, coreDark);
  coreGrad.addColorStop(1, coreDeep);
  ctx.fillStyle = coreGrad;
  ctx.fillRect(x - innerR, y - innerR, innerR * 2, innerR * 2);

  if (opts.isClubJersey && opts.secondaryColor) {
    const secLight = shadeHexColor(opts.secondaryColor, 0.16);
    const secDark = shadeHexColor(opts.secondaryColor, -0.46);
    const secGrad = ctx.createRadialGradient(
      x - innerR * 0.14,
      y - innerR * 0.24,
      innerR * 0.08,
      x,
      y,
      innerR * 1.04
    );
    secGrad.addColorStop(0, secLight);
    secGrad.addColorStop(0.55, opts.secondaryColor);
    secGrad.addColorStop(1, secDark);
    ctx.fillStyle = secGrad;
    const stripeW = innerR * 0.44;
    ctx.fillRect(x - stripeW * 0.5, y - innerR, stripeW, innerR * 2);
    ctx.fillRect(x - innerR - stripeW * 0.1, y - innerR, stripeW * 0.55, innerR * 2);
    ctx.fillRect(x + innerR - stripeW * 0.45, y - innerR, stripeW * 0.55, innerR * 2);
  }

  // Seamless glossy curved top bevel lip inside the enamel core (smooth gradient fade, no hard arc ends!)
  const lipGrad = ctx.createLinearGradient(x, y - innerR, x, y - innerR * 0.15);
  lipGrad.addColorStop(0, 'rgba(255, 255, 255, 0.44)');
  lipGrad.addColorStop(0.65, 'rgba(255, 255, 255, 0.14)');
  lipGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.strokeStyle = lipGrad;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(x, y + 0.3, innerR - 0.85, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle soft domed specular sheen in the upper half
  const topBloom = ctx.createRadialGradient(
    x,
    y - innerR * 0.42,
    innerR * 0.04,
    x,
    y - innerR * 0.3,
    innerR * 0.72
  );
  topBloom.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
  topBloom.addColorStop(0.55, 'rgba(255, 255, 255, 0.05)');
  topBloom.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topBloom;
  ctx.fillRect(x - innerR, y - innerR, innerR * 2, innerR * 2);

  // Subtle inner edge ambient occlusion shadow so the enamel button feels recessed
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, innerR - 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 7. Inside Disc: Blazing Champion Cup OR Clean Crisp Embossed White Number
  if (opts.championStreak > 0) {
    drawInDiscChampionCup(ctx, x, y, innerR, opts.championStreak, opts.now);
  } else {
    ctx.save();
    ctx.font = '800 10.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 1.8;
    ctx.shadowOffsetY = 1.0;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(opts.jerseyNumber), x, y + 0.5);
    ctx.restore();
  }

  // 8. Optional Nickname Label (disabled in multi-player CanvasRenderer where names render in Pass 1 below all discs!)
  if (opts.drawLabel !== false) {
    drawPlayerNickname(ctx, x, y, opts.label, opts.isLocal, r);
  }

  ctx.restore();
}

/* ============================================================================
 * 7) TRUE 3D ROLLING PENTAGON FOOTBALL
 * ============================================================================ */

const BALL_PATCH_VECTORS: ReadonlyArray<[number, number, number]> = [
  [0, 0, 1],
  [0, 0, -1],
  [0.894, 0, 0.447],
  [-0.894, 0, -0.447],
  [0.276, 0.851, 0.447],
  [-0.724, 0.526, 0.447],
  [-0.724, -0.526, 0.447],
  [0.276, -0.851, 0.447],
  [-0.276, -0.851, -0.447],
  [0.724, -0.526, -0.447],
  [0.724, 0.526, -0.447],
  [-0.276, 0.851, -0.447],
];

export function draw3DRollingBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rollX: number,
  rollY: number,
  _theme: StadiumThemeId,
  altitude = 0
): void {
  const baseR = PHYSICS.BALL_RADIUS;
  const alt = Math.max(0, Math.min(18, altitude));
  const liftScale = 1 + alt * 0.014;
  const r = baseR * liftScale;
  const drawX = x;
  const drawY = y - alt * 0.85;

  ctx.save();

  // 1. Dynamic 3D Ground Shadow anchored on the turf (offsets & softens realistically as ball lifts on shots!)
  const shX = x + 1.8 + alt * 0.52;
  const shY = y + 2.8 + alt * 0.62;
  const shScale = Math.max(0.68, 1 - alt * 0.018);
  const shAlpha = Math.max(0.2, 0.48 - alt * 0.015);
  const ballShadowGrad = ctx.createRadialGradient(
    shX,
    shY,
    baseR * 0.14 * shScale,
    shX,
    shY,
    baseR * 1.18 * shScale
  );
  ballShadowGrad.addColorStop(0, `rgba(0, 0, 0, ${shAlpha.toFixed(3)})`);
  ballShadowGrad.addColorStop(0.66, `rgba(0, 0, 0, ${(shAlpha * 0.52).toFixed(3)})`);
  ballShadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = ballShadowGrad;
  ctx.beginPath();
  ctx.ellipse(shX, shY, baseR * 1.18 * shScale, baseR * 0.94 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Translate to elevated 3D sphere center
  ctx.save();
  ctx.translate(drawX - x, drawY - y);

  // 2. Brushed-Titanium / Machined Chrome Sphere Base
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();

  const metalBase = ctx.createRadialGradient(
    x - r * 0.36,
    y - r * 0.36,
    r * 0.08,
    x,
    y,
    r * 1.08
  );
  metalBase.addColorStop(0, '#ffffff');
  metalBase.addColorStop(0.24, '#e2e8f0');
  metalBase.addColorStop(0.55, '#a8b3c2');
  metalBase.addColorStop(0.84, '#647082');
  metalBase.addColorStop(1, '#3b4452');
  ctx.fillStyle = metalBase;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);

  // Subtle concentric brushed-steel texture sheen
  if (typeof ctx.createConicGradient === 'function') {
    const brushSheen = ctx.createConicGradient(-Math.PI * 0.72, x, y);
    brushSheen.addColorStop(0.0, 'rgba(255, 255, 255, 0.28)');
    brushSheen.addColorStop(0.22, 'rgba(30, 41, 59, 0.10)');
    brushSheen.addColorStop(0.48, 'rgba(255, 255, 255, 0.22)');
    brushSheen.addColorStop(0.75, 'rgba(15, 23, 42, 0.14)');
    brushSheen.addColorStop(1.0, 'rgba(255, 255, 255, 0.28)');
    ctx.fillStyle = brushSheen;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 3. 3D Rolling Dark Gunmetal Armored Pentagon Plates + Warm Bronze/Gold Seam Trim
  const cosY = Math.cos(rollX);
  const sinY = Math.sin(rollX);
  const cosX = Math.cos(rollY);
  const sinX = Math.sin(rollY);
  const patchBaseR = r * 0.35;

  const visiblePlates: Array<{ px: number; py: number; z2: number; tilt: number; fore: number }> = [];
  for (const [vx0, vy0, vz0] of BALL_PATCH_VECTORS) {
    const x1 = vx0 * cosY + vz0 * sinY;
    const z1 = -vx0 * sinY + vz0 * cosY;
    const y2 = vy0 * cosX - z1 * sinX;
    const z2 = vy0 * sinX + z1 * cosX;
    if (z2 <= 0.05) continue;
    visiblePlates.push({
      px: x + x1 * r * 0.88,
      py: y + y2 * r * 0.88,
      z2,
      tilt: Math.atan2(y2, x1),
      fore: Math.max(0.28, z2),
    });
  }

  // Subtle metallic armor seam lines connecting neighboring visible plates
  ctx.strokeStyle = 'rgba(30, 38, 50, 0.45)';
  ctx.lineWidth = 0.65;
  for (let i = 0; i < visiblePlates.length; i++) {
    for (let j = i + 1; j < visiblePlates.length; j++) {
      const d = Math.hypot(
        visiblePlates[i].px - visiblePlates[j].px,
        visiblePlates[i].py - visiblePlates[j].py
      );
      if (d < r * 1.12) {
        ctx.beginPath();
        ctx.moveTo(visiblePlates[i].px, visiblePlates[i].py);
        ctx.lineTo(visiblePlates[j].px, visiblePlates[j].py);
        ctx.stroke();
      }
    }
  }

  // Draw each armored gunmetal pentagon plate with warm-gold micro-trim
  for (const pl of visiblePlates) {
    ctx.save();
    ctx.translate(pl.px, pl.py);
    ctx.rotate(pl.tilt);
    ctx.scale(pl.fore, 1);

    const plateGrad = ctx.createLinearGradient(-patchBaseR, -patchBaseR, patchBaseR, patchBaseR);
    plateGrad.addColorStop(0, '#475060');
    plateGrad.addColorStop(0.45, '#252b36');
    plateGrad.addColorStop(1, '#11151d');

    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
      const sx = Math.cos(a) * patchBaseR;
      const sy = Math.sin(a) * patchBaseR;
      if (k === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fillStyle = plateGrad;
    ctx.fill();

    // Fine warm bronze/gold chamfer edge matching the metallic ball seams
    ctx.strokeStyle = 'rgba(214, 178, 118, 0.72)';
    ctx.lineWidth = 0.55;
    ctx.stroke();
    ctx.restore();
  }

  // 4. Polished Metallic Dome Specular Reflection + Rim Depth
  const sphereGrad = ctx.createRadialGradient(
    x - r * 0.34,
    y - r * 0.36,
    r * 0.06,
    x,
    y,
    r * 1.04
  );
  sphereGrad.addColorStop(0, 'rgba(255, 255, 255, 0.62)');
  sphereGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.14)');
  sphereGrad.addColorStop(0.68, 'rgba(15, 23, 42, 0.08)');
  sphereGrad.addColorStop(1, 'rgba(10, 15, 26, 0.42)');
  ctx.fillStyle = sphereGrad;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();

  // 5. Armored Machined Gunmetal-Chrome Outer Bezel Rim
  const rimGrad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  rimGrad.addColorStop(0, '#f8fafc');
  rimGrad.addColorStop(0.32, '#94a3b8');
  rimGrad.addColorStop(0.68, '#334155');
  rimGrad.addColorStop(1, '#cbd5e1');
  const borderW = 1.45;
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = borderW;
  ctx.beginPath();
  ctx.arc(x, y, r - borderW * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp outer hair-thin dark metallic seam
  ctx.strokeStyle = 'rgba(12, 17, 26, 0.72)';
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.arc(x, y, r - 0.32, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}

/* ============================================================================
 * 8) PRISMATIC FIRE-PLASMA BALL SHOT TRAIL (Orange/Gold + Cyan + Violet Wisps)
 * ============================================================================ */

interface FlameTrailPoint {
  x: number;
  y: number;
  nx: number;
  ny: number;
  energy: number;
  mode: 'power' | 'wind' | 'curve';
  spin: number;
}

interface FlameWispParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  grow: number;
  color: string;
  kind: 'wisp' | 'ember';
  phase: number;
  life: number;
  maxLife: number;
}

export class PrismaticBallFlameTrail {
  private points: FlameTrailPoint[] = [];
  private wisps: FlameWispParticle[] = [];
  private prevX = 0;
  private prevY = 0;
  private hasPrev = false;
  private kickBoost = 0;
  private activeShotType: 'normal' | 'power' | 'curve' = 'normal';
  private powerLatchUntil = 0;
  private lastStepMs = 0;

  public clear(): void {
    this.points.length = 0;
    this.wisps.length = 0;
    this.hasPrev = false;
    this.kickBoost = 0;
    this.activeShotType = 'normal';
    this.powerLatchUntil = 0;
  }

  public triggerKick(shotType: 'normal' | 'power' | 'curve' = 'normal'): void {
    this.kickBoost = 1.0;
    this.activeShotType = shotType;
    if (shotType === 'power') {
      this.powerLatchUntil = performance.now() + 950;
    } else {
      this.powerLatchUntil = 0;
    }
  }

  public step(
    x: number,
    y: number,
    nowMs: number,
    shotType?: 'normal' | 'power' | 'curve',
    spin = 0
  ): void {
    const dtMs = this.lastStepMs > 0 ? Math.min(40, Math.max(4, nowMs - this.lastStepMs)) : 16.67;
    const dtScale = dtMs / 16.67;
    this.lastStepMs = nowMs;

    if (shotType === 'power') {
      this.activeShotType = 'power';
      this.powerLatchUntil = Math.max(this.powerLatchUntil, nowMs + 650);
    } else if (shotType && nowMs > this.powerLatchUntil) {
      this.activeShotType = shotType;
    }

    if (!this.hasPrev) {
      this.prevX = x;
      this.prevY = y;
      this.hasPrev = true;
      return;
    }

    const dx = x - this.prevX;
    const dy = y - this.prevY;
    const dist = Math.hypot(dx, dy);

    // Clear cleanly on goal/kickoff teleport
    if (dist > 70) {
      this.clear();
      this.prevX = x;
      this.prevY = y;
      this.hasPrev = true;
      return;
    }

    // Normalized velocity in pixels per 60Hz frame
    const speed60 = dist / Math.max(0.25, dtScale);

    // If ball has nearly stopped, clear power latch immediately so idle ball NEVER glows
    if (speed60 < 0.85) {
      this.powerLatchUntil = 0;
      if (shotType !== 'power') this.activeShotType = 'normal';
    }

    // Decay kick boost smoothly while ball flies, fade quickly once ball slows down
    if (speed60 > 2.4) {
      this.kickBoost = Math.max(this.kickBoost, Math.min(1.0, (speed60 - 1.8) / 3.2));
    }
    const decay = speed60 > 1.3 ? 0.972 : 0.87;
    this.kickBoost *= Math.pow(decay, dtScale);
    if (this.kickBoost < 0.02) this.kickBoost = 0;

    // Effective trail intensity (ZERO glow when stationary/slow!)
    const speedFactor = Math.max(0, Math.min(1, (speed60 - 1.25) / 3.2));
    const movingGate = Math.max(0, Math.min(1, (speed60 - 1.0) / 0.9));
    const energy = Math.min(1, Math.max(speedFactor, this.kickBoost * movingGate));

    const isPower = this.activeShotType === 'power' || nowMs <= this.powerLatchUntil;
    const isCurve = !isPower && (this.activeShotType === 'curve' || Math.abs(spin) > 0.12);
    const pointMode: 'power' | 'wind' | 'curve' = isPower ? 'power' : isCurve ? 'curve' : 'wind';

    if (dist > 0.55 && speed60 > 1.15 && energy > 0.1) {
      const ux = dx / dist;
      const uy = dy / dist;
      const nx = -uy;
      const ny = ux;

      this.points.push({ x, y, nx, ny, energy, mode: pointMode, spin });
      if (this.points.length > 22) {
        this.points.shift();
      }

      // ONLY Power Shots spawn blazing flame wisps & hot sparks!
      if (isPower) {
        const bR = PHYSICS.BALL_RADIUS;
        const spawnWisps = energy > 0.55 ? 2 : Math.random() < energy * 1.4 ? 1 : 0;
        const wispPalette = [
          '#ff6a00',
          '#ff8c1a',
          '#facc15',
          '#22d3ee',
          '#d946ef',
          '#fb923c',
          '#a855f7',
        ];
        for (let i = 0; i < spawnWisps; i++) {
          const side = (Math.random() - 0.5) * 2;
          const backOffset = bR * (0.45 + Math.random() * 0.65);
          const lateral = side * bR * 0.68;
          const col = wispPalette[Math.floor(Math.random() * wispPalette.length)];
          this.wisps.push({
            x: x - ux * backOffset + nx * lateral,
            y: y - uy * backOffset + ny * lateral,
            vx: -ux * (0.55 + Math.random() * 1.2) + nx * side * (0.28 + Math.random() * 0.45),
            vy: -uy * (0.55 + Math.random() * 1.2) + ny * side * (0.28 + Math.random() * 0.45),
            r: (3.2 + Math.random() * 3.8) * (0.65 + energy * 0.5),
            grow: 0.16 + Math.random() * 0.14,
            color: col,
            kind: 'wisp',
            phase: Math.random() * Math.PI * 2,
            life: 0,
            maxLife: 13 + Math.random() * 12,
          });
        }

        // Hot flying ember sparks flanking the Power Shot comet wake
        if (Math.random() < energy * 0.85) {
          const side = (Math.random() - 0.5) * 2;
          const sparkPalette = ['#fef08a', '#fb923c', '#38bdf8', '#f0abfc', '#ffffff'];
          this.wisps.push({
            x: x - ux * bR * 0.7 + nx * side * bR * 0.8,
            y: y - uy * bR * 0.7 + ny * side * bR * 0.8,
            vx: -ux * (1.2 + Math.random() * 2.2) + nx * side * (0.65 + Math.random() * 1.15),
            vy: -uy * (1.2 + Math.random() * 2.2) + ny * side * (0.65 + Math.random() * 1.15),
            r: 1.1 + Math.random() * 1.35,
            grow: -0.02,
            color: sparkPalette[Math.floor(Math.random() * sparkPalette.length)],
            kind: 'ember',
            phase: Math.random() * Math.PI * 2,
            life: 0,
            maxLife: 14 + Math.random() * 14,
          });
        }
        if (this.wisps.length > 90) {
          this.wisps.splice(0, this.wisps.length - 90);
        }
      }
    } else if (this.points.length > 0) {
      // Smoothly retract the tail when the ball slows down
      this.points.shift();
      if (this.points.length > 0 && speed60 < 0.7) {
        this.points.shift();
      }
    }

    // Advance wisps & embers with gentle organic flame curl
    for (let i = this.wisps.length - 1; i >= 0; i--) {
      const wp = this.wisps[i];
      wp.life += dtScale;
      const curl = Math.sin(nowMs * 0.015 + wp.phase) * 0.14;
      wp.x += (wp.vx + curl) * dtScale;
      wp.y += (wp.vy + Math.cos(nowMs * 0.014 + wp.phase) * 0.14) * dtScale;
      wp.vx *= Math.pow(0.93, dtScale);
      wp.vy *= Math.pow(0.93, dtScale);
      wp.r = Math.max(0.4, wp.r + wp.grow * dtScale);
      if (wp.life >= wp.maxLife) {
        this.wisps.splice(i, 1);
      }
    }

    this.prevX = x;
    this.prevY = y;
  }

  public draw(ctx: CanvasRenderingContext2D, ballX: number, ballY: number, nowMs: number): void {
    if (this.points.length < 2 && this.wisps.length === 0) return;

    const bR = PHYSICS.BALL_RADIUS;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Draw Gliding Wind-Stream Ribbons (for normal passes & curved falso passes)
    //    OR Blazing Prismatic Fire-Plasma Ribbons (EXCLUSIVELY for Power Shots [F]!)
    if (this.points.length >= 2) {
      const n = this.points.length;
      const head = this.points[n - 1];
      const headEnergy = head.energy;
      const hasPowerPoints = this.points.some((p) => p.mode === 'power');

      // A) Sleek Aerodynamic Gliding Wind Ribbons for Normal Passes & Falso Curves
      const drawWindRibbon = (
        rgb: string,
        baseWidth: number,
        alphaScale: number,
        lateralOffset: number,
        waveAmp: number,
        phaseShift: number,
        onlyCurve = false
      ) => {
        for (let i = 1; i < n; i++) {
          const p0 = this.points[i - 1];
          const p1 = this.points[i];
          if (p1.mode === 'power') continue;
          if (onlyCurve && p1.mode !== 'curve') continue;
          const frac = i / (n - 1);
          const e = p1.energy;
          if (e <= 0.04) continue;

          const taper = Math.pow(frac, 1.45);
          const curveBias0 = p0.mode === 'curve' ? p0.spin * 2.6 * (1 - (i - 1) / (n - 1)) : 0;
          const curveBias1 = p1.mode === 'curve' ? p1.spin * 2.6 * (1 - frac) : 0;
          const w0 =
            (lateralOffset +
              curveBias0 +
              Math.sin(nowMs * 0.012 + (i - 1) * 0.45 + phaseShift) * waveAmp) *
            (0.45 + 0.55 * (1 - (i - 1) / (n - 1)));
          const w1 =
            (lateralOffset +
              curveBias1 +
              Math.sin(nowMs * 0.012 + i * 0.45 + phaseShift) * waveAmp) *
            (0.45 + 0.55 * (1 - frac));

          ctx.strokeStyle = `rgba(${rgb}, ${(taper * e * alphaScale).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.6, baseWidth * (0.18 + taper * 0.85));
          ctx.beginPath();
          ctx.moveTo(p0.x + p0.nx * w0, p0.y + p0.ny * w0);
          ctx.lineTo(p1.x + p1.nx * w1, p1.y + p1.ny * w1);
          ctx.stroke();
        }
      };

      // Normal & Curve aerodynamic gliding slipstreams (crisp white air wake!)
      ctx.globalCompositeOperation = 'source-over';
      drawWindRibbon('241, 248, 255', bR * 0.85, 0.24, 0, 0.9, 0.0);
      drawWindRibbon('255, 255, 255', bR * 0.34, 0.42, bR * 0.62, 1.15, 1.3);
      drawWindRibbon('255, 255, 255', bR * 0.34, 0.42, -bR * 0.62, 1.15, 3.9);
      // Extra sky-cyan swirling air ribbon ONLY on Falso (Curve) shots!
      drawWindRibbon('56, 189, 248', bR * 0.52, 0.48, 0, 2.8, 2.1, true);

      // B) Blazing Multi-Color Prismatic Fire-Plasma Ribbons ONLY for Power Shot [F]!
      if (hasPowerPoints) {
        ctx.globalCompositeOperation = 'lighter';
        const drawPowerRibbon = (
          rgb: string,
          baseWidth: number,
          alphaScale: number,
          waveAmp: number,
          waveFreq: number,
          phaseShift: number,
          sideBias: number
        ) => {
          for (let i = 1; i < n; i++) {
            const p0 = this.points[i - 1];
            const p1 = this.points[i];
            if (p1.mode !== 'power') continue;
            const frac = i / (n - 1);
            const e = p1.energy;
            if (e <= 0.03) continue;

            const taper = Math.pow(frac, 1.35);
            const wave0 =
              (Math.sin(nowMs * 0.019 + (i - 1) * waveFreq + phaseShift) * waveAmp + sideBias) *
              (1 - (i - 1) / (n - 1)) *
              (0.6 + e * 0.5);
            const wave1 =
              (Math.sin(nowMs * 0.019 + i * waveFreq + phaseShift) * waveAmp + sideBias) *
              (1 - frac) *
              (0.6 + e * 0.5);

            ctx.strokeStyle = `rgba(${rgb}, ${(taper * e * alphaScale).toFixed(3)})`;
            ctx.lineWidth = Math.max(0.8, baseWidth * (0.22 + taper * 0.95) * (0.55 + e * 0.55));
            ctx.beginPath();
            ctx.moveTo(p0.x + p0.nx * wave0, p0.y + p0.ny * wave0);
            ctx.lineTo(p1.x + p1.nx * wave1, p1.y + p1.ny * wave1);
            ctx.stroke();
          }
        };

        drawPowerRibbon('255, 92, 0', bR * 1.95, 0.38, 4.8, 0.58, 0.0, 0);
        drawPowerRibbon('34, 211, 238', bR * 1.15, 0.44, 6.2, 0.72, 1.4, 3.6);
        drawPowerRibbon('217, 70, 239', bR * 1.18, 0.42, 6.0, 0.68, 3.8, -3.6);
        drawPowerRibbon('251, 191, 36', bR * 1.12, 0.55, 2.8, 0.85, 2.2, 0);
        drawPowerRibbon('255, 248, 214', bR * 0.56, 0.65, 1.4, 0.95, 0.7, 0);

        // Fiery rear wrap glow ONLY during active Power Shot flight
        if (head.mode === 'power' && headEnergy > 0.32 && n >= 4) {
          const tailDirX = head.x - this.points[n - 2].x;
          const tailDirY = head.y - this.points[n - 2].y;
          const tailLen = Math.hypot(tailDirX, tailDirY);
          if (tailLen > 1.2) {
            const rx = ballX - (tailDirX / tailLen) * (bR * 0.65);
            const ry = ballY - (tailDirY / tailLen) * (bR * 0.65);
            const wrapGrad = ctx.createRadialGradient(rx, ry, bR * 0.15, rx, ry, bR * 1.45);
            wrapGrad.addColorStop(0, `rgba(255, 224, 140, ${(headEnergy * 0.4).toFixed(3)})`);
            wrapGrad.addColorStop(0.55, `rgba(255, 118, 16, ${(headEnergy * 0.26).toFixed(3)})`);
            wrapGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = wrapGrad;
            ctx.beginPath();
            ctx.arc(rx, ry, bR * 1.45, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // 2. Swirling Soft Flame Wisps & Crisp Flying Ember Sparks (Power Shot only)
    ctx.globalCompositeOperation = 'lighter';
    for (const wp of this.wisps) {
      const t = Math.max(0, 1 - wp.life / wp.maxLife);
      if (wp.kind === 'wisp') {
        ctx.globalAlpha = t * t * 0.44;
        const g = ctx.createRadialGradient(wp.x, wp.y, 0, wp.x, wp.y, wp.r);
        g.addColorStop(0, wp.color);
        g.addColorStop(0.55, wp.color);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, wp.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = t * 0.92;
        ctx.fillStyle = wp.color;
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, wp.r * (0.4 + t * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }
}
