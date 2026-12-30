import test from 'node:test';
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { Roulette, BETS, RED, payout, wins } from '../src/lib/roulette/engine.js';
import { RULES_OF_PLAY, TIMES } from '../src/lib/roulette/constants.js';
import { SPOTS, betAt } from '../src/lib/roulette/table.js';

const who = (id, here = true) => ({ id, name: id.toUpperCase(), color: '#fff', here });
/** A table with a clock of its own. `numbers`: what the wheel shows, round by round; golden pockets take theirs from `gold`. */
function table(ids = ['a', 'b'], { numbers = [], gold = [], rules, brought } = {}) {
  let at = 1000, tap = 0, game = null, goldLeft = [];
  const people = ids.map(id => who(id)), draws = [];
  // The wheel is also what picks the golden pockets, at the start of a round.
  const random = n => {
    assert.equal(n, 37);
    if (game?.chaos() === 'golden' && game.gold.length < game.rules.golden.pockets) {
      if (!goldLeft.length) goldLeft = [...gold.length ? gold : [30, 31, 32]];
      return goldLeft.shift();
    }
    draws.push(game?.round); return numbers.length ? numbers.shift() : 0;
  };
  game = new Roulette({ id: 'g1', players: people, now: at, random, rules, brought });
  const t = {
    g: game, people, draws,
    get now() { return at; },
    wait(ms) { at += ms; return game.tick(at); },
    /** Runs the clock until the game is in this phase. */
    until(phase) { for (let i = 0; game.phase !== phase; i++) { assert.ok(i < 99 && game.nextAt() !== null, `stuck in ${game.phase}`); at = game.nextAt(); game.tick(at); } return t; },
    nextRound() { const round = game.round; for (let i = 0; game.round === round && game.phase !== 'finished'; i++) { assert.ok(i < 9); at = game.nextAt(); game.tick(at); } return t; },
    bet: (id, bet, amount, extra = {}) => game.bet(id, { round: game.round, bet, amount, tap: ++tap, ...extra }, at),
    undo: id => game.undo(id, { round: game.round, tap: ++tap }, at),
    again: id => game.again(id, { round: game.round }, at),
    done: id => game.done(id, { round: game.round }, at),
    seat: id => game.seats.get(id),
    chips: id => game.seats.get(id).chips,
    set(change) { change(people); game.setPlayers(people, at); },
  };
  return t;
}

test('every bet pays what it should on all 37 numbers', () => {
  const kinds = Object.groupBy(SPOTS, ([, s]) => s.kind), count = Object.fromEntries(Object.entries(kinds).map(([k, list]) => [k, list.length]));
  assert.deepEqual(count, { even: 6, dozen: 6, number: 37, two: 60, three: 14, four: 23, six: 11 });
  assert.equal(BETS.size, 157); assert.equal(RED.size, 18);
  const covers = { even: 18, dozen: 12, number: 1, two: 2, three: 3, four: 4, six: 6 };
  assert.deepEqual(RULES_OF_PLAY.pays, { even: 2, dozen: 3, number: 36, two: 18, three: 12, four: 9, six: 6 });
  assert.deepEqual(RULES_OF_PLAY.goldPays, { even: 3, dozen: 4, number: 72, two: 36, three: 24, four: 18, six: 12 });
  for (const [bet, { kind, numbers }] of SPOTS) {
    let back = 0, golden = 0;
    for (let n = 0; n <= 36; n++) { back += payout({ bet, amount: 1 }, n, []); golden += payout({ bet, amount: 1 }, n, [n]); }
    assert.equal(numbers.length, covers[kind], bet);
    // A European wheel: every bet gives back 36 of 37 chips on average.
    assert.equal(back, 36, bet); assert.equal(golden, covers[kind] * RULES_OF_PLAY.goldPays[kind], bet);
    if (bet[0] === 'n') assert.equal(bet, `n${numbers.join('-')}`, 'the id is the numbers, from small to large');
    assert.equal(new Set(numbers).size, numbers.length, bet);
  }
  assert.deepEqual([...BETS].filter(bet => wins(bet, 0)), ['n0', 'n0-1', 'n0-2', 'n0-3', 'n0-1-2', 'n0-2-3', 'n0-1-2-3'], '0 wins only for bets with 0');
  const won = n => [...BETS].filter(bet => wins(bet, n)).join(' ');
  assert.equal(won(17), 'black low odd dozen2 col2 n17 n14-17 n13-14-16-17 n14-15-17-18 n13-14-15-16-17-18 n16-17 n17-18 n16-17-18 n17-20 n16-17-19-20 n17-18-20-21 n16-17-18-19-20-21');
  assert.equal(won(36), 'red high even dozen3 col3 n36 n33-36 n32-33-35-36 n31-32-33-34-35-36 n35-36 n34-35-36');
  assert.deepEqual([12, 13, 24, 25].map(n => ['dozen1', 'dozen2', 'dozen3'].findIndex(d => wins(d, n)) + 1), [1, 2, 2, 3]);
  assert.deepEqual([18, 19].map(n => [wins('low', n), wins('high', n)]), [['even', null], [null, 'even']]);
});

