import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { io } from 'socket.io-client';

const delay = ms => new Promise(r => setTimeout(r, ms));
const freePort = () => new Promise(resolve => { const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
const KEY = 'h'.repeat(32), NAME = 'SpinRoyale';

/** A real server with shortened times, and sockets that remember every roulette state they got. */
async function start(t, scale, env = {}) {
  const port = await freePort(), clients = [];
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, SOCKET_PORT: String(port), ROULETTE_TIME_SCALE: String(scale), ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => { for (const s of clients) s.disconnect(); server.kill(); });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); server.once('exit', c => reject(new Error(`Server exited ${c}`))); });
  server.stdout.resume();
  const connect = async () => {
    const s = io(`http://127.0.0.1:${port}`, { transports: ['websocket'], reconnection: false });
    clients.push(s); s.states = []; s.last = null;
    s.on('roulette_state', state => { s.states.push(state); s.last = state; });
    await new Promise((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); });
    return s;
  };
  return { connect, server };
}
/** The next state (or the current one) that fits. */
const until = (s, fits, what = 'state') => new Promise((resolve, reject) => {
  if (s.last && fits(s.last)) return resolve(s.last);
  const timer = setTimeout(() => reject(new Error(`Timeout: ${what}, last ${JSON.stringify(s.last).slice(0, 300)}`)), 5000);
  const listener = state => { if (fits(state)) { clearTimeout(timer); s.off('roulette_state', listener); resolve(state); } };
  s.on('roulette_state', listener);
});
const once = (s, name) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error(`Timeout ${name}`)), 3000); s.once(name, d => { clearTimeout(timer); resolve(d); }); });
const ask = (s, event, payload) => s.timeout(3000).emitWithAck(event, payload);
let taps = 0;
const bet = (s, round, on, amount, extra = {}) => ask(s, 'roulette_bet', { roomCode: s.room, round, bet: on, amount, tap: ++taps, ...extra });

async function tvRoom(connect, code = '4242') {
  const tv = await connect(); const made = once(tv, 'room_created'); tv.emit('host_create_room', { roomCode: code, hostKey: KEY }); await made; tv.room = code;
  return tv;
}
async function phone(connect, name, code = '4242', key = name.padEnd(32, 'k')) {
  const s = await connect(); const joined = once(s, 'join_success');
  s.emit('player_join', { roomCode: code, playerName: name, playerKey: key, tabKey: 'tab-'.padEnd(32, name) });
  s.playerId = (await joined).player.id; s.room = code; s.key = key;
  return s;
}
const play = (tv, rules = false) => tv.emit('game_started', { gameIndex: 7, gameName: NAME, rules });
/** Nothing sent to a phone may tell the number before the ball lies still, and nothing to the TV before betting is over. */
function noSpoilers(tv, phones) {
  for (const p of phones) for (const s of p.states) {
    assert.equal(s.role, 'phone'); assert.equal(s.players, undefined);
    if (!['result', 'finished'].includes(s.phase)) { assert.equal(s.number, null, `phone in ${s.phase}`); assert.equal(s.me?.won ?? 0, 0); }
  }
  for (const s of tv.states) { assert.equal(s.role, 'tv'); assert.equal(s.number === null, s.phase === 'bets', `TV in ${s.phase}`); }
}

