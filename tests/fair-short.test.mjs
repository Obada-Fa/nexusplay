import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import ts from 'typescript';
// These engines use TypeScript that Node can't run itself, and import each other the way Next does.
registerHooks({
  resolve: (id, ctx, next) => next(id.startsWith('@/') ? new URL(`../src/${id.slice(2)}.ts`, import.meta.url).href : ctx.parentURL?.includes('/src/lib/') && id.startsWith('./') ? `${id}.ts` : id, ctx),
  load: (url, ctx, next) => !url.includes('/src/lib/') ? next(url, ctx) : { format: 'module', shortCircuit: true, source: ts.transpileModule(readFileSync(new URL(url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText },
});
const { PolarEngine, CLASSES, RULES: POLAR } = await import('../src/lib/polar/engine.ts');
const { WormsEngine, RULES: WORMS, integrate } = await import('../src/lib/worms/engine.ts');
const player = id => ({ id, name: id.toUpperCase(), color: '#fff', joinedAt: 0 });
const seeded = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

test('PolarBash: everybody starts as All-Rounder, also the seats of people who left', () => {
  const g = new PolarEngine(seeded(3)); for (const id of 'abcd') g.addPlayer(player(id));
  assert.deepEqual(g.bears.map(b => b.cls), ['allround', 'allround', 'allround', 'allround']);
  g.bears[2].cls = 'tricky'; g.removePlayer('c');
  assert.equal(g.bears[2].cls, 'allround');
});

test('PolarBash: computer bears are not stronger than people, and the Trickster recovers less than before', () => {
  assert.ok(POLAR.cpu.react >= 0.2 && POLAR.cpu.aim > 0 && POLAR.cpu.dash < 1.5);
  assert.ok(CLASSES.find(c => c.id === 'tricky').recover <= 1.3);
});

test('PolarBash: a computer bear picks a person and a computer bear equally often', () => {
  let person = 0; const n = 300;
  for (let seed = 1; seed <= n; seed++) {
    const g = new PolarEngine(seeded(seed)); g.addPlayer(player('a')); g.addPlayer(player('b')); g.startMatch();
    g.phase = 'play';
    for (const b of g.bears) { b.x = 0; b.y = 0; }
    g.bears[0].x = 100; g.bears[3].x = -100; g.bears[1].alive = false; // a person and a computer bear, same distance
    const cpu = g.bears[2]; cpu.ai.think = 0; cpu.ai.wait = 0; cpu.ai.target = -1; g.think(cpu, 1 / 30);
    if (g.bears[cpu.ai.target]?.playerId) person++;
  }
  assert.ok(person / n > 0.3 && person / n < 0.7, `people picked ${person} of ${n}`);
});

test('WormBlitz: Party is the default and Classic restores the long match', () => {
  const g = new WormsEngine(); g.addPlayer(player('a'));
  assert.deepEqual([g.length, g.wormsPer, g.turnTime], ['party', 2, 25]);
  g.cycleLength();
  assert.deepEqual([g.length, g.wormsPer, g.turnTime, g.sdAfter], ['classic', 4, 45, 14]);
  g.cycleLength();
  assert.deepEqual([g.length, g.wormsPer, g.turnTime], ['party', 2, 25]);
  assert.ok(g.sdAfter < WORMS.lengths.classic.sdAfter && WORMS.lengths.party.hp <= WORMS.lengths.classic.hp);
  g.cycleLength(); g.cycleTime(-1); assert.equal(g.turnTime, 30);
});

test('WormBlitz: a computer team only fills in for a single person, unless somebody picks one', () => {
  const g = new WormsEngine(); g.addPlayer(player('a')); assert.equal(g.cpus, 1);
  g.addPlayer(player('b')); assert.equal(g.cpus, 0);
  g.addPlayer(player('c')); assert.equal(g.cpus, 0);
  g.setCpus(1); assert.equal(g.cpus, 1); g.addPlayer(player('d')); assert.equal(g.cpus, 0);
  const h = new WormsEngine(); h.addPlayer(player('a')); h.addPlayer(player('b')); h.setCpus(2); assert.equal(h.cpus, 2); h.removePlayer('b'); assert.equal(h.cpus, 2);
  h.startMatch(); assert.equal(h.worms.length, 2 * 3);
});

test('WormBlitz: Party worms have the party health; Classic keeps 100', () => {
  const g = new WormsEngine(seeded(5)); g.addPlayer(player('a')); g.addPlayer(player('b')); g.startMatch();
  assert.ok(g.worms.every(w => w.hp === WORMS.lengths.party.hp));
  const c = new WormsEngine(seeded(5)); c.setLength('classic'); c.addPlayer(player('a')); c.addPlayer(player('b')); c.startMatch();
  assert.ok(c.worms.every(w => w.hp === 100) && c.worms.length === 8);
});

test('WormBlitz: a homing missile launched next to a wall flies clear and turns toward its mark', () => {
  const wall = { solid: (x, y) => x < 90 && y > -30 && y < 30, normalAt: () => ({ x: 1, y: 0 }) };
  const p = { kind: 'homing', t: 0, fuse: 12, x: 20, y: 0, vx: 400, vy: 0, rot: 0, owner: 1, resting: false, bounced: 0, target: { x: 400, y: -300 } };
  let ev = null, steps = 0;
  while (!ev && steps++ < 40) ev = integrate(p, 1 / 60, 0, wall, 5000, null);
  assert.equal(ev, null, 'it must not explode in the wall');
  assert.ok(p.x > 90 && p.vy < 0, 'it is out of the wall and turning up toward the mark');
  const b = { ...p, kind: 'rocket', x: 20, y: 0, vx: 400, vy: 0, t: 0, target: undefined };
  assert.equal(integrate(b, 1 / 60, 0, wall, 5000, null), 'explode', 'other rockets still hit the wall');
});
