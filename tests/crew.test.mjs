// Clay Crew: the rules of the station, and what goes over the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import { CREW, CrewEngine, KEYBOARD, midX, midY } from '../src/lib/crew/engine.ts';
import { LEVELS } from '../src/lib/crew/levels.ts';
import { CLAY_CREW } from '../src/lib/places.ts';
import { points } from '../src/lib/evening.ts';
import { CREW_SOUNDS, COMMON } from '../src/lib/crew/sounds.ts';

const room = title => LEVELS.findIndex(l => l.title === title), run = (g, s) => { for (let i = 0; i < Math.round(s * 60); i++) g.step(); };
const crew = (n, title = 'Stand on me') => { const g = new CrewEngine(() => 0.5); for (let i = 0; i < n; i++) g.add({ id: `p${i}`, name: `P${i}`, color: '#3B9DFF' }); assert.equal(g.start(room(title)), n > 1); if (n > 1) { run(g, 3.1); assert.equal(g.phase, 'play'); } run(g, 0.3); return g; };
const put = (a, x, y = 0) => Object.assign(a, { x, y, vx: 0, vy: 0, on: null });

test('it takes two, and the keyboard can be the second', () => { const g = crew(1); assert.equal(g.phase, 'lobby'); g.add({ id: KEYBOARD, name: 'Keyboard', color: '#F1F5F9' }); assert.ok(g.start(0)); assert.equal(g.actors.length, 2); });
test('a jump is as high as the rooms count on, and nobody jumps with a friend on the helmet', () => {
  const g = crew(2), [a, b] = g.actors; put(a, 8); put(b, 8, CREW.h + 0.01); run(g, 0.2); assert.equal(b.on, a);
  g.input('p0', 0, true, false); let top = 0; for (let i = 0; i < 40; i++) { g.step(); top = Math.max(top, a.y); } assert.ok(top < 0.01); g.input('p0', 0, false, false);
  g.input('p1', 0, true, false); top = 0; for (let i = 0; i < 60; i++) { g.step(); top = Math.max(top, b.y); } assert.ok(Math.abs(top - CREW.h - CREW.jump) < 0.15, `${top}`);
});
test('whoever stands on a friend is taken along; a friend who stands still is pushed, one who pushes back is not', () => {
  const g = crew(2), [a, b] = g.actors; put(a, 2); put(b, 2, CREW.h + 0.01); run(g, 0.2); g.input('p0', 1, false, false); run(g, 0.8); assert.ok(a.x > 5 && Math.abs(a.x - b.x) < 0.05); g.input('p0', 0, false, false); run(g, 0.3);
  put(a, 3); put(b, 4.5); run(g, 0.2); g.input('p0', 1, false, false); run(g, 1); assert.ok(b.x > 5.5); g.input('p1', -1, false, false); run(g, 0.2); const at = b.x; run(g, 0.5); assert.ok(Math.abs(b.x - at) < 0.1);
});
test('grab, carry, throw, and get away with a jump', () => {
  const g = crew(2), [a, b] = g.actors, press = (x, grab) => g.input('p0', x, false, grab); put(a, 3); put(b, 4.1); run(g, 0.2);
  press(0, true); run(g, 0.05); assert.equal(a.carry, b); press(0, false); g.input('p1', 0, true, false); run(g, 0.05); assert.equal(a.carry, null); g.input('p1', 0, false, false); run(g, 1.2);
  put(a, 3); put(b, 4.1); run(g, 0.2); press(0, true); run(g, 0.05); press(1, false); run(g, 0.05); press(1, true); run(g, 0.05); assert.equal(a.carry, null); press(0, false); run(g, 1.4); assert.ok(b.x - a.x > 4); assert.equal(g.person('p0').stats.throws, 1);
});
test('a crate waits for enough friends', () => {
  const g = crew(3, 'Heave!'), [c] = g.crates; assert.equal(c.need, 3); g.actors.forEach((a, i) => put(a, c.x - 1 - i * 0.9)); for (const i of [0, 1]) g.input(`p${i}`, 1, false, false); run(g, 1); assert.equal(c.x, c.home.x); assert.equal(c.pushers, 2); g.input('p2', 1, false, false); run(g, 1); assert.ok(c.x > c.home.x + 1);
});
test('the rope holds who falls, and pulling brings them up', () => {
  const g = crew(2, 'Tied together'), [a, b] = g.actors; put(a, 8.3); put(b, 9.7); run(g, 2.5); assert.equal(g.phase, 'play'); assert.ok(b.y < -2 && b.y > -6 && b.on === null); assert.ok(a.on); g.input('p0', 0, false, true); run(g, 3); g.input('p0', 0, false, false); run(g, 0.5); assert.ok(b.y > -0.1, `${b.y}`);
});
test('a fall takes everybody back to the last flag, with the room as it was there', () => {
  const g = crew(2, 'Somebody has to stay'); g.actors.forEach((a, i) => put(a, 31 + i)); run(g, 0.3); assert.equal(g.flag, 0); put(g.actors[0], 15, -4); run(g, 0.5); assert.equal(g.phase, 'reset'); run(g, CREW.resetFor + 0.2); assert.equal(g.phase, 'play'); for (const a of g.actors) assert.ok(midX(a) > 30); assert.equal(g.person('p0').stats.falls, 1);
});
test('the alien lets everybody be who stands still', () => {
  const g = crew(2, "Don't wake it"); g.actors.forEach((a, i) => put(a, 18 + i * 2)); run(g, 0.3); g.input('p0', 1, false, false); g.alien.mood = 'awake'; g.alien.t = 1.5; run(g, 0.4); assert.equal(g.actors[0].state, 'flung'); assert.equal(g.actors[1].state, 'free'); g.input('p0', 0, false, false); run(g, 2); assert.equal(g.actors[0].state, 'free'); assert.equal(g.person('p0').stats.woke, 1);
});
test('one astronaut: everybody has a button that somebody needs, and flags deal them again', () => {
  for (let n = 2; n <= 8; n++) { const g = crew(n, 'One astronaut'), all = () => g.people.flatMap(p => p.roles); assert.equal(g.actors.length, 1); assert.ok(g.people.every(p => p.roles.length)); assert.equal(new Set(all()).size, 3); const before = JSON.stringify(g.people.map(p => p.roles)); put(g.actors[0], 13); run(g, 0.2); assert.notEqual(JSON.stringify(g.people.map(p => p.roles)), before); assert.equal(new Set(all()).size, 3); }
});
test('a friend who leaves or is lost starts the room again for those who are left; a new one just comes in', () => {
  const g = crew(3, 'Heave!'); g.add({ id: 'late', name: 'Late', color: '#fff' }); assert.equal(g.actors.length, 4); g.remove('late'); assert.equal(g.phase, 'ready'); assert.equal(g.actors.length, 3); assert.equal(g.crates[0].need, 3); run(g, 3.2);
  g.away('p0', true); run(g, CREW.waitFor - 1); assert.equal(g.actors.length, 3); run(g, 1.5); assert.equal(g.actors.length, 2); assert.equal(g.crates[0].need, 2); g.away('p0', false); assert.equal(g.actors.length, 3); g.remove('p0'); g.remove('p1'); assert.equal(g.phase, 'lobby');
});
test('the door: with the key, through and back out, and the evening gets the same points for everybody', () => {
  const g = crew(3), d = g.door; g.streak = CREW.chapter - 1; g.key.by = g.actors[0]; g.actors.forEach((a, i) => put(a, d.x + 0.1 + i * 0.4 - (i ? 2 : 0))); put(g.actors[0], midX(d) - 0.43); run(g, 0.5); assert.ok(d.open); assert.equal(g.actors[0].state, 'inside');
  g.input('p0', 0, true, false); run(g, 0.05); assert.equal(g.actors[0].state, 'free'); g.input('p0', 0, false, false); run(g, 1.6); for (const a of g.actors) if (a.state === 'free') { put(a, midX(d) - 0.43); run(g, 0.4); } assert.equal(g.phase, 'done'); assert.ok(midY(d) > 0);
  assert.ok(!CLAY_CREW.over(g)); run(g, CREW.doneFor + 0.1); assert.ok(CLAY_CREW.over(g)); const sides = CLAY_CREW.places(g); assert.equal(sides.length, 3); assert.equal(new Set(points(sides).values()).size, 1); g.next(); assert.equal(g.phase, 'lobby'); assert.equal(g.index, 1);
});
test('every event has a sound', () => { for (const kind of ['jump', 'land', 'oof', 'grab', 'throw', 'key', 'door', 'enter', 'press', 'release', 'crate', 'fall', 'stir', 'wake', 'caught', 'load', 'cannon', 'flag', 'again', 'swap', 'lamp', 'puff', 'count', 'go', 'clear', 'over']) assert.ok(kind in CREW_SOUNDS || kind in COMMON, kind); });

