import test from 'node:test';
import assert from 'node:assert/strict';
import { course, MAPS, WIDE } from '../src/lib/kart/track.ts';
import { KART, KartEngine, KARTS, KEYBOARD, thumb, VIEW } from '../src/lib/kart/engine.ts';
import { Pace, SHARP } from '../src/lib/kart/pace.ts';
import { KART_RACE } from '../src/lib/places.ts';

const { half, heading, road, startAt, total, plan } = course('wool'), PINS = plan.pins, VERGE = plan.verge;
const COLORS = ['#FF5A5F', '#3B9DFF', '#FFE14D', '#2ED573', '#B66DFF', '#FF9416', '#F1F5F9', '#FF8AC4'];
const plan_falls = id => course(id).plan.falls.length > 0;
const seeded = seed => { let r = seed; return () => (r = (r * 16807) % 2147483647) / 2147483647; };
const party = (n, seed = 5) => { const g = new KartEngine(seeded(seed)); for (let i = 0; i < n; i++) g.addPlayer({ id: `p${i}`, name: `P${i}`, color: COLORS[i] }); g.startRace(); return g; };
/** People who drive like the computer. */
const race = (g, seconds, each) => { for (let i = 0; i < seconds * 60; i++) { for (const p of g.people) { const k = g.racers.find(r => r.seat === p && !r.out); if (k) { const want = g.think(k); g.input(p.id, Math.abs(want.steer) > .25 ? want.steer : 0, want.brake && Math.hypot(k.vx, k.vy) > 4); } } g.step(); if (each?.(g) === false) return; g.events = []; } };

