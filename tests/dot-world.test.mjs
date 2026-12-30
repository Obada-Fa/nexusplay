import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import { World, LAND, RES } from '../src/lib/dots/world.ts';
import { DotsEngine, packMap, readMap, COST, RULE, MAX, TIME, TRUCE, RISE, yields } from '../src/lib/dots/engine.ts';
import { cleanDotsInput } from '../src/lib/dots/server.js';

const world = new World(), C = name => { const i = world.countries.findIndex(c => c.name === name); assert.ok(i >= 0, `no land called ${name}`); return i; }, mid = name => world.countries[C(name)].mid;
const random = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const run = (g, seconds) => { for (let i = 0; i < seconds * 60; i++) g.step(1 / 60); };
/** Two people in chosen lands, and no thinking computers. */
const duel = (a, b, seed = 1) => {
  const g = new DotsEngine(world, random(seed)); g.addPlayer({ id: 'a', name: 'Ann', color: '#FF5A5F' }); g.addPlayer({ id: 'b', name: 'Bob', color: '#3B9DFF' }); g.setCpus(0);
  for (const id of ['a', 'b']) g.input(id, { kind: 'ready' }); assert.equal(g.phase, 'pick');
  g.nations[0].start = C(a); g.nations[1].start = C(b); for (const id of ['a', 'b']) g.input(id, { kind: 'ready' }); assert.equal(g.phase, 'playing'); return g;
};
/** Gives a whole land to a nation, as if it had taken it long ago. */
const give = (g, name, who) => { for (const l of world.countries[C(name)].dots) g.owner[l] = who; run(g, 0.2); };
const army = (g, who, name, units) => g.armies.push({ id: 9000 + g.armies.length, owner: who, c: C(name), units, path: [], moving: false, free: false, t: 0, len: 0, sea: null, take: 0, entered: mid(name), hot: 0 });
const house = (g, who, name, what) => g.houses.push({ id: 8000 + g.houses.length, at: world.countries[C(name)].dots.find(l => !g.houses.some(h => world.farLand(h.at, l) < 2.4)), c: C(name), what, owner: who, hp: what === 'tower' ? 150 : 1, age: 5, queue: [], left: 0, shot: 0 });
const held = (g, name) => world.countries[C(name)].dots.filter(l => g.owner[l] === g.holder[C(name)]).length;
/** Everything has to add up. */
const sound = g => {
  g.nations.forEach((n, i) => { assert.equal(n.land, g.owner.filter(o => o === i).length, n.name); for (const v of [...n.stock, ...n.income]) assert.ok(v >= 0 && Number.isFinite(v), `${n.name} ${n.stock} ${n.income}`); assert.equal(n.lands, [...g.holder].filter(h => h === i).length); });
  for (const h of g.houses) assert.equal(g.owner[h.at], h.owner, 'a building belongs to whoever owns its dot');
  for (const a of g.armies) { assert.ok(a.units.every(v => v >= 0 && Number.isFinite(v)) && a.units[0] + a.units[1] > 0, `army ${a.units}`); assert.ok(!g.nations[a.owner].gone); }
};

