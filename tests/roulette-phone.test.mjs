import test from 'node:test';
import assert from 'node:assert/strict';
import { PhoneTable, SLOW_MS, BUZZ, betName, chipFor, outcome, pays, secondsOf, words } from '../src/lib/roulette/phone.ts';
import { Roulette, BETS, wins } from '../src/lib/roulette/engine.js';
import { RULES_OF_PLAY } from '../src/lib/roulette/constants.js';

const flush = () => new Promise(r => setImmediate(r));
/** A phone at a real game (the server's own rules), with a wire the test controls. `ball`: the number that falls; golden ones are 20 and up. */
function table(t, { ball = 7, people = 1 } = {}) {
  let now = 1000, gold = 20;
  const wire = [], buzzed = [], calls = { sync: 0 };
  const game = new Roulette({ id: 'g1', now, random: () => game.phase === 'bets' ? ball : gold++ % 37, players: ['a', 'b', 'c'].slice(0, people).map(id => ({ id, name: id, color: '#fff', here: true })) });
  const phone = new PhoneTable({ now: () => now, buzz: p => buzzed.push(p), sync: () => calls.sync++, send: ask => new Promise(resolve => wire.push({ ask, resolve })) });
  t.after(() => phone.close());
  const push = () => phone.receive(game.phoneState('a', now));
  /** The server gets the oldest tap, answers, and then sends the state: that order, like server.js. */
  const deliver = async ({ state = true } = {}) => {
    const { ask, resolve } = wire.shift(), error = game[ask.kind]('a', ask, now);
    resolve(error ? { ok: false, error } : { ok: true }); await flush();
    if (!error && state) push();
    return error;
  };
  const step = ms => { now += ms; game.tick(now); push(); };
  /** Ends the betting and shows the number; `next`: goes on to the next round. */
  const finishRound = next => { for (const phase of ['closed', 'spin', 'result', ...(next ? ['bets'] : [])]) { while (game.phase !== phase) { now = game.nextAt(); game.tick(now); } push(); } };
  push();
  return { phone, game, wire, buzzed, calls, push, deliver, step, finishRound, wait: ms => { now += ms; }, me: () => phone.look.me };
}
const shown = me => [me.chips, me.staked, me.bets.map(b => `${b.bet}:${b.amount}`).join(' ')];

test('a tap is on the table at once, stays there while the answer is under way, and never counts twice', async t => {
  const { phone, deliver, push, me, wire } = table(t);
  phone.bet('red'); phone.bet('red'); phone.bet('n17');
  assert.deepEqual(shown(me()), [70, 30, 'red:20 n17:10']);
  assert.equal(me().canUndo, true); assert.equal(new Set(wire.map(w => w.ask.tap)).size, 3);
  push(); // somebody else did something: this state knows nothing of our taps yet
  assert.deepEqual(shown(me()), [70, 30, 'red:20 n17:10']);
  await deliver({ state: false }); assert.deepEqual(shown(me()), [70, 30, 'red:20 n17:10'], 'counted, but the state is not here yet');
  push(); assert.deepEqual(shown(me()), [70, 30, 'red:20 n17:10']);
  await deliver(); await deliver(); assert.deepEqual(shown(me()), [70, 30, 'red:20 n17:10']);
  assert.deepEqual(shown(phone.look.state.me), shown(me()));
});

test('what the server refuses goes back, with words', async t => {
  const { phone, wire, me } = table(t);
  phone.bet('red'); phone.bet('black');
  wire[0].resolve({ ok: false, error: 'chips' }); await flush();
  assert.deepEqual(shown(me()), [90, 10, 'black:10']); assert.equal(phone.look.note.text, 'Not enough chips for that');
  wire[1].resolve({ ok: false, error: 'duplicate' }); await flush();
  assert.deepEqual(shown(me()), [100, 0, '']); assert.equal(phone.look.note.text, 'Not enough chips for that', 'nothing new to say');
  for (const error of ['player', 'round', 'phase', 'paused', 'chips', 'limit', 'half', 'rate']) assert.ok(words(error, me()).length <= 44, error);
  for (const error of ['bad', 'game', 'bet', 'amount', 'duplicate', 'nothing', 'already']) assert.equal(words(error, me()), null, error);
});

test('undo takes back the latest tap at once; after a reload the server says which one', async t => {
  const { phone, deliver, me, game, push, wire } = table(t);
  phone.bet('red'); phone.choose(25); phone.bet('low'); phone.undo();
  assert.deepEqual(shown(me()), [90, 10, 'red:10']);
  await deliver(); await deliver(); await deliver(); assert.deepEqual(shown(me()), [90, 10, 'red:10']);
  phone.undo(); await deliver(); assert.deepEqual(shown(me()), [100, 0, '']);
  phone.undo(); assert.equal(wire.length, 0, 'nothing to undo, nothing sent');
  // Bets this phone never saw being made, as after a reload.
  game.bet('a', { round: 1, bet: 'high', amount: 5, tap: 1 }, 1000); push();
  phone.undo(); assert.deepEqual(shown(me()), [95, 5, 'high:5']); assert.equal(me().canUndo, false, 'one at a time');
  await deliver(); assert.deepEqual(shown(me()), [100, 0, '']);
});

