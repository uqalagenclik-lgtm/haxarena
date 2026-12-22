/**
 * Keeps the P2P Host browser tab & Web Worker 100% exempt from Chrome/Edge/Firefox
 * background tab throttling when the Host Alt-Tabs or minimizes the browser.
 * Uses an inaudible (0.00001 gain) WebAudio node which browsers officially treat
 * as an active real-time media context.
 */
class HostTabKeepAlive {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private active = false;
  private unlockBound: (() => void) | null = null;

  public start(): void {
    if (this.active) return;
    this.active = true;
    this.ensureRunning();

    if (!this.unlockBound) {
      this.unlockBound = () => {
        if (this.active) this.ensureRunning();
      };
      window.addEventListener('pointerdown', this.unlockBound, { passive: true });
      window.addEventListener('keydown', this.unlockBound, { passive: true });
    }
  }

  private ensureRunning(): void {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.osc = this.ctx.createOscillator();
        this.gain = this.ctx.createGain();
        this.osc.frequency.value = 1; // 1 Hz sub-audible
        this.gain.gain.value = 0.00001; // completely silent
        this.osc.connect(this.gain);
        this.gain.connect(this.ctx.destination);
        this.osc.start();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    } catch {
      // ignore if audio unavailable
    }
  }

  public stop(): void {
    this.active = false;
    if (this.unlockBound) {
      window.removeEventListener('pointerdown', this.unlockBound);
      window.removeEventListener('keydown', this.unlockBound);
      this.unlockBound = null;
    }
    try {
      this.osc?.stop();
      this.osc?.disconnect();
      this.gain?.disconnect();
      void this.ctx?.close();
    } catch {
      // ignore cleanup errors
    }
    this.osc = null;
    this.gain = null;
    this.ctx = null;
  }
}

export const hostTabKeepAlive = new HostTabKeepAlive();
