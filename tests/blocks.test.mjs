import test from 'node:test';
import assert from 'node:assert/strict';
import { BlocksEngine, BLOCKS, KEYBOARD } from '../src/lib/blocks/engine.ts';
import { ANGLE, SWIPE, dirOf, drag, move } from '../src/lib/blocks/input.ts';
import { BLOCKS_SNAKE } from '../src/lib/places.ts';
import { points } from '../src/lib/evening.ts';
import { GAMES } from '../src/lib/games.ts';
import { GAME_COUNT } from '../src/lib/game-count.js';

const P = id => ({ id, name: id.toUpperCase(), color: '#FF5A5F' });
const rng = (seed = 1) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const run = (g, ms) => { for (let t = 0; t < ms; t += 50) g.advance(50); };
/** A match with these players, counted down; food out of the way unless a test puts it somewhere. */
function started(...ids) {
  const g = new BlocksEngine(rng());
  for (const id of ids) g.addPlayer(P(id));
  run(g, BLOCKS.countdownMs);
  assert.equal(g.phase, 'playing'); clear(g);
  return g;
}
// Food far away in a corner, so that nobody eats by chance.
const clear = g => { g.food = Array.from({ length: 4 }, (_, i) => ({ x: 11 + i, y: 0 })); };
const place = (g, id, dir, ...cells) => Object.assign(g.snake(id), { dir, queue: [], body: cells.map(([x, y]) => ({ x, y })) });

test('one to eight snakes start apart, each with its own cells, and nothing moves before the countdown ends', () => {
  for (let n = 1; n <= 8; n++) {
    const g = new BlocksEngine(rng()), ids = [...'abcdefgh'].slice(0, n); for (const id of ids) g.addPlayer(P(id));
    assert.equal(g.phase, 'ready'); assert.equal(g.snakes.length, n); assert.equal(g.solo, n === 1);
    const cells = g.snakes.flatMap(s => s.body.map(c => `${c.x},${c.y}`)); assert.equal(new Set(cells).size, n * 3);
    for (const f of g.food) assert.ok(!g.snakes.some(s => s.body[0].y === f.y), 'no food in a starting row'); assert.equal(g.food.length, Math.max(1, Math.ceil(n / 2)));
    const heads = () => g.snakes.map(s => s.body[0].x).join(), before = heads(); run(g, BLOCKS.countdownMs - 100); assert.equal(heads(), before);
    run(g, 100); clear(g); run(g, 1000); assert.equal(g.alive.length, n, `${n} are all still there after a second`);
  }
});

test('nobody turns back into themselves, two quick turns are both remembered, no more', () => {
  const g = started('a', 'b'); place(g, 'a', 'right', [5, 5], [4, 5], [3, 5]);
  assert.equal(g.steer('a', 'left'), false); assert.equal(g.steer('a', 'right'), false);
  assert.equal(g.steer('a', 'up'), true); assert.equal(g.steer('a', 'down'), false, 'back into the turn before');
  assert.equal(g.steer('a', 'left'), true); assert.equal(g.steer('a', 'down'), false, 'only two');
  g.step(); assert.deepEqual(g.snake('a').body[0], { x: 5, y: 4 }); g.step(); assert.deepEqual(g.snake('a').body[0], { x: 4, y: 4 }); assert.ok(g.snake('a').alive);
});

test('food makes you longer and the game faster, down to the limit', () => {
  const g = started('a'); place(g, 'a', 'right', [5, 5], [4, 5], [3, 5]); g.food = [{ x: 6, y: 5 }];
  assert.equal(g.stepMs(), 155); g.step();
  assert.equal(g.snake('a').body.length, 4); assert.equal(g.snake('a').eaten, 1); assert.equal(g.stepMs(), 152); assert.equal(g.food.length, 1, 'new food'); assert.equal(g.status('a').eats, 1);
  g.snake('a').eaten = 99; assert.equal(g.stepMs(), 85);
});

test('walls, yourself and another snake end your round; your own tail that moves away does not', () => {
  for (const [dir, x, y] of [['left', 0, 5], ['right', 23, 5], ['up', 5, 0], ['down', 5, 15]]) {
    const g = started('a', 'b', 'c'); place(g, 'a', dir, [x, y]); g.step(); assert.equal(g.snake('a').alive, false, dir); assert.deepEqual(g.snake('a').body, [], 'it disappears'); assert.equal(g.status('a').role, 'out');
  }
  let g = started('a', 'b', 'c'); place(g, 'a', 'down', [5, 5], [4, 5], [4, 6], [5, 6], [6, 6]); g.step(); assert.equal(g.snake('a').alive, false, 'itself');
  g = started('a', 'b', 'c'); place(g, 'a', 'down', [5, 5], [4, 5], [4, 6], [5, 6]); g.step(); assert.equal(g.snake('a').alive, true, 'the tail is gone by then');
  g = started('a', 'b', 'c'); place(g, 'a', 'right', [5, 5], [4, 5]); place(g, 'b', 'down', [6, 5], [6, 4], [6, 3]); g.step(); assert.equal(g.snake('a').alive, false, 'another'); assert.equal(g.snake('b').alive, true);
});

