// Tower Tumble in the console: who plays and who waits, what the frames may say, the evening's points, and the tickets' way through the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import { Table } from '../src/lib/tower/table.ts';
import { Results, framePage, openFrame, parseFromPhone, parseFromTv } from '../src/lib/frame.ts';
import { Evening } from '../src/lib/evening.ts';
import { cleanTowerStatus, isTicket, towerPort, towerState } from '../src/lib/tower/server.js';

const people = s => [...s].map(id => ({ id, name: id })), none = new Set();
const sides = t => [0, 1].map(n => t.seats.filter(s => s.side === n).sort((a, b) => a.spot - b.spot).map(s => s.id).join('')).join('-');
const line = t => t.queue.map(p => p.id).join('');
const table = (s, away = none) => { const t = new Table(); t.sync(people(s), away); return t; };
/** No two people on one place, nobody twice, everybody somewhere. */
const sound = (t, room) => {
  assert.equal(new Set(t.seats.map(s => `${s.side}${s.spot}`)).size, t.seats.length);
  assert.deepEqual([...t.seats, ...t.queue].map(p => p.id).sort(), [...room].sort());
};

test('one to four play, the others wait in the order they came', () => {
  for (const [room, want, wait] of [['a', 'a-', ''], ['ab', 'a-b', ''], ['abc', 'ac-b', ''], ['abcd', 'ac-bd', ''], ['abcdefgh', 'ac-bd', 'efgh']]) { const t = table(room); assert.equal(sides(t), want); assert.equal(line(t), wait); sound(t, room); }
});
test('winners stay, as many losers make room as people wait, the others come back in turn', () => {
  const t = table('abcde'); t.phase = 'match'; t.finish(0);
  assert.deepEqual(['a', 'c'].map(id => t.status(id).after), ['stay', 'stay']);
  assert.deepEqual(['b', 'd'].map(id => t.status(id).after).sort(), ['out', 'stay']);
  t.next(); sound(t, 'abcde'); assert.equal(t.phase, 'lobby'); assert.equal(line(t), 'b'); assert.equal(sides(t), 'ac-ed');
  const six = table('abcdef'); six.phase = 'match'; six.finish(1); six.next(); assert.equal(sides(six), 'ef-bd'); assert.equal(line(six), 'ac');
  // with eight nobody waits longer than two matches when the winners change
  const t8 = table('abcdefgh'); let waited = {}; for (let n = 0; n < 12; n++) { t8.phase = 'match'; for (const p of 'abcdefgh') waited[p] = t8.seats.some(s => s.id === p) ? 0 : (waited[p] ?? 0) + 1; assert.ok(Math.max(...Object.values(waited)) <= 2, JSON.stringify(waited)); t8.finish(n % 2); t8.next(); sound(t8, 'abcdefgh'); }
});
test('three: everybody plays alone once', () => {
  const t = table('abc'), alone = new Set();
  for (let n = 0; n < 3; n++) { t.phase = 'match'; t.finish(n % 2); t.next(); sound(t, 'abc'); alone.add(t.seats.filter(s => s.side === 1).map(s => s.id).join('')); }
  assert.equal(alone.size, 3); assert.ok([...alone].every(x => x.length === 1));
});
test('three: whoever played alone is not alone again, in whatever order they came', () => {
  for (const room of ['abc', 'acb', 'bac', 'bca', 'cab', 'cba']) {
    const t = table(room), solo = () => t.seats.find(s => t.seats.filter(o => o.side === s.side).length === 1).id, seen = [solo()];
    for (let n = 0; n < 6; n++) { t.phase = 'match'; t.finish(n % 2); t.next(); seen.push(solo()); }
    for (let n = 1; n < seen.length; n++) assert.notEqual(seen[n], seen[n - 1], `${room}: ${seen}`);
    assert.equal(new Set(seen.slice(0, 3)).size, 3, `${room}: ${seen}`);
  }
});
test('a place that comes free in a match goes to the first in line who is there', () => {
  const t = table('abcdef'); t.phase = 'match'; t.sync(people('abcdef'), new Set(['a', 'e']));
  assert.equal(sides(t), 'ac-bd', 'away is not gone: the console waits');
  t.sync(people('bcdef'), new Set(['e'])); assert.equal(sides(t), 'fc-bd'); assert.equal(line(t), 'e'); sound(t, 'bcdef');
  t.finish(0); assert.equal(t.status('b').after, null, 'nobody who could play waits'); t.next(); assert.equal(sides(t), 'fc-bd');
  const two = table('ab'); two.phase = 'match'; two.sync(people('b'), none); assert.equal(sides(two), '-b');
  two.sync(people('bz'), none); assert.equal(line(two), 'z', 'a late guest waits for the next match'); assert.ok(two.status('z').soon);
  const pair = table('abcd'); pair.sync(people('ac'), none); assert.equal(pair.seats.length, 2); assert.ok([0, 1].every(n => pair.seats.some(s => s.side === n && s.spot === 0)), 'partners without opponents play each other');
});
test('what a phone hears about its place', () => {
  const t = table('abcdefgh'); assert.deepEqual(t.status('a'), { seated: true, queue: 0, soon: false, after: null, playing: 'a & c vs b & d', phase: 'lobby' });
  assert.deepEqual(['e', 'f', 'g'].map(id => [t.status(id).queue, t.status(id).soon]), [[1, true], [2, true], [3, false]]); assert.equal(table('a').status('a').playing, 'a vs the computer');
});

