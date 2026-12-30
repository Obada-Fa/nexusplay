import test from 'node:test';
import assert from 'node:assert/strict';
import { DOUBLE_MS, HOLD_MS, MOST_ZOOM, QUIET_MS, SLOP, TableTouch, WHOLE, betUnder, placeOf, within } from '../src/lib/roulette/touch.ts';
import { SPOTS } from '../src/lib/roulette/table.js';

const UP = { w: 340, h: 364, up: true }, LYING = { w: 616, h: 215, up: false };
/** Fingers on a table with a clock the test moves. `zoom`: pinched in around the middle first. */
function table(t, box = UP, zoom = 1) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 1000;
  const bets = [], views = []; let lit = null;
  const touch = new TableTouch({ aim: bet => { lit = bet; }, bet: bet => bets.push(bet), view: v => views.push(v), now: () => now });
  touch.resize(box);
  const o = {
    touch, bets, views, get lit() { return lit; }, get view() { return touch.view; },
    wait(ms) { now += ms; t.mock.timers.tick(ms); },
    /** Where a bet is on the screen right now. */
    at(bet) { const p = placeOf(bet, box.up), v = touch.view; return [v.x + p.x * box.w * v.k, v.y + p.y * box.h * v.k]; },
    tap(bet, ms = 40) { const p = o.at(bet); touch.down(1, ...p); o.wait(ms); touch.up(1, ...p); },
    pinch(k) {
      const [x, y] = [box.w / 2, box.h / 2]; touch.down(1, x - 30, y); touch.down(2, x + 30, y);
      for (let i = 1; i <= 10; i++) { const d = 30 * (1 + (k - 1) * i / 10); touch.move(1, x - d, y); touch.move(2, x + d, y); }
      touch.up(1, x - 30 * k, y); touch.up(2, x + 30 * k, y);
    },
  };
  if (zoom > 1) { o.pinch(zoom); assert.ok(Math.abs(touch.view.k - zoom) < 1e-6); }
  return o;
}

test('a finger on any bet means that bet, upright and lying, whole and zoomed anywhere', () => {
  for (const box of [UP, LYING, { w: 370, h: 560, up: true }]) for (const view of [WHOLE, { k: 2, x: -100, y: -80 }, { k: MOST_ZOOM, x: -700, y: -300 }]) for (const bet of SPOTS.keys()) {
    const p = placeOf(bet, box.up);
    assert.equal(betUnder(view.x + p.x * box.w * view.k, view.y + p.y * box.h * view.k, view, box), bet, `${bet} at ${view.k}`);
  }
  // Upright: 0 at the top, 1 2 3 from left to right, the last row at the bottom.
  const [one, three, last, zero] = ['n1', 'n3', 'n34', 'n0'].map(b => placeOf(b, true));
  assert.ok(zero.y < one.y && one.y < last.y && one.x < three.x && one.y === three.y);
});

test('a line is as wide for a finger at every zoom, and a number always keeps its middle', () => {
  const share = (view, box) => { let line = 0, n = 0; const p = placeOf('n17', box.up); for (let i = -.49; i < .5; i += .01) { n++; if (betUnder(view.x + (p.x + i * p.w) * box.w * view.k, view.y + p.y * box.h * view.k, view, box) !== 'n17') line++; } return line / n; };
  const whole = share(WHOLE, UP), near = share({ k: 3, x: 0, y: 0 }, UP);
  assert.ok(whole > .3 && whole <= .62, String(whole)); assert.ok(near < whole && near > .28, String(near));
  for (const [x, y] of [[-5, 50], [400, 50], [10, 5], [50, 900]]) assert.equal(betUnder(x, y, WHOLE, UP), null);
});

test('the whole table: sliding aims, lifting bets, sliding off bets nothing', t => {
  const o = table(t); const { touch } = o;
  touch.down(1, ...o.at('n17')); assert.equal(o.lit, 'n17'); assert.deepEqual(o.bets, []);
  touch.move(1, ...o.at('n17-20')); assert.equal(o.lit, 'n17-20'); touch.move(1, ...o.at('n16-17-19-20')); touch.up(1, ...o.at('n16-17-19-20'));
  assert.deepEqual(o.bets, ['n16-17-19-20']); assert.equal(o.lit, null); assert.deepEqual(o.view, WHOLE, 'the whole table does not move');
  touch.down(1, ...o.at('red')); touch.move(1, -20, 100); assert.equal(o.lit, null); touch.up(1, -20, 100); assert.equal(o.bets.length, 1);
  // Two quick taps on the whole table are two bets: there is nothing to go back to, and that is how chips are added.
  o.tap('red'); o.tap('red'); assert.deepEqual(o.bets.slice(1), ['red', 'red']);
});

