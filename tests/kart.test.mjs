import test from 'node:test';
import assert from 'node:assert/strict';
import { half, heading, PINS, PLACES, road, TRACK, WIDE } from '../src/lib/kart/track.ts';
import { KART, KartEngine, KARTS, KEYBOARD, startAt, VIEW } from '../src/lib/kart/engine.ts';
import { KART_RACE } from '../src/lib/places.ts';

const COLORS = ['#FF5A5F', '#3B9DFF', '#FFE14D', '#2ED573', '#B66DFF', '#FF9416', '#F1F5F9', '#FF8AC4'];
const seeded = seed => { let r = seed; return () => (r = (r * 16807) % 2147483647) / 2147483647; };
const party = (n, seed = 5) => { const g = new KartEngine(seeded(seed)); for (let i = 0; i < n; i++) g.addPlayer({ id: `p${i}`, name: `P${i}`, color: COLORS[i] }); return g; };
/** People who drive like the computer. */
const race = (g, seconds, each) => { for (let i = 0; i < seconds * 60; i++) { for (const p of g.people) { const k = g.racers.find(r => r.seat === p && !r.out); if (k) { const want = g.think(k); g.input(p.id, Math.abs(want.steer) > .25 ? want.steer : 0, want.brake); } } g.step(); if (each?.(g) === false) return; g.events = []; } };