test('the Earth: every dot has neighbours both ways, and the continents are where they belong', () => {
  world.near.forEach((list, i) => { assert.ok(list.length >= 3 && new Set(list).size === list.length, `dot ${i}`); for (const k of list) assert.ok(world.near[k].includes(i)); });
  const is = (lon, lat) => { let best = 0, far = 9; for (let i = 0; i < world.count; i++) { const d = Math.hypot((world.lon[i] - lon) * Math.cos(lat * Math.PI / 180), world.lat[i] - lat); if (d < far) { far = d; best = i; } } return world.kind[best] === LAND; };
  for (const [name, lon, lat] of [['Paris', 2, 48], ['Cairo', 30, 28], ['Delhi', 77, 28], ['Brasilia', -48, -15], ['Denver', -105, 40], ['Alice Springs', 134, -24], ['Moscow', 37, 56], ['Nairobi', 37, -1]]) assert.ok(is(lon, lat), name);
  for (const [name, lon, lat] of [['Atlantic', -40, 30], ['Pacific', -140, 0], ['Indian Ocean', 75, -25], ['Mediterranean', 18, 35], ['Caspian Sea', 51, 41], ['Hudson Bay', -85, 59]]) assert.ok(!is(lon, lat), name);
});
test('lands: every dot of land has a land with a name, real places are where they belong, and every land can be reached', () => {
  const at = (lon, lat) => world.countries[world.country[world.nearestLand(lon, lat)]].name;
  for (const [name, lon, lat] of [['France', 2, 47], ['Egypt', 30, 27], ['Japan', 138, 36], ['Mexico', -102, 24], ['Kenya', 38, 0], ['Iran', 54, 33], ['Peru', -75, -10], ['Mongolia', 104, 47], ['the Outback', 134, -24], ['Texas', -99, 31], ['Siberia', 75, 61], ['the Amazon', -62, -5]]) assert.equal(at(lon, lat), name);
  assert.ok(world.countries.length > 90 && world.countries.length < 140); assert.equal(world.countries.reduce((n, c) => n + c.dots.length, 0), world.land.length);
  world.countries.forEach((c, i) => { assert.ok(c.dots.length >= 4 && c.name && c.gives >= 0 && c.gives < 4, c.name); assert.equal(world.country[c.mid], i); for (const b of c.next) { assert.ok(world.countries[b].next.includes(i)); assert.notEqual(world.countries[b].tone, c.tone, `${c.name} looks like ${world.countries[b].name}`); } for (const s of c.sea) { assert.ok(world.countries[s.to].sea.some(k => k.to === i)); for (const d of s.path) assert.notEqual(world.kind[d], LAND); } });
  const seen = new Set([0]), list = [0]; for (const c of list) for (const b of [...world.countries[c].next, ...world.countries[c].sea.map(s => s.to)]) if (!seen.has(b)) { seen.add(b); list.push(b); } assert.equal(seen.size, world.countries.length, 'an island nobody can reach');
  // Gold, food, steel and oil are spread about evenly over the Earth.
  const dots = [0, 0, 0, 0]; for (const c of world.countries) dots[c.gives] += c.dots.length; for (const n of dots) assert.ok(n > world.land.length * 0.19 && n < world.land.length * 0.31, `${dots}`);
});
test('the map comes back from its text as it was', () => {
  const owner = new Int8Array(500).map((_, i) => i % 7 === 0 ? -1 : Math.floor(i / 60) % 8), back = readMap(packMap(owner), 500); owner.forEach((o, i) => assert.equal(back[i], o));
});
test('an army takes the land you send it to dot by dot, takes what lies on the way to a far land, and sails over a narrow sea', () => {
  const g = duel('France', 'the Outback'); assert.equal(g.holder[C('France')], 0); assert.ok(g.go(0, C('Spain'), -1, 1)); const a = g.armies.find(k => k.owner === 0); assert.deepEqual(a.path, [C('Spain')]);
  run(g, a.len + 4); const some = world.countries[C('Spain')].dots.filter(l => g.owner[l] === 0).length; assert.ok(some > 0 && some < world.countries[C('Spain')].dots.length, `${some} dots after four seconds`); sound(g);
  run(g, 60); assert.equal(g.holder[C('Spain')], 0); assert.equal(held(g, 'Spain'), world.countries[C('Spain')].dots.length); sound(g);
  // Poland lies behind Germany, which is nobody's: the army takes Germany first and then goes on by itself.
  assert.ok(g.go(0, C('Poland'), -1, 1), g.nations[0].say); assert.deepEqual(g.armies.find(k => k.owner === 0).path.map(c => world.countries[c].name), ['France', 'Germany', 'Poland']);
  run(g, 120); assert.equal(g.holder[C('Germany')], 0); assert.equal(g.holder[C('Poland')], 0); assert.equal(g.armies.find(k => k.owner === 0).c, C('Poland')); sound(g);
  assert.ok(g.go(0, C('Britain'), -1, 1), g.nations[0].say); let sailed = false; for (let i = 0; i < 120 && g.holder[C('Britain')] !== 0; i++) { run(g, 1); sailed ||= g.armies.some(k => k.owner === 0 && k.sea && k.sea.length > 0); } assert.ok(sailed, 'over the sea'); assert.equal(g.holder[C('Britain')], 0); sound(g);
  run(g, 5); assert.equal(g.go(0, C('Britain'), -1, 1), false); assert.match(g.nations[0].say, /army is in Britain/);
  // An army on its way takes a new order, and one tap on where it is going makes it stop there.
  assert.ok(g.go(0, C('Spain'), -1, 1)); const b = g.armies.find(k => k.owner === 0); assert.ok(b.moving); assert.ok(g.order(b, C('Italy'), 1)); assert.equal(b.path[b.path.length - 1], C('Italy')); run(g, 120); assert.equal(g.holder[C('Italy')], 0); sound(g);
});
test('half an army goes when you send half, and you can pick which army goes', () => {
  const g = duel('France', 'the Outback'); assert.ok(g.go(0, C('Spain'), -1, 0.5)); assert.deepEqual(g.armies.filter(a => a.owner === 0).map(a => a.units[0]).sort(), [5, 5]);
  run(g, 60); assert.ok(g.go(0, C('Germany'), C('France'), 1)); assert.equal(g.armies.find(a => a.owner === 0 && a.path.length).c, C('France')); assert.equal(g.go(0, C('Italy'), C('France'), 1), false);
});
test('in the first two minutes nobody enters another nation\'s land', () => {
  const g = duel('France', 'Germany'); assert.equal(g.go(0, C('Germany'), -1, 1), false); assert.match(g.nations[0].say, /Borders open/); assert.ok(g.truce > 0 && g.truce <= TRUCE);
  run(g, TRUCE + 1); assert.equal(g.truce, 0); assert.ok(g.go(0, C('Germany'), -1, 1), g.nations[0].say); assert.match(g.nations[1].say, /marching on Germany/);
});
test('a building is chosen, takes its time, is ready and is then placed on your own land; the menu opens step by step', () => {
  const g = duel('France', 'the Outback'), n = g.nations[0]; assert.equal(g.build(0, 'works'), false); assert.match(n.say, /Not yet/); run(g, 16); assert.equal(n.step, 1); assert.match(n.say, /Works/);
  assert.equal(g.build(0, 'barracks'), false); const gold = n.stock[0]; assert.ok(g.build(0, 'works')); assert.ok(Math.abs(gold - COST.works[0] - n.stock[0]) < 0.1, 'paid'); assert.equal(g.build(0, 'works'), false); assert.match(n.say, /Still building/);
  assert.equal(g.place(0, mid('France')), false); run(g, TIME.works - 0.5); assert.equal(n.done, null); run(g, 0.6); assert.equal(n.done, 'works'); assert.match(n.say, /ready/); assert.deepEqual(g.good(0, 'works'), [C('France')]);
  assert.equal(g.place(0, mid('the Outback')), false); assert.match(n.say, /own land/); assert.equal(g.place(0, mid('Spain')), false);
  const food = n.income[1]; assert.ok(g.place(0, mid('France'))); assert.equal(n.done, null); const works = g.houses.find(h => h.what === 'works'); assert.equal(works.c, C('France')); assert.notEqual(works.at, mid('France'), 'not on top of the headquarters'); assert.ok(works.age < RISE);
  run(g, RISE + 0.3); assert.ok(n.income[1] > food + yields(world.countries[C('France')].dots.length), 'a works makes France give much more food'); assert.equal(n.step, 2); sound(g);
  n.stock = [500, 0, 0, 0]; assert.ok(g.build(0, 'works')); run(g, TIME.works + 0.1); assert.equal(g.place(0, mid('France')), false); assert.match(n.say, /already has a Works/); assert.equal(n.done, 'works');
  const h = duel('France', 'the Outback'); run(h, 30); h.nations[0].stock[0] = 10; assert.equal(h.build(0, 'works'), false); assert.match(h.nations[0].say, /you need 50 more gold/);
});
test('soldiers come from a barracks and tanks from a tank factory: they cost resources, take time and join the army in that land', () => {
  const g = duel('France', 'the Outback'), n = g.nations[0]; assert.equal(g.train(0, 'soldier'), false); assert.match(n.say, /Barracks/); n.step = 3; n.stock = [1000, 100, 100, 100];
  assert.ok(g.build(0, 'barracks')); run(g, TIME.barracks + 0.1); assert.ok(g.place(0, mid('France'))); assert.equal(g.train(0, 'soldier'), false, 'still rising'); run(g, RISE + 0.1);
  n.stock[1] = 100; assert.ok(g.train(0, 'soldier')); assert.ok(g.train(0, 'soldier')); assert.ok(Math.abs(n.stock[1] - 60) < 0.01, `food ${n.stock[1]}`); run(g, TIME.soldier - 1); assert.equal(g.armies[0].units[0], 10); run(g, 1.2); assert.equal(g.armies.find(a => a.owner === 0).units[0], 15); run(g, TIME.soldier); assert.equal(g.armies.find(a => a.owner === 0).units[0], 20);
  assert.equal(g.train(0, 'tank'), false); assert.match(n.say, /Tank factory/); assert.ok(g.build(0, 'factory')); run(g, TIME.factory + 0.1); assert.ok(g.place(0, mid('France'))); run(g, RISE + 0.1);
  const steel = n.stock[2], oil = n.stock[3]; assert.ok(g.train(0, 'tank')); assert.ok(steel - n.stock[2] > 29 && oil - n.stock[3] > 9); run(g, TIME.tank + 0.2); assert.equal(g.armies.find(a => a.owner === 0).units[1], 1); sound(g);
  n.stock[1] = 5; assert.equal(g.train(0, 'soldier'), false); assert.match(n.say, /more food/);
});
test('a tower holds its land against soldiers, tanks break a tower, and soldiers kept at home stop tanks', () => {
  const fight = (attack, tower, home = [0, 0]) => {
    const g = duel('France', 'the Outback'); g.time = TRUCE + 5; give(g, 'Germany', 0); if (tower) house(g, 0, 'Germany', 'tower'); if (home[0] + home[1]) army(g, 0, 'Germany', home); army(g, 1, 'Germany', attack);
    let said = ''; for (let i = 0; i < 70; i++) { run(g, 1); said += g.nations[0].say + ' '; } sound(g); return { said, lost: world.countries[C('Germany')].dots.filter(l => g.owner[l] === 1).length, tower: g.houses.some(h => h.what === 'tower'), left: g.armies.filter(a => a.owner === 1 && a.c === C('Germany')).reduce((n, a) => n + a.units[0] + a.units[1], 0), g };
  };
  const open = fight([15, 0], false), held = fight([15, 0], true), tanks = fight([0, 5], true), home = fight([0, 2], false, [30, 0]);
  assert.ok(open.lost > 15, `without a tower Germany loses ${open.lost} dots`); assert.equal(held.lost, 0); assert.ok(held.tower && held.left === 0, 'the tower beat fifteen soldiers');
  assert.ok(!tanks.tower && tanks.lost > 10 && tanks.left > 3, `five tanks break it: ${tanks.lost} dots, ${tanks.left} tanks left`); assert.equal(home.lost, 0); assert.equal(home.left, 0, 'thirty soldiers at home stop two tanks');
  assert.match(open.said, /You lost Germany: no army was there/); assert.match(tanks.said, /You lost Germany: its tower was broken/); assert.doesNotMatch(held.said, /You lost/);
});
test('every land gives its resource to whoever holds most of it, and a headquarters that falls can be built again', () => {
  const g = duel('France', 'the Outback'), n = g.nations[0], base = [...n.income]; give(g, 'Germany', 0); const steel = RES.indexOf('steel'); assert.equal(world.countries[C('Germany')].gives, steel);
  assert.ok(Math.abs(n.income[steel] - base[steel] - yields(world.countries[C('Germany')].dots.length)) < 1e-6); assert.equal(n.lands, 2); give(g, 'Germany', 1); assert.ok(Math.abs(n.income[steel] - base[steel]) < 1e-6); assert.equal(g.holder[C('Germany')], 1);
  give(g, 'Spain', 0); g.time = TRUCE + 5; army(g, 1, 'France', [0, 6]); g.armies = g.armies.filter(a => a.owner !== 0); run(g, 90); assert.ok(!g.has(0, 'hq'), 'the headquarters fell with France'); assert.equal(g.build(0, 'works'), false); assert.match(n.say, /headquarters/);
  assert.ok(!n.gone); n.stock[0] = 200; assert.ok(n.income[0] > 0, 'still a little gold without a headquarters'); assert.ok(g.build(0, 'hq')); run(g, TIME.hq + 0.1); assert.ok(g.place(0, mid('Spain'))); assert.ok(g.has(0, 'hq')); sound(g);
});
test('people choose their land; computers make room, people do not', () => {
  const g = new DotsEngine(world, random(5)); for (const [id, color] of [['a', '#FF5A5F'], ['b', '#3B9DFF']]) g.addPlayer({ id, name: id, color }); g.setCpus(6); g.startPick(); assert.equal(g.nations.length, MAX); assert.equal(new Set(g.nations.map(n => n.color)).size, MAX);
  g.input('a', { kind: 'pick', at: mid('the Outback') }); assert.equal(g.nations[0].start, C('the Outback')); g.input('b', { kind: 'pick', at: mid('Queensland') }); assert.notEqual(g.nations[1].start, C('Queensland')); assert.match(g.nations[1].say, /Too close/);
  const cpu = g.nations.find(n => n.cpu), at = cpu.start; g.input('b', { kind: 'pick', at: world.countries[at].mid }); assert.equal(g.nations[1].start, at); assert.notEqual(cpu.start, at); g.input('a', { kind: 'pick', at: 99999 }); g.input('nobody', { kind: 'pick', at: 5 });
  run(g, 26); assert.equal(g.phase, 'playing'); g.nations.forEach((n, i) => { assert.equal(g.holder[n.start], i, `${n.name} holds the land it starts in`); assert.ok(g.has(i, 'hq')); }); sound(g);
});
test('somebody who comes later takes over a computer nation, somebody who leaves hands it back', () => {
  const g = new DotsEngine(world, random(8)); g.addPlayer({ id: 'a', name: 'Ann', color: '#FF5A5F' }); g.setCpus(3); g.startPick(); run(g, 30); g.addPlayer({ id: 'z', name: 'Zed', color: '#3B9DFF' });
  assert.equal(g.nation('z').cpu, false); assert.equal(new Set(g.nations.map(n => n.color)).size, 4); g.removePlayer('z'); assert.equal(g.nation('z'), undefined); assert.equal(g.nations.filter(n => n.cpu).length, 3); g.removePlayer('a'); assert.equal(g.phase, 'lobby');
});
test('whole matches of computers stay sound, build and fight, and always end with a winner', () => {
  for (const [seed, cpus] of [[1, 1], [2, 4], [3, 7]]) {
    const g = new DotsEngine(world, random(seed)); g.addPlayer({ id: 'a', name: 'Ann', color: '#FF5A5F' }); g.setCpus(cpus); g.setLength(0); g.startPick(); g.nations[0].cpu = true; let s = 0, seen = new Set();
    while (g.phase !== 'matchover' && s < 900) { run(g, 5); s += 5; for (const e of g.happened.splice(0)) seen.add(e.n); if (g.phase === 'playing') sound(g); }
    assert.equal(g.phase, 'matchover'); const top = g.ranking()[0]; assert.equal(g.nations[g.winner], top); assert.ok(g.clock <= 0 || top.land >= world.land.length * RULE || g.nations.filter(n => !n.gone).length === 1); assert.ok(s >= 240, `${cpus + 1} nations were done after ${s} seconds`);
    for (const n of ['take', 'built', 'unit', 'march', 'won', 'open', 'fight']) assert.ok(seen.has(n), `${cpus + 1} nations: nothing of "${n}"`);
  }
});
test('what a phone gets is small and has everything its screen shows', () => {
  const g = duel('France', 'the Outback'); run(g, 30); g.build(0, 'works'); const st = g.status('a', true), text = JSON.stringify(st);
  assert.ok(text.length < 2500, `${text.length} characters`); assert.deepEqual(st.making[0], 'works'); assert.deepEqual(st.open, ['works']); assert.equal(st.stock.length, 4); assert.equal(st.armies.length, 2); assert.equal(st.houses.length, 2);
  assert.deepEqual([...readMap(st.map, world.land.length)], [...g.owner]); assert.equal(g.status('a', false).map, undefined);
});

