import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import { cleanGhostInput } from '../src/lib/ghost/server.js';
const once = (socket, event) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`Timed out: ${event}`)), 3000); socket.once(event, d => { clearTimeout(t); resolve(d); }); });
const wait = ms => new Promise(r => setTimeout(r, ms));

const boot = async (port, env = {}) => {
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, ...env, SOCKET_PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('exit', () => reject(new Error(`port ${port} in use?`))); });
  return server;
};

test('ghost house: status stays private, bad input is dropped, pause blocks input', async () => {
  const server = await boot(3117), clients = [];
  try {
    const connect = async () => { const s = io('http://localhost:3117', { transports: ['websocket'], reconnection: false }); clients.push(s); await once(s, 'connect'); return s; };
    const roomCode = '8123', host = await connect(); let e = once(host, 'room_created'); host.emit('host_create_room', { roomCode }); await e;
    const ghost = await connect(), hunter = await connect();
    for (const [p, playerName] of [[ghost, 'Ghost'], [hunter, 'Hunter']]) { e = once(p, 'join_success'); p.emit('player_join', { roomCode, playerName }); p.me = (await e).player.id; }

    const leaked = []; hunter.on('ghost_status', s => leaked.push(s)); host.on('ghost_status', s => leaked.push(s));
    e = once(ghost, 'ghost_status'); host.emit('ghost_status', { playerId: ghost.me, map: { me: [4, 5, 0] } }); assert.deepEqual((await e).map.me, [4, 5, 0]);
    hunter.emit('ghost_status', { playerId: ghost.me }); let forged = false; ghost.on('ghost_status', () => { forged = true; });
    await wait(80); assert.equal(leaked.length, 0, 'nobody else may learn where the ghost is'); assert.equal(forged, false, 'only the host sends status');

    const got = []; host.on('player_ghost_input', m => got.push(m.action));
    const good = [{ kind: 'move', a: 1.5, m: 1 }, { kind: 'move', a: null, m: 0 }, { kind: 'aim', on: true, a: null }, { kind: 'grab' }, { kind: 'slip' }, { kind: 'spirit' }, { kind: 'ready' }, { kind: 'lobby', what: 'cpus', dir: -1 }];
    const bad = [null, {}, { kind: 'move', a: 'x', m: 1 }, { kind: 'move', a: 1 }, { kind: 'aim', a: 1 }, { kind: 'lobby', what: 'hp', dir: 1 }, { kind: 'lobby', what: 'cpus', dir: 9 }, { kind: 'win' }];
    for (const action of [...bad, ...good]) ghost.emit('ghost_input', { roomCode, action });
    await wait(120); assert.deepEqual(got, good);
    e = once(host, 'session_state'); host.emit('game_started', { gameIndex: 7, gameName: 'Ghost House' }); await e;
    host.emit('remote_command', { roomCode, action: 'menu' }); await wait(60); got.length = 0;
    ghost.emit('ghost_input', { roomCode, action: { kind: 'grab' } }); await wait(80); assert.equal(got.length, 0);
    e = once(host, 'session_state'); host.emit('remote_command', { roomCode, action: 'resume' }); await e;
    e = once(host, 'session_state'); host.emit('host_gallery', { galleryIndex: 7 }); assert.equal((await e).galleryIndex, 7);
  } finally { for (const c of clients) c.disconnect(); server.kill(); }
});

