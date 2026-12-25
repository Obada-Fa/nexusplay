// Code-made test tracks with known beats and notes. Plain PCM, no browser needed.
export const RATE = 22050;
export function rand(seed) { let s = seed; return () => (s = s * 16807 % 2147483647) / 2147483647; }
/** tempo: beat number → bpm. Returns { pcm, beats, notes, duration }, all times in ms. */
export function fakeSong({ tempo = () => 120, bars = 24, lead = 0, seed = 5, quiet = [], drums = true, loose = 0, silent = [], off = [] } = {}) {
  const r = rand(seed), beats = [], notes = []; let t = lead; for (let b = 0; b <= bars * 4; b++) { beats.push(t); t += 60000 / tempo(b); }
  const duration = t + 800, pcm = new Float32Array(Math.ceil(duration * RATE / 1000));
  const add = (at, len, vol, f) => { const a = Math.round(at * RATE / 1000), n = Math.round(len * RATE / 1000); for (let i = 0; i < n && a + i < pcm.length; i++) if (a + i >= 0) pcm[a + i] += vol * f(i / RATE, i / n) * Math.min(1, i / 40); };
  const riffs = [[0, 0.75, 1.5, 2, 3], [0, 1, 1.5, 2.5, 3, 3.5]], tune = riffs.map(x => x.map(() => [0, 3, 5, 7, 10, 12][Math.floor(r() * 6)]));
  for (let bar = 0; bar < bars; bar++) {
    if (silent.includes(bar)) continue; const weak = off.includes(bar), v = weak ? 0.3 : quiet.includes(bar) ? 0.18 : 1, at = q => { if (weak) q += 0.5; const i = bar * 4 + Math.floor(q); return beats[i] + (beats[i + 1] - beats[i]) * (q % 1) + (r() - 0.5) * 2 * loose; }, hit = q => { const x = at(q); notes.push(x); return x; };
    if (drums && !weak) for (let q = 0; q < 4; q++) { add(hit(q), 180, 0.8 * v, (s, p) => Math.sin(2 * Math.PI * (45 * s + 6 * (1 - Math.exp(-s * 40)))) * (1 - p) ** 2); if (q % 2) add(at(q), 120, 0.5 * v, (s, p) => (r() * 2 - 1) * (1 - p) ** 3); add(hit(q + 0.5), 40, 0.25 * v, (s, p) => (r() * 2 - 1) * (1 - p) ** 2); }
    const k = bar % 4 === 3 ? 1 : 0; (weak ? [0, 1, 2, 3] : riffs[k]).forEach((q, i) => { const f = 220 * 2 ** (tune[k][i] / 12); add(hit(q), 260, 0.35 * v, (s, p) => (Math.sin(2 * Math.PI * f * s) + 0.4 * Math.sin(4 * Math.PI * f * s) + 0.2 * Math.sin(6 * Math.PI * f * s)) * (1 - p) ** 1.5); });
    for (let q = 0; q < 4 && !weak; q += 2) { const f = [55, 43.65, 65.4, 49][bar % 4]; add(at(q), 60000 / tempo(bar * 4) * 1.6, 0.25 * v, (s, p) => (Math.sin(2 * Math.PI * f * s) + 0.5 * Math.sin(4 * Math.PI * f * s)) * (1 - p)); }
  }
  let peak = 0; for (const x of pcm) peak = Math.max(peak, Math.abs(x)); for (let i = 0; i < pcm.length; i++) pcm[i] *= 0.9 / peak;
  return { pcm, beats: beats.slice(0, -1).filter((_, i) => !silent.includes(i >> 2)), notes: [...new Set(notes)].sort((a, b) => a - b), duration };
}
export const nearest = (xs, t) => xs.reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a, Infinity);
const bars = (from, to) => Array.from({ length: to - from }, (_, i) => from + i);
/** Songs for the choice between one tempo and a moving one. */
export const TEMPO_SONGS = {
  "steady, quiet off-beat middle": { tempo: () => 119, bars: 48, off: bars(16, 28), seed: 31 }, "steady, quiet off-beat start": { tempo: () => 119, bars: 48, off: bars(0, 8), seed: 33 },
  "slow drift 116→122": { tempo: b => 116 + 6 * b / 192, bars: 48, loose: 4, seed: 35 }, "drift with an off-beat part": { tempo: b => 116 + 6 * b / 192, bars: 48, off: bars(20, 26), seed: 37 },
  "sudden change 110→132": { tempo: b => b < 96 ? 110 : 132, bars: 48, seed: 39 }, "real half-beat break": { tempo: b => b === 96 ? 119 / 1.5 : 119, bars: 48, seed: 41 }, "real half-beat break, late": { tempo: b => b === 144 ? 119 * 2 : 119, bars: 48, seed: 43 },
};
export const SONGS = {
  "120 bpm": {}, "128 bpm, 2.3 s silence first": { tempo: () => 128, lead: 2300, seed: 11 }, "87 bpm": { tempo: () => 87, seed: 3 }, "93.7 bpm": { tempo: () => 93.7, seed: 9 }, "150 bpm": { tempo: () => 150, seed: 21, bars: 30 }, "174 bpm": { tempo: () => 174, seed: 8, bars: 36 },
  "live drift 116→126": { tempo: b => 116 + 10 * b / 96, loose: 6, seed: 4 }, "wobbly 100 ±4, loose playing": { tempo: b => 100 + 4 * Math.sin(b / 9), loose: 10, seed: 6 }, "quiet verse, silent bars": { tempo: () => 110, quiet: [4, 5, 6, 7], silent: [12, 13], seed: 13 }, "no drums, 104 bpm": { tempo: () => 104, drums: false, seed: 17 },
};
