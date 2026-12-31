// What comes out of a box, sewn like everything else, and pictures of karts and items for the choice, the hem and the phones.
import { VIEW } from "./engine.ts";
import { at, ball, ell, flat, K, line, loft, look, mix, place, reseed, rr, sew, solid, st, wool } from "./sew.js";

const DARK = '#212a2d', CREAM = '#f1e6cb', METAL = '#b9c3c4', RUBBER = '#c98a4b';
/** A parcel in brown cloth, tied with yarn. */
export const box = () => [loft(rr(1.25, 1.1, .12), .02, rr(1.25, 1.1, .12), .95, '#d9b98a', '#a98559'),
  line([[0, -.56, .02], [0, -.56, .96], [0, .56, .96]], .13, wool.rust, .5), line([[-.63, 0, .96], [.63, 0, .96]], .13, wool.rust, .5),
  line([[0, 0, .98], [-.34, .12, 1.22], [-.3, -.14, 1.1], [0, 0, .98], [.34, .12, 1.22], [.3, -.14, 1.1], [0, 0, .98]], .1, wool.rust, .9)];
export const yarn = c => { const d = mix(c, '#2b2430', .35), l = mix(c, '#fff6e0', .35), // Threads around it, on the side one sees
  arc = (a, bend, col) => line(Array.from({ length: 13 }, (_, i) => { const t = -1.35 + i * .225, x = .52 * Math.sin(t), v = .52 * Math.cos(t) * bend, u = x * Math.cos(a) - v * Math.sin(a), w = x * Math.sin(a) + v * Math.cos(a); return [u, w * VIEW.tilt, .56 + w * VIEW.rise]; }), .065, col, 1.2);
  return [ball(0, 0, .56, .56, c), arc(.6, .75, d), arc(.6, .45, l), arc(.6, .15, d), arc(-2.2, .8, l), arc(-2.2, .5, d), arc(-2.2, .2, l)]; };
export const trap = (c = wool.rust, r = .8) => [loft(ell(r, r), 0, ell(r, r), .16, c, mix(c, '#2b2430', .4)), flat(at(ell(r * .72, r * .72), .165), mix(c, '#2b2430', .2), .1), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => flat(at(ell(r * .12, r * .12, x * r * .26, y * r * .26, 14), .17), DARK, .3))];
const elastic = () => [line(at(rr(1.5, .8, .38, 0, 0), .5).map(([x, y]) => [x * .9 + y * .35, 0, .62 + y * 1.1 - x * .1]).concat([[.81, 0, .53]]), .17, RUBBER, .2)];
const dome = (r, z) => ell(r * Math.sqrt(1 - z * z * .92), r * Math.sqrt(1 - z * z * .92), 0, 0, 30);
const cosy = () => [0, 1, 2, 3].map(i => loft(dome(.85, i / 4), i * .3, dome(.85, (i + 1) / 4), (i + 1) * .3, null, i % 2 ? CREAM : wool.teal, i * .3)).concat([flat(at(dome(.85, 1), 1.2), wool.teal, 1.3), ball(0, 0, 1.36, .22, wool.rust, 2)]);
/** Seen from above it is a pointed plate; the kart stands on it. */
export const plate = () => { const o = []; for (let i = 0; i <= 12; i++) { const t = i / 12; o.push([1.05 * Math.pow(Math.sin(t * Math.PI / 2), .75), 1.95 - 2.5 * t]); } const f = [...o, [1.02, -1.3], [.7, -1.5], [-.7, -1.5], [-1.02, -1.3], ...[...o].reverse().slice(0, -1).map(([x, y]) => [-x, y])]; return [loft(f, .05, f, .34, METAL, '#7b8789', -.6), flat(at(f.map(([x, y]) => [x * .86, y * .88 - .02]), .345), wool.teal, -.5)]; };
const iron = () => [...plate().map(p => ({ ...p, bias: p.bias - 1 })), loft(rr(.9, 1.7, .4, 0, -.25), .34, rr(.6, 1.2, .28, 0, -.3), .72, wool.teal, mix(wool.teal, '#2b2430', .4)), line([[0, .3, .72], [0, .22, 1.18], [0, -.85, 1.18], [0, -.85, .74]], .2, '#8a5a2e', 1)];
export const moth = up => { const w = up ? .75 : .1, wing = s => [[.06 * s, .4, .6], [.95 * s, .62, .6 + w], [1.02 * s, .05, .6 + w], [.55 * s, -.5, .6 + w * .5], [.06 * s, -.3, .6]]; return [flat(wing(-1), '#b89c78', .1), flat(wing(1), '#cdb48f', .1), ...[-1, 1].map(s => flat(at(ell(.12, .12, .6 * s, .2, 14), .61 + w * .62), '#6d5b49', .4)), solid([...at(ell(.12, .1, 0, .45, 10), .62), ...at(ell(.12, .1, 0, -.55, 10), .62), ...at(ell(.09, .3, 0, 0, 10), .8)], '#6d5b49', .6), line([[.05, .5, .7], [.25, .85, .8]], .05, '#6d5b49', .6), line([[-.05, .5, .7], [-.25, .85, .8]], .05, '#6d5b49', .6)]; };
/** The front of a knitted cosy: it goes around the kart, whichever way that is heading. */
export const jacket = () => [0, 1, 2].map(i => { const arc = (r, z) => Array.from({ length: 17 }, (_, j) => { const a = Math.PI + j / 16 * Math.PI; return [r * Math.cos(a), r * Math.sin(a), z]; }); return { ...flat([...arc(1.32 - i * .07, .05 + i * .24), ...arc(1.25 - i * .07, .29 + i * .24).reverse()], i % 2 ? CREAM : wool.teal, i), kind: 'side' }; });
const WARES = { yarn: () => yarn('#3f8fb8'), button: () => trap(wool.rust, .9), elastic, cosy, iron, moth: () => moth(true), box };

/** The camera's angle, with the middle of a thing at cx, cy and k pixels per unit. */
const seen = (cx, cy, k) => look(P => [cx + P[0] * k, cy - (P[1] * VIEW.tilt + P[2] * VIEW.rise) * k, k], P => P[1] * VIEW.rise - P[2] * VIEW.tilt);
export function drawKart(g, id, paint, cx, cy, k, h = .55) { reseed(7); seen(cx, cy + k * .45, k); sew(g, place(K[id]({ ...st, paint }), { x: 0, y: 0, h })); }
export function drawWare(g, item, cx, cy, k) { reseed(7); seen(cx, cy + k * (item === 'button' ? 0 : .42), k); sew(g, place(WARES[item](), { x: 0, y: 0, h: item === 'iron' ? .9 : item === 'box' ? .35 : 0 })); }