const once = (socket, event) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error(`Timed out: ${event}`)), 3000); socket.once(event, data => { clearTimeout(timer); resolve(data); }); });
test('server: buttons go from a phone to its own screen, only the main remote chooses rooms, and nonsense goes nowhere', async () => {
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: '3157' }, stdio: ['ignore', 'pipe', 'pipe'] }), clients = [];
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); server.once('exit', c => { if (c) reject(new Error(`Server exited ${c}`)); }); });
    const connect = async () => { const socket = io('http://localhost:3157', { transports: ['websocket'], reconnection: false }); clients.push(socket); await once(socket, 'connect'); return socket; }, at = { roomCode: '7651' };
    const host = await connect(); let event = once(host, 'room_created'); host.emit('host_create_room', at); await event;
    const join = async name => { const s = await connect(), done = once(s, 'join_success'); s.emit('player_join', { ...at, playerName: name }); return [s, (await done).player.id]; }, [a, idA] = await join('A'), [b, idB] = await join('B'), seen = []; for (const e of ['player_crew_input', 'player_crew_action']) host.on(e, m => seen.push(m));
    a.emit('crew_input', { ...at, x: 1, jump: true, grab: false, extra: 1 }); a.emit('crew_action', { ...at, action: 'room', room: 3 }); a.emit('crew_action', { ...at, action: 'next', room: 9 }); await new Promise(r => setTimeout(r, 60)); b.emit('crew_input', { ...at, x: -1, jump: false, grab: true });
    b.emit('crew_action', { ...at, action: 'next' }); a.emit('crew_input', { ...at, x: 2, jump: true, grab: false }); a.emit('crew_input', { ...at, x: 1, jump: 1, grab: false }); a.emit('crew_action', { ...at, action: 'room' }); a.emit('crew_action', { ...at, action: 'room', room: -1 }); a.emit('crew_action', { ...at, action: 'win' }); a.emit('crew_input', { roomCode: '9999', x: 1, jump: true, grab: false }); a.emit('crew_input');
    await new Promise(r => setTimeout(r, 150)); assert.deepEqual(seen, [{ playerId: idA, x: 1, jump: true, grab: false }, { playerId: idA, action: 'room', room: 3 }, { playerId: idA, action: 'next' }, { playerId: idB, x: -1, jump: false, grab: true }]);
    const status = { playerId: idB, phase: 'play', falls: 2 }; event = once(b, 'crew_status'); host.emit('crew_status', status); assert.deepEqual(await event, status);
  } finally { for (const client of clients) client.disconnect(); server.kill(); }
});