test('the table: every bet has one place, and pointing there means that bet', () => {
  assert.equal(new Set([...SPOTS.values()].map(s => `${s.x}:${s.y}`)).size, SPOTS.size);
  for (const [bet, s] of SPOTS) for (const near of [.16, .25, .3]) assert.equal(betAt(s.x, s.y, near), bet, bet);
  // A chip on a line touches the fields of exactly its numbers (those on the outer line stand for their whole rows).
  for (const [bet, s] of SPOTS) if (!s.w && s.kind !== 'three' && s.kind !== 'six' && bet !== 'n0-1-2-3') {
    const around = [...SPOTS].filter(([, f]) => f.kind === 'number' && Math.abs(f.x - s.x) <= f.w / 2 && Math.abs(f.y - s.y) <= f.h / 2).flatMap(([, f]) => f.numbers);
    assert.deepEqual(around.sort((a, b) => a - b), [...s.numbers], bet);
  }
  for (const [x, y] of [[-.01, 1], [14, 1], [5, 5], [5, -.1], [.5, 3.5], [.5, 4.5], [13.5, 4.5], [NaN, 1]]) assert.equal(betAt(x, y), null, `${x}, ${y}`);
  // Everywhere on the numbers a finger means something.
  for (let x = .01; x < 14; x += .07) for (let y = .01; y < 3; y += .07) assert.ok(BETS.has(betAt(x, y)), `${x}, ${y}`);
});

test('a round: phases, times, chips paid when the ball lies still, and no number before the table closes', () => {
  const t = table(['a', 'b'], { numbers: [7] }), { g } = t;
  assert.deepEqual([g.phase, g.round, g.msLeft(t.now), t.chips('a')], ['bets', 1, TIMES.bets, 100]);
  assert.equal(t.bet('a', 'red', 10), null); assert.equal(t.bet('a', 'n7', 5), null); assert.equal(t.bet('a', 'red', 5), null);
  assert.equal(t.bet('b', 'black', 20), null);
  assert.equal(t.wait(TIMES.bets - 1), false); assert.equal(g.number, null); assert.equal(t.draws.length, 0);
  assert.equal(t.wait(1), true);
  assert.deepEqual([g.phase, g.number, g.msLeft(t.now)], ['closed', 7, TIMES.closed]);
  assert.equal(t.bet('a', 'red', 1), 'phase'); assert.equal(t.undo('a'), 'phase'); assert.equal(t.done('a'), 'phase'); assert.equal(t.again('a'), 'phase');
  for (const phase of ['closed', 'spin']) {
    assert.equal(g.phase, phase);
    const phone = g.phoneState('a', t.now), tv = g.tvState(t.now);
    assert.equal(phone.number, null); assert.deepEqual([phone.history, phone.me.won, phone.me.chips], [[], 0, 80]);
    assert.equal(tv.number, 7);
    t.wait(phase === 'closed' ? TIMES.closed : TIMES.spin);
  }
  assert.equal(g.phase, 'result');
  // 7 is red: 15 on Red pay 30, 5 on the number pay 180.
  assert.deepEqual([t.chips('a'), t.seat('a').won, t.chips('b'), t.seat('b').won], [290, 210, 80, 0]);
  const phone = g.phoneState('a', t.now);
  assert.deepEqual([phone.number, phone.history, phone.me.place, phone.of, phone.me.staked], [7, [7], 1, 2, 20]);
  assert.deepEqual(phone.me.bets, [{ bet: 'red', amount: 15 }, { bet: 'n7', amount: 5 }]);
  t.wait(TIMES.result);
  assert.deepEqual([g.phase, g.round, g.number, t.seat('a').bets], ['bets', 2, null, []]);
});

