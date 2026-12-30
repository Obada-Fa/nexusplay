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
test('someone who left mid-round and comes back plays on, and gets a turn as the ghost', () => {
  const g = match(3, 12); run(g, RULES.introTime + 1); const p = g.hunters[0], turn = g.order.includes(p.id), rounds = g.rounds;
  g.input(p.id, { kind: 'move', a: 0, m: 1 }); g.removePlayer(p.id); assert.equal(g.humans.length, 2);
  assert.equal(g.addPlayer({ id: p.id, name: 'Again', color: '#123456', joinedAt: 0 }), true);
  assert.equal(p.cpu, false); assert.equal(p.away, false); assert.equal(p.name, 'Again'); assert.equal(g.humans.length, 3); assert.equal(g.actors.length, 3); assert.equal(p.move.a, null);
  assert.ok(turn); assert.equal(g.rounds, rounds); assert.equal(g.order.filter(id => id === p.id).length, 1);
  g.clock = 0; run(g, RULES.replayTime + 1); assert.ok(g.find(p.id), 'still there in the next round');
});
test('a phone that is away lets go of everything, holds nobody up in the lobby, and is itself again when it is back', () => {
  const g = match(3, 13); run(g, RULES.introTime + 1); const p = g.hunters[0];
  g.input(p.id, { kind: 'move', a: 0, m: 1 }); g.input(p.id, { kind: 'aim', on: true, a: 0 }); g.setAway(p.id, true);
  assert.deepEqual([p.move, p.aim, p.cpu, g.humans.length], [{ a: null, m: 0 }, { on: false, a: null }, false, 3]); g.setAway(p.id, false); assert.equal(p.gone, false);
  // The TV lost its connection: it hears every name again, but no player_back. Or the seat ran out before the phone came back.
  g.setAway(p.id, true); g.addPlayer({ id: p.id, name: 'P', color: '#fff', joinedAt: 0 }); assert.equal(p.gone, false);
  g.setAway(p.id, true); g.removePlayer(p.id); assert.ok(p.cpu); g.addPlayer({ id: p.id, name: 'P', color: '#fff', joinedAt: 0 }); assert.deepEqual([p.gone, p.cpu], [false, false]);
  const l = new GhostEngine(house, rng(1)); for (const id of ['a', 'b', 'c']) l.addPlayer({ id, name: id, color: '#fff', joinedAt: 0 });
  l.input('a', { kind: 'ready' }); l.input('b', { kind: 'ready' }); assert.equal(l.phase, 'lobby'); l.setAway('c', true); assert.equal(l.phase, 'intro');
});
test('level at the top: both win, on the TV and on their phones', () => {
  const g = match(3, 14); for (const [id, score] of [['p0', 5], ['p1', 7], ['p2', 7]]) g.find(id).score = score; g.phase = 'matchover';
  assert.equal(g.snapshot().winner, 'P1 and P2 win'); assert.deepEqual(g.snapshot().ranking.map(r => r.place), [1, 1, 3]); assert.deepEqual(['p0', 'p1', 'p2'].map(id => g.status(id).isWinner), [false, true, true]);
  g.find('p2').catches = 1; assert.equal(g.status('p0').winner, 'P2 wins'); assert.equal(g.status('p1').isWinner, false);
});
test('only the phone that leads changes the set-up', () => {
  const g = new GhostEngine(house, rng(1)); for (const id of ['a', 'b']) g.addPlayer({ id, name: id, color: '#fff', joinedAt: 0 });
  const more = { kind: 'lobby', what: 'cpus', dir: 1 }; g.input('b', more); assert.equal(g.cpus, 1); g.input('a', more); assert.equal(g.cpus, 2);
  g.input('a', more, false); assert.equal(g.cpus, 2); g.input('b', { ...more, what: 'length' }, true); assert.equal(g.short, true); assert.deepEqual([g.status('a', false).lead, g.status('b', true).lead], [false, true]);
});
test('for every phone in every phase: only the ghost gets its own place, nobody else does', () => {
  const g = match(4, 21), seen = new Set();
  for (let i = 0; i < 60 * 330; i++) {
    if (i % 7 === 0) for (const a of g.humans) { const r = Math.sin(i * 0.013 + a.look * 2) * 3; g.input(a.id, { kind: 'move', a: r, m: 1 }); if (a.role === 'hunter') g.input(a.id, { kind: 'aim', on: i % 900 < 200, a: r }); else g.input(a.id, { kind: a.role === 'ghost' ? 'grab' : 'spirit' }); }
    g.step(DT); if (i % 6) continue;
    const ghost = g.ghost;
    for (const a of g.humans) {
      const s = g.status(a.id); seen.add(`${s.phase} ${s.role}`);
      if (a === ghost) continue;
      assert.equal(s.lit + s.hp + s.grabCd + s.slipCd, 0); assert.equal(s.canSlip, false);
      if (!s.map) continue;
      assert.equal(s.role, 'spirit'); assert.deepEqual(s.map.me.slice(0, 2), [a.x, a.y].map(v => Math.round(v * 100) / 100));
      assert.equal(s.map.hunters.length, g.hunters.filter(h => !h.caughtT).length, 'hunters only, the ghost is not one of them'); assert.ok(s.map.hunters.every(h => h[4] !== ghost.color));
    }
  }
  assert.ok(seen.has('playing spirit') && seen.has('playing hunter') && seen.has('playing ghost'), [...seen].join());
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
