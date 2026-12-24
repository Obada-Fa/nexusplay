import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io } from 'socket.io-client';
import { bundleServer } from '../scripts/kit-bundle.mjs';
import { keepAwake } from '../src/lib/awake.ts';

const PORT = 3141, PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36';
const once = (s, name) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`Timeout ${name}`)), 3000); s.once(name, d => { clearTimeout(t); resolve(d); }); });
// Not fetch(): that tidies up "/../" before it sends anything.
const get = (path, headers = {}, method = 'GET') => new Promise((resolve, reject) => request({ host: '127.0.0.1', port: PORT, path, method, headers }, res => {
  let body = ''; res.on('data', d => body += d); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
}).on('error', reject).end());

test('the kit: one bundled file serves pages, rooms and answers on one port, without node_modules', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'nexus-kit-')), www = join(dir, 'www'), all = [];
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(www, '_next', 'static'), { recursive: true });
  for (const page of ['index', 'host', 'join', '404']) writeFileSync(join(www, `${page}.html`), `page ${page}`);
  writeFileSync(join(www, '_next', 'static', 'a.js'), 'script'); writeFileSync(join(dir, 'secret.txt'), 'SECRET'); symlinkSync(join(dir, 'secret.txt'), join(www, 'link.txt'));
  await bundleServer(join(dir, 'server.js'));
  const server = spawn(process.execPath, ['server.js'], { cwd: dir, env: { PATH: process.env.PATH, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => { for (const s of all) s.disconnect(); server.kill(); });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('exit', () => reject(new Error('kit stopped'))); });
  const connect = async () => { const s = io(`http://127.0.0.1:${PORT}`, { reconnection: false }); all.push(s); await once(s, 'connect'); return s; };
  const health = async () => JSON.parse((await get('/health')).body);

  await t.test('pages, headers and /api', async () => {
    assert.deepEqual(await health(), { ok: true, status: 'ok', rooms: 0, playing: false });
    const host = await get('/host');
    assert.equal(host.body, 'page host'); assert.match(host.headers['content-type'], /^text\/html/); assert.equal(host.headers['access-control-allow-origin'], '*');
    assert.equal((await get('/host', { 'If-None-Match': host.headers.etag })).status, 304);
    assert.match((await get('/_next/static/a.js')).headers['cache-control'], /immutable/);
    assert.equal((await get('/host', {}, 'HEAD')).body, ''); assert.equal((await get('/host', {}, 'POST')).status, 405);
    const ip = JSON.parse((await get('/api/local-ip')).body); assert.equal(ip.fixed, null); assert.ok(Array.isArray(ip.all));
    assert.deepEqual(Object.keys(JSON.parse((await get('/api/tower')).body)), ['port', 'state']);
  });
  await t.test('nothing outside www, however it is asked for', async () => {
    for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/_next/../../secret.txt', '/_next/..%2f..%2fsecret.txt', '/..\\secret.txt', '/..%5csecret.txt', '//secret.txt',
      '/link.txt', '/server.js', '/../server.js', `/${dir}/secret.txt`, '/secret.txt%00.html', '/socket.io/socket.io.js']) {
      const answer = await get(path); assert.ok(answer.status >= 400, `${path}: ${answer.status}`); assert.doesNotMatch(answer.body, /SECRET|createServer/, path);
    }
    assert.equal((await get('/%')).status, 400); assert.equal((await health()).ok, true);
  });
  await t.test('phones go to the controller, with the code of the room on this TV', async () => {
    const to = async (path, headers = { 'User-Agent': PHONE }) => { const r = await get(path, headers); return r.status === 307 ? r.headers.location : r.status; };
    assert.equal(await to('/'), '/join'); assert.equal(await to('/host?code=1111'), '/join?code=1111'); assert.equal(await to('/', { 'Sec-CH-UA-Mobile': '?1' }), '/join');
    assert.equal(await to('/host?as=host'), 200); assert.equal(await to('/join'), 200); assert.equal(await to('/host', { 'User-Agent': 'X11; Linux x86_64' }), 200);
    const tv = await connect(); tv.emit('host_create_room', { roomCode: '4711', hostKey: 'h'.repeat(20) }); await once(tv, 'room_created');
    assert.equal(await to('/'), '/join?code=4711'); assert.equal(await to('/?code=1111'), '/join?code=1111');
    const phone = await connect(); phone.emit('player_join', { roomCode: '4711', playerName: 'Ann', playerKey: 'a'.repeat(20), tabKey: 'b'.repeat(20) });
    assert.equal((await once(phone, 'join_success')).player.name, 'Ann');
    tv.emit('game_started', { gameIndex: 1, gameName: 'DashZone' }); await once(phone, 'game_started');
    assert.equal((await health()).playing, true);
    tv.emit('game_ended', { roomCode: '4711' }); await once(phone, 'session_state');
    assert.equal((await health()).playing, false);
  });
});

test('the screen is kept awake, asked for again after the page was hidden, and silently not without the feature', async () => {
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' }), locks = [], turn = async state => { doc.visibilityState = state; doc.dispatchEvent(new Event('visibilitychange')); await new Promise(setImmediate); };
  const wakeLock = { request: async () => { const lock = Object.assign(new EventTarget(), { released: false, release: async () => { lock.released = true; lock.dispatchEvent(new Event('release')); } }); locks.push(lock); return lock; } };
  const stop = keepAwake(doc, { wakeLock }); await new Promise(setImmediate); assert.equal(locks.length, 1);
  await turn('visible'); assert.equal(locks.length, 1);
  await locks[0].release(); await turn('hidden'); assert.equal(locks.length, 1);
  await turn('visible'); assert.equal(locks.length, 2);
  stop(); assert.equal(locks[1].released, true); await turn('visible'); assert.equal(locks.length, 2);
  const early = keepAwake(doc, { wakeLock }); early(); await new Promise(setImmediate); assert.equal(locks[2].released, true);
  keepAwake(doc, {})(); keepAwake(doc, { wakeLock: { request: async () => { throw new Error('no'); } } })(); await new Promise(setImmediate);
});
