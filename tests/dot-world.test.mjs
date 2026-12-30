import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import { World, OTHER, SEA, LAND_NAMES, MAPS, LANE } from '../src/lib/dots/world.ts';
import { DotsEngine, reach, WALL, CHARGE_AFTER, CHARGE_HITS, CHARGE_LAST, CHARGE_PACE, CHARGE_RAMP, BOUNTY, FARM, FORT, FORT_HOLDS, KING_FROM, PORT, SAIL, SPECIAL, BACK, CANNON, COUNTDOWN, CROWN, DROP_EVERY, DROP_FIRST, DROPS, FIGHT, FLANK, FRESH, FRESH_PER_LAND, GIFT, GROW, GUARDS, GUARDS_MOST, HOLD, HORSES, HORSES_LAST, KEEP, LENGTHS, MAX, OWNED, RULE, SPLIT, SQUADS, START, TAKE, TURN_FIGHT } from '../src/lib/dots/engine.ts';
import { cleanDotsInput } from '../src/lib/dots/server.js';

const world = new World(0), L = name => { const i = world.named(name); assert.ok(i >= 0, `no land called ${name}`); return i; };
const random = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const run = (g, seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) g.step(1 / 60); };
/** Runs until something is so, and not longer: a land that was just taken starts sending soldiers at once. */
const until = (g, so, most) => { for (let i = 0; i < most * 60 && !so(); i++) g.step(1 / 60); assert.ok(so(), 'it never happened'); };
/** The same, while no land sends new soldiers, so that every soldier can be counted. */
const quiet = (g, so, most) => { for (let i = 0; i < most * 60 && !so(); i++) { g.grow.fill(1e9); g.step(1 / 60); } assert.ok(so(), 'it never happened'); };
/** Puts a general in the middle of a land, or `dx` units east of it. */
const put = (g, who, name, dx = 0) => { const n = g.nations[who], l = world.lands[L(name)]; n.x = l.x + dx; n.y = l.y; n.m = 0; };
const give = (g, name, who, guards = 0) => { g.owner[L(name)] = who; g.guards[L(name)] = guards; };
/** Two people at home in chosen lands, no computers, and the match already running. No land sends new soldiers unless `grows`, so that the numbers are exact. */
const duel = (a = 'France', b = 'Turkey', seed = 1, grows = false) => {
  const g = new DotsEngine(world, random(seed)); g.addPlayer({ id: 'a', name: 'Ann', color: '#FF5A5F' }); g.addPlayer({ id: 'b', name: 'Bob', color: '#3B9DFF' }); g.setCpus(0);
  for (const id of ['a', 'b']) g.input(id, { kind: 'ready' }); assert.equal(g.phase, 'countdown'); assert.equal(g.nations.length, 2);
  g.owner.fill(-1); g.guards.fill(0); g.kind.fill(0); [a, b].forEach((name, i) => { g.nations[i].home = L(name); give(g, name, i, HOLD); put(g, i, name); });
  g.grow.fill(grows ? GROW : 1e9); run(g, COUNTDOWN + 0.05); assert.equal(g.phase, 'playing'); g.happened.length = 0; return g;
};
const sea = () => { const [x, y] = world.spot(18.5, 34.5); assert.equal(world.at(x, y), SEA); return [x, y]; };
/** Everything has to add up. */
const sound = g => {
  const lands = g.nations.map(() => 0), coming = g.nations.map(() => 0); g.owner.forEach(o => { assert.ok(o >= -1 && o < g.nations.length); if (o >= 0) lands[o]++; }); for (const r of g.recruits) coming[r.n]++;
  g.nations.forEach((n, i) => {
    assert.ok(Number.isInteger(n.soldiers) && n.soldiers >= 0, `${n.name} has ${n.soldiers} soldiers`); assert.equal(n.lands, lands[i], n.name); assert.equal(n.coming, coming[i], n.name);
    assert.ok(n.x >= 0.5 && n.x <= world.w - 0.5 && n.y >= 0.5 && n.y <= world.h - 0.5, `${n.name} is off the map`); assert.ok(n.down >= 0 || n.down > -0.1);
  });
  g.guards.forEach((k, l) => { assert.ok(k >= 0 && k <= GUARDS_MOST, `${k} guards`); if (k > 0) assert.ok(g.owner[l] >= 0, 'guards belong to somebody'); });
  g.take.forEach((t, l) => { assert.ok(t >= 0 && t < 1.2); if (t > 0) assert.ok(g.by[l] >= 0); });
  for (const s of g.squads) { assert.ok(Number.isInteger(s.soldiers) && s.soldiers > 0 && g.nations[s.n], 'a part has soldiers and a general'); assert.ok(s.x >= 0.5 && s.x <= world.w - 0.5 && s.y >= 0.5 && s.y <= world.h - 0.5, 'a part is off the map'); }
  g.nations.forEach((n, i) => { assert.ok(g.squads.filter(s => s.n === i).length <= SQUADS); if (n.lands > 0) assert.ok(n.home >= 0 && g.owner[n.home] === i, `${n.name} has land but no capital`); assert.ok(Number.isFinite(n.face)); });
  assert.ok(g.drops.length <= DROPS); for (const d of g.drops) assert.equal(world.at(d.x, d.y), d.land, 'a drop lies in its land');
  // The crown is on nobody, or on somebody whom nobody has more lands than.
  assert.ok(g.king >= -1 && g.king < g.nations.length); if (g.king >= 0) assert.equal(g.nations[g.king].lands, Math.max(...lands), 'the crown is on the leader');
  g.nations.forEach((n, i) => { assert.equal(n.farms, [...g.owner].filter((o, l) => o === i && g.kind[l] === FARM).length); assert.equal(n.port, [...g.owner].some((o, l) => o === i && g.kind[l] === PORT)); });
  // A capital hangs together with itself; every land that is joined belongs to somebody and touches another joined land of his; and the count of what is cut off is right.
  g.nations.forEach((n, i) => {
    if (n.lands > 0) assert.equal(g.joined[n.home], 1, `${n.name}'s capital`); assert.equal(n.cut, [...g.owner].filter((o, l) => o === i && !g.joined[l]).length, `${n.name}'s lands that are cut off`);
    g.owner.forEach((o, l) => { if (o === i && g.joined[l] && l !== n.home) assert.ok(world.lands[l].link.some(k => g.owner[k] === i && g.joined[k]), `${world.lands[l].name} is joined to nothing`); });
    assert.ok(!n.wall || n.m <= 0.1, 'a shield wall does not walk'); assert.ok(n.run >= 0 && n.impact >= 0 && n.still >= 0);
  });
  g.joined.forEach((j, l) => { if (j) assert.ok(g.owner[l] >= 0); });
};