test('a pinch bets nothing, whichever finger comes or goes first, and stays inside', t => {
  const o = table(t), { touch } = o;
  o.pinch(2.5); o.wait(2000); assert.deepEqual(o.bets, []); assert.equal(o.view.k, 2.5);
  // The first finger already lit something and slid before the second one came.
  o.pinch(.1); assert.deepEqual(o.view, WHOLE); touch.down(1, ...o.at('red')); o.wait(300); touch.move(1, ...o.at('black')); touch.down(2, 20, 20); assert.equal(o.lit, null);
  touch.move(2, 300, 300); touch.up(1, ...o.at('black')); touch.move(2, 100, 100); touch.up(2, 100, 100); o.wait(2000); assert.deepEqual(o.bets, []);
  // Three fingers, and one taken away by the system.
  for (const id of [1, 2, 3]) touch.down(id, 50 * id, 60 * id); touch.cancel(2); touch.up(1, 50, 60); touch.up(3, 150, 180); o.wait(2000); assert.deepEqual(o.bets, []);
  o.pinch(9); assert.equal(o.view.k, MOST_ZOOM); o.pinch(.05); assert.deepEqual(o.view, WHOLE); o.pinch(1.03); assert.deepEqual(o.view, WHOLE, 'a hardly zoomed table is whole');
  for (const v of o.views) assert.deepEqual(within(v, UP), v, 'never a gap beside the table');
  o.tap('n5'); assert.deepEqual(o.bets, ['n5'], 'and then a tap is a tap again');
});

test('what is between the fingers stays there while zooming', t => {
  const o = table(t, LYING), { touch } = o, [x, y] = o.at('n17-20');
  touch.down(1, x - 20, y); touch.down(2, x + 20, y); touch.move(1, x - 50, y); touch.move(2, x + 50, y);
  assert.ok(o.at('n17-20').every((v, i) => Math.abs(v - [x, y][i]) < 1e-6)); assert.equal(o.view.k, 2.5);
});

test('zoomed: a drag moves the table and bets nothing; a small shake is still a tap', t => {
  const o = table(t, UP, 2.5), { touch } = o, before = o.view, [x, y] = o.at('n16');
  touch.down(1, x, y); assert.equal(o.lit, 'n16'); touch.move(1, x + SLOP + 10, y); assert.equal(o.lit, null); touch.move(1, x + 60, y + 30); touch.up(1, x + 60, y + 30);
  o.wait(2000); assert.deepEqual(o.bets, []); assert.deepEqual([o.view.x - before.x, o.view.y - before.y], [60, 30]);
  touch.down(1, x, y); o.wait(500); // held still: now it aims, and the table stays
  const held = o.view; touch.move(1, x + 80, y); assert.deepEqual(o.view, held); touch.up(1, x + 80, y); assert.equal(o.bets.length, 1);
  const p = o.at('n16'); touch.down(1, ...p); touch.move(1, p[0] + 4, p[1] + 4); touch.up(1, p[0] + 4, p[1] + 4); o.wait(DOUBLE_MS); assert.deepEqual(o.bets.slice(1), ['n16']);
});

test('zoomed: a double-tap goes back to the whole table and leaves no bet; a third tap means nothing', t => {
  const o = table(t, UP, 2.5);
  o.tap('n16'); assert.equal(o.lit, 'n16', 'lit while it waits'); o.wait(100); o.tap('n16');
  assert.deepEqual(o.view, WHOLE); o.touch.down(1, 100, 100); o.touch.up(1, 100, 100); o.wait(2000); assert.deepEqual(o.bets, []); assert.equal(o.lit, null);
  o.wait(QUIET_MS); o.tap('n16'); assert.deepEqual(o.bets, ['n16']);
});

test('zoomed: every single tap counts once, also quick ones on different bets', t => {
  const o = table(t, UP, 2.5);
  o.tap('n16'); o.wait(DOUBLE_MS - 1); assert.deepEqual(o.bets, []); o.wait(1); assert.deepEqual(o.bets, ['n16']); assert.equal(o.lit, null);
  o.tap('n16'); o.wait(DOUBLE_MS + 10); assert.equal(o.bets.length, 2, 'slowly again adds chips');
  o.tap('n16'); o.wait(50); o.tap('n19'); assert.deepEqual(o.bets.slice(2), ['n16']); o.wait(DOUBLE_MS); assert.deepEqual(o.bets.slice(2), ['n16', 'n19']);
  // A second touch in the same place that turns out to be a drag or a long aim: the first was a whole tap.
  const p = o.at('n16'); o.tap('n16'); o.touch.down(1, ...p); o.touch.move(1, p[0] + 40, p[1]); o.touch.up(1, p[0] + 40, p[1]); o.wait(2000); assert.deepEqual(o.bets.slice(4), ['n16']);
  o.tap('n16'); o.touch.down(1, ...o.at('n16')); o.wait(HOLD_MS); assert.deepEqual(o.bets.slice(5), ['n16']); o.touch.up(1, ...o.at('n16')); assert.deepEqual(o.bets.slice(5), ['n16', 'n16']);
});

test('a finger the system takes away, a turned phone and the end of the round bet nothing', t => {
  const o = table(t, UP, 2), { touch } = o;
  touch.down(1, ...o.at('n16')); touch.cancel(1); touch.up(1, ...o.at('n16')); o.wait(2000); assert.deepEqual(o.bets, []);
  o.tap('n16'); touch.resize(LYING); o.wait(2000); assert.deepEqual(o.bets, []); assert.deepEqual(o.view, WHOLE); assert.equal(o.lit, null);
  touch.down(1, 100, 100); touch.stop(); touch.up(1, 100, 100); o.wait(2000); assert.deepEqual(o.bets, []);
});
