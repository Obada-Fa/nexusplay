// The console's look: which games are on the menu and have a symbol, the row that goes round, names that fit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAMES } from '../src/lib/games.ts';
import { ahead, turn } from '../src/look/shelf.ts';
import { fitText, LINE } from '../src/look/fit.ts';

const source = path => readFileSync(new URL(`../src/look/${path}`, import.meta.url), 'utf8');

test('every game is on the menu, Tower Tumble in the kit too, and each has its own symbol; Snake waits', () => {
  process.env.NEXT_PUBLIC_NEXUS_KIT = '1';
  return import('../src/lib/games.ts?kit').then(kit => {
    const ids = GAMES.map(g => g.id); assert.deepEqual(kit.GAMES.map(g => g.id), ids);
    assert.equal(ids.length, 9); assert.ok(ids.includes('tower')); assert.ok(!GAMES.some(g => g.name === 'Snake'));
    const symbols = [...source('game-symbol.tsx').matchAll(/^ {2}(\w+): </gm)].map(m => m[1]);
    assert.deepEqual([...symbols].sort(), [...ids, 'blocks'].sort());
  }).finally(() => delete process.env.NEXT_PUBLIC_NEXUS_KIT);
});

test('the row goes round in both directions', () => {
  assert.equal(turn(8, 1, 9), 0); assert.equal(turn(0, -1, 9), 8); assert.equal(turn(3, 1, 9), 4); assert.equal(turn(0, -10, 9), 8);
  assert.deepEqual([7, 8, 0, 1, 6].map(i => ahead(i, 7, 9)), [0, 1, 2, 3, 8]);
});

test('names fit: one line while it is large, then two, broken between words if there are any', () => {
  const width = text => [...text].reduce((sum, c) => sum + (c === 'W' ? 0.95 : c === 'i' ? 0.28 : 0.58), 0), room = 520, tall = 230, most = 100;
  const fits = name => { const f = fitText(name, room, tall, most, width); for (const l of f.lines) assert.ok(width(l) * f.size <= room, name); assert.ok(f.lines.length * f.size * LINE <= tall, name); assert.ok(f.size >= 48, `${name} ${f.size}`); return f; };
  assert.deepEqual(fits('Ada'), { lines: ['Ada'], size: 100 }); assert.equal(fits('Alexandra').lines.length, 1);
  assert.deepEqual(fits('Anna Maria Lopez').lines, ['Anna Maria', 'Lopez']); assert.deepEqual(fits('Wolfgang-Wilhelm').lines, ['Wolfgang-', 'Wilhelm']);
  assert.equal(fits('W'.repeat(16)).lines.length, 2); assert.equal(fits('Bartholomeusssss').lines.join(''), 'Bartholomeusssss');
  assert.deepEqual(fits('👩‍👩‍👧'.repeat(1)).lines, ['👩‍👩‍👧']); assert.equal(fitText('', room, tall, most, width).size, most);
});
