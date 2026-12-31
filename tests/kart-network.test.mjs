import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
const once = (socket, event) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error(`Timed out: ${event}`)), 3000); socket.once(event, data => { clearTimeout(timer); resolve(data); }); });
test('votes, karts and weapons go from the phone to its own screen, and nothing else does', async () => {
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: '3147' }, stdio: ['ignore', 'pipe', 'pipe'] }), clients = [];
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); server.once('exit', c => { if (c) reject(new Error(`Server exited ${c}`)); }); });
    const connect = async () => { const socket = io('http://localhost:3147', { transports: ['websocket'], reconnection: false }); clients.push(socket); await once(socket, 'connect'); return socket; };
    const host = await connect(); let event = once(host, 'room_created'); host.emit('host_create_room', { roomCode: '7641' }); await event;
    const phone = await connect(); event = once(phone, 'join_success'); phone.emit('player_join', { roomCode: '7641', playerName: 'P' }); const id = (await event).player.id;
    const seen = []; host.on('player_kart_action', m => seen.push(m)); const send = m => phone.emit('kart_action', m), room = { roomCode: '7641' };
    send({ ...room, action: 'map', what: 'milk' }); send({ ...room, action: 'choose', what: 'duck', extra: 1 }); send({ ...room, action: 'ready', what: 'ignored' }); send({ ...room, action: 'use' });
    // Nonsense, and somebody who isn't in the room
    send({ ...room, action: 'map' }); send({ ...room, action: 'choose', what: { a: 1 } }); send({ ...room, action: 'map', what: 'x'.repeat(21) }); send({ ...room, action: 'win' }); send({ roomCode: '9999', action: 'use' }); phone.emit('kart_action');
    const stranger = await connect(); stranger.emit('kart_action', { ...room, action: 'use' }); await new Promise(r => setTimeout(r, 120));
    assert.deepEqual(seen, [{ playerId: id, action: 'map', what: 'milk' }, { playerId: id, action: 'choose', what: 'duck' }, { playerId: id, action: 'ready' }, { playerId: id, action: 'use' }]);
    event = once(host, 'player_kart_action'); send({ ...room, action: 'use' }); assert.equal((await event).action, 'use', 'the server is still there');
    // And back: the screen's word about danger, drifting and the buttons of those who are out reaches that phone as it is.
    const status = { playerId: id, phase: 'go', role: 'out', danger: true, charge: 2, heckle: true, rev: false }; event = once(phone, 'kart_status'); host.emit('kart_status', status); assert.deepEqual(await event, status);
  } finally { for (const client of clients) client.disconnect(); server.kill(); }
});