test('the road never touches itself and no corner is tighter than it is wide', () => {
  for (let s = 0; s < TRACK.total; s += 2) {
    const a = heading(s + .5) - heading(s - .5); assert.ok(1 / Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > WIDE + .8, `corner at ${s}`);
    for (let u = s + 24; u < TRACK.total - 24 + s; u += 2) { const p = road(s, 0), q = road(u, 0); assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > half(s) + half(u) + 1); }
  }
});
test('the ball of any pin throws you beside the track', () => {
  for (const [s, o] of PINS) {
    const g = party(1), k = g.racers.find(r => !r.seat.cpu), p = road(s - 3, o + .3); g.phase = 'go'; g.racers = [k]; let landed = null;
    const other = { ...k, seat: { ...k.seat, id: 'x', cpu: true }, s: s - 9, ...road(s - 9, 0) }; g.racers.push(other);
    Object.assign(k, p, { s: s - 3, o: o + .3, h: Math.atan2(road(s, o).x - p.x, road(s, o).y - p.y) });
    for (let i = 0; i < 180 && landed === null; i++) { g.step(); if (g.events.some(e => e.kind === 'land' && e.id === k.seat.id)) landed = Math.abs(k.o) - half(k.s); g.events = []; }
    assert.ok(landed > 1, `pin at ${s}: ${landed}`);
  }
});
test('everybody who is there at the start is on the first grid', () => {
  for (let n = 1; n <= 8; n++) { const g = party(n); assert.equal(g.round, 1); assert.equal(g.racers.filter(r => !r.seat.cpu).length, n); assert.equal(g.racers.length, Math.max(4, n)); }
});
test('the grid: four in a row, two rows for eight, computers fill up to four, everybody apart and on the road', () => {
  for (let n = 1; n <= 8; n++) for (const from of [16, 60, 100, 170, 272, 390]) {
    const g = party(n, n); g.line(from); const rows = new Set(g.racers.map(r => r.s.toFixed(2)));
    assert.equal(g.racers.length, Math.max(4, n)); assert.equal(rows.size, n > 4 ? 2 : 1); assert.equal(g.racers.filter(r => !r.seat.cpu).length, n);
    assert.equal(new Set(g.racers.map(r => r.seat.kart)).size, g.racers.length, 'one of each kart');
    for (const a of g.racers) { assert.ok(Math.abs(a.o) < half(a.s) - .6, `on the road at ${from}`); for (const b of g.racers) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 1.5); }
  }
  assert.equal(startAt(60), PLACES.zip[0] - 2); assert.equal(startAt(120), 120); assert.ok(Math.abs(startAt(TRACK.total * 2 + 60) - TRACK.total * 2 - PLACES.zip[0] + 2) < 1e-6);
});
test('your colour is your kart; a taken one gives another; nobody gets a ninth', () => {
  const g = party(8); assert.deepEqual(g.people.map(p => p.kart), [...KARTS]); g.addPlayer({ id: 'x', name: 'X', color: '#FF5A5F' }); assert.equal(g.people.length, 8);
  const h = party(1); h.addPlayer({ id: 'b', name: 'B', color: '#ff5a5f' }); assert.notEqual(h.seat('b').kart, 'trolley'); h.addPlayer({ id: 'c', name: 'C', color: 'nonsense' }); assert.ok(KARTS.includes(h.seat('c').kart));
});
for (const n of [1, 2, 4, 8]) test(`${n} playing: first to three rounds wins the match, whoever is out is back, and the places are told once`, () => {
  const g = party(n, n + 2); let rounds = 0, was = '', backs = 0;
  race(g, 1500, () => {
    for (const r of g.racers) assert.ok(Number.isFinite(r.x + r.y + r.h + r.s)); assert.ok(g.standings().every(s => s.wins <= KART.wins));
    if (g.phase === 'go' && g.clock > 1) { const l = g.leader, [x, y] = g.view(l.x, l.y); assert.ok(x > 0 && x < 1920 && y > 0 && y < VIEW.floor, 'the leader is in the picture'); }
    if (g.phase !== was) { if (g.phase === 'won' || g.phase === 'over') rounds++; if (was === 'won' && g.phase === 'ready') { backs++; assert.equal(g.alive.length, Math.max(4, n)); } was = g.phase; }
    return g.phase !== 'over';
  });
  assert.equal(g.phase, 'over'); assert.equal(g.champion.wins, 3); assert.equal(backs, rounds - 1); assert.ok(KART_RACE.over(g));
  const places = KART_RACE.places(g); assert.equal(places.length, Math.max(4, n)); assert.equal(places.flatMap(p => p.ids).length, n, 'computers have no id'); assert.equal(places[0].place, 1);
  console.log(n, 'playing:', rounds, 'rounds,', (g.t / 60).toFixed(1), 'min');
  g.again(); assert.equal(g.phase, 'over', 'not by accident'); for (let i = 0; i < 120; i++) g.step(); g.again(); assert.equal(g.phase, 'ready'); assert.ok(g.standings().every(s => s.wins === 0)); assert.ok(!KART_RACE.over(g));
});
test('alone and out: the computers finish at once and you are back soon', () => {
  const g = party(1); let outAt = 0; for (let i = 0; i < 60 * 60; i++) { g.input('p0', 1, false); g.step(); if (!outAt && g.racers.some(r => r.seat.id === 'p0' && r.out)) outAt = g.t; if (outAt && g.round === 2) break; }
  assert.ok(outAt > 0); assert.equal(g.round, 2); assert.equal(g.status('p0').role, 'in'); assert.equal(g.events.filter(e => e.kind === 'round').length, 1);
});
test('somebody joins, drops out, comes back and leaves in the middle', () => {
  const g = party(2); race(g, 5); g.addPlayer({ id: 'late', name: 'Late', color: COLORS[4] }); assert.equal(g.status('late').role, 'wait'); assert.ok(g.shown.some(s => s.id === 'late'));
  let r = g.round; race(g, 200, () => g.round === r); assert.equal(g.status('late').role, 'in');
  g.input('late', 1, true); g.setAway('late', true); assert.equal(g.seat('late').steer, 0); g.input('late', 1, true); assert.equal(g.seat('late').steer, 0); r = g.round; race(g, 200, () => g.round === r); assert.equal(g.status('late').role, 'wait', 'not lined up without a phone');
  g.addPlayer({ id: 'late', name: 'Late', color: COLORS[4] }); r = g.round; race(g, 200, () => g.round === r); assert.equal(g.status('late').role, 'in');
  g.removePlayer('p0'); race(g, 3); g.removePlayer('p1'); g.removePlayer('late'); assert.equal(g.phase, 'waiting'); g.step(); g.addPlayer({ id: 'n', name: 'N', color: COLORS[1] }); assert.equal(g.phase, 'ready'); assert.equal(g.round, 1);
});
test('the keyboard gives way to the first phone, and input is only ever left, right, straight', () => {
  const g = new KartEngine(seeded(1)); assert.equal(g.phase, 'waiting'); g.step(); g.addPlayer({ id: KEYBOARD, name: 'You', color: COLORS[2] }); assert.equal(g.people.length, 1);
  g.addPlayer({ id: 'a', name: 'A', color: COLORS[0] }); assert.deepEqual(g.people.map(p => p.id), ['a']); assert.equal(g.phase, 'ready');
  g.input('a', 99, false); assert.equal(g.seat('a').steer, 1); g.input('a', NaN, false); assert.equal(g.seat('a').steer, 0); g.input('nobody', 1, false);
});
