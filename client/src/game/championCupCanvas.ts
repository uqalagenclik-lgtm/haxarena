/**
 * Shared Canvas 2D renderer for the 24-hour Blazing Champion Cup avatar
 * displayed INSIDE the player disc (replacing the jersey number while active).
 *
 * Used by both:
 *  - `CanvasRenderer.ts` (live match 60+ FPS pitch)
 *  - `HomeView.tsx` (main menu animated stadium showcase)
 *
 * Visual intensity scales cleanly across 5 streak tiers:
 *  - ×1–4  : Matte bronze-gold trophy (understated first title)
 *  - ×5–9  : Polished radiant gold trophy + warm golden disc halo
 *  - ×10–24: Burning gold trophy + flickering cup flames + glowing aura
 *  - ×25–49: Blazing fire-forged trophy + dancing flame crown + fiery rim
 *  - ×50+  : Incandescent white-gold legendary trophy + roaring wildfire perimeter
 */

export function drawChampionDiscAura(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  streak: number,
  now: number
): void {
  if (streak < 2) return;

  const scale = r / 15;
  const pulse = 0.5 + 0.5 * Math.sin(now / (streak >= 25 ? 105 : 220));
  const fastWave = now / (streak >= 50 ? 95 : 140);

  ctx.save();

  if (streak >= 50) {
    // Roaring outer wildfire glow
    const outerR = r + (11 + pulse * 3) * scale;
    const fireHalo = ctx.createRadialGradient(cx, cy, r * 0.75, cx, cy, outerR);
    fireHalo.addColorStop(0, 'rgba(255, 251, 235, 0.92)');
    fireHalo.addColorStop(0.45, 'rgba(251, 146, 60, 0.72)');
    fireHalo.addColorStop(0.8, 'rgba(239, 68, 68, 0.42)');
    fireHalo.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = fireHalo;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Animated licking flame tongues around the perimeter of the disc
    const tongueCount = 12;
    for (let i = 0; i < tongueCount; i++) {
      const baseAngle = (i / tongueCount) * Math.PI * 2 + fastWave * 0.12;
      const flicker = 0.5 + 0.5 * Math.sin(fastWave * 2.1 + i * 1.9);
      const tipR = r + (5.2 + flicker * 5.2) * scale;
      const spread = 0.22;
      const baseR = r - 0.5 * scale;

      const x1 = cx + Math.cos(baseAngle - spread) * baseR;
      const y1 = cy + Math.sin(baseAngle - spread) * baseR;
      const tipX = cx + Math.cos(baseAngle + Math.sin(fastWave + i) * 0.08) * tipR;
      const tipY = cy + Math.sin(baseAngle + Math.sin(fastWave + i) * 0.08) * tipR;
      const x2 = cx + Math.cos(baseAngle + spread) * baseR;
      const y2 = cy + Math.sin(baseAngle + spread) * baseR;

      ctx.fillStyle =
        i % 2 === 0
          ? `rgba(251, 146, 60, ${0.55 + flicker * 0.35})`
          : `rgba(254, 240, 138, ${0.65 + flicker * 0.3})`;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(
        cx + Math.cos(baseAngle - spread * 0.35) * (r + 3.2 * scale),
        cy + Math.sin(baseAngle - spread * 0.35) * (r + 3.2 * scale),
        tipX,
        tipY
      );
      ctx.quadraticCurveTo(
        cx + Math.cos(baseAngle + spread * 0.35) * (r + 3.2 * scale),
        cy + Math.sin(baseAngle + spread * 0.35) * (r + 3.2 * scale),
        x2,
        y2
      );
      ctx.closePath();
      ctx.fill();
    }

    // Molten white-gold ring hugging the disc
    ctx.shadowColor = '#f97316';
    ctx.shadowBlur = (18 + pulse * 8) * scale;
    ctx.strokeStyle = `rgba(254, 249, 195, ${0.88 + pulse * 0.12})`;
    ctx.lineWidth = 2.6 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, r + (3.2 + pulse * 0.8) * scale, 0, Math.PI * 2);
    ctx.stroke();
  } else if (streak >= 25) {
    // Blazing orange-gold aura + soft perimeter flame wisps
    const outerR = r + (8.5 + pulse * 2) * scale;
    const fireHalo = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, outerR);
    fireHalo.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
    fireHalo.addColorStop(0.55, 'rgba(249, 115, 22, 0.48)');
    fireHalo.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = fireHalo;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fill();

    const tongueCount = 8;
    for (let i = 0; i < tongueCount; i++) {
      const baseAngle = (i / tongueCount) * Math.PI * 2 - fastWave * 0.08;
      const flicker = 0.5 + 0.5 * Math.sin(fastWave * 1.8 + i * 2.3);
      const tipR = r + (3.6 + flicker * 3.4) * scale;
      const spread = 0.24;
      ctx.fillStyle = `rgba(251, 146, 60, ${0.42 + flicker * 0.3})`;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(baseAngle - spread) * r, cy + Math.sin(baseAngle - spread) * r);
      ctx.lineTo(cx + Math.cos(baseAngle) * tipR, cy + Math.sin(baseAngle) * tipR);
      ctx.lineTo(cx + Math.cos(baseAngle + spread) * r, cy + Math.sin(baseAngle + spread) * r);
      ctx.closePath();
      ctx.fill();
    }

    ctx.shadowColor = '#f97316';
    ctx.shadowBlur = (13 + pulse * 5) * scale;
    ctx.strokeStyle = `rgba(251, 146, 60, ${0.78 + pulse * 0.18})`;
    ctx.lineWidth = 2.4 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, r + (3 + pulse * 0.6) * scale, 0, Math.PI * 2);
    ctx.stroke();
  } else if (streak >= 10) {
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = (10 + pulse * 4) * scale;
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.68 + pulse * 0.22})`;
    ctx.lineWidth = 2.2 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, r + (2.8 + pulse * 0.4) * scale, 0, Math.PI * 2);
    ctx.stroke();
  } else if (streak >= 5) {
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 7 * scale;
    ctx.strokeStyle = `rgba(250, 204, 21, ${0.48 + pulse * 0.22})`;
    ctx.lineWidth = 1.8 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 2.5 * scale, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // ×2 – ×4: subtle gold trim halo
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.36)';
    ctx.lineWidth = 1.4 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 2.2 * scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawInDiscChampionCup(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  streak: number,
  now: number
): void {
  if (streak <= 0) return;

  const scale = r / 15;
  const flicker = 0.5 + 0.5 * Math.sin(now / (streak >= 25 ? 78 : 165));
  const wave = Math.sin(now / (streak >= 50 ? 65 : 110));

  ctx.save();

  // 1) Clip inner disc effects cleanly inside the jersey circle (keeps team rim crisp!)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2, r - 1.3 * scale), 0, Math.PI * 2);
  ctx.clip();

  // Warm inner core glow behind the cup for 5+ streaks
  if (streak >= 5) {
    const glowR = r * (streak >= 50 ? 1.02 : streak >= 25 ? 0.92 : streak >= 10 ? 0.82 : 0.72);
    const innerGlow = ctx.createRadialGradient(cx, cy - 0.8 * scale, 0.8 * scale, cx, cy, glowR);
    if (streak >= 50) {
      innerGlow.addColorStop(0, `rgba(255, 255, 255, ${0.85 + flicker * 0.15})`);
      innerGlow.addColorStop(0.35, 'rgba(253, 224, 71, 0.72)');
      innerGlow.addColorStop(0.7, 'rgba(249, 115, 22, 0.42)');
      innerGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
    } else if (streak >= 25) {
      innerGlow.addColorStop(0, `rgba(254, 240, 138, ${0.72 + flicker * 0.18})`);
      innerGlow.addColorStop(0.55, 'rgba(249, 115, 22, 0.36)');
      innerGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
    } else if (streak >= 10) {
      innerGlow.addColorStop(0, `rgba(253, 224, 71, ${0.54 + flicker * 0.16})`);
      innerGlow.addColorStop(0.7, 'rgba(245, 158, 11, 0.18)');
      innerGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    } else {
      innerGlow.addColorStop(0, `rgba(254, 240, 138, ${0.32 + flicker * 0.12})`);
      innerGlow.addColorStop(1, 'rgba(250, 204, 21, 0)');
    }
    ctx.fillStyle = innerGlow;
    ctx.beginPath();
    ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Animated fire tongues rising directly behind/from the cup bowl for 10+ streaks
  if (streak >= 10) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    const flameH =
      streak >= 50 ? 11.2 + flicker * 2.2 : streak >= 25 ? 9.6 + flicker * 1.8 : 7.8 + flicker * 1.2;

    // Outer orange-red flame crown
    ctx.fillStyle =
      streak >= 50
        ? 'rgba(239, 68, 68, 0.88)'
        : streak >= 25
          ? 'rgba(249, 115, 22, 0.82)'
          : 'rgba(245, 158, 11, 0.65)';
    ctx.beginPath();
    ctx.moveTo(-6.2, -2.2);
    ctx.quadraticCurveTo(-7.2, -6.4, -3.4 + wave * 0.7, -flameH * 0.84);
    ctx.quadraticCurveTo(-1.2, -5.5, 0.2 + wave * 0.9, -flameH);
    ctx.quadraticCurveTo(1.8, -5.8, 3.8 - wave * 0.6, -flameH * 0.8);
    ctx.quadraticCurveTo(7.2, -6.2, 6.2, -2.2);
    ctx.closePath();
    ctx.fill();

    // Inner white-yellow hot flame core
    ctx.fillStyle =
      streak >= 50
        ? 'rgba(255, 255, 255, 0.94)'
        : streak >= 25
          ? 'rgba(254, 240, 138, 0.9)'
          : 'rgba(253, 224, 71, 0.82)';
    ctx.beginPath();
    ctx.moveTo(-3.8, -2.8);
    ctx.quadraticCurveTo(-3.8, -6.2, -1.5 + wave * 0.5, -flameH * 0.66);
    ctx.quadraticCurveTo(0, -flameH * 0.86, 1.8 - wave * 0.4, -flameH * 0.64);
    ctx.quadraticCurveTo(3.8, -6.0, 3.8, -2.8);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  ctx.restore(); // End inner disc clip

  // 2) Crisp Vector Trophy Cup dead-center at (cx, cy) — replaces jersey number!
  ctx.save();
  ctx.translate(cx, cy + 0.5 * scale);
  const cupBoost = streak >= 50 ? 1.08 : streak >= 25 ? 1.05 : 1.0;
  ctx.scale(scale * cupBoost, scale * cupBoost);

  // Metallic vertical cup gradient tuned per streak tier
  const cupGrad = ctx.createLinearGradient(0, -7, 0, 7.5);
  let strokeColor = '#1f160a';
  if (streak >= 50) {
    cupGrad.addColorStop(0, '#ffffff');
    cupGrad.addColorStop(0.35, '#fef9c3');
    cupGrad.addColorStop(0.75, '#facc15');
    cupGrad.addColorStop(1, '#ea580c');
    strokeColor = '#9a3412';
    ctx.shadowColor = '#f97316';
    ctx.shadowBlur = 11 * scale;
  } else if (streak >= 25) {
    cupGrad.addColorStop(0, '#fffbeb');
    cupGrad.addColorStop(0.45, '#fde047');
    cupGrad.addColorStop(1, '#ea580c');
    strokeColor = '#7c2d12';
    ctx.shadowColor = '#f97316';
    ctx.shadowBlur = 8 * scale;
  } else if (streak >= 10) {
    cupGrad.addColorStop(0, '#fef08a');
    cupGrad.addColorStop(0.5, '#facc15');
    cupGrad.addColorStop(1, '#d97706');
    strokeColor = '#451a03';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 6 * scale;
  } else if (streak >= 5) {
    cupGrad.addColorStop(0, '#fef08a');
    cupGrad.addColorStop(0.55, '#eab308');
    cupGrad.addColorStop(1, '#a16207');
    strokeColor = '#2e1a05';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 4 * scale;
  } else if (streak >= 2) {
    cupGrad.addColorStop(0, '#fde047');
    cupGrad.addColorStop(0.6, '#ca8a04');
    cupGrad.addColorStop(1, '#854d0e');
    strokeColor = '#271705';
  } else {
    // ×1: modest matte bronze-gold cup (clean contrast on both red & blue discs)
    cupGrad.addColorStop(0, '#e3c478');
    cupGrad.addColorStop(0.55, '#b89242');
    cupGrad.addColorStop(1, '#7a5d22');
    strokeColor = '#1c1408';
  }

  // Subtle drop shadow directly behind cup for crisp contrast on bright jerseys
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 2.5 * scale;
  ctx.shadowOffsetY = 0.8 * scale;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.85;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Left & Right Cup Handles (outline + fill stroke)
  ctx.beginPath();
  ctx.arc(-5.3, -3.1, 2.5, Math.PI * 0.45, Math.PI * 1.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(5.3, -3.1, 2.5, -Math.PI * 0.55, Math.PI * 0.55);
  ctx.stroke();

  ctx.strokeStyle = cupGrad;
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.arc(-5.3, -3.1, 2.5, Math.PI * 0.45, Math.PI * 1.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(5.3, -3.1, 2.5, -Math.PI * 0.55, Math.PI * 0.55);
  ctx.stroke();
  ctx.restore();

  // Main Chalice Bowl
  ctx.fillStyle = cupGrad;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.25;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-5.4, -6.2);
  ctx.lineTo(5.4, -6.2);
  ctx.quadraticCurveTo(5.1, 0.8, 0, 2.2);
  ctx.quadraticCurveTo(-5.1, 0.8, -5.4, -6.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Top Rim Lip Highlight
  ctx.strokeStyle = streak >= 5 ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-4.4, -5.5);
  ctx.lineTo(4.4, -5.5);
  ctx.stroke();

  // Vertical Gloss Specular Streak on Left Curve of Bowl
  ctx.strokeStyle = streak >= 5 ? 'rgba(255, 255, 255, 0.7)' : 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 1.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2.7, -4.4);
  ctx.quadraticCurveTo(-2.4, -1.2, -1.1, 0.4);
  ctx.stroke();

  // Collar + Stem + Pedestal Base
  ctx.shadowBlur = 0;
  ctx.fillStyle = cupGrad;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.1;

  // Stem
  ctx.beginPath();
  ctx.moveTo(-1.1, 2.0);
  ctx.lineTo(1.1, 2.0);
  ctx.lineTo(1.5, 4.8);
  ctx.lineTo(-1.5, 4.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pedestal Base
  ctx.beginPath();
  ctx.roundRect(-4.1, 4.6, 8.2, 2.1, 0.8);
  ctx.fill();
  ctx.stroke();

  ctx.restore(); // End cup transform

  // 3) Compact streak micro-pill tucked at bottom-right rim for 2+ streaks
  if (streak >= 2) {
    const tag = `×${streak}`;
    const bx = cx + r * 0.74;
    const by = cy + r * 0.66;
    const fontSize = Math.max(7.2, 7.6 * scale);
    ctx.font = `900 ${fontSize}px Inter, system-ui, sans-serif`;
    const textW = ctx.measureText(tag).width;
    const padX = 2.6 * scale;
    const pillW = textW + padX * 2;
    const pillH = fontSize + 2.6 * scale;

    ctx.fillStyle = 'rgba(9, 13, 22, 0.92)';
    ctx.strokeStyle =
      streak >= 50
        ? '#fef08a'
        : streak >= 25
          ? '#fb923c'
          : streak >= 10
            ? '#fbbf24'
            : '#eab308';
    ctx.lineWidth = Math.max(1, 1.05 * scale);
    ctx.beginPath();
    ctx.roundRect(bx - pillW / 2, by - pillH / 2, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = streak >= 50 ? '#ffffff' : streak >= 25 ? '#fef08a' : '#fde047';
    ctx.fillText(tag, bx, by + 0.3 * scale);
  }

  ctx.restore();
}