test('bad, late, double and unknown bets are refused and change nothing', () => {
  const t = table(['a']);
  for (const bet of ['purple', 'n37', 'n-1', 'n07', 'n2-1', 'n1-3', 'n3-4', 'n1-2-3-4', 'n0-4', 'n0-1-3', 'n34-37', 'n1-', 'n1-2 ', 'n1-1', 'n2-3-4', 'col0', 'col4', 'dozen4', 'odds', 'toString', '__proto__', 'constructor', '', 7, null, undefined, {}, ['red']]) assert.equal(t.bet('a', bet, 5), 'bet', String(bet));
  for (const amount of [0, -5, 1.5, NaN, Infinity, 2 ** 60, '5', null, undefined, {}]) assert.equal(t.bet('a', 'red', amount), 'amount', String(amount));
  for (const tap of ['1', 1.5, null, undefined]) assert.equal(t.bet('a', 'red', 5, { tap }), 'bad');
  assert.equal(t.bet('a', 'red', 101), 'chips');
  assert.equal(t.bet('a', 'red', 5, { round: 2 }), 'round'); assert.equal(t.bet('zz', 'red', 5), 'player');
  assert.deepEqual([t.chips('a'), t.seat('a').bets.length], [100, 0]);
  assert.equal(t.bet('a', 'red', 5, { tap: -1 }), null); assert.equal(t.bet('a', 'red', 5, { tap: -1 }), 'duplicate');
  assert.equal(t.chips('a'), 95);
  for (let i = 1; i < RULES_OF_PLAY.maxBets; i++) assert.equal(t.bet('a', 'low', 1) ?? (i > 95 ? 'chips' : null), i > 95 ? 'chips' : null);
  assert.equal(t.chips('a'), 0); assert.equal(t.bet('a', 'red', 1), 'chips');
  // The very moment the time is up counts as too late, even before the server's timer fired.
  const late = table(['a']);
  assert.equal(late.g.bet('a', { round: 1, bet: 'red', amount: 5, tap: 1 }, late.now + TIMES.bets), 'phase');
  assert.equal(late.g.phase, 'closed');
});

test('Undo takes back the latest bet; Same again puts back the last own bets, all or nothing', () => {
  const t = table(['a'], { numbers: [2, 1, 1] });
  assert.equal(t.undo('a'), 'nothing'); assert.equal(t.again('a'), 'nothing');
  t.bet('a', 'red', 60); t.bet('a', 'low', 10); t.bet('a', 'n3', 30);
  assert.equal(t.undo('a'), null); assert.equal(t.chips('a'), 30);
  t.until('result'); // 2: Red loses, Low pays.
  assert.equal(t.chips('a'), 50);
  t.nextRound(); assert.equal(t.g.phoneState('a', t.now).me.canAgain, false);
  assert.equal(t.again('a'), 'chips'); assert.equal(t.chips('a'), 50);
  t.bet('a', 'red', 40); t.until('result'); t.nextRound();
  assert.equal(t.chips('a'), 90); assert.equal(t.again('a'), null); assert.equal(t.again('a'), 'already');
  assert.deepEqual([t.seat('a').bets, t.chips('a')], [[{ bet: 'red', amount: 40 }], 50]);
});

test('no bet: 5 on Red for whoever is there, never for a phone that is away, and Same again skips it', () => {
  const t = table(['a', 'b'], { numbers: [1, 2] });
  t.set(p => { p[1].here = false; });
  t.until('closed');
  assert.deepEqual([t.seat('a').bets, t.seat('a').auto, t.seat('b').bets], [[{ bet: 'red', amount: 5 }], 5, []]);
  t.until('result'); assert.deepEqual([t.chips('a'), t.chips('b')], [105, 100]);
  t.nextRound(); assert.equal(t.again('a'), 'nothing');
  t.seat('a').chips = 3; t.until('closed'); assert.deepEqual(t.seat('a').bets, [{ bet: 'red', amount: 3 }]);
});

test('Done by everybody who is there leaves 3 seconds; a change of mind gives the time back', () => {
  const t = table(['a', 'b', 'c']), { g } = t;
  t.set(p => { p[2].here = false; });
  t.wait(4000); assert.equal(t.done('a'), null); assert.equal(t.done('a'), 'already');
  assert.equal(g.msLeft(t.now), TIMES.bets - 4000);
  t.done('b'); assert.equal(g.msLeft(t.now), TIMES.done);
  t.wait(1000); t.bet('b', 'red', 5); assert.equal(g.msLeft(t.now), TIMES.bets - 5000);
  t.done('b'); assert.equal(g.msLeft(t.now), TIMES.done);
  t.set(p => p.push(who('d'))); assert.equal(g.msLeft(t.now), TIMES.bets - 5000);
  t.done('d'); t.wait(TIMES.done); assert.equal(g.phase, 'closed');
  // Near the end, Done never adds time.
  const end = table(['a']); end.wait(TIMES.bets - 1000); end.done('a'); assert.equal(end.g.msLeft(end.now), 1000);
});