test('the map of Europe: real places lie in the right land, seas are sea, and every land has room to stand in', () => {
  const at = (lon, lat) => { const v = world.at(...world.spot(lon, lat)); return v >= 0 ? world.lands[v].name : v; };
  for (const [city, lon, lat, land] of [['Paris', 2.3, 48.9, 'France'], ['Berlin', 13.4, 52.5, 'Germany'], ['Madrid', -3.7, 40.4, 'Spain'], ['Moscow', 37.6, 55.8, 'Russia'], ['Cairo', 31.2, 30, 'Egypt'], ['Kyiv', 30.5, 50.4, 'Ukraine'], ['Sevastopol', 33.6, 44.7, 'Ukraine'],
    ['London', -0.5, 51.6, 'Britain'], ['Dublin', -7, 53.3, 'Britain'], ['Rome', 12.6, 42, 'Italy'], ['Warsaw', 21, 52.2, 'Poland'], ['Ankara', 32.9, 39.9, 'Turkey'], ['Vienna', 16, 48, 'Germany'], ['Athens', 22.5, 39, 'the Balkans'], ['Oslo', 10.5, 60.5, 'Norway'], ['Reykjavik', -19, 65, 'Iceland'], ['Kaliningrad', 21, 54.7, 'Poland']]) assert.equal(at(lon, lat), land, city);
  for (const [name, lon, lat] of [['the Atlantic', -20, 45], ['the Mediterranean', 18.5, 34.5], ['the North Sea', 3, 56], ['the Black Sea', 35, 43.3], ['the Bay of Biscay', -5, 45.5]]) assert.equal(at(lon, lat), SEA, name);
  assert.equal(at(53, 33), OTHER, 'Iran is on the picture but not in the match'); assert.equal(world.at(-5, 3), SEA); assert.equal(world.at(world.w + 3, 3), SEA);
  assert.ok(world.lands.length >= 20 && world.lands.length <= 30, `${world.lands.length} lands`); assert.equal(new Set(world.lands.map(l => l.name)).size, world.lands.length);
  world.lands.forEach((l, i) => {
    assert.equal(l.id, i); assert.equal(world.at(l.x, l.y), i, `the middle of ${l.name}`); assert.ok(l.r >= 0.8 && l.size > 4, l.name); assert.ok(l.rings.length > 0 && l.rings.every(r => r.length >= 6), l.name);
    for (const b of l.next) { assert.notEqual(b, i); assert.ok(world.lands[b].next.includes(i), `${l.name} and ${world.lands[b].name}`); }
  });
  assert.ok(world.lands[L('France')].next.includes(L('Spain'))); assert.ok(!world.lands[L('France')].next.includes(L('Poland'))); assert.equal(world.lands[L('Iceland')].next.length, 0);
  assert.ok(world.lines.length > 100 && world.other.length > 10); assert.ok(LAND_NAMES.length > 100 && LAND_NAMES.includes('Japan') && LAND_NAMES.includes('Texas')); assert.ok(MAPS.length >= 1);
  // Lands hang together where they touch and across a short stretch of sea, and every land can be reached from every other.
  const joins = (a, b) => world.lands[L(a)].link.includes(L(b)) && world.lands[L(b)].link.includes(L(a));
  for (const [a, b] of [['France', 'Spain'], ['Britain', 'France'], ['Spain', 'Morocco'], ['the Balkans', 'Turkey'], ['Germany', 'Sweden'], ['Italy', 'Tunisia']]) assert.ok(joins(a, b), `${a} and ${b}`);
  for (const [a, b] of [['France', 'Poland'], ['Egypt', 'Turkey'], ['Italy', 'Libya'], ['Britain', 'Norway']]) assert.ok(!joins(a, b), `${a} and ${b}`);
  world.lands.forEach((l, i) => { for (const b of l.next) assert.ok(l.link.includes(b)); assert.ok(l.link.length > 0, `${l.name} is joined to nothing`); assert.equal(new Set(l.link).size, l.link.length); assert.ok(!l.link.includes(i)); });
  const seen = [0]; for (let q = 0; q < seen.length; q++) for (const k of world.lands[seen[q]].link) if (!seen.includes(k)) seen.push(k); assert.equal(seen.length, world.lands.length, 'the map hangs together');
  for (const k of world.lanes) { assert.ok(!world.lands[k.a].next.includes(k.b)); const long = Math.hypot(k.x1 - k.x0, k.y1 - k.y0); assert.ok(long <= LANE || world.lands[k.a].name === 'Iceland' || world.lands[k.b].name === 'Iceland', `${world.lands[k.a].name} to ${world.lands[k.b].name} is ${long.toFixed(1)}`); }
});

test('a match starts at once: everybody gets a home far from the others, a hundred soldiers and guards at home', () => {
  const g = new DotsEngine(world, random(3)); g.addPlayer({ id: 'a', name: 'Ann', color: '#FF5A5F' }); g.addPlayer({ id: 'b', name: 'Bob', color: '#3B9DFF' }); g.setCpus(2);
  g.input('a', { kind: 'ready' }); assert.equal(g.phase, 'lobby'); g.input('b', { kind: 'ready' }); assert.equal(g.phase, 'countdown'); assert.equal(g.nations.length, 4);
  assert.equal(new Set(g.nations.map(n => n.home)).size, 4); assert.equal(new Set(g.nations.map(n => n.color.toLowerCase())).size, 4);
  g.nations.forEach((n, i) => { assert.equal(g.owner[n.home], i); assert.equal(g.guards[n.home], CROWN); assert.equal(g.capital(n.home), i); assert.equal(n.soldiers, START); assert.equal(n.lands, 1); assert.equal(world.at(n.x, n.y), n.home); });
  for (const a of g.nations) for (const b of g.nations) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 7, 'homes too close');
  // About one land in five is a fort, a farm or a port, and nobody starts in one.
  const special = [...g.kind].map((k, l) => k ? l : -1).filter(l => l >= 0); assert.equal(special.length, Math.round(world.lands.length / SPECIAL)); for (const what of [FORT, FARM, PORT]) assert.ok(g.kind.includes(what), `no land of kind ${what}`);
  for (const n of g.nations) assert.equal(g.kind[n.home], 0); assert.equal(g.king, -1, 'nobody wears the crown yet');
  for (const l of special) if (g.kind[l] === PORT) assert.ok(world.lines.some(k => (k.a === l && k.b === SEA) || (k.b === l && k.a === SEA)), 'a port lies at the sea');
  // Nobody walks before the count is over.
  const before = g.nations[0].x; g.input('a', { kind: 'move', a: 0, m: 1 }); run(g, 1); assert.equal(g.nations[0].x, before); run(g, COUNTDOWN); assert.equal(g.phase, 'playing'); run(g, 0.5); assert.ok(g.nations[0].x > before + 2); sound(g);
  assert.equal(g.need, Math.ceil(world.lands.length * RULE));
});

test('standing in a land takes it, soldiers stay there as guards, and a small army takes longer', () => {
  const g = duel(); put(g, 0, 'Spain'); run(g, 0.8); assert.equal(g.owner[L('Spain')], -1); assert.equal(g.by[L('Spain')], 0); assert.ok(g.take[L('Spain')] > 0.2 && g.take[L('Spain')] < 1);
  until(g, () => g.owner[L('Spain')] === 0, 1.5); assert.equal(g.guards[L('Spain')], HOLD); assert.equal(g.nations[0].soldiers, START - HOLD); assert.equal(g.nations[0].lands, 2); assert.equal(g.take[L('Spain')], 0);
  assert.deepEqual(g.happened.filter(e => e.n === 'take').map(e => [e.who, e.land]), [[0, L('Spain')]]); sound(g);
  // Twenty soldiers need much longer than a hundred for a land of the same kind, and can't leave a full guard.
  g.grow.fill(1e9); g.recruits.length = 0; g.nations[0].coming = 0; g.nations[0].soldiers = 20; put(g, 0, 'Germany'); run(g, 2.5); assert.equal(g.owner[L('Germany')], -1); run(g, 4); assert.equal(g.owner[L('Germany')], 0); assert.equal(g.guards[L('Germany')], 19); assert.equal(g.nations[0].soldiers >= 1, true);
  // Walk away before it is done and the land forgets you.
  g.nations[0].soldiers = START; put(g, 0, 'Italy'); run(g, 0.5); assert.ok(g.take[L('Italy')] > 0); put(g, 0, 'France'); run(g, 2); assert.equal(g.take[L('Italy')], 0); assert.equal(g.by[L('Italy')], -1); assert.equal(g.owner[L('Italy')], -1);
  // At sea nothing is taken, and an army sails slower than it walks.
  const [x, y] = sea(); Object.assign(g.nations[0], { x, y }); g.input('a', { kind: 'move', a: 0, m: 1 }); run(g, 1); const sailed = g.nations[0].x - x; put(g, 0, 'France'); const from = g.nations[0].x; g.input('a', { kind: 'move', a: 0, m: 1 }); run(g, 0.5); assert.ok((g.nations[0].x - from) * 2 > sailed * 1.3, 'sailing is slower'); sound(g);
});

test('a land is not taken while its owner stands in it', () => {
  const g = duel(); give(g, 'Russia', 1); g.nations[0].soldiers = START * 2; put(g, 1, 'Russia', 5); put(g, 0, 'Russia', -5);
  assert.equal(world.at(g.nations[0].x, g.nations[0].y), L('Russia')); assert.ok(Math.hypot(g.nations[0].x - g.nations[1].x, 0) > reach(START * 2) + reach(START), 'the armies do not touch');
  run(g, 5); assert.equal(g.owner[L('Russia')], 1); assert.equal(g.take[L('Russia')], 0); assert.equal(g.nations[0].soldiers >= START * 2, true);
  put(g, 1, 'Turkey'); run(g, 4); assert.equal(g.owner[L('Russia')], 0); assert.match(g.nations[1].say, /Ann took Russia from you/); sound(g);
});

