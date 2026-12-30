// Token Night over the game server: who may say what, and what each phone gets to see.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { io } from 'socket.io-client';
import { NIGHT } from '../src/lib/night.ts';
import { cleanNight, MOST_OWN, phoneNight } from '../src/lib/night-server.js';
const delay = ms => new Promise(r => setTimeout(r, ms)), K = n => String(n).repeat(20), roomCode = '6543', hostKey = K(8);
const once = (s, name, good = () => true) => new Promise((resolve, reject) => { const t = setTimeout(() => { s.off(name, f); reject(new Error(`Timeout ${name}`)); }, 3000), f = d => { if (good(d)) { clearTimeout(t); s.off(name, f); resolve(d); } }; s.on(name, f); });
const quiet = async (s, name, act) => { let n = 0; const f = () => n++; s.on(name, f); act(); await delay(120); s.off(name, f); assert.equal(n, 0, name); };
const person = (id, more = {}) => ({ id, balance: 50, place: 0, may: [], bet: null, buy: null, change: null, ...more });
const state = (people, more = {}) => ({ mode: 'tokens', phase: 'bets', round: 5, game: 'PongArena', msLeft: 20000, pays: 2, people, ...more });
/** Test files run at the same time, so a fixed port can be taken by another one. */
const freePort = () => new Promise(resolve => { const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
async function withRoom(run) {
  const port = await freePort(), server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] }), all = [];
  try {
    await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('exit', () => reject(new Error(`port ${port} in use?`))); });
    const connect = async () => { const s = io(`http://localhost:${port}`, { transports: ['websocket'], reconnection: false }); all.push(s); s.log = []; s.onAny((...a) => s.log.push(a)); await once(s, 'connect'); return s; };
    const host = async () => { const s = await connect(), done = once(s, 'room_created'); s.emit('host_create_room', { roomCode, hostKey }); await done; return s; };
    const join = async n => { const s = await connect(), done = once(s, 'join_success'), told = once(s, 'night_state'); s.emit('player_join', { roomCode, playerName: `P${n}`, playerKey: K(n), tabKey: K(n) }); const { player } = await done; s.first = await told; return [s, player.id]; };
    await run({ connect, host, join });
  } finally { for (const s of all) s.disconnect(); server.kill(); }
}

test('what the TV says is built anew and cut to size', () => {
  const known = id => id === 'a' || id === 'b', clean = (more, people = [person('a')]) => cleanNight(state(people, more), known);
  assert.equal(MOST_OWN, NIGHT.own); assert.deepEqual(clean({ secret: 1 }), state([person('a')])); assert.equal(clean({ game: 'x'.repeat(99) }).game.length, 20);
  for (const bad of [{ mode: 'x' }, { phase: 'x' }, { round: -1 }, { round: '5' }, { pays: 9 }, { msLeft: NaN }, { msLeft: 1e9 }, { game: 7 }, { people: null }]) assert.equal(clean(bad), null, JSON.stringify(bad));
  for (const bad of [null, person('stranger'), person('a', { balance: -1 }), person('a', { balance: 1.5 }), person('a', { may: 'b' })]) assert.equal(clean({}, [bad]), null, JSON.stringify(bad));
  const [one] = clean({}, [person('a', { may: ['b', 'stranger', 7], bet: { on: 'stranger', own: 1, done: true }, change: { earned: 15, place: 1, bet: { name: 'N'.repeat(50), own: 5, net: -5, outcome: 'lost', x: 1 } } })]).people;
  assert.deepEqual(one.may, ['b']); assert.equal(one.bet, null); assert.deepEqual(one.change, { earned: 15, place: 1, bet: { name: 'N'.repeat(16), own: 5, net: -5, outcome: 'lost' }, chips: null });
  for (const p of [null, 5, 'x', [], {}]) assert.equal(cleanNight(p, known), null);
  const seen = phoneNight(clean({}, [person('a', { bet: { on: 'b', own: 2, done: true } }), person('b', { balance: 7 })]), 'b', 5000); assert.deepEqual(seen, { mode: 'tokens', phase: 'bets', round: 5, game: 'PongArena', msLeft: 15000, pays: 2, balance: 7, place: 0, may: [], bet: null, buy: null, change: null });
  assert.equal(phoneNight(null, 'a').mode, null); assert.equal(phoneNight(clean({}), 'late', 99999).msLeft, 0);
});