test('pause stops the clock and refuses bets; the time left stays', () => {
  const t = table(['a', 'b']), { g } = t;
  t.done('a'); t.done('b'); t.wait(1000);
  g.setPaused('menu', t.now);
  assert.equal(g.nextAt(), null); assert.equal(t.wait(600000), false);
  assert.deepEqual([g.msLeft(t.now), t.bet('a', 'red', 5), g.phase], [2000, 'paused', 'bets']);
  g.setPaused('tv', t.now); g.setPaused(null, t.now);
  assert.equal(g.msLeft(t.now), 2000); t.wait(2000); assert.equal(g.phase, 'closed');
});

test('out of chips: the house lends 50 for the next round, and it counts against the total', () => {
  const t = table(['a', 'b'], { numbers: [2, 2] });
  t.bet('a', 'red', 100); t.bet('b', 'black', 1); t.until('result');
  assert.deepEqual([t.chips('a'), t.seat('a').loan], [0, 0]);
  t.nextRound();
  assert.deepEqual([t.chips('a'), t.seat('a').loan, t.g.phoneState('a', t.now).me.total], [50, 50, 0]);
  t.bet('a', 'red', 50); t.until('result'); t.nextRound();
  assert.deepEqual([t.chips('a'), t.seat('a').loan, t.g.phoneState('a', t.now).me.total], [50, 100, -50]);
  assert.equal(t.g.phoneState('a', t.now).me.place, 2);
});

test('golden pockets in rounds 3 and 6: three different numbers, better pay, known before betting', () => {
  const t = table(['a'], { numbers: [0, 0, 8, 0, 0, 9], gold: [8, 8, 9, 10] });
  t.nextRound().nextRound();
  assert.deepEqual([t.g.round, t.g.chaos(), t.g.gold], [3, 'golden', [8, 9, 10]]);
  assert.deepEqual(t.g.phoneState('a', t.now).gold, [8, 9, 10]);
  t.seat('a').chips = 100; t.bet('a', 'n8', 10); t.bet('a', 'black', 10); t.bet('a', 'dozen1', 10); t.until('result');
  assert.equal(t.seat('a').won, 720 + 30 + 40);
  t.nextRound(); assert.deepEqual([t.g.chaos(), t.g.gold], [null, []]);
  t.nextRound().nextRound(); assert.equal(t.g.chaos(), 'golden');
});

test('last spin: half of the chips has to be on the table', () => {
  const t = table(['a', 'b', 'c', 'd']);
  while (t.g.round < 8) t.nextRound();
  t.set(p => { p[2].here = false; });
  assert.equal(t.g.chaos(), 'lastspin');
  for (const id of 'abcd') t.seat(id).chips = 101;
  for (const id of 'abcd') t.g.ready(t.seat(id));
  assert.equal(t.g.phoneState('a', t.now).me.mustStake, 51);
  assert.equal(t.done('a'), 'half'); t.bet('a', 'n4', 50); assert.equal(t.done('a'), 'half'); t.bet('a', 'n4', 1); assert.equal(t.done('a'), null);
  t.bet('b', 'black', 20);
  t.set(p => p.push(who('late')));
  t.until('closed');
  assert.deepEqual(t.seat('a').bets.length, 2);
  assert.deepEqual([t.seat('b').bets.at(-1), t.seat('b').auto], [{ bet: 'red', amount: 31 }, 31]);
  assert.deepEqual(t.seat('c').bets, []); assert.deepEqual(t.seat('late').bets, []);
  assert.deepEqual(t.seat('d').bets, [{ bet: 'red', amount: 51 }]);
});

test('each chaos round has a switch', () => {
  const rules = { ...RULES_OF_PLAY, golden: { ...RULES_OF_PLAY.golden, on: false }, lastSpin: { ...RULES_OF_PLAY.lastSpin, on: false } };
  const t = table(['a'], { rules });
  for (let round = 1; round <= 8; round++) { assert.deepEqual([t.g.round, t.g.chaos(), t.g.gold, t.seat('a').mustStake], [round, null, [], 0]); t.nextRound(); }
  assert.equal(t.g.phase, 'finished');
});

