import test from 'node:test';
import assert from 'node:assert/strict';
import { PongEngine, PONG, TEAMS } from '../src/lib/pong/engine.ts';
const player = id => ({ id, name: id.toUpperCase(), color: '#fff', joinedAt: 0 });
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const court = (...ids) => { const g = new PongEngine(seeded(5)); for (const id of ids) g.addPlayer(player(id)); g.start(); return g; };
const ids = (g, side) => g[side].paddles.map(p => p.id), queue = g => g.queue.map(p => p.id), all = g => [...ids(g, 'left'), ...ids(g, 'right'), ...queue(g)].sort().join('');
const steps = (g, n) => { for (let i = 0; i < n; i++) g.step(); };
/** Lets one side win by keeping the ball away from the other side's paddles. */
const win = (g, side) => { for (let i = 0; i < 99 && g.phase !== 'over'; i++) g.point(side); assert.equal(g.phase, 'over'); assert.equal(g.winner, side); };
const next = g => { steps(g, TEAMS.nextSteps); assert.equal(g.phase, 'serve'); };

test('two players keep the classic game; one plays the computer', () => {
  const g = court('a', 'b'); assert.deepEqual([ids(g, 'left'), ids(g, 'right')], [['a'], ['b']]); assert.equal(g.teams, false); assert.equal(g.target, PONG.win); assert.deepEqual(g.zone('left', 0), [0, 600, PONG.paddleH, PONG.paddleSpeed]);
  g.removePlayer('a'); assert.equal(g.left.paddles[0].name, 'AI'); assert.equal(g.addPlayer(player('c')), 'left');
  const one = court('a'); assert.deepEqual([ids(one, 'left'), ids(one, 'right')], [['a'], [null]]); assert.equal(one.status('a').rival, 'AI');
});
test('a real two-player game ends at the win score and only rematches after a pause, for somebody on court', () => {
  const g = court('a', 'b');
  for (let i = 0; i < 60000 && g.phase !== 'over'; i++) { g.left.paddles[0].y = g.ball.y > 300 ? 0 : 510; g.step(); }
  assert.equal(g.phase, 'over'); assert.equal(Math.max(g.left.score, g.right.score), PONG.win);
  g.rematch('a'); assert.equal(g.phase, 'over'); steps(g, PONG.rematchSteps);
  g.rematch('c'); assert.equal(g.phase, 'over'); g.rematch('a'); assert.equal(g.phase, 'serve'); assert.equal(g.left.score + g.right.score, 0);
});
test('three players: the one alone has a longer, quicker paddle, and everybody has a turn alone', () => {
  const g = court('a', 'b', 'c'), alone = new Set();
  for (let i = 0; i < 3; i++) {
    assert.equal(g.left.paddles.length, 2); assert.equal(g.right.paddles.length, 1); alone.add(ids(g, 'right')[0]);
    assert.deepEqual(g.zone('right', 0), [0, 600, TEAMS.soloH, TEAMS.soloSpeed]); assert.deepEqual(g.zone('left', 1), [300, 600, TEAMS.paddleH, PONG.paddleSpeed]);
    assert.equal(g.status(ids(g, 'right')[0]).solo, true); assert.equal(g.status(ids(g, 'left')[1]).spot, 'bottom');
    win(g, 'left'); steps(g, TEAMS.nextSteps * 2); assert.equal(g.phase, 'over'); g.rematch(ids(g, 'left')[0]);
  }
  assert.equal(alone.size, 3);
});
test('four players: partners guard their own half and only move their own paddle', () => {
  const g = court('a', 'b', 'c', 'd'), [top, low] = ids(g, 'left'); assert.equal(g.queue.length, 0); assert.equal(g.right.paddles.length, 2);
  const rest = g.right.paddles.map(p => p.y); g.move(top, 'down'); g.move(low, 'up'); g.move('stranger', 'up'); steps(g, 140);
  assert.equal(g.left.paddles[0].y, 300 - TEAMS.paddleH); assert.equal(g.left.paddles[1].y, 300); assert.deepEqual(g.right.paddles.map(p => p.y), rest);
  g.phase = 'playing'; Object.assign(g.ball, { x: 60, y: 310, vx: -8, vy: 0 }); steps(g, 3); assert.ok(g.ball.vx > 0, 'the lower partner returns a ball just below the middle');
  const teams = [ids(g, 'left'), ids(g, 'right')]; win(g, 'right'); steps(g, TEAMS.nextSteps); g.rematch(low); assert.deepEqual([ids(g, 'left'), ids(g, 'right')], teams);
});
test('eight players: losers go to the back of the queue, winners stay, the next game starts by itself', () => {
  const g = court(...'abcdefgh'); assert.equal(g.target, TEAMS.queueWin); assert.equal(g.queue.length, 4);
  const winners = ids(g, 'left'), losers = ids(g, 'right'), [n1, n2, n3, n4] = queue(g);
  assert.deepEqual([n1, n2, n3, n4].map(id => g.status(id).gamesToGo), [1, 1, 2, 2]);
  win(g, 'left'); assert.equal(g.status(losers[0]).next, 'out'); assert.equal(g.status(winners[0]).next, 'stay'); assert.equal(g.status(n1).next, 'in'); assert.equal(g.status(n3).next, null); assert.ok(g.status(n1).nextIn > 0);
  g.rematch(winners[0]); assert.equal(g.phase, 'over', 'nobody can skip the queue');
  next(g); assert.deepEqual(ids(g, 'left'), winners); assert.deepEqual(ids(g, 'right'), [n1, n2]); assert.deepEqual(queue(g), [n3, n4, ...losers]); assert.equal(all(g), 'abcdefgh');
});
test('five to eight players: nobody waits more than three games, whoever wins', () => {
  for (const n of [5, 6, 7, 8]) for (let seed = 1; seed < 30; seed++) {
    const names = 'abcdefgh'.slice(0, n), g = court(...names), rnd = seeded(seed * 77), waited = {};
    for (let game = 0; game < 25; game++) {
      for (const id of queue(g)) { waited[id] = (waited[id] ?? 0) + 1; assert.ok(waited[id] <= Math.ceil((n - 4) / 2) + 1, `${n} players, ${id} waited ${waited[id]}`); }
      for (const id of [...ids(g, 'left'), ...ids(g, 'right')]) waited[id] = 0;
      win(g, rnd() < 0.8 ? 'left' : 'right'); next(g); assert.equal(all(g), names); assert.equal(g.left.paddles.length + g.right.paddles.length, 4);
    }
  }
});
test('leaving mid-game: the queue fills the paddle, else teams shrink, and partners left alone play each other', () => {
  const g = court(...'abcde'), gone = ids(g, 'left')[0], [waiting] = queue(g); g.point('left');
  g.removePlayer(gone); assert.equal(ids(g, 'left')[0], waiting); assert.equal(g.left.score, 1); assert.equal(g.queue.length, 0);
  g.removePlayer(waiting); assert.equal(g.left.paddles.length, 1); assert.equal(g.left.score, 1); assert.equal(g.zone('left', 0)[2], TEAMS.soloH); steps(g, 500);
  g.removePlayer(ids(g, 'left')[0]); assert.deepEqual([g.left.paddles.length, g.right.paddles.length], [1, 1]); assert.ok(ids(g, 'left')[0] && ids(g, 'right')[0]); assert.equal(g.left.score, 0); assert.equal(g.teams, false);
  g.removePlayer(ids(g, 'left')[0]); g.removePlayer(ids(g, 'right')[0]); assert.deepEqual([ids(g, 'left'), ids(g, 'right')], [[null], [null]]); steps(g, 500);
});
test('a dropped phone: its team paddle is minded by the computer, and it is passed over in the queue', () => {
  const g = court('a', 'b', 'c', 'd'), id = ids(g, 'left')[0], p = g.left.paddles[0]; g.move(id, 'down'); g.setAway(id, true); assert.equal(p.dir, 'stop');
  g.phase = 'playing'; Object.assign(g.ball, { x: 900, y: 40, vx: -4, vy: 0 }); steps(g, 60); assert.ok(p.y < 40); g.setAway(id, false); const y = p.y; steps(g, 10); assert.equal(p.y, y);
  const q = court(...'abcdefg'), [first, second, third] = queue(q); q.setAway(first, true); win(q, 'left'); next(q); assert.deepEqual(ids(q, 'right'), [second, third]); assert.equal(queue(q)[0], first);
  const two = court('a', 'b'); two.setAway('a', true); two.phase = 'playing'; const still = two.left.paddles[0].y; two.ball.y = 20; steps(two, 20); assert.equal(two.left.paddles[0].y, still);
});
test('late joiners wait for the next game and are in it', () => {
  const g = court('a', 'b'); assert.equal(g.addPlayer(player('c')), null); assert.equal(g.addPlayer(player('a')), 'left', 'joining twice keeps the side'); assert.equal(g.queue.length, 1); assert.equal(g.status('c').gamesToGo, 1); assert.equal(g.teams, false);
  win(g, 'left'); assert.equal(g.status('c').next, 'in'); next(g); assert.equal(g.teams, true); assert.equal(g.queue.length, 0);
  g.addPlayer(player('d')); win(g, 'right'); next(g); assert.equal(g.left.paddles.length, 2); assert.equal(g.right.paddles.length, 2); assert.equal(all(g), 'abcd');
});
