// Destructible bitmap terrain. The mask is the physics truth; land.ts paints it.
import { INK, PAPER } from "../../look/grounds.ts";
import { Land, type Shape } from "../worms/land.ts"; // not "./": the tests that load the engine add the ending to those

export const W = 2560;
export const H = 1280;

type RGB = [number, number, number];

/** Flat colours only: every landscape is a sky, a stripe on top of the land, the earth below it, and what you drown in. */
export interface Theme {
  id: "meadow" | "arctic" | "inferno" | "candy"; name: string; blurb: string;
  sky: string; water: [string, string];
  top: RGB; soilA: RGB;                // the stripe and the earth, as numbers: explosions throw pieces in these colours
  liquid: string;                      // what you drown in
}

export const THEMES: Theme[] = [
  { id: "meadow", name: "Green Acres", blurb: "Rolling hills, tall trees, a lazy ocean.", sky: "#c9ecf5", water: ["#4aa3e0", "#4aa3e0"], top: [98, 191, 75], soilA: [217, 133, 64], liquid: "the sea" },
  { id: "arctic", name: "Frostbite Ridge", blurb: "Slippery ice shelves over freezing water.", sky: "#dfeaf0", water: ["#4a8fd0", "#4a8fd0"], top: [255, 251, 239], soilA: [126, 190, 220], liquid: "the icy water" },
  { id: "inferno", name: "Brimstone Pit", blurb: "Obsidian crags above a lake of lava.", sky: "#ffd79a", water: ["#ff8c1a", "#ff8c1a"], top: [240, 74, 34], soilA: [196, 130, 111], liquid: "the lava" },
  { id: "candy", name: "Sugar Rush", blurb: "Chocolate cliffs frosted with pink icing.", sky: "#ffdce6", water: ["#e8507f", "#e8507f"], top: [255, 126, 173], soilA: [201, 141, 94], liquid: "the syrup" },
];

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Noise {
  private p = new Uint8Array(512);
  private v = new Float32Array(256);
  constructor(rnd: () => number) {
    const perm = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    for (let i = 0; i < 512; i++) this.p[i] = perm[i & 255];
    for (let i = 0; i < 256; i++) this.v[i] = rnd();
  }
  private h(x: number, y: number) { return this.v[this.p[(this.p[x & 255] + y) & 255]]; }
  n2(x: number, y: number) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = this.h(xi, yi), b = this.h(xi + 1, yi), c = this.h(xi, yi + 1), d = this.h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  fbm(x: number, y: number, oct = 4) {
    let s = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { s += this.n2(x * f, y * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; }
    return s / norm;
  }
}

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Terrain {
  mask = new Uint8Array(W * H);
  /** The painted land. None without a page to draw on (tests). */
  land: Land | null = null;
  version = 0; // bumps on every carve so caches can refresh
  theme: Theme;
  seed: number;

  constructor(theme: Theme, seed: number, paint = true) {
    this.theme = theme; this.seed = seed;
    const rnd = mulberry32(seed);
    this.shape(rnd);
    if (paint && typeof document !== "undefined") {
      const bare = this.mask.slice(), things = this.decorate(mulberry32(seed ^ 0x51ed270b));
      this.land = new Land(bare, W, H, rgb(theme.top), rgb(theme.soilA));
      for (const group of things) this.land.thing(group);
    }
  }

  // ── Generation ────────────────────────────────────────────────────────────
  private shape(rnd: () => number) {
    const n = new Noise(rnd);
    const islands = rnd() < 0.5;
    const off = rnd() * 1000;
    const surface = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      const u = x / W;
      let h = 0.55 * n.fbm(off + x * 0.0016, 3.1, 3) + 0.3 * n.fbm(off + x * 0.006, 7.7, 3) + 0.15 * n.fbm(off + x * 0.03, 1.3, 2);
      h = (h - 0.3) / 0.5;
      const edge = smooth(0.0, 0.1, u) * smooth(1.0, 0.9, u);
      if (islands) {
        // carve 2–3 sea gaps between land masses
        const g = Math.sin(u * Math.PI * (2.2 + n.n2(off, 9) * 1.4) + off) * 0.5 + 0.5;
        h *= 0.35 + 0.9 * smooth(0.12, 0.45, g);
      }
      surface[x] = H - (90 + Math.max(0, h) * H * 0.62) * (0.15 + 0.85 * edge);
    }
    const m = this.mask;
    for (let x = 0; x < W; x++) {
      const s = surface[x];
      for (let y = Math.max(0, Math.floor(s)); y < H; y++) {
        const depth = y - s;
        const c = n.fbm(x * 0.006 + 50, y * 0.009 + 50, 3);
        const cave = depth > 40 && c > 0.64 - Math.min(0.06, depth / 4000);
        if (!cave) m[y * W + x] = 1;
      }
    }
    // Floating islands give vertical play.
    const floats = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < floats; i++) {
      const cx = W * (0.15 + rnd() * 0.7), cy = 220 + rnd() * 320, rx = 90 + rnd() * 150, ry = 26 + rnd() * 30;
      for (let y = Math.floor(cy - ry * 2); y < cy + ry * 2.2; y++) for (let x = Math.floor(cx - rx * 1.3); x < cx + rx * 1.3; x++) {
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        const dx = (x - cx) / rx, dy = (y - cy) / (y < cy ? ry * 0.6 : ry * 1.8);
        const wob = n.n2(x * 0.03, y * 0.03) * 0.5;
        if (dx * dx + dy * dy < 1 - wob * 0.6) m[y * W + x] = 1;
      }
    }
  }

  private stamp(points: (x: number, y: number) => boolean, x0: number, y0: number, x1: number, y1: number) {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, x1); x++) if (points(x, y)) this.mask[y * W + x] = 1;
  }
  private disc(x: number, y: number, r: number, fill: string): Shape {
    this.stamp((px, py) => (px - x) ** 2 + (py - y) ** 2 < r * r, x - r, y - r, x + r + 1, y + r + 1);
    return { kind: "disc", x, y, r, fill };
  }
  private box(x: number, y: number, w: number, h: number, fill: string): Shape {
    this.stamp(() => true, x, y, x + w, y + h);
    return { kind: "box", x, y, w, h, fill };
  }
  private tri(x: number, y: number, w: number, h: number, fill: string): Shape {
    this.stamp((px, py) => { const f = (y - py) / h; return f >= 0 && f <= 1 && Math.abs(px - x) < (w / 2) * (1 - f); }, x - w / 2, y - h, x + w / 2 + 1, y + 1);
    return { kind: "tri", x, y, w, h, fill };
  }

  surfaceY(x: number) { for (let y = 0; y < H; y++) if (this.mask[y * W + Math.floor(x)]) return y; return H; }

  /** Trees, snowmen, crags and sweets. They are solid like the land, so where they stand and how large they are is part of the game: every random number is drawn in the same order whatever they look like. */
  private decorate(rnd: () => number): Shape[][] {
    const t = this.theme, all: Shape[][] = [];
    const count = 14 + Math.floor(rnd() * 8);
    for (let i = 0; i < count; i++) {
      const x = 80 + rnd() * (W - 160), y = this.surfaceY(x);
      if (y > H - 120 || Math.abs(this.surfaceY(x - 14) - this.surfaceY(x + 14)) > 12) continue;
      const s = 0.7 + rnd() * 0.7, base = y + 4, g: Shape[] = [];
      if (t.id === "meadow") {
        const leaf = "#8fd45e", stone = "#c9cdb8";
        if (rnd() < 0.7) g.push(this.box(x - 4 * s, base - 46 * s, 8 * s, 48 * s, "#a8622c"),
          this.disc(x, base - 62 * s, 24 * s, leaf), this.disc(x - 18 * s, base - 50 * s, 16 * s, leaf), this.disc(x + 18 * s, base - 52 * s, 17 * s, leaf), this.disc(x + 4 * s, base - 82 * s, 15 * s, leaf));
        else g.push(this.disc(x, base - 6 * s, 12 * s, stone), this.disc(x + 8 * s, base - 4 * s, 8 * s, stone));
      } else if (t.id === "arctic") {
        if (rnd() < 0.5) g.push(this.disc(x, base - 14 * s, 15 * s, PAPER), this.disc(x, base - 38 * s, 11 * s, PAPER),
          { kind: "dot", x: x - 3.5 * s, y: base - 40 * s, r: 1.6 * s, fill: INK }, { kind: "dot", x: x + 3.5 * s, y: base - 40 * s, r: 1.6 * s, fill: INK }, { kind: "dot", x, y: base - 35 * s, r: 2.4 * s, fill: "#ff9416" });
        else for (let k = -1; k <= 1; k++) g.push(this.tri(x + k * 12 * s, base, 12 * s, (34 + k * k * -12 + rnd() * 18) * s, k ? "#b9e2f2" : PAPER));
      } else if (t.id === "inferno") {
        for (let k = -1; k <= 1; k++) g.push(this.tri(x + k * 10 * s, base, 14 * s, (40 - Math.abs(k) * 14 + rnd() * 20) * s, k ? "#8f5a50" : "#a86c5f"));
      } else if (rnd() < 0.6) {
        g.push(this.box(x - 2.5 * s, base - 50 * s, 5 * s, 52 * s, PAPER));
        const top = this.disc(x, base - 62 * s, 18 * s, ["#ff6fa5", "#ffdb2e", "#6ad0ff", "#8fd45e"][Math.floor(rnd() * 4)]);
        g.push(top, { kind: "dot", x, y: base - 62 * s, r: 9 * s, fill: PAPER }, { kind: "dot", x, y: base - 62 * s, r: 4 * s, fill: top.fill });
      } else g.push(this.disc(x, base - 8 * s, 13 * s, ["#ff6f91", "#7ce0c3", "#ffcf5a"][Math.floor(rnd() * 3)]));
      all.push(g);
    }
    return all;
  }

  // ── Queries ───────────────────────────────────────────────────────────────
  solid(x: number, y: number) {
    const xi = x | 0, yi = y | 0;
    if (xi < 0 || xi >= W || yi < 0 || yi >= H) return false;
    return this.mask[yi * W + xi] === 1;
  }
  circleFree(x: number, y: number, r: number) {
    if (this.solid(x, y)) return false;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      if (this.solid(x + Math.cos(a) * r, y + Math.sin(a) * r)) return false;
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      if (this.solid(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5)) return false;
    }
    return true;
  }
  /** Outward surface normal around a point, from the balance of nearby solid pixels. */
  normalAt(x: number, y: number, r = 5) {
    let nx = 0, ny = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      if (this.solid(x + dx, y + dy)) { nx -= dx; ny -= dy; }
    }
    const l = Math.hypot(nx, ny);
    return l < 1e-6 ? { x: 0, y: -1 } : { x: nx / l, y: ny / l };
  }
  /** First solid pixel along a segment, or null. */
  raycast(x0: number, y0: number, dx: number, dy: number, maxLen: number) {
    for (let d = 0; d < maxLen; d += 1.5) { const x = x0 + dx * d, y = y0 + dy * d; if (this.solid(x, y)) return { x, y, d }; }
    return null;
  }

  // ── Destruction ───────────────────────────────────────────────────────────
  carve(cx: number, cy: number, r: number) {
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
    let removed = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) { const i = y * W + x; if (this.mask[i]) { this.mask[i] = 0; removed++; } }
    }
    if (removed) this.land?.hole(cx, cy, r);
    if (removed) this.version++;
    return removed;
  }

}

function rgb(c: RGB) { return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; }
