import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import { World, LAND, placeName } from '../src/lib/dots/world.ts';
import { DotsEngine, packMap, readMap, BASE_REACH, RULE, MAX } from '../src/lib/dots/engine.ts';
import { cleanDotsInput } from '../src/lib/dots/server.js';

const world = new World(), L = (lon, lat) => world.nearestLand(lon, lat);
const random = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const run = (g, seconds) => { for (let i = 0; i < seconds * 60; i++) g.step(1 / 60); };
/** Two people at chosen places, and no thinking computers. */
const duel = (a, b, seed = 1) => {
  const g = new DotsEngine(world, random(seed)); g.addPlayer({ id: 'a', name: 'Ann', color: '#FF5A5F' }); g.addPlayer({ id: 'b', name: 'Bob', color: '#3B9DFF' }); g.setCpus(0);
  for (const id of ['a', 'b']) g.input(id, { kind: 'ready' }); assert.equal(g.phase, 'pick');
  g.nations[0].start = a; g.nations[1].start = b; for (const id of ['a', 'b']) g.input(id, { kind: 'ready' }); assert.equal(g.phase, 'playing'); return g;
};
/** Everything a dot belongs to has to add up. */
const sound = g => { g.nations.forEach((n, i) => { assert.equal(n.land, g.owner.filter(o => o === i).length, n.name); assert.ok(n.troops >= 0 && Number.isFinite(n.troops) && n.gold >= 0 && Number.isFinite(n.gold), `${n.name} ${n.troops} ${n.gold}`); }); for (const h of g.houses) assert.equal(g.owner[h.at], h.owner, 'a building belongs to whoever owns its dot'); };

