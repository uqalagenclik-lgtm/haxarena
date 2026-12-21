import type { SoundEffectType, StadiumThemeId } from '@haxarena/shared';

export interface AudioSettings {
  muted: boolean;
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  ambienceVolume: number; // 0..1
}

const STORAGE_KEY = 'haxarena_audio_prefs_v2';

const DEFAULT_SETTINGS: AudioSettings = {
  muted: false,
  masterVolume: 0.78,
  sfxVolume: 1.0,
  ambienceVolume: 0.58,
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0.75));
}

function loadSettings(): AudioSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      muted: Boolean(parsed.muted),
      masterVolume: clamp01(parsed.masterVolume ?? DEFAULT_SETTINGS.masterVolume),
      sfxVolume: clamp01(parsed.sfxVolume ?? DEFAULT_SETTINGS.sfxVolume),
      ambienceVolume: clamp01(parsed.ambienceVolume ?? DEFAULT_SETTINGS.ambienceVolume),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

interface AmbienceNodes {
  source: AudioBufferSourceNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  theme: StadiumThemeId;
}

/**
 * Broadcast-grade procedural WebAudio stadium sound & atmosphere engine.
 * Zero external audio assets needed — uses dynamics compression, separate SFX/Ambience buses,
 * realistic multi-band crowd roars, metallic goalposts, tension countdowns, and live stadium ambience.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private crowdLoopBuffer: AudioBuffer | null = null;
  private ambience: AmbienceNodes | null = null;
  private desiredAmbienceTheme: StadiumThemeId | null = null;

  private settings: AudioSettings = loadSettings();
  private listeners = new Set<(s: AudioSettings) => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        if (this.desiredAmbienceTheme && !this.ambience && !this.settings.muted) {
          this.startAmbience(this.desiredAmbienceTheme);
        } else if (this.ctx && this.ctx.state === 'suspended') {
          void this.ctx.resume();
        }
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }
  }

  private persistAndNotify(): void {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
      } catch {
        // ignore storage errors
      }
    }
    this.applyBusGains();
    const snap = { ...this.settings };
    for (const cb of this.listeners) cb(snap);
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public subscribe(cb: (s: AudioSettings) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  public setMuted(muted: boolean): void {
    this.settings.muted = muted;
    if (muted) {
      this.stopAmbienceNodes();
    } else if (this.desiredAmbienceTheme) {
      this.startAmbience(this.desiredAmbienceTheme);
    }
    this.persistAndNotify();
  }

  public isMuted(): boolean {
    return this.settings.muted;
  }

  public setMasterVolume(v: number): void {
    this.settings.masterVolume = clamp01(v);
    if (this.settings.masterVolume > 0 && this.settings.muted) {
      this.settings.muted = false;
      if (this.desiredAmbienceTheme) this.startAmbience(this.desiredAmbienceTheme);
    }
    this.persistAndNotify();
  }

  public setSfxVolume(v: number): void {
    this.settings.sfxVolume = clamp01(v);
    this.persistAndNotify();
  }

  public setAmbienceVolume(v: number): void {
    this.settings.ambienceVolume = clamp01(v);
    this.persistAndNotify();
  }

  private ensureContext(): AudioContext | null {
    if (this.settings.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Soft broadcast limiter/compressor so big goal explosions never clip
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      comp.connect(ctx.destination);
      this.compressor = comp;

      const master = ctx.createGain();
      master.connect(comp);
      this.masterBus = master;

      const sfx = ctx.createGain();
      sfx.connect(master);
      this.sfxBus = sfx;

      const amb = ctx.createGain();
      amb.connect(master);
      this.ambienceBus = amb;

      this.applyBusGains();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private applyBusGains(): void {
    if (!this.ctx || !this.masterBus || !this.sfxBus || !this.ambienceBus) return;
    const now = this.ctx.currentTime;
    const m = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterBus.gain.setTargetAtTime(m, now, 0.025);
    this.sfxBus.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.025);
    this.ambienceBus.gain.setTargetAtTime(this.settings.ambienceVolume, now, 0.04);
  }

  private getOrCreateCrowdBuffer(ctx: AudioContext): AudioBuffer {
    if (this.crowdLoopBuffer && this.crowdLoopBuffer.sampleRate === ctx.sampleRate) {
      return this.crowdLoopBuffer;
    }
    // 4-second seamless pink/brown stadium crowd murmur loop
    const duration = 4.0;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
        b6 = white * 0.115926;
        // Subtle seamless edge crossfade window
        data[i] = pink;
      }
      // Crossfade last 0.12s into start so loop seam is completely inaudible
      const fadeSamples = Math.floor(ctx.sampleRate * 0.12);
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        data[i] = data[i] * t + data[len - fadeSamples + i] * (1 - t);
      }
    }
    this.crowdLoopBuffer = buf;
    return buf;
  }

  /** Continuous stadium murmur disabled — crowd roar plays exclusively on goals. */
  public startAmbience(_theme: StadiumThemeId = 'street_cage'): void {
    this.desiredAmbienceTheme = null;
    this.stopAmbienceNodes();
  }

  private stopAmbienceNodes(): void {
    if (!this.ambience || !this.ctx) {
      this.ambience = null;
      return;
    }
    const { source, lfo, gain } = this.ambience;
    const now = this.ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.08);
      source.stop(now + 0.3);
      lfo.stop(now + 0.3);
    } catch {
      // ignore already stopped
    }
    this.ambience = null;
  }

  public stopAmbience(): void {
    this.desiredAmbienceTheme = null;
    this.stopAmbienceNodes();
  }

  /** Temporarily swells live crowd bed during big match moments. */
  private pulseAmbienceBed(peak: number, holdSec: number): void {
    if (!this.ambience || !this.ctx) return;
    const now = this.ctx.currentTime;
    const g = this.ambience.gain.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(peak, now, 0.08);
    g.setTargetAtTime(0.11, now + holdSec, 0.45);
  }

  public play(type: SoundEffectType): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.ambienceBus) return;
    const now = ctx.currentTime;

    switch (type) {
      case 'kick':
        this.playKick(ctx, now);
        break;
      case 'post':
        this.playPost(ctx, now);
        break;
      case 'save':
        this.playSave(ctx, now);
        break;
      case 'goal':
        this.playGoal(ctx, now, 'normal');
        break;
      case 'golden_goal':
        this.playGoal(ctx, now, 'golden');
        break;
      case 'hat_trick':
        this.playGoal(ctx, now, 'hat_trick');
        break;
      case 'countdown':
        this.playCountdown(ctx, now, false);
        break;
      case 'countdown_final':
        this.playCountdown(ctx, now, true);
        break;
      case 'overtime':
        this.playOvertime(ctx, now);
        break;
      case 'whistle':
        this.playWhistle(ctx, now, 0.38);
        break;
      case 'fulltime':
        this.playFullTimeWhistle(ctx, now);
        break;
      case 'quest_complete':
        this.playQuestComplete(ctx, now);
        break;
    }
  }

  private createNoiseBurst(
    ctx: AudioContext,
    durationSec: number,
    color: 'white' | 'brown' = 'brown'
  ): AudioBufferSourceNode {
    const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      if (color === 'brown') {
        last = (last + 0.05 * white) / 1.05;
        data[i] = last * 3.1;
      } else {
        data[i] = white * 0.65;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    return src;
  }

  private playKick(ctx: AudioContext, now: number): void {
    const pitchJitter = 0.96 + Math.random() * 0.08;
    // Deep punchy leather thump
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(225 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(48 * pitchJitter, now + 0.09);

    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.sfxBus!);
    osc.start(now);
    osc.stop(now + 0.12);

    // Crisp shoe-contact snap
    const click = ctx.createOscillator();
    const cGain = ctx.createGain();
    click.type = 'sine';
    click.frequency.setValueAtTime(590 * pitchJitter, now);
    click.frequency.exponentialRampToValueAtTime(140, now + 0.032);
    cGain.gain.setValueAtTime(0.14, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    click.connect(cGain);
    cGain.connect(this.sfxBus!);
    click.start(now);
    click.stop(now + 0.042);
  }

  private playPost(ctx: AudioContext, now: number): void {
    // Metallic hollow tube harmonics
    const freqs = [420, 698, 1132, 1645, 2280];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.965, now + 0.34);

      const amp = i < 2 ? 0.13 : 0.075;
      gain.gain.setValueAtTime(amp, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

      osc.connect(gain);
      gain.connect(this.sfxBus!);
      osc.start(now);
      osc.stop(now + 0.38);
    });
  }

  private playSave(ctx: AudioContext, now: number): void {
    // 1. Cushioned goalkeeper glove block thump
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(175, now);
    thump.frequency.exponentialRampToValueAtTime(62, now + 0.09);
    tGain.gain.setValueAtTime(0.32, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    thump.connect(tGain);
    tGain.connect(this.sfxBus!);
    thump.start(now);
    thump.stop(now + 0.12);

    // 2. Heroic defensive shimmer chime (subtle 2-note highlight)
    [523.25, 659.25].forEach((f, idx) => {
      const s = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, s);
      g.gain.setValueAtTime(0.001, s);
      g.gain.linearRampToValueAtTime(0.085, s + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.18);
      osc.connect(g);
      g.connect(this.sfxBus!);
      osc.start(s);
      osc.stop(s + 0.2);
    });
  }

  private playGoal(ctx: AudioContext, now: number, variant: 'normal' | 'golden' | 'hat_trick'): void {
    const isGolden = variant === 'golden';
    const isHatTrick = variant === 'hat_trick';

    // 1. Sub-bass goal net impact boom
    const boom = ctx.createOscillator();
    const bGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(isGolden ? 145 : 128, now);
    boom.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    bGain.gain.setValueAtTime(isGolden ? 0.42 : 0.32, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    boom.connect(bGain);
    bGain.connect(this.sfxBus!);
    boom.start(now);
    boom.stop(now + 0.34);

    // 2. Stadium Brass / Horn Fanfare
    const notes = isGolden
      ? [392.0, 523.25, 659.25, 783.99, 1046.5]
      : isHatTrick
        ? [440.0, 554.37, 659.25, 880.0, 1108.73]
        : [392.0, 523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const start = now + idx * (isGolden ? 0.085 : 0.075);
      const len = idx === notes.length - 1 ? (isGolden ? 0.85 : 0.55) : 0.32;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc2.frequency.setValueAtTime(freq * 1.004, start);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isGolden ? 2400 : 1850, start);
      filter.frequency.exponentialRampToValueAtTime(950, start + len);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(isGolden ? 0.14 : 0.115, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, start + len);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxBus!);
      osc.start(start);
      osc2.start(start);
      osc.stop(start + len + 0.04);
      osc2.stop(start + len + 0.04);
    });

    // 3. Multi-Band Stadium Crowd Roar Explosion (low roar + mid cheer + high clap shimmer)
    const roarDur = isGolden ? 3.1 : isHatTrick ? 2.6 : 2.15;
    const roarLow = this.createNoiseBurst(ctx, roarDur, 'brown');
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.linearRampToValueAtTime(1180, now + 0.45);
    lp.frequency.linearRampToValueAtTime(640, now + roarDur);
    lp.Q.value = 0.65;

    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.001, now);
    rGain.gain.linearRampToValueAtTime(isGolden ? 0.34 : 0.25, now + 0.16);
    rGain.gain.setValueAtTime(isGolden ? 0.28 : 0.21, now + roarDur * 0.48);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + roarDur);

    roarLow.connect(lp);
    lp.connect(rGain);
    rGain.connect(this.ambienceBus!);
    roarLow.start(now);
    roarLow.stop(now + roarDur + 0.05);

    // High applause & stadium cheer shimmer
    const clap = this.createNoiseBurst(ctx, roarDur * 0.85, 'white');
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2400, now + 0.08);
    hp.Q.value = 1.2;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.001, now + 0.05);
    cGain.gain.linearRampToValueAtTime(isGolden ? 0.09 : 0.06, now + 0.28);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + roarDur * 0.85);
    clap.connect(hp);
    hp.connect(cGain);
    cGain.connect(this.ambienceBus!);
    clap.start(now + 0.05);
    clap.stop(now + roarDur * 0.88);

    // Extra shimmering triumph bell for Golden Goal & Hat-Trick
    if (isGolden || isHatTrick) {
      const shimmerNotes = isGolden ? [1046.5, 1318.5, 1568.0, 2093.0] : [880.0, 1108.73, 1318.5];
      shimmerNotes.forEach((f, idx) => {
        const s = now + 0.32 + idx * 0.07;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, s);
        g.gain.setValueAtTime(0.001, s);
        g.gain.linearRampToValueAtTime(0.09, s + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, s + 0.55);
        osc.connect(g);
        g.connect(this.sfxBus!);
        osc.start(s);
        osc.stop(s + 0.58);
      });
    }

    this.pulseAmbienceBed(isGolden ? 0.32 : 0.26, isGolden ? 2.4 : 1.7);
  }

  private playCountdown(ctx: AudioContext, now: number, isFinalThree: boolean): void {
    // Crisp broadcast clock pulse
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isFinalThree ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isFinalThree ? 1046.5 : 740, now);
    if (isFinalThree) {
      osc.frequency.setValueAtTime(1318.5, now + 0.065);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isFinalThree ? 0.16 : 0.1, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isFinalThree ? 0.18 : 0.11));

    osc.connect(gain);
    gain.connect(this.sfxBus!);
    osc.start(now);
    osc.stop(now + 0.2);

    // Subtle heartbeat low thump in final 3 seconds
    if (isFinalThree) {
      const hb = ctx.createOscillator();
      const hbGain = ctx.createGain();
      hb.type = 'sine';
      hb.frequency.setValueAtTime(92, now);
      hb.frequency.exponentialRampToValueAtTime(42, now + 0.12);
      hbGain.gain.setValueAtTime(0.24, now);
      hbGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      hb.connect(hbGain);
      hbGain.connect(this.sfxBus!);
      hb.start(now);
      hb.stop(now + 0.15);
    }
  }

  private playOvertime(ctx: AudioContext, now: number): void {
    // Dramatic Golden Goal stadium horn + sharp whistle
    const horn = ctx.createOscillator();
    const horn2 = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    horn.type = 'sawtooth';
    horn2.type = 'sawtooth';
    horn.frequency.setValueAtTime(196, now);
    horn2.frequency.setValueAtTime(293.66, now);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(950, now);
    lp.frequency.linearRampToValueAtTime(1600, now + 0.45);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    horn.connect(lp);
    horn2.connect(lp);
    lp.connect(g);
    g.connect(this.sfxBus!);
    horn.start(now);
    horn2.start(now);
    horn.stop(now + 1.0);
    horn2.stop(now + 1.0);

    this.playWhistle(ctx, now + 0.12, 0.42);
    this.pulseAmbienceBed(0.24, 1.4);
  }

  private playWhistle(ctx: AudioContext, now: number, lengthSec: number): void {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2680, now);
    osc.frequency.linearRampToValueAtTime(2840, now + lengthSec * 0.35);
    osc.frequency.linearRampToValueAtTime(2580, now + lengthSec);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(34, now);
    lfoGain.gain.setValueAtTime(92, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.025);
    gain.gain.setValueAtTime(0.125, now + Math.max(0.05, lengthSec - 0.08));
    gain.gain.exponentialRampToValueAtTime(0.001, now + lengthSec + 0.04);

    osc.connect(gain);
    gain.connect(this.sfxBus!);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + lengthSec + 0.05);
    lfo.stop(now + lengthSec + 0.05);
  }

  private playFullTimeWhistle(ctx: AudioContext, now: number): void {
    this.playWhistle(ctx, now, 0.22);
    this.playWhistle(ctx, now + 0.3, 0.22);
    this.playWhistle(ctx, now + 0.62, 0.56);
  }

  private playQuestComplete(ctx: AudioContext, now: number): void {
    // Bright crystalline esports reward unlock arpeggio
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, start + (idx === notes.length - 1 ? 0.45 : 0.2));

      osc.connect(gain);
      gain.connect(this.sfxBus!);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }

  public playQuickChat(): void {
    if (this.settings.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    const notes = [660, 880];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.06, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.09);
      osc.connect(gain);
      gain.connect(this.sfxBus!);
      osc.start(start);
      osc.stop(start + 0.1);
    });
  }
}

export const soundEngine = new SoundEngine();