test('armies that meet lose one soldier for one; the beaten general is back at home after a moment, and safe for a little', () => {
  const g = duel(), [x, y] = sea(), [a, b] = g.nations; Object.assign(a, { x, y, soldiers: 150, face: 0 }); Object.assign(b, { x: x + 1, y, soldiers: 60, face: Math.PI });
  run(g, 0.5); assert.ok(a.soldiers < 150 && b.soldiers < 60 && a.hot > 0 && b.hot > 0); assert.equal(150 - a.soldiers, 60 - b.soldiers, 'one for one');
  run(g, 60 / FIGHT); assert.ok(b.down > 0, 'the smaller army is beaten'); assert.equal(b.soldiers, 0); assert.equal(a.soldiers, 90); assert.equal(a.wins, 1); assert.equal(b.losses, 1);
  assert.ok(g.happened.some(e => e.n === 'beaten' && e.who === 1 && e.by === 0)); assert.ok(g.happened.some(e => e.n === 'fight')); assert.match(b.say, /Ann beat your army/); assert.ok(g.news.some(k => /Ann beat Bob's army/.test(k.text)));
  // While he is away he can't be steered into anything.
  const kept = a.soldiers; run(g, BACK - 0.5); assert.ok(b.down > 0); run(g, 0.6); assert.equal(b.down, 0); assert.equal(world.at(b.x, b.y), L('Turkey')); assert.equal(b.soldiers, FRESH + FRESH_PER_LAND); assert.ok(b.safe > 0); assert.ok(a.soldiers >= kept);
  // Just back, nobody can touch him.
  Object.assign(a, { x: b.x + 0.5, y: b.y }); const mine = a.soldiers; run(g, 0.8); assert.ok(b.soldiers >= FRESH + FRESH_PER_LAND); assert.ok(a.soldiers >= mine - HOLD, 'only the guards of Turkey fight him'); sound(g);
  // Armies that only pass at a distance leave each other alone.
  const h = duel(), [p, q] = h.nations; Object.assign(p, { x, y }); Object.assign(q, { x: x + reach(START) * 2 + 1, y }); run(h, 2); assert.equal(p.soldiers, START); assert.equal(q.soldiers, START);
});

test('a blow from behind counts double, and an army that fights turns to its enemy only slowly', () => {
  // Both look east, so Ann stands behind Bob.
  const g = duel(), [x, y] = sea(), [a, b] = g.nations; Object.assign(a, { x, y, soldiers: 400, face: 0 }); Object.assign(b, { x: x + 1, y, soldiers: 400, face: 0 });
  run(g, 0.5); const mine = 400 - a.soldiers, his = 400 - b.soldiers; assert.ok(mine > 15 && Math.abs(his - mine * FLANK) <= 2, `${mine} against ${his}`);
  assert.deepEqual(g.happened.filter(e => e.n === 'behind').map(e => [e.who, e.by]), [[0, 1]], 'said once, not every moment'); assert.match(a.say, /You hit Bob from behind/); assert.match(b.say, /Ann hit you from behind/); assert.ok(b.back > 0 && a.back === 0);
  // He turns round to her, and from then on it is one for one.
  run(g, Math.PI / TURN_FIGHT); assert.ok(Math.cos(b.face - Math.PI) > 0.95, 'he has turned to her'); const a1 = a.soldiers, b1 = b.soldiers; run(g, 0.4); assert.ok(a1 > a.soldiers); assert.equal(a1 - a.soldiers, b1 - b.soldiers); assert.equal(b.back, 0); sound(g);
  // Anywhere in the half he has his back to; from the front and the front half of his side not.
  const h = duel(), [p, q] = h.nations; Object.assign(p, { x, y, soldiers: 300, face: 0 }); Object.assign(q, { x: x + 1, y, soldiers: 300, face: Math.PI / 2 - 0.4 }); run(h, 0.3); assert.ok(300 - q.soldiers > (300 - p.soldiers) * 1.8);
  const k = duel(), [u, v] = k.nations; Object.assign(u, { x, y, soldiers: 300, face: 0.6 }); Object.assign(v, { x: x + 1, y, soldiers: 300, face: Math.PI - 1.2 }); run(k, 0.5); assert.equal(u.soldiers, v.soldiers); assert.ok(!k.happened.some(e => e.n === 'behind'));
  // On the march an army turns fast to where the stick points; standing, it keeps its face.
  const m = duel(), w = m.nations[0]; w.face = 0; m.input('a', { kind: 'move', a: Math.PI / 2, m: 0.3 }); run(m, 0.5); assert.ok(Math.cos(w.face - Math.PI / 2) > 0.98); m.input('a', { kind: 'move', a: null, m: 0 }); run(m, 1); assert.ok(Math.cos(w.face - Math.PI / 2) > 0.98);
});

test("whoever takes a capital gets half of that nation's lands, and what is left gets a new capital", () => {
  const g = duel(), [a, b] = g.nations; for (const name of ['Syria', 'Iraq', 'Egypt', 'Ukraine']) give(g, name, 1, HOLD); g.guards[L('Egypt')] = 40; run(g, 0.1);
  assert.equal(g.capital(L('Turkey')), 1); assert.equal(g.capital(L('France')), 0); assert.equal(g.capital(L('Syria')), -1); assert.equal(g.capital(L('Spain')), -1);
  a.soldiers = 400; put(g, 1, 'Ukraine'); put(g, 0, 'Turkey'); g.happened.length = 0; run(g, 0.1);
  assert.ok(g.happened.some(e => e.n === 'alarm' && e.who === 1 && e.by === 0 && e.land === L('Turkey'))); assert.match(b.say, /Ann is attacking your capital, Turkey/); assert.ok(g.news.some(k => /Ann attacks Bob's capital/.test(k.text)));
  // A capital takes twice as long as another land of somebody would: with 400 soldiers that land takes half of TAKE x OWNED for its size.
  const plain = TAKE * OWNED * Math.max(0.7, Math.min(1.6, Math.sqrt(world.lands[L('Turkey')].size) / 7)) / 2;
  run(g, HOLD / FIGHT + plain * 1.7); assert.equal(g.owner[L('Turkey')], 1, 'not yet'); assert.ok(g.take[L('Turkey')] > 0.8); until(g, () => g.owner[L('Turkey')] === 0, plain * 0.4);
  // Bob had five lands: Ann gets the capital and the two nearest to it.
  assert.equal(a.lands, 4); assert.equal(b.lands, 2); assert.equal(g.owner[L('Syria')], 0); assert.equal(g.owner[L('Iraq')], 0); assert.equal(g.guards[L('Syria')], HOLD, 'the guards change sides with their land');
  assert.equal(b.home, L('Egypt'), 'the land with the most guards is the new capital'); assert.equal(g.capital(L('Egypt')), 1); assert.equal(g.guards[L('Egypt')], CROWN); assert.equal(a.home, L('France'));
  assert.ok(g.happened.some(e => e.n === 'crown' && e.who === 0 && e.by === 1)); assert.equal(g.happened.filter(e => e.n === 'take' && e.who === 0).length, 3); assert.ok(g.news.some(k => /Ann took Bob's capital and 2 more of their lands/.test(k.text)));
  assert.match(a.say, /You took Bob's capital! 2 more of their lands are yours/); assert.match(b.say, /Ann took your capital and 2 more of your lands. Your new capital is Egypt/); sound(g);
  // With nothing left there is no capital, until the next land he takes.
  const h = duel(), [x, y] = sea(), [p, q] = h.nations; p.soldiers = 400; Object.assign(q, { x: x + 3, y }); put(h, 0, 'Turkey'); until(h, () => h.owner[L('Turkey')] === 0, 8); assert.equal(q.home, -1); assert.equal(q.lands, 0); assert.equal(p.lands, 2);
  put(h, 1, 'Spain'); until(h, () => h.owner[L('Spain')] === 1, 6); assert.equal(q.home, L('Spain')); assert.equal(h.capital(L('Spain')), 1); sound(h);
});

test('half an army sent ahead marches straight on, takes the lands on its way and comes back to its general', () => {
  const g = duel(), a = g.nations[0], F = world.lands[L('France')], G = world.lands[L('Germany')]; a.soldiers = 200; a.face = Math.atan2(G.y - F.y, G.x - F.x);
  g.input('a', { kind: 'send' }); assert.equal(g.squads.length, 1); const s = g.squads[0]; assert.equal(s.soldiers, 100); assert.equal(a.soldiers, 100); assert.equal(s.n, 0); assert.ok(s.x > a.x); assert.match(a.say, /100 soldiers march ahead/); assert.ok(g.happened.some(e => e.n === 'send' && e.who === 0));
  assert.equal(g.status('a').me.half, true); sound(g);
  // Germany is the first land on its way that is not Ann's: it stops there, takes it, leaves guards and marches on.
  quiet(g, () => g.owner[L('Germany')] === 0, 8); assert.equal(g.guards[L('Germany')], HOLD); assert.equal(s.soldiers, 100 - HOLD); assert.equal(a.soldiers, 100, 'the general never moved'); assert.equal(world.at(a.x, a.y), L('France')); assert.equal(a.lands, 2);
  // In the end what is left of it runs back to her, and nobody was lost on the way.
  quiet(g, () => g.squads.length === 0, 40); sound(g); let guards = -HOLD; g.owner.forEach((o, l) => { if (o === 0) guards += g.guards[l]; }); assert.equal(a.soldiers + a.coming + guards, 200); assert.ok(a.lands >= 2);
  quiet(g, () => a.coming === 0, 20); assert.equal(a.soldiers + guards, 200);
  // Not with a small army, and not more parts than a general can have out.
  a.soldiers = SPLIT - 1; assert.equal(g.send(0), false); assert.match(a.say, /You need/); assert.equal(g.status('a').me.half, false);
  a.soldiers = 800; for (let k = 0; k < SQUADS; k++) assert.equal(g.send(0), true); assert.equal(g.send(0), false); assert.match(a.say, /still on the march/); assert.equal(g.squads.length, SQUADS); assert.equal(a.soldiers, 800 >> SQUADS); sound(g);
  // It goes where the stick points, when the stick is pushed.
  const d = duel(), n = d.nations[0]; n.face = 0; d.input('a', { kind: 'move', a: Math.PI / 2, m: 1 }); d.input('a', { kind: 'send' }); assert.ok(Math.abs(d.squads[0].a - Math.PI / 2) < 1e-9);
  // A part fights like an army: it beats a smaller one, and a bigger one beats it while its general stays up.
  const h = duel(), [x, y] = sea(), [p, q] = h.nations; Object.assign(p, { x, y, soldiers: 300, face: 0 }); Object.assign(q, { x: x + 5, y, soldiers: 40, face: Math.PI }); h.send(0); run(h, 2.8);
  assert.ok(q.down > 0); assert.equal(h.squads[0].soldiers, 150 - 40); assert.equal(p.soldiers, 150); assert.equal(p.wins, 1); sound(h);
  const k = duel(), [u, v] = k.nations; Object.assign(u, { x, y, soldiers: 100, face: 0 }); Object.assign(v, { x: x + 5, y, soldiers: 300, face: Math.PI }); k.send(0); run(k, 2.8);
  assert.equal(k.squads.length, 0); assert.equal(v.soldiers, 250); assert.equal(u.down, 0); assert.equal(u.soldiers, 50); assert.ok(k.happened.some(e => e.n === 'lost' && e.who === 0 && e.by === 1)); assert.match(u.say, /Bob beat the soldiers you sent ahead/); sound(k);
});

test('things fall on the map: soldiers, horses and a cannon for the general who gets there first', () => {
  const g = duel(), [a, b] = g.nations; run(g, DROP_FIRST - 0.5); assert.equal(g.drops.length, 0); run(g, 0.6); assert.equal(g.drops.length, 1); const d = g.drops[0];
  assert.equal(world.at(d.x, d.y), d.land); assert.ok(['soldiers', 'horses', 'cannon'].includes(d.kind)); assert.ok(g.happened.some(e => e.n === 'drop' && e.land === d.land && e.kind === d.kind)); assert.ok(g.news.some(k => /landed in/.test(k.text)));
  assert.ok(d.land !== L('France') && d.land !== L('Turkey'), 'far from everybody'); run(g, DROP_EVERY * 4); assert.ok(g.drops.length <= DROPS); sound(g);
  const S = world.lands[L('Spain')], lay = kind => { g.drops = [{ id: 99, kind, land: L('Spain'), x: S.x + 0.3, y: S.y, left: 30 }]; g.nextDrop = 1e9; g.happened.length = 0; };
  // Not from far away.
  lay('soldiers'); put(g, 0, 'France'); run(g, 0.5); assert.equal(g.drops.length, 1); assert.equal(a.soldiers, START);
  put(g, 0, 'Spain'); run(g, 0.05); assert.equal(g.drops.length, 0); assert.equal(a.soldiers, START + GIFT); assert.ok(g.happened.some(e => e.n === 'pick' && e.who === 0 && e.kind === 'soldiers')); assert.match(a.say, /100 new soldiers join you/);
  lay('horses'); run(g, 0.05); assert.ok(a.fast > HORSES_LAST - 1); assert.equal(g.status('a').me.fast, HORSES_LAST); const [x, y] = sea();
  const ride = () => { Object.assign(a, { x, y }); g.input('a', { kind: 'move', a: 0, m: 1 }); run(g, 0.6); g.input('a', { kind: 'move', a: null, m: 0 }); const far = a.x - x; run(g, 0.05); return far; }, fast = ride(); a.fast = 0; assert.ok(Math.abs(fast / ride() - HORSES) < 0.02, 'horses');
  // The cannon fires once, at the first army it touches or at the first guards.
  lay('cannon'); put(g, 0, 'Spain'); run(g, 0.05); assert.equal(a.cannon, true); assert.equal(g.status('a').me.cannon, true);
  Object.assign(a, { x, y, soldiers: 200, face: 0 }); Object.assign(b, { x: x + 1, y, soldiers: 200, face: Math.PI }); run(g, 0.2); assert.equal(a.cannon, false); assert.equal(g.happened.filter(e => e.n === 'cannon' && e.who === 0 && e.by === 1).length, 1);
  assert.equal((200 - b.soldiers) - (200 - a.soldiers), CANNON); sound(g);
  const h = duel(), n = h.nations[0]; give(h, 'Germany', 1, 80); n.cannon = true; n.soldiers = 200; put(h, 0, 'Germany'); run(h, 0.1); assert.equal(n.cannon, false); assert.ok(h.guards[L('Germany')] <= 80 - CANNON); assert.ok(n.soldiers >= 195); sound(h);
  // A beaten general loses what he picked up.
  const k = duel(), [u, v] = k.nations; Object.assign(u, { x, y, soldiers: 20, fast: 9, cannon: false }); Object.assign(v, { x: x + 1, y, soldiers: 300 }); run(k, 1); assert.ok(u.down > 0); assert.equal(u.fast, 0);
});

test('a fort, a farm and a port: guards count double, twice the soldiers, and sailing as fast as walking', () => {
  // Forty guards in a fort cost eighty soldiers; in a plain land forty.
  const g = duel(), a = g.nations[0]; give(g, 'Germany', 1, 40); g.kind[L('Germany')] = FORT; a.soldiers = 200; put(g, 0, 'Germany'); assert.equal(g.status('a').me.kind, 'fort');
  until(g, () => g.guards[L('Germany')] === 0, 4); assert.ok(Math.abs(200 - a.soldiers - 40 * FORT_HOLDS) <= 1, `${200 - a.soldiers} soldiers lost on 40 guards`);
  until(g, () => g.owner[L('Germany')] === 0, 6); assert.match(a.say, /Germany is a fort: guards here count double/); assert.ok(g.news.some(k => /Ann took the fort in Germany/.test(k.text))); sound(g);
  const p = duel(), q = p.nations[0]; give(p, 'Germany', 1, 40); q.soldiers = 200; put(p, 0, 'Germany'); assert.equal(p.status('a').me.kind, ''); until(p, () => p.guards[L('Germany')] === 0, 4); assert.ok(Math.abs(200 - q.soldiers - 40) <= 1);
  // A farm sends two soldiers where another land sends one, and feeds as many as two lands.
  const f = duel('France', 'Turkey', 1, true), [u, v] = f.nations; give(f, 'Spain', 0, HOLD); give(f, 'Syria', 1, HOLD); f.kind[L('Spain')] = FARM; run(f, GROW * 10);
  const mine = u.soldiers + u.coming - START, his = v.soldiers + v.coming - START; assert.ok(his >= 18 && his <= 22, `${his} from two lands`); assert.ok(mine >= 28 && mine <= 32, `${mine} from a land and a farm`); assert.equal(u.farms, 1); assert.equal(v.farms, 0); sound(f);
  f.recruits.length = 0; u.coming = v.coming = 0; u.soldiers = v.soldiers = 250; run(f, GROW * 3); assert.equal(v.soldiers + v.coming, 250, 'two lands feed 250'); assert.ok(u.soldiers + u.coming > 250, 'a land and a farm feed more');
  // Whoever owns a port sails as fast as he walks, and so do the parts he sends ahead.
  const h = duel(), n = h.nations[0], [x, y] = sea(), ride = () => { Object.assign(n, { x, y }); h.input('a', { kind: 'move', a: 0, m: 1 }); run(h, 0.5); h.input('a', { kind: 'move', a: null, m: 0 }); return n.x - x; }, slow = ride();
  give(h, 'Spain', 0, HOLD); h.kind[L('Spain')] = PORT; run(h, 0.05); assert.equal(n.port, true); assert.equal(h.status('a').me.port, true); assert.ok(Math.abs(slow / ride() - SAIL) < 0.02, 'a port'); sound(h);
  Object.assign(n, { x, y, soldiers: 200, face: 0, m: 0 }); h.send(0); const s = h.squads[0], from = s.x; run(h, 0.5); const fast = s.x - from; h.kind.fill(0); run(h, 0.05); const then = s.x; run(h, 0.5); assert.ok(Math.abs((s.x - then) / fast - SAIL) < 0.03, 'a part sails slower without the port');
});

test('whoever has more lands than everybody else wears the crown, and beating his army pays a hundred soldiers', () => {
  const g = duel(), [a, b] = g.nations, [x, y] = sea(); run(g, 0.1); assert.equal(g.king, -1); assert.equal(g.status('a').me.king, false);
  give(g, 'Spain', 0, HOLD); run(g, 0.1); assert.equal(g.king, -1, `not with fewer than ${KING_FROM} lands`); give(g, 'Germany', 0, HOLD); g.happened.length = 0; run(g, 0.1); assert.equal(g.king, 0);
  assert.equal(g.happened.filter(e => e.n === 'king' && e.who === 0).length, 1); assert.ok(g.news.some(k => /Ann wears the crown/.test(k.text))); assert.match(a.say, /You wear the crown/); assert.equal(g.status('a').me.king, true); assert.equal(g.status('b').me.king, false);
  assert.deepEqual(g.snapshot().nations.map(n => [n.name, n.king]), [['Ann', true], ['Bob', false]]); sound(g);
  // He keeps it while nobody has more than he has; then it changes heads.
  give(g, 'Syria', 1, HOLD); give(g, 'Iraq', 1, HOLD); run(g, 0.1); assert.equal(g.king, 0, 'as many lands is not more'); give(g, 'Egypt', 1, HOLD); run(g, 0.1); assert.equal(g.king, 1); assert.match(b.say, /You wear the crown/); sound(g);
  // Ann beats Bob's army: one for one as always, and a hundred soldiers run to her from where it happened.
  Object.assign(a, { x, y, soldiers: 300, face: 0 }); Object.assign(b, { x: x + 1, y, soldiers: 50, face: Math.PI }); g.happened.length = 0; quiet(g, () => b.down > 0, 3);
  assert.equal(a.soldiers + a.coming, 300 - 50 + BOUNTY); assert.ok(g.happened.some(e => e.n === 'bounty' && e.who === 0 && e.by === 1)); assert.ok(g.news.some(k => /Ann beat Bob, who wears the crown: \+100 soldiers/.test(k.text))); assert.match(a.say, /You beat the crown! 100 soldiers join you/);
  assert.equal(g.king, 1, 'the crown stays with the lands'); sound(g); quiet(g, () => a.coming === 0, 5); assert.equal(a.soldiers, 350);
  // Beating anybody else pays nothing, and no army grows beyond what the picture can draw.
  const h = duel(), [p, q] = h.nations; Object.assign(p, { x, y, soldiers: 300, face: 0 }); Object.assign(q, { x: x + 1, y, soldiers: 50, face: Math.PI }); quiet(h, () => q.down > 0, 3); assert.equal(p.soldiers + p.coming, 250); assert.ok(!h.happened.some(e => e.n === 'bounty'));
  const k = duel(), [c, d] = k.nations; for (const name of ['Syria', 'Iraq']) give(k, name, 1, HOLD); run(k, 0.1); assert.equal(k.king, 1); Object.assign(c, { x, y, soldiers: 1010, face: 0 }); Object.assign(d, { x: x + 1, y, soldiers: 40, face: Math.PI }); quiet(k, () => d.down > 0, 3); assert.equal(c.soldiers + c.coming, 1000);
});

test('a shield wall: standing still where there is nothing to take closes the ranks, and then there is no behind', () => {
  // Both look east, so Ann stands behind Bob. Bob has stood still for a second: his army is a ring, and it is one for one.
  const g = duel(), [x, y] = sea(), [a, b] = g.nations; Object.assign(a, { x: x - 4, y, soldiers: 400, face: 0 }); Object.assign(b, { x: x + 3, y, soldiers: 400, face: 0 }); assert.equal(world.at(a.x, a.y), SEA); assert.equal(world.at(b.x, b.y), SEA);
  run(g, WALL - 0.1); assert.equal(b.wall, false); run(g, 0.2); assert.equal(b.wall, true); assert.equal(a.wall, true); assert.ok(g.happened.some(e => e.n === 'wall' && e.who === 1)); assert.equal(g.status('b').me.wall, true); assert.equal(a.soldiers, 400);
  Object.assign(a, { x: x + 2, y }); run(g, 0.5); assert.ok(400 - a.soldiers > 15); assert.equal(400 - a.soldiers, 400 - b.soldiers, 'one for one'); assert.ok(!g.happened.some(e => e.n === 'behind')); assert.equal(b.face, 0, 'a wall does not turn'); sound(g);
  // He walks: the wall is open at once, and his back is his back again.
  g.happened.length = 0; g.input('b', { kind: 'move', a: 0, m: 0.12 }); run(g, 0.05); assert.equal(b.wall, false); assert.equal(g.status('b').me.wall, false); run(g, 0.2); assert.ok(g.happened.some(e => e.n === 'behind' && e.who === 0 && e.by === 1));
  // Once the fight has begun it is too late: whoever is caught from behind stays caught until he has turned.
  const h = duel(), [p, q] = h.nations; Object.assign(p, { x, y, soldiers: 600, face: 0 }); Object.assign(q, { x: x + 1, y, soldiers: 600, face: 0 }); run(h, WALL + 0.6); assert.equal(q.wall, false); assert.equal(p.wall, false); assert.ok(600 - q.soldiers > (600 - p.soldiers) * 1.4);
  // In a land that is not his there is no wall: there he takes the land. In his own land there is.
  const k = duel(), u = k.nations[0]; put(k, 0, 'Spain'); run(k, WALL + 0.3); assert.equal(u.wall, false); assert.ok(k.take[L('Spain')] > 0.3); until(k, () => k.owner[L('Spain')] === 0, 3); run(k, 0.05); assert.equal(u.wall, true, 'the land is his now'); sound(k);
  put(k, 0, 'France'); k.input('a', { kind: 'move', a: 0, m: 0.5 }); run(k, 0.1); k.input('a', { kind: 'move', a: null, m: 0 }); run(k, WALL - 0.2); assert.equal(u.wall, false); run(k, 0.3); assert.equal(u.wall, true);
});

test('a charge: after a straight run an army is faster and its first blows count double; a turn ends it, and a shield wall stops it', () => {
  // Ann sails south down the Atlantic, where there is nothing but sea.
  const g = duel(), [x, y] = sea(), [a, b] = g.nations, south = Math.PI / 2, walk = (t, to = south, m = 1) => { const from = a.y; g.input('a', { kind: 'move', a: to, m }); run(g, t); return a.y - from; };
  for (let at = 4; at < 42; at += 0.25) assert.equal(world.at(1.2, at), SEA, 'the Atlantic');
  // At first as always, then faster and faster, and after the whole run at full speed.
  Object.assign(a, { x: 1.2, y: 4, soldiers: 100 }); Object.assign(b, { x: 50, y: 3, soldiers: 100 }); const slow = walk(0.5); assert.equal(g.status('a').me.charge, false); assert.ok(CHARGE_AFTER - CHARGE_RAMP >= 0.55);
  walk(CHARGE_AFTER - 0.6); assert.equal(g.status('a').me.charge, false); walk(0.15); assert.equal(g.status('a').me.charge, true); assert.ok(a.run >= CHARGE_AFTER);
  assert.equal(g.happened.filter(e => e.n === 'rush' && e.who === 0).length, 1); const fast = walk(0.5); assert.ok(Math.abs(fast / slow - CHARGE_PACE) < 0.03, `${(fast / slow).toFixed(2)} times as fast`);
  // A turn ends it; a small wander of the thumb does not.
  walk(0.2, south + 0.3); assert.ok(a.run >= CHARGE_AFTER); walk(0.1, south - 1.2); assert.ok(a.run < 0.2); assert.equal(g.status('a').me.charge, false);
  a.y = 4; walk(CHARGE_AFTER + 0.1); assert.ok(a.run >= CHARGE_AFTER); walk(0.1, south, 0.5); assert.ok(a.run < 0.2, 'a charge is at full speed'); g.input('a', { kind: 'move', a: null, m: 0 });
  // It hits an army that walks: for a second Ann's blows count double, then it is one for one.
  const hit = (wall) => {
    const h = duel(), [p, q] = h.nations; Object.assign(p, { x: x - 24, y, soldiers: 500, face: 0 }); Object.assign(q, { x, y, soldiers: 500, face: Math.PI });
    if (wall) run(h, WALL + 0.1); else h.input('b', { kind: 'move', a: Math.PI, m: 0.15 }); assert.equal(q.wall, wall); h.input('a', { kind: 'move', a: 0, m: 1 }); h.happened.length = 0;
    // Once they have met she only leans into him, so that the two stay in touch while their armies shrink.
    quiet(h, () => p.hot > 0 && q.hot > 0, 8); h.input('a', { kind: 'move', a: 0, m: 0.12 }); h.input('b', { kind: 'move', a: null, m: 0 }); return { h, p, q };
  };
  const { h, p, q } = hit(false); assert.ok(h.happened.some(e => e.n === 'charge' && e.who === 0 && e.by === 1)); assert.ok(p.impact > CHARGE_LAST - 0.1); assert.match(p.say, /Charge!/); assert.match(q.say, /Ann charged into you/); assert.equal(p.run, 0);
  const p0 = p.soldiers, q0 = q.soldiers; h.grow.fill(1e9); run(h, 0.5); assert.ok(p0 - p.soldiers > 15 && Math.abs((q0 - q.soldiers) - (p0 - p.soldiers) * CHARGE_HITS) <= 2, `${p0 - p.soldiers} against ${q0 - q.soldiers}`);
  run(h, CHARGE_LAST); const p1 = p.soldiers, q1 = q.soldiers; run(h, 0.4); assert.equal(p1 - p.soldiers, q1 - q.soldiers, 'one for one again'); assert.equal(p.impact, 0); sound(h);
  // It runs into a shield wall: nothing is double.
  const w = hit(true); assert.ok(w.h.happened.some(e => e.n === 'block' && e.who === 1 && e.by === 0)); assert.ok(!w.h.happened.some(e => e.n === 'charge')); assert.equal(w.p.impact, 0); assert.match(w.p.say, /Bob's shield wall stopped your charge/); assert.match(w.q.say, /Your shield wall stopped Ann's charge/);
  const w0 = w.p.soldiers, v0 = w.q.soldiers; w.h.grow.fill(1e9); run(w.h, 0.5); assert.ok(w0 - w.p.soldiers > 15); assert.equal(w0 - w.p.soldiers, v0 - w.q.soldiers);
});

test("cut the line: new soldiers who run into an enemy army are lost, unless that army is busy fighting", () => {
  // Ann is out on the Atlantic; her new soldiers run to her from France, straight over the sea. Bob sails into their way.
  const g = duel(), [a, b] = g.nations, F = world.lands[L('France')], [ax, ay] = world.spot(-20, 45), bx = ax + 4.6, by = ay + (F.y - ay) * 4.6 / (F.x - ax); assert.equal(world.at(ax, ay), SEA); assert.equal(world.at(bx, by), SEA);
  // How many of the soldiers that France sends in a while reach her, or are still on their way when it is over.
  const news = [], got = () => { g.recruits.length = 0; a.coming = 0; Object.assign(a, { x: ax, y: ay, soldiers: START }); g.grow.fill(1e9); g.grow[L('France')] = 0; for (let t = 0; t < GROW * 6 + 1.9; t += 0.1) { if (t > GROW * 6 - 0.1) g.grow.fill(1e9); run(g, 0.1); for (const k of g.news) news.push(k.text); } return a.soldiers + a.coming - START; };
  Object.assign(b, { x: 50, y: 40, soldiers: 100 }); assert.equal(got(), 6, 'all came through');
  Object.assign(b, { x: bx, y: by, soldiers: 100 }); assert.ok(Math.hypot(bx - ax, by - ay) > reach(100) * 2 + 0.5, 'the armies do not touch'); g.happened.length = 0; g.news.length = 0;
  assert.equal(got(), 0, 'nobody came through'); assert.equal(a.coming, 0); assert.equal(g.recruits.length, 0); assert.ok(g.happened.some(e => e.n === 'cut' && e.who === 1 && e.by === 0)); assert.ok(g.happened.filter(e => e.n === 'cut').length <= 5, 'not shown for every soldier');
  assert.match(a.say, /Bob stands in your line: your new soldiers are lost/); assert.match(b.say, /You cut Ann's line/); assert.ok(news.some(k => /Bob cut Ann's line of new soldiers/.test(k))); assert.equal(a.soldiers, START); assert.equal(b.soldiers, 100, 'it costs him nothing'); sound(g);
  // An army that is busy fighting catches nobody.
  b.hot = 1e9; assert.equal(got(), 6, 'all came through a fighting army'); b.hot = 0;
  // Neither does a general who is just back, nor the general the soldiers belong to.
  b.safe = 1e9; assert.equal(got(), 6); b.safe = 0; assert.equal(got(), 0);
});

test('lands that are cut off from their capital send no soldiers until they are joined again', () => {
  // Ann: France (her capital), Germany, Poland, Ukraine in a row. Bob takes Germany: Poland and Ukraine hang apart.
  const g = duel('France', 'Turkey', 1, true), [a, b] = g.nations; for (const name of ['Germany', 'Poland', 'Ukraine']) give(g, name, 0, 0); run(g, 0.05);
  assert.equal(a.cut, 0); for (const name of ['France', 'Germany', 'Poland', 'Ukraine']) assert.equal(g.joined[L(name)], 1, name); assert.equal(g.status('a').me.cut, 0);
  Object.assign(a, { x: 3, y: 3 }); b.soldiers = 300; put(g, 1, 'Germany'); g.happened.length = 0; until(g, () => g.owner[L('Germany')] === 1, 6);
  assert.equal(a.cut, 2); assert.equal(g.joined[L('Poland')], 0); assert.equal(g.joined[L('Ukraine')], 0); assert.equal(g.joined[L('France')], 1); assert.equal(g.status('a').me.cut, 2);
  assert.ok(g.happened.some(e => e.n === 'cutoff' && e.who === 1 && e.by === 0 && e.land === L('Germany'))); assert.match(a.say, /Bob cut 2 of your lands off from your capital: they send no soldiers/); assert.match(b.say, /You cut off 2 of Ann's lands/); assert.ok(g.news.some(k => /Bob cut off 2 of Ann's lands/.test(k.text)));
  // Bob's Germany does not hang together with Turkey either; he was told what he did to Ann, which is worth more.
  assert.equal(g.joined[L('Germany')], 0); assert.equal(b.cut, 1); sound(g);
  // Only France sends her soldiers now: about one for every GROW seconds, not three.
  g.recruits = g.recruits.filter(r => r.n !== 0); a.coming = 0; a.soldiers = START; Object.assign(b, { x: 52, y: 40 }); run(g, GROW * 10); const few = a.soldiers + a.coming - START; assert.ok(few >= 9 && few <= 11, `${few} from one land`);
  put(g, 0, 'Poland'); run(g, 0.05); assert.equal(g.status('a').me.off, true); put(g, 0, 'France'); run(g, 0.05); assert.equal(g.status('a').me.off, false);
  // She takes Germany back: everything is joined again, and all four lands send.
  give(g, 'Germany', 0, 0); run(g, 0.05); assert.equal(a.cut, 0); assert.match(a.say, /All your lands are joined to your capital again/); g.recruits = g.recruits.filter(r => r.n !== 0); a.coming = 0; a.soldiers = START; Object.assign(a, { x: 3, y: 3 }); run(g, GROW * 10);
  const many = a.soldiers + a.coming - START; assert.ok(many >= 36 && many <= 44, `${many} from four lands`); sound(g);
  // Across a short stretch of sea lands hang together too: Britain with France, but not with Poland.
  const h = duel('France', 'Turkey'), n = h.nations[0]; give(h, 'Britain', 0, 0); give(h, 'Poland', 0, 0); run(h, 0.05); assert.equal(h.joined[L('Britain')], 1); assert.equal(h.joined[L('Poland')], 0); assert.equal(n.cut, 1);
  // Whoever takes a land that hangs apart from his own is told so.
  put(h, 0, 'Egypt'); until(h, () => h.owner[L('Egypt')] === 0, 5); assert.match(n.say, /Egypt is not joined to your capital: it sends no soldiers/); assert.equal(n.cut, 2); assert.ok(!h.happened.some(e => e.n === 'cutoff')); sound(h);
});

test('nobody is ever out: a general without any land comes back where there is room', () => {
  const g = duel(), [x, y] = sea(), [a, b] = g.nations; give(g, 'Turkey', 0, HOLD); Object.assign(a, { x, y, soldiers: 300 }); Object.assign(b, { x, y, soldiers: 25 });
  run(g, 1); assert.ok(b.down > 0); run(g, BACK + 0.1); assert.equal(b.down, 0); assert.equal(b.soldiers, FRESH); const where = world.at(b.x, b.y); assert.ok(where >= 0 && g.owner[where] === -1, 'in a free land'); assert.equal(g.phase, 'playing'); sound(g);
});

test('guards have to be beaten before their land is taken, and an army smaller than the guards breaks on them', () => {
  const g = duel(); give(g, 'Germany', 1, 40); put(g, 0, 'Germany'); run(g, 0.5); assert.ok(g.guards[L('Germany')] < 40 && g.guards[L('Germany')] > 0); assert.equal(g.take[L('Germany')], 0); assert.equal(g.owner[L('Germany')], 1);
  until(g, () => g.owner[L('Germany')] === 0, 6); assert.equal(g.guards[L('Germany')], HOLD); assert.equal(g.nations[0].soldiers, START - 40 - HOLD); sound(g);
  const h = duel(); give(h, 'Germany', 1, 50); h.nations[0].soldiers = 30; put(h, 0, 'Germany'); run(h, 2); assert.ok(h.nations[0].down > 0); assert.equal(h.guards[L('Germany')], 20); assert.equal(h.owner[L('Germany')], 1); assert.equal(h.nations[1].wins, 1); sound(h);
});

test('the button leaves ten more guards in a land of your own, as long as the army can spare them', () => {
  const g = duel(), a = g.nations[0], home = L('France');
  g.input('a', { kind: 'guard' }); assert.equal(g.guards[home], HOLD + GUARDS); assert.equal(a.soldiers, START - GUARDS); assert.match(a.say, new RegExp(`${GUARDS} guards stay in France`));
  assert.equal(g.leaveGuards(0), true); assert.equal(a.soldiers, KEEP); assert.equal(g.guards[home], HOLD + GUARDS + START - GUARDS - KEEP);
  assert.equal(g.leaveGuards(0), false); assert.match(a.say, /too small/); assert.equal(a.soldiers, KEEP);
  a.soldiers = 400; g.guards[home] = GUARDS_MOST - 2; assert.equal(g.leaveGuards(0), true); assert.equal(g.guards[home], GUARDS_MOST); assert.equal(a.soldiers, 398); assert.equal(g.leaveGuards(0), false); assert.match(a.say, /all the guards/);
  put(g, 0, 'Spain'); assert.equal(g.leaveGuards(0), false); assert.match(a.say, /land of your own/); put(g, 0, 'Turkey'); assert.equal(g.leaveGuards(0), false); const [x, y] = sea(); Object.assign(a, { x, y }); assert.equal(g.leaveGuards(0), false); sound(g);
});

test('every land sends its owner new soldiers, who run to the general; a full army gets none', () => {
  const g = duel('France', 'Turkey', 1, true), a = g.nations[0]; for (const name of ['Spain', 'Germany', 'Italy']) give(g, name, 0, HOLD);
  run(g, 1); assert.equal(a.lands, 4); run(g, GROW * 5); const got = a.soldiers + a.coming - START; assert.ok(got >= 4 * 4 && got <= 4 * 6, `${got} new soldiers from four lands`); assert.ok(a.soldiers > START + 6, 'they arrive'); sound(g);
  // Soldiers on their way wait for a beaten general and join him when he is back.
  a.soldiers = 2000; const b = g.nations[1]; b.soldiers = 0; g.recruits.length = 0; a.coming = b.coming = 0; run(g, GROW * 3); assert.equal(a.coming, 0); assert.equal(a.soldiers, 2000); assert.ok(b.coming + b.soldiers >= 2); sound(g);
});

test('sixty percent of the lands wins at once; otherwise the most lands when the time is up, and Play again starts the next match', () => {
  const g = duel(), need = g.need, names = world.lands.map(l => l.name).filter(n => !['France', 'Turkey', 'Spain'].includes(n));
  for (const name of names.slice(0, need - 2)) give(g, name, 0, HOLD); run(g, 0.2); assert.equal(g.nations[0].lands, need - 1); assert.equal(g.phase, 'playing');
  put(g, 0, 'Spain'); run(g, 3); assert.equal(g.phase, 'matchover'); assert.equal(g.winner, 0); assert.match(g.how, new RegExp(`Ann holds ${need} of the ${world.lands.length} lands`)); assert.ok(g.happened.some(e => e.n === 'win' && e.who === 0));
  assert.equal(g.ranking()[0].name, 'Ann'); assert.equal(g.status('a').won, true); assert.equal(g.status('b').won, false); assert.equal(g.status('b').winner, 'Ann');
  g.input('b', { kind: 'ready' }); assert.equal(g.phase, 'matchover', 'a moment to look at the result'); run(g, 5.1); g.input('b', { kind: 'ready' }); assert.equal(g.phase, 'countdown'); assert.equal(g.nations.length, 2); assert.equal(g.winner, -1);
  const h = duel(); give(h, 'Syria', 1, HOLD); give(h, 'Iraq', 1, HOLD); h.clock = 0.5; run(h, 1); assert.equal(h.phase, 'matchover'); assert.equal(h.winner, 1); assert.match(h.how, /Time is up. Bob holds the most lands: 3/);
  // With as many lands the bigger army wins.
  const k = duel(); k.nations[0].soldiers = START * 3; k.clock = 0.2; run(k, 0.5); assert.equal(k.winner, 0);
  assert.ok(LENGTHS.length === 3 && LENGTHS[0] <= 3, 'matches are short');
});

test('somebody who comes later takes over a computer nation, somebody who leaves hands it back', () => {
  const g = new DotsEngine(world, random(5)); g.addPlayer({ id: 'a', name: 'Ann', color: '#FF5A5F' }); g.setCpus(3); g.input('a', { kind: 'ready' }); run(g, COUNTDOWN + 20); assert.equal(g.nations.filter(n => n.cpu).length, 3);
  g.addPlayer({ id: 'c', name: 'Cem', color: '#2ED573' }); const c = g.nation('c'); assert.ok(c && !c.cpu && c.name === 'Cem'); assert.equal(g.nations.length, 4); assert.equal(new Set(g.nations.map(n => n.color)).size, 4);
  g.input('c', { kind: 'move', a: 1, m: 0.5 }); assert.equal(c.m, 0.5); g.removePlayer('c'); assert.equal(g.nation('c'), undefined); assert.equal(g.nations.filter(n => n.cpu).length, 3); assert.equal(g.phase, 'playing');
  g.removePlayer('a'); assert.equal(g.phase, 'lobby'); assert.equal(g.nations.length, 0);
  // Never fewer than two nations, never more than eight.
  const one = new DotsEngine(world, random(1)); one.addPlayer({ id: 'a', name: 'Ann', color: '#FF5A5F' }); one.setCpus(0); assert.equal(one.cpuCount, 1); one.setCpus(99); assert.equal(one.cpuCount, MAX - 1);
});

test('whole matches of computers stay sound, change hands often and always end', () => {
  const seen = { takes: 0, behind: 0, crown: 0, pick: 0, send: 0, drop: 0, cannon: 0, king: 0, bounty: 0, wall: 0, rush: 0, charge: 0, block: 0, cut: 0, cutoff: 0 };
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const g = new DotsEngine(world, random(seed)); g.addPlayer({ id: 'a', name: 'Ann', color: '#FF5A5F' }); g.setCpus(seed % 2 ? 3 : 5); g.setLength(0); g.input('a', { kind: 'ready' }); g.nations[0].cpu = true;
    let takes = 0, fights = 0, beaten = 0, t = 0;
    while (g.phase !== 'matchover' && t < LENGTHS[0] * 60 + 20) { run(g, 1); t++; for (const e of g.happened.splice(0)) { if (e.n === 'take') takes++; else if (e.n === 'fight') fights++; else if (e.n === 'beaten') beaten++; else if (e.n in seen) seen[e.n]++; } sound(g); }
    seen.takes += takes; assert.equal(g.phase, 'matchover', `seed ${seed} did not end`); assert.ok(g.winner >= 0 && g.how); assert.ok(takes > 20 && fights > 5 && beaten > 0, `seed ${seed}: ${takes} lands taken, ${fights} fights, ${beaten} armies beaten`);
    assert.ok(g.nations.every(n => n.soldiers <= 1100), 'no army outgrows the picture');
  }
  // The computers use everything the game has.
  for (const what of ['behind', 'crown', 'pick', 'send', 'drop', 'king', 'bounty', 'wall', 'rush', 'charge', 'block', 'cut', 'cutoff']) assert.ok(seen[what] > 0, `no "${what}" in six matches: ${JSON.stringify(seen)}`);
  if (process.env.DOTS_SEEN) console.log(seen);
});

test('what a phone gets is small and has everything its screen shows', () => {
  const g = duel(); put(g, 0, 'Spain'); run(g, 0.8); const st = g.status('a'), text = JSON.stringify(st);
  assert.ok(text.length < 760, `${text.length} characters`); assert.equal(st.me.wall, false); assert.equal(st.me.charge, false); assert.equal(st.me.off, false); assert.equal(st.me.cut, 0); assert.equal(st.me.half, true); assert.equal(st.me.kind, ''); assert.equal(st.me.king, false); assert.equal(st.me.port, false); assert.equal(st.me.cannon, false); assert.equal(st.me.fast, 0); assert.equal(st.me.capital, false); assert.equal(st.phase, 'playing'); assert.equal(st.me.where, 'Spain'); assert.equal(st.me.own, false); assert.ok(st.me.taking > 10 && st.me.taking < 100); assert.equal(st.me.soldiers, START); assert.equal(st.need, g.need); assert.equal(st.of, 2);
  put(g, 0, 'France'); assert.equal(g.status('a').me.own, true); assert.equal(g.status('a').me.capital, true); assert.equal(g.status('a').me.guards, HOLD); const [x, y] = sea(); Object.assign(g.nations[0], { x, y }); assert.equal(g.status('a').me.where, 'At sea');
  assert.equal(g.status('nobody').me, null); const tv = g.snapshot(); assert.equal(tv.nations.length, 2); assert.equal(tv.total, world.lands.length); assert.equal(tv.map, 'Europe');
});

const once = (socket, event) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`Timed out: ${event}`)), 3000); socket.once(event, d => { clearTimeout(t); resolve(d); }); });
const wait = ms => new Promise(r => setTimeout(r, ms));
test('server: only clean orders from people in the room reach the TV, and only the TV sends status', async () => {
  const PORT = 3141, roomCode = '8141', server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] }), clients = [];
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('exit', () => reject(new Error('port in use?'))); });
    const connect = async () => { const s = io(`http://localhost:${PORT}`, { transports: ['websocket'], reconnection: false }); clients.push(s); await once(s, 'connect'); return s; };
    const host = await connect(); let e = once(host, 'room_created'); host.emit('host_create_room', { roomCode }); await e; const phone = await connect(); e = once(phone, 'join_success'); phone.emit('player_join', { roomCode, playerName: 'Ann' }); const { player } = await e, stranger = await connect();
    const got = []; host.on('player_dots_input', m => got.push(m)); const good = [{ kind: 'ready' }, { kind: 'guard' }, { kind: 'send' }, { kind: 'move', a: 1.5, m: 0.5 }, { kind: 'move', a: null, m: 0 }, { kind: 'lobby', what: 'length', dir: 1 }];
    for (const bad of [null, 'x', {}, { kind: 'move', a: '1', m: 1 }, { kind: 'move', a: 99, m: 1 }, { kind: 'move', a: 1, m: 'fast' }, { kind: 'move', m: 1 }, { kind: 'lobby', what: 'map', dir: 1 }, { kind: 'go', to: 1, army: -1, share: 1 }, { kind: 'win' }]) phone.emit('dots_input', { roomCode, action: bad });
    for (const action of good) { phone.emit('dots_input', { roomCode, action: { ...action, junk: 'x'.repeat(50) } }); stranger.emit('dots_input', { roomCode, action }); } await wait(150); assert.deepEqual(got, good.map(action => ({ playerId: player.id, action })));
    let heard = 0; phone.on('dots_status', () => heard++); stranger.emit('dots_status', { playerId: player.id }); await wait(60); assert.equal(heard, 0); host.emit('dots_status', { playerId: player.id, phase: 'lobby' }); await wait(80); assert.equal(heard, 1);
    e = once(host, 'session_state'); host.emit('host_gallery', { galleryIndex: 8 }); assert.equal((await e).galleryIndex, 8);
    e = once(host, 'session_state'); host.emit('game_started', { gameIndex: 8, gameName: 'Dot World', rules: true }); await e; got.length = 0; phone.emit('dots_input', { roomCode, action: { kind: 'ready' } }); await wait(80); assert.equal(got.length, 0, 'the rules card holds the game');
  } finally { for (const c of clients) c.disconnect(); server.kill(); }
});
test('orders are cleaned', () => {
  assert.deepEqual(cleanDotsInput({ kind: 'move', a: 1, m: 9, x: 1 }), { kind: 'move', a: 1, m: 1 }); assert.deepEqual(cleanDotsInput({ kind: 'move', a: -3, m: -2 }), { kind: 'move', a: -3, m: 0 }); assert.deepEqual(cleanDotsInput({ kind: 'guard', land: 4 }), { kind: 'guard' }); assert.deepEqual(cleanDotsInput({ kind: 'send', all: true }), { kind: 'send' });
  for (const bad of [undefined, [], { kind: ['ready'] }, { kind: 'move', a: 1, m: NaN }, { kind: 'move', a: Infinity, m: 1 }, { kind: 'move', a: {}, m: 1 }, { kind: 'lobby', what: 'constructor', dir: 1 }, { kind: 'lobby', what: 'cpus', dir: 2 }, { kind: 'build', what: 'works' }]) assert.equal(cleanDotsInput(bad), null, JSON.stringify(bad));
});
