import type { Analysis } from "./analyse.ts";
import { rng } from "./types.ts";

// The songs that come with the game: written as notes and played by a small synthesizer, so there is no recording and no licence.
export interface Sound { t: number; kind: "kick" | "clap" | "hat" | "bass" | "pad" | "lead"; midi: number; len: number; vol: number }
/** One letter per four bars. i: intro, v: verse, c: chorus, b: break, o: ending. Riffs: scale steps per sixteenth, "." is silence. */
export interface Tune { id: string; title: string; mood: string; bpm: number; form: string; chords: number[][]; scale: number[]; root: number; riffs: string[]; kick: string; clap: string; hat: string; bass: string; wave: OscillatorType; soft: number }
const MINOR = [0, 2, 3, 5, 7, 8, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11], FIVE = [0, 3, 5, 7, 10];
export const TUNES: Tune[] = [
  { id: "neon", title: "Neon Steps", mood: "Night drive", bpm: 120, form: "ivvcbvccoo", scale: MINOR, root: 57, chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]],
    riffs: ["0...2...4...2.4.", "4..4..2.0...2...", "7.4.2.4.7.4.2.0.", "7..6..4.2...4..."], kick: "x...x...x...x...", clap: "....x.......x...", hat: "..x...x...x...x.", bass: "..x...x...x...x.", wave: "square", soft: 1 },
  { id: "disco", title: "Kitchen Disco", mood: "Sunny and bouncy", bpm: 112, form: "ivvcvcbcc", scale: MAJOR, root: 60, chords: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]],
    riffs: ["0.2.4...4.2.0...", "4...5.4.2...0...", "7...4.5.7...9...", "9.7.5.4.2.4.0..."], kick: "x...x...x...x...", clap: "....x.......x..x", hat: "x.x.x.x.x.x.x.x.", bass: "x..x..x.x..x..x.", wave: "triangle", soft: 1 },
  { id: "snow", title: "Snowball", mood: "Slow and easy", bpm: 96, form: "ivvcbcc", scale: MAJOR, root: 62, chords: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [-5, -1, 2]],
    riffs: ["4.......2.......", "0...2...4.......", "7...4...2...4...", "7.......9...7..."], kick: "x.......x.......", clap: "....x.......x...", hat: "x...x...x...x...", bass: "x.......x...x...", wave: "sine", soft: 0.8 },
  { id: "pixel", title: "Pixel Panic", mood: "Fast. Good luck", bpm: 150, form: "ivcvcbvccccoo", scale: FIVE, root: 55, chords: [[0, 3, 7], [0, 3, 7], [-2, 2, 5], [-4, 0, 3]],
    riffs: ["0.2.3.2.0.2.3.5.", "5..3..2.0..2..3.", "5.5.3.5.7.5.3.2.", "7.5.3.5.7.8.7.5."], kick: "x...x...x...x.x.", clap: "....x.......x...", hat: "x.xxx.x.x.xxx.x.", bass: "x.x.x.x.x.x.x.x.", wave: "square", soft: 0.9 },
];
export const lengthOf = (s: Tune) => s.form.length * 16 * 60000 / s.bpm;

export function compose(s: Tune): Sound[] {
  const step = 15000 / s.bpm, out: Sound[] = [];
  for (let bar = 0; bar < s.form.length * 4; bar++) {
    const part = s.form[bar >> 2], chord = s.chords[bar % 4], full = part === "c", last = bar % 4 === 3;
    const riff = s.riffs[(full ? 2 : 0) + (bar % 2)];
    for (let i = 0; i < 16; i++) {
      const t = (bar * 16 + i) * step, on = (p: string) => p[i] === "x", add = (kind: Sound["kind"], midi = 0, len = 0, vol = 1) => out.push({ t, kind, midi, len, vol });
      if (part !== "b" ? on(s.kick) : i === 0) add("kick");
      if ((part === "v" || full) && on(s.clap)) add("clap");
      if (part === "b" && last && i >= 8 && i % 2 === 0) add("clap", 0, 0, 0.3 + i / 20); // a roll into the chorus
      if (part !== "o" && part !== "b" && on(s.hat)) add("hat", 0, 0, i % 4 === 2 ? 1 : 0.6);
      if (part !== "i" && on(s.bass)) add("bass", s.root - 24 + chord[0], step * 1.7);
      if (i === 0 && part !== "i") for (const n of chord) add("pad", s.root + n, step * 16, full ? 1 : 0.7);
      if (part !== "i" && !(part === "o" && bar % 4 > 1) && riff[i] !== ".") { const d = Number(riff[i]); add("lead", s.root + 12 * Math.floor(d / s.scale.length) + s.scale[d % s.scale.length] + (full ? 12 : 0), step * 1.8, full ? 1 : 0.8); }
    }
  }
  return out;
}
/** The same picture the arrow maker gets of a recorded song, but written down exactly instead of measured. */
export function describe(s: Tune): Analysis {
  const hop = 10, duration = lengthOf(s), n = Math.ceil(duration / hop) + 1, onset = new Float32Array(n), loud = new Float32Array(n), bands = new Float32Array(n * 8);
  const WEIGHT = { kick: 3, clap: 2.4, hat: 0.7, bass: 1, pad: 0.4, lead: 2.6 }, BAND = { kick: 0, clap: 5, hat: 7, bass: 1, pad: 2, lead: 3 };
  for (const e of compose(s)) {
    const f = Math.round(e.t / hop), w = WEIGHT[e.kind] * e.vol * (e.t % (240000 / s.bpm) < 1 ? 1.3 : 1);
    onset[f] = Math.max(onset[f], w) + 0.3 * Math.min(w, onset[f]);
    for (let k = 0; k < 14 && f + k < n; k++) { loud[f + k] += w * (1 - k / 14) / 8; const b = (f + k) * 8 + BAND[e.kind]; if (k < 7) bands[b] = Math.max(bands[b], e.kind === "lead" ? 1 + (e.midi % 12) / 6 : 1); }
  }
  const period = 60000 / s.bpm;
  return { version: 1, duration, hop, onset, loud, bands, grid: { bpm: s.bpm, beats: Array.from({ length: s.form.length * 16 + 1 }, (_, i) => i * period), steady: true }, confidence: 1 };
}
/** Renders the whole song before play: starting it is then one exact call, the same as for a recorded song.
 *  Every different part once, then laid end to end with its echo running on: many times faster than all at once. */
