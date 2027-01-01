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
    assert.deepEqual(g.zone('right', 0), [0, 600, TEAMS.soloH, TEAMS.soloSpeed]); assert.deepEqual(g.zone('left', 1), [300, 600, TEAMS.paddleH, TEAMS.paddleSpeed]);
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

/** Steps from one paddle face to the other. */
const CROSS = 1067 - 2 * (PONG.margin + PONG.paddleW + PONG.ball);
test('the ball crosses in about 1.6 s one against one, teams are half again as fast as before, and a rally gets faster', () => {
  const g = court('a', 'b'), three = court('a', 'b', 'c'); g.point('left'); three.point('left'); assert.ok(Math.abs(CROSS / PONG.ballSpeed / 60 - 1.6) < 0.05, 'one against one');
  assert.equal(TEAMS.ballSpeed, 6 * 1.5); assert.equal(TEAMS.maxVx, 15 * 1.5); assert.equal(Math.abs(three.ball.vx), TEAMS.ballSpeed * PONG.serveSpeed);
  assert.equal(Math.abs(g.ball.vx), PONG.ballSpeed * PONG.serveSpeed, 'a serve is gentler');
  g.phase = 'playing'; g.serving = null; let speed = PONG.ballSpeed;
  for (let hit = 0; hit < 20; hit++) {
    Object.assign(g.ball, { x: 60, y: 300, vx: -speed, vy: 0 }); g.left.paddles[0].y = 255; g.step();
    assert.ok(g.ball.vx > 0); assert.ok(g.ball.vx >= speed); speed = g.ball.vx;
  }
  assert.equal(speed, PONG.maxVx);
});
test('the first serve of a game is half as fast, and every hit brings the ball closer to the usual speed, then past it', () => {
  for (const names of ['ab', 'abc']) {
    const g = court(...names), usual = names.length > 2 ? TEAMS.ballSpeed : PONG.ballSpeed, speeds = [Math.abs(g.ball.vx)]; assert.equal(speeds[0], usual / 2); assert.equal(g.serving, null);
    g.phase = 'playing';
    for (let hit = 0; hit < 5; hit++) { Object.assign(g.ball, { x: 50, y: 300, vx: -speeds.at(-1), vy: 0 }); g.left.paddles[0].y = 255; g.step(); speeds.push(g.ball.vx); }
    for (let i = 1; i < 6; i++) assert.ok(speeds[i] > speeds[i - 1] * 1.04 && speeds[i] <= speeds[i - 1] * PONG.warmUp + 1e-9, speeds.join(' '));
    assert.ok(speeds[3] < usual && speeds[4] > usual, speeds.join(' '));
  }
});
test('whoever lets the ball past serves: it lies on their paddle, goes along with it, and leaves the way the paddle moves', () => {
  for (const loser of ['left', 'right']) for (const dir of ['up', 'down', 'stop']) {
    const g = court('a', 'b'), id = ids(g, loser)[0], p = g[loser].paddles[0]; g.point(loser === 'left' ? 'right' : 'left');
    assert.deepEqual(g.serving, { side: loser, i: 0 }); const from = g.ball.y; g.move(id, dir); steps(g, 10);
    assert.equal(g.ball.y, p.y + PONG.paddleH / 2); assert.equal(Math.sign(g.ball.y - from), { up: -1, down: 1, stop: 0 }[dir]);
    const face = PONG.margin + PONG.paddleW + PONG.ball; assert.equal(g.ball.x, loser === 'left' ? face : g.width - face);
    steps(g, PONG.serveSteps); assert.equal(g.phase, 'playing'); assert.equal(g.serving, null); assert.equal(Math.sign(g.ball.vx), loser === 'left' ? 1 : -1, 'away from the server');
    steps(g, 20); assert.equal(g.left.score + g.right.score, 1, 'the ball does not hit the paddle it came from');
  }
  const aimed = court('a', 'b'); aimed.point('left'); aimed.move('b', 'up'); while (aimed.phase === 'serve') aimed.step(); assert.ok(aimed.ball.vy <= -PONG.serveSpread * PONG.serveSpeed / 2 && aimed.ball.vy >= -PONG.serveSpread * PONG.serveSpeed);
});
test('in a team the partner serves whose half the ball went through, also when the other one leaves', () => {
  const g = court('a', 'b', 'c', 'd'); g.ball.y = 500; g.point('right'); assert.deepEqual(g.serving, { side: 'left', i: 1 }); assert.ok(g.ball.y > 300);
  g.removePlayer(ids(g, 'left')[0]); steps(g, 5); assert.deepEqual(g.serving, { side: 'left', i: 0 }); assert.equal(g.ball.y, g.left.paddles[0].y + TEAMS.soloH / 2);
  g.ball.y = 100; g.point('left'); assert.deepEqual(g.serving, { side: 'right', i: 0 }); win(g, 'left'); assert.equal(g.serving, null);
});
test('the first serve of a game waits longer and flies flatter', () => {
  for (let seed = 1; seed < 40; seed++) {
    const g = new PongEngine(seeded(seed * 313)); g.addPlayer(player('a')); g.addPlayer(player('b')); g.start();
    assert.equal(g.timer, PONG.firstServe); assert.ok(Math.abs(g.ball.vy) <= PONG.serveSpread / 2 * PONG.firstSpeed);
    g.point('left'); assert.equal(g.timer, PONG.serveSteps); assert.ok(Math.abs(g.ball.vy) <= PONG.serveSpread);
  }
});
test('a ball that visibly touches the end of a paddle comes back', () => {
  const g = court('a', 'b'); g.phase = 'playing'; g.left.paddles[0].y = 255;
  Object.assign(g.ball, { x: 60, y: 255 - PONG.ball + 1, vx: -10, vy: 0 }); g.step(); assert.ok(g.ball.vx > 0);
  Object.assign(g.ball, { x: 60, y: 255 - PONG.ball - 1, vx: -10, vy: 0 }); g.step(); assert.ok(g.ball.vx < 0);
});
test('a short press moves a paddle gently; held, it meets a ball at top speed from the middle after 0.38 s, unless it flies into the last 20', () => {
  const late = 23, travel = (g, side, i, steps_) => {
    const p = g[side].paddles[i], [top] = g.zone(side, i);
    g.move(p.id, 'down'); g.move(p.id, 'up'); const from = p.y; steps(g, steps_); g.move(p.id, 'stop'); return { gone: from - p.y, need: from - top - 2 * PONG.ball - 20 };
  };
  const two = court('a', 'b'); assert.equal(travel(two, 'left', 0, 4).gone, 4 * PONG.paddleSpeed);
  for (const [ids_, side, i, top] of [[['a', 'b'], 'left', 0, PONG.maxVx], [['a', 'b', 'c'], 'left', 1, TEAMS.maxVx], [['a', 'b', 'c'], 'right', 0, TEAMS.maxVx]]) {
    const { gone, need } = travel(court(...ids_), side, i, Math.floor(CROSS / top) - late);
    assert.ok(gone >= need, `${ids_.length} players, ${side}: ${gone} of ${need}`);
  }
});
test('the computer sends back about 80% of the balls and misses the others', () => {
  let returned = 0, missed = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const g = new PongEngine(seeded(seed * 7919)); g.addPlayer(player('a')); g.start();
    g.onSound = (name, o) => { if (name === 'hit' && o.pan > 0) returned++; };
    for (let i = 0; i < 60 * 120 && g.phase !== 'over'; i++) {
      // The person never misses.
      g.left.paddles[0].y = g.ball.y - PONG.paddleH / 2;
      g.step();
    }
    missed += g.left.score; assert.equal(g.right.score, 0);
  }
  const share = returned / (returned + missed);
  assert.ok(returned + missed > 600 && share > 0.76 && share < 0.84, `${share} of ${returned + missed}`);
});
