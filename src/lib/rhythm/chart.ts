import { strength, type Analysis } from "./analyse.ts";
import { rng, type Chart, type Dir, type Level, type Note } from "./types.ts";

/** Shortest time between two arrows. Below about 190 ms a thumb can't flick and come back. */
export const LIMITS = [{ gap: 600, perBeat: 1, share: 0.5 }, { gap: 330, perBeat: 2, share: 0.62 }, { gap: 190, perBeat: 4, share: 0.5 }] as const;
const OPPOSITE: Record<Dir, Dir> = { left: "right", right: "left", up: "down", down: "up" };
const ALL: Dir[] = ["left", "down", "up", "right"];

/** Same song and level, same arrows: nothing here depends on chance or on who plays. */
export function makeChart(a: Analysis, level: Level): Chart {
  const { beats } = a.grid, rule = LIMITS[level], slots: { t: number; beat: number; sub: number; s: number }[] = [];
  if (beats.length < 2) return { format: 1, level, notes: [] };
  const peakLoud = [...a.loud].sort((x, y) => x - y)[Math.floor(a.loud.length * 0.95)] || 1, loudAt = (t: number) => a.loud[Math.max(0, Math.min(a.loud.length - 1, Math.round(t / a.hop)))] / peakLoud;
  // Which beat is "one"? The place in the bar with the most onset.
  const bar = [0, 1, 2, 3].map(o => beats.reduce((s, t, i) => s + (i % 4 === o ? strength(a, t) : 0), 0)), one = bar.indexOf(Math.max(...bar));
  for (let i = 0; i + 1 < beats.length; i++) for (let k = 0; k < rule.perBeat; k++) {
    const t = beats[i] + (beats[i + 1] - beats[i]) * k / rule.perBeat, s = strength(a, t);
    if (t < 1500 || t > a.duration - 700 || s <= 0 || Math.max(loudAt(t), loudAt(t + 40)) < 0.08) continue; // silence stays empty
    slots.push({ t, beat: i - one, sub: k / rule.perBeat, s: s * (k === 0 ? 1.35 : k * 2 === rule.perBeat ? 1.1 : 0.8) });
  }
  const bars = labelBars(a, one), notes: Note[] = [];
  // Bar by bar, strongest places first, as many as the loudness of that bar deserves.
  const byBar = new Map<number, typeof slots>();
  for (const s of slots) { const n = Math.floor(s.beat / 4), list = byBar.get(n); if (list) list.push(s); else byBar.set(n, [s]); }
  const typical = [...slots].map(s => s.s).sort((x, y) => x - y)[Math.floor(slots.length * 0.6)] || 1, picked: typeof slots = [];
  for (const [, list] of [...byBar].sort((x, y) => x[0] - y[0])) {
    const energy = Math.min(1, list.reduce((s, x) => s + loudAt(x.t), 0) / list.length), room = Math.max(1, Math.round(4 * rule.perBeat * rule.share * (0.55 + 0.6 * energy)));
    let taken = 0;
    for (const x of [...list].sort((p, q) => q.s - p.s || p.t - q.t)) { if (taken >= room || x.s < typical * 0.35) break; if (picked.every(p => Math.abs(p.t - x.t) >= rule.gap - 2)) { picked.push(x); taken++; } }
  }
  picked.sort((x, y) => x.t - y.t);
  let prev: Dir | null = null, before: Dir | null = null, lastT = -1e9, doubleAt = -1e9;
  picked.forEach((x, i) => {
    // The same bar of music gets the same moves, so a chorus can be learned.
    const n = Math.floor(x.beat / 4), r = rng((bars.get(n) ?? 0) * 7919 + Math.round((((x.beat % 4) + 4) % 4 + x.sub) * 4) * 31 + level), gap = x.t - lastT; r();
    let dir = ALL[Math.floor(r() * 4)];
    if (prev && gap < 280) dir = r() < 0.75 ? OPPOSITE[prev] : prev; // fast: back and forth, the thumb is already there
    if (dir === prev && prev === before) dir = OPPOSITE[dir]; // never three the same
    notes.push({ t: x.t, dir });
    const next = picked[i + 1]?.t ?? Infinity;
    // Rare two-thumb hits: Hard only, on the first beat of a loud bar, with room around them.
    if (level === 2 && x.sub === 0 && ((x.beat % 8) + 8) % 8 === 0 && loudAt(x.t) > 0.8 && gap >= 330 && next - x.t >= 330 && x.t - doubleAt > 6000) { notes.push({ t: x.t, dir: OPPOSITE[dir] }); doubleAt = x.t; }
    before = prev; prev = dir; lastT = x.t;
  });
  return { format: 1, level, notes };
}
/** Bars that sound alike get the same number. */
function labelBars(a: Analysis, one: number) {
  const { beats } = a.grid, seen: { v: number[]; id: number }[] = [], out = new Map<number, number>();
  for (let i = one; i + 4 < beats.length; i += 4) {
    const v: number[] = []; for (let q = 0; q < 16; q++) { const b = i + (q >> 2), t = beats[b] + (beats[b + 1] - beats[b]) * (q % 4) / 4, f = Math.max(0, Math.min(a.loud.length - 1, Math.round((t + 15) / a.hop))); for (let k = 0; k < 8; k++) v.push(a.bands[f * 8 + k]); }
    const m = v.reduce((s, x) => s + x, 0) / v.length, c = v.map(x => x - m), len = Math.hypot(...c) || 1, u = c.map(x => x / len);
    let best = 0.86, id = -1; for (const s of seen) { const d = s.v.reduce((p, x, j) => p + x * u[j], 0); if (d > best) { best = d; id = s.id; } }
    if (id < 0) { id = seen.length; seen.push({ v: u, id }); } out.set((i - one) / 4, id);
  }
  return out;
}
/** The arrows of one stretch, counted from its start. Nothing right at the start, so everybody is ready. */
export const cut = (c: Chart, from: number, to: number): Chart => ({ ...c, notes: from <= 0 && to === Infinity ? c.notes : c.notes.filter(n => n.t >= from + 1500 && n.t <= to - 700).map(n => ({ ...n, t: n.t - from })) });
