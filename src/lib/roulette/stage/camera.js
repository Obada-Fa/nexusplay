// The camera of a spin: it stands over the wheel and turns with the ball. No three.js here, so the tests can check that the ball stays in the picture.
// A shot is [heading, x, z, height it looks at, how far behind that point, how far above it, field of view].

/** The camera starts turning at `start`, has caught up with the ball at `caught`, is calmed for the landing at `calm`, rides with the pocket from `rest` and leaves at `away`. */
export const FOLLOW = { start: .6, caught: 3.9, calm: 5.9, rest: 8.3, away: 9.5, end: 11.2 };
/** The betting table: how wide a cell is, and where its corner by the 3 and the 0 lies. */
export const CELL = .74, LAYOUT = { x: 5.75, z: -2.35 };
/** The table from above, while people bet, and at the end of a round the wheel and every field together, between the names above and the cards below. */
export const BETS = [-Math.PI / 2, 10.9, .55, 0, 6.45, 7.6, 40], WIDE = [-1.62, 6, -3, 0, 17, 10, 42];

/** While following: [time, how far from the middle it looks (towards the ball), height, behind, above, field of view]. */
const KEYS = [
  [0, -1, .5, 5.4, 9.5, 42], [2.4, -.8, .5, 4.7, 8.9, 42], [4.0, 1.9, .5, 3.9, 4.7, 42], [5.0, 2.2, .5, 3.6, 4.1, 42], [6.5, 1.9, .3, 3.1, 4.0, 40], [8.3, 1.65, .1, 2.45, 4.2, 32], [9.5, 1.62, .1, 2.4, 4.4, 31],
];
/** A smooth line through the keys. */
function between(t) {
  let k = 0; while (k < KEYS.length - 2 && KEYS[k + 1][0] <= t) k++;
  const a = KEYS[Math.max(0, k - 1)], b = KEYS[k], c = KEYS[k + 1], d = KEYS[Math.min(KEYS.length - 1, k + 2)], h = c[0] - b[0], x = Math.min(1, Math.max(0, (t - b[0]) / h));
  return b.map((_, i) => glide(b[i], a === b ? 0 : (c[i] - a[i]) / (c[0] - a[0]), c[i], d === c ? 0 : (d[i] - b[i]) / (d[0] - b[0]), h, x)).slice(1);
}
/** From p at speed v to q at speed w, in h seconds; x runs from 0 to 1. */
const glide = (p, v, q, w, h, x) => { const x2 = x * x, x3 = x2 * x; return (2 * x3 - 3 * x2 + 1) * p + (x3 - 2 * x2 + x) * h * v + (3 * x2 - 2 * x3) * q + (x3 - x2) * h * w; };

/** The camera's way through one spin (made by `plan`). */
export function follow(spin) {
  const { start, caught, calm, rest, away, end } = FOLLOW, ball = t => spin.ball(t).angle, speed = t => (ball(t + .001) - ball(t - .001)) / .002;
  // It speeds up evenly and is exactly at the ball, and as fast, at `caught`. That decides where it has to begin.
  const pull = speed(caught) / (caught - start), first = ball(caught) - pull * (caught - start) ** 2 / 2;
  const at = [calm, rest, away].map(t => [ball(t), speed(t + .002)]);
  const last = WIDE[0] + Math.PI * 2 * Math.round((at[2][0] - WIDE[0]) / (Math.PI * 2));
  const heading = t => t <= start ? first : t < caught ? first + pull * (t - start) ** 2 / 2 : t < calm ? ball(t)
    : t < rest ? glide(...at[0], ...at[1], rest - calm, (t - calm) / (rest - calm)) : t < away ? ball(t) : glide(...at[2], last, 0, end - away, Math.min(1, (t - away) / (end - away)));
  return t => {
    const h = heading(t), [out, y, behind, above, fov] = between(Math.min(t, away)), near = [h, Math.cos(h) * out, Math.sin(h) * out, y, behind, above, fov];
    if (t <= away) return near;
    const x = Math.min(1, (t - away) / (end - away)), k = x * x * (3 - 2 * x);
    return near.map((v, i) => i ? v + (WIDE[i] - v) * k : v);
  };
}
/** Where the camera stands in a shot. */
export const stand = ([h, x, z, y, behind, above]) => [x - Math.cos(h) * behind, y + above, z - Math.sin(h) * behind];