for (const id of MAPS) test(`${id}: the road never touches itself and no corner is tighter than it is wide`, () => {
  const { half, heading, road, total } = course(id);
  for (let s = 0; s < total; s += 2) {
    const a = heading(s + .5) - heading(s - .5); assert.ok(1 / Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > WIDE + .8, `corner at ${s}`);
    for (let u = s + 24; u < total - 24 + s; u += 2) { const p = road(s, 0), q = road(u, 0); assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > half(s) + half(u) + 1); }
  }
});
for (const id of MAPS) test(`${id}: beside the road is never the quickest way, the best line round stays on it`, () => {
  const { half, road, total, plan: { verge: VERGE } } = course(id), lanes = Array.from({ length: 41 }, (_, i) => -1 + i / 20), out = VERGE - .6, n = Math.floor(total), side = (s, u) => Math.abs(u) * (half(s) + out);
  let cost = lanes.map(() => 0); const from = [];
  for (let s = 0; s < 2 * n; s++) {
    const P = lanes.map(u => road(s, u * (half(s) + out))), Q = lanes.map(u => road(s + 1, u * (half(s + 1) + out))), next = [], way = [];
    lanes.forEach((_, j) => { let best = Infinity, w = 0; for (let i = Math.max(0, j - 5); i <= Math.min(40, j + 5); i++) { const c = cost[i] + Math.hypot(P[i].x - Q[j].x, P[i].y - Q[j].y) / (side(s, (lanes[i] + lanes[j]) / 2) > half(s) ? KART.cloth : KART.top); if (c < best) { best = c; w = i; } } next.push(best); way.push(w); });
    cost = next; from.push(way);
  }
  let j = cost.indexOf(Math.min(...cost)); for (let s = 2 * n - 1; s >= 0; s--) { const i = from[s][j]; assert.ok(side(s, (lanes[i] + lanes[j]) / 2) <= half(s), `over the cloth at ${s % n}`); j = i; }
});
for (const id of MAPS) test(`${id}: nobody gets past the rope or stuck on it, and where there is none they fall in and come back`, () => {
  const { half, heading, road, total, open, plan: { verge: VERGE } } = course(id); let fell = 0;
  for (let at = 0; at < total; at += 13) for (const side of [-1, 1]) for (const lean of [.3, .9, 1.5]) {
    const g = party(1), k = g.racers.find(r => !r.seat.cpu), h = heading(at) + side * lean, p = road(at, side * (half(at) - 1)); g.setMap(id); g.phase = 'go'; g.pins = []; g.spool.x = 999;
    Object.assign(k, { x: p.x, y: p.y, h, s: at, o: side * (half(at) - 1), vx: Math.sin(h) * KART.top, vy: Math.cos(h) * KART.top });
    for (let i = 0; i < 180; i++) { g.drive(k, Object.assign(k.seat, { steer: 0, brake: false }), 1 / 60); if (k.fell) fell++; else assert.ok(Math.abs(k.o) < half(k.s) + (open(k.s) ? KART.afloat : VERGE) + .01, `past the rope at ${at}: ${k.o}`); }
    assert.ok(k.s - at > 4, `stuck at ${at}: ${k.s - at}`);
  }
  assert.equal(fell > 0, plan_falls(id));
});
test('a round that goes on for long needs less and less of a lead', () => {
  const g = party(4); g.phase = 'go'; const lead = t => { g.clock = t; return g.lead; };
  assert.equal(lead(0), KART.lead); const [from, to, least] = KART.hurry; assert.equal(lead(from), KART.lead); assert.ok(lead(35) < lead(25)); assert.equal(lead(to), least); assert.equal(lead(300), least); assert.ok(from >= 12 && to <= 60 && least < 8);
});
test('the ball of any pin throws you beside the track', () => {
  for (const [s, o] of PINS) {
    const g = party(1), k = g.racers.find(r => !r.seat.cpu), p = road(s - 3, o + .3); g.phase = 'go'; g.racers = [k]; let landed = null;
    const other = { ...k, seat: { ...k.seat, id: 'x', cpu: true }, s: s - 9, ...road(s - 9, 0) }; g.racers.push(other);
    Object.assign(k, p, { s: s - 3, o: o + .3, h: Math.atan2(road(s, o).x - p.x, road(s, o).y - p.y) });
    for (let i = 0; i < 180 && landed === null; i++) { g.step(); if (g.events.some(e => e.kind === 'land' && e.id === k.seat.id)) landed = Math.abs(k.o) - half(k.s); g.events = []; }
    assert.ok(landed > .8, `pin at ${s}: ${landed}`);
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
  assert.equal(startAt(60), plan.zip[0] - 2); assert.equal(startAt(120), 120); assert.ok(Math.abs(startAt(total * 2 + 60) - total * 2 - plan.zip[0] + 2) < 1e-6);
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
  g.again(); assert.equal(g.phase, 'over', 'not by accident'); for (let i = 0; i < 120; i++) g.step(); g.again(); assert.equal(g.phase, 'map'); assert.ok(g.standings().every(s => s.wins === 0)); assert.ok(!KART_RACE.over(g));
});
test('alone and out: the computers finish at once and you are back soon', () => {
  const g = party(1); let outAt = 0; for (let i = 0; i < 60 * 60; i++) { g.input('p0', 1, false); g.step(); if (!outAt && g.racers.some(r => r.seat.id === 'p0' && r.out)) outAt = g.t; if (outAt && g.round === 2) break; }
  assert.ok(outAt > 0); assert.equal(g.round, 2); assert.equal(g.status('p0').role, 'in'); assert.equal(g.events.filter(e => e.kind === 'round').length, 1);
});
test('somebody joins, drops out, comes back and leaves in the middle', () => {
  const g = party(2); race(g, 5); g.addPlayer({ id: 'late', name: 'Late', color: COLORS[4] }); assert.equal(g.status('late').role, 'wait'); assert.ok(g.shown.some(s => s.id === 'late'));
  let r = g.round; race(g, 200, () => g.round === r); assert.equal(g.status('late').role, 'in');
  g.input('late', 1, true); g.setAway('late', true); assert.equal(g.seat('late').steer, 0); g.input('late', 1, true); assert.equal(g.seat('late').steer, 0); r = g.round; race(g, 200, () => g.round === r); assert.equal(g.status('late').role, 'wait', 'not lined up without a phone');
  for (const s of g.standings()) s.wins = 0; // or the match may be over, and there is no next round
  g.addPlayer({ id: 'late', name: 'Late', color: COLORS[4] }); r = g.round; race(g, 200, () => g.round === r); assert.equal(g.status('late').role, 'in');
  g.removePlayer('p0'); race(g, 3); g.removePlayer('p1'); g.removePlayer('late'); assert.equal(g.phase, 'waiting'); g.step(); g.addPlayer({ id: 'n', name: 'N', color: COLORS[1] }); assert.equal(g.phase, 'map'); g.vote('n', 'wool'); for (let i = 0; i < KART.sureMap * 60 + 6; i++) g.step(); assert.equal(g.phase, 'pick'); g.ready('n'); for (let i = 0; i < 60; i++) g.step(); assert.equal(g.phase, 'ready'); assert.equal(g.round, 1);
});
test('the keyboard gives way to the first phone, and input is only ever left, right, straight', () => {
  const g = new KartEngine(seeded(1)); assert.equal(g.phase, 'waiting'); g.step(); g.addPlayer({ id: KEYBOARD, name: 'You', color: COLORS[2] }); assert.equal(g.people.length, 1);
  g.addPlayer({ id: 'a', name: 'A', color: COLORS[0] }); assert.deepEqual(g.people.map(p => p.id), ['a']); assert.equal(g.phase, 'map');
  g.input('a', 99, false); assert.equal(g.seat('a').steer, 1); g.input('a', NaN, false); assert.equal(g.seat('a').steer, 0); g.input('nobody', 1, false);
});
/** One kart alone on the straight, driven by `thumbs(second)`; far behind it a computer, so the round goes on. */
const alone = (seconds, thumbs) => {
  const g = party(1), k = g.racers.find(r => !r.seat.cpu), at = 120; g.phase = 'go'; g.racers = [k];
  Object.assign(k, road(at, 0), { s: at, o: 0, vx: Math.sin(heading(at)) * KART.top, vy: Math.cos(heading(at)) * KART.top });
  const seen = []; for (let i = 0; i < seconds * 60; i++) { const [steer, brake] = thumbs(i / 60); g.drive(k, Object.assign(k.seat, { steer, brake }), 1 / 60); seen.push({ h: k.h, s: k.s, speed: k.vx * Math.sin(k.h) + k.vy * Math.cos(k.h) }); }
  return seen;
};
const degrees = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180 / Math.PI;
test('a tap nudges, holding turns fully, letting go straightens at once', () => {
  const turned = press => { const r = alone(1.2, t => [t < press ? 1 : 0, false]); return degrees(r[0].h, r.at(-1).h); };
  assert.ok(turned(.1) > 2 && turned(.1) < 9, `tap: ${turned(.1)}`); assert.ok(turned(.2) < 15, `short: ${turned(.2)}`); assert.ok(turned(.5) > 35, `hold: ${turned(.5)}`);
  let v = 0; for (let i = 0; i < 24; i++) v = thumb(v, 1, 1 / 60); assert.equal(v, 1); for (let i = 0; i < 7; i++) v = thumb(v, 0, 1 / 60); assert.equal(v, 0);
  v = 1; for (let i = 0; i < 40; i++) { v = thumb(v, -1, 1 / 60); assert.ok(Math.abs(v) <= 1); } assert.equal(v, -1);
});
test('both sides at once: stop, then back up slowly and straight, and drive on afterwards', () => {
  const r = alone(3, t => [0, t < 1.5]), low = Math.min(...r.map(x => x.speed)), far = Math.max(...r.slice(0, 90).map(x => x.s)), back = r[89].s;
  assert.ok(Math.abs(low + KART.back) < .01, `backwards: ${low}`); assert.ok(r[40].speed < 0, 'soon'); assert.ok(far - back > 1.5 && far - back < 5, `back by ${far - back}`);
  assert.ok(degrees(r[0].h, r[89].h) < .01); assert.ok(r.at(-1).speed > 8);
});
test('computers brake at the spool but never back up, and wait when they are far ahead of everybody who plays', () => {
  const g = party(1), k = g.racers.find(r => r.seat.cpu); g.phase = 'go'; for (let i = 0; i < 120; i++) g.drive(k, { steer: 0, brake: true }, 1 / 60);
  assert.ok(k.vx * Math.sin(k.h) + k.vy * Math.cos(k.h) > 3); g.best = k.s; assert.equal(g.easy(k), 1); g.best = k.s + 5; assert.equal(g.easy(k), 1); g.best = k.s - KART.wait; assert.ok(Math.abs(g.easy(k) - 1 + KART.easy) < 1e-9);
});
test('the camera is one real angle, and far enough ahead to win is still in the picture', () => {
  assert.ok(Math.abs(Math.hypot(VIEW.tilt, VIEW.rise) - 1) < .001);
  const back = (VIEW.floor - VIEW.midY) / (VIEW.far * VIEW.tilt);
  assert.ok(back > KART.lead + 1 && back < KART.lead + 3, `the picture reaches ${back.toFixed(1)} back`);
});

test('the picture gets smaller only where that helps', () => {
  const run = (p, ms, n = 90) => { let changed = 0; for (let i = 0; i < n; i++) changed += p.frame(ms(p)); return changed; };
  const good = new Pace(); run(good, () => 16.7, 900); assert.equal(good.sharp, 1);
  const slow = new Pace(); run(slow, p => 40 * p.sharp ** 2, 900); assert.equal(slow.sharp, SHARP[1]);
  const tv = new Pace(); run(tv, () => 33.3, 90); assert.equal(tv.sharp, SHARP[1]); run(tv, () => 33.3, 900); assert.equal(tv.sharp, 1, 'a screen with 30 pictures a second');
  const away = new Pace(); run(away, () => 5000, 200); assert.equal(away.sharp, 1); // another tab
});

/** A round under way; everybody but the first kart of p0 keeps driving by itself. */
const going = (n, seed) => { const g = party(n, seed); g.phase = 'go'; g.arms.boxes = []; return g; };
const frames = (g, seconds) => { const seen = []; for (let i = 0; i < seconds * 60; i++) { g.step(); seen.push(...g.events); g.events = []; } return seen; };
const kartOf = (g, id) => g.racers.find(r => r.seat.id === id);
test('a match that is over stays over when the champion goes home, and is scored once', () => {
  const g = going(2); const [a, b] = ['p0', 'p1'].map(id => kartOf(g, id)); a.seat.wins = KART.wins - 1; for (const k of g.racers) if (k !== a) g.drop(k); g.events = [];
  assert.equal(frames(g, .1).filter(e => e.kind === 'match').length, 1); assert.equal(g.phase, 'over'); g.removePlayer('p0');
  const seen = frames(g, 3); assert.equal(g.phase, 'over'); assert.equal(seen.filter(e => e.kind === 'match' || e.kind === 'round').length, 0);
  assert.ok(g.leader); g.status('p1'); g.standings(); assert.equal(g.danger(b), 0); assert.ok(Number.isFinite(g.cam.x + g.cam.y)); assert.ok(g.canAgain);
});
test('a late joiner does not get the kart or paint of a computer that is racing', () => {
  for (let seed = 1; seed < 20; seed++) {
    const g = going(1, seed), cpus = g.racers.filter(r => r.seat.cpu).map(r => r.seat);
    g.addPlayer({ id: 'late', name: 'L', color: COLORS[KARTS.indexOf(cpus[0].kart)] }); const late = g.seat('late');
    assert.ok(!cpus.some(c => c.kart === late.kart || c.paint === late.paint), `seed ${seed}`);
  }
});
test('the hem has room for people first, then computers', () => {
  const g = party(1); g.line(16); for (let i = 1; i < 8; i++) g.addPlayer({ id: `p${i}`, name: `P${i}`, color: COLORS[i] }); g.round = 2;
  assert.equal(g.shown.length, KART.most); assert.equal(g.shown.filter(s => !s.cpu).length, 8);
});
test('whoever never had a kart is not level with those who raced', () => {
  const g = going(2); g.addPlayer({ id: 'late', name: 'L', color: COLORS[5] }); assert.ok(!g.standings().some(s => s.id === 'late')); assert.ok(g.standings().some(s => s.id === 'p1'));
  assert.ok(!KART_RACE.places(g).some(p => p.ids.includes('late'))); g.startMatch(); assert.equal(g.standings().length, 3, 'before anybody raced, everybody is there');
});
for (const id of MAPS) test(`${id}: no round starts beside an open edge, in the zip, among pins or at the spool`, () => {
  const c = course(id);
  for (let s = 0; s < c.total * 2; s += .5) {
    const at = c.startAt(s); assert.ok(at <= s && s - at < c.total / 2, `${s} -> ${at}`);
    for (const [a, b] of c.busy) assert.ok(!(c.lap(at) > a + 1e-5 && c.lap(at) < b), `${s} -> ${at} inside ${a}..${b}`);
    for (let back = 0; back <= KART.row; back += .2) assert.ok(!c.open(at - back), `${s} -> ${at}`);
  }
});
test('a new match has a clean road', () => {
  const g = going(2); g.arms.traps.push({ ...g.map.road(100, 0), t: 0, owner: 'x' }); g.arms.balls.push({ t: 0 }); g.arms.moth = { t: 0 }; g.startMatch();
  assert.equal(g.arms.traps.length + g.arms.balls.length, 0); assert.equal(g.arms.moth, null);
});
test('a brake pressed just before GO slings you ahead; earlier or held gives nothing and nobody rolls back', () => {
  const start = press => {
    const g = party(3); g.random = () => .99; const seen = [];
    while (g.phase === 'ready') { const left = g.wait - g.clock; g.input('p0', 0, left < .3); g.input('p1', 0, left < 1.5 && left > 1); g.input('p2', 0, press); g.step(); seen.push(...g.events); g.events = []; }
    return { g, seen };
  };
  const { g, seen } = start(true); assert.deepEqual(seen.filter(e => e.kind === 'rev').map(e => e.id), ['p0']); assert.equal(kartOf(g, 'p0').boost, KART.start); assert.equal(kartOf(g, 'p2').boost, 0);
  assert.equal(seen.filter(e => e.kind === 'tick').length, 2); const k = kartOf(g, 'p2'), from = k.s; frames(g, KART.latch - .1); assert.ok(k.s > from, 'held brake is ignored'); frames(g, 1); assert.ok(k.vx * Math.sin(k.h) + k.vy * Math.cos(k.h) < 0, 'then it counts');
  const h = start(true).g; frames(h, KART.latch + .1); h.input('p2', 0, false); h.input('p2', 0, true); assert.equal(kartOf(h, 'p2').held, false, 'later on a brake is a brake');
});
test('both sides pressed on GO, a little late, still sling you ahead and never brake', () => {
  const start = (late, before = false) => { const g = party(3); g.random = () => .99; while (g.phase === 'ready') { if (before) g.input('p0', 0, g.wait - g.clock < .3); g.step(); } g.events = []; frames(g, late); g.input('p0', 0, false); g.input('p0', 0, true); const revs = g.events.filter(e => e.kind === 'rev' && e.id === 'p0').length, from = kartOf(g, 'p0').s; frames(g, .5); g.input('p0', 0, false); frames(g, .5); return [revs, kartOf(g, 'p0').s - from]; };
  const [on, far] = start(.2), [late, less] = start(.7); assert.equal(on, 1); assert.equal(late, 0); assert.ok(less > 0, 'too late is no brake either'); assert.ok(far > 0); assert.equal(start(.1, true)[0], 0, 'not twice');
});
test('the kart of somebody whose phone is gone drives no faster than a computer', () => {
  const g = going(3), k = kartOf(g, 'p0'); g.setAway('p0', true); let most = 0; for (let i = 0; i < 180 && !k.out; i++) { k.boost = 0; g.step(); most = Math.max(most, Math.hypot(k.vx, k.vy)); } assert.ok(most > 5 && most < KART.top * KART.pace * 1.15, `${most}`);
});
test('later rounds count down 2.4 s, and computers get the start boost now and then', () => {
  const g = going(1); g.line(16); assert.equal(g.wait, KART.ready); assert.equal(frames(g, KART.ready + .05).filter(e => e.kind === 'tick').length, 2);
  let n = 0, all = 0; for (let i = 0; i < 200; i++) { g.line(16); g.events = []; g.go(); n += g.events.filter(e => e.kind === 'rev').length; all += 3; g.events = []; }
  assert.ok(n / all > .12 && n / all < .3, `${n / all}`);
});
test('whoever is out throws one button ahead of the leader, clear of pins and spool', () => {
  const g = going(3), k = kartOf(g, 'p0'); g.drop(k); g.events = []; assert.equal(g.status('p0').heckle, false); g.use('p0'); assert.equal(g.arms.traps.length, 0, 'not at once');
  g.t += KART.heckle + .1; assert.equal(g.status('p0').heckle, true); g.setAway('p0', true); g.use('p0'); assert.equal(g.arms.traps.length, 0); g.setAway('p0', false); g.use('p0'); g.use('p0');
  assert.equal(g.arms.traps.length, 1); assert.equal(g.arms.traps[0].paint, k.seat.paint); assert.equal(g.arms.traps[0].owner, 'p0'); assert.deepEqual(g.events.map(e => e.kind), ['heckle']); assert.equal(g.status('p0').heckle, false);
  g.t += KART.reload + .1; assert.equal(g.status('p0').heckle, true, 'the next one'); g.use('p0'); assert.equal(g.arms.traps.length, 2); assert.equal(g.status('p0').heckle, false);
  for (const id of MAPS) for (let s = 0; s < course(id).total; s += 3) {
    const g = going(3), k = kartOf(g, 'p0'); g.setMap(id); g.drop(k); g.t += 3; const l = g.racers.find(r => r !== k); l.s = s; g.use('p0'); const q = g.arms.traps[0], c = g.map;
    let near = Infinity, at = 0; for (let u = s; u < s + c.total / 2; u += .25) { const p = c.road(u, 0), d = Math.hypot(p.x - q.x, p.y - q.y); if (d < near) { near = d; at = u; } }
    assert.ok(near < c.half(at), `on the road ${id} ${s}`);
    for (const m of [...c.plan.pins.map(p => p[0]), c.plan.spool]) assert.ok(Math.abs(c.lap(at - m + c.total / 2) - c.total / 2) > KART.clear - 1, `${id} ${s}: by ${m}`);
  }
});
test('danger rises towards the edge of the picture; a duel is two left', () => {
  const g = going(3), l = g.leader, k = g.racers.find(r => r !== l); assert.equal(g.danger(l), 0); assert.equal(g.duel, false);
  const at = y => { g.view = () => [960, y]; return g.danger(k); }, edge = VIEW.floor + 30;
  assert.equal(at(edge - KART.edge - 1), 0); assert.ok(Math.abs(at(edge - KART.edge / 2) - .5) < 1e-9); assert.equal(at(edge + 5), 1); assert.equal(g.status(k.seat.id).danger, true);
  g.view = () => [1960 - 30, 400]; assert.ok(g.danger(k) > .7); g.view = () => [-10, 400]; assert.ok(g.danger(k) > .7);
  for (const r of g.alive.slice(2)) g.drop(r); assert.equal(g.duel, true); g.phase = 'ready'; assert.equal(g.duel, false); assert.equal(g.danger(k), 0); assert.equal(g.status('p0').rev, true);
});
test('the phone knows how far the drift is wound up', () => {
  const g = going(1), k = kartOf(g, 'p0'); for (const [held, want] of [[0, 0], [KART.drift[0], 1], [KART.drift[1], 2]]) { k.charge = held; assert.equal(g.status('p0').charge, want); }
});