test('latecomers start level with the last one: at once while the table is open, else next round', () => {
  const t = table(['a', 'b'], { numbers: [2, 1] });
  t.bet('a', 'black', 50); t.bet('b', 'red', 30);
  t.set(p => p.push(who('c')));
  assert.deepEqual([t.chips('c'), t.seat('c').playing], [100, true]);
  t.until('spin'); // c had not been there from the start: no chips put on Red for them.
  assert.deepEqual(t.seat('c').bets, []);
  t.set(p => p.push(who('d')));
  assert.deepEqual([t.seat('d').playing, t.bet('d', 'red', 5)], [false, 'phase']);
  t.until('result'); assert.deepEqual([t.chips('a'), t.chips('b')], [150, 70]);
  assert.equal(t.g.phoneState('d', t.now).me.place, null);
  t.nextRound(); assert.deepEqual([t.seat('d').playing, t.chips('d'), t.seat('d').loan], [true, 70, 0]);
  // The last one is broke: the newcomer gets their debt too.
  t.seat('b').chips = 0; t.seat('b').loan = 50; t.set(p => p.push(who('e')));
  assert.deepEqual([t.chips('e'), t.seat('e').loan], [50, 100]);
});

test('a phone that is away or gone keeps its bets and chips, and gets them back', () => {
  const t = table(['a', 'b'], { numbers: [1] });
  t.bet('a', 'red', 40); t.set(p => p.splice(0, 1));
  assert.deepEqual([t.seat('a').gone, t.bet('a', 'red', 5)], [true, 'player']);
  t.until('result'); assert.equal(t.chips('a'), 140);
  t.nextRound(); t.set(p => p.push(who('a')));
  assert.deepEqual([t.seat('a').gone, t.chips('a'), t.seat('a').loan], [false, 140, 0]);
  assert.equal(t.bet('a', 'red', 5), null);
  // Came while the table was closed, left, and returns while it is open: seated then.
  t.until('spin'); t.set(p => p.push(who('c'))); t.set(p => p.pop()); t.nextRound(); t.set(p => p.push(who('c')));
  assert.deepEqual([t.seat('c').playing, t.chips('c') > 0], [true, true]);
});

test('everybody leaving: the game ends quietly and nobody is counted twice', () => {
  const t = table(['a', 'b']);
  t.set(p => p.splice(0, 2));
  t.until('finished');
  assert.deepEqual(t.g.tvState(t.now).final, { places: [], report: false });
  assert.equal(t.g.nextAt(), null);
});

test('8 rounds end with places, level totals share one, and the report is offered once', () => {
  const t = table(['a', 'b', 'c']);
  t.set(p => { p[2].here = false; });
  for (let i = 1; i < 8; i++) t.nextRound();
  t.bet('a', 'n0', 60); // The wheel shows 0.
  t.until('result'); assert.equal(t.g.tvState(t.now).final, null);
  t.until('finished');
  const { final, players } = t.g.tvState(t.now);
  // c never had chips on the table, so has no place.
  assert.deepEqual(final, { places: [{ ids: ['a'], place: 1 }, { ids: ['b'], place: 2 }], report: true });
  assert.deepEqual(players.map(p => p.place), [1, 2, null]);
  assert.deepEqual([t.g.msLeft(t.now), t.wait(99999), t.bet('a', 'red', 1)], [0, false, 'phase']);
  assert.deepEqual([t.g.phoneState('a', t.now).number, t.g.phoneState('a', t.now).of], [0, 2]);
  t.g.scored(); assert.equal(t.g.tvState(t.now).final.report, false);
  t.set(p => p.push(who('z'))); assert.equal(t.seat('z'), undefined); assert.equal(t.g.phoneState('z', t.now).me, null);
  const level = table(['a', 'b', 'c']); level.until('finished');
  assert.deepEqual(level.g.tvState(level.now).final.places.map(p => p.place), [1, 1, 1]);
});

test('one player alone is never reported; eight play a whole game without a negative chip', () => {
  const solo = table(['a']); solo.until('finished');
  assert.equal(solo.g.tvState(solo.now).final.report, false);
  const t = table([...'abcdefgh'], { numbers: Array.from({ length: 8 }, () => randomInt(37)) }), all = [...BETS];
  while (t.g.phase !== 'finished') {
    for (const id of 'abcdefgh') for (let i = 0; i < 6; i++) {
      const roll = randomInt(10);
      if (roll === 0) t.undo(id); else if (roll === 1) t.again(id); else t.bet(id, all[randomInt(all.length)], 1 + randomInt(t.chips(id) + 3));
      const s = t.seat(id); assert.ok(Number.isInteger(s.chips) && s.chips >= 0 && s.loan >= 0, `${id}: ${s.chips}`);
    }
    t.nextRound();
  }
  const { final, players } = t.g.tvState(t.now);
  assert.equal(final.report, true); assert.equal(final.places.length, 8);
  assert.ok(players.every(p => p.chips >= 0 && p.total === p.chips - p.loan)); // Everything is paid: nothing is on the table.
});

