import test from 'node:test';
import assert from 'node:assert/strict';
import { course, MAPS } from '../src/lib/kart/track.ts';
import { KART, KartEngine, KARTS } from '../src/lib/kart/engine.ts';
import { ARMS, drawItem, ITEM_NAMES, ITEMS } from '../src/lib/kart/items.ts';

const { road } = course('wool');
const COLORS = ['#FF5A5F', '#3B9DFF', '#FFE14D', '#2ED573', '#B66DFF', '#FF9416', '#F1F5F9', '#FF8AC4'];
const seeded = seed => { let r = seed; return () => (r = (r * 16807) % 2147483647) / 2147483647; };
/** Karts on the straight before the pins, in this order and this far apart, all driving; no boxes in the way. */
const scene = (...gaps) => {
  const g = new KartEngine(seeded(3)); gaps.forEach((_, i) => g.addPlayer({ id: `p${i}`, name: `P${i}`, color: COLORS[i] })); g.startRace(); g.phase = 'go'; g.arms.boxes = [];
  const ks = gaps.map((back, i) => { const k = g.racers.find(r => r.seat.id === `p${i}`), s = 160 - back, p = road(s, 0); Object.assign(k, p, { s, o: 0, vx: Math.sin(p.h) * 11, vy: Math.cos(p.h) * 11 }); return k; });
  g.racers = ks; g.lookAt(160); return { g, ks };
};
const run = (g, seconds) => { const seen = []; for (let i = 0; i < seconds * 60; i++) { g.step(); seen.push(...g.events); g.events = []; } return seen; };
const give = (g, k, item) => { k.item = item; k.open = 0; g.use(k.seat.id); };

