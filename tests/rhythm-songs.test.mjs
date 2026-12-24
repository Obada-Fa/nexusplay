import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNES, compose, describe, lengthOf } from '../src/lib/rhythm/songs.ts';
import { makeChart, cut, LIMITS } from '../src/lib/rhythm/chart.ts';
import { analyse, excerpt, fingerprint } from '../src/lib/rhythm/analyse.ts';
import { Track } from '../src/lib/rhythm/engine.ts';
import { readSaved, GUESS } from '../src/lib/rhythm/library.ts';
import { Lineup } from '../src/lib/rhythm/lineup.ts';
import { Bucket, PhoneTrust } from '../src/lib/rhythm/trust.js';
import { fakeSong, RATE } from './helpers-fake-song.mjs';

test('own songs of the game: 60-90 s, different speeds, every arrow on a sound, more arrows per level', () => {
  assert.ok(TUNES.length >= 3); assert.equal(new Set(TUNES.map(s => s.bpm)).size, TUNES.length);
  for (const s of TUNES) {
    const len = lengthOf(s) / 1000; assert.ok(len >= 60 && len <= 90, `${s.title} ${len}`);
    const sounds = [...new Set(compose(s).map(e => Math.round(e.t)))], a = describe(s), charts = [0, 1, 2].map(l => makeChart(a, l));
    charts.forEach((c, l) => {
      const times = [...new Set(c.notes.map(n => n.t))]; times.slice(1).forEach((t, i) => assert.ok(t - times[i] >= LIMITS[l].gap - 3, `${s.title} ${l}`));
      const on = times.filter(t => sounds.some(x => Math.abs(x - t) < 30)).length / times.length; assert.ok(on > 0.97, `${s.title} ${l} ${on}`);
      const one = c.notes.filter((n, i) => i === 0 || n.t !== c.notes[i - 1].t); // the second of two at once doesn't count
      for (let i = 2; i < one.length; i++) assert.ok(!(one[i].dir === one[i - 1].dir && one[i - 1].dir === one[i - 2].dir), `${s.title} ${l} ${i}`);
    });
    const n = charts.map(c => c.notes.length); assert.ok(n[0] >= 25 && n[1] > n[0] * 1.2 && n[2] > n[1], `${s.title} ${n}`);
    assert.deepEqual(makeChart(describe(s), 1), charts[1]);
  }
});
test('the excerpt of a long song is its loud part, starts on a bar, and cutting keeps the arrows on the sound', () => {
  const song = fakeSong({ bars: 60, quiet: Array.from({ length: 30 }, (_, i) => i) }), a = analyse(song.pcm, RATE), { from, to } = excerpt(a, 45000);
  assert.ok(Math.abs(to - from - 45000) < 1); assert.ok(from > 50000, String(from));
  const whole = makeChart(a, 1), part = cut(whole, from, to); assert.ok(part.notes.length > 30);
  for (const n of part.notes) assert.ok(n.t >= 1500 && n.t <= 44300 && whole.notes.some(w => Math.abs(w.t - from - n.t) < 1e-6));
  assert.deepEqual(excerpt(analyse(fakeSong({ bars: 20 }).pcm, RATE), 45000).from, 0);
});
test('a fingerprint belongs to the sound: same twice, different for another song', () => {
  const a = fakeSong({ seed: 3 }).pcm, b = fakeSong({ seed: 4 }).pcm; assert.equal(fingerprint(a), fingerprint(a.slice())); assert.notEqual(fingerprint(a), fingerprint(b));
});
test('line-up: four play, the lowest place swaps out after each song, dropped phones are passed over', () => {
  const l = new Lineup(); for (const id of 'abcdef') l.add(id); l.fill(); assert.deepEqual(l.seats, [...'abcd']); assert.equal(l.place('e'), 1);
  assert.deepEqual(l.rotate([...'badc']), ['c']); assert.deepEqual(l.seats, [...'abde']); assert.deepEqual(l.line, ['f', 'c']);
  l.setAway('f', true); assert.equal(l.place('c'), 1); assert.deepEqual(l.rotate([...'eabd']), ['d']); assert.deepEqual(l.seats, [...'abec']); assert.deepEqual(l.line, ['f', 'd']);
  l.setAway('e', true); assert.deepEqual(l.rotate([...'ecab']), ['e'], 'a missing phone makes room first'); l.setAway('f', false); l.remove('a'); l.fill(); assert.deepEqual(l.seats, [...'bcdf']);
  const few = new Lineup(); few.add('a'); few.add('b'); few.fill(); assert.deepEqual(few.rotate(['b', 'a']), []); assert.deepEqual(few.seats, ['a', 'b']);
});
test('swipe limit lets a burst through but not a flood; an unsynced phone is judged by arrival without blame', () => {
  const b = new Bucket(10, 12); let n = 0; for (let t = 0; t < 1000; t += 10) if (b.take(1000 + t)) n++; assert.ok(n >= 20 && n <= 23, String(n));
  const p = new PhoneTrust(); for (let i = 0; i < 8; i++) p.addRtt(40); for (let i = 0; i < 30; i++) assert.equal(p.check(null, 1000), 980); assert.equal(p.distrusted, false);
});

test('a phone that died: arrows since its last swipe are skipped after all, earlier misses stay', () => {
  const t = new Track({ format: 1, level: 1, notes: Array.from({ length: 30 }, (_, i) => ({ t: 1000 + i * 500, dir: 'up' })) });
  t.advance(3000); assert.ok(t.counts.MISS >= 3); const before = t.counts.MISS; t.swipe('up', 3500); t.advance(9000); assert.ok(t.counts.MISS > before + 8);
  t.setAway(true, 9000); assert.equal(t.counts.MISS, before + [2500, 3000].filter(x => x > 2715).length); assert.ok(t.counts.SKIP >= 9); assert.equal(t.counts.PERFECT, 1);
  t.advance(Infinity); assert.equal(t.counts.MISS + t.counts.SKIP + t.counts.PERFECT, 30);
});
test('what the TV remembers is checked: broken, foreign or edited storage gives safe values', () => {
  assert.equal(readSaved(null).tv, GUESS); assert.equal(readSaved('{oops').ready, false); assert.equal(readSaved('null').tv, GUESS);
  const s = readSaved(JSON.stringify({ tv: 9999, picture: 'x', ready: 1, fixes: { a: { speed: 99, bpm: -5, shift: 1e9 }, b: null }, best: { k: 5e9 } }));
  assert.deepEqual([s.tv, s.picture, s.ready], [350, 0, false]); assert.deepEqual(s.fixes, { a: { speed: 4, bpm: 0, shift: 300 }, b: { speed: 1, bpm: 0, shift: 0 } }); assert.equal(s.best.k, 100000);
});
