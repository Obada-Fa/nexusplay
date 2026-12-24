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
const { PolarEngine } = await import('../src/lib/polar/engine.ts');
const { WormsEngine } = await import('../src/lib/worms/engine.ts');
const player = id => ({ id, name: id.toUpperCase(), color: '#fff', joinedAt: 0 });

test('PolarBash with eight phones: four play, four wait, and swap after the match', () => {
  const g = new PolarEngine(); for (const id of 'abcdefgh') g.addPlayer(player(id));
  const seated = () => g.humans().map(b => b.playerId).join('');
  assert.equal(seated(), 'abcd'); assert.equal(g.status('e').queue, 1); assert.equal(g.status('h').queue, 4); assert.equal(g.status('a').seated, true);
  g.removePlayer('b'); assert.equal(g.status('e').seated, true, 'a free bear goes to the first in line'); assert.equal(g.waiting.length, 3);
  g.removePlayer('h'); g.removePlayer('g'); // f waits
  g.phase = 'matchover'; g.timer = 0; g.bears.forEach(b => { b.wins = b.playerId === 'c' ? 0 : 2; });
  g.toggleReady('a'); assert.equal(g.phase, 'lobby'); assert.equal(g.status('f').seated, true); assert.equal(g.status('c').queue, 1, 'fewest wins makes room');
  g.toLobby(); assert.equal(g.status('c').queue, 1, 'only a finished match changes places');
});
test('PolarBash: the champion stays, up to three others make room, the longest waiting go first', () => {
  const g = new PolarEngine(); for (const id of 'abcdefgh') g.addPlayer(player(id));
  const finish = champ => { g.phase = 'matchover'; g.timer = 0; const b = g.humans().find(b => b.playerId === champ); g.bears.forEach(k => { k.wins = k === b ? 3 : 1; }); g.champion = b.slot; };
  const seated = () => g.humans().map(b => b.playerId).sort().join('');
  finish('b'); assert.deepEqual(g.upNext.map(p => p.id), ['e', 'f', 'g']); assert.equal(g.status('g').soon, true); assert.equal(g.status('h').soon, false);
  g.toLobby(); assert.equal(seated(), 'befg'); assert.equal(g.status('h').queue, 1);
  finish('b'); g.setAway('h', true); g.toLobby(); assert.equal(seated(), 'abcd', 'a dropped phone is passed over'); assert.equal(g.status('h').queue, 1);
});
test('a dropped phone does not hold up the lobby', () => {
  for (const Engine of [PolarEngine, WormsEngine]) {
    const g = new Engine(); for (const id of 'abc') g.addPlayer(player(id));
    g.setAway('c', true); assert.equal(g.phase, 'lobby'); g.toggleReady('a'); assert.equal(g.phase, 'lobby'); g.toggleReady('b'); assert.notEqual(g.phase, 'lobby');
    const h = new Engine(); for (const id of 'abc') h.addPlayer(player(id));
    h.toggleReady('a'); h.toggleReady('b'); h.setAway('c', true); assert.equal(h.phase, 'lobby', 'dropping starts nothing'); h.removePlayer('c'); assert.notEqual(h.phase, 'lobby');
  }
});
test('PolarBash with three phones: a CPU bear fills the fourth place', () => {
  const g = new PolarEngine(); for (const id of 'abc') g.addPlayer(player(id)); for (const id of 'abc') g.toggleReady(id);
  assert.equal(g.phase, 'intro'); assert.equal(g.bears.filter(b => !b.playerId).length, 1);
});
test('WormBlitz: three and four phones all get a team, eight take turns', () => {
  for (const n of [3, 4]) { const g = new WormsEngine(); for (const id of 'abcd'.slice(0, n)) g.addPlayer(player(id)); g.startMatch(); assert.equal(g.teams.filter(t => t.playerId).length, n); }
  const g = new WormsEngine(); for (const id of 'abcdef') g.addPlayer(player(id));
  assert.equal(g.status('e').seated, false); assert.equal(g.status('f').queue, 2); g.startMatch(); assert.equal(g.teams.length, 4); assert.equal(g.status('e').queue, 1);
  for (const w of g.teamOf('a').worms) w.hp = 5;
  for (const w of g.teamOf('b').worms) w.state = 'gone';
  g.phase = 'gameover'; g.phaseT = 0; g.winner = g.teamOf('a').idx; g.toggleReady('c');
  assert.equal(g.phase, 'lobby'); assert.equal(g.status('a').seated, true, 'the winner stays'); assert.deepEqual(['e', 'f'].map(id => g.status(id).seated), [true, true]); assert.equal(g.status('b').seated, false); assert.equal(g.humans.length, 6);
});
test('WormBlitz with eight phones: the winner stays, three others make room', () => {
  const g = new WormsEngine(); for (const id of 'abcdefgh') g.addPlayer(player(id)); g.startMatch();
  g.phase = 'gameover'; g.phaseT = 0; g.winner = g.teamOf('d').idx; g.setAway('e', true);
  assert.deepEqual(g.snapshot().next, ['F', 'G', 'H']); assert.equal(g.status('e').soon, false); assert.equal(g.status('h').soon, true);
  g.toLobby(); assert.deepEqual(g.seatedHumans().map(h => h.player.id), ['d', 'f', 'g', 'h']); assert.equal(g.status('e').queue, 1); assert.equal(g.humans.length, 8);
});
test('PolarBash: people keep their own colour, white is darker on the ice, and computer bears look like nobody else', () => {
  const g = new PolarEngine(); const color = id => g.bears.find(b => b.playerId === id)?.color;
  const guests = [['a', '#FFE14D'], ['b', '#2ED573'], ['c', '#F1F5F9'], ['d', '#FF9416']].map(([id, c]) => ({ id, name: id, color: c, joinedAt: 0 }));
  for (const [i, p] of guests.entries()) {
    g.addPlayer(p); assert.equal(new Set(g.bears.map(b => b.color.toLowerCase())).size, 4, `after ${i + 1}`);
    if (p.id !== 'c') assert.equal(color(p.id), p.color); else assert.notEqual(color('c'), p.color);
  }
});
