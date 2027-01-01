// The maps. Each is one closed loop in kart units (a kart is about 2 long), clockwise, with the start on the first straight.
type Pt = [number, number];
export const MAPS = ["wool", "desk", "milk"] as const;
export type MapId = (typeof MAPS)[number];
export const MAP_NAMES: Record<MapId, string> = { wool: "Sewing table", desk: "Homework", milk: "Breakfast" };

/** What a map is made of. Distances along the road; sideways, right is positive. */
interface Plan {
  points: Pt[]; start: number;
  /** Beside the road, up to the rope. The rope is what makes the road the shortest way: across the cloth it was up to 7 seconds quicker. */
  verge: number;
  /** The road gets narrow here. */
  zip: [number, number];
  /** Slippery: [distance, sideways, radius]. */
  slicks: [number, number, number][];
  /** One touch throws you off the road. */
  pins: [number, number][];
  /** Something big slides across the road here. */
  spool: number;
  /** Rows of boxes. */
  rows: number[];
  /** No rope: whoever leaves the road falls in. */
  falls: [number, number][];
  /** Drive over it and you are slung ahead. */
  fast: [number, number][];
  /** Arrows before the bends: 1 right, -1 left. */
  bends: [number, number][];
}
const spread = (from: number, to: number, sides: number[]): [number, number][] => sides.map((o, i) => [from + (to - from) * i / (sides.length - 1), o]);
export const PLANS: Record<MapId, Plan> = {
  wool: {
    points: [[-40, 31.5], [-15, 32], [19, 32], [48, 31], [67, 20], [66, 2], [50, -5.5], [31, -1.5], [14, 1], [1.5, -7], [2, -21], [16, -27.5], [31, -24], [45, -22.5], [57, -24], [67.5, -30], [69, -39.5], [61, -47], [45, -48], [17, -45], [-15, -43.5], [-35, -36], [-43, -22], [-38, -6], [-44, 5], [-60, 5.5], [-73, 9.5], [-79, 20], [-72, 31], [-58, 33.5]],
    start: 18, verge: 2.2, zip: [56, 88], slicks: [[113, -2.7, 1.45], [118, 2.3, 1.6], [123.4, -1.7, 1.5], [412, 2.5, 1.5], [417.5, -2, 1.6]], pins: spread(190, 218, [-2.6, 2.6, 0, -3.1, 3.1, 0]), spool: 340,
    rows: [36, 100, 142, 174, 238, 282, 318, 372, 438, 482], falls: [], fast: [], bends: [[95, 1], [182, -1], [263, 1], [424, -1], [462, 1]],
  },
  desk: {
    points: [[-62, 34], [-35, 37], [-5, 34], [14, 24], [30, 20], [48, 30], [66, 33], [80, 22], [78, 4], [64, -6], [44, -6], [24, -8], [12, -20], [20, -33], [40, -34], [60, -32], [74, -42], [66, -56], [40, -58], [10, -56], [-14, -48], [-22, -30], [-20, -10], [-32, 4], [-48, -4], [-52, -24], [-60, -42], [-78, -42], [-86, -24], [-84, 2], [-78, 22]],
    start: 14, verge: 2.2, zip: [42, 74], slicks: [[104, -2.5, 1.5], [110, 2.3, 1.6], [116, -1.5, 1.4], [430, 2.4, 1.5], [437, -2.2, 1.5]], pins: [...spread(196, 220, [2.6, -2.6, 0, 3.1, -3.1]), ...spread(352, 372, [-2.8, 2.8, 0, -3])], spool: 507,
    rows: [30, 92, 140, 170, 240, 288, 318, 388, 420, 462, 545, 590], falls: [], fast: [[276, 2.7], [398, -2.7], [398, 2.7], [482, -2.6], [570, 0], [608, 2.6]], bends: [[82, -1], [125, 1], [229, -1], [297, 1], [410, 1], [446, -1], [522, 1]],
  },
  milk: {
    points: [[-60, 44], [-30, 46], [0, 44], [22, 34], [44, 40], [66, 38], [76, 22], [68, 6], [48, 2], [28, 8], [8, 12], [-8, 2], [-2, -14], [18, -18], [40, -18], [62, -20], [76, -34], [68, -50], [46, -54], [22, -48], [0, -44], [-22, -52], [-46, -54], [-66, -44], [-68, -26], [-52, -14], [-38, -2], [-44, 14], [-64, 14], [-80, 24], [-76, 40]],
    start: 14, verge: 0.9, zip: [38, 64], slicks: [[92, -2.4, 1.5], [98, 2.4, 1.5], [284, -2.5, 1.6], [290, 2.2, 1.5], [410, 0, 1.5]], pins: [...spread(178, 206, [-2.7, 2.7, 0, -3, 3]), ...spread(454, 474, [2.6, -2.6, 0])], spool: 306,
    rows: [28, 74, 112, 148, 220, 246, 270, 324, 348, 396, 438, 496, 538, 574, 614], falls: [[126, 166], [226, 262], [376, 426], [526, 548]], fast: [], bends: [[118, 1], [214, -1], [318, 1], [488, 1], [552, -1], [588, 1]],
  },
};
/** Half the road. */
export const WIDE = 5.4;

