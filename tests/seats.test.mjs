import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
const once = (s, name, predicate = () => true) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => { s.off(name, listener); reject(new Error(`Timeout ${name}`)); }, 3000);
  const listener = data => { if (predicate(data)) { clearTimeout(timer); s.off(name, listener); resolve(data); } };
  s.on(name, listener);
});
const K = n => String(n).repeat(20);
test('a dropped phone keeps its seat, an expired or left seat is freed, and keys never leak', async () => {
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: '3109', SEAT_HOLD_MS: '400' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const clients = [];
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
    const connect = async () => { const s = io('http://localhost:3109', { transports: ['websocket'], reconnection: false }); clients.push(s); await once(s, 'connect'); return s; };
    const host = await connect(); const seen = []; host.onAny((...args) => seen.push(JSON.stringify(args)));
    let event = once(host, 'room_created'); host.emit('host_create_room', { roomCode: '4321' }); await event;
    const join = async extra => { const s = await connect(); const done = once(s, 'join_success'); s.emit('player_join', { roomCode: '4321', playerName: 'P', ...extra }); return [s, (await done).player]; };
    const [a, pa] = await join({ playerKey: K(1), tabKey: K(2) });
    const [b, pb] = await join({ playerKey: K(3), tabKey: K(4) });
    // Drop and return: same player, main remote handed back, host input keeps the same id.
    event = once(b, 'session_state', s => s.controllerId === pb.id); const away = once(host, 'player_away'); a.disconnect(); await event; assert.equal((await away).playerId, pa.id);
    event = once(host, 'player_back'); const [a2, back] = await join({ playerKey: K(1), tabKey: K(9), resume: true }); await event;
    assert.deepEqual(back, pa);
    event = once(host, 'gallery_select'); a2.emit('gallery_select', { roomCode: '4321' }); assert.equal((await event).playerId, pa.id);
    event = once(a2, 'pong_status'); host.emit('pong_status', { playerId: pa.id, side: 'left' }); await event;
    // Same tab takes over a connection that is still open; another tab is a new player.
    const gone = once(a2, 'disconnect'); const [a3, same] = await join({ playerKey: K(1), tabKey: K(9) }); await gone; assert.equal(same.id, pa.id);
    const [c, pc] = await join({ playerKey: K(1), tabKey: K(5) }); assert.notEqual(pc.id, pa.id);
    // Leaving frees the seat at once, and the same connection can join again.
    event = once(host, 'player_left', e => e.playerId === pc.id); c.emit('player_leave', {}); await event;
    event = once(c, 'join_success'); c.emit('player_join', { roomCode: '4321', playerName: 'Again' }); await event;
    event = once(c, 'dash_status'); host.emit('dash_status', { playerId: c.id }); await event;
    // An expired seat is free for others, but its guest is remembered: same player, name and colour.
    event = once(host, 'player_left', e => e.playerId === pa.id); a3.disconnect(); await event;
    const [, returned] = await join({ playerName: undefined, playerKey: K(1), tabKey: K(9), resume: true });
    assert.deepEqual([returned.id, returned.name, returned.color], [pa.id, pa.name, pa.color]);
    event = once(host, 'player_left', e => e.playerId === pa.id); clients.at(-1).disconnect(); await event;
    const [, other] = await join({ playerName: undefined, playerKey: K(6), tabKey: K(6) }); assert.equal(other.name, 'Player 1');
    // Left on one page and joined on another one of the same phone: two different players.
    const [first, pf] = await join({ playerKey: K(8), tabKey: K(8) }); event = once(host, 'player_left', e => e.playerId === pf.id); first.emit('player_leave', {}); await event;
    const [, second] = await join({ playerKey: K(8), tabKey: K(2) }); assert.notEqual(second.id, pf.id);
    // Two guests with the same name are told apart, also when it is a long one or written differently.
    const names = []; for (const playerName of ['Mia', 'Maximilian Lange', ' mia ', 'Maximilian Lange']) names.push((await join({ playerName }))[1].name);
    assert.deepEqual(names, ['Mia', 'Maximilian Lange', 'mia 2', 'Maximilian Lan 2']);
    // A phone nobody knows can't resume.
    const late = await connect(); event = once(late, 'join_error'); late.emit('player_join', { roomCode: '4321', playerKey: K(7), tabKey: K(7), resume: true }); assert.equal((await event).resume, true);
    assert.ok(!seen.some(line => line.includes(K(1)) || line.includes(K(3))));
  } finally { for (const s of clients) s.disconnect(); server.kill(); }
});
