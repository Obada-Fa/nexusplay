import { SongClock } from "./clock.ts";
import { songTrim } from "../sound/loudness.ts";

export const RATE = 44100; // Always the same, so a file gives the same samples and the same arrows on every sound card.
/** Plays one stretch of sound. Its audio clock is the only clock in the game. All times in ms, song time 0 is the start of the stretch. */
export class Deck {
  ctx: AudioContext | null = null;
  private clock = new SongClock();
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private sound: { buffer: AudioBuffer; from: number; length: number; trim: number } | null = null;
  /** The console's volume. After everything else and without a delay of its own, so it can't move a beat. */
  private out: GainNode | null = null;
  private volume = 1;
  private trims = new WeakMap<AudioBuffer, number>();
  private begin = 0;
  playing = false;

  context() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: "interactive", sampleRate: RATE });
      this.out = this.ctx.createGain(); this.out.gain.value = this.volume; this.out.connect(this.ctx.destination);
    }
    return this.ctx;
  }
  setVolume(volume: number) {
    this.volume = volume;
    if (this.ctx && this.out) this.out.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.015);
  }
  /** Browsers allow sound only after a key or click on this screen; a swipe on a phone doesn't count. */
  async unlock() {
    const ctx = this.context();
    if (ctx.state !== "running") await Promise.race([ctx.resume().catch(() => {}), new Promise(r => setTimeout(r, 600))]);
    return this.on;
  }
  get on() { return this.ctx?.state === "running"; }
  /** Songs come loud and quiet; each one is brought to the level of the rest of the console. */
  load(buffer: AudioBuffer, from: number, length: number) {
    this.stop();
    const trim = this.trims.get(buffer) ?? songTrim(Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)), buffer.sampleRate);
    this.trims.set(buffer, trim); this.sound = { buffer, from, length, trim };
  }
  /** Sound starts at song time `at`, `lead` ms from now. */
  run(at: number, lead: number) {
    const ctx = this.context(), s = this.sound;
    if (!s) return;
    this.stop();
    const when = ctx.currentTime + lead / 1000, gain = ctx.createGain(), source = ctx.createBufferSource(), left = Math.max(0, s.length - at) / 1000;
    const cutOff = s.from + s.length < s.buffer.duration * 1000 - 50, fadeIn = at > 0 ? 0.6 : s.from > 0 ? 0.15 : 0.005;
    gain.gain.setValueAtTime(0.0001, when); gain.gain.linearRampToValueAtTime(s.trim, when + fadeIn);
    if (cutOff && left > 2.5) { gain.gain.setValueAtTime(s.trim, when + left - 1.5); gain.gain.linearRampToValueAtTime(0, when + left); }
    source.buffer = s.buffer; source.connect(gain).connect(this.out!); source.start(when, (s.from + at) / 1000, left);
    this.source = source; this.gain = gain; this.begin = at - lead; this.playing = true;
    this.clock.start(when * 1000 - at);
  }
  stop() {
    try { this.source?.stop(); } catch { /* never started */ }
    this.source?.disconnect(); this.gain?.disconnect(); this.source = this.gain = null; this.playing = false;
  }
  /** Every frame. */
  tick(pageMs: number) {
    if (!this.ctx) return;
    if (!this.on) { this.clock.reset(); return; }
    const s = this.ctx.getOutputTimestamp?.();
    if (s?.contextTime && s.performanceTime) this.clock.read(s.contextTime * 1000, s.performanceTime);
    else this.clock.read((this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0)) * 1000, pageMs);
  }
  /** Song time of a moment on this page. */
  at(pageMs: number, tvDelay = 0) { return this.clock.ready ? this.clock.at(pageMs, tvDelay) : this.begin; }
  close() { this.stop(); void this.ctx?.close().catch(() => {}); this.ctx = this.out = null; this.sound = null; }
}
