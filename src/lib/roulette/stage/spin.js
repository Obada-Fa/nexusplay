// The spin, planned backwards from a number that is already known. In the game the server draws that number.
// Angles grow clockwise seen from above, like the numbers on the wheel.

export const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const colorOf = n => n === 0 ? "green" : RED.has(n) ? "red" : "black";
export const POCKET = Math.PI * 2 / 37;
export const pocketAngle = n => ORDER.indexOf(n) * POCKET;

export const BALL = .108, TRACK = 3.47, IN_POCKET = 1.80;
/** Height of the wheel's surface at a distance from the middle. */
export function surface(r) {
  const line = (a, b, ya, yb) => ya + (yb - ya) * Math.min(1, Math.max(0, (r - a) / (b - a)));
  if (r < 1.98) return .03;
  if (r < 2.08) return line(1.98, 2.08, .03, .18);
  if (r < 2.62) return line(2.08, 2.62, .18, .34);
  if (r < 3.30) return line(2.62, 3.30, .34, .64);
  return line(3.30, 3.47, .64, .69);
}
const ease = x => x * x * (3 - 2 * x);

/** `leave`: ball leaves the track; `land`: first touch of the pockets; `settled`: lies still. `showAt`: where the pocket should be at `showTime`, for the camera. */
export function plan(number, { leave = 4.6, land = 6.5, settled = 8.3, showAt = -Math.PI / 2, showTime = 8.9 } = {}) {
  const turn = t => .95 * t - .022 * t * t;
  const phase = showAt - pocketAngle(number) - turn(showTime);
  const wheel = t => phase + turn(t);

  // After landing the ball rides with the wheel and hops over a few pockets: [from, to, start pocket, end pocket, height]
  const span = settled - land, hops = [[0, .40, 7, 3, .46], [.40, .68, 3, 1, .24], [.68, .87, 1, 0, .11], [.87, 1, 0, 0, .035]]
    .map(([a, b, p, q, h]) => ({ a: land + a * span, b: land + b * span, p: -p * POCKET, q: -q * POCKET, h }));
  const landed = wheel(land) + pocketAngle(number) + hops[0].p;

  // Before landing it runs against the wheel and slows down; counted back from where it has to land.
  const v0 = 5.6, v1 = 1.3, run = t => v0 * t - (v0 - v1) * t * t / (2 * land);
  return {
    number, leave, land, settled, wheel,
    ball(t) {
      if (t < land) {
        const angle = landed + run(land) - run(t);
        if (t <= leave) return { angle, r: TRACK, y: surface(TRACK) + BALL };
        // Down the slope, with a kick from one of the metal diamonds halfway.
        const x = (t - leave) / (land - leave), r = TRACK + (1.92 - TRACK) * (x * x * .7 + ease(x) * .3);
        const kick = x > .52 ? Math.sin((x - .52) / .48 * Math.PI) * .30 : 0;
        const top = x > .52 ? Math.max(surface(r), .34 * (1 - (x - .52) / .48) + .03) : surface(r);
        return { angle, r, y: Math.max(surface(r), top) + BALL + kick };
      }
      const hop = hops.find(h => t < h.b);
      if (!hop) return { angle: wheel(t) + pocketAngle(number), r: IN_POCKET, y: surface(IN_POCKET) + BALL };
      const x = (t - hop.a) / (hop.b - hop.a), all = (t - land) / span;
      return { angle: wheel(t) + pocketAngle(number) + hop.p + (hop.q - hop.p) * x, r: 1.92 + (IN_POCKET - 1.92) * ease(Math.min(1, all)), y: surface(IN_POCKET) + BALL + hop.h * 4 * x * (1 - x) };
    },
  };
}
