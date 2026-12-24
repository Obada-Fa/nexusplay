import test from 'node:test';
import assert from 'node:assert/strict';
import { PongEngine, PONG } from '../src/lib/pong/engine.ts';
import { DashEngine, DASH, jumpWindow } from '../src/lib/dash/engine.ts';
const player = id => ({ id, name: id, color: '#fff', joinedAt: 0 });
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('pong seats two players, keeps a third waiting and frees a side', () => {
  const g = new PongEngine();
  assert.equal(g.addPlayer(player('a')), 'left'); assert.equal(g.addPlayer(player('b')), 'right'); assert.equal(g.addPlayer(player('c')), null);
  assert.equal(g.addPlayer(player('a')), 'left');
  g.removePlayer('a'); assert.equal(g.left.name, 'AI'); assert.equal(g.addPlayer(player('c')), 'left');
});
test('pong ends at the win score and only rematches after a pause, for a seated player', () => {
  const g = new PongEngine(seeded(5)); g.addPlayer(player('a')); g.addPlayer(player('b'));
  g.left.y = 0;
  for (let i = 0; i < 60000 && g.phase !== 'over'; i++) { g.left.y = g.ball.y > 300 ? 0 : 510; g.step(); }
  assert.equal(g.phase, 'over'); assert.equal(Math.max(g.left.score, g.right.score), PONG.win);
  g.rematch('a'); assert.equal(g.phase, 'over');
  for (let i = 0; i < PONG.rematchSteps; i++) g.step();
  g.rematch('c'); assert.equal(g.phase, 'over');
  g.rematch('a'); assert.equal(g.phase, 'serve'); assert.equal(g.left.score + g.right.score, 0);
});
test('dash never spawns a group that one jump cannot clear', () => {
  const g = new DashEngine(seeded(42)); let groups = 0;
  for (let i = 0; i < 40000; i++) {
    const before = g.obstacles.length; g.obstacles.forEach(o => { o.x -= DASH.scroll; }); g.obstacles = g.obstacles.filter(o => o.x > -80);
    const kept = g.obstacles.length; g.spawn();
    if (g.obstacles.length > kept) { groups++; assert.ok(jumpWindow(g.obstacles.slice(kept)) >= 4, `after ${before}`); }
  }
  assert.ok(groups > 300);
});
test('dash ignores the tap that lands on the crash and remembers the best score', () => {
  const g = new DashEngine(seeded(3));
  while (g.running) g.step();
  const best = g.best; assert.ok(best > 0); g.tap(); assert.equal(g.running, false);
  for (let i = 0; i < DASH.retrySteps; i++) g.step();
  g.tap(); assert.equal(g.running, true); assert.equal(g.score, 0); assert.equal(g.best, best);
});
