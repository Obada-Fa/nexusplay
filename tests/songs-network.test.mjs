// Music from a phone to the TV, through the real server: who may send what, and that no file is ever left behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io } from 'socket.io-client';
import { cleanName, LIMITS, ownPage } from '../src/lib/songs/relay.js';
import { OWN } from '../src/lib/rhythm/library.ts';

const PORT = 3151, dir = join(tmpdir(), `nexus-songs-${PORT}`), delay = ms => new Promise(r => setTimeout(r, ms));
const ENV = { SOCKET_PORT: String(PORT), SONG_MAX_BYTES: '1000000', SONG_STALL_MS: '600', SONG_TICKET_MS: '600', SONG_AT_ONCE: '2', SONG_MAX_DISK: '1500000', SONG_PER_PHONE: '30', SEAT_HOLD_MS: '500' };
const once = (s, name, ok = () => true) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error(`Timeout ${name}`)), 3000); const f = d => { if (ok(d)) { clearTimeout(timer); s.off(name, f); resolve(d); } }; s.on(name, f); });
const files = () => existsSync(dir) ? readdirSync(dir) : [];
const until = async (ok, what) => { for (let i = 0; i < 150; i++) { if (await ok()) return; await delay(20); } assert.fail(what); };

/** A request whose body is written by the test, piece by piece. */
function call(method, id, secret, headers = {}) {
  const req = request({ host: '127.0.0.1', port: PORT, path: `/song/${id}`, method, headers: { ...(secret && { Authorization: `Bearer ${secret}` }), ...headers } });
  const answer = new Promise(resolve => {
    req.on('response', res => { const parts = []; res.on('data', d => parts.push(d)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) })); res.on('error', () => resolve({ status: 0 })); });
    req.on('error', () => resolve({ status: 0 }));
  });
  return { req, answer };
}
const send = (offer, body, headers) => { const c = call('POST', offer.id, offer.ticket, { 'Content-Length': String(body.length), ...headers }); c.req.end(body); return c.answer; };
const fetchSong = (song, headers, secret = song.key) => { const c = call('GET', song.id, secret, headers); c.req.end(); return c.answer; };

test('the limit per file is the library\'s, names are only text, and only our own pages count', () => {
  assert.equal(LIMITS.bytes, OWN.maxBytes);
  assert.equal(cleanName('a/../b\u0000\u202e\\c.mp3'), 'a .. b c.mp3'); assert.equal(cleanName(null), 'Song'); assert.equal(cleanName('  '), 'Song');
  assert.equal(cleanName('أغنية الليلة.mp4'), 'أغنية الليلة.mp4');
  const long = cleanName('🎵'.repeat(500) + '.webm'); assert.equal(Array.from(long).length, 120); assert.ok(long.endsWith('.webm') && long.isWellFormed());
  const at = (origin, host, pages = '') => ownPage({ origin, host }, pages);
  assert.ok(at(undefined, '192.168.1.5:8091')); assert.ok(at('http://192.168.1.5:8091', '192.168.1.5:8091'));
  assert.ok(at('http://192.168.1.5:3000', '192.168.1.5:3001', '3000')); assert.ok(at('http://localhost:3000', 'localhost:3001', '3000')); assert.ok(at('http://tv.local:8091', 'tv.local:8091'));
  for (const [o, h, p] of [['http://192.168.1.5:3000', '192.168.1.5:8091', ''], ['http://192.168.1.5:5000', '192.168.1.5:3001', '3000'], ['http://evil.example', '192.168.1.5:8091', ''],
    ['http://rebound.example.com:8091', 'rebound.example.com:8091', ''], ['https://192.168.1.5:8091', '192.168.1.5:8091', ''], ['null', '192.168.1.5:8091', ''], ['file://', 'localhost:8091', '']])
    assert.equal(at(o, h, p), false, `${o} on ${h}`);
});

