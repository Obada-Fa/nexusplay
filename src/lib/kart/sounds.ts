import { note, Synth } from "../sound/effects.ts";
import type { KartEvent } from "./engine.ts";

/** Every sound of a race: small wooden and woolly ones. The loud moments of a match are the console's own. */
type Make = (s: Synth) => void;
export const KART_SOUNDS: Record<Exclude<KartEvent["kind"], "tick" | "go" | "round" | "match"> | "danger", Make> = {
  bump: s => { s.tone(170, 70, 0.16, 0.24, { type: "triangle" }); s.puff(900, 300, 0.07, 0.14); },
  pin: s => { s.tone(260, 780, 0.3, 0.22, { type: "triangle" }); s.tone(1300, 1250, 0.35, 0.05); },
  land: s => { s.tone(150, 60, 0.16, 0.26, { type: "triangle" }); s.puff(700, 200, 0.12, 0.16); },
  spool: s => { s.tone(240, 120, 0.14, 0.24, { type: "triangle" }); s.tone(360, 200, 0.1, 0.12, { type: "triangle", delay: 0.05 }); },
  out: s => { s.puff(1800, 200, 0.4, 0.22); [3, 1, 0].forEach((n, i) => s.tone(note(n - 5), note(n - 5), 0.16, 0.18, { type: "triangle", delay: i * 0.1 })); },
  splash: s => { s.puff(700, 2400, 0.16, 0.26, { type: "bandpass" }); s.puff(1600, 300, 0.45, 0.2, { delay: 0.08 }); [520, 700, 460].forEach((f, i) => s.tone(f, f * 1.5, 0.07, 0.1, { delay: 0.25 + i * 0.1 })); },
  fast: s => { s.puff(900, 3200, 0.25, 0.14, { type: "bandpass", attack: 0.03 }); s.tone(note(3), note(8), 0.2, 0.12, { type: "triangle" }); },
  // A box opens: a few quick clicks and then a note
  box: s => { for (let i = 0; i < 6; i++) s.tone(note(i % 5), note(i % 5), 0.05, 0.08, { type: "triangle", delay: i * 0.11 }); s.tone(note(7), note(7), 0.2, 0.14, { type: "triangle", delay: 0.72 }); },
  yarn: s => { s.puff(500, 1300, 0.3, 0.26, { type: "bandpass", attack: 0.03 }); s.tone(220, 330, 0.18, 0.12, { type: "triangle" }); },
  button: s => { [900, 760, 860].forEach((f, i) => s.tone(f, f * 0.9, 0.05, 0.14, { type: "triangle", delay: i * 0.07 })); },
  elastic: s => { s.tone(180, 520, 0.12, 0.26, { type: "sawtooth" }); s.tone(520, 300, 0.3, 0.14, { type: "triangle", delay: 0.1 }); },
  drift: s => { s.tone(note(2), note(5), 0.16, 0.13, { type: "triangle" }); },
  cosy: s => { s.puff(500, 260, 0.2, 0.24); s.tone(note(0), note(2), 0.2, 0.14, { type: "triangle", delay: 0.05 }); },
  iron: s => { s.puff(5200, 2600, 0.7, 0.2, { type: "highpass", attack: 0.05 }); s.tone(note(-5), note(0), 0.4, 0.16, { type: "triangle" }); },
  moth: s => { for (let i = 0; i < 9; i++) s.puff(1500, 900, 0.05, 0.5, { type: "bandpass", delay: i * 0.06 }); },
  tangle: s => { [5, 3, 4, 1].forEach((n, i) => s.tone(note(n), note(n - 1), 0.1, 0.17, { type: "triangle", delay: i * 0.07 })); },
  skid: s => { s.tone(700, 1500, 0.28, 0.13, { type: "triangle" }); },
  flat: s => { s.tone(420, 60, 0.3, 0.26, { type: "triangle" }); s.puff(4200, 1500, 0.35, 0.16, { type: "highpass" }); },
  eaten: s => { for (let i = 0; i < 4; i++) s.puff(1100, 500, 0.06, 0.8, { type: "bandpass", q: 2, delay: i * 0.12 }); },
  pop: s => { s.tone(300, 900, 0.09, 0.22, { type: "triangle" }); s.puff(1500, 500, 0.12, 0.16); },
  // Wound up on the grid: a ratchet that gets quicker, then lets go
  rev: s => { [0, 0.09, 0.16, 0.22, 0.27].forEach((delay, i) => s.tone(320 + i * 60, 260 + i * 60, 0.04, 0.13, { type: "triangle", delay })); s.puff(600, 2200, 0.22, 0.14, { type: "bandpass", delay: 0.3 }); },
  // Somebody who is out throws a button: it rattles down, with a cheeky two notes
  heckle: s => { [1200, 950, 1050].forEach((f, i) => s.tone(f, f * 0.85, 0.05, 0.13, { type: "triangle", delay: i * 0.08 })); s.tone(note(4), note(4), 0.09, 0.13, { type: "triangle", delay: 0.28 }); s.tone(note(2), note(1), 0.18, 0.13, { type: "triangle", delay: 0.38 }); },
  // Not an event: somebody is about to be left behind. Two soft knocks
  danger: s => { [0, 0.16].forEach(delay => { s.tone(392, 370, 0.11, 0.15, { type: "triangle", delay }); s.puff(800, 400, 0.04, 0.08, { delay }); }); },
};

/**
 * The tune under the race: plucked strings, eight bars, then the same with a second voice. It goes a little faster when the lead
 * that wins gets smaller. Notes are planned a moment ahead, so a slow picture never makes it stumble.
 */
const BARS = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]]; // C, A minor, F, G: half steps above C3
const TUNE = [
  [16, null, 19, null, 24, null, 19, 16], [17, 16, 14, null, 12, null, null, null], [21, null, 17, null, 21, 24, 21, 17], [19, null, 23, 19, 14, null, null, 19],
  [16, null, 19, null, 24, null, 26, 28], [24, null, 21, null, 16, null, null, 21], [21, 19, 17, null, 12, 14, 17, 21], [19, null, 14, null, 12, null, null, null],
];
export class RaceTune {
  private next = 0; private step = 0;
  stop() { this.next = 0; this.step = 0; }
  /** Call for every picture. hurry: 0 … 1. */
  play(way: { ctx: AudioContext; out: AudioNode } | null, hurry: number) {
    if (!way) { this.next = 0; return; }
    const { ctx, out } = way, now = ctx.currentTime; if (this.next < now) this.next = now + 0.06;
    while (this.next < now + 0.2) { this.pluck(ctx, out, this.next, this.step); this.next += 60 / (126 + 26 * hurry) / 2 * (this.step % 2 ? 0.92 : 1.08); this.step = (this.step + 1) % 128; }
  }
  private pluck(ctx: AudioContext, out: AudioNode, t: number, i: number) {
    const bar = (i >> 3) % 8, beat = i % 8, chord = BARS[bar % 4], hz = (n: number) => 130.81 * 2 ** (n / 12);
    const string = (f: number, vol: number, len: number, type: OscillatorType = "triangle") => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
    };
    if (beat % 4 === 0) string(hz(chord[beat ? 2 : 0] - 12), 0.11, 0.26);
    if (beat % 4 === 2) for (const n of chord) string(hz(n), 0.026, 0.12);
    const n = TUNE[bar][beat]; if (n !== null) { string(hz(n), 0.055, 0.2); if (i >= 64) string(hz(n + (beat % 4 ? 12 : 7)), 0.018, 0.16, "sine"); }
  }
}