test('only the main remote chooses and goes on, only players bet, and nobody sees the bets of others', () => withRoom(async ({ connect, host, join }) => {
  const tv = await host(), [a, ida] = await join(1), [b, idb] = await join(2), stranger = await connect(); assert.equal(a.first.phase, '');
  let wait = once(tv, 'night_choose'); a.emit('night_choose', { roomCode, mode: 'tokens' }); assert.deepEqual(await wait, { mode: 'tokens' }); wait = once(tv, 'night_skip'); a.emit('night_skip', { roomCode }); await wait;
  await quiet(tv, 'night_choose', () => { b.emit('night_choose', { roomCode, mode: 'tokens' }); stranger.emit('night_choose', { roomCode, mode: 'tokens' }); a.emit('night_choose', { roomCode, mode: 'gold' }); a.emit('night_choose', null); a.emit('night_choose', { roomCode: '1111', mode: 'tokens' }); });
  await quiet(tv, 'night_skip', () => { b.emit('night_skip', { roomCode }); stranger.emit('night_skip', { roomCode }); });
  const bet = { roomCode, round: 5, on: ida, own: 3, done: false }; await quiet(tv, 'player_night_bet', () => b.emit('night_bet', bet)); // nothing to bet on yet
  await quiet(a, 'night_state', () => { b.emit('host_night', state([])); stranger.emit('host_night', state([])); tv.emit('host_night', { junk: 1 }); tv.emit('host_night', null); });
  wait = once(b, 'night_state'); tv.emit('host_night', state([person(ida, { balance: 61, bet: { on: ida, own: 4, done: true } }), person(idb, { may: [ida] })]));
  const got = await wait; assert.deepEqual([got.balance, got.may, got.bet], [50, [ida], null]); assert.ok(!JSON.stringify(b.log.filter(([n]) => n === 'night_state')).includes('61')); assert.equal(a.log.filter(([n]) => n === 'night_state').at(-1)[1].bet.own, 4);
  wait = once(tv, 'player_night_bet'); b.emit('night_bet', { ...bet, playerId: ida, extra: 1 }); assert.deepEqual(await wait, { playerId: idb, round: 5, on: ida, own: 3, done: false }, 'the player comes from the connection');
  wait = once(tv, 'player_night_bet'); b.emit('night_bet', { ...bet, on: null, own: 0, done: true }); await wait;
  await quiet(tv, 'player_night_bet', () => { stranger.emit('night_bet', bet); tv.emit('night_bet', bet); for (const bad of [{ round: 4 }, { on: 'nobody' }, { on: 7 }, { own: 6 }, { own: -1 }, { own: 1.5 }, { own: '3' }, { done: 1 }, { roomCode: '1111' }]) b.emit('night_bet', { ...bet, ...bad }); b.emit('night_bet', null); });
  let through = 0; tv.on('player_night_bet', () => through++); for (let i = 0; i < 60; i++) b.emit('night_bet', bet); await delay(150); assert.ok(through >= 5 && through <= 14, `${through} of 60 taps`);
  wait = once(a, 'night_state', s => s.phase === 'reveal'); tv.emit('host_night', state([], { phase: 'reveal' })); await wait; await delay(1100); through = 0; b.emit('night_bet', bet); await delay(80); assert.equal(through, 0, 'closed');
}));

