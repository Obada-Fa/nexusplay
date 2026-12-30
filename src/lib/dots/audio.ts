import { sound } from "@/lib/sound/console";
import { note, Synth, type SoundName } from "@/lib/sound/effects";
import type { DotsEngine, Happening } from "./engine";

const SAME: Partial<Record<Happening["n"], [SoundName, number]>> = { start: ["go", 1], win: ["win", 1], hurry: ["hurry", 1] };
/** The tune under the match: four bars, each with its bass note and the notes the melody may use, as steps of the console's scale. */
const BARS = [{ bass: -10, notes: [0, 2, 3, 5] }, { bass: -8, notes: [2, 3, 5, 7] }, { bass: -11, notes: [-1, 1, 3, 4] }, { bass: -9, notes: [1, 2, 4, 6] }];
const rand = (n: number) => { const v = Math.sin(n * 91.7) * 43758.5453; return v - Math.floor(v); };

/** The sound of Dot World. The console has a few sounds already; everything about land and war is made here. */
export class DotsAudio {
  private synth: Synth | null = null; private ctx: AudioContext | null = null;
  private streak = 0; private lastPop = 0;
  private next = 0; private step = 0; private tense = 0;

  private get s() {
    const way = sound.way; if (!way) return null;
    if (this.ctx !== way.ctx) { this.ctx = way.ctx; this.synth = new Synth(way.ctx, way.out); this.next = 0; }
    this.synth!.at = way.ctx.currentTime; return this.synth!;
  }
  play(e: Happening, g: DotsEngine) {
    const known = SAME[e.n]; if (known) { sound.play(known[0], { v: known[1] }); return; }
    const who = e.who !== undefined ? g.nations[e.who] : undefined, person = !!who && !who.cpu, now = this.ctx?.currentTime ?? 0, v = person ? 1 : 0.5;
    // Left and right as on the map.
    const pan = e.x !== undefined ? Math.max(-1, Math.min(1, e.x / g.world.w * 2 - 1)) : 0;
    if (e.n === "take") {
      // A land pops into a colour, each one a step higher than the one before. Computer nations pop softly.
      if (now - this.lastPop < 0.05 || !sound.fits("dots-pop")) return; const s = this.s; if (!s) return;
      this.streak = now - this.lastPop < 1.2 ? Math.min(12, this.streak + 1) : 0; this.lastPop = now; const f = note(this.streak - 2);
      s.tone(f, f * 1.25, 0.1, 0.16 * v, { type: "triangle", pan }); s.tone(f * 2, f * 2, 0.06, 0.04 * v, { delay: 0.05, pan }); return;
    }
    if (e.n === "count") { this.s?.tone(note(0), note(0), 0.16, 0.2, { type: "triangle" }); return; }
    if (e.n === "no") { if (person && sound.fits("dots-no")) this.s?.tone(180, 140, 0.09, 0.12, { type: "triangle" }); return; }
    // What only matters to the two it happens to is heard when one of them is a person.
    const ours = person || (e.by !== undefined && !g.nations[e.by]?.cpu);
    if ((e.n === "wall" || e.n === "rush") && !person) return; if ((e.n === "charge" || e.n === "block" || e.n === "cut" || e.n === "cutoff") && !ours) return;
    if (!sound.fits(`dots-${e.n}`, e.n === "beaten" || e.n === "crown" || e.n === "cannon" || e.n === "king" || e.n === "bounty" || e.n === "charge" || e.n === "block" || e.n === "cutoff")) return; const s = this.s; if (!s) return;
    if (e.n === "fight") { for (const d of [0, 0.07, 0.15, 0.24]) s.puff(2400, 1000, 0.035, 0.15, { type: "bandpass", q: 1.5, delay: d + Math.random() * 0.03, attack: 0.002, pan: pan + Math.random() * 0.4 - 0.2 }); }
    else if (e.n === "beaten") { s.puff(2200, 90, 0.5, 0.42, { attack: 0.004, pan }); s.tone(170, 36, 0.45, 0.38, { type: "triangle", attack: 0.004, pan }); for (const d of [0.12, 0.2, 0.31]) s.puff(1800, 600, 0.05, 0.12, { type: "bandpass", delay: d, pan: Math.random() - 0.5 }); }
    else if (e.n === "back") s.tune([0, 2, 4], 0.07, 0.14, 0.14 * v);
    else if (e.n === "lost") { s.puff(1800, 200, 0.25, 0.22 * v, { attack: 0.004, pan }); s.tone(150, 60, 0.25, 0.2 * v, { type: "triangle", attack: 0.004, pan }); }
    // From behind: two hard, quick blows. Loud when a person is in it.
    else if (e.n === "behind") { const mine = person || (e.by !== undefined && !g.nations[e.by]?.cpu), k = mine ? 1 : 0.35; for (const d of [0, 0.09]) { s.puff(3200, 700, 0.06, 0.3 * k, { type: "bandpass", q: 1.2, delay: d, attack: 0.002, pan }); s.tone(260, 90, 0.1, 0.22 * k, { type: "triangle", delay: d, attack: 0.002, pan }); } }
    else if (e.n === "cannon") { s.tone(120, 28, 0.6, 0.5, { type: "triangle", attack: 0.003, pan }); s.puff(1400, 80, 0.55, 0.45, { attack: 0.003, pan }); }
    // A capital falls: a long fall and three heavy notes.
    else if (e.n === "crown") { s.tone(note(7), note(-5), 0.5, 0.2, { type: "triangle" }); s.tune([-7, -5, -3], 0.13, 0.3, 0.26); s.puff(1600, 100, 0.6, 0.3, { attack: 0.004, pan }); }
    else if (e.n === "alarm") { for (const d of [0, 0.16, 0.32]) s.tone(note(6), note(6), 0.09, 0.14 * v, { type: "square", delay: d }); }
    // Something comes down: a whistle that falls, and a soft thud.
    else if (e.n === "drop") { s.tone(note(14), note(2), 0.45, 0.1, { type: "sine", pan }); s.tone(140, 70, 0.14, 0.2, { type: "triangle", delay: 0.42, attack: 0.004, pan }); }
    else if (e.n === "pick") s.tune([2, 4, 7, 9], 0.06, 0.12, 0.16 * v);
    // The crown changes heads: a short fanfare. Its wearer is beaten: coins.
    else if (e.n === "king") s.tune([4, 4, 7, 11], 0.11, 0.24, 0.2);
    else if (e.n === "bounty") s.tune([7, 11, 9, 14, 16], 0.055, 0.12, 0.2);
    // The shield wall closes: wood on wood. A charge sets off: a rising rush. It hits: one heavy blow. It breaks on a wall: a ring of metal.
    else if (e.n === "wall") { for (const d of [0, 0.06]) s.puff(700, 240, 0.07, 0.2, { type: "bandpass", q: 2, delay: d, attack: 0.002, pan }); s.tone(120, 80, 0.12, 0.18, { type: "triangle", attack: 0.003, pan }); }
    else if (e.n === "rush") { s.puff(500, 2600, 0.4, 0.14, { type: "bandpass", q: 1.2, attack: 0.12, pan }); s.tone(note(-3), note(4), 0.35, 0.09, { type: "triangle", attack: 0.08, pan }); }
    else if (e.n === "charge") { s.tone(150, 34, 0.4, 0.45, { type: "triangle", attack: 0.002, pan }); s.puff(2600, 160, 0.3, 0.4, { attack: 0.002, pan }); for (const d of [0.08, 0.15]) s.puff(3000, 900, 0.05, 0.16, { type: "bandpass", delay: d, pan }); }
    else if (e.n === "block") { for (const [f, d] of [[note(9), 0], [note(13), 0.02]]) s.tone(f, f * 0.99, 0.5, 0.16, { type: "triangle", delay: d, attack: 0.002, pan }); s.puff(4200, 1800, 0.08, 0.3, { type: "bandpass", q: 3, attack: 0.001, pan }); }
    // A line is cut: a quick snip. Lands are cut off: two notes that fall.
    else if (e.n === "cut") { for (const d of [0, 0.05]) s.puff(5200, 2600, 0.025, 0.14, { type: "highpass", delay: d, attack: 0.001, pan }); }
    else if (e.n === "cutoff") s.tune([5, 0, -4], 0.12, 0.26, 0.2);
    else if (e.n === "send") { for (const d of [0, 0.1, 0.2]) s.tone(110, 70, 0.07, 0.2 * v, { type: "triangle", delay: d, attack: 0.003, pan }); }
    else if (e.n === "guard") { s.tone(150, 60, 0.2, 0.3 * v, { type: "triangle", attack: 0.004, pan }); s.puff(900, 200, 0.12, 0.16 * v, { attack: 0.004, pan }); }
  }

  /** The music: a soft bass and a plucked tune that is written here, note by note. It gets faster and fuller when armies fight and near the end. */
  music(g: DotsEngine, dt: number) {
    const way = sound.way; if (!way || g.phase !== "playing") { this.next = 0; return; }
    const fights = g.nations.reduce((n, a) => n + (a.hot > 0 ? 1 : 0), 0), end = g.clock < 30 ? 1 : g.clock < 60 ? 0.6 : 0, want = Math.min(1, Math.max(end, fights / 3, 0.3));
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
