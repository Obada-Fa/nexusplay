import test from 'node:test';
import assert from 'node:assert/strict';
import { DashEngine, DASH, RACE, jumpWindow } from '../src/lib/dash/engine.ts';
const player = id => ({ id, name: id.toUpperCase(), color: '#fff', joinedAt: 0 });
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const race = (...ids) => { const g = new DashEngine(seeded(7)); for (const id of ids) g.addPlayer(player(id)); return g; };
const steps = (g, n) => { for (let i = 0; i < n; i++) g.step(); };
const until = (g, phase, max = 20000) => { for (let i = 0; i < max && g.phase !== phase; i++) g.step(); assert.equal(g.phase, phase); };
const cube = (g, id) => g.cubes.find(c => c.id === id);
/** Only the named cubes hit anything, all others are safe. */
const doom = (g, ...ids) => { g.hits = c => ids.includes(c.id); };

test('dash never spawns a group that one jump cannot clear', () => {
  const g = new DashEngine(seeded(42)); let groups = 0;
  for (let i = 0; i < 40000; i++) {
    g.obstacles.forEach(o => { o.x -= DASH.scroll; }); g.obstacles = g.obstacles.filter(o => o.x > -80);
    const kept = g.obstacles.length; g.spawn();
    if (g.obstacles.length > kept) { groups++; assert.ok(jumpWindow(g.obstacles.slice(kept)) >= 4); }
  }
  assert.ok(groups > 300);
});
test('one player keeps the high-score run: the crash tap is ignored and the best score stays', () => {
  const g = race('a');
  assert.equal(g.phase, 'solo');
  while (g.running) g.step();
  const best = g.best; assert.ok(best > 0); g.tap('a'); assert.equal(g.running, false);
  steps(g, DASH.retrySteps); g.tap('b'); assert.equal(g.running, false);
  g.tap('a'); assert.equal(g.running, true); assert.equal(g.score, 0); assert.equal(g.best, best);
});
test('a phone jumps only its own cube, also from the bench', () => {
  const g = race('a', 'b', 'c'); assert.equal(g.phase, 'countdown'); assert.equal(g.cubes.length, 3);
  g.tap('b'); g.step(); assert.ok(cube(g, 'b').y < 0); assert.equal(cube(g, 'a').y, 0); assert.equal(cube(g, 'c').y, 0);
  g.tap('nobody'); g.tap(); g.step(); assert.equal(cube(g, 'a').y, 0);
  until(g, 'run'); doom(g, 'a'); g.step(); assert.equal(cube(g, 'a').running, false);
  const before = [cube(g, 'b').running, cube(g, 'c').running, g.obstacles.length];
  g.tap('a'); g.step(); assert.ok(cube(g, 'a').bench < 0); assert.equal(cube(g, 'a').y, 0); assert.deepEqual([cube(g, 'b').running, cube(g, 'c').running, g.obstacles.length], before);
});
test('a tap just before landing jumps on landing', () => {
  const g = race('a', 'b'); g.tap('a'); while (!(cube(g, 'a').vy > 0 && cube(g, 'a').y > -30)) g.step();
  g.tap('a'); steps(g, 5); assert.ok(cube(g, 'a').vy < 0);
});
test('eight cubes: places follow the order of the crashes and the last one running wins the round', () => {
  const ids = [...'abcdefgh'], g = race(...ids); until(g, 'run');
  for (const id of ids.slice(0, 7)) { doom(g, id); g.step(); }
  assert.deepEqual(ids.map(id => cube(g, id).place), [8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal(g.phase, 'roundover'); assert.deepEqual(g.roundWinners, ['H']); assert.deepEqual(ids.map(id => cube(g, id).wins), [0, 0, 0, 0, 0, 0, 0, 1]);
  assert.equal(g.status('h').won, true); assert.equal(g.status('b').place, 7);
});
test('ties: cubes that go down together share the place, and only score if they outlasted somebody', () => {
  const g = race('a', 'b', 'c'); until(g, 'run');
  doom(g, 'a', 'b', 'c'); g.step(); assert.equal(g.phase, 'roundover'); assert.deepEqual(g.roundWinners, []); assert.deepEqual(g.cubes.map(c => c.wins), [0, 0, 0]);
  doom(g); until(g, 'countdown'); until(g, 'run');
  doom(g, 'a'); g.step(); doom(g, 'b', 'c'); g.step();
  assert.deepEqual(g.cubes.map(c => c.place), [3, 1, 1]); assert.deepEqual(g.cubes.map(c => c.wins), [0, 1, 1]); assert.deepEqual(g.roundWinners, ['B', 'C']);
});
test('first to three wins the match; level leaders run a tiebreak without the others; rematch starts from zero', () => {
  const g = race('a', 'b', 'c');
  const round = (...order) => { doom(g); until(g, 'run'); for (const ids of order) { doom(g, ...ids); g.step(); } doom(g); };
  for (let i = 0; i < 3; i++) { round(['a'], ['b', 'c']); if (i < 2) until(g, 'countdown'); }
  assert.deepEqual(g.cubes.map(c => c.wins), [0, 3, 3]);
  until(g, 'countdown'); assert.equal(g.tiebreak, true); assert.deepEqual(g.cubes.map(c => c.entered), [false, true, true]); assert.equal(g.status('a').waiting, true);
  round(['b', 'c']); until(g, 'countdown'); assert.equal(g.tiebreak, true);
  round(['b']); until(g, 'matchover'); assert.deepEqual(g.champions, ['C']); assert.equal(g.status('c').won, true); assert.equal(g.status('b').won, false);
  g.rematch(); assert.equal(g.phase, 'matchover'); steps(g, RACE.rematch); g.rematch();
  assert.equal(g.phase, 'countdown'); assert.equal(g.round, 1); assert.deepEqual(g.cubes.map(c => c.wins), [0, 0, 0]);
});
test('every round and every match ends, even if nobody ever crashes or nobody ever jumps', () => {
  const g = race('a', 'b'); doom(g); until(g, 'run'); steps(g, RACE.maxSteps); assert.equal(g.phase, 'roundover'); assert.deepEqual(g.roundWinners, []);
  const idle = race('a', 'b'); until(idle, 'matchover', RACE.maxRounds * 1500); assert.deepEqual(idle.champions, []);
});
test('joining and leaving during a match', () => {
  const g = race('a', 'b', 'c'); until(g, 'run'); doom(g);
  g.addPlayer(player('d')); g.step(); assert.equal(g.status('d').waiting, true); assert.equal(cube(g, 'd').running, false);
  doom(g, 'a'); g.step(); g.removePlayer('b'); g.step(); assert.equal(g.phase, 'roundover'); assert.deepEqual(g.roundWinners, ['C']);
  doom(g); until(g, 'countdown'); assert.equal(cube(g, 'd').entered, true);
  g.removePlayer('a'); g.removePlayer('d'); assert.equal(g.phase, 'solo'); assert.equal(g.running, false); g.step();
  g.tap('c'); assert.equal(g.running, true); assert.equal(g.status('c').wins, 0);
  g.removePlayer('c'); g.tap(); g.step(); assert.equal(g.cubes.length, 1);
});
test('a dropped phone sits out, and two-player rounds wait for it', () => {
  const g = race('a', 'b', 'c'); until(g, 'run'); g.setAway('b', true); doom(g, 'b'); g.step(); doom(g, 'a'); g.step(); doom(g);
  until(g, 'countdown'); assert.deepEqual(g.cubes.map(c => c.entered), [true, false, true]);
  g.setAway('b', false); g.step(); assert.equal(cube(g, 'b').entered, true);
  const two = race('a', 'b'); two.setAway('b', true); steps(two, 1000); assert.equal(two.phase, 'countdown'); two.setAway('b', false); until(two, 'run');
});
test('a second player waits for a long solo run, then the race starts', () => {
  const g = race('a'); g.hits = () => false; steps(g, 200); g.addPlayer(player('b')); assert.equal(g.phase, 'solo'); assert.equal(g.status('b').waiting, true);
  doom(g, 'a'); g.step(); assert.equal(g.running, false); doom(g); steps(g, DASH.retrySteps + 1); assert.equal(g.phase, 'countdown'); assert.equal(cube(g, 'b').entered, true);
});
test('the race course gets faster, starts clear and can always be run with a 5-frame margin', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const g = new DashEngine(seeded(seed * 991)); g.addPlayer(player('a')); g.addPlayer(player('b')); g.hits = () => false;
    if (seed % 2) g.width = 800;
    until(g, 'run');
    const film = []; while (g.phase === 'run') { film.push(g.obstacles.map(o => [o.x, o.width, o.height])); g.step(); }
    const half = DASH.cube / 2 - 4, hit = (t, y) => film[t].some(([x, w, h]) => DASH.cubeX + half > x && DASH.cubeX - half < x + w && y - 4 > -h);
    const flight = []; for (let y = 0, vy = DASH.jump; ;) { vy += DASH.gravity; y += vy; if (y >= 0) { flight.push(0); break; } flight.push(y); }
    const n = film.length - flight.length - 10, clear = Array.from({ length: n + 8 }, (_, t) => flight.every((y, i) => !hit(t + 1 + i, y)));
    const reach = new Uint8Array(film.length + 60); reach[0] = 1; let far = 0;
    for (let t = 0; t < n; t++) {
      if (!reach[t]) continue; far = t;
      if (!hit(t + 1, 0)) reach[t + 1] = 1;
      if ([0, 1, 2, 3, 4].every(i => clear[t + i] && (!i || !hit(t + i, 0)))) reach[t + 4 + flight.length] = 1;
    }
    assert.ok(far >= n - 60, `seed ${seed} stuck after ${(far / 60).toFixed(1)} s`);
    assert.ok(!film.slice(0, 40).some((_, t) => hit(t, 0)), 'an obstacle arrives right after GO');
  }
});
test('the match winner stays the winner after leaving, and dropped phones do not enter a round', () => {
  const g = race('a', 'b', 'c');
  for (let i = 0; i < 3; i++) { doom(g); until(g, 'run'); doom(g, 'b', 'c'); g.step(); doom(g); }
  until(g, 'matchover'); assert.deepEqual(g.champions, ['A']); g.removePlayer('a');
  assert.equal(g.status('b').won, false); assert.deepEqual(g.status('b').champions, ['A']);
  const d = race('a', 'b', 'c'); assert.equal(d.phase, 'countdown'); d.setAway('c', true); d.step(); assert.equal(cube(d, 'c').entered, false); d.setAway('c', false); d.step(); assert.equal(cube(d, 'c').entered, true);
});
test('when the solo runner leaves, those who waited race at once', () => {
  const g = race('a'); g.hits = () => false; steps(g, 200); g.addPlayer(player('b')); g.addPlayer(player('c')); g.removePlayer('a');
  assert.equal(g.phase, 'countdown'); assert.deepEqual(g.cubes.map(c => c.entered), [true, true]);
});
test('cube letters are never the same', async () => {
  const { tags } = await import('../src/lib/format.ts');
  assert.deepEqual(tags(['Mia', 'Zed', 'Maximilian Lang']), ['MI', 'Z', 'MA']); assert.deepEqual(tags(['Player 1', 'Player 2', 'Pia']), ['1', '2', 'P']);
  assert.deepEqual(tags(['Max', 'max', '']), ['M1', 'M2', '']);
});
