import assert from "node:assert/strict";
import test from "node:test";
import { PerspectiveCamera, Vector3 } from "three";
import { BETS, CELL, FOLLOW, LAYOUT, WIDE, follow, stand } from "../src/lib/roulette/stage/camera.js";
import { FIELDS, piles } from "../src/lib/roulette/stage/chips.js";
import { HIGH, SPOTS, WIDE as WIDTH } from "../src/lib/roulette/table.js";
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

test("the whole betting table is in the picture while people bet, and with the wheel once the ball lies still", () => {
  const put = (s, x, y, z) => { camera.fov = s[6]; camera.position.set(...stand(s)); camera.lookAt(s[1], s[3], s[2]); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); return new Vector3(x, y, z).project(camera); };
  const corners = [[0, 0], [WIDTH, 0], [WIDTH, HIGH], [0, HIGH]].map(([x, y]) => [LAYOUT.x + x * CELL, 0, LAYOUT.z + y * CELL]);
  const rim = times(0, 6.2, .3).map(a => [Math.cos(a) * 4, 1, Math.sin(a) * 4]);
  // The cards of the players begin at -.55; at the end of a round the names of the winners end at .2.
  for (const [shot, points, top] of [[BETS, corners, .75], [WIDE, [...corners, ...rim], .205]]) for (const c of points) {
    const p = put(shot, ...c); assert.ok(Math.abs(p.x) < .95 && p.y > -.55 && p.y < top, `${c}: ${p.x.toFixed(2)}, ${p.y.toFixed(2)}`);
  }
});

test("chips lie exactly on their line or corner, and nobody's chips are lost in a pile", () => {
  const player = (color, ...bets) => ({ color, bets: bets.map(([bet, amount]) => ({ bet, amount })) });
  const [a, b, c] = piles([player("#a", ["n17-20", 10], ["red", 5]), player("#b", ["n17-20", 100]), player("#c", ["n1-2-4-5", 1])]);
  assert.deepEqual([a.x, a.y, a.below, a.count], [7, 1.5, 0, 2]); assert.deepEqual([c.x, c.y, c.below], [7, 1.5, 2], "on top of the others");
  assert.equal(b.y > 4 && b.y < 5, true);
  const crowd = Array.from({ length: 8 }, (_, i) => player(`#${i}`, ...[...SPOTS.keys()].map(bet => [bet, 500])));
  const all = piles(crowd); assert.equal(all.length, 8 * SPOTS.size);
  for (const [bet, s] of SPOTS) {
    const here = all.filter(p => s.w > 1 ? Math.abs(p.x - s.x) <= s.w / 2 && Math.abs(p.y - s.y) < .5 : p.x === s.x && p.y === s.y);
    assert.equal(here.length, 8, bet); assert.ok(Math.max(...here.map(p => p.below + p.count)) <= 16, bet);
    assert.equal(new Set(here.map(p => `${p.x}:${p.y}:${p.below}`)).size, 8, `${bet}: a place of their own`);
  }
  assert.equal(new Set(FIELDS.map(f => f[0])).size, [...SPOTS.values()].filter(s => s.w).length);
});

test("a round ends with the whole table, and every shot looks forward", () => {
  for (const { shot } of spins) {
    const end = shot(12); assert.deepEqual(end.slice(1), WIDE.slice(1));
    for (const s of [BETS, ...times(0, 12, .1).map(shot)]) assert.ok(s.every(Number.isFinite) && s[4] > 0);
  }
});
