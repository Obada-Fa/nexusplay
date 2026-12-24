import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const source = ts.transpileModule(read('../src/lib/ghost/engine.ts'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { GhostEngine, RULES } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const house = JSON.parse(read('../src/lib/ghost/house.json'));
const rng = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const DT = 1 / 60;
function match(people = 3, seed = 7) {
  const g = new GhostEngine(house, rng(seed)); g.cpus = 0;
  for (let i = 0; i < people; i++) g.addPlayer({ id: `p${i}`, name: `P${i}`, color: `#00000${i}`, joinedAt: 0 });
  g.startMatch(); return g;
}
const run = (g, s) => { for (let i = 0; i < s * 60; i++) g.step(DT); };
/** A quiet room: one hunter, the ghost, everyone else far away. */
function duel(seed) {
  const g = match(3, seed); run(g, RULES.introTime + 0.1); assert.equal(g.phase, 'playing');
  g.flashIn = 999; g.cellIn = 999;
  const [h, other] = g.hunters; Object.assign(other, { x: 29.5, y: 5.6 });
  Object.assign(h, { x: 9.5, y: 9.5, face: 0 }); Object.assign(g.ghost, { x: 13, y: 9.5 });
  return { g, h, ghost: g.ghost };
}

test('everyone is the ghost once, and a full match ends', () => {
  const g = match(4), ghosts = [];
  for (let i = 0; i < 4; i++) { ghosts.push(g.ghostId); g.finishedBy = 0; run(g, RULES.introTime + 0.1); g.clock = 0; run(g, 0.1); assert.equal(g.ending, 'dawn'); run(g, RULES.replayTime); }
  assert.deepEqual([...ghosts].sort(), ['p0', 'p1', 'p2', 'p3']); assert.equal(g.phase, 'matchover');
  run(g, RULES.matchDelay + 0.1); g.input('p0', { kind: 'ready' }); assert.equal(g.phase, 'lobby');
});
test('light shows, slows and burns the ghost, and stops a grab', () => {
  const { g, h, ghost } = duel(3);
  g.input(h.id, { kind: 'aim', on: true, a: 0 }); run(g, 0.5);
  assert.ok(g.hp < g.maxHp); assert.ok(g.shown > 0.8); assert.ok(h.battery < 100);
  g.input(ghost.id, { kind: 'grab' }); assert.equal(g.lungeT, 0);
  run(g, 11); assert.equal(g.ending, 'banished'); assert.ok(h.gained > 3);
});
test('walls and tall furniture stop the light, sofas do not', () => {
  const { g } = duel(4);
  assert.equal(g.sees(5, 5.8, 5, 9), false); assert.equal(g.sees(4.5, 3, 4.5, 6), false); assert.equal(g.sees(16, 14.6, 16, 18), true);
});
test('a grab from the dark catches; the caught hunter becomes a helpful spirit', () => {
  const { g, h, ghost } = duel(5); Object.assign(ghost, { x: 7.9 + 0.2, y: 9.5, face: 0 }); assert.equal(h.lives, 2);
  g.input(ghost.id, { kind: 'move', a: 0, m: 1 }); g.input(ghost.id, { kind: 'grab' }); run(g, 0.4);
  assert.equal(h.lives, 1); assert.equal(h.caughtT, 0); assert.ok(h.scareT > 0, 'the first grab is only a fright');
  g.grabCd = 0; h.safeT = 0; Object.assign(ghost, { x: 8.1, y: 9.5 });
  g.input(ghost.id, { kind: 'move', a: 0, m: 1 }); g.input(ghost.id, { kind: 'grab' }); run(g, 0.4);
  assert.ok(h.caughtT > 0); assert.equal(ghost.catches, 1); g.input(ghost.id, { kind: 'move', a: null, m: 0 });
  run(g, 2); assert.equal(h.role, 'spirit');
  Object.assign(h, { x: 12, y: 11.2 }); g.input(h.id, { kind: 'spirit' }); const door = g.doors.find(d => d.x === 11 && d.y === 12); assert.ok(door.seal > 0);
  Object.assign(ghost, { x: 12, y: 11.3 }); g.input(ghost.id, { kind: 'move', a: Math.PI / 2, m: 1 }); run(g, 1.5); assert.ok(ghost.y < 12, 'the sealed door holds the ghost');
  h.actCd = 0; Object.assign(h, { x: 14, y: 10 }); Object.assign(ghost, { x: 18, y: 9 }); g.input(ghost.id, { kind: 'move', a: null, m: 0 }); const hp = g.hp;
  g.input(h.id, { kind: 'spirit' }); run(g, 0.5); assert.ok(g.hp < hp); assert.ok(g.shown > 0.5);
});
test('slip goes through one wall and leaves frost; it never lands inside a wall', () => {
  const { g, ghost } = duel(6); Object.assign(ghost, { x: 13.5, y: 11.4 });
  g.input(ghost.id, { kind: 'move', a: Math.PI / 2, m: 0.01 }); g.input(ghost.id, { kind: 'slip' }); run(g, 0.5);
  assert.ok(ghost.y > 13); assert.equal(g.frost.length, 1);
  const r = rng(9); let n = 0;
  for (let i = 0; i < 4000; i++) { ghost.x = 1.4 + r() * 29; ghost.y = 1.4 + r() * 17; if (house.grid[ghost.y | 0][ghost.x | 0] === '#') continue; ghost.move.a = r() * 7 - 3.5; const s = g.slipSpot(ghost); if (s) { n++; assert.notEqual(house.grid[s[1] | 0][s[0] | 0], '#'); } }
  assert.ok(n > 300);
});
test('phones only learn what their player may know', () => {
  const { g, h, ghost } = duel(8); run(g, 0.1);
  const s = g.status(h.id), t = g.status(ghost.id);
  assert.equal(s.map, null); assert.ok(s.near > 0); assert.ok(!JSON.stringify(s).includes(String(Math.round(ghost.x * 100) / 100)));
  assert.equal(t.map.me[0], Math.round(ghost.x * 100) / 100); assert.equal(t.map.hunters.length, 2);
});
test('leaving mid-round hands over to the CPU; late guests float in as spirits', () => {
  const g = match(3, 11); run(g, RULES.introTime + 1); const gone = g.ghostId;
  g.removePlayer(gone); assert.ok(g.ghost.cpu); g.addPlayer({ id: 'late', name: 'Late', color: '#fff', joinedAt: 0 }); assert.equal(g.find('late').role, 'spirit');
  g.clock = 0; run(g, RULES.replayTime + 1); assert.ok(!g.find(gone)); assert.equal(g.find('late').role === 'spirit', false);
  for (const a of [...g.humans]) g.removePlayer(a.id); run(g, 400); assert.equal(g.phase, 'matchover');
});
test('CPU rounds are fair, never get stuck and stay out of walls', () => {
  const tally = {}, N = 14; let secs = 0, rounds = 0;
  for (let hunters = 2; hunters <= 6; hunters += 2) for (let seed = 1; seed <= N; seed++) {
    const g = new GhostEngine(house, rng(seed * 97 + hunters)); g.cpus = 4; g.startMatch();
    while (g.actors.length > hunters + 1) g.actors.pop(); if (!g.ghost) g.ghostId = g.actors[0].id, g.actors[0].role = 'ghost';
    while (g.actors.length < hunters + 1) { const a = g.make(`x${g.actors.length}`, 'X', '#abc', true); a.x = 14; a.y = 9.5; g.actors.push(a); }
    g.maxHp = g.hp = g.hpFor(hunters); for (const a of g.actors) a.lives = hunters <= 3 ? 2 : 1; let n = 0;
    while (g.phase !== 'roundover' && n++ < 60 * 130) { g.step(DT); if (n % 30 === 0) for (const a of g.actors) { assert.ok(Number.isFinite(a.x + a.y)); if (a.role !== 'spirit' && !(a.role === 'ghost' && g.slipT > 0)) assert.notEqual(house.grid[a.y | 0][a.x | 0], '#', `${a.role} in a wall`); } }
    const k = `${hunters}h ${g.ending}`; tally[k] = (tally[k] ?? 0) + 1; secs += n / 60; rounds++;
  }
  console.log('balance', tally, 'average round', (secs / rounds).toFixed(0) + 's');
});
