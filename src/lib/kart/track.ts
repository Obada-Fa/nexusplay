// The wool map: one closed loop, in kart units (a kart is about 2 long). Clockwise, with the start on the top straight.
type Pt = [number, number];
const POINTS: Pt[] = [[-38, 25], [-12, 26], [16, 26], [40, 25], [55, 15], [53, 1], [39, -5], [24, -1], [11, 1], [1, -6], [4, -17], [16, -20], [27, -16], [37, -15.5], [47, -16.5], [52, -24], [47, -31.5], [37, -33], [14, -32], [-12, -31], [-29, -25], [-33.5, -13], [-30.5, -3], [-37, 4], [-50, 5], [-59, 13], [-53, 23]];

/** A smooth curve through the points, its corners rounded, measured along the road. */
export const TRACK = (() => {
  const n = POINTS.length, raw: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = POINTS[(i + n - 1) % n], b = POINTS[i], c = POINTS[(i + 1) % n], d = POINTS[(i + 2) % n];
    const gap = (u: Pt, v: Pt) => Math.sqrt(Math.hypot(v[0] - u[0], v[1] - u[1])), t1 = gap(a, b), t2 = t1 + gap(b, c), t3 = t2 + gap(c, d);
    for (let j = 0; j < 60; j++) {
      const t = t1 + (t2 - t1) * j / 60;
      const mid = (u: Pt, v: Pt, x: number, y: number): Pt => [u[0] * (y - t) / (y - x) + v[0] * (t - x) / (y - x), u[1] * (y - t) / (y - x) + v[1] * (t - x) / (y - x)];
      const A = mid(a, b, 0, t1), B = mid(b, c, t1, t2), C = mid(c, d, t2, t3);
      raw.push(mid(mid(A, B, 0, t2), mid(B, C, t1, t3), t1, t2));
    }
  }
  let q = raw;
  for (let k = 0; k < 700; k++) q = q.map((p, i): Pt => { const a = q[(i + q.length - 1) % q.length], b = q[(i + 1) % q.length]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
  const len = [0]; for (let i = 1; i <= q.length; i++) len.push(len[i - 1] + Math.hypot(q[i % q.length][0] - q[i - 1][0], q[i % q.length][1] - q[i - 1][1]));
  return { q, len, total: len[q.length] };
})();

/** The point in the middle of the road at distance s. */
export function centre(s: number): Pt {
  const { q, len, total } = TRACK; s = ((s % total) + total) % total;
  let a = 0, b = q.length; while (b - a > 1) { const m = (a + b) >> 1; if (len[m] <= s) a = m; else b = m; }
  const f = (s - len[a]) / (len[a + 1] - len[a]), u = q[a], v = q[(a + 1) % q.length]; return [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f];
}
/** Which way the road goes there: 0 is up the map, clockwise. */
export function heading(s: number) { const a = centre(s - 0.4), b = centre(s + 0.4); return Math.atan2(b[0] - a[0], b[1] - a[1]); }

export const PLACES = { start: 18, zip: [44, 72], buttons: 98, pins: [158, 178], spool: 272 };
/** Half the road. */
export const WIDE = 4.2;
/** Half the road at s: the zip squeezes it. */
export function half(s: number) { const [a, b] = PLACES.zip, l = TRACK.total, t = ((((s % l) + l) % l) - a) / (b - a); return WIDE - (t > 0 && t < 1 ? 1.95 * Math.pow(Math.sin(Math.PI * t), 0.8) : 0); }
export function road(s: number, o: number) { const c = centre(s), h = heading(s); return { x: c[0] + o * Math.cos(h), y: c[1] - o * Math.sin(h), h }; }

/** What stands on the road: [distance after its place, sideways, radius] and [distance, sideways]. */
export const BUTTONS = [[0, -2.1, 1.35], [4.6, 1.7, 1.5], [9.4, -1.4, 1.4]];
export const PINS = Array.from({ length: 5 }, (_, i) => [PLACES.pins[0] + (PLACES.pins[1] - PLACES.pins[0]) * i / 4, i % 2 ? 1.9 : -1.9]);
