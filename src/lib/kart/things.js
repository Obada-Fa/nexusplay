// What lies on the wool map: the sewing table of somebody who was called away. Drawn into the ground once, before the race.
import { at, ball, ell, flat, line, loft, mix, rr, solid } from "./sew.js";
import { half, PLACES, road, VERGE } from "./track.ts";

const DARK = "#212a2d", STEEL = "#b9c3c4", RUST = "#a4482f", OCHRE = "#c69a45", CREAM = "#efe3c6", WOOD = "#b08a58";
const turn = (q, a, x = 0, y = 0) => q.map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]);
/** A circle of thread; `line` with round ends, thick. */
const hoop = (rx, ry, x, y, w, c, b = 0) => line(at([...ell(rx, ry, x, y, 26), [x + rx, y]], .1), w, c, b);

/** Scissors that have already begun: from the side of the screws to the points, 13 long. */
const scissors = () => [-1, 1].flatMap(s => {
  const a = s * .2, blade = turn([[-.55, -.6], [.5, -.6], [.42, 1.5], [-.05 * s, 7.4], [-.5, 1.5]], a), arm = turn([[-.3, .4], [.3, .4], [.45, -3], [-.45, -3]], a, 0, 0);
  const [hx, hy] = turn([[0, -4.6]], a)[0];
  return [solid(at(blade, .1), s < 0 ? STEEL : mix(STEEL, DARK, .18), s * .1), flat(at(turn([[-.06, .4], [.06, .4], [0, 6.6]], a), .2), "#8b979a", .3), solid(at(arm, .1), RUST, s * .1), hoop(1.15, 1.7, hx + s * .5, hy, .62, RUST, s * .1)];
}).concat(ball(0, .1, .3, .36, OCHRE, 1));

/** A tomato for the pins that aren't in use. */
const pincushion = () => [loft(ell(2.5, 2.5), 0, ell(2.2, 2.2), .8, "#b5402f", "#7d2a22"), ...[0, 1, 2, 3, 4, 5].map(i => line([[0, 0, .9], [2.15 * Math.cos(i * 1.047), 2.15 * Math.sin(i * 1.047), .9]], .1, "#7d2a22", .5)),
  ...[0, 1, 2, 3, 4].map(i => solid(at(turn([[0, -.25], [0, .25], [1.25, 0]], i * 1.257 + .3), 1), "#6f7f4a", 1)),
  ...[[1.1, 1.2, .8], [-1.3, .7, 2.4], [-.5, -1.5, 4.4], [1.4, -.6, 5.8]].flatMap(([x, y, a], i) => [line([[x, y, 1], [x + 1.7 * Math.cos(a), y + 1.7 * Math.sin(a), 1]], .11, STEEL, 2), ball(x + 1.7 * Math.cos(a), y + 1.7 * Math.sin(a), 1, .3, [CREAM, OCHRE, "#4f7f7a", CREAM][i], 2.1)])];

const yarn = () => [...[[-1, .55], [1, .95]].flatMap(([s, a]) => { const [p, q] = turn([[0, -4.6], [0, 4.2]], s * a); return [line([[...p, .1], [...q, .1]], .3, WOOD, -1), ball(...q, .1, .42, RUST, -.9)]; }),
  loft(ell(2.5, 2.5), 0, ell(2.45, 2.45), .8, "#4f7f7a", "#3a5f5b"), ...[-1.5, -.9, -.3, .3, .9, 1.5].map(o => line(Array.from({ length: 11 }, (_, i) => { const t = (i / 10 - .5) * 2, m = Math.sqrt(6 - o * o); return [o + .5 * (1 - t * t), t * m, .9]; }), .15, "#375b57", 1)),
  ...[-1.2, -.4, .4].map(o => line(Array.from({ length: 9 }, (_, i) => { const t = (i / 8 - .5) * 2, m = Math.sqrt(3.4 - o * o); return [t * m, o + 1 + .4 * (1 - t * t) - .8, 1]; }), .15, "#8fb5ae", 1.4))];

/** One sock. The other one is not on this map. */
const sock = () => { const q = [[-1.4, 4.6], [1.4, 4.6], [1.45, .6], [1.9, -.7], [4.2, -1.5], [4.9, -2.7], [4.3, -3.9], [2.6, -4.1], [-.2, -3.1], [-1.4, -1.6]];
  return [flat(at(q, .1), "#8c6f8d"), ...[3.4, 2, .6].map(y => flat(at([[-1.4, y], [1.42, y], [1.42, y - .62], [-1.4, y - .62]], .12), CREAM, .1)), flat(at([[3.1, -1.08], [4.2, -1.5], [4.9, -2.7], [4.3, -3.9], [2.9, -4.08]], .13), OCHRE, .2),
    flat(at([[-1.4, -.3], [-1.4, -1.6], [-.2, -3.1], [.7, -3.38], [.4, -1.6]], .13), OCHRE, .2), flat(at([[-1.5, 4.7], [1.5, 4.7], [1.5, 3.95], [-1.5, 3.95]], .14), mix("#8c6f8d", DARK, .25), .2)]; };

