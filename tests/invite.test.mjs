import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import { drawQr } from '../src/lib/qr.ts';
const delay = ms => new Promise(r => setTimeout(r, ms));

test('the large QR code: only the main remote opens it, never over a running game, and it does not come back by itself', async () => {
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: '3171' }, stdio: ['ignore', 'pipe', 'pipe'] }), all = [], roomCode = '1234';
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
    const connect = async () => { const s = io('http://localhost:3171', { transports: ['websocket'], reconnection: false }); all.push(s); s.on('session_state', x => { s.now = x; }); await new Promise(r => s.once('connect', r)); return s; };
    const join = async playerName => { const s = await connect(); s.emit('player_join', { roomCode, playerName }); await delay(60); return s; };
    const tv = await connect(); tv.emit('host_create_room', { roomCode }); await delay(60);
    const main = await join('Main'), other = await join('Other');
    const show = async (s, open) => { s.emit('invite_show', { roomCode, open }); await delay(60); return tv.now.invite; };
    const command = async action => { main.emit('remote_command', { roomCode, action }); await delay(60); };

    assert.equal(tv.now.invite, false);
    assert.equal(await show(other, true), false); assert.equal(await show(main, 'yes'), false);
    assert.equal(await show(main, true), true); assert.equal(main.now.invite, true);
    assert.equal(await show(other, false), true); assert.equal(await show(tv, false), false, 'the TV can put it away');

    await show(main, true); tv.emit('game_started', { gameIndex: 4, gameName: 'WormBlitz' }); await delay(60);
    assert.equal(tv.now.invite, false); assert.equal(await show(main, true), false, 'not over a running game');
    await command('menu'); assert.equal(await show(main, true), true, 'over the pause menu it may');
    await command('resume'); assert.equal(tv.now.invite, false);
    await command('menu'); assert.equal(tv.now.invite, false);
    tv.emit('game_ended', { roomCode }); await delay(60); assert.equal(tv.now.invite, false);

    await show(main, true); main.emit('remote_give', { roomCode, playerId: other.id }); await delay(60);
    assert.equal(tv.now.controllerId, other.id); assert.equal(tv.now.invite, false);
    assert.equal(await show(other, true), true); other.disconnect(); await delay(80);
    assert.equal(tv.now.invite, false, 'the phone that opened it is gone');
  } finally { for (const s of all) s.disconnect(); server.kill(); }
});

test('the corner code has as few squares as the longest home address allows', async () => {
  const squares = async small => Number(decodeURIComponent(await drawQr('http://192.168.178.123:3000/join?code=1234', small)).match(/viewBox="0 0 (\d+)/)[1]);
  assert.ok(await squares(true) <= 33); assert.ok(await squares(false) >= 37);
});
