import { sound } from "@/lib/sound/console";
import { note, Synth, type SoundName } from "@/lib/sound/effects";
import type { DotsEngine, Happening } from "./engine";

const SAME: Partial<Record<Happening["n"], [SoundName, number]>> = { sail: ["splash", 0.5], fallen: ["crash", 1], start: ["go", 1], pick: ["round", 1], win: ["win", 1], hurry: ["hurry", 1] };
/** The tune under the match: four bars, each with its bass note and the notes the melody may use, as steps of the console's scale. */
const BARS = [{ bass: -10, notes: [0, 2, 3, 5] }, { bass: -8, notes: [2, 3, 5, 7] }, { bass: -11, notes: [-1, 1, 3, 4] }, { bass: -9, notes: [1, 2, 4, 6] }];
const rand = (n: number) => { const v = Math.sin(n * 91.7) * 43758.5453; return v - Math.floor(v); };

/** The sound of Dot World. The console has a few sounds already; everything about land, building and war is made here. */
export class DotsAudio {
  private synth: Synth | null = null; private ctx: AudioContext | null = null;
  private streak = 0; private lastPop = 0; private skip = 0;
  private next = 0; private step = 0; private tense = 0;

  private get s() {
    const way = sound.way; if (!way) return null;
    if (this.ctx !== way.ctx) { this.ctx = way.ctx; this.synth = new Synth(way.ctx, way.out); this.next = 0; }
    this.synth!.at = way.ctx.currentTime; return this.synth!;
  }
  play(e: Happening, g: DotsEngine) {
    const known = SAME[e.n]; if (known) { sound.play(known[0], { v: known[1] }); return; }
    const who = e.who !== undefined ? g.nations[e.who] : undefined, person = !!who && !who.cpu, now = this.ctx?.currentTime ?? 0;
    if (e.n === "take") {
      // Land pops into a colour, each dot a step higher than the one before. Computer nations pop too, but softly and not every dot.
      if (!person && this.skip++ % 4) return; if (now - this.lastPop < 0.05 || !sound.fits("dots-pop")) return; const s = this.s; if (!s) return;
      this.streak = now - this.lastPop < 0.4 ? Math.min(14, this.streak + 1) : 0; this.lastPop = now; const f = note(this.streak - 2);
      s.tone(f, f * 1.25, 0.07, person ? 0.09 : 0.035, { type: "triangle" }); return;
    }
    // What only one player needs to hear is left out for computer nations.
    if (!person && (e.n === "making" || e.n === "ready" || e.n === "unit" || e.n === "march" || e.n === "won" || e.n === "lost" || e.n === "unlock" || e.n === "no")) return;
    if (e.n === "no" || !sound.fits(`dots-${e.n}`, e.n === "burst" || e.n === "open" || e.n === "ready" || e.n === "built")) return; const s = this.s; if (!s) return;
    const v = person ? 1 : 0.5;
    if (e.n === "making") { for (const d of [0, 0.13]) s.puff(1300, 500, 0.05, 0.16, { type: "bandpass", q: 2, delay: d, attack: 0.002 }); }
    else if (e.n === "ready") s.tune([2, 4, 7], 0.085, 0.2, 0.2);
    else if (e.n === "built") { s.tone(150, 42, 0.3, 0.45 * v, { type: "triangle", attack: 0.004 }); s.puff(900, 110, 0.22, 0.3 * v, { attack: 0.004 }); s.tone(note(0), note(0), 0.16, 0.08 * v, { type: "triangle", delay: 0.05 }); }
    else if (e.n === "unit") s.tone(note(4), note(5), 0.08, 0.1, { type: "triangle" });
    else if (e.n === "march") { for (const d of [0, 0.14, 0.28]) s.tone(118, 84, 0.09, 0.22, { type: "triangle", delay: d, attack: 0.003 }); }
    else if (e.n === "fight") { if (e.what === "tank") { s.tone(96, 38, 0.26, 0.3, { type: "triangle", attack: 0.004 }); s.puff(700, 120, 0.18, 0.2, { attack: 0.004 }); } for (const d of [0, 0.07, 0.15]) s.puff(2400, 1000, 0.035, 0.15, { type: "bandpass", q: 1.5, delay: d + Math.random() * 0.03, attack: 0.002, pan: Math.random() - 0.5 }); }
    else if (e.n === "shot") { s.tone(880, 240, 0.12, 0.13, { type: "triangle", attack: 0.003 }); s.puff(3000, 900, 0.05, 0.12, { type: "bandpass", q: 2, attack: 0.002 }); }
    else if (e.n === "burst") { const big = e.what === "hq" ? 1.6 : 1; s.puff(2200, 90, 0.5 * big, 0.42, { attack: 0.004 }); s.tone(170, 36, 0.45 * big, 0.38, { type: "triangle", attack: 0.004 }); for (const d of [0.12, 0.2, 0.31]) s.puff(1800, 600, 0.05, 0.12, { type: "bandpass", delay: d, pan: Math.random() - 0.5 }); }
    else if (e.n === "won") s.tune([1, 4], 0.08, 0.16, 0.15);
    else if (e.n === "lost") { s.tone(note(-2), note(-3), 0.2, 0.2, { type: "triangle", attack: 0.01 }); s.tone(note(-4), note(-5), 0.3, 0.2, { type: "triangle", delay: 0.18, attack: 0.01 }); }
    else if (e.n === "unlock") s.tune([5, 7, 9], 0.055, 0.12, 0.13);
    else if (e.n === "open") { for (const [d, f] of [[0, 196], [0.5, 196], [1, 262]] as const) { s.tone(f, f, d === 1 ? 0.9 : 0.4, 0.26, { type: "sawtooth", delay: d, attack: 0.04 }); s.tone(f * 1.5, f * 1.5, d === 1 ? 0.9 : 0.4, 0.1, { type: "triangle", delay: d, attack: 0.04 }); } }
  }