export async function render(s: Tune, rate: number): Promise<AudioBuffer> {
  const part = 960 / s.bpm, all = compose(s), size = Math.ceil((lengthOf(s) / 1000 + TAIL) * rate), song = new AudioBuffer({ numberOfChannels: 2, length: size, sampleRate: rate }), done = new Map<string, AudioBuffer>();
  for (let i = 0; i < s.form.length; i++) {
    const letter = s.form[i], from = i * part * 1000;
    const sound = done.get(letter) ?? await renderPart(s, all.filter(e => e.t >= from - 0.5 && e.t < from + part * 1000 - 0.5).map(e => ({ ...e, t: Math.max(0, e.t - from) })), part + TAIL, rate);
    done.set(letter, sound);
    for (let c = 0; c < 2; c++) { const a = sound.getChannelData(c), to = song.getChannelData(c), o = Math.round(i * part * rate); for (let k = 0; k < a.length && o + k < size; k++) to[o + k] += a[k]; }
  }
  let peak = 0; for (let c = 0; c < 2; c++) for (const x of song.getChannelData(c)) peak = Math.max(peak, Math.abs(x));
  for (let c = 0; c < 2; c++) { const d = song.getChannelData(c); for (let k = 0; k < size; k++) d[k] *= 0.95 / (peak || 1); }
  return song;
}
const TAIL = 1.5;
async function renderPart(s: Tune, sounds: Sound[], seconds: number, rate: number): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), step = 15 / s.bpm;
  const out = c.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 5; out.connect(c.destination);
  const noise = c.createBuffer(1, rate / 2, rate), d = noise.getChannelData(0), r = rng(1); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
  const echo = c.createDelay(1), fb = c.createGain(), wet = c.createGain(); echo.delayTime.value = step * 3; fb.gain.value = 0.3; wet.gain.value = 0.28; echo.connect(fb).connect(echo); echo.connect(wet).connect(out);
  const env = (t: number, a: number, peak: number, len: number) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + len); return g; };
  const osc = (type: OscillatorType, f: number, t: number, len: number, g: AudioNode, detune = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(g); o.start(t); o.stop(t + len + 0.02); return o; };
  const burst = (t: number, len: number, vol: number, type: BiquadFilterType, f: number) => { const n = c.createBufferSource(), b = c.createBiquadFilter(), g = env(t, 0.001, vol, len); n.buffer = noise; b.type = type; b.frequency.value = f; n.connect(b).connect(g).connect(out); n.start(t); n.stop(t + len); };
  for (const e of sounds) {
    const t = e.t / 1000, len = e.len / 1000;
    if (e.kind === "kick") { const g = env(t, 0.002, 0.95 * s.soft, 0.24); osc("sine", 150, t, 0.24, g).frequency.exponentialRampToValueAtTime(45, t + 0.09); g.connect(out); }
    if (e.kind === "clap") { burst(t, 0.16, 0.5 * e.vol * s.soft, "bandpass", 1700); burst(t, 0.09, 0.25 * e.vol * s.soft, "highpass", 4000); }
    if (e.kind === "hat") burst(t, 0.05, 0.2 * e.vol * s.soft, "highpass", 8000);
    if (e.kind === "bass") { const g = env(t, 0.005, 0.42, len), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(180, t + len); f.connect(g).connect(out); osc("sawtooth", hz(e.midi), t, len, f); osc("square", hz(e.midi - 12), t, len, f); }
    if (e.kind === "pad") { const g = env(t, 0.25, 0.06 * e.vol, len), f = c.createBiquadFilter(); f.frequency.value = 1400; f.connect(g).connect(out); osc("sawtooth", hz(e.midi), t, len, f, -8); osc("sawtooth", hz(e.midi), t, len, f, 8); }
    if (e.kind === "lead") { const g = env(t, 0.004, (s.wave === "square" ? 0.2 : 0.36) * e.vol, len + 0.14); g.connect(out); g.connect(echo); osc(s.wave, hz(e.midi + 12), t, len + 0.14, g, 4); osc("triangle", hz(e.midi + 24), t, len + 0.14, g); }
  }
  return c.startRendering();
}