test('the wheel: all 37 numbers come up, about equally often', () => {
  const count = Array(37).fill(0), draws = 74000;
  const g = new Roulette({ id: 'x', players: [who('a')], now: 0, random: n => randomInt(n) });
  for (let i = 0; i < draws; i++) { g.phase = 'bets'; g.close(0); count[g.number]++; }
  const mean = draws / 37, chi = count.reduce((sum, c) => sum + (c - mean) ** 2 / mean, 0);
  // 36 degrees of freedom: above 100 would happen less than once in ten million runs of a fair wheel.
  assert.ok(count.every(c => c > 0) && chi < 100, `chi² ${chi.toFixed(1)}`);
});

// ─── Totals: money on the table counts only until it is paid ─────────────────
/** What both screens say of one player: they must agree. */
function shown(t, id) {
  const tv = t.g.tvState(t.now).players.find(p => p.id === id), { me } = t.g.phoneState(id, t.now);
  assert.deepEqual([me.total, me.place], [tv.total, tv.place], `TV and phone differ for ${id}`);
  return me;
}

test('a paid bet is not counted again', () => {
  const t = table(['a', 'b'], { numbers: [1] });
  t.bet('a', 'black', 100); t.bet('b', 'red', 10);
  t.until('spin');
  assert.deepEqual([shown(t, 'a').total, shown(t, 'b').total], [100, 100]);
  t.until('result');
  assert.deepEqual([shown(t, 'a').total, shown(t, 'b').total], [0, 110]);
  // The screens still get what was on the table.
  assert.deepEqual([shown(t, 'a').staked, shown(t, 'a').bets], [100, [{ bet: 'black', amount: 100 }]]);
});

test('a whole game: the last places go by what each really has', () => {
  const t = table(['a', 'b'], { numbers: Array(8).fill(1) });
  // b loses 90 at once; after that 5 go on Red for whoever bets nothing, and 1 wins every time.
  t.bet('b', 'black', 90);
  while (t.g.round < 8) t.nextRound();
  assert.deepEqual([t.chips('a'), t.chips('b')], [135, 40]);
  t.bet('a', 'black', 135); t.bet('b', 'red', 20);
  t.until('result');
  assert.deepEqual([shown(t, 'a').place, shown(t, 'b').place], [2, 1]);
  t.until('finished');
  assert.deepEqual([shown(t, 'a').total, shown(t, 'b').total], [0, 60]);
  assert.deepEqual(t.g.tvState(t.now).final.places, [{ ids: ['b'], place: 1 }, { ids: ['a'], place: 2 }]);
});

test('equal totals share a place, however much each had on the table', () => {
  const t = table(['a', 'b'], { numbers: Array(8).fill(1) });
  t.set(p => { p[1].here = false; }); // No bet is made for b.
  while (t.g.round < 8) t.nextRound();
  t.seat('b').chips = t.chips('a');
  t.bet('a', 'red', 50); t.bet('a', 'black', 50);
  for (const phase of ['result', 'finished']) {
    t.until(phase);
    assert.equal(shown(t, 'a').total, shown(t, 'b').total, phase);
    assert.deepEqual([shown(t, 'a').place, shown(t, 'b').place], phase === 'result' ? [1, 1] : [1, null]);
  }
});

test('a loan is taken off a total that no longer holds the paid bets', () => {
  const t = table(['a', 'b'], { numbers: [1, 1] });
  t.bet('a', 'black', 100); t.until('result');
  assert.equal(shown(t, 'a').total, 0);
  t.nextRound(); assert.deepEqual([t.chips('a'), t.seat('a').loan, shown(t, 'a').total], [50, 50, 0]);
  t.bet('a', 'black', 50); t.until('result');
  assert.deepEqual([shown(t, 'a').total, shown(t, 'a').place], [-50, 2]);
});