test('boxes stand on the road, apart, and never at the zip, the pins, the spool or the start', () => {
  for (const people of [4, 8]) { const g = new KartEngine(); g.arms.fresh(people); assert.equal(g.arms.boxes.length, course('wool').plan.rows.length * (people > 4 ? 5 : 4)); for (const a of g.arms.boxes) for (const b of g.arms.boxes) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 1.6); }
  for (const id of MAPS) { const { half, plan } = course(id); for (const s of plan.rows) { assert.ok(half(s) > 5, `${id}: narrow at ${s}`); assert.ok(s < plan.zip[0] - 5 || s > plan.zip[1] + 5); assert.ok(Math.abs(s - plan.spool) > 10); assert.ok(Math.abs(s - plan.start) > 10, `${id}: start ${s}`); for (const [at] of plan.pins) assert.ok(Math.abs(at - s) > 8, `${id}: pin near ${s}`); } }
});
test('a box opens after a moment, is back later, and gives nothing to a kart that holds something', () => {
  const { g, ks: [a, b] } = scene(0, 3); g.arms.boxes = [{ ...road(162, 0), gone: 0 }]; const seen = run(g, .5);
  assert.ok(seen.some(e => e.kind === 'box' && e.id === 'p0')); assert.ok(a.item && a.open > 0); assert.ok(!b.item, 'gone for the next one'); assert.equal(g.status('p0').opening, true);
  const held = a.item; g.use('p0'); assert.equal(a.item, held, 'not before it is open'); run(g, 1); assert.equal(a.open, 0); run(g, 2); assert.equal(g.arms.boxes[0].gone, 0);
  g.arms.boxes = [{ ...road(a.s + 1, a.o), gone: 0 }]; run(g, .2); assert.equal(g.arms.boxes[0].gone, 0); assert.equal(a.item, held);
});
test('whoever is last gets what brings them back; the first never gets an iron or a moth', () => {
  const count = f => { const n = Object.fromEntries(ITEMS.map(i => [i, 0])), r = seeded(9); for (let i = 0; i < 4000; i++) n[drawItem(f, r())]++; return n; }, first = count(0), last = count(1);
  assert.equal(first.iron + first.moth, 0); assert.equal(last.button, 0); assert.ok(last.elastic > first.elastic * 3); for (const i of ITEMS) { assert.ok(count(.5)[i] > 0); assert.ok(ITEM_NAMES[i]); }
  const r = seeded(4); for (let i = 0; i < 2000; i++) assert.notEqual(drawItem(1, r(), false), 'moth'); assert.ok(ITEMS.includes(drawItem(1, 1)));
});
test('a yarn ball rolls ahead and tangles the next one, and from the front it rolls back', () => {
  let { g, ks: [a, b] } = scene(0, 8); give(g, b, 'yarn'); assert.equal(b.item, null); assert.equal(g.arms.balls[0].way, 1); let seen = run(g, 1.2);
  assert.ok(seen.some(e => e.kind === 'tangle' && e.id === 'p0')); assert.equal(g.arms.balls.length, 0); assert.ok(a.s - b.s < 8);
  ({ g, ks: [a, b] } = scene(0, 7)); give(g, a, 'yarn'); assert.equal(g.arms.balls[0].way, -1); seen = run(g, 1); assert.ok(seen.some(e => e.kind === 'tangle' && e.id === 'p1')); assert.ok(!seen.some(e => e.kind === 'tangle' && e.id === 'p0'));
});
test('a button lies behind you; an elastic band slings you ahead', () => {
  let { g, ks: [a, b] } = scene(0, 6); give(g, a, 'button'); assert.ok(run(g, 1.2).some(e => e.kind === 'skid' && e.id === 'p1')); assert.equal(g.arms.traps.length, 0);
  ({ g, ks: [a, b] } = scene(0, 8)); give(g, b, 'elastic'); run(g, 1.2); assert.ok(a.s - b.s < 5, `closer: ${a.s - b.s}`);
});
test('a tea cosy takes one hit, an iron takes them all and flattens, and nobody is hit twice in a row', () => {
  const { g, ks: [a, b] } = scene(0, 4); a.cosy = 5; assert.ok(g.arms.hit(a, 'tangle')); assert.equal(a.tangle, 0); assert.equal(a.cosy, 0); assert.ok(!g.arms.hit(a, 'tangle'), 'a moment of peace'); run(g, ARMS.grace + .1); assert.ok(g.arms.hit(a, 'tangle')); assert.ok(a.tangle > 0);
  b.grace = 0; give(g, b, 'iron'); assert.ok(!g.arms.hit(b, 'skid')); a.grace = 0; assert.ok(run(g, 1.5).some(e => e.kind === 'flat' && e.id === 'p0')); assert.equal(b.flat, 0);
});
test('a moth finds whoever is first, never its sender, and slows them down', () => {
  const { g, ks: [a, b, c] } = scene(0, 5, 10); give(g, c, 'moth'); assert.equal(g.arms.moth.target, a); const seen = run(g, 2); assert.deepEqual(seen.filter(e => e.kind === 'eaten').map(e => e.id), ['p0']); assert.equal(g.arms.moth, null); assert.ok(a.s - c.s < 10); assert.ok(b.item === null);
  const front = scene(0, 5); give(front.g, front.ks[0], 'moth'); assert.equal(front.g.arms.moth.target, front.ks[1]);
});
test('only holding a bend for a while winds up a boost', () => {
  const after = held => { const { g, ks: [k] } = scene(0, 3); g.lookAt = () => {}; const boosts = []; for (let i = 0; i < 150; i++) { Object.assign(k, { o: 0, off: false }); k.steer = i / 60 < held ? 1 : 0; g.drift(k, 10, 1 / 60); boosts.push(k.boost); } return Math.max(...boosts); };
  assert.equal(after(.4), 0); assert.equal(after(.8), KART.push[0]); assert.equal(after(1.3), KART.push[1]);
});
test('before a match everybody picks a kart that is still free, keeps their colour, and it starts once all are ready', () => {
  const g = new KartEngine(seeded(2)); COLORS.slice(0, 3).forEach((color, i) => g.addPlayer({ id: `p${i}`, name: `P${i}`, color })); g.ask('pick');
  g.choose('p0', 'shoe'); assert.equal(g.seat('p0').kart, 'trolley', 'somebody has it'); g.choose('p0', 'duck'); g.choose('p0', 'spaceship'); assert.equal(g.seat('p0').kart, 'duck'); assert.equal(g.seat('p0').paint, 'trolley'); g.choose('p1', 'trolley'); assert.equal(g.seat('p1').kart, 'trolley');
  g.ready('p0'); g.choose('p0', 'bath'); assert.equal(g.seat('p0').kart, 'duck', 'ready is ready'); g.ready('p1'); run(g, 2); assert.equal(g.phase, 'pick'); assert.deepEqual(g.status('p2').taken, ['duck', 'trolley']);
  g.setAway('p2', true); run(g, 1); assert.equal(g.phase, 'ready', 'nobody waits for a lost phone'); assert.equal(new Set(g.racers.map(r => r.seat.kart)).size, 4); for (const r of g.racers) if (r.seat.cpu) assert.ok(!g.people.some(p => p.paint === r.seat.paint), 'no computer in the colour of a person');
  const h = new KartEngine(seeded(2)); h.addPlayer({ id: 'a', name: 'A', color: COLORS[0] }); h.ask('pick'); run(h, KART.pick + .1); assert.equal(h.phase, 'ready', 'time is up'); h.use('a'); h.use('nobody'); h.ready('nobody');
  const late = new KartEngine(seeded(2)); late.addPlayer({ id: 'a', name: 'A', color: COLORS[0] }); late.ask('pick'); late.choose('a', 'shoe'); late.addPlayer({ id: 'b', name: 'B', color: COLORS[1] }); assert.equal(new Set(late.people.map(p => p.kart)).size, 2); assert.equal(new Set(late.people.map(p => p.paint)).size, 2);
});
test('a whole evening of eight: every weapon is used, nothing gets stuck, and every number stays a number', () => {
  const g = new KartEngine(seeded(12)), used = new Set(); COLORS.forEach((color, i) => g.addPlayer({ id: `p${i}`, name: `P${i}`, color })); assert.deepEqual(g.people.map(p => p.kart), [...KARTS]);
  for (const p of g.people) p.away = true; g.startRace(); let matches = 0;
  for (let i = 0; i < 60 * 1500 && matches < 2; i++) { g.step(); for (const e of g.events) used.add(e.kind); g.events = []; for (const k of g.racers) assert.ok(Number.isFinite(k.x + k.y + k.h + k.s + k.boost)); assert.ok(g.arms.balls.length < 20 && g.arms.traps.length <= ARMS.traps); if (g.phase === 'over') { matches++; g.startRace(); } }
  assert.equal(matches, 2); for (const i of [...ITEMS, 'tangle', 'skid', 'flat', 'eaten', 'pop']) assert.ok(used.has(i), i);
});
test('the map with most votes is driven, a draw is decided by chance, and without votes it is another one than before', () => {
  const start = votes => { const g = new KartEngine(seeded(7)); votes.forEach((v, i) => { g.addPlayer({ id: `p${i}`, name: `P${i}`, color: COLORS[i] }); }); votes.forEach((v, i) => v && g.vote(`p${i}`, v)); return g; };
  let g = start(['milk', 'desk', 'milk']); g.ready('p0'); assert.equal(g.phase, 'map'); run(g, KART.sureMap + .1); assert.equal(g.phase, 'pick'); assert.equal(g.map.id, 'milk'); assert.equal(g.status('p1').map, 'milk'); assert.ok(g.people.every(p => !p.ready)); g.vote('p0', 'wool'); assert.equal(g.map.id, 'milk', 'too late');
  g = start(['milk', 'nonsense', null]); g.ready('p2'); run(g, 3); assert.equal(g.phase, 'map', 'somebody still thinks'); run(g, KART.vote); assert.equal(g.map.id, 'milk'); assert.equal(g.seat('p1').vote, null);
  g = start(['milk', 'desk']); run(g, KART.sureMap + .1); assert.ok(['milk', 'desk'].includes(g.map.id));
  g = start([null]); run(g, KART.vote + .1); assert.equal(g.map.id, 'wool'); g.startRace(); g.startMatch(); run(g, KART.vote + .1); assert.equal(g.map.id, 'desk');
  g = start([null]); g.vote('p0', 'desk', false); run(g, 2); assert.equal(g.phase, 'map', 'only looked at'); g.ready('p0'); run(g, KART.sureMap + .1); assert.equal(g.map.id, 'desk');
});
test('an arrow on the road slings you ahead; falling in costs time but not the round', () => {
  const on = (id, s, o) => { const { g, ks: [k] } = scene(0, 3); g.setMap(id); g.arms.boxes = []; const p = course(id).road(s, o); g.racers = [k]; Object.assign(k, p, { s, o, vx: Math.sin(p.h) * 11, vy: Math.cos(p.h) * 11 }); return { g, k }; };
  const drive = (g, k, seconds) => { for (let i = 0; i < seconds * 60; i++) g.drive(k, { steer: 0, brake: false }, 1 / 60); const seen = g.events; g.events = []; return seen; };
  const [fs, fo] = course('desk').plan.fast[0]; let { g, k } = on('desk', fs - 4, fo); const seen = drive(g, k, .6); assert.equal(seen.filter(e => e.kind === 'fast').length, 1); assert.ok(k.boost > 0);
  const [a] = course('milk').plan.falls[2]; ({ g, k } = on('milk', a + 6, 5)); k.h += 1; k.item = 'iron'; assert.ok(drive(g, k, .5).some(e => e.kind === 'splash')); assert.ok(k.fell > 0); assert.ok(!g.arms.hit(k, 'tangle')); g.phase = 'go'; g.arms.use(k); assert.equal(k.item, 'iron', 'not under milk'); drive(g, k, KART.fell); assert.equal(k.fell, 0); assert.ok(Math.abs(k.o) < 1); assert.ok(!k.out);
});
for (const id of MAPS) test(`${id}: computers alone get all the way round, and seldom fall in`, () => {
  const g = new KartEngine(seeded(21)); for (let i = 0; i < 4; i++) g.addPlayer({ id: `p${i}`, name: `P${i}`, color: COLORS[i] }); for (const p of g.people) p.away = true; g.setMap(id); g.startRace(); let far = 0, fell = 0, rounds = 0, was = '';
  for (let i = 0; i < 60 * 900 && g.phase !== 'over'; i++) { g.step(); far = Math.max(far, g.leader?.s ?? 0); fell += g.events.filter(e => e.kind === 'splash').length; g.events = []; if (g.phase !== was) { if (g.phase === 'ready') rounds++; was = g.phase; } }
  assert.equal(g.phase, 'over'); assert.ok(far > course(id).total * .4, `only ${far}`); assert.ok(fell / rounds < 8, `${fell} falls in ${rounds} rounds`); console.log(id, 'far', far.toFixed(0), 'falls', fell, 'rounds', rounds);
});
test('only one moth flies: a second one is kept, and a computer does not try', () => {
  const { g, ks: [a, b, c] } = scene(0, 5, 10); give(g, c, 'moth'); const first = g.arms.moth; give(g, b, 'moth'); assert.equal(b.item, 'moth'); assert.equal(g.arms.moth, first); assert.ok(!g.arms.wants(b));
});
test('a loose button is wide enough to be hit', () => {
  const { g, ks: [a] } = scene(0, 30); g.arms.traps.push({ ...road(a.s, a.o + 1.4), t: 2, owner: 'x' }); g.step(); assert.ok(a.skid > 0);
});
test('who changes their vote gets the wait again', () => {
  const g = new KartEngine(seeded(7)); g.addPlayer({ id: 'a', name: 'A', color: COLORS[0] }); g.vote('a', 'milk'); run(g, 1.5); g.vote('a', 'desk'); run(g, 1.5); assert.equal(g.phase, 'map'); run(g, .6); assert.equal(g.phase, 'pick'); assert.equal(g.map.id, 'desk');
  g.ready('a'); assert.equal(g.seat('a').ready, true); g.ready('a'); assert.equal(g.seat('a').ready, false, 'to choose again'); run(g, 2); assert.equal(g.phase, 'pick');
});
test('one press at the right moment is a start boost, hammering is not', () => {
  const boosts = presses => { const { g } = scene(0, 3); g.startRace(); const k = g.racers.find(r => r.seat.id === 'p0'), seen = []; for (let i = 0; i < 60 * 5 && g.phase === 'ready'; i++) { const left = g.wait - g.clock; g.input('p0', 0, presses(left)); g.step(); seen.push(...g.events); g.events = []; } return seen.some(e => e.kind === 'rev' && e.id === 'p0') && k.boost > 0; };
  assert.ok(boosts(left => left < .3)); assert.ok(!boosts(left => left < 1)); assert.ok(!boosts(() => true)); assert.ok(!boosts(left => Math.floor(left * 5) % 2 === 0), 'hammering'); assert.ok(boosts(left => left < .3 || (left < 2 && left > 1.8)), 'an early try is forgiven');
});
test('somebody left behind early is pulled along, but not at the end of a round', () => {
  // How far the last of two gets in one second on a straight, with the first one well ahead
  const run = clock => { const { g } = scene(0, 2); g.startRace(); while (g.phase !== 'go') g.step(); const [a, b] = g.racers, s = 60; Object.assign(a, g.map.road(s + 12, 0)); Object.assign(b, g.map.road(s, 0)); g.clock = clock; for (const k of [a, b]) { k.boost = 0; k.vx = Math.sin(k.h) * KART.top; k.vy = Math.cos(k.h) * KART.top; g.follow(k); } const from = b.s; for (let i = 0; i < 60; i++) g.step(); return b.s - from; };
  assert.ok(run(1) > run(KART.aided[1]) + 1, `${run(1)} ${run(KART.aided[1])}`);
});
