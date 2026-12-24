import { median, type Grid } from "./types.ts";

/** What the chart maker needs to know about a song. All times in ms from the first sample. */
export interface Analysis { version: 1; duration: number; hop: number; /** how much new sound starts, per hop */ onset: Float32Array; /** loudness 0–1 per hop */ loud: Float32Array; /** 8 band levels per hop, one after another */ bands: Float32Array; grid: Grid; /** 0–1: how sure the tempo is */ confidence: number }
const RATE = 11025, SIZE = 256, HOP = 110, BANDS = 8;

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a), h = len >> 1;
    for (let i = 0; i < n; i += len) for (let k = 0, cr = 1, ci = 0; k < h; k++) {
      const p = i + k, q = p + h, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
      re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
      const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
    }
  }
}
/** Averages down to about 11 kHz: enough for rhythm, and four times less work. */
function shrink(x: Float32Array, rate: number) {
  const step = rate / RATE, out = new Float32Array(Math.floor(x.length / step));
  for (let i = 0; i < out.length; i++) { const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step)); let s = 0; for (let j = a; j < b; j++) s += x[j]; out[i] = s / (b - a); }
  return out;
}
/** Runs in a worker in the game: about a second for a four-minute song. */
export function analyse(mono: Float32Array, sampleRate: number, onProgress?: (part: number) => void): Analysis {
  const x = shrink(mono, sampleRate), hop = HOP / RATE * 1000, n = Math.max(1, Math.ceil(x.length / HOP));
  const onset = new Float32Array(n), loud = new Float32Array(n), bands = new Float32Array(n * BANDS);
  const re = new Float64Array(SIZE), im = new Float64Array(SIZE), edge = [1, 2, 4, 7, 12, 20, 34, 60, 128], win = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / SIZE));
  let peak = 0; for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i])); const gain = peak > 1e-4 ? 1 / peak : 0;
  for (let f = 0; f < n; f++) {
    if (f % 2000 === 0) onProgress?.(f / n);
    let e = 0; for (let i = 0; i < SIZE; i++) { const v = (x[f * HOP + i - SIZE / 2] ?? 0) * gain; re[i] = v * win[i]; im[i] = 0; e += v * v; }
    loud[f] = Math.sqrt(e / SIZE); fft(re, im);
    for (let b = 0; b < BANDS; b++) { let s = 0; for (let k = edge[b]; k < edge[b + 1]; k++) s += Math.hypot(re[k], im[k]); bands[f * BANDS + b] = Math.log1p(20 * s / (edge[b + 1] - edge[b])); }
    // Compare with two hops back: a hit takes a moment to build up. The lowest bands count double, they carry the beat.
    if (f > 1) { let s = 0; for (let b = 0; b < BANDS; b++) s += Math.max(0, bands[f * BANDS + b] - bands[(f - 2) * BANDS + b]) * (b < 3 ? 2 : 1); onset[f] = s; }
  }
  // Against the loudness of its surroundings, so a quiet verse has a beat too.
  const flat = Float32Array.from(onset, (v, i) => { let s = 0, c = 0; for (let j = Math.max(0, i - 50); j < Math.min(n, i + 50); j++) { s += onset[j]; c++; } return Math.max(0, v - s / c); });
  const { grid, confidence } = findBeats(flat, loud, hop, mono.length / sampleRate * 1000);
  return { version: 1, duration: mono.length / sampleRate * 1000, hop, onset: flat, loud, bands, grid, confidence };
}

