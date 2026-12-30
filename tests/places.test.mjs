// The menu: every game stands on a place of its own, unlike its neighbours, and everything on it can be read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAMES } from '../src/lib/games.ts';
import { GROUNDS, INK, PAPER, TAB } from '../src/look/grounds.ts';
import { onPlace, placeOf, PLACES, textOn } from '../src/look/places.ts';

const source = name => readFileSync(new URL(`../src/look/${name}`, import.meta.url), 'utf8');
const linear = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const light = hex => { const [r, g, b] = linear(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** OKLab: distances are about as large as they look. The yellow and the pink of two games are 0.19 apart; two shades of one place at most 0.1 or so. */
const lab = hex => { const [r, g, b] = linear(hex), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
const apart = (a, b) => { const q = lab(b); return Math.hypot(...lab(a).map((v, i) => v - q[i])); };

test('every game on the shelf has a place and a drawing, and none is left over', () => {
  const ids = GAMES.map(g => g.id).sort(), drawn = source('backdrop.tsx').split('const DRAWINGS')[1].split('\n};')[0];
  assert.deepEqual(Object.keys(PLACES).sort(), ids);
  assert.deepEqual([...drawn.matchAll(/^ {2}(\w+): \(/gm)].map(m => m[1]).sort(), ids);
  assert.doesNotMatch(drawn, /#[0-9a-f]{3,8}\b/i, 'colours belong in places.ts, where they are checked');
  assert.equal(placeOf(undefined), undefined); assert.deepEqual(onPlace(undefined), {});
});

test('no two places have the same ground, and neighbours look nothing alike, also from the last game to the first', () => {
  assert.equal(new Set(Object.values(PLACES).map(p => p.ground)).size, GAMES.length);
  GAMES.forEach((game, i) => { const next = GAMES[(i + 1) % GAMES.length], far = apart(PLACES[game.id].ground, PLACES[next.id].ground); assert.ok(far >= 0.18, `${game.name} and ${next.name}: ${far.toFixed(2)}`); });
});

test('text and symbols are readable on the ground and on every shape, and the tab never disappears into it', () => {
  for (const [id, place] of Object.entries(PLACES)) {
    const text = textOn(place); assert.equal(text, place.dark ? PAPER : INK);
    for (const color of [place.ground, ...place.shades]) { assert.match(color, /^#[0-9a-f]{6}$/); assert.ok(contrast(text, color) >= 4.5, `${id} ${color}: ${contrast(text, color).toFixed(2)}`); }
    const on = onPlace(place); assert.equal(on.color, text); assert.equal(on['--np-ground'], place.ground);
    assert.ok(contrast(INK, on['--np-tab'] ?? TAB) >= 4.5); assert.ok(apart(on['--np-tab'] ?? TAB, place.ground) >= 0.1, id);
  }
});

test('the places of the menu are not the grounds of a running game: those also decide which games have a bar', () => {
  assert.deepEqual(Object.keys(GROUNDS).filter(id => !(id in PLACES)), []);
  assert.ok(Object.keys(GROUNDS).length < Object.keys(PLACES).length);
});

test('nothing goes on moving: only the arrival is animated, for as long as the look says, which is not at all with reduced motion', () => {
  const css = source('backdrop.module.css');
  assert.deepEqual([...css.matchAll(/animation: [^;]+/g)].map(m => m[0]), ['animation: right var(--np-move) both', 'animation: left var(--np-move) both']);
  assert.doesNotMatch(css, /infinite|filter|blur/); assert.match(source('look.css'), /prefers-reduced-motion: reduce\) \{\s*:root \{ --np-move: 0ms; \}/);
});
