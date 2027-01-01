import { note, Synth } from "../sound/effects.ts";
import type { EventKind } from "./engine.ts";

/** Every sound of Clay Crew: soft, round and a little silly. The loud moments are the console's own. */
type Make = (s: Synth) => void;
export const COMMON = { count: "tick", go: "go", clear: "win", over: "win" } as const;
export const CREW_SOUNDS: Record<Exclude<EventKind, keyof typeof COMMON>, Make> = {
  jump: s => { s.tone(260, 520, 0.13, 0.16, { type: "triangle" }); },
  land: s => { s.tone(150, 70, 0.1, 0.2, { type: "triangle" }); s.puff(600, 200, 0.07, 0.12); },
  oof: s => { s.tone(190, 110, 0.2, 0.22, { type: "sawtooth" }); s.puff(700, 300, 0.12, 0.1); },
  grab: s => { s.tone(240, 420, 0.1, 0.18, { type: "triangle" }); s.tone(420, 560, 0.1, 0.14, { type: "triangle", delay: 0.08 }); },
  throw: s => { s.puff(500, 2400, 0.28, 0.2, { type: "bandpass", attack: 0.03 }); s.tone(300, 900, 0.3, 0.14, { type: "triangle" }); },
  key: s => { s.tune([5, 7, 9, 10], 0.07, 0.2, 0.18); },
  door: s => { s.tone(90, 60, 0.5, 0.28, { type: "triangle" }); s.puff(400, 1500, 0.5, 0.18, { type: "bandpass", attack: 0.08 }); s.tune([3, 5, 7], 0.1, 0.24, 0.16); },
  enter: s => { s.tone(note(3), note(6), 0.16, 0.18, { type: "triangle" }); s.puff(900, 300, 0.2, 0.1); },
  press: s => { s.tone(320, 180, 0.07, 0.24, { type: "triangle" }); s.tone(520, 520, 0.09, 0.12, { type: "triangle", delay: 0.07 }); },
  release: s => { s.tone(180, 320, 0.07, 0.18, { type: "triangle" }); },
  crate: s => { s.tone(110, 45, 0.28, 0.32, { type: "triangle" }); s.puff(500, 120, 0.25, 0.26); },
  // A slide whistle all the way down
  fall: s => { s.tone(1000, 140, 0.85, 0.2, { type: "triangle" }); s.puff(500, 120, 0.25, 0.26, { delay: 0.85 }); },
  again: s => { s.tone(note(0), note(2), 0.14, 0.16, { type: "triangle" }); },
  stir: s => { s.tone(95, 150, 0.5, 0.3, { type: "sawtooth", attack: 0.08 }); s.tone(150, 110, 0.35, 0.22, { type: "sawtooth", delay: 0.45 }); },
  wake: s => { [0, 0.1].forEach(delay => s.tone(note(1) / 2, note(1) / 2, 0.16, 0.26, { type: "sawtooth", delay })); s.tone(note(4), note(4), 0.3, 0.2, { type: "triangle", delay: 0.2 }); },
  caught: s => { s.tone(120, 420, 0.25, 0.3, { type: "sawtooth" }); s.tone(700, 200, 0.7, 0.16, { type: "triangle", delay: 0.2 }); },
  load: s => { [0, 0.09, 0.17].forEach((delay, i) => s.tone(200 + i * 50, 150 + i * 50, 0.06, 0.2, { type: "triangle", delay })); },
  cannon: s => { s.tone(120, 32, 0.55, 0.5, { type: "triangle" }); s.puff(1800, 90, 0.6, 0.5); s.tone(400, 1200, 0.5, 0.1, { type: "triangle", delay: 0.05 }); },
  flag: s => { s.tune([0, 3, 5], 0.09, 0.22, 0.2); },
  swap: s => { [0, 1, 2, 3, 4, 5].forEach(i => s.tone(note(i % 2 ? 6 - i : i), note(i % 2 ? 7 - i : i + 1), 0.08, 0.16, { type: "triangle", delay: i * 0.06 })); },
  lamp: s => { s.tone(note(6), note(8), 0.14, 0.16, { type: "triangle" }); },
  puff: s => { s.puff(1600, 600, 0.16, 0.16, { type: "bandpass" }); },
};

/** The tune of the station: a bouncing bass and a small melody; it holds its breath while the alien is awake. */
const BARS = [0, 9, 5, 7], TUNE: (number | null)[][] = [
  [12, null, 16, 19, null, 16, null, 12], [21, null, 19, 16, null, null, 12, null], [17, null, 21, 24, null, 21, null, 17], [19, null, 17, 14, null, null, null, null],
  [12, null, 16, 19, null, 24, null, 23], [21, null, 24, 21, null, 19, 16, null], [17, 19, 21, null, 17, null, 14, null], [12, null, null, 7, 12, null, null, null],
];
export class CrewTune {
  private next = 0; private at = 0;
  stop() { this.next = 0; }
  play(way: { ctx: AudioContext; out: AudioNode } | null, hush: boolean, dark: boolean) {
    if (!way) { this.next = 0; return; }
    const { ctx, out } = way, now = ctx.currentTime; if (this.next < now) this.next = now + 0.06;
    while (this.next < now + 0.2) { if (!hush) this.pluck(ctx, out, this.next, this.at, dark); this.next += 60 / (dark ? 92 : 112) / 2 * (this.at % 2 ? 0.86 : 1.14); this.at = (this.at + 1) % 128; }
  }
  private pluck(ctx: AudioContext, out: AudioNode, t: number, i: number, dark: boolean) {
    const bar = (i >> 3) % 8, beat = i % 8, root = BARS[bar % 4], hz = (n: number) => 130.81 * 2 ** ((n - (dark ? 3 : 0)) / 12);
    const string = (f: number, vol: number, len: number, type: OscillatorType = "triangle") => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02); };
    if (beat === 0 || beat === 3 || beat === 6) string(hz(root - (beat === 3 ? 5 : 12)), 0.1, 0.24);
    if (beat === 2 || beat === 5) for (const n of [root + 4 - (root === 9 ? 1 : 0), root + 7]) string(hz(n), 0.024, 0.1);
    const n = TUNE[bar][beat]; if (n !== null && (i < 64 || i % 3)) string(hz(n + (dark ? -12 : 0)), 0.045, 0.2);
  }
}