test('a phone that comes back sees where the night is, with the time that is left; after a result no game input gets through; a TV that goes away takes the bets with it', () => withRoom(async ({ host, join }) => {
  const tv = await host(), [a, ida] = await join(1), [b, idb] = await join(2);
  let wait = once(b, 'night_state'); tv.emit('host_night', state([person(ida), person(idb, { bet: { on: ida, own: 2, done: true }, may: [ida] })])); await wait;
  b.io.engine.close(); await delay(200); const [b2, again] = await join(2); assert.equal(again, idb); assert.deepEqual([b2.first.phase, b2.first.bet, b2.first.may], ['bets', { on: ida, own: 2, done: true }, [ida]]); assert.ok(b2.first.msLeft < 19850 && b2.first.msLeft > 17000, String(b2.first.msLeft));
  wait = once(a, 'game_started'); tv.emit('game_started', { gameIndex: 1, gameName: 'DashZone' }); await wait; await quiet(tv, 'night_choose', () => a.emit('night_choose', { roomCode, mode: 'points' }));
  wait = once(tv, 'player_respawn_request'); a.emit('respawn_request', { roomCode }); await wait;
  wait = once(a, 'night_state'); tv.emit('host_night', state([], { phase: 'over' })); await wait; await quiet(tv, 'player_respawn_request', () => a.emit('respawn_request', { roomCode })); await quiet(tv, 'player_dash_jump', () => a.emit('dash_jump', { roomCode }));
  wait = once(a, 'night_state', s => s.mode === null && s.phase === ''); tv.io.engine.close(); await wait; const back = await host(); wait = once(a, 'night_state'); back.emit('host_night', state([person(ida)], { phase: '' })); assert.equal((await wait).balance, 50);
}));

test('roulette with tokens: only players of the room take something, in the right phase and round, and nobody sees what the others take', () => withRoom(async ({ connect, host, join }) => {
  const known = id => id === 'a', clean = more => cleanNight(state([person('a', more)], { phase: 'buyin' }), known).people[0];
  assert.deepEqual(clean({ buy: { chips: 25, done: true, x: 1 } }).buy, { chips: 25, done: true }); for (const buy of [{ chips: -1, done: true }, { chips: 1.5, done: true }, { chips: 50001, done: true }, { chips: '5', done: true }, { chips: 5 }, 7]) assert.equal(clean({ buy }).buy, null, JSON.stringify(buy));
  assert.deepEqual(clean({ change: { earned: -25, place: 2, bet: null, chips: { in: 25, out: 0, x: 1 } } }).change, { earned: -25, place: 2, bet: null, chips: { in: 25, out: 0 } }); assert.equal(clean({ change: { earned: 5, place: 1, bet: null, chips: { in: -1, out: 4 } } }).change.chips, null);
  const tv = await host(), [a, ida] = await join(1), [b, idb] = await join(2), stranger = await connect(), buy = { roomCode, round: 5, chips: 20, done: true };
  let wait = once(b, 'night_state'); tv.emit('host_night', state([person(ida, { buy: { chips: 13, done: true } }), person(idb)], { phase: 'buyin' })); const got = await wait; assert.equal(got.phase, 'buyin'); assert.equal(got.buy, null); assert.ok(!JSON.stringify(got).includes('13'));
  assert.deepEqual(a.log.filter(([n]) => n === 'night_state').at(-1)[1].buy, { chips: 13, done: true });
  wait = once(tv, 'player_night_buy'); b.emit('night_buy', { ...buy, playerId: ida, extra: 1 }); assert.deepEqual(await wait, { playerId: idb, round: 5, chips: 20, done: true }, 'the player comes from the connection');
  await quiet(tv, 'player_night_buy', () => { stranger.emit('night_buy', buy); tv.emit('night_buy', buy); for (const bad of [{ round: 4 }, { chips: -1 }, { chips: 2.5 }, { chips: '3' }, { chips: 1e9 }, { chips: null }, { done: 1 }, { roomCode: '1111' }]) b.emit('night_buy', { ...buy, ...bad }); b.emit('night_buy', null); });
  await quiet(tv, 'player_night_bet', () => b.emit('night_bet', { roomCode, round: 5, on: null, own: 0, done: true }));
  wait = once(b, 'night_state', s => s.phase === 'reveal'); tv.emit('host_night', state([], { phase: 'reveal' })); await wait; await quiet(tv, 'player_night_buy', () => b.emit('night_buy', buy));
}));