test('heads meeting puts both out, on one cell and passing through each other', () => {
  let g = started('a', 'b', 'c'); place(g, 'a', 'right', [5, 5], [4, 5]); place(g, 'b', 'left', [7, 5], [8, 5]); g.food = [{ x: 6, y: 5 }]; g.step();
  assert.equal(g.snake('a').alive, false); assert.equal(g.snake('b').alive, false); assert.deepEqual(g.winners, ['c']); assert.equal(g.phase, 'roundover');
  g = started('a', 'b'); place(g, 'a', 'right', [5, 5], [4, 5], [3, 5]); place(g, 'b', 'left', [6, 5], [7, 5], [8, 5]); g.step(); assert.equal(g.alive.length, 0); assert.deepEqual(g.winners, []); assert.equal(g.seat('a').wins + g.seat('b').wins, 0, 'nobody');
});

/** Ends the round in favour of `winner` by putting the others into the wall. */
function win(g, winner) {
  clear(g); for (const s of g.alive) place(g, s.id, s.id === winner ? 'down' : 'left', s.id === winner ? [12, 2] : [0, g.snakes.indexOf(s)]);
  g.step();
}
const next = g => { run(g, BLOCKS.breakMs + BLOCKS.countdownMs); assert.equal(g.phase, 'playing'); };

test('first to three round wins takes the match, and the places go by wins', () => {
  const g = started('a', 'b', 'c');
  for (const [i, w] of ['a', 'b', 'a', 'a'].entries()) { assert.equal(g.round, i + 1); win(g, w); if (i < 3) { assert.equal(g.phase, 'roundover'); next(g); } }
  assert.equal(g.phase, 'matchover'); assert.deepEqual(g.champions, ['a']);
  assert.ok(BLOCKS_SNAKE.over(g)); assert.deepEqual([...points(BLOCKS_SNAKE.places(g))], [['a', 10], ['b', 6], ['c', 2]]);
  assert.equal(g.again(), false, 'not at once'); run(g, BLOCKS.againMs); assert.equal(g.status('b').again, true); assert.equal(g.again(), true); assert.equal(g.seat('a').wins, 0); assert.equal(g.round, 1);
});

test('after seven rounds the most wins count, and equal wins share the place', () => {
  const g = started('a', 'b', 'c');
  for (const [i, w] of ['a', 'b', 'c', null, 'a', 'b', null].entries()) {
    assert.equal(g.round, i + 1);
    if (w) win(g, w); else { place(g, 'a', 'left', [0, 1]); place(g, 'b', 'left', [0, 2]); place(g, 'c', 'left', [0, 3]); g.step(); }
    if (i < 6) next(g);
  }
  assert.equal(g.phase, 'matchover'); assert.deepEqual(g.champions, ['a', 'b']);
  assert.deepEqual([...points(BLOCKS_SNAKE.places(g))], [['a', 8], ['b', 8], ['c', 2]]);
});

test('after 90 seconds the longest wins the round; equal lengths share it', () => {
  for (const [extra, winners] of [[1, ['a']], [0, ['a', 'b']]]) {
    const g = started('a', 'b', 'c'); place(g, 'c', 'left', [0, 9]);
    place(g, 'a', 'right', [5, 3], [4, 3], [3, 3], ...(extra ? [[2, 3]] : [])); place(g, 'b', 'right', [5, 7], [4, 7], [3, 7]);
    g.timer = BLOCKS.roundMs - 1; g.step();
    assert.deepEqual(g.winners, winners); assert.equal(g.phase, 'roundover');
  }
});

test('alone: no time limit, play until the crash, the best score of the evening stays', () => {
  const g = started('a'); g.timer = BLOCKS.roundMs * 3; place(g, 'a', 'right', [5, 5], [4, 5]); g.food = [{ x: 6, y: 5 }]; g.step(); assert.equal(g.phase, 'playing');
  place(g, 'a', 'left', [0, 5]); g.step();
  assert.equal(g.phase, 'matchover'); assert.equal(g.best, 1); assert.equal(g.newBest, true); assert.equal(points(BLOCKS_SNAKE.places(g)).size, 0, 'alone gives no points');
  run(g, BLOCKS.againMs); g.again(); run(g, BLOCKS.countdownMs); place(g, 'a', 'left', [0, 5]); g.step(); assert.equal(g.best, 1); assert.equal(g.newBest, false);
  assert.equal(new BlocksEngine(rng(), 7).best, 7);
});