test('eight phones play all eight rounds; the number stays secret, places are offered once', async t => {
  const { connect } = await start(t, 0.02), tv = await tvRoom(connect), phones = [];
  for (let i = 0; i < 8; i++) phones.push(await phone(connect, `p${i}`));
  play(tv);
  for (let round = 1; round <= 8; round++) {
    const open = await until(tv, s => s.round === round && s.phase === 'bets', `round ${round}`);
    assert.equal(open.players.length, 8); assert.equal(open.number, null);
    assert.equal(open.chaos, round === 8 ? 'lastspin' : round === 3 || round === 6 ? 'golden' : null);
    assert.equal(open.gold.length, open.chaos === 'golden' ? 3 : 0);
    await Promise.all(phones.map(async (p, i) => {
      const me = (await until(p, s => s.round === round && s.phase === 'bets')).me;
      const answer = await bet(p, round, ['red', 'odd', 'col2', 'n17-20', 'n0-1-2-3', 'n4-5-6', 'n31-32-33-34-35-36', 'n7'][i], Math.max(1, me.mustStake || Math.min(5, me.chips)));
      assert.deepEqual(answer, { ok: true });
      assert.deepEqual(await ask(p, 'roulette_done', { roomCode: p.room, round }), { ok: true });
    }));
    const result = await until(tv, s => s.round === round && (s.phase === 'result' || s.phase === 'finished'), `result ${round}`);
    assert.ok(Number.isInteger(result.number) && result.number >= 0 && result.number <= 36);
    assert.equal(result.history[0], result.number);
  }
  const end = await until(tv, s => s.phase === 'finished');
  assert.equal(end.final.report, true); assert.equal(end.final.places.length, 8);
  for (const p of phones) {
    const mine = await until(p, s => s.phase === 'finished'), row = end.players.find(x => x.id === p.playerId);
    assert.deepEqual([mine.me.total, mine.me.place, mine.of], [row.total, row.place, 8]);
  }
  noSpoilers(tv, phones);
  tv.emit('roulette_scored', { gameId: 'wrong' }); phones[0].emit('roulette_scored', { gameId: end.gameId });
  await delay(50); assert.equal(tv.last.final.report, true);
  tv.emit('roulette_scored', { gameId: end.gameId });
  assert.equal((await until(tv, s => s.final?.report === false)).gameId, end.gameId);
  // Once more: a new game with fresh chips. Then back to the shelf: nothing more is sent.
  play(tv);
  const again = await until(tv, s => s.gameId !== end.gameId);
  assert.deepEqual([again.round, again.phase, again.players[0].chips], [1, 'bets', 100]);
  const over = once(phones[0], 'game_ended'); tv.emit('game_ended', { roomCode: tv.room }); await over;
  const count = tv.states.length; await delay(900); assert.equal(tv.states.length, count);
});

test('only your own well-formed bets count; junk and floods are turned away and the server stays up', async t => {
  const { connect, server } = await start(t, 0.999), tv = await tvRoom(connect), ann = await phone(connect, 'ann'), bob = await phone(connect, 'bob');
  assert.deepEqual(await bet(ann, 1, 'red', 5), { ok: false, error: 'game' });
  play(tv); await until(ann, s => s.phase === 'bets'); await until(bob, s => s.phase === 'bets');
  // Naming somebody else changes nothing: it is the connection that counts.
  assert.deepEqual(await bet(ann, 1, 'red', 10, { playerId: bob.playerId, id: bob.playerId }), { ok: true });
  const seen = await until(tv, s => s.players.some(p => p.staked));
  assert.deepEqual(seen.players.map(p => [p.name, p.staked, p.chips]), [['ann', 10, 90], ['bob', 0, 100]]);
  assert.deepEqual(await ask(bob, 'roulette_undo', { roomCode: bob.room, round: 1, tap: 1 }), { ok: false, error: 'nothing' });
  // Somebody outside, a phone of another room, and the TV itself.
  const stranger = await connect(); stranger.room = tv.room;
  assert.deepEqual(await bet(stranger, 1, 'red', 5), { ok: false, error: 'player' });
  const otherTv = await tvRoom(connect, '5555'), other = await phone(connect, 'eve', otherTv.room);
  assert.deepEqual(await bet(other, 1, 'red', 5, { roomCode: tv.room }), { ok: false, error: 'player' });
  assert.deepEqual(await bet(tv, 1, 'red', 5), { ok: false, error: 'player' });
  assert.equal(other.states.length, 0);
  await delay(600);
  for (const [extra, error] of [[{ amount: -5 }, 'amount'], [{ amount: '5' }, 'amount'], [{ amount: 1e12 }, 'chips'], [{ bet: 'n99' }, 'bet'], [{ round: '1' }, 'bad'], [{ round: 7 }, 'round'], [{ roomCode: 4242 }, 'bad']]) {
    assert.deepEqual(await bet(bob, 1, 'red', 5, extra), { ok: false, error }, JSON.stringify(extra));
  }
  for (const event of ['roulette_bet', 'roulette_undo', 'roulette_again', 'roulette_done', 'roulette_sync', 'roulette_scored']) {
    for (const junk of [undefined, null, 'x', 7, [], {}, { roomCode: {}, round: {} }, { roomCode: ann.room, round: 1, bet: { toString: 1 }, amount: [], tap: {} }]) bob.emit(event, junk);
    bob.emit(event);
  }
  const answers = await Promise.all(Array.from({ length: 40 }, () => bet(ann, 1, 'low', 1)));
  assert.ok(answers.some(a => a.error === 'rate')); assert.ok(answers.filter(a => a.ok).length <= 14);
  await delay(1600);
  assert.deepEqual(await bet(ann, 1, 'low', 1), { ok: true });
  assert.equal(server.exitCode, null);
  assert.equal(tv.last.players.find(p => p.name === 'bob').chips, 100);
});

