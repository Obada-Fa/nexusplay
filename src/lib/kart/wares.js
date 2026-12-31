// What comes out of a box, sewn like everything else, and pictures of karts and items for the choice, the hem and the phones.
import { VIEW } from "./engine.ts";
import { at, ball, ell, flat, K, line, loft, look, mix, place, reseed, rr, sew, solid, st, wool } from "./sew.js";

const DARK = '#212a2d', CREAM = '#f1e6cb', RUBBER = '#a5602c';
/** A parcel in pale cloth, so it shows on every road, tied with yarn. */
export const box = () => [loft(rr(1.25, 1.1, .12), .02, rr(1.25, 1.1, .12), .95, '#f3e6c6', '#cbb083'),
  line([[0, -.56, .02], [0, -.56, .96], [0, .56, .96]], .13, wool.rust, .5), line([[-.63, 0, .96], [.63, 0, .96]], .13, wool.rust, .5),
  line([[0, 0, .98], [-.34, .12, 1.22], [-.3, -.14, 1.1], [0, 0, .98], [.34, .12, 1.22], [.3, -.14, 1.1], [0, 0, .98]], .1, wool.rust, .9)];
export const yarn = c => { const d = mix(c, '#2b2430', .35), l = mix(c, '#fff6e0', .35), // Threads around it, on the side one sees
  arc = (a, bend, col) => line(Array.from({ length: 13 }, (_, i) => { const t = -1.35 + i * .225, x = .52 * Math.sin(t), v = .52 * Math.cos(t) * bend, u = x * Math.cos(a) - v * Math.sin(a), w = x * Math.sin(a) + v * Math.cos(a); return [u, w * VIEW.tilt, .56 + w * VIEW.rise]; }), .065, col, 1.2);
  return [ball(0, 0, .56, .56, c), arc(.6, .75, d), arc(.6, .45, l), arc(.6, .15, d), arc(-2.2, .8, l), arc(-2.2, .5, d), arc(-2.2, .2, l)]; };
export const trap = (c = wool.rust, r = .8) => [loft(ell(r, r), 0, ell(r, r), .16, c, mix(c, '#2b2430', .4)), flat(at(ell(r * .72, r * .72), .165), mix(c, '#2b2430', .2), .1), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => flat(at(ell(r * .12, r * .12, x * r * .26, y * r * .26, 14), .17), DARK, .3))];
const elastic = () => [line(at(rr(1.5, .8, .38, 0, 0), .5).map(([x, y]) => [x * .9 + y * .35, 0, .62 + y * 1.1 - x * .1]).concat([[.81, 0, .53]]), .22, RUBBER, .2)];
const dome = (r, z) => ell(r * Math.sqrt(1 - z * z * .92), r * Math.sqrt(1 - z * z * .92), 0, 0, 30);
const teapot = () => [0, 1, 2, 3].map(i => loft(dome(.85, i / 4), i * .3, dome(.85, (i + 1) / 4), (i + 1) * .3, null, i % 2 ? CREAM : wool.teal, i * .3)).concat([flat(at(dome(.85, 1), 1.2), wool.teal, 1.3), ball(0, 0, 1.36, .22, wool.rust, 2)]);
/** The sole: straight behind, pointed in front. */
const SOLE = (() => { const o = []; for (let i = 0; i <= 12; i++) { const t = i / 12; o.push([.98 * Math.pow(Math.sin(t * Math.PI / 2), .85), 2.05 - 2.5 * t]); } return [...o, [.98, -1.35], [.86, -1.5], [-.86, -1.5], [-.98, -1.35], ...o.slice(1).reverse().map(([x, y]) => [-x, y])]; })();
const sole = q => SOLE.map(([x, y]) => [x * q, y * q - .03]);
/** What the kart stands on: the steel, and the shell of the iron without its handle. */
export const plate = () => [loft(SOLE, .04, SOLE, .28, '#dfe4e0', '#7b8789', -1.4), loft(sole(.66), .3, sole(.58), .62, wool.teal, mix(wool.teal, '#2b2430', .3), -1), ...[[0, 1.72], [-.17, 1.46], [.17, 1.46]].map(([x, y]) => flat(at(ell(.08, .08, x, y, 10), .3), DARK, -.9))];
const iron = () => [loft(SOLE, .04, SOLE, .26, '#dfe4e0', '#7b8789', -1), loft(sole(.86), .3, sole(.6), .95, wool.teal, mix(wool.teal, '#2b2430', .3)),
  line([[0, .62, .9], [0, .5, 1.75]], .26, '#5b4334', .8), line([[0, -.75, .9], [0, -.8, 1.75]], .26, '#5b4334', .8), line([[0, .75, 1.78], [0, -1.05, 1.78]], .36, '#8a5a2e', 1.4)];
/** Wings up, or spread out flat. */
export const moth = up => { const u = up ? .78 : 1, z = up ? .5 : .04, wing = s => [[.06 * s, .4, .6], [1.02 * u * s, .66, .6 + z], [1.1 * u * s, .05, .6 + z], [.6 * u * s, -.55, .6 + z * .5], [.06 * s, -.3, .6]]; return [flat(wing(-1), '#c9ab84', .1), flat(wing(1), '#ddc69f', .1), ...[-1, 1].map(s => flat(at(ell(.13 * u, .13, .66 * u * s, .2, 14), .61 + z * .66), '#6d5b49', .4)), solid([...at(ell(.12, .1, 0, .45, 10), .62), ...at(ell(.12, .1, 0, -.55, 10), .62), ...at(ell(.09, .3, 0, 0, 10), .8)], '#6d5b49', .6), line([[.05, .5, .7], [.25, .85, .8]], .05, '#6d5b49', .6), line([[-.05, .5, .7], [-.25, .85, .8]], .05, '#6d5b49', .6)]; };
/** A small knitted cosy over the back of the kart: the driver looks out in front of it. */
export const cosy = () => { const half = i => Array.from({ length: 15 }, (_, j) => { const a = Math.PI * (1 + j / 14), q = 1 - i * i * .028; return [.84 * q * Math.cos(a), -.6 + .8 * q * Math.sin(a)]; });
  return [...[0, 1, 2].map(i => loft(half(i), .08 + i * .26, half(i + 1), .34 + i * .26, i === 2 ? CREAM : null, i % 2 ? wool.teal : CREAM, 1 + i * .1)), ball(0, -1.02, .95, .17, wool.rust, 2)]; };
const WARES = { yarn: () => yarn('#3f8fb8'), button: () => trap(wool.rust, .9), elastic, cosy: teapot, iron, moth: () => moth(false), box };

/** The camera's angle, with the middle of a thing at cx, cy and k pixels per unit. */
const seen = (cx, cy, k) => look(P => [cx + P[0] * k, cy - (P[1] * VIEW.tilt + P[2] * VIEW.rise) * k, k], P => P[1] * VIEW.rise - P[2] * VIEW.tilt);
export function drawKart(g, id, paint, cx, cy, k, h = .55) { reseed(7); seen(cx, cy + k * .45, k); sew(g, place(K[id]({ ...st, paint }), { x: 0, y: 0, h })); }
export function drawWare(g, item, cx, cy, k) { reseed(7); seen(cx, cy + k * (item === 'button' ? 0 : .42), k); sew(g, place(WARES[item](), { x: 0, y: 0, h: item === 'iron' ? .9 : item === 'box' ? .35 : 0 })); }