const ticket = 'T'.repeat(32), ok = { nexus: 1, type: 'result', matchId: 'm1', ranking: [{ ids: ['a', 'c'], place: 1 }, { ids: ['b', 'd'], place: 2 }] };
test('messages of the frames: only known shapes, copied', () => {
  assert.deepEqual(parseFromTv({ ...ok, extra: 1 }), { type: 'result', matchId: 'm1', ranking: ok.ranking });
  assert.deepEqual(parseFromTv({ nexus: 1, type: 'state', resting: true, over: false, online: true }), { type: 'state', resting: true, over: false, online: true });
  assert.deepEqual(parseFromTv({ nexus: 1, type: 'ticket', id: 'a', ticket }), { type: 'ticket', id: 'a', ticket });
  for (const bad of [null, 'ready', { type: 'ready' }, { nexus: 2, type: 'ready' }, { nexus: 1, type: 'state', resting: 1, over: false, online: true }, { nexus: 1, type: 'ticket', id: 'a', ticket: '<img>' }, { ...ok, matchId: 5 }, { ...ok, ranking: [] },
    { ...ok, ranking: [null] }, { ...ok, ranking: [{ ids: ['a'], place: 0 }] }, { ...ok, ranking: [{ ids: ['a'], place: 1.5 }] }, { ...ok, ranking: [{ ids: ['a'], place: 1 }, { ids: ['a'], place: 2 }] }]) assert.equal(parseFromTv(bad), null, JSON.stringify(bad));
  assert.deepEqual(parseFromPhone({ nexus: 1, type: 'wide' }), { type: 'wide' }); assert.equal(parseFromPhone({ nexus: 1, type: 'result' }), null);
});
test('a frame is heard only from its own window and address, and is spoken to only there', () => {
  const page = framePage({ hostname: '192.168.1.5', port: '3000' }, 8090, '/'); assert.deepEqual(page, { origin: 'http://192.168.1.5:8090', url: 'http://192.168.1.5:8090/?console=3000' });
  const sent = [], win = { postMessage: (...a) => sent.push(a) }, heard = []; let hear;
  globalThis.window = { addEventListener: (_, f) => { hear = f; }, removeEventListener: () => { hear = null; } };
  const f = openFrame(() => win, page.origin, parseFromPhone, m => heard.push(m)), data = { nexus: 1, type: 'ticket' };
  hear({ origin: 'http://192.168.1.5:8091', source: win, data }); hear({ origin: page.origin, source: {}, data }); hear({ origin: page.origin, source: null, data }); assert.equal(heard.length, 0);
  hear({ origin: page.origin, source: win, data }); assert.equal(heard.length, 1);
  f.send('ticket', { ticket }); assert.deepEqual(sent, [[{ nexus: 1, type: 'ticket', ticket }, page.origin]]); f.close(); delete globalThis.window;
});
test('the evening: a side shares its place, once per match, only for people who played, and nothing against the computer', () => {
  const evening = () => { const e = new Evening(); for (const id of 'abcdx') e.arrive({ id, name: id, color: '#fff' }); return e; }, night = evening(), results = new Results();
  const places = results.take(ok, ['a', 'b', 'c', 'd']); assert.ok(night.report('Tower Tumble', places)); const pts = id => night.board().rows.find(p => p.id === id)?.points ?? 0;
  assert.ok(pts('a') > pts('b')); assert.equal(pts('a'), pts('c')); assert.equal(pts('b'), pts('d')); assert.equal(results.take(ok, ['a']), null);
  assert.deepEqual(results.take({ ...ok, matchId: 'm2', ranking: [{ ids: ['x', 'a'], place: 1 }] }, ['a', 'b']), [{ ids: ['a'], place: 1 }]);
  assert.equal(evening().report('Tower Tumble', results.take({ matchId: 'm3', ranking: [{ ids: ['a'], place: 1 }, { ids: [], place: 2 }] }, ['a'])), false);
});
test('is Tower Tumble there, and the right one', async () => {
  const says = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });
  assert.equal(await towerState(1, says({ ok: true, contract: 1 })), 'ready'); assert.equal(await towerState(1, says({ ok: true })), 'other'); assert.equal(await towerState(1, says({ ok: true, contract: 1 }, 500)), 'other');
  assert.equal(await towerState(1, async () => { throw new Error('refused'); }), 'missing'); assert.equal(towerPort({}), 8090); assert.equal(towerPort({ TOWER_PORT: 'x' }), 8090); assert.equal(towerPort({ TOWER_PORT: '9000' }), 9000);
  assert.ok(isTicket(ticket)); assert.ok(!isTicket(`${ticket}<`)); const s = { playerId: 'a', seated: true, soon: false, queue: 0, phase: 'match', playing: 'x', after: null };
  assert.deepEqual(cleanTowerStatus({ ...s, more: 1 }), s); for (const bad of [null, { ...s, queue: -1 }, { ...s, phase: 'x' }, { ...s, after: 'win' }, { ...s, playing: 5 }]) assert.equal(cleanTowerStatus(bad), null);
});

