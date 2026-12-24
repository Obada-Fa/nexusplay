import { change, gainOf, parseLevel, START, type Level, type VolumeAction } from "./level.ts";
import { chain, Crowd, EFFECTS, perform, Synth, type SoundName, type SoundOptions } from "./effects.ts";

const KEY = "nexus:sound";
export interface SoundState extends Level { /** The browser waits for a first key or click on this screen. */ blocked: boolean }

/** The sound of the shared screen: one audio context for all effects and one volume for everything, ArrowJam's music included. */
class ConsoleSound {
  state: SoundState = { ...START, blocked: false };
  ctx: AudioContext | null = null;
  private input: GainNode | null = null;
  private master: GainNode | null = null;
  private synth: Synth | null = null;
  private crowd = new Crowd();
  private listeners = new Set<() => void>();

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  snapshot = () => this.state;
  private set(next: Partial<SoundState>) {
    const s = { ...this.state, ...next };
    if (s.volume === this.state.volume && s.muted === this.state.muted && s.blocked === this.state.blocked) return;
    this.state = s;
    for (const f of this.listeners) f();
  }

  /** Once the page is there. Returns what to do when it goes. */
  open() {
    let saved: string | null = null;
    try { saved = localStorage.getItem(KEY); } catch { /* storage is blocked */ }
    this.set(parseLevel(saved));
    if (window.AudioContext) {
      const c = this.ctx = new AudioContext({ latencyHint: "interactive" });
      this.master = c.createGain(); this.master.gain.value = this.gain; this.master.connect(c.destination);
      this.input = chain(c, this.master); this.synth = new Synth(c, this.input);
      c.onstatechange = () => { if (this.ctx === c) this.set({ blocked: c.state !== "running" }); };
    }
    // Browsers that allow sound straight away need a moment to start; no message flashes by for them.
    const timer = setTimeout(() => this.set({ blocked: this.ctx !== null && this.ctx.state !== "running" }), 700);
    // Only these count as a first touch for browsers; a phone's button does not.
    const events = ["pointerdown", "pointerup", "keydown", "touchend"] as const;
    for (const e of events) window.addEventListener(e, this.unlock, true);
    this.unlock();
    return () => {
      clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, this.unlock, true);
      void this.ctx?.close().catch(() => {});
      this.ctx = this.input = this.master = this.synth = null;
    };
  }
  unlock = () => { if (this.ctx && this.ctx.state !== "running") void this.ctx.resume().catch(() => {}); };

  get gain() { return gainOf(this.state); }
  get on() { return this.ctx?.state === "running" && !this.state.muted; }
  turn(action: VolumeAction) {
    this.set(change(this.state, action));
    try { localStorage.setItem(KEY, JSON.stringify({ volume: this.state.volume, muted: this.state.muted })); } catch { /* storage is blocked */ }
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(this.gain, this.ctx.currentTime, 0.015);
  }
  play = (name: SoundName, options?: SoundOptions) => {
    if (!this.on || !this.synth || !this.crowd.allow(name, this.ctx!.currentTime, EFFECTS[name])) return;
    this.synth.at = this.ctx!.currentTime;
    perform(this.synth, name, options);
  };
  /** For a game with its own recipes (WormBlitz): the same crowd rules, limiter and volume. */
  get way() { return this.on ? { ctx: this.ctx!, out: this.input! } : null; }
  fits(name: string, big = false) { return this.on && this.crowd.allow(name, this.ctx!.currentTime, { gap: 35, most: 3, rank: big ? 2 : 1, len: 0.4 }); }
}
export const sound = new ConsoleSound();
