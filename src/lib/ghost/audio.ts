import type { Sfx } from "./engine";

/** Where the sounds go: the console's own sound, which has the volume, mute and limiter. Null while nothing can be heard. */
export interface GhostOut { way: { ctx: AudioContext; out: AudioNode } | null }

/** Every sound is made here, so there is nothing to download. */
export class GhostAudio {
  private ctx: AudioContext | null = null; private out!: GainNode; private noise!: AudioBuffer; private hum: { stop(): void } | null = null; private quiet = false;
  constructor(private console: GhostOut) {}
  /** Makes its nodes, and starts the wind, as soon as the console can be heard. */
  open() {
    const way = this.console.way; if (!way) return;
    if (this.ctx !== way.ctx) {
      const c = this.ctx = way.ctx; this.out = c.createGain(); this.out.gain.value = this.quiet ? 0 : 0.7;
      const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(way.out);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.wind();
    }
  }
  /** Silent while the game is paused. */
  hush(on: boolean) { if (this.quiet === on) return; this.quiet = on; if (this.ctx) this.out.gain.setTargetAtTime(on ? 0 : 0.7, this.ctx.currentTime, 0.03); }
  close() { this.hum?.stop(); this.hum = null; if (this.ctx) this.out.disconnect(); this.ctx = null; }
  private to(pan: number) { const p = this.ctx!.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); p.connect(this.out); return p; }
  private env(t: number, peak: number, a: number, len: number, dest: AudioNode) { const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + len); g.connect(dest); return g; }
  private tone(type: OscillatorType, f0: number, f1: number, len: number, vol: number, pan = 0, at = 0, a = 0.01) { const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len); o.connect(this.env(t, vol, a, len, this.to(pan))); o.start(t); o.stop(t + len + 0.05); }
  private hiss(type: BiquadFilterType, f0: number, f1: number, q: number, len: number, vol: number, pan = 0, at = 0, a = 0.01) { const c = this.ctx!, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + len); s.connect(f).connect(this.env(t, vol, a, len, this.to(pan))); s.start(t, Math.random()); s.stop(t + len + 0.05); }
  private wind() {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = "bandpass"; f.frequency.value = 320; f.Q.value = 2.2; g.gain.value = 0.05; l.frequency.value = 0.09; lg.gain.value = 170;
    l.connect(lg).connect(f.frequency); s.connect(f).connect(g).connect(this.out); s.start(); l.start(); this.hum = { stop: () => { s.stop(); l.stop(); } };
  }
  play({ n, x }: Sfx, width: number) {
    this.open(); if (!this.ctx || !this.console.way) return; const p = x === undefined ? 0 : (x / width - 0.5) * 1.6;
    switch (n) {
      case "intro": [220, 261.6, 311.1, 440].forEach((f, i) => this.tone("triangle", f, f * 0.99, 1.6, 0.13, (i - 1.5) * 0.3, i * 0.28)); this.tone("sine", 70, 40, 2.4, 0.35); break;
      case "start": this.tone("sine", 130, 65, 2.2, 0.5); this.tone("sine", 196, 98, 2.2, 0.25); break;
      case "thunder": this.hiss("lowpass", 6000, 300, 0.4, 0.35, 0.9); this.hiss("lowpass", 420, 50, 0.6, 3.6, 0.95, 0, 0.18, 0.12); break;
      case "burn": this.hiss("bandpass", 2600, 5200, 3, 0.26, 0.22, p); this.tone("sawtooth", 520 + Math.random() * 160, 330, 0.25, 0.05, p); break;
      case "lunge": this.hiss("bandpass", 300, 1700, 1.4, 0.35, 0.6, p); this.tone("sine", 200, 520, 0.3, 0.2, p); break;
      case "fizzle": this.hiss("highpass", 3000, 1500, 1, 0.2, 0.2, p); break;
      case "slip": this.hiss("bandpass", 900, 240, 5, 0.8, 0.3, 0); break;   // centred: the sound must not give the place away
      case "puff": this.hiss("lowpass", 1200, 200, 0.7, 0.3, 0.14, 0); break;
      case "scare": this.tone("sawtooth", 700, 1150, 0.4, 0.16, p); this.tone("square", 90, 60, 0.4, 0.2, p); break;
      case "scream": this.tone("sawtooth", 950, 320, 0.9, 0.22, p); this.tone("square", 1400, 420, 0.8, 0.09, p); this.tone("sine", 110, 40, 1, 0.6, p); break;
      case "battery": this.tone("square", 660, 662, 0.09, 0.1, p); this.tone("square", 990, 992, 0.14, 0.1, p, 0.09); break;
      case "empty": this.tone("square", 220, 110, 0.18, 0.1, p); break;
      case "seal": this.tone("triangle", 300, 900, 0.5, 0.2, p); this.tone("sine", 600, 1500, 0.6, 0.12, p); break;
      case "lamp": this.hiss("bandpass", 4200, 3800, 8, 0.35, 0.5, p); this.tone("square", 100, 100, 0.5, 0.08, p); break;
      case "banished": this.tone("sawtooth", 800, 60, 1.8, 0.25); [523, 659, 784, 1047].forEach((f, i) => this.tone("triangle", f, f, 0.7, 0.18, 0, 0.5 + i * 0.13)); break;
      case "caught": [196, 185, 174, 130].forEach((f, i) => this.tone("sawtooth", f, f * 0.98, 0.9, 0.14, 0, i * 0.3)); for (let i = 0; i < 6; i++) this.tone("sine", 420 - i * 25, 300 - i * 20, 0.16, 0.2, 0, 1.3 + i * 0.17); break;
      case "dawn": [392, 494, 587, 784].forEach((f, i) => this.tone("sine", f, f, 1.8, 0.16, 0, i * 0.22, 0.2)); break;
      case "win": [523, 523, 659, 784, 1047].forEach((f, i) => this.tone("triangle", f, f, 0.5, 0.2, 0, i * 0.15)); break;
    }
  }
}
