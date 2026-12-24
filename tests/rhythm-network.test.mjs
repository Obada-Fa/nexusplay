import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
const delay = ms => new Promise(r => setTimeout(r, ms)), roomCode = '4321', PORT = 3127;
const once = (s, name, ok = () => true) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error(`Timeout ${name}`)), 3000); const f = d => { if (ok(d)) { clearTimeout(timer); s.off(name, f); resolve(d); } }; s.on(name, f); });

test('ArrowJam on the server: swipes are stamped, limited and only for oneself; the remote only for its holder', async () => {
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] }), clients = [];
  try {
    await once(server.stdout, 'data');
    const connect = async () => { const s = io(`http://localhost:${PORT}`, { transports: ['websocket'], reconnection: false }); clients.push(s); s.on('rhythm_probe', (_, ack) => ack()); await once(s, 'connect'); return s; };
    const host = await connect(), a = await connect(), b = await connect(), swipes = [], actions = [];
    host.emit('host_create_room', { roomCode }); await once(host, 'room_created');
    for (const s of [a, b]) { s.emit('player_join', { roomCode, playerName: 'x' }); s.id2 = (await once(s, 'join_success')).player.id; }
    host.on('player_rhythm_swipe', x => swipes.push(x)); host.on('player_rhythm_action', x => actions.push(x));
    a.emit('rhythm_swipe', { roomCode, dir: 'up', t: 1 }); await delay(60); assert.equal(swipes.length, 0, 'no game yet');
    host.emit('game_started', { gameIndex: 5, gameName: 'ArrowJam' }); await once(a, 'session_state', s => s.gameName === 'ArrowJam');
    // The phone learns the server's clock; the server measures the phone's delay by itself.
    let offset; for (let i = 0; i < 12; i++) { const sent = performance.now(); const t = await new Promise(r => a.emit('rhythm_ping', {}, r)); offset = t - (sent + performance.now()) / 2; await delay(90); }
    await delay(200); const now = () => performance.now() + offset;
    let t = now() - 20; a.emit('rhythm_swipe', { roomCode, dir: 'left', t }); await delay(60); assert.deepEqual(swipes.pop(), { playerId: a.id2, dir: 'left', t });
    t = now(); a.emit('rhythm_swipe', { roomCode, dir: 'up', t: t - 5000, playerId: b.id2 }); await delay(60); let got = swipes.pop(); assert.equal(got.playerId, a.id2); assert.ok(t - got.t <= 130, 'five seconds ago is not believed');
    t = now(); a.emit('rhythm_swipe', { roomCode, dir: 'up', t: t + 5000 }); await delay(60); got = swipes.pop(); assert.ok(got.t < t + 60, 'nor is the future');
    for (const bad of [{ roomCode, dir: 'sideways', t }, { roomCode: '9999', dir: 'up', t }, { roomCode, t }, { dir: 'up' }]) a.emit('rhythm_swipe', bad); host.emit('rhythm_swipe', { roomCode, dir: 'up', t }); await delay(60); assert.equal(swipes.length, 0);
    for (let i = 0; i < 200; i++) b.emit('rhythm_swipe', { roomCode, dir: 'up', t: null }); await delay(150); assert.ok(swipes.length >= 10 && swipes.length <= 16, `flood: ${swipes.length}`); swipes.length = 0;
    // Everybody sets their own level, only the main remote steers, and values are cleaned.
    a.emit('rhythm_action', { roomCode, action: { kind: 'key', key: 'ok', extra: 1 } }); b.emit('rhythm_action', { roomCode, action: { kind: 'key', key: 'ok' } }); b.emit('rhythm_action', { roomCode, action: { kind: 'level', value: 7 } }); b.emit('rhythm_action', { roomCode, action: { kind: 'hello', level: 2, shift: 900 } }); b.emit('rhythm_action', { roomCode, action: null }); await delay(80);
    assert.deepEqual(actions, [{ playerId: a.id2, action: { kind: 'key', key: 'ok' } }, { playerId: b.id2, action: { kind: 'hello', level: 2, shift: 40 } }]);
    const paused = once(a, 'session_state', s => s.paused); a.emit('remote_command', { roomCode, action: 'menu' }); await paused;
    a.emit('rhythm_swipe', { roomCode, dir: 'up', t: now() }); a.emit('rhythm_action', { roomCode, action: { kind: 'key', key: 'ok' } }); await delay(60); assert.equal(swipes.length, 0); assert.equal(actions.length, 2);
    // Status goes from the shared screen to one phone only.
    let leaked = false; b.on('rhythm_status', () => { leaked = true; }); const mine = once(a, 'rhythm_status'); b.emit('rhythm_status', { playerId: a.id2, score: 5 }); host.emit('rhythm_status', { playerId: a.id2, score: 7 }); assert.equal((await mine).score, 7); await delay(40); assert.equal(leaked, false);
    host.emit('host_gallery', { galleryIndex: 5 }); await once(a, 'session_state', s => s.galleryIndex === 5);
  } finally { for (const s of clients) s.disconnect(); server.kill(); }
});
