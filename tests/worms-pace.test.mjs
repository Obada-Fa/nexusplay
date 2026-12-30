import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import ts from 'typescript';
// The engine uses TypeScript that Node can't run itself, and imports its parts the way Next does.
registerHooks({
  resolve: (id, ctx, next) => next(ctx.parentURL?.includes('/src/lib/') && id.startsWith('./') ? `${id}.ts` : id, ctx),
  load: (url, ctx, next) => !url.includes('/src/lib/') ? next(url, ctx) : { format: 'module', shortCircuit: true, source: ts.transpileModule(readFileSync(new URL(url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText },
});
const { WormsEngine, PACE, PHYS } = await import('../src/lib/worms/engine.ts');
const { Terrain } = await import('../src/lib/worms/terrain.ts');
const player = id => ({ id, name: id.toUpperCase(), color: '#fff', joinedAt: 0 });
const seeded = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const DT = 1 / 60;

/** Four teams on flat ground, no mines, barrels or crates; the first turn has started. */
function flat(length, solid = (x, y) => y >= 600) {
  const g = new WormsEngine(seeded(7)); g.setLength(length);
  for (const id of 'abcd') g.addPlayer(player(id));
  g.startMatch();
  Object.assign(g.terrain, { solid, carve() {}, surfaceY: () => 600 });
  g.mines = []; g.barrels = [];
  g.worms.forEach((w, i) => Object.assign(w, { x: 300 + i * 150, y: 591, vx: 0, vy: 0, grounded: true }));
  g.phaseT = 0; until(g, 'turn');
  return g;
}
/** Steps until the phase comes up, gives the seconds it took. */
function until(g, phase, max = 40) {
  let t = 0;
  while (g.phase !== phase && t < max) { g.step(DT); t += DT; }
  assert.equal(g.phase, phase, `${phase} within ${max} s`);
  return t;
}

test('WormBlitz: Classic keeps its old pauses', () => {
  assert.deepEqual(PACE.classic, { ready: 1.5, runMin: Infinity, quiet: 0.45, pause: 0.35, count: 55, death: 1.1, drown: 2, water: 2.5, cratesInTurn: false, chute: 70, wedged: Infinity });
});

test('WormBlitz Party: after a shot that hits nothing the next team is up soon; Classic takes its time', () => {
  const wait = {};
  for (const length of ['party', 'classic']) {
    const g = flat(length); g.random = () => 0.9; // no crate
    g.teams[g.current].weapon = 'shotgun'; g.active.aim = -1.5; g.shotgun = () => {};
    const id = g.teams[g.current].playerId, before = g.current;
    for (let i = 0; i < 2; i++) { g.pressPlayer(id, 'fire', true); g.pressPlayer(id, 'fire', false); }
    assert.equal(g.phase, 'retreat');
    g.step(DT); wait[length] = until(g, 'turn');
    assert.notEqual(g.current, before);
  }
  assert.ok(wait.party < 3.2 && wait.party > 2, `party ${wait.party}`); // short, but there is time to see who is next
  assert.ok(wait.classic > 5, `classic ${wait.classic}`);
});

test('WormBlitz Party: a mine you lay leaves the full time to walk away', () => {
  const g = flat('party'), w = g.active, id = g.teams[g.current].playerId;
  g.random = () => 0.9; g.worms.forEach(o => { if (o !== w) o.x += 900; });
  g.selectWeapon(id, 'mine'); g.pressPlayer(id, 'fire', true); g.pressPlayer(id, 'fire', false);
  g.pressPlayer(id, w.face === 1 ? 'left' : 'right', true);
  const hp = w.hp, x = w.x; until(g, 'settle');
  assert.ok(Math.abs(w.x - x) > 50, `walked ${Math.abs(w.x - x)}`);
  until(g, 'turn'); assert.equal(w.hp, hp);
});

test('WormBlitz Party: a crate falls during the next turn, in Classic before it', () => {
  for (const length of ['party', 'classic']) {
    const g = flat(length); g.random = () => 0.4; g.nextTurn();
    assert.equal(g.crates.length, 1);
    assert.equal(g.phase, length === 'party' ? 'turnstart' : 'crate');
    until(g, 'turn', 15); assert.equal(g.crates[0].grounded, length === 'classic');
    if (length === 'party') { for (let t = 0; t < 6; t += DT) g.step(DT); assert.ok(g.crates.every(c => c.grounded)); }
  }
});

test('WormBlitz Party: a worm trembling on a steep slope no longer holds up the turn', () => {
  // Drops worms all over real landscapes and counts the ones that never come to rest within 10 s.
  const restless = length => {
    let n = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const g = new WormsEngine(seeded(seed)); g.setLength(length); g.setTheme(seed % 4); g.addPlayer(player('a')); g.addPlayer(player('b')); g.startMatch();
      assert.ok(g.terrain instanceof Terrain);
      for (let x = 60; x < 2500; x += 12) {
        const b = { x, y: 20, vx: 40, vy: 0, grounded: false, stuck: 0 };
        for (let t = 0; t < 10 && b.y < g.waterY; t += DT) g.body(b, PHYS.wormR, DT, 0.32);
        if (!b.grounded && b.y < g.waterY) n++;
      }
    }
    return n;
  };
  const classic = restless('classic'), party = restless('party');
  assert.ok(classic > 0, 'the test must contain spots where they tremble');
  assert.equal(party, 0);
});
