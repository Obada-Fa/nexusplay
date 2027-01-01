import type { KartEngine, Racer } from "./engine.ts";

/** What can be in a box. Everything comes from a sewing table. */
export const ITEMS = ["yarn", "button", "elastic", "cosy", "iron", "moth"] as const;
export type Item = (typeof ITEMS)[number];
export const ITEM_NAMES: Record<Item, string> = { yarn: "Yarn ball", button: "Loose button", elastic: "Elastic band", cosy: "Tea cosy", iron: "Steam iron", moth: "Moth" };

/** Seconds, unless it says otherwise. `reach`: how near counts as touching; `again`: until a box is back; `grace`: nobody is hit twice in a row. */
export const ARMS = {
  reach: 1.35, again: 2.5, open: 0.8, grace: 2.4,
  tangle: 1, skid: 0.75, flat: 2, eaten: 2, elastic: 1.25, cosy: 9, iron: 3.4,
  button: 1.5, ball: 22, back: 8, rolls: 2.4, seeks: 14, turns: 4, lies: 22, traps: 10, moth: 25,
};
/** How likely each item is for the first, in the middle and for the last. Whoever is behind gets what brings them back. */
const ODDS: Record<Item, [number, number, number]> = { yarn: [1.5, 4, 2.5], button: [4, 2, 0], elastic: [0.5, 2, 3.5], cosy: [3, 2, 0.5], iron: [0, 0.7, 2], moth: [0, 0.6, 1.8] };
/** f: 0 is first, 1 is last. */
export function drawItem(f: number, dice: number, moth = true): Item {
  const w = ITEMS.map(i => { const [a, b, c] = ODDS[i]; return i === "moth" && !moth ? 0 : f < 0.5 ? a + (b - a) * f * 2 : b + (c - b) * (f - 0.5) * 2; });
  let left = dice * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { left -= w[i]; if (left < 0) return ITEMS[i]; }
  return "yarn";
}

export interface Ball { x: number; y: number; h: number; s: number; o: number; way: 1 | -1; t: number; owner: string; paint: Racer["seat"]["paint"] }
export interface Trap { x: number; y: number; h: number; t: number; owner: string;
  /** Thrown by somebody who is out: their colour. */
  paint?: Racer["seat"]["paint"] }
export interface Moth { x: number; y: number; t: number; owner: string; target: Racer }
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** The boxes, and everything that came out of them and is on the road now. */
export class Arsenal {
  boxes: { x: number; y: number; h: number; gone: number }[] = [];
  balls: Ball[] = []; traps: Trap[] = []; moth: Moth | null = null;
  private g: KartEngine; private random: () => number;
  constructor(g: KartEngine, random: () => number) { this.g = g; this.random = random; }

  /** A new round: every box is back and the road is clean. */
  fresh(karts: number) {
    const lanes = karts > 4 ? [-4, -2, 0, 2, 4] : [-3.75, -1.25, 1.25, 3.75];
    this.boxes = this.g.map.plan.rows.flatMap(s => lanes.map(o => ({ ...this.g.map.road(s, o), gone: 0 }))); this.balls = []; this.traps = []; this.moth = null;
  }

  /** One hit. The iron doesn't notice, and a tea cosy takes it. */
  hit(k: Racer, how: "tangle" | "skid" | "flat" | "eaten") {
    if (k.out || k.air || k.fell || k.grace > 0 || k.iron > 0) return false;
    k.grace = ARMS.grace; k.charge = 0;
    if (k.cosy > 0) { k.cosy = 0; this.g.events.push({ kind: "pop", id: k.seat.id }); return true; }
    k[how] = ARMS[how]; k.boost = 0; this.g.events.push({ kind: how, id: k.seat.id }); return true;
  }

