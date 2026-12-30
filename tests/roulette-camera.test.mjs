import assert from "node:assert/strict";
import test from "node:test";
import { PerspectiveCamera, Vector3 } from "three";
import { BETS, FOLLOW, WIDE, follow, stand } from "../src/lib/roulette/stage/camera.js";
import { plan, pocketAngle } from "../src/lib/roulette/stage/spin.js";

const times = (from, to, step = .02) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const spins = [0, 17, 26, 32, 36].map(n => { const spin = plan(n); return { n, spin, shot: follow(spin) }; });
const camera = new PerspectiveCamera(40, 16 / 9, .1, 120);
/** Where the ball is in the picture: -1 to 1, right and up. */
function seen(spin, shot, t) {
  const s = shot(t), b = spin.ball(t); camera.fov = s[6]; camera.position.set(...stand(s)); camera.lookAt(s[1], s[3], s[2]); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  return new Vector3(Math.cos(b.angle) * b.r, b.y, Math.sin(b.angle) * b.r).project(camera);
}

test("the ball is in the picture during the whole spin, above the cards of the players", () => {
  for (const { n, spin, shot } of spins) for (const t of times(0, FOLLOW.away)) {
    const p = seen(spin, shot, t);
    assert.ok(Math.abs(p.x) < .8 && p.y > -.65 && p.y < .85, `number ${n} at ${t.toFixed(2)}: ${p.x.toFixed(2)}, ${p.y.toFixed(2)}`);
  }
});

test("once it has caught up, the camera turns with the ball and ends on its pocket", () => {
  for (const { spin, shot } of spins) {
    for (const t of times(FOLLOW.caught, FOLLOW.calm)) assert.ok(Math.abs(seen(spin, shot, t).x) < .01, `not on the ball at ${t}`);
    for (const t of times(FOLLOW.calm, FOLLOW.away)) assert.ok(Math.abs(seen(spin, shot, t).x) < .4, `lost the ball at ${t}`);
    assert.ok(Math.abs(shot(9)[0] - spin.wheel(9) - pocketAngle(spin.number)) % (Math.PI * 2) < 1e-6);
  }
});

test("the camera never jumps and never turns faster than half a round a second", () => {
  for (const { shot } of spins) {
    let before = shot(0);
    for (const t of times(.02, 12)) {
      const s = shot(t), a = stand(before), b = stand(s);
      assert.ok(Math.abs(s[0] - before[0]) / .02 < Math.PI, `turns too fast at ${t.toFixed(2)}`);
      assert.ok(Math.hypot(...b.map((v, i) => v - a[i])) / .02 < 22, `jumps at ${t.toFixed(2)}`);
      before = s;
    }
  }
});

test("a round ends with the whole table, and every shot looks forward", () => {
  for (const { shot } of spins) {
    const end = shot(12); assert.deepEqual(end.slice(1), WIDE.slice(1));
    for (const s of [BETS, ...times(0, 12, .1).map(shot)]) assert.ok(s.every(Number.isFinite) && s[4] > 0);
  }
});