test('the Earth: every dot has neighbours both ways, and the continents are where they belong', () => {
  world.near.forEach((list, i) => { assert.ok(list.length >= 3 && new Set(list).size === list.length, `dot ${i}`); for (const k of list) assert.ok(world.near[k].includes(i)); });
  const is = (lon, lat) => { let best = 0, far = 9; for (let i = 0; i < world.count; i++) { const d = Math.hypot((world.lon[i] - lon) * Math.cos(lat * Math.PI / 180), world.lat[i] - lat); if (d < far) { far = d; best = i; } } return world.kind[best] === LAND; };
  for (const [name, lon, lat] of [['Paris', 2, 48], ['Cairo', 30, 28], ['Delhi', 77, 28], ['Brasilia', -48, -15], ['Denver', -105, 40], ['Alice Springs', 134, -24], ['Moscow', 37, 56], ['Nairobi', 37, -1]]) assert.ok(is(lon, lat), name);
  for (const [name, lon, lat] of [['Atlantic', -40, 30], ['Pacific', -140, 0], ['Indian Ocean', 75, -25], ['Mediterranean', 18, 35], ['Caspian Sea', 51, 41], ['Hudson Bay', -85, 59]]) assert.ok(!is(lon, lat), name);
  assert.equal(placeName(world, L(-46, -12)), 'Brazil');
});
test('the map comes back from its text as it was', () => {
  const owner = new Int8Array(500).map((_, i) => i % 7 === 0 ? -1 : Math.floor(i / 60) % 8), burnt = new Float32Array(500); burnt[499] = 3; burnt[10] = 1;
  const back = readMap(packMap(owner, burnt), 500); owner.forEach((o, i) => assert.equal(back[i], burnt[i] > 0 ? -2 : o));
});
test('soldiers take land next to yours, sail to land across the sea, and nobody walks over water', () => {
  const g = duel(L(134, -24), L(10, 50)), before = g.nations[0].land; assert.ok(g.army(0, L(140, -24), 0.5)); assert.equal(g.ships.length, 0); run(g, 6); assert.ok(g.nations[0].land > before + 10); sound(g);
  g.nations[0].troops = 200; assert.ok(g.army(0, L(47, -19), 0.5)); assert.equal(g.ships.length, 1); for (const d of g.ships[0].path) assert.notEqual(world.kind[d], LAND);
  run(g, 60); assert.equal(g.ships.length, 0); assert.ok(g.owner.some((o, l) => o === 0 && world.farLand(l, L(47, -19)) < 8), 'landed on Madagascar'); sound(g);
  assert.equal(g.army(0, L(134, -24), 0.5), false); assert.match(g.nations[0].say, /yours/);
});
test('a base on the border holds the land around it', () => {
  const left = base => { const g = duel(L(20, 25), L(28, 25)); g.owner.forEach((_, l) => { const d = world.land[l], lon = world.lon[d], lat = world.lat[d]; if (lat > 10 && lat < 30 && lon > 5 && lon < 34) g.owner[l] = lon < 24 ? 0 : 1; }); run(g, 0.2); g.nations[1].gold = 999; const spot = g.owner.findIndex((o, l) => o === 1 && world.farLand(l, L(25, 20)) < 1.5), near = world.around(spot, BASE_REACH).filter(l => g.owner[l] === 1); if (base) assert.ok(g.build(1, 'base', spot)); g.nations[0].troops = 300; g.nations[1].troops = 300; g.army(0, L(25.5, 20), 0.5); run(g, 8); sound(g); return near.filter(l => g.owner[l] !== 1).length; };
  const open = left(false), held = left(true); assert.ok(open > held * 2, `${open} without a base, ${held} with one`);
});
test('rockets need a base, a base stops a rocket, an atomic bomb burns the land for everybody', () => {
  const g = duel(L(10, 50), L(30, 52)), aim = g.nations[1].start; for (const n of g.nations) { n.gold = 5000; n.troops = 80; }
  assert.equal(g.fire(0, 'rocket', aim), false); assert.match(g.nations[0].say, /base/); assert.ok(g.build(0, 'base', g.nations[0].start)); assert.equal(g.build(0, 'city', g.nations[0].start), false); assert.equal(g.build(0, 'city', aim), false);
  assert.equal(g.fire(0, 'rocket', L(-60, -10)), false); assert.match(g.nations[0].say, /far/);
  assert.ok(g.build(1, 'base', aim)); const land = g.nations[1].land; assert.ok(g.fire(0, 'rocket', aim)); run(g, 4); assert.equal(g.nations[1].land, land, 'shot down');
  assert.ok(g.fire(0, 'rocket', aim)); run(g, 4); assert.ok(g.nations[1].land < land, 'the base needs time before the next one'); assert.ok(!g.houses.some(h => h.owner === 1)); sound(g); assert.ok(BASE_REACH > 3);
  assert.ok(g.fire(0, 'atom', aim)); run(g, 5); assert.ok(g.nations[1].gone, 'nothing left'); assert.equal(g.phase, 'matchover'); assert.equal(g.winner, 0);
  const h = duel(L(10, 50), L(30, 52)); h.nations[0].gold = 5000; h.build(0, 'base', h.nations[0].start); h.fire(0, 'atom', L(60, 60)); run(h, 5); assert.ok(h.burnt[L(60, 60)] > 0); h.nations[0].troops = 100; assert.equal(h.army(0, L(60, 60), 1), false); assert.match(h.nations[0].say, /burnt/); run(h, 60); assert.equal(h.burnt[L(60, 60)], 0);
});
test('people choose their place; computers make room, people do not', () => {
  const g = new DotsEngine(world, random(5)); for (const [id, color] of [['a', '#FF5A5F'], ['b', '#3B9DFF']]) g.addPlayer({ id, name: id, color }); g.setCpus(6); g.startPick(); assert.equal(g.nations.length, MAX); assert.equal(new Set(g.nations.map(n => n.color)).size, MAX);
  g.input('a', { kind: 'pick', at: L(134, -24) }); assert.equal(g.nations[0].start, L(134, -24)); g.input('b', { kind: 'pick', at: L(136, -23) }); assert.notEqual(g.nations[1].start, L(136, -23)); assert.match(g.nations[1].say, /Too close/);
  const cpu = g.nations.find(n => n.cpu), at = cpu.start; g.input('b', { kind: 'pick', at }); assert.equal(g.nations[1].start, at); assert.notEqual(cpu.start, at); g.input('a', { kind: 'pick', at: 99999 }); g.input('nobody', { kind: 'pick', at: 5 });
  run(g, 26); assert.equal(g.phase, 'playing'); sound(g);
});
test('somebody who comes later takes over a computer nation, somebody who leaves hands it back', () => {
  const g = new DotsEngine(world, random(8)); g.addPlayer({ id: 'a', name: 'Ann', color: '#FF5A5F' }); g.setCpus(3); g.startPick(); run(g, 30); g.addPlayer({ id: 'z', name: 'Zed', color: '#3B9DFF' });
  assert.equal(g.nation('z').cpu, false); assert.equal(new Set(g.nations.map(n => n.color)).size, 4); g.removePlayer('z'); assert.equal(g.nation('z'), undefined); assert.equal(g.nations.filter(n => n.cpu).length, 3); g.removePlayer('a'); assert.equal(g.phase, 'lobby');
});
test('whole matches of computers stay sound and always end with a winner', () => {
  for (const [seed, cpus] of [[1, 1], [2, 4], [3, 7]]) {
    const g = new DotsEngine(world, random(seed)); g.addPlayer({ id: 'a', name: 'Ann', color: '#FF5A5F' }); g.setCpus(cpus); g.startPick(); g.nations[0].cpu = true; let s = 0; while (g.phase !== 'matchover' && s < 600) { run(g, 5); s += 5; if (g.phase === 'playing') sound(g); }
    assert.equal(g.phase, 'matchover'); const top = g.ranking()[0]; assert.equal(g.nations[g.winner], top); assert.ok(g.clock <= 0 || top.land >= world.land.length * RULE || g.nations.filter(n => !n.gone).length === 1); assert.ok(s >= 150, `${cpus + 1} nations were done after ${s} seconds`);
  }
});