test('many random games: the total is chips, plus unpaid bets, minus the loan, and chips only move by bets, pay and loans', () => {
  const all = [...BETS], sum = bets => bets.reduce((n, b) => n + b.amount, 0);
  for (let seed = 1; seed <= 400; seed++) {
    let state = seed;
    const roll = n => { state = (state * 48271) % 2147483647; return Math.floor(state / 2147483647 * n); };
    let at = 1000, tap = 0, next = 3;
    const people = [who('p0'), who('p1'), who('p2')], away = [];
    const g = new Roulette({ id: 'r', players: people, now: at, random: roll });
    const paid = () => g.phase === 'result' || g.phase === 'finished';
    const unpaid = s => paid() ? 0 : sum(s.bets);
    const copy = () => new Map([...g.seats.values()].map(s => [s.id, { chips: s.chips, loan: s.loan, playing: s.playing, bets: s.bets.map(b => ({ ...b })) }]));
    const step = (what, act) => {
      const before = copy(), phase = g.phase, round = g.round;
      act();
      const where = `seed ${seed}, round ${g.round}, ${g.phase}, after ${what}`;
      const settled = phase === 'spin' && g.phase === 'result', fresh = g.round !== round;
      const tv = g.tvState(at);
      for (const s of g.seats.values()) {
        const was = before.get(s.id);
        assert.ok(Number.isInteger(s.chips) && s.chips >= 0, `${where}: ${s.id} has ${s.chips}`);
        if (!was?.playing) {
          // Newly seated: level with the last of the others in the room (a loan changes no total).
          const others = [...g.seats.values()].filter(o => o !== s && o.playing && !o.gone && before.get(o.id)?.playing);
          if (s.playing && others.length) assert.equal(s.chips + unpaid(s) - s.loan, Math.min(...others.map(o => o.chips + unpaid(o) - o.loan)), `${where}: ${s.id} seated`);
        } else {
          const lent = s.loan - was.loan;
          assert.ok(lent === 0 || lent === RULES_OF_PLAY.loan, `${where}: ${s.id} lent ${lent}`);
          const moved = settled ? was.bets.reduce((n, b) => n + payout(b, g.number, g.gold), 0)
            : lent - (sum(s.bets) - (fresh ? 0 : sum(was.bets)));
          assert.equal(s.chips - was.chips, moved, `${where}: ${s.id} chips`);
        }
        const total = s.chips + unpaid(s) - s.loan, row = tv.players.find(p => p.id === s.id), phone = g.phoneState(s.id, at).me;
        assert.deepEqual([row.total, phone.total], [total, total], `${where}: ${s.id} total`);
        if (g.phase === 'bets' && s.mustStake) assert.equal(s.mustStake, Math.ceil((s.chips + sum(s.bets)) / 2), `${where}: ${s.id} least bet`);
      }
      const ranked = tv.players.filter(p => p.place !== null);
      for (const p of ranked) assert.equal(p.place, 1 + ranked.filter(o => o.total > p.total).length, `${where}: place of ${p.id}`);
    };
    const change = () => {
      const kind = roll(4), i = roll(people.length || 1);
      if (kind === 0 && next < 8) people.push(who(`p${next++}`));
      else if (kind === 1 && people.length) away.push(...people.splice(i, 1));
      else if (kind === 2 && away.length) people.push(...away.splice(roll(away.length), 1));
      else if (people.length) people[i] = { ...people[i], here: !people[i].here };
      step('a change of players', () => g.setPlayers(people, at));
    };
    for (let i = 0; g.phase !== 'finished'; i++) {
      assert.ok(i < 5000, `seed ${seed} stuck`);
      const pick = roll(20), id = `p${roll(next)}`, ask = { round: g.round, tap: ++tap }, chips = g.seats.get(id)?.chips ?? 0;
      if (pick < 7) step('a bet', () => g.bet(id, { ...ask, bet: all[roll(all.length)], amount: roll(3) ? 1 + roll(chips + 1) : chips }, at));
      else if (pick < 8) step('undo', () => g.undo(id, ask, at));
      else if (pick < 10) step('same again', () => g.again(id, ask, at));
      else if (pick < 12) step('done', () => g.done(id, ask, at));
      else if (pick < 15) change();
      else step('time', () => { at = g.nextAt(); g.tick(at); });
    }
    for (let i = 0; i < 6; i++) change();
  }
});

// ─── With the tokens of a Token Night ────────────────────────────────────────
const bring = (chips, more = {}) => table(['a', 'b', 'c'], { brought: new Map(Object.entries(chips)), ...more });