test('joining during a round plays in the next one; during the countdown at once', () => {
  let g = new BlocksEngine(rng()); g.addPlayer(P('a')); run(g, 1000); g.addPlayer(P('b')); assert.equal(g.snakes.length, 2); assert.equal(g.solo, false); assert.equal(g.timer, BLOCKS.countdownMs);
  g = started('a', 'b'); g.addPlayer(P('c')); assert.equal(g.snakes.length, 2); assert.equal(g.status('c').role, 'wait'); assert.equal(g.steer('c', 'up'), false);
  win(g, 'a'); next(g); assert.equal(g.snakes.length, 3); assert.equal(g.seat('a').wins, 1, 'the match goes on');
});

test('leaving during a round can end it; nobody left starts over; lost connection goes straight on', () => {
  let g = started('a', 'b'); g.removePlayer('b'); assert.equal(g.phase, 'roundover'); assert.deepEqual(g.winners, ['a']);
  run(g, BLOCKS.breakMs); assert.equal(g.phase, 'matchover', 'one alone has nobody to play against'); assert.deepEqual(g.champions, ['a']);
  g.removePlayer('a'); assert.equal(g.phase, 'waiting'); g.addPlayer(P('z')); assert.equal(g.phase, 'ready');
  g = started('a', 'b'); g.snake('a').dir = 'right'; g.steer('a', 'up'); g.setAway('a', true); const x = g.snake('a').body[0].x, y = g.snake('a').body[0].y; g.step(); assert.deepEqual(g.snake('a').body[0], { x: x + 1, y });
  g.setAway('a', false); assert.equal(g.steer('a', 'up'), true);
  g.setAway('b', true); win(g, 'a'); run(g, BLOCKS.breakMs); assert.equal(g.phase, 'matchover');
  g = new BlocksEngine(rng()); for (const id of 'abc') g.addPlayer(P(id)); g.removePlayer('c'); assert.equal(g.snakes.length, 2); g.removePlayer('b'); assert.equal(g.solo, true); assert.equal(g.phase, 'ready');
});

test('the keyboard plays until a phone joins', () => {
  const g = new BlocksEngine(rng()); g.addPlayer(P(KEYBOARD)); run(g, BLOCKS.countdownMs); assert.equal(g.steer(KEYBOARD, 'up'), true);
  g.addPlayer(P('a')); assert.deepEqual(g.seats.map(s => s.id), ['a']); assert.equal(g.phase, 'ready'); assert.equal(g.round, 1);
});

test('wrong input does nothing', () => {
  const g = started('a', 'b');
  for (const bad of ['north', '', null, undefined, 'constructor', '__proto__', 1]) assert.equal(g.steer('a', bad), false, String(bad));
  assert.equal(g.steer('nobody', 'up'), false); assert.equal(g.snake('a').queue.length, 0);
  for (const bad of [null, undefined, '0', 1, 7, NaN, Math.PI * 2, -Math.PI, {}]) assert.equal(dirOf(bad), null, String(bad));
  for (const [dir, a] of Object.entries(ANGLE)) assert.equal(dirOf(JSON.parse(JSON.stringify(a))), dir);
  for (let i = 0; i < 9; i++) g.addPlayer(P(`p${i}`)); assert.equal(g.seats.length, 8);
  const ticks = g.timer; g.advance(-500); g.advance(1e9); assert.ok(g.timer - ticks <= 250, 'a sleeping tab does not run the game');
});

test('a drag turns as soon as the finger goes a new way, several times', () => {
  const s = SWIPE.step, d = drag(100, 100), got = [];
  for (const [x, y] of [[100 + s - 1, 100], [100 + s, 100], [100 + 3 * s, 101], [100 + 3 * s, 100 - s], [100 + 3 * s, 100 - 3 * s], [100 + 2 * s - 2, 100 - 3 * s]]) got.push(move(d, x, y));
  assert.deepEqual(got, [null, 'right', null, 'up', null, 'left']);
  const slant = drag(0, 0); assert.equal(move(slant, s, s), null); assert.equal(move(slant, 3 * s, 3 * s), null); assert.equal(move(slant, 3 * s, 4 * s), 'down');
});

test('the server knows how many games there are; SpinRoyale is the last one, after Clay Crew', () => {
  assert.equal(GAME_COUNT, GAMES.length); assert.deepEqual(GAMES.slice(-2).map(g => [g.id, g.name]), [['crew', 'Clay Crew'], ['roulette', 'SpinRoyale']]);
});