const once = (socket, event) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`Timed out: ${event}`)), 3000); socket.once(event, d => { clearTimeout(t); resolve(d); }); });
const wait = ms => new Promise(r => setTimeout(r, ms));
test('server: only clean orders from people in the room reach the TV, and only the TV sends status', async () => {
  const PORT = 3141, roomCode = '8141', server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] }), clients = [];
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('exit', () => reject(new Error('port in use?'))); });
    const connect = async () => { const s = io(`http://localhost:${PORT}`, { transports: ['websocket'], reconnection: false }); clients.push(s); await once(s, 'connect'); return s; };
    const host = await connect(); let e = once(host, 'room_created'); host.emit('host_create_room', { roomCode }); await e; const phone = await connect(); e = once(phone, 'join_success'); phone.emit('player_join', { roomCode, playerName: 'Ann' }); const { player } = await e, stranger = await connect();
    const got = []; host.on('player_dots_input', m => got.push(m)); const good = [{ kind: 'ready' }, { kind: 'pick', at: 7 }, { kind: 'go', to: 9, army: -1, share: 0.5 }, { kind: 'go', to: 9, army: 4, share: 1 }, { kind: 'build', what: 'works' }, { kind: 'place', at: 3 }, { kind: 'train', what: 'tank' }, { kind: 'lobby', what: 'length', dir: 1 }];
    for (const bad of [null, 'x', {}, { kind: 'go', to: 1.5, army: -1, share: 1 }, { kind: 'go', to: 1, army: -2, share: 1 }, { kind: 'go', to: 1, from: -1, share: 1 }, { kind: 'go', to: 1, army: -1, share: 'all' }, { kind: 'build', what: 'atom' }, { kind: 'train', what: 'works' }, { kind: 'place', at: -1 }, { kind: 'pick', at: -1 }, { kind: 'win' }]) phone.emit('dots_input', { roomCode, action: bad });
    for (const action of good) { phone.emit('dots_input', { roomCode, action: { ...action, junk: 'x'.repeat(50) } }); stranger.emit('dots_input', { roomCode, action }); } await wait(150); assert.deepEqual(got, good.map(action => ({ playerId: player.id, action })));
    let heard = 0; phone.on('dots_status', () => heard++); stranger.emit('dots_status', { playerId: player.id }); await wait(60); assert.equal(heard, 0); host.emit('dots_status', { playerId: player.id, phase: 'lobby' }); await wait(80); assert.equal(heard, 1);
    e = once(host, 'session_state'); host.emit('host_gallery', { galleryIndex: 8 }); assert.equal((await e).galleryIndex, 8);
    e = once(host, 'session_state'); host.emit('game_started', { gameIndex: 8, gameName: 'Dot World', rules: true }); await e; got.length = 0; phone.emit('dots_input', { roomCode, action: { kind: 'ready' } }); await wait(80); assert.equal(got.length, 0, 'the rules card holds the game');
  } finally { for (const c of clients) c.disconnect(); server.kill(); }
});
test('orders are cleaned', () => { assert.deepEqual(cleanDotsInput({ kind: 'go', to: 4, army: 7, share: 9, x: 1 }), { kind: 'go', to: 4, army: 7, share: 1 }); for (const bad of [undefined, [], { kind: ['ready'] }, { kind: 'go', to: 4, army: -1, share: NaN }, { kind: 'go', to: 99999, army: -1, share: 1 }, { kind: 'go', to: 4, army: 1.5, share: 1 }, { kind: 'build', what: 'constructor' }, { kind: 'train', what: 'constructor' }, { kind: 'place', at: 99999 }, { kind: 'lobby', what: 'cpus', dir: 3 }]) assert.equal(cleanDotsInput(bad), null); });
