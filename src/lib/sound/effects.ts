// Every short effect of the console, made in code. The same recipes run live and in an OfflineAudioContext, which is how their loudness is measured.
// Notes come from one scale (C major pentatonic), so sounds that overlap still fit together.

export interface SoundOptions { /** -1 left … 1 right */ pan?: number; /** 0 … 1 */ v?: number; /** steps up the scale */ step?: number }
type Make = (s: Synth, o: Required<SoundOptions>) => void;
/** gap: ms before the same sound may play again. most: how many of it at once. rank 0 makes way first, rank 2 always plays. len: seconds. */
export interface Effect { gap: number; most: number; rank: 0 | 1 | 2; len: number; make: Make }

const SCALE = [0, 2, 4, 7, 9];
/** Frequency of a step on the scale; 0 is C5. */
export const note = (step: number) => 523.25 * 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);

/** Two building blocks: a tone that may glide and a puff of filtered noise. Soft attack, no hard edges. */
export class Synth {
  /** When the next sound starts, on the context's clock. */
  at = 0;
  private c: BaseAudioContext;
  private out: AudioNode;
  private noise: AudioBuffer;
  constructor(c: BaseAudioContext, out: AudioNode) {
    this.c = c; this.out = out;
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  private shape(source: AudioScheduledSourceNode, last: AudioNode, t: number, dur: number, vol: number, pan: number, attack: number) {
    const g = this.c.createGain(), p = this.c.createStereoPanner();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    p.pan.value = pan * 0.6; // nobody sits exactly in the middle of the sofa
    last.connect(g).connect(p).connect(this.out); source.start(t); source.stop(t + dur + 0.02);
  }
  tone(f0: number, f1: number, dur: number, vol: number, { type = "sine" as OscillatorType, delay = 0, pan = 0, attack = 0.006 } = {}) {
    const t = this.at + delay, o = this.c.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    this.shape(o, o, t, dur, vol, pan, attack);
  }
  puff(f0: number, f1: number, dur: number, vol: number, { type = "lowpass" as BiquadFilterType, delay = 0, pan = 0, q = 0.8, attack = 0.006 } = {}) {
    const t = this.at + delay, s = this.c.createBufferSource(), f = this.c.createBiquadFilter();
    s.buffer = this.noise; s.loop = true; s.loopStart = Math.random() * 0.5; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    this.shape(s, f, t, dur, vol, pan, attack); s.connect(f);
  }
  /** Soft bell-like notes, one after another. */
  tune(steps: number[], each: number, dur: number, vol: number, pan = 0) {
    steps.forEach((step, i) => {
      const last = i === steps.length - 1, f = note(step), len = last ? dur * 2 : dur;
      this.tone(f, f, len, vol, { type: "triangle", delay: i * each, pan });
      this.tone(f * 2, f * 2, len * 0.6, vol * 0.25, { delay: i * each, pan });
    });
  }
}

const table = {
  // ── The same in every game ──
  tick: { gap: 200, most: 1, rank: 2, len: 0.15, make: s => { s.tone(note(0), note(0), 0.14, 0.3, { type: "triangle" }); } },
  go: { gap: 300, most: 1, rank: 2, len: 0.45, make: s => { s.tone(note(5), note(5), 0.4, 0.3, { type: "triangle" }); s.tone(note(3), note(3), 0.4, 0.16, { type: "triangle" }); } },
  /** The last seconds of a round. */
  hurry: { gap: 300, most: 1, rank: 1, len: 0.1, make: s => { s.tone(note(3), note(3), 0.09, 0.16, { type: "triangle" }); } },
  round: { gap: 800, most: 1, rank: 2, len: 0.8, make: s => { s.tune([0, 2, 3, 5], 0.09, 0.26, 0.24); } },
  win: { gap: 1500, most: 1, rank: 2, len: 1.7, make: s => { s.tune([0, 2, 3, 5, 3, 5, 7], 0.13, 0.36, 0.26); s.tone(note(-5), note(-5), 1.3, 0.14, { type: "triangle", delay: 0.52, attack: 0.05 }); s.tone(note(-3), note(-3), 1.2, 0.1, { type: "triangle", delay: 0.65, attack: 0.05 }); } },
  draw: { gap: 800, most: 1, rank: 2, len: 0.6, make: s => { s.tune([2, 0], 0.16, 0.24, 0.22); } },
  // ── SlitherPlay ──
  eat: { gap: 120, most: 2, rank: 0, len: 0.08, make: (s, o) => { const f = note(3 + o.step); s.tone(f, f * 1.15, 0.07, 0.07, { pan: o.pan }); } },
  gold: { gap: 120, most: 2, rank: 1, len: 0.22, make: (s, o) => { s.tone(note(5), note(5), 0.12, 0.12, { type: "triangle", pan: o.pan }); s.tone(note(8), note(8), 0.16, 0.12, { type: "triangle", delay: 0.06, pan: o.pan }); } },
  crash: { gap: 130, most: 3, rank: 1, len: 0.45, make: (s, o) => { s.puff(1800, 160, 0.35, 0.32, { pan: o.pan }); s.tone(330, 90, 0.42, 0.26, { type: "triangle", pan: o.pan }); } },
  /** Somebody was cut off: +100. */
  cut: { gap: 200, most: 2, rank: 1, len: 0.4, make: (s, o) => { s.tone(note(3), note(3), 0.12, 0.17, { type: "triangle", delay: 0.12, pan: o.pan }); s.tone(note(6), note(6), 0.22, 0.17, { type: "triangle", delay: 0.2, pan: o.pan }); } },
  /** A box is opened: something good. */
  box: { gap: 150, most: 2, rank: 1, len: 0.35, make: (s, o) => { s.puff(900, 2600, 0.08, 0.14, { type: "bandpass", pan: o.pan }); s.tune([3, 5, 8], 0.055, 0.12, 0.15, o.pan); } },
  /** Bought with a piece of the tail. */
  buy: { gap: 150, most: 2, rank: 1, len: 0.3, make: (s, o) => { s.tone(note(5), note(2), 0.1, 0.14, { type: "triangle", pan: o.pan }); s.tone(note(7), note(7), 0.16, 0.14, { type: "triangle", delay: 0.09, pan: o.pan }); } },
  /** The blaster: short and bright, because it comes in rows. */
  shot: { gap: 70, most: 3, rank: 1, len: 0.15, make: (s, o) => { s.tone(1180, 210, 0.11, 0.17, { type: "triangle", pan: o.pan, attack: 0.002 }); s.tone(150, 70, 0.08, 0.16, { type: "triangle", pan: o.pan, attack: 0.002 }); s.puff(4200, 900, 0.05, 0.16, { pan: o.pan, attack: 0.002 }); } },
  /** A thump, and the slide that loads it again. */
  shotgun: { gap: 110, most: 2, rank: 1, len: 0.5, make: (s, o) => { s.puff(3000, 180, 0.24, 0.4, { pan: o.pan, attack: 0.002 }); s.tone(170, 48, 0.22, 0.34, { type: "triangle", pan: o.pan, attack: 0.002 }); s.puff(2100, 1500, 0.04, 0.12, { type: "bandpass", q: 3, delay: 0.3, pan: o.pan, attack: 0.002 }); s.puff(1500, 2300, 0.04, 0.12, { type: "bandpass", q: 3, delay: 0.39, pan: o.pan, attack: 0.002 }); } },
  laser: { gap: 110, most: 2, rank: 1, len: 0.45, make: (s, o) => { s.tone(2100, 260, 0.34, 0.14, { type: "triangle", pan: o.pan, attack: 0.002 }); s.tone(1040, 130, 0.4, 0.16, { pan: o.pan, attack: 0.002 }); s.puff(6500, 2200, 0.18, 0.1, { type: "bandpass", q: 2, pan: o.pan, attack: 0.002 }); } },
  /** A rocket leaves: a push of air that rises. The bang is `boom`. */
  rocket: { gap: 110, most: 2, rank: 1, len: 0.6, make: (s, o) => { s.puff(420, 2400, 0.55, 0.3, { type: "bandpass", pan: o.pan, attack: 0.03 }); s.tone(110, 62, 0.2, 0.3, { type: "triangle", pan: o.pan, attack: 0.003 }); } },
  /** A shot has hit, or a mine took a tail. */
  snip: { gap: 110, most: 2, rank: 1, len: 0.2, make: (s, o) => { s.puff(2400, 600, 0.09, 0.22, { type: "bandpass", q: 2, pan: o.pan }); s.tone(260, 140, 0.16, 0.2, { type: "triangle", pan: o.pan }); } },
  /** A mine is laid. */
  drop: { gap: 120, most: 2, rank: 0, len: 0.14, make: (s, o) => { s.tone(200, 120, 0.12, 0.2, { type: "triangle", pan: o.pan }); } },
  boom: { gap: 140, most: 2, rank: 2, len: 0.7, make: (s, o) => { s.puff(1400, 90, 0.6, 0.42, { pan: o.pan, attack: 0.004 }); s.tone(140, 38, 0.55, 0.4, { type: "triangle", pan: o.pan, attack: 0.004 }); } },
  // ── PongArena ──
  hit: { gap: 60, most: 2, rank: 1, len: 0.12, make: (s, o) => { const f = 330 + 260 * o.v; s.tone(f, f * 0.94, 0.11, 0.3, { type: "triangle", pan: o.pan }); s.puff(1600, 700, 0.03, 0.12, { pan: o.pan, attack: 0.002 }); } },
  wall: { gap: 60, most: 2, rank: 0, len: 0.08, make: (s, o) => { s.tone(210, 190, 0.08, 0.2, { type: "triangle", pan: o.pan }); } },
  point: { gap: 300, most: 1, rank: 2, len: 0.5, make: (s, o) => { s.tune([2, 5], 0.1, 0.2, 0.26, o.pan); } },
  serve: { gap: 300, most: 1, rank: 1, len: 0.12, make: s => { s.tone(note(0), note(0), 0.1, 0.14, { type: "triangle" }); } },
  // ── DashZone ──
  jump: { gap: 55, most: 3, rank: 0, len: 0.12, make: (s, o) => { const f = 300 * 2 ** (o.step / 12); s.tone(f, f * 1.7, 0.11, 0.15, { type: "triangle" }); } },
  smash: { gap: 110, most: 3, rank: 1, len: 0.4, make: s => { s.puff(2400, 220, 0.3, 0.34); s.tone(200, 55, 0.32, 0.36, { type: "triangle" }); } },
  // ── PolarBash ──
  dash: { gap: 80, most: 3, rank: 0, len: 0.25, make: (s, o) => { s.puff(500, 1700, 0.22, 0.42, { type: "bandpass", pan: o.pan, attack: 0.03 }); } },
  bump: { gap: 90, most: 3, rank: 1, len: 0.25, make: (s, o) => { s.tone(170, 60, 0.22, 0.4, { type: "triangle", pan: o.pan }); s.puff(1200, 300, 0.09, 0.22, { pan: o.pan }); } },
  crack: { gap: 260, most: 2, rank: 0, len: 0.14, make: (s, o) => { s.puff(2600, 1100, 0.05, 0.36, { type: "bandpass", q: 3, pan: o.pan }); s.puff(1900, 700, 0.07, 0.32, { type: "bandpass", q: 3, delay: 0.06, pan: o.pan }); } },
  splash: { gap: 200, most: 2, rank: 1, len: 0.75, make: (s, o) => { s.tone(620, 130, 0.25, 0.18, { pan: o.pan }); s.puff(2600, 350, 0.65, 0.4, { delay: 0.08, pan: o.pan, attack: 0.03 }); } },
  fish: { gap: 200, most: 1, rank: 1, len: 0.4, make: (s, o) => { s.tune([5, 7, 8], 0.06, 0.14, 0.15, o.pan); } },
  danger: { gap: 2000, most: 1, rank: 2, len: 1, make: s => { for (const d of [0, 0.32]) s.tone(note(-2), note(-3), 0.28, 0.28, { type: "triangle", delay: d, attack: 0.02 }); } },
  // ── Menus: quiet ──
  move: { gap: 45, most: 2, rank: 0, len: 0.06, make: s => { s.tone(note(3), note(3), 0.05, 0.08); } },
  pick: { gap: 120, most: 1, rank: 1, len: 0.25, make: s => { s.tone(note(3), note(3), 0.08, 0.12, { type: "triangle" }); s.tone(note(5), note(5), 0.16, 0.12, { type: "triangle", delay: 0.06 }); } },
  back: { gap: 120, most: 1, rank: 1, len: 0.25, make: s => { s.tone(note(3), note(3), 0.08, 0.1, { type: "triangle" }); s.tone(note(0), note(0), 0.16, 0.1, { type: "triangle", delay: 0.06 }); } },
  join: { gap: 250, most: 1, rank: 1, len: 0.3, make: s => { s.tone(note(0), note(0), 0.1, 0.12, { type: "triangle" }); s.tone(note(2), note(2), 0.18, 0.12, { type: "triangle", delay: 0.08 }); } },
  leave: { gap: 250, most: 1, rank: 1, len: 0.3, make: s => { s.tone(note(2), note(2), 0.1, 0.1, { type: "triangle" }); s.tone(note(-2), note(-2), 0.18, 0.1, { type: "triangle", delay: 0.08 }); } },
  /** Answers a turn of the volume knob, so it is as loud as a normal effect. */
  volume: { gap: 60, most: 2, rank: 2, len: 0.12, make: s => { s.tone(note(2), note(2), 0.11, 0.26, { type: "triangle" }); } },
} satisfies Record<string, Effect>;

export type SoundName = keyof typeof table;
export const EFFECTS: Record<SoundName, Effect> = table;
/** What a game calls when something can be heard. */
export type OnSound = (name: SoundName, options?: SoundOptions) => void;

/** Eight people at once: decides which sounds still fit, so a busy moment stays clear and never gets louder and louder. */
export class Crowd {
  static readonly MOST = 8;
  private on: { name: string; end: number }[] = [];
  private last = new Map<string, number>();
  /** `now` in seconds. */
  allow(name: string, now: number, { gap, most, rank, len }: Pick<Effect, "gap" | "most" | "rank" | "len">) {
    this.on = this.on.filter(s => s.end > now);
    if (now - (this.last.get(name) ?? -Infinity) < gap / 1000 || this.on.filter(s => s.name === name).length >= most) return false;
    if (rank < 2 && this.on.length >= (rank ? Crowd.MOST : Crowd.MOST - 3)) return false;
    this.last.set(name, now); this.on.push({ name, end: now + len });
    return true;
  }
  get size() { return this.on.length; }
}

/** The way out for every effect: a soft roof on the highs, and a limiter so many sounds together stay as loud as one big one. */
export function chain(c: BaseAudioContext, to: AudioNode): GainNode {
  const input = c.createGain(), roof = c.createBiquadFilter(), limit = c.createDynamicsCompressor();
  roof.type = "lowpass"; roof.frequency.value = 7000; roof.Q.value = 0.5;
  limit.threshold.value = -10; limit.knee.value = 6; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.15;
  input.connect(roof).connect(limit).connect(to);
  return input;
}
export function perform(synth: Synth, name: SoundName, o: SoundOptions = {}) { EFFECTS[name].make(synth, { pan: 0, v: 0.5, step: 0, ...o }); }