test('a lost connection: nothing is kept, shown or sent later', async t => {
  const { phone, wire, me, push, calls } = table(t);
  phone.bet('red'); phone.offline();
  assert.equal(me().staked, 0); assert.equal(phone.look.online, false);
  phone.bet('black'); assert.equal(wire.length, 1, 'not sent'); assert.match(phone.look.note.text, /didn't count/);
  wire[0].resolve(null); await flush(); assert.equal(calls.sync, 0); // the old tap's end changes nothing any more
  push(); assert.equal(phone.look.online, true); assert.equal(me().staked, 0);
  phone.bet('black'); assert.equal(wire.length, 2);
});

test('a connection that hangs: no more taps go in, and the server has the last word', async t => {
  const { phone, wire, me, wait, calls, game, push } = table(t);
  phone.bet('red'); wait(SLOW_MS + 1); phone.bet('red');
  assert.equal(wire.length, 1); assert.match(phone.look.note.text, /Slow/);
  wire[0].resolve(null); await flush();
  assert.equal(me().staked, 0); assert.equal(calls.sync, 1); assert.match(phone.look.note.text, /Check your bets/);
  // It had arrived after all.
  game.bet('a', wire[0].ask, 2000); push(); assert.deepEqual(shown(me()), [90, 10, 'red:10']);
});

test('chips: All is for one tap, and a chip that is too large becomes one that fits', async t => {
  const { phone, wire, me } = table(t);
  phone.choose('all'); assert.equal(phone.look.amount, 100); phone.bet('red');
  assert.deepEqual(shown(me()), [0, 100, 'red:100']); assert.equal(wire[0].ask.amount, 100);
  phone.bet('red'); assert.equal(wire.length, 1); assert.match(phone.look.note.text, /No chips left/);
  phone.undo(); assert.equal(phone.look.chip, 10, 'back to the chip of before');
  assert.equal(chipFor(25, 24), 10); assert.equal(chipFor(25, 7), 5); assert.equal(chipFor(10, 3), 'all'); assert.equal(chipFor('all', 60), 'all');
});

test('same again and Done, and what the house does', async t => {
  const { phone, deliver, me, finishRound, buzzed, wire } = table(t);
  phone.bet('red'); await deliver(); phone.bet('n3'); await deliver(); phone.done(); assert.equal(me().done, true); await deliver();
  phone.done(); assert.equal(wire.length, 0, 'Done once');
  finishRound(true); assert.deepEqual(shown(me()), [100, 0, '']); assert.equal(buzzed.at(-1), BUZZ.lost, 'as many back as were put down is no win');
  phone.again(); assert.deepEqual(shown(me()), [80, 20, 'red:10 n3:10'], 'at once');
  phone.undo(); assert.deepEqual(shown(me()), [90, 10, 'red:10']);
  assert.equal(await deliver(), null); await deliver(); assert.deepEqual(shown(me()), [90, 10, 'red:10']);
  finishRound(true); assert.equal(me().canAgain, true); assert.equal(phone.look.state.chaos, 'golden'); assert.deepEqual(buzzed.at(-1), BUZZ.chaos);
});

test('the last spin: Done waits for the minimum; a tap that comes too late says so', async t => {
  const { phone, me, finishRound, wire, game } = table(t);
  while (phone.look.state.round < 8) finishRound(true);
  assert.equal(phone.look.state.chaos, 'lastspin'); assert.ok(me().mustStake > 0);
  phone.done(); assert.equal(wire.length, 0); assert.equal(phone.look.note.text, `Bet at least ${me().mustStake} first`);
  phone.bet('red'); finishRound(false); assert.equal(game.phase, 'result');
  wire[0].resolve({ ok: false, error: 'phase' }); await flush(); assert.equal(phone.look.note.text, 'Too late, no more bets');
  phone.bet('red'); assert.equal(wire.length, 1);
});

test('the countdown runs on this phone and stands still in a pause', async t => {
  assert.deepEqual([35000, 34999, 1, 0, -5].map(secondsOf), [35, 35, 1, 0, 0]);
  const { phone, game, push, wait, wire } = table(t);
  assert.equal(phone.look.seconds, 35); wait(4300); push(); assert.equal(phone.look.seconds, 31);
  game.setPaused('menu', 5300); push(); wait(60000); phone.offline(); assert.equal(phone.look.seconds, 31);
  push(); phone.bet('red'); assert.equal(wire.length, 0); assert.match(phone.look.note.text, /Paused/);
});

test('the result adds up for every bet, normal and golden', () => {
  const bets = [...BETS].map(bet => ({ bet, amount: 1 }));
  for (const gold of [[], [0, 5, 17]]) for (let number = 0; number <= 36; number++) {
    const golden = gold.includes(number), lines = outcome({ number, gold, me: { bets, won: 0, staked: 0 } }).lines;
    for (const { bet, back } of lines) assert.ok(back === 0 || back === pays(bet, golden), `${bet} on ${number}`);
    assert.equal(lines.filter(l => l.back).length, [...BETS].filter(bet => wins(bet, number)).length);
    assert.ok(lines.filter(l => l.back).length >= (number ? 11 : 7));
  }
  assert.equal(outcome({ number: 7, gold: [], me: { bets: [], won: 40, staked: 15 } }).net, 25);
  assert.equal(outcome({ number: null, gold: [], me: null }), null);
  assert.equal(new Set([...BETS].map(betName)).size, BETS.size);
  assert.deepEqual(['n17', 'n17-20', 'n0-1-2-3', 'n1-2-3-4-5-6', 'col2', 'high'].map(betName), ['Number 17', '17 + 20', '0 + 1 + 2 + 3', '1–6 six numbers', 'Column 2', 'High 19–36']);
});

test('broke: the house lends once, and a new game starts clean', async t => {
  const { phone, deliver, finishRound, me, push, game } = table(t, { ball: 0 });
  phone.choose('all'); phone.bet('red'); await deliver(); finishRound(true);
  assert.equal(phone.look.lent, true); assert.equal(me().loan, RULES_OF_PLAY.loan); assert.equal(phone.look.chip, 10);
  finishRound(true); assert.equal(phone.look.lent, false);
  game.id = 'g2'; push(); phone.again(); assert.equal(phone.look.state.gameId, 'g2');
});
