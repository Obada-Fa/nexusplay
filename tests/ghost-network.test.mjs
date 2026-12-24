import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
const once = (socket, event) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`Timed out: ${event}`)), 3000); socket.once(event, d => { clearTimeout(t); resolve(d); }); });
const wait = ms => new Promise(r => setTimeout(r, ms));

test('ghost house: status stays private, bad input is dropped, pause blocks input', async () => {
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: '3117' }, stdio: ['ignore', 'pipe', 'pipe'] }), clients = [];
  try {
    await once(server.stdout, 'data');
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