const once = (s, name) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`Timeout ${name}`)), 3000); s.once(name, d => { clearTimeout(t); resolve(d); }); });
const quiet = async (s, name, act) => { let n = 0; const f = () => n++; s.on(name, f); act(); await new Promise(r => setTimeout(r, 150)); s.off(name, f); assert.equal(n, 0, name); };
test('server: a ticket goes only from the TV to the phone that asked, and only in this game', async () => {
  const PORT = 3133, roomCode = '4321', server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] }), all = [];
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('exit', () => reject(new Error(`port ${PORT} in use?`))); });
    const connect = async () => { const s = io(`http://localhost:${PORT}`, { transports: ['websocket'], reconnection: false }); all.push(s); await once(s, 'connect'); return s; };
    const host = await connect(); host.emit('host_create_room', { roomCode, hostKey: 'h'.repeat(20) }); await once(host, 'room_created');
    const join = async (name, sessionId) => { const s = await connect(), seat = once(s, 'join_success'); s.emit('player_join', { roomCode, playerName: name, playerKey: sessionId, tabKey: sessionId }); return [s, (await seat).player.id]; };
    const [a, idA] = await join('Mia', 'a'.repeat(24)), [b] = await join('Zed', 'b'.repeat(24)), stranger = await connect();
    await quiet(host, 'player_tower_ask', () => a.emit('tower_ask', { roomCode })); // no such game now
    host.emit('game_started', { gameIndex: 6, gameName: 'Tower Tumble', rules: false }); await new Promise(r => setTimeout(r, 100));
    const asked = once(host, 'player_tower_ask'); a.emit('tower_ask', { roomCode }); assert.deepEqual(await asked, { playerId: idA });
    await quiet(host, 'player_tower_ask', () => { stranger.emit('tower_ask', { roomCode }); a.emit('tower_ask', { roomCode: '9999' }); a.emit('tower_ask', null); });
    const got = once(a, 'tower_ticket'); await quiet(b, 'tower_ticket', () => host.emit('tower_ticket', { playerId: idA, ticket })); assert.deepEqual(await got, { ticket });
    await quiet(a, 'tower_ticket', () => { b.emit('tower_ticket', { playerId: idA, ticket }); stranger.emit('tower_ticket', { playerId: idA, ticket }); host.emit('tower_ticket', { playerId: idA, ticket: '<script>' }); host.emit('tower_ticket', { playerId: idA }); });
    const status = { playerId: idA, seated: false, soon: true, queue: 1, phase: 'match', playing: 'x vs y', after: null }, told = once(a, 'tower_status'); host.emit('tower_status', { ...status, html: '<b>' }); assert.deepEqual(await told, status);
    await quiet(a, 'tower_status', () => { b.emit('tower_status', status); host.emit('tower_status', { ...status, queue: 99 }); });
    let n = 0; host.on('player_tower_ask', () => n++); for (let i = 0; i < 40; i++) a.emit('tower_ask', { roomCode }); await new Promise(r => setTimeout(r, 200)); assert.ok(n <= 5, `${n} asks`);
  } finally { for (const s of all) s.disconnect(); server.kill(); }
});