test('rules card, pause, a lost phone, a reloaded TV and an empty room: the clock stops and one number is drawn', async t => {
  const { connect } = await start(t, 0.05), tv = await tvRoom(connect), ann = await phone(connect, 'ann');
  let bob = await phone(connect, 'bob');
  play(tv, true);
  const card = await until(tv, s => s.paused === 'rules');
  assert.equal(card.msLeft, card.msTotal);
  assert.deepEqual(await bet(ann, 1, 'red', 5), { ok: false, error: 'paused' });
  tv.emit('rules_done', {}); await until(tv, s => s.paused === null);
  assert.deepEqual(await bet(ann, 1, 'red', 20), { ok: true });

  const command = action => ann.emit('remote_command', { roomCode: ann.room, action });
  command('menu'); const held = await until(ann, s => s.paused === 'menu');
  await delay(1500); assert.deepEqual([ann.last.phase, ann.last.msLeft], ['bets', held.msLeft]);
  assert.deepEqual(await bet(bob, 1, 'red', 5), { ok: false, error: 'paused' });

  // The TV reloads while paused: the game is still there, and still paused.
  const reload = async from => {
    from.io.engine.close();
    const next = await connect(), made = once(next, 'room_created'), states = once(next, 'session_state');
    next.emit('host_create_room', { roomCode: from.room, hostKey: KEY }); await made; next.room = from.room;
    const session = await states;
    assert.deepEqual([session.gameName, session.interrupted], [NAME, '']);
    return next;
  };
  const tv2 = await reload(tv);
  const back = await until(tv2, s => s.paused === 'menu');
  assert.deepEqual([back.gameId, back.players.find(p => p.name === 'ann').staked], [card.gameId, 20]);
  command('select'); await until(ann, s => s.paused === null);

  // A phone drops and comes back: same chips, same bets. An open page can also just ask.
  assert.deepEqual(await bet(bob, 1, 'black', 30), { ok: true });
  bob.io.engine.close();
  await until(tv2, s => s.players.some(p => p.name === 'bob' && !p.here));
  bob = await phone(connect, 'bob', tv.room, bob.key);
  const mine = await until(bob, s => s.me !== null);
  assert.deepEqual([mine.gameId, mine.me.chips, mine.me.staked], [card.gameId, 70, 30]);
  const before = bob.states.length; bob.emit('roulette_sync', { roomCode: bob.room }); await delay(80); assert.ok(bob.states.length > before);

  // A reload during the spin: the same number, not a second one.
  const spinning = await until(tv2, s => s.phase === 'spin');
  const tv3 = await reload(tv2);
  const resumed = await until(tv3, s => s.paused === null);
  assert.deepEqual([resumed.number, resumed.gameId, resumed.round], [spinning.number, card.gameId, 1]);
  assert.ok(resumed.msLeft <= spinning.msLeft);
  const result = await until(tv3, s => s.phase === 'result');
  assert.equal(result.number, spinning.number);
  assert.equal(new Set([...tv2.states, ...tv3.states].filter(s => s.round === 1 && s.number !== null).map(s => s.number)).size, 1);

  // Everybody goes: the clock waits for somebody.
  ann.emit('player_leave', {}); bob.emit('player_leave', {});
  const empty = await until(tv3, s => s.paused === 'empty');
  await delay(700); assert.equal(tv3.last.msLeft, empty.msLeft);
  const carl = await phone(connect, 'carl');
  await until(carl, s => s.paused === null);
  noSpoilers({ states: [...tv.states, ...tv2.states, ...tv3.states] }, [ann, bob, carl]);
});

