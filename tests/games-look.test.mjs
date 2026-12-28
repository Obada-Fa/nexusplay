// The games in the console's look: which ones they are, their colours, and texts and shapes that have to fit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAMES } from '../src/lib/games.ts';
import { GROUNDS, groundOf, HOT, INK, OFF, PAPER, TAB } from '../src/look/grounds.ts';
import { fitted } from '../src/look/canvas.ts';
import { DASH, DashEngine, touches } from '../src/lib/dash/engine.ts';
import { courseWidth, headline, lanes, SCALE } from '../src/lib/dash/render.ts';
import { heads, WORDS } from '../src/lib/rhythm/render.ts';

const light = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** A font in which every letter is half as wide as it is high. */
const width = (text, size) => [...text].length * size / 2;

test('three games have a ground of their own; Ghost House, Dot World and the rest keep the bar and their look', () => {
  assert.deepEqual(Object.keys(GROUNDS).sort(), ['dash', 'pong', 'rhythm']);
  for (const id of Object.keys(GROUNDS)) assert.ok(GAMES.some(g => g.id === id), id);
  for (const id of ['ghost', 'dots', 'snake', 'polarbash', 'worms', 'tower', 'blocks', null, undefined]) assert.equal(groundOf(id), undefined, String(id));
  assert.equal(new Set(Object.values(GROUNDS)).size, 3, 'one colour each');
});
test('dark text is readable on every ground and every player colour, and the canvas has the colours of look.css', () => {
  const css = readFileSync(new URL('../src/look/look.css', import.meta.url), 'utf8'), server = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  for (const [name, color] of Object.entries({ tab: TAB, hot: HOT, off: OFF, paper: PAPER, ink: INK })) assert.match(css, new RegExp(`--np-${name}: ${color};`));
  const players = [...server.match(/PLAYER_COLORS = \[([^\]]+)\]/)[1].matchAll(/#[0-9A-F]{6}/gi)].map(m => m[0]); assert.equal(players.length, 8);
  for (const color of [...Object.values(GROUNDS), ...players, PAPER, OFF]) assert.ok(contrast(INK, color) >= 4.5, `${color} ${contrast(INK, color).toFixed(1)}`);
});
test('a name gets smaller down to 48, then it is cut off; whole letters only', () => {
  assert.deepEqual(fitted('Mia', 200, 64, width), { text: 'Mia', size: 64 });
  assert.deepEqual(fitted('Charlotte', 252, 64, width), { text: 'Charlotte', size: 56 });
  const cut = fitted('Maximilian-Alex', 240, 64, width); assert.equal(cut.size, 48); assert.match(cut.text, /^Maximilia…$/); assert.ok(width(cut.text, cut.size) <= 240);
  assert.equal(fitted('👩‍👩‍👧👩‍👩‍👧👩‍👩‍👧', 30, 48, () => 99).text, '👩‍👩‍👧…');
});

test('ArrowJam: names beside the scores if every one fits, or else all of them above, so that no score ever covers a name', () => {
  const four = heads(['Mia', 'Tobi', 'Juno', 'Pip'], 480, width); assert.equal(four.nameY, four.scoreY);
  const long = heads(['Mia', 'Charlotte Sophie'], 480, width); assert.ok(long.scoreY - long.nameY >= 64); assert.ok(long.top > four.top); assert.equal(long.name, 412);
  assert.ok(four.name + width('100,000', 64) <= 412, 'room for the highest score there is');
  assert.equal(Object.keys(WORDS).length, 5);
});

test('DashZone: for two to eight players the lanes fit, no cube covers another, and everybody sees at least as far ahead as before', () => {
  assert.equal(Math.round(courseWidth(1920, 1080)), 1185); assert.equal(Math.round(courseWidth(1280, 720)), 1185); assert.ok(courseWidth(1024, 768) >= 1185);
  for (let n = 2; n <= 8; n++) {
    const L = lanes(n); assert.ok(L.top >= 240 && L.bottom <= 1080, `${n} lanes`); assert.ok(L.tall >= 90, 'a name of 48 and the won rounds'); assert.ok(L.name >= 300);
    for (let i = 1; i < n; i++) assert.ok(L.cube(i) - L.cube(i - 1) >= DASH.cube, `${n} players: cubes ${i} and ${i - 1}`);
    // Before: the lanes began at 128 + 80 and every one was `dx` further right, on a course of 1170 units at 1920 x 1080.
    const dx = Math.max(34, Math.min(56, 200 / (n - 1))), before = 1170 - (208 + (n - 0.5) * dx);
    assert.ok(courseWidth(1920, 1080) - L.cube(n - 1) >= before, `${n} players: ${Math.round(courseWidth(1920, 1080) - L.cube(n - 1))} ahead, before ${Math.round(before)}`);
  }
});
test('DashZone: an obstacle comes in from beyond the right edge of every lane', () => {
  for (let n = 2; n <= 8; n++) assert.ok(lanes(n).cube(0) >= DASH.cubeX);
  assert.ok(touches({ x: DASH.cubeX, width: 20, height: 30, type: 'block' }, 0)); assert.equal(Math.round(SCALE * 600), 972);
});
test('DashZone says who won, who tied and whom it waits for', () => {
  const g = new DashEngine(() => 0.5); for (const id of ['a', 'b', 'c']) g.addPlayer({ id, name: id.toUpperCase(), color: '#fff' });
  assert.equal(headline(g), 'Round 1'); g.setAway('b', true); g.setAway('c', true); assert.equal(headline(g), 'Waiting for B, C'); g.setAway('b', false); g.setAway('c', false); g.step();
  g.endRound([g.cubes[0]]); assert.equal(headline(g), 'A wins the round!'); g.endRound([g.cubes[0], g.cubes[1]]); assert.equal(headline(g), 'A & B tie!'); g.endRound([...g.cubes]); assert.equal(headline(g), 'All down together!');
});
