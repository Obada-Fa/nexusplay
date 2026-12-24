import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
const delay = ms => new Promise(r => setTimeout(r, ms));
const once = (s, name, predicate = () => true) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => { s.off(name, listener); reject(new Error(`Timeout ${name}`)); }, 3000);
  const listener = data => { if (predicate(data)) { clearTimeout(timer); s.off(name, listener); resolve(data); } };
  s.on(name, listener);
});
const K = n => String(n).repeat(20), roomCode = '5678', hostKey = K(7);
async function withServer(port, env, run) {
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: String(port), ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  const clients = [];
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); server.once('exit', () => reject(new Error(`server.js stopped; is port ${port} in use?`))); });
    const connect = async () => {
      const s = io(`http://localhost:${port}`, { transports: ['websocket'], reconnection: false }); clients.push(s);
      s.log = []; s.onAny((...args) => s.log.push(args)); await once(s, 'connect'); return s;
    };
    const host = async (extra = {}) => { const s = await connect(); const done = once(s, 'room_created'); s.emit('host_create_room', { roomCode, hostKey, ...extra }); await done; return s; };
    const join = async (n, extra = {}) => { const s = await connect(); const done = once(s, 'join_success'); s.emit('player_join', { roomCode, playerName: `P${n}`, playerKey: K(n), tabKey: K(n), ...extra }); return [s, (await done).player]; };
    // What a reload, a crash or lost Wi-Fi looks like: the transport dies without a goodbye.
    const drop = s => s.io.engine.close();
    await run({ connect, host, join, drop });
  } finally { for (const s of clients) s.disconnect(); server.kill(); }
}
const refused = async (s, payload) => { const done = once(s, 'room_closed'); s.emit('host_create_room', payload); await done; };

test('the shared screen drops and returns: same room, same seats, menu instead of the match, key stays secret', () => withServer(3110, { SEAT_HOLD_MS: '300', HOST_HOLD_MS: '3000' }, async ({ connect, host, join, drop }) => {
  const h1 = await host();
  const [a, pa] = await join(1), [b, pb] = await join(2), [c] = await join(3);
  let event = once(b, 'session_state', s => s.gameName === 'PongArena'); h1.emit('game_started', { gameIndex: 2, gameName: 'PongArena' }); await event;
  event = once(a, 'session_state', s => s.hostAway); drop(h1);
  const away = await event; assert.equal(away.gameName, ''); assert.equal(away.interrupted, 'PongArena'); assert.equal(away.paused, false);
  // Held: a phone drops for longer than its own seat hold, another leaves, a new one joins, buttons do nothing.
  event = once(b, 'session_state', s => !s.players.find(p => p.id === pa.id).here); drop(a); await event;
  event = once(b, 'session_state', s => s.players.length === 2); c.emit('player_leave', {}); await event;
  const [d, pd] = await join(4); b.emit('gallery_select', { roomCode }); await delay(450);
  // Nobody else gets the room: not a wrong key, no key, a phone, or a guess with `reclaim`.
  await refused(await connect(), { roomCode, hostKey: K(9) }); await refused(await connect(), { roomCode }); await refused(await connect(), { roomCode, hostKey: K(9), reclaim: true });
  b.emit('host_create_room', { roomCode, hostKey }); await delay(50); assert.ok(!b.log.some(([name]) => name === 'room_created'));
  // The same screen does, even as a new tab, with everyone still seated.
  const back = once(b, 'session_state', s => !s.hostAway); const h2 = await host({ reclaim: true }); await back; await delay(50);
  const seen = name => h2.log.filter(([n]) => n === name).map(([, x]) => x);
  assert.deepEqual(seen('player_joined').map(x => x.player.id), [pa.id, pb.id, pd.id]); assert.deepEqual(seen('player_away'), [{ playerId: pa.id }]); assert.deepEqual(seen('gallery_select'), []);
  event = once(h2, 'player_back'); const [a2, again] = await join(1, { resume: true }); await event; assert.deepEqual(again, pa);
  event = once(h2, 'gallery_select'); a2.emit('gallery_select', { roomCode }); assert.equal((await event).playerId, pa.id);
  event = once(d, 'session_state', s => s.gameName === 'DashZone'); h2.emit('game_started', { gameIndex: 1, gameName: 'DashZone' }); assert.equal((await event).interrupted, '');
  // Its hold runs normally again once the screen is there.
  event = once(h2, 'player_left', e => e.playerId === pd.id); drop(d); await event;
  // Longer than HOST_HOLD_MS after the drop: the old deadline is gone.
  await delay(2300); assert.ok(!b.log.some(([name]) => name === 'room_closed'));
  for (const s of [a, a2, b, c, d, h2]) assert.ok(!JSON.stringify(s.log).includes(hostKey));
}));

test('a second tab takes the room over once, a new tab does not, and closing for good frees the phones', () => withServer(3111, { HOST_HOLD_MS: '300' }, async ({ connect, host, join, drop }) => {
  const h1 = await host(); const [a] = await join(1);
  await refused(await connect(), { roomCode, hostKey, reclaim: true });
  const moved = once(h1, 'host_moved'), gone = once(h1, 'disconnect'); const h2 = await host(); await moved; assert.equal(await gone, 'io server disconnect');
  let event = once(h2, 'gallery_select'); a.emit('gallery_select', { roomCode }); await event;
  // Never returns: the phones are told, the code is free, and the phone can join again on the same connection.
  event = once(a, 'room_closed'); drop(h2); assert.match((await event).message, /didn't come back/);
  const late = await connect(); event = once(late, 'join_error'); late.emit('player_join', { roomCode, playerKey: K(1), tabKey: K(1), resume: true }); assert.equal((await event).gone, true);
  await refused(await connect(), { roomCode, hostKey, reclaim: true });
  const h3 = await host({ interrupted: 'PongArena' }); event = once(a, 'session_state'); a.emit('player_join', { roomCode, playerName: 'P1' }); assert.equal((await event).interrupted, 'PongArena');
  // Leaving the page on purpose closes the room at once.
  event = once(a, 'room_closed'); h3.disconnect(); assert.match((await event).message, /closed the room/);
}));

test('the main remote can be handed over, only by its holder and only to a connected phone', () => withServer(3112, {}, async ({ host, join, drop }) => {
  const h = await host(); const [a, pa] = await join(1), [b, pb] = await join(2), [c, pc] = await join(3);
  const give = (s, playerId) => s.emit('remote_give', { roomCode, playerId });
  const holder = id => once(h, 'session_state', s => s.controllerId === id);
  give(b, pb.id); give(a, 'nobody'); give(a, 7); await delay(60); assert.equal(h.log.filter(([n]) => n === 'session_state').at(-1)[1].controllerId, pa.id);
  let event = holder(pb.id); give(a, pb.id); await event;
  let picks = 0; h.on('gallery_select', () => picks++); a.emit('gallery_select', { roomCode }); await delay(60); assert.equal(picks, 0);
  // The new holder keeps it like the first player did: away for a moment, then back.
  event = holder(pa.id); drop(b); await event; give(a, pb.id); await delay(60);
  event = holder(pb.id); const [b2] = await join(2, { resume: true }); await event;
  event = holder(pc.id); give(b2, pc.id); await event;
  event = holder(pa.id); c.emit('player_leave', {}); await event;
}));
