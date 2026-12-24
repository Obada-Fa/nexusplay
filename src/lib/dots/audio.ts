import { sound } from "@/lib/sound/console";
import { Synth, type SoundName } from "@/lib/sound/effects";
import type { Happening } from "./engine";

const SAME: Partial<Record<Happening["n"], [SoundName, number]>> = { base: ["pick", 1], city: ["pick", 1], mine: ["gold", 1], boom: ["smash", 1], stopped: ["hit", 1], ship: ["splash", 0.5], landing: ["bump", 1], fallen: ["crash", 1], start: ["go", 1], pick: ["round", 1], win: ["win", 1], hurry: ["hurry", 1] };

/** The console has most sounds already; only what flies and the atomic bomb are made here. */
export class DotsAudio {
  private synth: Synth | null = null; private ctx: AudioContext | null = null;
  play(e: Happening) {
    const known = SAME[e.n]; if (known) { sound.play(known[0], { v: known[1] }); return; }
    if (e.n === "take") return; // hundreds of these: they are only seen
    const way = sound.way, big = e.n !== "rocket"; if (!way || !sound.fits(`dots-${e.n}`, big)) return;
    if (this.ctx !== way.ctx) { this.ctx = way.ctx; this.synth = new Synth(way.ctx, way.out); }
    const s = this.synth!; s.at = way.ctx.currentTime;
    if (e.n === "rocket") s.puff(500, 2600, 0.7, 0.16, { type: "bandpass", attack: 0.08 });
    else if (e.n === "atom") { for (let i = 0; i < 3; i++) s.tone(330, 495, 0.5, 0.12, { type: "triangle", delay: i * 0.6, attack: 0.1 }); }
    else if (e.n === "bigboom") { s.puff(1400, 50, 2.6, 0.6, { attack: 0.02 }); s.tone(85, 30, 2, 0.4, { attack: 0.02 }); }
  }
}