test('ghost house: the ghost\'s position follows the seat to its new phone and reaches no other', async () => {
  const PORT = 3118, roomCode = '8124', server = await boot(PORT), clients = [];
  try {
    const connect = async () => { const s = io(`http://localhost:${PORT}`, { transports: ['websocket'], reconnection: false }); clients.push(s); await once(s, 'connect'); return s; };
    const heard = [], listen = (name, s) => s.on('ghost_status', d => heard.push([name, d.n]));
    const host = await connect(); let e = once(host, 'room_created'); host.emit('host_create_room', { roomCode, hostKey: 'h'.repeat(20) }); await e; listen('tv', host);
    const join = async (name, n, tab = name) => { const s = await connect(); listen(name, s); const joined = once(s, 'join_success'); s.emit('player_join', { roomCode, playerName: name, playerKey: String(n).repeat(20), tabKey: tab.padEnd(20, '-') }); return [s, (await joined).player.id]; };
    const [ghost, id] = await join('ghost', 1), [hunter, hunterId] = await join('hunter', 2), [spirit] = await join('spirit', 3);
    e = once(host, 'session_state'); host.emit('game_started', { gameIndex: 7, gameName: 'Ghost House' }); await e;
    const tell = async n => { await wait(40); /* a status is dropped while other messages are on their way */ host.emit('ghost_status', { playerId: id, n, map: { me: [4, 5, 0] } }); await wait(80); };
    await tell(1); assert.deepEqual(heard, [['ghost', 1]]);
    // The phone drops: nobody gets it. Another guest who arrives now doesn't either.
    e = once(host, 'player_away'); ghost.disconnect(); assert.equal((await e).playerId, id); await tell(2);
    const [late] = await join('late', 4); await tell(3); assert.equal(heard.length, 1);
    // It reloads: a new connection on the same seat, whose socket.id is not the player's id.
    e = once(host, 'player_back'); const [back, sameId] = await join('ghost again', 1, 'ghost'); assert.equal((await e).playerId, id); assert.equal(sameId, id); assert.notEqual(back.id, id);
    await tell(4); assert.deepEqual(heard, [['ghost', 1], ['ghost again', 4]]);
    // Its input counts for the same player.
    e = once(host, 'player_ghost_input'); back.emit('ghost_input', { roomCode, action: { kind: 'grab', x: 'y'.repeat(99) } }); assert.deepEqual(await e, { playerId: id, action: { kind: 'grab' } });
    // The same tab takes over a connection that hasn't timed out: only the newest phone hears it.
    const [newest] = await join('ghost newest', 1, 'ghost'); await tell(5); assert.deepEqual(heard.at(-1), ['ghost newest', 5]); assert.equal(heard.length, 3);
    // Nobody can ask for it: not by naming the ghost, not from another room, and malformed status harms nothing.
    for (const s of [hunter, spirit, late]) s.emit('ghost_status', { playerId: id, n: 6 });
    for (const bad of [null, 'x', 7, [], {}, { playerId: null }, { playerId: { toString: 1 } }, { playerId: roomCode, n: 7 }, { playerId: [id], n: 8 }, { playerId: '__proto__' }]) host.emit('ghost_status', bad);
    for (const bad of [null, 'x', 7, [], {}, { roomCode }, { roomCode, action: 'grab' }, { roomCode: {}, action: { kind: 'grab' } }]) hunter.emit('ghost_input', bad);
    await wait(120); assert.equal(heard.length, 3);
    // A phone that left hears nothing more, and its number stays with the player who gets it.
    newest.emit('player_leave', {}); await wait(60); await tell(9); assert.equal(heard.length, 3);
    host.emit('ghost_status', { playerId: hunterId, n: 10 }); await wait(80); assert.deepEqual(heard.at(-1), ['hunter', 10]); assert.equal(server.exitCode, null);
    // The rules card and a pause hold every phone.
    const got = []; host.on('player_ghost_input', m => got.push(m)); e = once(host, 'session_state'); host.emit('game_started', { gameIndex: 7, gameName: 'Ghost House', rules: true }); await e;
    hunter.emit('ghost_input', { roomCode, action: { kind: 'ready' } }); await wait(80); assert.equal(got.length, 0);
    e = once(host, 'session_state'); host.emit('host_gallery', { galleryIndex: 7 }); assert.equal((await e).galleryIndex, 7);
  } finally { for (const c of clients) c.disconnect(); server.kill(); }
});

test('ghost house: only clean input passes', () => {
  assert.deepEqual(cleanGhostInput({ kind: 'move', a: -3.1, m: 55, id: 'x' }), { kind: 'move', a: -3.1, m: 1 });
  assert.deepEqual(cleanGhostInput({ kind: 'aim', a: null, on: false }), { kind: 'aim', on: false, a: null });
  for (const bad of [undefined, null, 'grab', [], {}, { kind: ['grab'] }, { kind: 'move', a: 1e308, m: 1 }, { kind: 'move', a: NaN, m: 1 }, { kind: 'move', a: 1, m: Infinity }, { kind: 'move', a: 1, m: '1' }, { kind: 'aim', a: 1, on: 1 }, { kind: 'lobby', what: 'cpus', dir: 2 }, { kind: 'lobby', what: 'constructor', dir: 1 }]) assert.equal(cleanGhostInput(bad), null);
});
