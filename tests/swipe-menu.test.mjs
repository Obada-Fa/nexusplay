// What a swipe or tap means on the main remote's menus.
import test from "node:test";
import assert from "node:assert/strict";
import { latest, pauseStep, setupStep, wrap } from "../src/lib/swipe-menu.ts";

test("lists go round past both ends, one step at a time", () => {
  assert.equal(wrap(6, 1, 7), 0);
  assert.equal(wrap(0, -1, 7), 6);
  let at = 0;
  for (let i = 0; i < 10; i++) at = wrap(at, 1, 7);
  assert.equal(at, 3);
});

test("pause menu: up and down choose, left and right are the volume, tap is OK", () => {
  assert.deepEqual(pauseStep(false, "cancel", "up"), { command: "up" });
  assert.deepEqual(pauseStep(false, "cancel", "down"), { command: "down" });
  assert.deepEqual(pauseStep(false, "cancel", "left"), { turn: "down" });
  assert.deepEqual(pauseStep(false, "cancel", "right"), { turn: "up" });
  assert.deepEqual(pauseStep(false, "cancel", "ok"), { command: "select" });
});

test("a question: a swipe only marks an answer, a tap gives the marked one, Cancel unless swiped", () => {
  for (const key of ["up", "down", "left", "right"]) assert.equal(pauseStep(true, "cancel", key).command, undefined);
  assert.deepEqual(pauseStep(true, "cancel", "ok"), { command: "cancel" });
  assert.deepEqual(pauseStep(true, "confirm", "down"), { choice: "confirm" }); // a repeating finger stays there
  assert.deepEqual(pauseStep(true, "confirm", "up"), { choice: "cancel" });
  assert.deepEqual(pauseStep(true, "confirm", "ok"), { command: "confirm" });
});

test("set-up: up and down pick the row, left and right change it, tap goes on", () => {
  assert.deepEqual(setupStep(0, 4, "up"), { row: 3 });
  assert.deepEqual(setupStep(3, 4, "down"), { row: 0 });
  assert.deepEqual(setupStep(1, 4, "ok"), { row: 2 });
  assert.deepEqual(setupStep(1, 4, "left"), { row: 1, change: -1 });
  assert.deepEqual(setupStep(1, 4, "right"), { row: 1, change: 1 });
});

test("quick swipes count on from what was just sent, later the TV's word counts again", () => {
  assert.equal(latest(null, "a", 0), "a");
  assert.equal(latest({ value: "c", at: 100 }, "a", 400), "c");
  assert.equal(latest({ value: "c", at: 100 }, "a", 2000), "a");
});