test('songs from phones: one permission for one file, and nothing stays behind however it ends', async t => {
  mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'left-by-a-crash'), 'x');
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, ...ENV }, stdio: ['ignore', 'pipe', 'inherit'] }), clients = [];
  t.after(() => { for (const s of clients) s.disconnect(); server.kill(); rmSync(dir, { recursive: true, force: true }); });
  await once(server.stdout, 'data');
  assert.deepEqual(files(), [], 'what a crash left is gone at the start');
  const connect = async (extraHeaders) => { const s = io(`http://127.0.0.1:${PORT}`, { transports: ['websocket'], reconnection: false, extraHeaders }); clients.push(s); await once(s, 'connect'); return s; };
  const inbox = [], ask = (s, event, payload) => s.timeout(2000).emitWithAck(event, payload);
  const room = async (roomCode, hostKey) => { const tv = await connect(); tv.emit('host_create_room', { roomCode, hostKey }); await once(tv, 'room_created'); for (const e of ['song_incoming', 'song_ready', 'song_gone']) tv.on(e, d => inbox.push({ tv, e, ...d })); return tv; };
  const seat = async (roomCode, name, headers) => { const s = await connect(headers); s.emit('player_join', { roomCode, playerName: name, playerKey: name.padEnd(20, 'k'), tabKey: name.padEnd(20, 't') }); s.playerId = (await once(s, 'join_success')).player.id; return s; };
  const got = async (e, id) => { let found; await until(() => found = inbox.find(x => x.e === e && x.id === id), `no ${e}`); return found; };
  const offer = (s, size, roomCode = '4321', name = 'Tune.mp3') => ask(s, 'song_offer', { roomCode, name, size, modified: 5 });
  const state = (s, id) => ask(s, 'song_status', { id });
  const open = async (tv, value = true) => { tv.emit('song_taking', { open: value }); await delay(40); };
  const body = Buffer.alloc(300000, 7);

  const tv = await room('4321', 'h'.repeat(20)), other = await room('1111', 'i'.repeat(20));
  const ada = await seat('4321', 'Ada'), bo = await seat('4321', 'Bo'), cy = await seat('4321', 'Cy'), far = await seat('1111', 'Far');

  await t.test('who may offer', async () => {
    assert.equal((await offer(ada, 10)).why, 'closed', 'not in ArrowJam');
    tv.emit('game_started', { gameIndex: 5, gameName: 'ArrowJam' }); other.emit('game_started', { gameIndex: 5, gameName: 'ArrowJam' }); await delay(60);
    assert.equal((await offer(ada, 10)).why, 'playing', 'the TV does not take yet');
    await open(tv); await open(other);
    assert.equal((await offer(ada, 10, '1111')).why, 'join', 'another room');
    const stranger = await connect(); assert.equal((await offer(stranger, 10)).why, 'join', 'not seated');
    assert.equal((await offer(tv, 10)).why, 'join', 'the TV is not a player');
    const foreign = await seat('4321', 'Eve', { Origin: 'http://evil.example' }); assert.equal((await offer(foreign, 10)).why, 'join', 'a foreign web page'); foreign.emit('player_leave', {});
    for (const size of [0, -1, 1.5, '9', null]) assert.equal((await offer(ada, size)).why, 'empty');
    assert.equal((await offer(ada, 1000001)).why, 'large', 'said to be too large');
    bo.emit('song_taking', { open: false }); await delay(30); // only the TV decides
    await delay(2000); // the pace limit
    const ok = await offer(ada, 10); assert.ok(ok.ok); ada.emit('song_cancel', { id: ok.id });
    await delay(3000);
  });

  await t.test('the whole way: phone, server, TV, gone', async () => {
    const o = await offer(ada, body.length, '4321', '../../أغنية\u0000.mp3');
    assert.equal((await offer(ada, 10)).why, 'crowd', 'one at a time per phone');
    assert.equal((await got('song_incoming', o.id)).from, 'Ada');
    assert.equal((await fetchSong({ id: o.id, key: o.ticket })).status, 403, 'nothing to fetch yet');
    assert.equal((await send({ id: o.id, ticket: 'f'.repeat(32) }, body)).status, 403, 'wrong ticket');
    assert.equal((await send({ id: o.id, ticket: 'é'.repeat(32) }, body)).status, 403, 'same length in letters, not in bytes');
    assert.equal((await send(o, body, { Origin: 'http://evil.example' })).status, 403, 'a foreign web page');
    assert.equal((await send(o, body)).status, 204);
    const song = await got('song_ready', o.id);
    assert.equal(song.name, '.. .. أغنية.mp3'); assert.equal(song.size, body.length); assert.equal(song.tv, tv, 'only this room\'s TV');
    assert.ok(!inbox.some(x => x.tv === other), 'the other TV hears nothing');
    assert.deepEqual(files(), [o.id], 'the file is named by the server');
    assert.equal((await send(o, body)).status, 403, 'used once');
    assert.equal((await state(ada, o.id)).state, 'waiting');
    assert.equal((await state(bo, o.id)).why, 'lost', 'another phone learns nothing');
    assert.equal((await fetchSong(song, {}, o.ticket)).status, 403, 'the phone\'s ticket does not read');
    assert.equal((await fetchSong(song, {}, null)).status, 403);
    assert.equal((await fetchSong(song, { Origin: 'http://evil.example' })).status, 403);
    other.emit('song_taken', { id: o.id }); other.emit('song_result', { id: o.id, why: '' }); bo.emit('song_cancel', { id: o.id }); await delay(60);
    const read = await fetchSong(song, { Origin: `http://127.0.0.1:3000` });
    assert.equal(read.status, 200); assert.ok(read.body.equals(body)); assert.equal(read.headers['access-control-allow-origin'], 'http://127.0.0.1:3000');
    tv.emit('song_taken', { id: o.id }); await until(() => !files().length, 'deleted once the TV has it');
    assert.equal((await fetchSong(song)).status, 403);
    tv.emit('song_result', { id: o.id, why: 'there', text: '' });
    await until(async () => (await state(ada, o.id)).state === 'done', 'no result');
    assert.deepEqual(await state(ada, o.id), { state: 'done', why: 'there', text: '' });
  });

  await t.test('two-port start: the browser may ask first', async () => {
    const c = call('OPTIONS', 'a'.repeat(32), null, { Origin: 'http://127.0.0.1:3000' }); c.req.end(); const a = await c.answer;
    assert.equal(a.status, 204); assert.match(a.headers['access-control-allow-headers'], /authorization/);
    const bad = call('OPTIONS', 'a'.repeat(32), null, { Origin: 'http://evil.example' }); bad.req.end(); const b = await bad.answer;
    assert.equal(b.status, 403); assert.equal(b.headers['access-control-allow-origin'], undefined);
  });

  await t.test('more than it said, while it arrives', async () => {
    const o = await offer(ada, 1000);
    const lying = call('POST', o.id, o.ticket, { 'Transfer-Encoding': 'chunked' }); lying.req.write(Buffer.alloc(900)); await delay(60); lying.req.end(Buffer.alloc(5000));
    assert.notEqual((await lying.answer).status, 204);
    await until(async () => (await state(ada, o.id)).why === 'large', 'large'); assert.deepEqual(files(), []);
    const p = await offer(ada, 1000); assert.equal((await send(p, Buffer.alloc(2000))).status, 413, 'the length says otherwise'); assert.equal((await state(ada, p.id)).why, 'large');
    const q = await offer(ada, 1000); const short = call('POST', q.id, q.ticket, { 'Transfer-Encoding': 'chunked' }); short.req.end(Buffer.alloc(10));
    await until(async () => (await state(ada, q.id)).why === 'lost', 'less than it said'); assert.deepEqual(files(), []);
  });

  const half = async (s, size = 1000) => { const o = await offer(s, size); const c = call('POST', o.id, o.ticket, { 'Content-Length': String(size) }); c.req.write(Buffer.alloc(size / 2)); await until(() => files().includes(o.id), 'no file'); return { o, c }; };

  await t.test('too late, stalled, cancelled, phone gone', async () => {
    const late = await offer(ada, 1000); await delay(900);
    assert.equal((await send(late, Buffer.alloc(1000))).status, 403, 'the ticket runs out'); assert.equal((await state(ada, late.id)).why, 'lost');
    const stall = await half(ada);
    await until(() => !files().length, 'stalled'); assert.equal((await state(ada, stall.o.id)).why, 'lost'); stall.c.req.destroy();
    const cancel = await half(ada);
    ada.emit('song_cancel', { id: cancel.o.id }); await until(() => !files().length, 'cancelled'); assert.equal((await got('song_gone', cancel.o.id)).complete, false); cancel.c.req.destroy();
    const closed = await half(ada);
    closed.c.req.destroy(); await until(() => !files().length, 'page closed halfway'); await got('song_gone', closed.o.id);
    const dee = await seat('4321', 'Dee'), left = await half(dee);
    dee.emit('player_leave', {}); await until(() => !files().length, 'left the room'); left.c.req.destroy();
  });

  await t.test('a song waits while one is playing, and is not timed out for it', async () => {
    const o = await offer(ada, 400000); const c = call('POST', o.id, o.ticket, { 'Content-Length': '400000' }); c.req.write(Buffer.alloc(1000)); await until(() => files().length === 1, 'no file');
    await open(tv, false);
    assert.equal((await offer(bo, 10)).why, 'playing');
    c.req.end(Buffer.alloc(399000)); await delay(1100);
    assert.equal((await state(ada, o.id)).state, 'sending', 'held, not stalled');
    await open(tv); assert.equal((await c.answer).status, 204);
    ada.emit('song_cancel', { id: o.id }); await until(() => !files().length, 'cancelled while it waits for the TV');
    assert.equal((await got('song_gone', o.id)).complete, true);
  });

  await t.test('what is under way at once, and per phone', async () => {
    const a = await offer(ada, 800000); assert.equal((await offer(bo, 800000)).why, 'crowd', 'too much for the disk');
    const b = await offer(bo, 1000); assert.ok(b.ok); assert.equal((await offer(cy, 10)).why, 'crowd', 'too many at once');
    ada.emit('song_cancel', { id: a.id }); bo.emit('song_cancel', { id: b.id }); await delay(50);
    const eve = await seat('4321', 'Fay'); let answer, sent = 0;
    for (;;) { answer = await offer(eve, 10); if (!answer.ok) break; sent++; eve.emit('song_cancel', { id: answer.id }); await delay(520); if (sent > 31) break; }
    assert.equal(answer.why, 'many'); assert.equal(sent, 30);
  });

  await t.test('ArrowJam ends, the TV goes, the room closes', async () => {
    const a = await half(ada);
    tv.emit('game_ended'); await until(() => !files().length, 'game over'); assert.equal((await state(ada, a.o.id)).why, 'closed'); a.c.req.destroy();
    tv.emit('game_started', { gameIndex: 5, gameName: 'ArrowJam' }); await open(tv);
    const o = await offer(bo, 500); assert.equal((await send(o, Buffer.alloc(500))).status, 204); const song = await got('song_ready', o.id);
    tv.io.engine.close(); await until(() => !files().length, 'TV gone'); /* a reload, not a page that closes the room */ assert.equal((await fetchSong(song)).status, 403);
    await until(async () => (await state(bo, o.id)).why === 'tv', 'tv');
    assert.equal((await offer(far, 800)).why, 'join', 'a phone of another room');
    const fo = await offer(far, 800, '1111'), fc = call('POST', fo.id, fo.ticket, { 'Content-Length': '800' }); fc.req.write(Buffer.alloc(100)); await until(() => files().length === 1, 'no file');
    other.disconnect(); await until(() => !files().length, 'closed'); fc.req.destroy();
  });
});