const once = (socket, event) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`Timed out: ${event}`)), 3000); socket.once(event, d => { clearTimeout(t); resolve(d); }); });
const wait = ms => new Promise(r => setTimeout(r, ms));
test('server: only clean orders from people in the room reach the TV, and only the TV sends status', async () => {
  const PORT = 3141, roomCode = '8141', server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] }), clients = [];
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('exit', () => reject(new Error('port in use?'))); });
    const connect = async () => { const s = io(`http://localhost:${PORT}`, { transports: ['websocket'], reconnection: false }); clients.push(s); await once(s, 'connect'); return s; };
    const host = await connect(); let e = once(host, 'room_created'); host.emit('host_create_room', { roomCode }); await e; const phone = await connect(); e = once(phone, 'join_success'); phone.emit('player_join', { roomCode, playerName: 'Ann' }); const { player } = await e, stranger = await connect();
    const got = []; host.on('player_dots_input', m => got.push(m)); const good = [{ kind: 'ready' }, { kind: 'pick', at: 7 }, { kind: 'army', at: 9, share: 0.5 }, { kind: 'build', what: 'base', at: 3 }, { kind: 'fire', what: 'atom', at: 3 }, { kind: 'lobby', what: 'length', dir: 1 }];
    for (const bad of [null, 'x', {}, { kind: 'army', at: 1.5, share: 1 }, { kind: 'army', at: 1, share: 'all' }, { kind: 'build', what: 'atom', at: 1 }, { kind: 'fire', what: 'base', at: 1 }, { kind: 'pick', at: -1 }, { kind: 'win' }]) phone.emit('dots_input', { roomCode, action: bad });
    for (const action of good) { phone.emit('dots_input', { roomCode, action: { ...action, junk: 'x'.repeat(50) } }); stranger.emit('dots_input', { roomCode, action }); } await wait(150); assert.deepEqual(got, good.map(action => ({ playerId: player.id, action })));
    let heard = 0; phone.on('dots_status', () => heard++); stranger.emit('dots_status', { playerId: player.id }); await wait(60); assert.equal(heard, 0); host.emit('dots_status', { playerId: player.id, phase: 'lobby' }); await wait(80); assert.equal(heard, 1);
    e = once(host, 'session_state'); host.emit('host_gallery', { galleryIndex: 8 }); assert.equal((await e).galleryIndex, 8);
    e = once(host, 'session_state'); host.emit('game_started', { gameIndex: 8, gameName: 'Dot World', rules: true }); await e; got.length = 0; phone.emit('dots_input', { roomCode, action: { kind: 'ready' } }); await wait(80); assert.equal(got.length, 0, 'the rules card holds the game');
  } finally { for (const c of clients) c.disconnect(); server.kill(); }
});
test('orders are cleaned', () => { assert.deepEqual(cleanDotsInput({ kind: 'army', at: 4, share: 9, x: 1 }), { kind: 'army', at: 4, share: 1 }); for (const bad of [undefined, [], { kind: ['ready'] }, { kind: 'army', at: 4, share: NaN }, { kind: 'army', at: 99999, share: 1 }, { kind: 'build', what: 'constructor', at: 1 }, { kind: 'lobby', what: 'cpus', dir: 3 }]) assert.equal(cleanDotsInput(bad), null); });