  use(k: Racer) {
    const g = this.g, item = k.item; if (!item || k.open > 0 || k.out || k.air || k.fell || k.tangle > 0 || g.phase !== "go") return;
    k.item = null; const id = k.seat.id;
    if (item === "yarn") {
      // It rolls ahead; from the front there is nobody ahead, so it rolls back.
      const way = k === g.leader ? -1 : 1, s = k.s + way * 1.9; this.balls.push({ ...g.map.road(s, k.o), s, o: k.o, way, t: 0, owner: id, paint: k.seat.paint });
    } else if (item === "button") this.drop({ ...g.map.road(k.s - 2, k.o), t: 0, owner: id });
    else if (item === "elastic") k.boost = Math.max(k.boost, ARMS.elastic);
    else if (item === "cosy") k.cosy = ARMS.cosy;
    else if (item === "iron") { k.iron = ARMS.iron; k.flat = k.eaten = k.skid = 0; }
    else { const target = this.moth ? undefined : this.prey(k); if (!target) { k.item = item; return; } this.moth = { x: k.x, y: k.y, t: 0, owner: id, target }; }
    g.events.push({ kind: item, id });
  }
  /** A loose button on the road; the oldest goes when there are too many. */
  drop(q: Trap) { this.traps.push(q); if (this.traps.length > ARMS.traps) this.traps.shift(); }
  /** The moth goes for whoever is first, and never for whoever sent it. */
  private prey(k: Racer) { return this.g.alive.filter(r => r !== k).sort((a, b) => b.s - a.s)[0]; }

  /** A computer waits for a moment when its item is worth something. */
  private wants(k: Racer) {
    const others = this.g.alive.filter(r => r !== k).map(r => r.s - k.s), ahead = others.some(d => d > 1.5 && d < 16), behind = others.some(d => d < -1.5 && d > -9);
    switch (k.item) {
      case "yarn": return k === this.g.leader ? behind : ahead;
      case "button": return behind;
      case "iron": return others.some(d => d > -3 && d < 9);
      case "moth": return !this.moth && k !== this.g.leader;
      default: return true;
    }
  }

  step(dt: number) {
    const g = this.g, on = g.phase === "go", alive = g.alive, order = [...alive].sort((a, b) => b.s - a.s);
    for (const b of this.boxes) b.gone = Math.max(0, b.gone - dt);
    for (const k of alive) {
      if (k.open > 0) { k.open = Math.max(0, k.open - dt); if (!k.open) k.itch = 0.5 + this.random() * 2; }
      if (!on) continue;
      if (k.fell) continue;
      if (!k.item && !k.air) {
        const b = this.boxes.find(q => !q.gone && near(q, k) < ARMS.reach);
        if (b) { b.gone = ARMS.again; k.open = ARMS.open; k.item = drawItem(order.length > 1 ? order.indexOf(k) / (order.length - 1) : 0, this.random(), !this.moth); g.events.push({ kind: "box", id: k.seat.id }); }
      } else if ((k.seat.cpu || k.seat.away) && k.open <= 0) { k.itch -= dt; if (k.itch <= 0 && this.wants(k)) this.use(k); }
      // An iron flattens whoever it touches.
      if (k.iron > 0) for (const q of alive) if (q !== k && near(q, k) < 2.3) this.hit(q, "flat");
    }
    for (const b of this.balls) {
      b.t += dt; b.s += b.way * (b.way > 0 ? ARMS.ball : ARMS.back) * dt;
      const goal = alive.filter(k => k.seat.id !== b.owner && (k.s - b.s) * b.way > 0 && Math.abs(k.s - b.s) < ARMS.seeks).sort((p, q) => Math.abs(p.s - b.s) - Math.abs(q.s - b.s))[0];
      if (goal) b.o += Math.max(-ARMS.turns * dt, Math.min(ARMS.turns * dt, goal.o - b.o));
      const m = g.map.half(b.s) - 0.4; b.o = Math.max(-m, Math.min(m, b.o)); Object.assign(b, g.map.road(b.s, b.o));
      if (on) for (const k of alive) if (k.seat.id !== b.owner && k.z < 0.8 && !k.fell && near(k, b) < 1.35 && !(k.grace > 0)) { this.hit(k, "tangle"); b.t = Infinity; break; }
    }
    this.balls = this.balls.filter(b => b.t < ARMS.rolls);
    for (const q of this.traps) { q.t += dt; if (on) for (const k of alive) if (k.z < 0.4 && near(k, q) < ARMS.button && (k.seat.id !== q.owner || q.t > 1) && this.hit(k, "skid")) { q.t = Infinity; break; } }
    this.traps = this.traps.filter(q => q.t < ARMS.lies);
    const m = this.moth;
    if (m) {
      m.t += dt; const k = m.target, d = near(k, m) || 0.01, far = ARMS.moth * dt; m.x += (k.x - m.x) / d * Math.min(d, far); m.y += (k.y - m.y) / d * Math.min(d, far);
      if (k.out || !on || m.t > 6) this.moth = null; else if (d < 1 && !k.air && !k.fell) { this.hit(k, "eaten"); this.moth = null; }
    }
  }
}
