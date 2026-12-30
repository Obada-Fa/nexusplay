// Token Night: every row of the rules table in docs/TOKEN-NIGHT.md, the balances that are remembered, and who gets a seat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import ts from 'typescript';
registerHooks({
  resolve: (id, ctx, next) => next(id.startsWith('@/') ? new URL(`../src/${id.slice(2)}.ts`, import.meta.url).href : ctx.parentURL?.includes('/src/l') && /^\.\.?\//.test(id) && !/\.(ts|js)$/.test(id) ? `${id}.ts` : id, ctx),
  load: (url, ctx, next) => !url.includes('/src/l') || url.endsWith('.js') ? next(url, ctx) : { format: 'module', shortCircuit: true, source: ts.transpileModule(readFileSync(new URL(url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText },
});
const { Betting, BuyIn, earnings, inLine, mostBuy, NIGHT, payout, pays, seatsOf, totalOf } = await import('../src/lib/night.ts');
const { Evening } = await import('../src/lib/evening.ts');
const { GAMES } = await import('../src/lib/games.ts');
const solo = (...ids) => ids.map((id, i) => ({ ids: [id], place: i + 1 })), P = id => ({ id, name: `N${id}`, color: '#112233', joinedAt: 0, tag: `tag-${id}` });
const ids = [...'abcdefgh'], open = (game = 'pong', order = ids, away = []) => new Betting(7, game, order, away, 1000);
const on = (who, own = 0, done = false, round = 7) => ({ round, on: who, own, done });
const bets = o => new Map(Object.entries(o).map(([id, [who, own = 0]]) => [id, { on: who, own }]));
const nets = (sides, o, rate = 2) => Object.fromEntries([...payout(sides, bets(o), rate)].filter(([, c]) => c.bet).map(([id, c]) => [id, [c.bet.outcome, c.bet.net]]));
const night = (who = ids, now = 1e12) => { const e = new Evening(); for (const id of who) e.arrive(P(id)); e.choose('tokens', now); return e; }, total = e => Object.fromEntries(e.guests.map(g => [g.id, g.points]));

test('earnings: 30 for first, 15 for second with three or more sides, teammates split, ties share the average, whole numbers', () => {
  const list = sides => Object.fromEntries(earnings(sides));
  assert.deepEqual([NIGHT.start, NIGHT.first, NIGHT.second, NIGHT.free, NIGHT.own], [50, 30, 15, 5, 5]);
  assert.deepEqual(list(solo('a', 'b')), { a: 30, b: 0 }); assert.deepEqual(list(solo('a', 'b', 'c', 'd')), { a: 30, b: 15, c: 0, d: 0 });
  assert.deepEqual(list([{ ids: ['a', 'b'], place: 1 }, { ids: ['c'], place: 2 }]), { a: 15, b: 15, c: 0 });
  assert.deepEqual(list([{ ids: ['a'], place: 1 }, { ids: ['b'], place: 1 }]), { a: 15, b: 15 }, 'a draw'); assert.deepEqual(list([{ ids: ['a'], place: 1 }, { ids: ['b'], place: 1 }, { ids: ['c'], place: 3 }]), { a: 23, b: 23, c: 0 });
  assert.deepEqual(list([{ ids: ['a'], place: 1 }, { ids: ['b'], place: 2 }, { ids: ['c'], place: 2 }]), { a: 30, b: 8, c: 8 });
  assert.deepEqual(list([{ ids: [], place: 1 }, { ids: ['a'], place: 2 }]), {}, 'alone against the computer'); assert.deepEqual(list([]), {});
  assert.deepEqual(list([{ ids: [], place: 1 }, { ids: ['a'], place: 2 }, { ids: ['b'], place: 3 }]), { a: 30, b: 0 }, 'computers take no place, and are no third side');
});
test('seats: four in five of the games, everybody in the rest; longest since they played first, then who joined first', () => {
  assert.deepEqual(GAMES.filter(g => seatsOf(g.id) === 4).map(g => g.id).sort(), ['polarbash', 'pong', 'rhythm', 'tower', 'worms']); assert.equal(seatsOf('snake'), Infinity);
  assert.deepEqual(inLine([{ id: 'a', turn: 2, joinedAt: 1 }, { id: 'b', turn: 1, joinedAt: 9 }, { id: 'c', turn: 1, joinedAt: 5 }, { id: 'new', turn: 0, joinedAt: 99 }]), ['new', 'c', 'b', 'a']);
  assert.deepEqual(open().playing, ['a', 'b', 'c', 'd']); assert.deepEqual(open('dash').playing, ids);
  const r = open('worms', ids, ['b']); assert.deepEqual(r.playing, ['a', 'c', 'd', 'e'], 'a phone that is away is passed over'); r.arrive('b'); assert.deepEqual(r.playing, ['a', 'b', 'c', 'd']);
  r.drop('a'); r.leave('c'); r.arrive('late'); assert.deepEqual(r.close().order, ['b', 'd', 'e', 'f', 'g', 'h', 'late', 'a']);
});
test('pays: 2x with two sides or two people, otherwise 3x; fixed when the betting opens', () => {
  assert.deepEqual([pays('pong', 4), pays('tower', 4), pays('dash', 2), pays('dash', 3), pays('worms', 4), pays('polarbash', 1)], [2, 2, 2, 3, 3, 2]);
  const r = open('dash', ['a', 'b', 'c']); assert.equal(r.rate, 3); r.leave('c'); assert.equal(r.rate, 3); assert.equal(open('dash', ['a', 'b', 'c'], ['c']).rate, 2);
});
test('winning: the person backed is on a side with first place; net is (free + own) x pays - own, or - own', () => {
  const teams = [{ ids: ['a', 'b'], place: 2 }, { ids: ['c', 'd'], place: 1 }];
  assert.deepEqual(nets(teams, { e: ['c', 5], f: ['d'], g: ['a', 3], h: ['b'], c: ['c', 5], a: ['a', 5] }), { e: ['won', 15], f: ['won', 10], g: ['lost', -3], h: ['lost', 0], c: ['won', 15], a: ['lost', -5] });
  assert.deepEqual(nets(solo('a', 'b', 'c'), { a: ['a', 5], b: ['b', 5] }, 3), { a: ['won', 25], b: ['lost', -5] });
  assert.deepEqual(nets([{ ids: ['a'], place: 1 }, { ids: ['b'], place: 1 }, { ids: ['c'], place: 3 }], { a: ['a'], b: ['b'], c: ['c', 1] }, 3), { a: ['won', 15], b: ['won', 15], c: ['lost', -1] }, 'level on first place: both win');
  assert.deepEqual(nets([{ ids: [], place: 1 }, { ids: ['a'], place: 2 }, { ids: ['b'], place: 3 }], { e: ['a'] }), { e: ['won', 10] }, 'first of the people, as with the earnings');
  const all = payout(teams, bets({ c: ['c', 5], e: ['a', 2] }), 2); assert.equal(totalOf(all.get('c')), 30); assert.equal(totalOf(all.get('e')), -2); assert.equal(all.get('d').bet, null); assert.deepEqual([all.get('d').place, all.get('a').place, all.get('e').place], [1, 2, 0]);
});
test('money back: a draw, no result, somebody who did not play, and whoever backed another person and then played', () => {
  assert.deepEqual(nets([{ ids: ['a'], place: 1 }, { ids: ['b'], place: 1 }], { a: ['a', 5], e: ['b', 5] }), { a: ['back', 0], e: ['back', 0] });
  assert.deepEqual(nets([], { e: ['b', 5] }), { e: ['back', 0] }); assert.deepEqual(nets(solo('a'), { a: ['a', 5] }), { a: ['back', 0] }, 'only computers left');
  assert.deepEqual(nets(solo('a', 'e'), { f: ['b', 5], e: ['a', 5], a: ['a', 5] }), { f: ['back', 0], e: ['back', 0], a: ['won', 15] });
});
test('limits: one bet each, changed until it closes; own part a whole number from 0 to 5 and never more than the balance; players only themselves', () => {
  const r = open(), put = (id, bet, balance = 50) => r.place(id, bet, balance);
  assert.ok(put('e', on('a', 5))); assert.ok(put('e', on('b', 2))); assert.deepEqual([r.bets.size, r.betOf('e')], [1, { on: 'b', own: 2, done: false }]);
  for (const own of [-1, 6, 1.5, '3', NaN, null, undefined]) assert.equal(put('e', { ...on('a'), own }), false, String(own));
  assert.equal(put('f', on('a', 4), 3), false); assert.ok(put('f', on('a', 3), 3)); assert.ok(put('g', on('a', 0), 0), 'the free tokens need no balance');
  assert.equal(put('a', on('b')), false); assert.ok(put('a', on('a', 5))); assert.equal(put('e', on('h')), false, 'h does not play'); assert.equal(put('e', on('nobody')), false);
  assert.equal(put('e', on('a', 5, false, 6)), false, 'the last round'); assert.equal(put('stranger', on('a')), false); r.drop('h'); assert.equal(put('h', on('a')), false);
  assert.deepEqual(r.betOf('e'), { on: 'b', own: 2, done: false }, 'nothing of that changed it'); assert.ok(put('e', on(null, 5, true))); assert.deepEqual(r.betOf('e'), { on: null, own: 0, done: true });
  assert.deepEqual([...r.close().bets], [['f', { on: 'a', own: 3 }], ['g', { on: 'a', own: 0 }], ['a', { on: 'a', own: 5 }]], 'no bet is no bet');
});
test('a bet on somebody who drops does not count, and does again when they are back in time', () => {
  const r = open(); r.place('f', on('a', 5, true), 50); r.place('e', on('b', 5, true), 50); r.drop('a');
  assert.deepEqual(r.betOf('f'), { on: null, own: 0, done: false }); assert.deepEqual(r.mayBack('e'), ['e'], 'e plays now, so the bet on b is off'); assert.equal(r.close().bets.size, 0);
  r.arrive('a'); assert.deepEqual([...r.close().bets.keys()], ['f', 'e']);
});
test('closing: after 20 seconds, or 3 after everybody here is done', () => {
  const r = open('pong', ['a', 'b', 'c'], ['c']); assert.equal(r.left(1000), 20000); assert.equal(r.left(9000), 12000); assert.equal(r.left(21000), 0); assert.equal(r.left(99000), 0);
  r.place('a', on('a', 0, true), 50); assert.equal(r.left(5000), 16000); r.place('b', on(null, 0, true), 50); assert.equal(r.left(6000), 3000); assert.equal(r.left(8000), 1000, 'c is away and holds up nobody');
  r.place('a', on('a', 1), 50); assert.equal(r.left(8500), 12500, 'changed again'); r.place('a', on('a', 1, true), 50); assert.equal(r.left(9000), 3000); r.arrive('c'); assert.equal(r.left(9100), 11900); r.drop('c'); assert.equal(r.left(20500), 500, 'never later than 20 seconds');
});
test('balances: 50 each, latecomers 50 before the first game and then level with the lowest who is here', () => {
  const e = night(['a', 'b', 'c']); e.arrive(P('d')); assert.deepEqual(total(e), { a: 50, b: 50, c: 50, d: 50 }); assert.deepEqual(e.board().rows.map(r => [r.id, r.points, r.place]), [['a', 50, 1], ['b', 50, 1], ['c', 50, 1], ['d', 50, 1]], 'on the TV from the start');
  const sides = solo('a', 'b'); e.pay('DashZone', payout(sides, bets({ c: ['b', 5], d: ['a', 5] }), 2), new Set(['a', 'b'])); assert.deepEqual(total(e), { a: 80, b: 50, c: 45, d: 65 });
  assert.deepEqual(e.guests.map(g => [g.gained, g.turn, g.games]), [[30, 1, 1], [0, 1, 1], [-5, 0, 0], [15, 0, 0]]); assert.equal(e.games, 1); assert.equal(e.last, 'DashZone');
  e.arrive(P('late')); assert.equal(total(e).late, 45); e.leave('c'); e.leave('late'); e.arrive(P('later')); assert.equal(total(e).later, 50, 'c went home'); e.arrive(P('c')); assert.equal(total(e).c, 45, 'nobody gets new tokens by coming back');
  e.arrive({ ...P('c2'), tag: 'tag-late' }); assert.equal(total(e).c2, 45);
  e.guests[0].points = 3; e.pay('x', new Map([['a', { earned: 0, place: 2, bet: { on: 'a', own: 5, outcome: 'lost', net: -5 } }]]), new Set()); assert.equal(total(e).a, 0, 'never below nothing');
});
test('the mode: asked once, kept over a reload, again after a new evening or 12 hours; changing it starts over', () => {
  const now = 1e12, e = new Evening(); e.load(null); assert.equal(e.mode, null); for (const id of 'ab') e.arrive(P(id)); e.choose('tokens', now); e.pay('x', payout(solo('a', 'b'), new Map(), 2), new Set('ab'), now);
  const again = new Evening(); again.load(e.toString(), now + 1000); assert.deepEqual([again.mode, total(again), again.guests.map(g => g.turn), again.board().mode], ['tokens', { a: 80, b: 50 }, [1, 1], 'tokens']);
  const next = new Evening(); next.load(e.toString(), now + 13 * 3600e3); assert.deepEqual([next.mode, next.guests.length], [null, 0]); assert.equal(e.expire(now + 1000), false); assert.equal(e.expire(now + 13 * 3600e3), true); assert.equal(e.mode, null);
  e.choose('tokens'); e.choose('points'); assert.deepEqual([total(e), e.board().rows.length], [{ a: 0, b: 0 }, 0]); e.report('x', solo('a', 'b')); assert.deepEqual(total(e), { a: 10, b: 2 }); e.reset(); assert.equal(e.mode, null);
  const old = new Evening(); old.load(JSON.stringify({ at: now, games: 2, guests: [{ id: 'a', points: 12, games: 2, gained: 10 }] }), now); assert.deepEqual([old.mode, old.guests[0].points], ['points', 12], 'saved before there was a choice'); old.load('{"games":0}', now); assert.equal(old.mode, null);
});
test('what somebody wrote into the storage is brought back to what is possible', () => {
  const load = s => { const e = new Evening(); e.load(JSON.stringify({ at: Date.now(), games: 3, mode: 'tokens', ...s })); return e; };
  for (const mode of ['TOKENS', 1, null, {}, ['tokens']]) assert.equal(load({ mode }).mode, 'points');
  const g = load({ guests: [{ id: 'a', points: -5, gained: -900, turn: 99, games: -1 }, { id: 'b', points: 1e99, gained: 1e9, turn: 'x' }, { id: 'c', points: 7.4, gained: 45, turn: 2 }, { id: 'c', points: 5 }, null] }).guests;
  assert.deepEqual(g.map(x => [x.points, x.gained, x.turn, x.games]), [[0, -5, 3, 0], [99999, 99999, 0, 0], [7, 45, 2, 0]]);
  assert.equal(load({ mode: 'points', guests: [{ id: 'a', gained: 45 }] }).guests[0].gained, 10, 'points stay points');
});
test('the games with four seats give them to the first four of the line-up', async () => {
  const [{ PongEngine }, { PolarEngine }, { WormsEngine }, { Show }, { Table }] = await Promise.all(['pong/engine', 'polar/engine', 'worms/engine', 'rhythm/show', 'tower/table'].map(f => import(`../src/lib/${f}.ts`)));
  for (const n of [4, 5, 8]) {
    const order = [...'hcfaebgd'].slice(0, n), first = order.slice(0, 4).sort(), seated = {};
    const pong = new PongEngine(); for (const id of order) pong.addPlayer(P(id)); pong.start(); seated.pong = [...pong.left.paddles, ...pong.right.paddles].map(p => p.id);
    const polar = new PolarEngine(); for (const id of order) polar.addPlayer(P(id)); seated.polar = polar.humans().map(b => b.playerId);
    const worms = new WormsEngine(); for (const id of order) worms.addPlayer(P(id)); seated.worms = worms.seatedHumans().map(h => h.player.id); worms.startMatch(); assert.deepEqual(worms.teams.map(t => t.playerId).sort(), first);
    const show = new Show(); for (const id of order) show.addPlayer(P(id)); seated.rhythm = show.snapshot().seats.map(p => p.id);
    const table = new Table(); table.sync(order.map(P), new Set()); seated.tower = table.seats.map(s => s.id);
    for (const [game, who] of Object.entries(seated)) assert.deepEqual([...who].sort(), first, `${game} with ${n}`);
  }
});
test('one game of the night on the TV: bets, who backs whom, the game, its results, who won what', async () => {
  const { NightFlow } = await import('../src/lib/night-flow.ts'), flow = new NightFlow(), people = [...'abcde'].map((id, i) => ({ ...P(id), joinedAt: i })), none = new Set(), all = [...'abcde'];
  for (const p of people) flow.evening.arrive(p); assert.equal(flow.open(2, 'pong', people, none, 0), false, 'points: no bets'); flow.evening.choose('tokens');
  assert.equal(flow.open(2, 'pong', people, new Set('bcde'), 0), false, 'one person here'); assert.equal(flow.open(2, 'pong', people, none, 0), true); const first = flow.view(all, 0);
  assert.deepEqual([first.phase, first.msLeft, first.pays, flow.playing()], ['bets', 20000, 2, ['a', 'b', 'c', 'd']]); const bet = (id, who, own = 0, done = true) => flow.bet(id, { round: first.round, on: who, own, done });
  assert.ok(bet('e', 'a', 5)); assert.ok(bet('b', 'b', 2)); assert.equal(bet('c', 'a'), false); assert.deepEqual(flow.view(all, 10).people[4].bet, { on: 'a', own: 5, done: true });
  assert.equal(flow.skip(500), '', 'not with the press that chose the game'); assert.equal(flow.tick(19999), ''); assert.equal(flow.tick(20000), 'changed'); assert.equal(flow.phase, 'reveal'); assert.equal(bet('c', 'c'), false, 'closed'); assert.equal(flow.tick(23999), ''); assert.equal(flow.tick(24000), 'start'); assert.deepEqual([flow.phase, flow.order, flow.index], ['', all, 2]);
  assert.deepEqual(total(flow.evening), { a: 50, b: 50, c: 50, d: 50, e: 50 }, 'no stake is taken before the end');
  const sides = [{ ids: ['a', 'b'], place: 1 }, { ids: ['c', 'd'], place: 2 }]; assert.equal(flow.settle('PongArena', sides, 60000), true); assert.deepEqual(total(flow.evening), { a: 65, b: 77, c: 50, d: 50, e: 65 });
  assert.equal(flow.settle('PongArena', sides, 61000), false, 'a rematch gives nothing'); assert.equal(flow.tick(63999), ''); assert.equal(flow.tick(64000), 'lobby'); flow.lobby(64000);
  assert.deepEqual([flow.phase, flow.view(all, 64000).people[4].change], ['payout', { earned: 0, place: 0, chips: null, bet: { name: 'Na', own: 5, net: 15, outcome: 'won' } }]); assert.equal(flow.skip(65000), 'changed'); assert.equal(flow.phase, '');
  flow.open(4, 'worms', people, none, 0); assert.deepEqual(flow.playing(), ['e', 'a', 'b', 'c'], 'whoever sat out is first'); assert.ok(flow.view(all, 0).round > first.round, 'an old bet can not end up here'); assert.equal(flow.bet('d', { round: first.round, on: 'e', own: 0, done: true }), false);
  assert.ok(flow.bet('d', { round: flow.view(all, 0).round, on: 'e', own: 5, done: true })); flow.skip(1000); flow.skip(2000); flow.lobby(3000); assert.deepEqual([flow.phase, total(flow.evening).d, flow.settle('WormBlitz', solo('a'), 4000)], ['', 50, false], 'a stopped game costs nothing');
  flow.open(1, 'dash', people, none, 0); assert.equal(flow.playing(), null, 'everybody'); assert.equal(flow.skip(1000), 'start', 'no bets, nothing to show'); assert.equal(flow.settle('DashZone', solo('a', 'b'), 5000), true, 'and it still earns'); assert.equal(total(flow.evening).a, 95);
});
test('the words: signs, what a bet can do, and what a game changed for you', async () => {
  const { signed, stakes, story, tokens } = await import('../src/look/night-words.ts'), bet = (outcome, own, net, name = 'Mia') => ({ name, own, net, outcome });
  assert.deepEqual([signed(5), signed(-5), signed(0), tokens(1), tokens(0)], ['+5', '−5', '0', '1 token', '0 tokens']); assert.equal(stakes(3, 2), 'Right: +13. Wrong: −3.'); assert.equal(stakes(0, 3), 'Right: +15. Wrong: you lose nothing.');
  assert.deepEqual(story(null, 'Bo'), ['You sat this one out, without a bet.']); assert.deepEqual(story({ earned: 15, place: 1, bet: bet('won', 5, 15, 'Bo') }, 'Bo'), ['1st place: +15.', 'Your bet on yourself was right: +15.']);
  assert.deepEqual(story({ earned: 0, place: 0, bet: bet('lost', 3, -3) }, 'Bo'), ['Your bet on Mia was wrong: −3.']); assert.deepEqual(story({ earned: 0, place: 0, bet: bet('lost', 0, 0) }, 'Bo'), ['Your bet on Mia was wrong: it was a free one.']);
  assert.deepEqual(story({ earned: 15, place: 1, bet: bet('back', 5, 0, 'Bo') }, 'Bo'), ['1st place: +15.', "Your bet on yourself doesn't count. You keep your tokens."]); assert.deepEqual(story({ earned: 0, place: 3, bet: null }, 'Bo'), ['3rd place: no tokens.']);
});

// Roulette with the tokens of the evening.
const seats = o => Object.entries(o).map(([id, total]) => ({ id, total })), at = (gameId, phase, o) => ({ gameId, phase, players: seats(o) });
const reload = e => { const next = new Evening(); next.load(e.toString()); return next; };
/** The flow of an evening whose people take `buys` to the table, up to the moment the game starts. */
async function tabled(buys, who = [...'abcd']) {
  const { NightFlow } = await import('../src/lib/night-flow.ts'), flow = new NightFlow(), people = who.map((id, i) => ({ ...P(id), joinedAt: i }));
  for (const p of people) flow.evening.arrive(p); flow.evening.choose('tokens');
  assert.ok(flow.open(11, 'roulette', people, new Set(), 0)); const { round } = flow.view(who, 0);
  for (const [id, chips] of Object.entries(buys)) assert.ok(flow.buy(id, { round, chips, done: true }), `${id} ${chips}`);
  return { flow, people, round, who };
}
test('buy-in: whole numbers from 0 to half the balance, rounded down, changed until it closes', () => {
  assert.deepEqual([0, 1, 2, 3, 51, 1e6].map(mostBuy), [0, 0, 1, 1, 25, 50000]);
  const r = new BuyIn(7, ids, ['c'], 1000), put = (id, chips, balance = 51, more = {}) => r.place(id, { round: 7, chips, done: false, ...more }, balance);
  assert.ok(put('a', 25)); assert.ok(put('a', 4)); assert.deepEqual(r.buyOf('a'), { chips: 4, done: false }); assert.ok(put('b', 0, 1));
  for (const chips of [26, -1, 1.5, '3', NaN, null, undefined, Infinity]) assert.equal(put('a', chips), false, String(chips));
  assert.equal(put('a', 1, 51, { round: 6 }), false, 'the last round'); assert.equal(put('stranger', 1), false); assert.equal(put('c', 1), false, 'away'); assert.deepEqual(r.buyOf('a'), { chips: 4, done: false });
  put('d', 9); r.leave('d'); assert.deepEqual([...r.close()], [['a', 4]], 'whoever takes nothing or left is not at the table; Done is not needed');
});
test('buy-in: closes after 20 seconds, 3 after everybody here is done, or when the main remote goes on', async () => {
  const r = new BuyIn(7, ['a', 'b', 'c'], ['c'], 1000), done = (id, chips, now) => { r.place(id, { round: 7, chips, done: true }, 50); return r.left(now); };
  assert.equal(r.left(1000), 20000); assert.equal(done('a', 5, 2000), 19000); assert.equal(done('b', 0, 5000), 3000); r.arrive('c'); assert.equal(r.left(5100), 15900); assert.equal(r.left(21000), 0);
  const { flow, who, round } = await tabled({ a: 25, b: 0 }); assert.equal(flow.phase, 'buyin'); assert.equal(flow.buying, true); assert.equal(flow.playing(), null);
  assert.deepEqual(flow.view(who, 0).people.map(p => p.buy), [{ chips: 25, done: true }, { chips: 0, done: true }, null, null]);
  assert.equal(flow.bet('c', { round, on: 'c', own: 0, done: true }), false, 'no bets'); assert.equal(flow.skip(500), ''); assert.equal(flow.skip(1000), 'changed'); assert.equal(flow.phase, 'reveal'); assert.equal(flow.buy('c', { round, chips: 5, done: true }), false, 'closed');
  assert.deepEqual(flow.view(who, 1000).people.map(p => p.buy?.chips), [25, 0, 0, 0]); assert.equal(flow.tick(4999), ''); assert.equal(flow.tick(5000), 'start'); assert.deepEqual(flow.sit(), { a: 25 }); assert.equal(flow.sit(), null, 'once'); assert.equal(flow.buying, false);
  assert.deepEqual(total(flow.evening), { a: 50, b: 50, c: 50, d: 50 }, 'nothing is taken yet');
});
test('buy-in: if nobody brings anything there is no game; one person can play, an empty room or Just play has none', async () => {
  const { flow } = await tabled({ a: 0 }); flow.skip(1000); assert.equal(flow.phase, 'reveal'); assert.equal(flow.tick(5000), 'changed'); assert.deepEqual([flow.phase, flow.buying, flow.sit(), flow.evening.table, flow.evening.games], ['', false, null, null, 0]);
  const gone = await tabled({ a: 5 }); gone.flow.skip(1000); gone.flow.leave('a'); assert.equal(gone.flow.tick(5000), 'changed', 'the only one left the room');
  assert.ok((await tabled({ a: 5 }, ['a'])).flow); assert.equal(flow.open(11, 'roulette', [{ ...P('a') }], new Set('a'), 0), false); flow.evening.choose('points'); assert.equal(flow.open(11, 'roulette', [{ ...P('a') }], new Set(), 0), false);
});
test('the end of the table: each balance changes by what is left minus what was brought, once per game, without 30 for the winner', async () => {
  const { flow, who } = await tabled({ a: 25, b: 20, c: 10 }); flow.skip(1000); flow.tick(5000); flow.sit();
  assert.equal(flow.table(at('g1', 'bets', { a: 25, b: 20, c: 10, d: 0 }), 6000), 'changed'); assert.equal(flow.table(at('g1', 'bets', { a: 25, b: 20, c: 10, d: 0 }), 6100), '', 'nothing new to save');
  assert.equal(flow.table(at('g1', 'result', { a: 95, b: 0, c: 8, d: 0 }), 7000), 'changed'); assert.deepEqual(total(flow.evening), { a: 50, b: 50, c: 50, d: 50 });
  const end = at('g1', 'finished', { a: 95, b: 0, c: 8, d: 0 }); assert.equal(flow.table(end, 8000), 'changed'); assert.equal(flow.phase, 'over'); const after = { a: 120, b: 30, c: 48, d: 50 }; assert.deepEqual(total(flow.evening), after);
  assert.equal(flow.table(end, 8100), ''); assert.equal(flow.settle('SpinRoyale', solo('a', 'b'), 8200), false); assert.equal(flow.tick(12000), 'lobby'); flow.lobby(12000); assert.equal(flow.phase, 'payout'); assert.deepEqual(total(flow.evening), after); assert.equal(flow.evening.games, 1); assert.equal(flow.evening.last, 'SpinRoyale');
  assert.deepEqual(flow.view(who, 12000).people.map(p => p.change), [{ earned: 70, place: 1, bet: null, chips: { in: 25, out: 95 } }, { earned: -20, place: 3, bet: null, chips: { in: 20, out: 0 } }, { earned: -2, place: 2, bet: null, chips: { in: 10, out: 8 } }, null]);
  flow.tick(21000); assert.equal(flow.table(end, 22000), 'lobby', 'the finished game is still on the server, but it was paid'); assert.deepEqual(total(flow.evening), after);
  const again = reload(flow.evening); assert.equal(again.watch('g1', seats({ a: 95 })), null); again.sit(new Map([['a', 60]])); assert.equal(again.watch('g1', seats({ a: 0 })), null, 'an old state does not touch the next game'); assert.equal(again.watch('g2', seats({ a: 61 })), true); assert.equal(again.watch('g3', seats({ a: 0 })), null);
});
test('a stopped game gives back the last total; one in which nothing changed is no game; a restart begins with a new buy-in', async () => {
  const { flow, people, who } = await tabled({ a: 25, b: 20 }); flow.skip(1000); flow.tick(5000); flow.sit(); flow.table(at('g1', 'result', { a: 0, b: 60 }), 6000);
  flow.lobby(7000); assert.deepEqual(total(flow.evening), { a: 25, b: 90, c: 50, d: 50 }); assert.equal(flow.phase, 'payout'); flow.clear(); flow.lobby(7500); assert.deepEqual([flow.phase, total(flow.evening).b], ['', 90], 'once');
  assert.ok(flow.open(11, 'roulette', people, new Set(), 8000)); const { round } = flow.view(who, 8000); assert.equal(flow.buy('a', { round, chips: 13, done: true }), false, 'half of what is left now'); assert.ok(flow.buy('b', { round, chips: 45, done: true }));
  flow.skip(9000); flow.tick(13000); assert.deepEqual(flow.sit(), { b: 45 }); flow.lobby(14000); assert.deepEqual([flow.phase, total(flow.evening).b, flow.evening.games], ['', 90, 1], 'stopped before a word from the server');
});
test('a reload in the middle of the game neither loses nor doubles tokens, and a phone with a new number keeps its place', async () => {
  const { NightFlow } = await import('../src/lib/night-flow.ts'), { flow } = await tabled({ a: 25, b: 20 }); flow.skip(1000); flow.tick(5000); flow.sit();
  const early = reload(flow.evening); assert.deepEqual(early.table, flow.evening.table); early.rise('SpinRoyale', false); assert.deepEqual(total(early), { a: 50, b: 50, c: 50, d: 50 }, 'the server never got the game');
  flow.table(at('g1', 'result', { a: 5, b: 40 }), 6000); const page = new NightFlow(reload(flow.evening)); for (const id of 'abcd') page.evening.arrive(P(id)); assert.deepEqual(total(page.evening), { a: 50, b: 50, c: 50, d: 50 });
  assert.equal(page.table(at('g1', 'bets', { a: 5, b: 40 }), 100), ''); page.evening.leave('b'); page.evening.arrive({ ...P('b2'), tag: 'tag-b' }); assert.equal(page.table(at('g1', 'finished', { a: 5, b: 41 }), 200), 'changed'); assert.deepEqual(total(page.evening), { a: 30, b2: 71, c: 50, d: 50 });
  const last = new NightFlow(reload(page.evening)); assert.equal(last.table(at('g1', 'finished', { a: 5, b: 41 }), 0), 'lobby'); last.lobby(0); assert.deepEqual([last.phase, total(last.evening)], ['', { a: 30, b2: 71, c: 50, d: 50 }]);
  const lost = reload(flow.evening); lost.rise('SpinRoyale', false); assert.deepEqual(total(lost), { a: 30, b: 70, c: 50, d: 50 }, 'the server was restarted: what the TV saw last');
});
test('a table in the storage is brought back to what is possible, and a new evening has none', () => {
  const load = (table, more = {}) => { const e = new Evening(); e.load(JSON.stringify({ at: Date.now(), games: 1, mode: 'tokens', guests: [{ id: 'a', points: 50 }, { id: 'b', points: 1 }], table, ...more })); return e; }, k = (more = {}) => ({ id: 'a', seat: 'a', in: 20, left: 30, ...more });
  assert.deepEqual(load({ game: 'g', stakes: [k()] }).table, { game: 'g', stakes: [k()] });
  for (const bad of [null, 5, 'x', [], {}, { stakes: 'x' }, { stakes: [null, 7, {}] }, { stakes: [k({ id: 'z' })] }, { stakes: [k({ in: 0 })] }, { stakes: [k({ in: -5 })] }, { stakes: [k({ in: '9' })] }, { stakes: [k({ seat: 4 })] }, { stakes: [k({ id: 'b', seat: 'b' })] }]) assert.equal(load(bad).table, null, JSON.stringify(bad));
  assert.deepEqual(load({ game: 7, stakes: [k({ in: 9999, left: 1e99 }), k(), k({ id: 'b' })] }).table, { game: '', stakes: [k({ in: 25, left: 99999 })] });
  assert.equal(load({ game: 'g', stakes: [k()] }, { paid: 'g' }).table, null, 'paid already'); assert.equal(load({ game: 'g', stakes: [k()] }, { mode: 'points' }).table, null);
  const rich = load({ game: 'g', stakes: [k({ left: 99999 })] }); rich.rise('x', true); assert.equal(total(rich).a, 99999); const e = load({ game: 'g', stakes: [k()] }); e.arrive(P('a')); e.choose('tokens'); assert.equal(e.table, null); assert.equal(e.rise('x', false), null);
});
test('the words at the roulette table', async () => {
  const { story, taking } = await import('../src/look/night-words.ts'); assert.deepEqual([taking(0), taking(1), taking(25)], ['Just watch', 'Take 1 token to the table', 'Take 25 tokens to the table']);
  assert.deepEqual(story({ earned: -5, place: 2, bet: null, chips: { in: 25, out: 20 } }, 'Bo', true), ['You took 25 tokens to the table and left with 20.']); assert.deepEqual(story(null, 'Bo', true), ['You brought no tokens to the table.']);
  const { rulesOf, RULES } = await import('../src/lib/rules.ts'); assert.deepEqual([rulesOf('roulette', true), rulesOf('roulette', false), rulesOf('pong', true)], ['roulette-tokens', 'roulette', 'pong']); assert.ok(!/loan|lend|get 50|red/i.test(RULES['roulette-tokens'].lines(8).join(' ')));
});
test('the end of the night: most tokens wins, level tokens share it; it waits for the main remote and changes nothing', async () => {
  const { NightFlow } = await import('../src/lib/night-flow.ts'), flow = new NightFlow(), people = [...'abc'].map((id, i) => ({ ...P(id), joinedAt: i })); for (const p of people) flow.evening.arrive(p); assert.equal(flow.finish(0), false, 'no Token Night'); flow.evening.choose('tokens'); assert.equal(flow.finish(0), false, 'no game yet');
  flow.settle('DashZone', solo('b', 'a', 'c'), 0); assert.equal(flow.finish(10), false, 'not over the results'); flow.lobby(5000); flow.tick(99999); const before = total(flow.evening); assert.equal(flow.finish(100000), true);
  const view = flow.view([...'abc'], 100000); assert.deepEqual([view.phase, view.msLeft, view.people.map(p => [p.place, p.balance])], ['final', 0, [[2, 65], [1, 80], [3, 50]]]); assert.equal(flow.tick(9e9), '', 'it stays'); assert.equal(flow.skip(100300), ''); assert.equal(flow.skip(101000), 'changed'); assert.deepEqual([flow.phase, total(flow.evening)], ['', before]);
  flow.evening.guests[0].points = 80; assert.deepEqual([...'abc', 'x'].map(id => flow.evening.placeOf(id)), [1, 1, 3, 0]); flow.evening.sit(new Map([['a', 5]])); assert.equal(flow.finish(200000), false, 'tokens on the roulette table');
});
