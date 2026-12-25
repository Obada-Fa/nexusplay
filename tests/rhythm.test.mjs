import test from 'node:test';
import assert from 'node:assert/strict';
import { ClockSync, SongClock, calibrate } from '../src/lib/rhythm/clock.ts';
import { PhoneTrust, LIMITS } from '../src/lib/rhythm/trust.js';
import { RhythmEngine, Track, RULES } from '../src/lib/rhythm/engine.ts';
import { SwipeDetector } from '../src/lib/rhythm/swipe.ts';
import { analyse, correct } from '../src/lib/rhythm/analyse.ts';
import { makeChart, LIMITS as GAPS } from '../src/lib/rhythm/chart.ts';
import { fakeSong, nearest, rand, RATE, SONGS, TEMPO_SONGS } from './helpers-fake-song.mjs';
const note = (t, dir = 'up') => ({ t, dir }), chart = (notes, level = 1) => ({ format: 1, level, notes }), player = id => ({ id, name: id, color: '#fff' });
const row = (n, gap = 500) => Array.from({ length: n }, (_, i) => note(1000 + i * gap, ['up', 'left', 'down', 'right'][i % 4])), set = notes => ({ 0: chart(notes, 0), 1: chart(notes, 1), 2: chart(notes, 2) });

test('clock sync finds an offset of hours through jitter and spikes, within half the best round trip', () => {
  const r = rand(7), s = new ClockSync(), offset = 9_876_543;
  for (let i = 0; i < 40; i++) { const up = 20 + r() * 130, down = 20 + r() * 130 + (r() < 0.05 ? 300 : 0), t = i * 1000; s.add(t, t + up + offset, t + up + down); }
  assert.ok(s.ready); assert.ok(Math.abs(s.offset - offset) <= s.rtt / 2); assert.ok(Math.abs(s.offset - offset) < 25);
  s.add(50, NaN, 60); s.add(50, 5, 40); assert.ok(Math.abs(s.offset - offset) < 25); s.clear(); assert.equal(s.ready, false);
});
test('song clock ignores single wobbly readings and takes off the delay of the TV', () => {
  const c = new SongClock(); c.start(5000);
  for (let i = 0; i < 60; i++) c.read(i * 16 + 200 + (i % 9 === 0 ? 40 : 0), i * 16);
  assert.equal(c.at(6000), 1200); assert.equal(c.at(6000, 80), 1120);
});
test('impossible phone times move to the possible edge, and a phone that keeps sending them is judged by arrival', () => {
  const t = new PhoneTrust(); for (let i = 0; i < 10; i++) t.addRtt(40);
  assert.equal(t.allowedAge, 70); assert.equal(t.check(980, 1000), 980); assert.equal(t.check(5000, 1000), 1000); assert.equal(t.check(100, 1000), 930); assert.equal(t.check('x', 1000), 980);
  for (let i = 0; i < LIMITS.minSwipes; i++) t.check(1e12, 1000);
  assert.ok(t.distrusted); assert.equal(t.check(950, 1000), 980);
});
test('set-up splits the shared TV delay from the rest per player and ignores somebody who only waves about', () => {
  const c = calibrate({ a: [118, 122, 120, 125, 119, 121], b: [138, 142, 140, 141, 139, 137], wild: [-200, 250, 10, 290, -120, 80] });
  assert.ok(c.tv >= 120 && c.tv <= 141); assert.ok(c.players.b - c.players.a >= 18); assert.equal('wild' in c.players, false);
  assert.equal(calibrate({ a: [1, 2] }), null);
});
test('a swipe counts at 24 px, between two samples, in the main direction, once', () => {
  const s = new SwipeDetector(100, 100, 0); assert.equal(s.move(112, 101, 10), null);
  assert.deepEqual(s.move(136, 102, 20), { dir: 'right', t: 15 }); assert.equal(s.move(200, 100, 30), null);
  const d = new SwipeDetector(0, 0, 0); assert.equal(d.move(24, 24, 10), null); assert.equal(d.move(25, 60, 20).dir, 'down');
});
test('hit windows, wrong way, empty swipes and late arrivals', () => {
  const t = new Track(chart([note(1000), note(2000), note(3000), note(4000), note(5000)]));
  assert.equal(t.swipe('up', 500), null); assert.equal(t.swipe('up', 1045).verdict, 'PERFECT'); assert.equal(t.swipe('up', 1910).verdict, 'GREAT'); assert.equal(t.swipe('up', 3130).verdict, 'GOOD');
  assert.equal(t.combo, 3); assert.equal(t.swipe('left', 4000).verdict, 'WRONG WAY'); assert.equal(t.combo, 0); assert.equal(t.swipe('up', 4001), null);
  t.advance(5000 + RULES.good + RULES.wait); assert.equal(t.swipe('up', 5100).verdict, 'GOOD'); // sent in time, came in late
  t.advance(9000); assert.deepEqual(t.counts, { PERFECT: 1, GREAT: 1, GOOD: 2, MISS: 1, SKIP: 0 });
});
test('waving in all directions scores worse than playing', () => {
  const wave = new Track(chart(row(80))), play = new Track(chart(row(80))), r = rand(3);
  for (let t = 900; t < 42000; t += 40) { wave.swipe(['up', 'down', 'left', 'right'][Math.floor(r() * 4)], t); wave.advance(t); }
  for (const n of play.notes) play.swipe(n.dir, n.t + (r() - 0.5) * 160);
  assert.ok(play.score > wave.score * 2.5, `${play.score} against ${wave.score}`);
});
test('two arrows at once need both directions', () => {
  const t = new Track(chart([note(1000, 'left'), note(1000, 'right')], 2)); t.swipe('right', 1000); t.swipe('left', 1010); assert.equal(t.counts.PERFECT, 2); assert.equal(t.score, 100000);
});
test('four play, a fifth waits; flawless is 100,000 on every level and places can be shared', () => {
  const g = new RhythmEngine(), notes = row(20); ['a', 'b', 'c', 'd'].forEach((id, i) => assert.ok(g.addPlayer(player(id), i % 3))); assert.equal(g.addPlayer(player('e')), null);
  g.start(set(notes), 12000); assert.equal(g.swipe('a', 'sideways', 1000), null); assert.equal(g.swipe('a', 'up', NaN), null); assert.equal(g.swipe('zz', 'up', 1000), null);
  for (const n of notes) { g.advance(n.t); for (const id of ['a', 'b', 'c']) g.swipe(id, n.dir, n.t); }
  g.setLevel('a', 2); assert.equal(g.players.get('a').level, 0);
  g.advance(13000); assert.equal(g.phase, 'finished'); const r = g.ranking();
  assert.deepEqual(r.map(x => x.score), [100000, 100000, 100000, 0]); assert.equal(r[0].id, 'c'); assert.equal(r[3].place, 4);
  g.rematch(); assert.equal(g.phase, 'playing'); assert.equal(g.tracks.get('a').score, 0); assert.equal('notes' in g.status('a'), false);
});
test('a dropped phone skips its arrows without misses, and returns or joins mid-song', () => {
  const g = new RhythmEngine(), notes = row(20); g.addPlayer(player('a'), 1); g.start(set(notes), 12000);
  g.swipe('a', 'up', 1000); g.setAway('a', true); for (let t = 1000; t < 5000; t += 16) g.advance(t);
  g.setAway('a', false); const t = g.tracks.get('a'); assert.equal(t.counts.MISS, 0); assert.ok(t.counts.SKIP >= 7); assert.equal(t.accuracy, 1);
  g.addPlayer(player('late'), 0); const l = g.tracks.get('late'); assert.ok(l.counts.SKIP > 0); assert.equal(l.counts.MISS, 0);
  const next = l.notes.find(n => !n.state); assert.equal(g.swipe('late', next.dir, next.t).verdict, 'PERFECT');
});
test('one player shift moves only that player', () => {
  const g = new RhythmEngine(); g.addPlayer(player('a'), 1, 40); g.start(set(row(4)), 4000); assert.equal(Math.round(g.swipe('a', 'up', 1040).error), 0);
});
for (const [name, conf] of Object.entries(SONGS)) test(`beats of a known track: ${name}`, () => {
  const s = fakeSong(conf), a = analyse(s.pcm, RATE), fast = name === '174 bpm', real = fast ? correct(a, { double: true }) : a; // 174 is heard as 87, as people often do; one press puts it right
  const found = s.beats.filter(b => Math.abs(nearest(real.grid.beats, b) - b) <= 30).length / s.beats.length; assert.ok(found >= 0.95, `${found}`);
});
// Share of the true beats found, and how many grid beats are nowhere near one.
function against(conf, fix) {
  const s = fakeSong(conf), heard = analyse(s.pcm, RATE), a = fix ? correct(heard, fix) : heard, inside = a.grid.beats.filter(t => t > s.beats[0] - 100 && t < s.beats.at(-1) + 100);
  return { found: s.beats.filter(b => Math.abs(nearest(a.grid.beats, b) - b) <= 30).length / s.beats.length, off: inside.filter(t => Math.abs(nearest(s.beats, t) - t) > 60).length, grid: a.grid };
}
for (const name of ['steady, quiet off-beat middle', 'steady, quiet off-beat start']) test(`one tempo keeps one phase: ${name}`, () => {
  for (const fix of [undefined, { bpm: 119 }]) { const r = against(TEMPO_SONGS[name], fix); assert.ok(r.found >= 0.98 && r.off === 0, `${r.found} ${r.off}`); assert.ok(r.grid.steady); }
});
for (const name of ['real half-beat break', 'real half-beat break, late']) test(`the grid still moves with the music: ${name}`, () => {
  const r = against(TEMPO_SONGS[name]); assert.ok(r.found >= 0.98 && r.off <= 1, `${r.found} ${r.off}`);
});
test('a changing tempo is not forced into one', () => {
  for (const name of ['slow drift 116→122', 'drift with an off-beat part', 'sudden change 110→132']) assert.equal(against(TEMPO_SONGS[name]).grid.steady, false, name);
  assert.ok(against(TEMPO_SONGS['slow drift 116→122']).found >= 0.98);
  // Small changes, where one grid would nearly fit: still followed.
  for (const tempo of [b => 100 + b / 192, b => b === 90 ? 80 : 100]) assert.ok(against({ tempo, bars: 48, seed: 2 }).off <= 3);
});
test('charts: repeatable, playable gaps, never three the same, few doubles, nothing in silence', () => {
  for (const conf of Object.values(SONGS)) {
    const s = fakeSong(conf), a = analyse(s.pcm, RATE);
    for (const level of [0, 1, 2]) {
      const c = makeChart(a, level), times = [...new Set(c.notes.map(n => n.t))]; assert.deepEqual(makeChart(analyse(s.pcm, RATE), level), c);
      assert.ok(times.every((t, i) => !i || t - times[i - 1] >= GAPS[level].gap - 3)); assert.ok(c.notes.length > 20 && c.notes.length - times.length <= (level === 2 ? times.length / 15 : 0));
      const single = c.notes.filter(n => c.notes.filter(m => m.t === n.t).length === 1); assert.ok(!single.some((n, i) => i > 1 && single[i - 1].dir === n.dir && single[i - 2].dir === n.dir && c.notes.indexOf(n) - c.notes.indexOf(single[i - 2]) === 2));
      if (conf.silent) assert.ok(!c.notes.some(n => n.t > s.beats[47] + 1500 && n.t < s.beats[48] - 200));
    }
  }
});
test('corrections: half, double, shift, tapped tempo; silence and very short files give no beats', () => {
  const s = fakeSong({ tempo: () => 140 }), a = analyse(s.pcm, RATE);
  assert.equal(Math.round(correct(a, { half: true }).grid.bpm), 70); assert.ok(Math.abs(correct(a, { shift: 40 }).grid.beats[8] - a.grid.beats[8] - 40) < 1e-6); assert.ok(Math.abs(correct(a, { bpm: 71 }).grid.bpm - 70) < 1);
  for (const pcm of [new Float32Array(RATE * 20), new Float32Array(100), new Float32Array(0)]) { const q = analyse(pcm, RATE); assert.equal(q.grid.beats.length, 0); assert.equal(makeChart(q, 1).notes.length, 0); }
});
