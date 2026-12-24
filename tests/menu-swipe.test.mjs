// The main remote's swipe area in ArrowJam's menus.
import test from "node:test";
import assert from "node:assert/strict";
import { MENU, MenuSwipe } from "../src/lib/rhythm/menu-swipe.ts";

function area(may = () => true) {
  const sent = [], waiting = new Map();
  let now = 0, next = 1;
  const timers = { set: (fn, ms) => { waiting.set(next, { fn, at: now + ms }); return next++; }, clear: id => waiting.delete(id) };
  const pass = ms => {
    const end = now + ms;
    for (;;) {
      const due = [...waiting].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      waiting.delete(due[0]); now = due[1].at; due[1].fn();
    }
    now = end;
  };
  return { sent, pass, waiting, touch: new MenuSwipe(key => sent.push(key), may, timers) };
}
const swipe = (touch, id, dx, dy, t = 0) => { touch.down(id, 200, 200, t); touch.move(id, 200 + dx, 200 + dy, t + 60); };

test("a swipe in each direction is one step and never also an OK", () => {
  for (const [dx, dy, dir] of [[0, -80, "up"], [0, 80, "down"], [-80, 0, "left"], [80, 0, "right"]]) {
    const a = area();
    swipe(a.touch, 1, dx, dy);
    a.touch.move(1, 200 + dx * 2, 200 + dy * 2, 80);
    a.touch.up(1, 200 + dx * 2, 200 + dy * 2, 100);
    assert.deepEqual(a.sent, [dir]);
    assert.equal(a.waiting.size, 0);
  }
});

test("a tap is OK; a long rest, a short swipe, a diagonal drag or a drag back is not", () => {
  const a = area();
  a.touch.down(1, 10, 10, 0); a.touch.up(1, 15, 13, 90);
  assert.deepEqual(a.sent, ["ok"]);
  a.touch.down(2, 10, 10, 1000); a.touch.up(2, 10, 10, 1001 + MENU.tap);
  a.touch.down(3, 10, 10, 3000); a.touch.up(3, 10, 30, 3050); // 20 px: more than a tap, less than a swipe
  a.touch.down(4, 10, 10, 4000); a.touch.up(4, 90, 90, 4050);
  a.touch.down(5, 100, 100, 5000); a.touch.move(5, 100, 120, 5050); a.touch.up(5, 100, 100, 5100);
  assert.deepEqual(a.sent, ["ok"]);
});

test("a slow drag and a flick seen only at the lifting are one step each", () => {
  const a = area();
  a.touch.down(1, 100, 300, 0);
  for (let y = 298, t = 40; y >= 200; y -= 2, t += 40) { a.touch.move(1, 100, y, t); a.pass(40); } // still travelling: no repeat
  a.touch.cancel(1);
  a.touch.down(2, 100, 100, 5000); a.touch.up(2, 180, 100, 5040);
  assert.deepEqual(a.sent, ["up", "right"]);
});

test("holding after a swipe repeats at a calm pace until the finger lifts or is cancelled", () => {
  for (const end of ["up", "cancel"]) {
    const a = area();
    swipe(a.touch, 1, 0, 80);
    a.pass(MENU.wait - 1); assert.equal(a.sent.length, 1);
    a.pass(1); assert.equal(a.sent.length, 2);
    a.pass(MENU.every * 3); assert.deepEqual(a.sent, Array(5).fill("down"));
    if (end === "up") a.touch.up(1, 200, 280, 2000); else a.touch.cancel(1);
    a.pass(5000); assert.equal(a.sent.length, 5);
  }
});

test("a second finger makes no OK and no extra step", () => {
  const a = area();
  a.touch.down(1, 100, 100, 0); a.touch.down(2, 200, 200, 20);
  a.touch.up(1, 100, 100, 100); a.touch.up(2, 200, 200, 120);
  assert.deepEqual(a.sent, []);
  swipe(a.touch, 3, 0, -80, 2000);
  a.touch.down(4, 50, 50, 2100); a.touch.move(4, 150, 50, 2130); a.touch.up(4, 150, 50, 2150);
  assert.deepEqual(a.sent, ["up"]);
  a.pass(MENU.wait); assert.deepEqual(a.sent, ["up", "up"]); // the first finger goes on
});

test("a thumb resting on the glass doesn't block the area", () => {
  const a = area();
  a.touch.down(1, 5, 400, 0);
  a.touch.down(2, 200, 200, 3000); a.touch.up(2, 200, 200, 3080);
  swipe(a.touch, 3, -80, 0, 4000); a.touch.up(3, 120, 200, 4100);
  assert.deepEqual(a.sent, ["ok", "left"]);
});

test("a new screen stops the repeating, and a finger from the last screen presses nothing", () => {
  const a = area();
  a.touch.down(1, 100, 100, 0); a.touch.reset(); a.touch.up(1, 100, 100, 80);
  assert.deepEqual(a.sent, []);
  swipe(a.touch, 2, 0, 80, 1000); a.touch.reset();
  a.pass(5000); a.touch.move(2, 200, 400, 6000); a.touch.up(2, 200, 400, 6010);
  assert.deepEqual(a.sent, ["down"]);
  a.touch.down(3, 100, 100, 7000); a.touch.up(3, 100, 100, 7050);
  assert.deepEqual(a.sent, ["down", "ok"]);
});

test("while the area must stay silent nothing is sent, and a repeat ends for good", () => {
  let open = true;
  const a = area(() => open);
  swipe(a.touch, 1, 0, 80);
  open = false; a.pass(MENU.wait); open = true; a.pass(5000);
  assert.deepEqual(a.sent, ["down"]);
  assert.equal(a.waiting.size, 0);
  open = false; a.touch.down(2, 1, 1, 9000); a.touch.up(2, 1, 1, 9050);
  assert.deepEqual(a.sent, ["down"]);
});

test("clear forgets fingers whose lifting never arrives", () => {
  const a = area();
  swipe(a.touch, 1, 0, 80); a.touch.clear();
  a.touch.down(2, 1, 1, 100); a.touch.up(2, 1, 1, 150);
  a.pass(5000); assert.deepEqual(a.sent, ["down", "ok"]);
});

test("the repeating waits until the finger rests, and then goes on whatever it does", () => {
  const a = area();
  swipe(a.touch, 1, 0, 80);
  a.pass(400); a.touch.move(1, 200, 320, 460); a.pass(400);
  assert.equal(a.sent.length, 1);
  a.touch.move(1, 203, 322, 900); a.pass(100); // a trembling finger is resting
  assert.equal(a.sent.length, 2);
  a.touch.move(1, 260, 380, 950); a.pass(MENU.every);
  assert.deepEqual(a.sent, ["down", "down", "down"]);
});