test('tokens: everybody sits at the table with their own, also with none; betting is never a must', () => {
  const t = bring({ a: 25, b: 7, c: 0 }); assert.deepEqual(['a', 'b', 'c'].map(id => [t.chips(id), t.seat(id).playing]), [[25, true], [7, true], [0, true]]);
  assert.equal(t.g.tvState(t.now).tokens, true); assert.equal(table().g.phoneState('a', 0).tokens, false); assert.equal(t.bet('c', 'red', 1), 'chips');
  t.nextRound(); assert.deepEqual(['a', 'b', 'c'].map(id => t.chips(id)), [25, 7, 0]); t.set(p => p.splice(0, 1)); t.set(p => p.push(who('a'))); assert.equal(t.chips('a'), 25, 'back with the same chips');
});
test('tokens: whoever comes later plays at once with their own, or from the next round, and gets them once', () => {
  const t = bring({ a: 25, b: 7, c: 9 }), come = (id, chips, from = '') => t.g.bring(id, chips, from, t.now); t.set(p => p.push(who('d'))); assert.deepEqual([t.chips('d'), t.seat('d').playing], [0, false], 'the TV has not said how many');
  assert.equal(come('d', 40), true); assert.deepEqual([t.chips('d'), t.seat('d').playing], [40, true]); assert.equal(t.bet('d', 'red', 10), null); assert.equal(come('d', 40), false); assert.equal(come('a', 99), false); assert.equal(come('z', 5), false); assert.equal(t.chips('a'), 25);
  t.until('spin'); t.set(p => p.push(who('e'))); assert.equal(come('e', 12), true); assert.equal(come('e', 12), false, 'said twice'); assert.equal(t.seat('e').playing, false); t.nextRound(); assert.deepEqual([t.chips('e'), t.seat('e').playing], [12, true]); assert.equal(table().g.bring('a', 5, '', 0), false, 'not in an ordinary game');
});
test('tokens: back under another number, somebody has their old seat with the bets on it', () => {
  const t = bring({ a: 25, b: 7 }, { numbers: [17] }); t.bet('a', 'n17', 2); t.until('closed'); t.set(p => p.splice(0, 1)); t.set(p => p.push(who('a2'))); assert.equal(t.g.bring('a2', 25, 'a', t.now), true);
  assert.equal(t.g.seats.has('a'), false); assert.deepEqual([t.chips('a2'), t.seat('a2').bets.length, t.seat('a2').gone], [23, 1, false]); t.until('result'); assert.equal(t.chips('a2'), 23 + 72);
  t.set(p => p.push(who('x'))); assert.equal(t.g.bring('x', 5, 'b', t.now), true, 'b is still here'); assert.equal(t.g.seats.has('b'), true);
});
test('tokens: no loan, no bet by the house and no forced last spin; the payouts stay', () => {
  const t = bring({ a: 25, b: 7 }, { numbers: [17, 1, 1, 1, 1, 1, 1, 1] }); assert.equal(t.bet('a', 'n17', 2), null); t.until('result'); assert.equal(t.chips('a'), 23 + 72); assert.deepEqual([t.chips('b'), t.seat('b').auto, t.seat('b').bets.length], [7, 0, 0]);
  t.nextRound(); t.bet('b', 'black', 7); t.nextRound(); assert.deepEqual([t.chips('b'), t.seat('b').loan], [0, 0]); while (t.g.round < 8) t.nextRound();
  assert.equal(t.g.chaos(), null); assert.equal(t.seat('a').mustStake, 0); assert.equal(t.done('a'), null); t.until('finished'); assert.deepEqual([t.chips('a'), t.chips('b')], [95, 0]);
  const { final } = t.g.tvState(t.now); assert.deepEqual(final, { places: [{ ids: ['a'], place: 1 }, { ids: ['b'], place: 2 }], report: false }, 'no points for the places');
});
test('tokens: a golden number still pays 72x', () => {
  const t = bring({ a: 10 }, { numbers: [0, 0, 30] }); t.nextRound(); t.nextRound(); assert.equal(t.g.chaos(), 'golden'); t.bet('a', 'n30', 10); t.until('result'); assert.equal(t.chips('a'), 720);
});
test('tokens: the game ends when nobody has chips left, and never begins without any', () => {
  const t = bring({ a: 5, b: 5 }, { numbers: [1, 1] }); t.bet('a', 'black', 5); t.nextRound(); assert.equal(t.g.round, 2); assert.equal(t.bet('a', 'red', 1), 'chips');
  t.bet('b', 'black', 5); assert.equal(t.done('b'), null); assert.equal(t.g.msLeft(t.now), TIMES.done, 'nobody waits for a, who has nothing'); t.until('result'); t.wait(TIMES.result); assert.equal(t.g.phase, 'finished'); assert.equal(t.g.round, 2);
  assert.equal(bring({}).g.phase, 'finished'); assert.equal(bring({ a: 0 }).g.phase, 'finished'); assert.equal(bring({ stranger: 9 }).g.phase, 'finished');
  const left = bring({ a: 5 }); left.set(p => p.splice(0, 1)); assert.equal(left.g.msLeft(left.now), TIMES.done, 'a table everybody left'); left.until('finished'); assert.equal(left.g.tvState(left.now).players[0].total, 5, 'their chips are still theirs');
  const away = bring({ a: 5 }); away.set(p => { p[0].here = false; }); assert.equal(away.g.msLeft(away.now), TIMES.bets, 'a phone that dropped gets its time');
});
