import test from 'node:test';
import assert from 'node:assert/strict';
import { DashEngine, DASH, RACE, jumpWindow, touches } from '../src/lib/dash/engine.ts';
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
    if (g.obstacles.length > kept) { groups++; assert.ok(jumpWindow(g.obstacles.slice(kept)) >= DASH.window[1]); }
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
const flight = []; for (let y = 0, vy = DASH.jump; ;) { vy += DASH.gravity; y += vy; if (y >= 0) { flight.push(0); break; } flight.push(y); }
/** The picture's spike against a hit box 24 wide that ends 4 above the cube's lower edge, worked out apart from the engine. */
const hit = (o, y) => {
  const from = Math.max(o.x, DASH.cubeX - 12), to = Math.min(o.x + o.width, DASH.cubeX + 12), above = 4 - y;
  if (from >= to) return false;
  if (o.type !== 'spike') return o.height > above;
  const mid = o.x + o.width / 2, at = Math.max(from, Math.min(to, mid));
  return o.height * (1 - Math.abs(at - mid) / (o.width / 2)) > above;
};
/** 90 s of a course as it scrolls past a cube nothing can hurt; every obstacle knows which group it came in. */
function course(mode, seed) {
  const g = new DashEngine(seeded(seed)); g.addPlayer(player('a')); if (mode === 'race') g.addPlayer(player('b')); g.hits = () => false;
  const spawn = g.spawn.bind(g); let groups = 0;
  g.spawn = () => { const n = g.obstacles.length; spawn(); if (g.obstacles.length > n) { for (const o of g.obstacles.slice(n)) o.group = groups; groups++; } };
  if (seed % 2) g.width = 800;
  if (mode === 'race') until(g, 'run');
  const film = []; while (film.length < RACE.maxSteps - 1) { g.step(); film.push(g.obstacles.map(o => ({ ...o }))); }
  return film;
}
/** Always jumps at the last good moment: the fewest frames that are then left to start any jump, and the windows in order. */
function latest(film) {
  const windows = []; let ground = 0;
  for (let k = 0; ; k++) {
    const own = t => film[t].filter(o => o.group === k);
    const seen = film.findIndex(f => f.some(o => o.group === k));
    if (seen < 0 || seen > film.length - 300) return windows;
    const good = [];
    for (let t = ground; t < film.length - flight.length; t++) {
      if (own(t).some(o => hit(o, 0))) break;
      const clear = flight.every((y, i) => !film[t + i].some(o => hit(o, y))) && own(t + flight.length - 1).every(o => o.x + o.width <= DASH.cubeX - 12);
      if (clear) good.push(t); else if (good.length) break;
    }
    windows.push(good.length);
    if (!good.length) return windows;
    ground = good.at(-1) + flight.length;
  }
}
test('over many courses every jump has at least 8 frames to start, even after jumping as late as possible before', () => {
  assert.equal(flight.length, DASH.air);
  const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
  for (const mode of ['solo', 'race']) for (let seed = 1; seed <= 12; seed++) {
    const windows = latest(course(mode, seed * 991));
    assert.ok(windows.length > 40, `${mode} ${seed}: ${windows.length} groups`);
    assert.ok(Math.min(...windows) >= 8, `${mode} ${seed}: ${Math.min(...windows)} frames at group ${windows.indexOf(Math.min(...windows))}`);
    // Harder over time: the windows of the last groups are narrower than those of the first.
    assert.ok(mean(windows.slice(-20)) < mean(windows.slice(0, 20)), `${mode} ${seed} gets harder`);
  }
});
test('a race starts clear of obstacles and no two groups are closer than a jump is long', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const film = course('race', seed * 37);
    assert.ok(!film.slice(0, 40).some(f => f.some(o => hit(o, 0))), 'an obstacle arrives right after GO');
    for (let t = 0; t < film.length; t += 20) for (let i = 1; i < film[t].length; i++) {
      const a = film[t][i - 1], b = film[t][i];
      if (a.group !== b.group) assert.ok(b.x - (a.x + a.width) >= DASH.air * RACE.startSpeed);
    }
  }
});
test('a spike hits like the triangle that is drawn: kinder than the picture, never harsher', () => {
  const spike = { type: 'spike', width: 40, height: 60 }, at = x => ({ ...spike, x });
  // The corner of the rectangle around a spike is air.
  assert.equal(touches(at(DASH.cubeX + 6), -40), false); assert.equal(touches({ ...at(DASH.cubeX + 6), type: 'block' }, -40), true);
  assert.equal(touches(at(DASH.cubeX - 20), -40), true, 'the tip still hits');
  let saved = 0;
  for (let x = DASH.cubeX - 60; x < DASH.cubeX + 30; x += 0.5) for (let y = -90; y <= 0; y++) {
    const touched = touches(at(x), y);
    assert.equal(touched, hit(at(x), y), `${x} ${y}`);
    // Whatever hits also overlaps the drawn cube (32 wide) by the drawn triangle.
    if (touched) { const mid = x + 20, near = Math.max(DASH.cubeX - 16, Math.min(DASH.cubeX + 16, mid)); assert.ok(60 * (1 - Math.abs(near - mid) / 20) > -y); }
    else if (touches({ ...at(x), type: 'block' }, y)) saved++;
  }
  assert.ok(saved > 100);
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