  /** The music: a soft bass and a plucked tune that is written here, note by note. It gets faster and fuller when armies fight and near the end. */
  music(g: DotsEngine, dt: number) {
    const way = sound.way; if (!way || g.phase !== "playing") { this.next = 0; return; }
    const fights = g.armies.reduce((n, a) => n + (a.hot > 0 ? 1 : 0), 0), end = g.clock < 60 ? 1 : g.clock < 180 ? 0.5 : 0, want = Math.min(1, Math.max(end, fights / 5, g.truce > 0 ? 0 : 0.25));
    this.tense += (want - this.tense) * Math.min(1, dt * 0.25);
    if (this.ctx !== way.ctx) { this.ctx = way.ctx; this.synth = new Synth(way.ctx, way.out); this.next = 0; }
    const s = this.synth!, now = way.ctx.currentTime, beat = 60 / (88 + this.tense * 44) / 2; if (this.next < now) this.next = now + 0.05;
    while (this.next < now + 0.2) {
      const i = this.step++, at = i % 8, bar = BARS[Math.floor(i / 8) % 4], phrase = Math.floor(i / 32) % 4, t = this.tense; s.at = this.next;
      if (at === 0 || (at === 5 && t > 0.3) || (at === 3 && t > 0.7)) { const f = note(bar.bass); s.tone(f, f, beat * 2.2, 0.09, { type: "triangle", attack: 0.02 }); }
      // The same four bars come back, a little different every other time, so it is a tune and not a row of chance notes.
      const seed = at + Math.floor(i / 8) % 4 * 8 + (phrase % 2) * 100, plays = rand(seed + 7) < 0.42 + t * 0.3 || at === 0;
      if (plays) { const f = note(bar.notes[Math.floor(rand(seed) * bar.notes.length)] + (t > 0.6 && at % 4 === 2 ? 5 : 0)); s.tone(f, f, beat * 1.6, 0.045 + t * 0.02, { type: "triangle", pan: at % 2 ? 0.3 : -0.3 }); s.tone(f * 2, f * 2, beat * 0.8, 0.012, { pan: at % 2 ? 0.3 : -0.3 }); }
      if (t > 0.35 && at % 2 === 1) s.puff(5200, 3000, 0.03, 0.018 + t * 0.02, { type: "highpass", attack: 0.002 });
      if (t > 0.6 && at % 4 === 0) s.tone(70, 40, 0.12, 0.12, { type: "sine", attack: 0.003 });
      this.next += beat;
    }
  }
  /** While the game is paused or gone nothing is lined up. */
  rest() { this.next = 0; }
}