test('server: only the main remote can start Tower Tumble without waiting, and only when nothing is in the way', async () => {
  const PORT = 3134, roomCode = '4322', server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] }), all = [];
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('exit', () => reject(new Error(`port ${PORT} in use?`))); });
    const connect = async () => { const s = io(`http://localhost:${PORT}`, { transports: ['websocket'], reconnection: false }); all.push(s); await once(s, 'connect'); return s; };
    const host = await connect(); host.emit('host_create_room', { roomCode, hostKey: 'h'.repeat(20) }); await once(host, 'room_created');
    const join = async (name, key) => { const s = await connect(), seat = once(s, 'join_success'); s.emit('player_join', { roomCode, playerName: name, playerKey: key, tabKey: key }); await seat; return s; };
    const lead = await join('Mia', 'a'.repeat(24)), other = await join('Zed', 'b'.repeat(24)), stranger = await connect();
    const press = s => s.emit('tower_start', { roomCode }), pause = () => new Promise(r => setTimeout(r, 100));
    const game = async (gameName, rules) => { host.emit('game_started', { gameIndex: 6, gameName, rules }); await pause(); };
    await quiet(host, 'tower_start', () => press(lead)); // no game yet
    await game('PongArena', false); await quiet(host, 'tower_start', () => press(lead));
    await game('Tower Tumble', true); await quiet(host, 'tower_start', () => press(lead)); // the rules card has its own button
    host.emit('rules_done', {}); await pause();
    await quiet(host, 'tower_start', () => { press(other); press(stranger); lead.emit('tower_start'); lead.emit('tower_start', { roomCode: '9999' }); });
    const started = once(host, 'tower_start'); press(lead); await started;
    lead.emit('remote_command', { roomCode, action: 'menu' }); await pause(); await quiet(host, 'tower_start', () => press(lead));
  } finally { for (const s of all) s.disconnect(); server.kill(); }
});