test('a TV that never comes back closes the room and its game; another game still ends on a reload', async t => {
  const { connect, server } = await start(t, 0.02, { HOST_HOLD_MS: '150' }), tv = await tvRoom(connect), ann = await phone(connect, 'ann');
  play(tv); await until(ann, s => s.phase === 'bets');
  const closed = once(ann, 'room_closed'); tv.io.engine.close(); await closed;
  const count = ann.states.length; await delay(900); assert.equal(ann.states.length, count); assert.equal(server.exitCode, null);
  const two = await tvRoom(connect, '6666'), bea = await phone(connect, 'bea', '6666');
  // Choosing another game ends roulette; that one stops when the TV reloads, as before.
  play(two); await until(bea, s => s.phase === 'bets');
  const other = once(bea, 'game_started'); two.emit('game_started', { gameIndex: 1, gameName: 'DashZone' }); await other;
  const sent = bea.states.length;
  const lost = new Promise(resolve => bea.on('session_state', s => { if (s.interrupted) resolve(s.interrupted); }));
  two.io.engine.close(); assert.equal(await lost, 'DashZone');
  assert.equal(bea.states.length, sent);
});

test('tokens: what the TV says people have is checked, and nobody else can say it', async t => {
  const { connect } = await start(t, 0.02), tv = await tvRoom(connect), [a, b] = [await phone(connect, 'A'), await phone(connect, 'B')], go = chips => tv.emit('game_started', { gameIndex: 11, gameName: NAME, chips });
  for (const bad of [null, 5, 'x', [5], { [a.playerId]: -1 }, { [a.playerId]: 1.5 }, { [a.playerId]: '9' }, { [a.playerId]: null }, { [a.playerId]: 50001 }, { stranger: 'x' }, Object.fromEntries(Array.from({ length: 33 }, (_, i) => [`p${i}`, 1]))]) go(bad);
  a.emit('game_started', { gameIndex: 11, gameName: NAME, chips: { [a.playerId]: 40000 } }); await delay(100); assert.deepEqual([tv.states.length, a.states.length], [0, 0], 'none of that starts a game');
  go({ [a.playerId]: 25, left: 10 }); const s = await until(tv, s => s.phase === 'bets'); assert.equal(s.tokens, true); assert.deepEqual(s.players.map(p => [p.name, p.playing, p.chips, p.total]), [['A', true, 25, 25], ['B', false, 0, 0]]);
  const late = { gameId: s.gameId, playerId: b.playerId, chips: 8 }; a.emit('roulette_seat', late); b.emit('roulette_seat', { ...late, chips: 40000 }); for (const bad of [{ gameId: 'x' }, { playerId: 'x' }, { chips: -1 }, { chips: 1.5 }, { chips: '9' }, { chips: 50001 }]) tv.emit('roulette_seat', { ...late, ...bad }); tv.emit('roulette_seat', null);
  assert.equal((await bet(b, 1, 'red', 1)).error, 'phase', 'none of that gives B a seat'); tv.emit('roulette_seat', { ...late, from: 7 }); assert.equal((await until(b, s => s.me?.playing)).me.chips, 8);
  assert.equal((await bet(b, 1, 'n0', 8)).ok, true); assert.equal((await bet(a, 1, 'red', 26)).error, 'chips');
  assert.equal((await bet(a, 1, 'n0', 25)).ok, true); const end = await until(tv, s => s.phase === 'result' || s.phase === 'finished'); assert.equal(end.players[0].total, end.number === 0 ? 900 : 0);
  if (end.number !== 0) assert.equal((await until(tv, s => s.phase === 'finished')).round, 1, 'nobody has anything left');
  tv.last = null; play(tv); const usual = await until(tv, s => s.phase === 'bets'); assert.equal(usual.tokens, false); assert.deepEqual(usual.players.map(p => p.chips), [100, 100]);
});