/** Beat times. Tempo from how well the onsets repeat, then the best path through them, so the beat may drift. */
export function findBeats(onset: Float32Array, loud: Float32Array, hop: number, duration: number, wantBpm?: number): { grid: Grid; confidence: number } {
  const n = onset.length, none = { grid: { bpm: 120, beats: [], steady: true }, confidence: 0 };
  let first = 0, last = n - 1; while (first < n && loud[first] < 0.02) first++; while (last > first && loud[last] < 0.02) last--;
  if ((last - first) * hop < 4000) return none;
  const lo = Math.floor(60000 / 200 / hop), hi = Math.ceil(60000 / 55 / hop), ac = new Float64Array(hi * 4 + 2);
  for (let l = 1; l < ac.length; l++) { let s = 0; for (let i = first; i + l <= last; i++) s += onset[i] * onset[i + l]; ac[l] = s / Math.max(1, last - first - l); }
  const zero = onset.reduce((a, b) => a + b * b, 0) / (last - first), at = (l: number) => { const i = Math.floor(l); return ac[i] + (ac[i + 1] - ac[i]) * (l - i); };
  let period = 0, top = -1;
  for (let l = lo; l <= hi; l += 0.25) {
    const bpm = 60000 / (l * hop);
    if (wantBpm && Math.abs(bpm / wantBpm - 1) > 0.04) continue;
    // People feel a beat near 120: this settles most half and double time cases.
    const s = (at(l) + 0.5 * at(l * 2) + 0.25 * at(l * 4)) * Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.7) ** 2); if (s > top) { top = s; period = l; }
  }
  if (!period || !(zero > 0)) return none;
  // Dynamic programming after Ellis (2007): strong onsets, about one period apart.
  const score = new Float64Array(n), back = new Int32Array(n).fill(-1), norm = Math.sqrt(zero), tight = 400;
  for (let i = first; i <= last; i++) {
    let best = 0, from = -1;
    for (let j = Math.max(first, Math.round(i - period * 1.6)); j <= i - period * 0.6; j++) { const s = score[j] - tight * Math.log((i - j) / period) ** 2 * 0.25; if (s > best) { best = s; from = j; } }
    score[i] = onset[i] / norm + best; back[i] = from;
  }
  let end = last; for (let i = Math.max(first, Math.round(last - period * 1.5)); i <= last; i++) if (score[i] > score[end]) end = i;
  const raw: number[] = [];
  for (let i = end; i >= 0; i = back[i]) { // finer than a hop: the weighted middle of the peak
    let s = 0, w = 0; for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) { s += onset[j] * j; w += onset[j]; }
    raw.push((w > 0 ? s / w : i) * hop - BIAS);
  }
  raw.reverse(); if (raw.length < 8) return none;
  // A song made to a click fits one straight line. Otherwise follow the player, smoothed over nearby beats.
  const line = fit(raw, 0, raw.length), off = raw.map((t, i) => Math.abs(t - line.a - line.b * i)), steady = median(off) < 9 && [...off].sort((a, b) => a - b)[Math.floor(off.length * 0.9)] < 28;
  let beats = steady ? raw.map((_, i) => line.a + line.b * i) : raw.map((_, i) => { const from = Math.max(0, Math.min(raw.length - 9, i - 4)), l = fit(raw, from, Math.min(raw.length, from + 9)); return l.a + l.b * (i - from); });
  const step = steady ? line.b : median(beats.slice(1).map((t, i) => t - beats[i]));
  while (beats[0] - step > 0) beats = [beats[0] - step, ...beats]; while (beats.at(-1)! + step < duration) beats.push(beats.at(-1)! + step);
  return { grid: { bpm: 60000 / step, beats, steady }, confidence: Math.max(0, Math.min(1, at(period) / zero)) };
}
/** The onset peak comes this much after (+) the real start of the sound; measured with known tracks in the tests. */
const BIAS = 5;
/** Straight line through beats, twice: the second time without the ones that are far off. */
function fit(t: number[], from: number, to: number) {
  let keep = Array.from({ length: to - from }, (_, i) => i), a = 0, b = 0;
  for (let round = 0; round < 2; round++) {
    const mx = keep.reduce((s, i) => s + i, 0) / keep.length, my = keep.reduce((s, i) => s + t[from + i], 0) / keep.length;
    b = keep.reduce((s, i) => s + (i - mx) * (t[from + i] - my), 0) / keep.reduce((s, i) => s + (i - mx) ** 2, 0); a = my - b * mx;
    const d = keep.map(i => Math.abs(t[from + i] - a - b * i)), m = median(d) * 3 + 4; const k = keep.filter((_, i) => d[i] <= m); if (k.length < 4) break; keep = k;
  }
  return { a, b };
}

/** What the player can put right by hand: tempo ×2 or ÷2, another tempo from tapping along, or the arrows earlier or later. */
export function correct(a: Analysis, fix: { double?: boolean; half?: boolean; bpm?: number; shift?: number }): Analysis {
  let g = a.grid;
  if (fix.bpm && fix.bpm >= 50 && fix.bpm <= 210) g = findBeats(a.onset, a.loud, a.hop, a.duration, fix.bpm).grid;
  if (fix.double && g.bpm < 130) g = { ...g, bpm: g.bpm * 2, beats: g.beats.flatMap((t, i) => i + 1 < g.beats.length ? [t, (t + g.beats[i + 1]) / 2] : [t]) };
  if (fix.half && g.bpm > 70) { // keep the half that carries the louder hits
    const sum = (o: number) => g.beats.reduce((s, t, i) => s + (i % 2 === o ? strength(a, t) : 0), 0), o = sum(0) >= sum(1) ? 0 : 1;
    g = { ...g, bpm: g.bpm / 2, beats: g.beats.filter((_, i) => i % 2 === o) };
  }
  const s = Math.max(-300, Math.min(300, fix.shift ?? 0));
  return { ...a, grid: s ? { ...g, beats: g.beats.map(t => t + s) } : g };
}
/** Strongest onset within 25 ms of t. */
export function strength(a: Analysis, t: number) { let m = 0; for (let i = Math.max(0, Math.round((t - 25) / a.hop)); i <= Math.min(a.onset.length - 1, Math.round((t + 25) / a.hop)); i++) m = Math.max(m, a.onset[i]); return m; }
/** The liveliest stretch of a long song, starting on a bar. Short enough songs are played whole. */
export function excerpt(a: Analysis, length: number): { from: number; to: number } {
  const { beats } = a.grid;
  if (a.duration <= length * 1.15 || beats.length < 8) return { from: 0, to: a.duration };
  const sum = new Float64Array(a.loud.length + 1); // running total: loudness counts, and so does how much happens
  const top = a.onset.reduce((m, v) => Math.max(m, v), 0) || 1;
  for (let i = 0; i < a.loud.length; i++) sum[i + 1] = sum[i] + a.loud[i] + 2 * a.onset[i] / top;
  const at = (t: number) => sum[Math.max(0, Math.min(a.loud.length, Math.round(t / a.hop)))];
  let from = 0, best = -1;
  for (let i = 0; i < beats.length; i += 4) {
    const t = Math.max(0, beats[i] - 60); if (t + length > a.duration) break;
    const s = at(t + length) - at(t); if (s > best * 1.002) { best = s; from = t; }
  }
  return { from, to: from + length };
}
/** Number that belongs to this sound, so corrections find their song again under another file name. */
export function fingerprint(mono: Float32Array) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < mono.length; i += 7) { const v = Math.round(mono[i] * 2000) & 0xffff; a = Math.imul(a ^ v, 2654435761); b = Math.imul(b ^ v, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}-${mono.length.toString(36)}`;
}