const pocket = () => { const q = [[-4, 4], [4, 4], [4, -2.6], [0, -4.6], [-4, -2.6]], blue = "#56708a";
  return [solid([[-2.9, 2, .1], [-2.1, 2, .1], [-2.9, 7, .1], [-2.1, 7, .1]], OCHRE), solid([[-2.9, 7, .1], [-2.1, 7, .1], [-2.5, 8.3, .1]], "#e6c9a4", .1), solid([[-2.66, 7.8, .1], [-2.34, 7.8, .1], [-2.5, 8.3, .1]], DARK, .2),
    solid([[.2, 2, .1], [3.2, 2, .1], [.8, 5.7, .1], [2.2, 6.6, .1], [3.4, 5.2, .1]], CREAM, .1), solid(at(q, .2), blue, 1), flat(at([[-4, 4], [4, 4], [4, 3], [-4, 3]], .25), mix(blue, DARK, .22), 1.1),
    ...[.35, .7].map(d => line(at([[-4 + d, 2.8], [-4 + d, -2.6 + d * .4], [0, -4.6 + d * 1.1], [4 - d, -2.6 + d * .4], [4 - d, 2.8]], .3), .13, OCHRE, 1.4)), ball(-3.6, 3.5, .3, .2, OCHRE, 1.5), ball(3.6, 3.5, .3, .2, OCHRE, 1.5)]; };

const patch = () => { const c = "#8a5148", l = [-1.6, 0, 1.6]; return [solid(at(rr(6, 6, .3), .1), c), ...l.map(x => flat(at([[x - .32, -3], [x + .32, -3], [x + .32, 3], [x - .32, 3]], .12), mix(c, DARK, .3), .1)), ...l.map(y => flat(at([[-3, y - .32], [3, y - .32], [3, y + .32], [-3, y + .32]], .13), mix(c, OCHRE, .55), .2)),
  ...[-1, 1].flatMap(s => [-2.2, -.75, .75, 2.2].flatMap(t => [[s * 3, t], [t, s * 3]].flatMap(([x, y]) => [line([[x - .3, y - .3, .2], [x + .3, y + .3, .2]], .13, CREAM, 1), line([[x - .3, y + .3, .2], [x + .3, y - .3, .2]], .13, CREAM, 1.1)])))]; };

const safety = () => [line(at([[-3.6, .5], [-3.9, 0], [-3.6, -.5], [3.4, -.5]], .1), .2, STEEL), line(at([[-3.6, .5], [3.2, 1.25]], .1), .17, STEEL), solid(at(rr(1.5, 2.5, .5, 3.8, .2), .2), STEEL, 1), hoop(.42, .42, -4, 0, .18, STEEL, .5)];
const thimble = () => [loft(ell(1.7, 1.7), 0, ell(1.3, 1.3), 1.4, "#cfd6d3", "#8b979a"), loft(ell(1.85, 1.85), -.05, ell(1.8, 1.8), .2, null, STEEL, -.5), ...[[0, 1], [6, .45], [12, .9]].flatMap(([n, r]) => Array.from({ length: Math.max(1, n) }, (_, i) => ball(n && r * Math.cos(i / n * 6.283), n && r * Math.sin(i / n * 6.283), 1.5, .1, "#7d8a86", 1)))];
const spare = c => [loft(ell(1.3, 1.3), 0, ell(1.3, 1.3), .16, c, mix(c, DARK, .4)), flat(at(ell(.95, .95), .17), mix(c, DARK, .16), .1), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => flat(at(ell(.16, .16, x * .32, y * .32, 14), .18), DARK, .3))];
const daisy = () => [...[0, 1, 2, 3, 4, 5, 6].map(i => flat(at(turn(ell(.62, .3, .82, 0, 14), i * .8976), .1), CREAM)), flat(at(ell(.42, .42), .14), OCHRE, .5)];
const leaf = () => [line(at([[0, 0], [.3, -1.4], [.1, -2.8]], .1), .14, "#6f7f4a"), flat(at(turn(ell(.75, .3), -.5, .95, -1.7), .1), "#6f7f4a", .1)];

/** Beside the road at s; `far` counts from the rope, below 0 is the outside of the loop. */
const beside = (s, far, h = 0) => { const p = road(s, Math.sign(far) * (half(s) + VERGE) + far); return { x: p.x, y: p.y, h: p.h + h }; };
/** [what, its size in kart units, where]. Nothing here is ever touched: the rope is in between. */
export const THINGS = [
  [scissors, 17, { x: -17, y: 10, h: 1.15 }], [yarn, 11, beside(103, -6.5, .4)], [pincushion, 9, beside(204, 5, 0)], [sock, 11, beside(398, -7.5, 2.6)], [pocket, 18, beside(322, -8, 0)], [patch, 8, { x: -55, y: -6, h: .5 }],
  [safety, 11, { x: -23, y: -15, h: .9 }], [thimble, 5, beside(352, -4.2)], [() => spare("#a4482f"), 3.4, beside(122, -3.4)], [() => spare("#c69a45"), 3.4, beside(126, -5.6, 1)], [() => spare("#4f7f7a"), 3.4, beside(119, -6.4, 2)],
  ...[[12, -4.4], [15.5, -7], [505, -4.2], [6, 6], [9, 9.5], [40, 5]].flatMap(([s, far], i) => [[leaf, 7, beside(s, far, i * 1.7)], [daisy, 4, beside(s, far, i * 1.7)]]),
];
/** Tailor's chalk before the bends: which way it goes. [distance, 1 right or -1 left] */
export const BENDS = [[PLACES.zip[1] + 7, 1], [182, -1], [263, 1], [424, -1], [462, 1]];
/** A tape measure lies along the start. */
export const TAPE = { from: 24, to: 54, far: 1.5, wide: 1.9 };
/** Knitted into the big piece: the animal that all of this comes from. One letter per stitch; rows from the top. */
export const SHEEP = { x: 28.4, y: 5.5, rows: ["..WWWWW....", ".WWWWWWWDD.", "WWWWWWWDDDD", "WWWWWWWWDD.", "WWWWWWWW...", ".WWWWWW....", ".D.D.D.D...", ".D.D.D.D..."], W: CREAM, D: "#4a3a33" };