/** One map to drive on. Its curve is smooth, its corners rounded, and it is measured along the road. */
export class Course {
  readonly id: MapId; readonly plan: Plan; readonly total: number;
  /** No round starts in the narrow part, among the pins, at the spool or beside an open edge: it starts just before them.
   * Behind each there is room for both rows of the grid. */
  readonly busy: [number, number][];
  private q: Pt[]; private len: number[];
  constructor(id: MapId) {
    const plan = PLANS[id], P = plan.points, n = P.length, raw: Pt[] = []; this.id = id; this.plan = plan;
    for (let i = 0; i < n; i++) {
      const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], d = P[(i + 2) % n];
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
    this.q = q; this.len = len; this.total = len[q.length];
    const pins: [number, number][] = []; for (const [s] of plan.pins) { const last = pins.at(-1); if (last && s - last[1] < 14) last[1] = s; else pins.push([s, s]); }
    this.busy = [[plan.zip[0] - 2, plan.zip[1] + 8], ...pins.map(([a, b]): [number, number] => [a - 6, b + 8]), [plan.spool - 6, plan.spool + 8], ...plan.falls.map(([a, b]): [number, number] => [a - 6, b + 8])];
  }
  /** Any distance, brought back into one lap. */
  lap = (s: number) => ((s % this.total) + this.total) % this.total;
  /** The point in the middle of the road at distance s. */
  centre = (s: number): Pt => {
    const { q, len } = this; s = this.lap(s); let a = 0, b = q.length; while (b - a > 1) { const m = (a + b) >> 1; if (len[m] <= s) a = m; else b = m; }
    const f = (s - len[a]) / (len[a + 1] - len[a]), u = q[a], v = q[(a + 1) % q.length]; return [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f];
  };
  /** Which way the road goes there: 0 is up the map, clockwise. */
  heading = (s: number) => { const a = this.centre(s - 0.4), b = this.centre(s + 0.4); return Math.atan2(b[0] - a[0], b[1] - a[1]); };
  /** Half the road at s: the zip squeezes it. */
  half = (s: number) => { const [a, b] = this.plan.zip, t = (this.lap(s) - a) / (b - a); return WIDE - (t > 0 && t < 1 ? 1.95 * Math.pow(Math.sin(Math.PI * t), 0.8) : 0); };
  road = (s: number, o: number) => { const c = this.centre(s), h = this.heading(s); return { x: c[0] + o * Math.cos(h), y: c[1] - o * Math.sin(h), h }; };
  /** Is there nothing beside the road at s? */
  open = (s: number) => { const at = this.lap(s); return this.plan.falls.some(([a, b]) => at > a && at < b); };
  startAt = (s: number) => { for (let i = 0; i <= this.busy.length; i++) { const at = this.lap(s), busy = this.busy.find(([a, b]) => at > a + 1e-6 && at < b); if (!busy) break; s -= at - busy[0]; } return s; };
}
const made = new Map<MapId, Course>();
/** Worked out when it is first needed: a phone never needs one. */
export function course(id: MapId) { let c = made.get(id); if (!c) made.set(id, c = new Course(id)); return c; }
