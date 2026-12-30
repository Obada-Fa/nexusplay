import { AREAS, LANDS, LINES, NORTH, SHAPES, STEPS } from "./lands.ts";

/**
 * A map is a piece of the Earth, laid flat: from `west` to `east` and from `south` to `north`, in degrees.
 * The lands that lie well inside it are in the match; `skip` leaves out lands by name.
 */
export interface MapDef { name: string; west: number; south: number; east: number; north: number; skip?: string[] }
export const MAPS: MapDef[] = [
  { name: "Europe", west: -27, south: 29, east: 61, north: 72, skip: ["Iran", "Kazakhstan", "the Urals", "Arabia", "Turkestan"] },
];

/** A land of the match. Everything is measured in units: one unit is one degree of latitude, about 111 km. */
export interface Land {
  id: number; name: string;
  /** The place deepest inside the land: where its name stands, its guards wait and its new soldiers set off. */
  x: number; y: number; /** How far that place is from the land's edge. */ r: number;
  /** How much of the land lies on the map, in square units. */ size: number;
  /** Its shape: closed rings of x, y, x, y… */ rings: Float32Array[];
  /** The lands it touches. */ next: number[];
  /** The lands it is joined to: those it touches, and those a short way across the sea. A nation's lands hang together along these. */ link: number[];
}
/** A short way across the sea from one land to another, from coast to coast. */
export interface Lane { a: number; b: number; x0: number; y0: number; x1: number; y1: number }
/** Two lands this near to each other across the sea (in units) are joined. A land that is joined to nothing gets a way to the nearest one. */
export const LANE = 1.25;
/** A line of the map with what lies on each side: a land of the match, SEA, or OTHER for land that is not in the match. */
export interface Line { a: number; b: number; pts: Float32Array }
export const SEA = -1, OTHER = -2;

const RAD = Math.PI / 180, NAMES = LANDS.split("|");
/** Cells of the lookup grid in one unit. */
const FINE = 4;
let lines: { a: number; b: number; lon: Float32Array; lat: Float32Array }[] | null = null;
const allLines = () => lines ??= LINES.map(l => {
  const n = (l.length - 2) / 2, lon = new Float32Array(n), lat = new Float32Array(n); let x = 0, y = 0;
  for (let i = 0; i < n; i++) { x += l[2 + i * 2]; y += l[3 + i * 2]; lon[i] = -180 + x / STEPS; lat[i] = NORTH - y / STEPS; }
  return { a: l[0], b: l[1], lon, lat };
});

/** One map, the same for the rules and for the picture. */
export class World {
  readonly map: MapDef; readonly w: number; readonly h: number; private k: number;
  lands: Land[] = []; lines: Line[] = []; lanes: Lane[] = [];
  /** Land around the match that nobody can take, for the picture only. */
  other: Float32Array[][] = [];
  private cols: number; private rows: number; private grid: Int16Array;

  constructor(map = 0) {
    const m = this.map = MAPS[map] ?? MAPS[0]; this.k = Math.cos((m.south + m.north) / 2 * RAD);
    this.w = (m.east - m.west) * this.k; this.h = m.north - m.south;
    const cols = this.cols = Math.ceil(this.w * FINE), rows = this.rows = Math.ceil(this.h * FINE), all = allLines();
    // Every land that reaches into the picture, a good way beyond the map too: a wide TV shows more than the match needs.
    const shape = (land: number) => SHAPES[land].map(ring => {
      const out: number[] = [];
      for (const ref of ring) { const l = all[ref < 0 ? ~ref : ref], n = l.lon.length; for (let i = 0; i < n - 1; i++) { const j = ref < 0 ? n - 1 - i : i; out.push((l.lon[j] - m.west) * this.k, m.north - l.lat[j]); } }
      return new Float32Array(out);
    });
    const near = (ring: Float32Array) => { for (let i = 0; i < ring.length; i += 2) if (ring[i] > -this.h && ring[i] < this.w + this.h && ring[i + 1] > -12 && ring[i + 1] < this.h + 12) return true; return false; };
    const shapes = NAMES.map((_, i) => shape(i).filter(near)), seen = shapes.map((s, i) => s.length ? i : -1).filter(i => i >= 0);

    // Which land every cell of the grid lies in, painted row by row.
    const world = new Int16Array(cols * rows).fill(-1);
    for (const land of seen) for (let row = 0; row < rows; row++) {
      const y = (row + 0.5) / FINE, cuts: number[] = [];
      for (const r of shapes[land]) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > y) !== (r[j + 1] > y)) cuts.push((r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]);
      cuts.sort((a, b) => a - b);
      for (let c = 0; c + 1 < cuts.length; c += 2) for (let col = Math.max(0, Math.ceil(cuts[c] * FINE - 0.5)); col <= Math.min(cols - 1, Math.floor(cuts[c + 1] * FINE - 0.5)); col++) world[row * cols + col] = land;
    }
    // How deep every cell lies inside its land. The edge of the map counts as an edge of the land.
    const deep = new Float32Array(cols * rows).fill(1e6);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * cols + c, v = world[i]; if (v < 0 || r === 0 || c === 0 || r === rows - 1 || c === cols - 1 || world[i - 1] !== v || world[i + 1] !== v || world[i - cols] !== v || world[i + cols] !== v) deep[i] = v < 0 ? 0 : 0.5; }
    const pull = (i: number, j: number, d: number) => { if (deep[j] + d < deep[i]) deep[i] = deep[j] + d; };
    for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) { const i = r * cols + c; pull(i, i - 1, 1); pull(i, i - cols, 1); pull(i, i - cols - 1, 1.41); pull(i, i - cols + 1, 1.41); }
    for (let r = rows - 2; r > 0; r--) for (let c = cols - 2; c > 0; c--) { const i = r * cols + c; pull(i, i + 1, 1); pull(i, i + cols, 1); pull(i, i + cols + 1, 1.41); pull(i, i + cols - 1, 1.41); }
    const best = new Map<number, { at: number; deep: number; cells: number }>();
    for (let i = 0; i < world.length; i++) { const v = world[i]; if (v < 0) continue; const b = best.get(v) ?? { at: i, deep: 0, cells: 0 }; b.cells++; if (deep[i] > b.deep) { b.deep = deep[i]; b.at = i; } best.set(v, b); }

    // A land is in the match when there is room to stand in it on this map.
    const number = new Map<number, number>();
    for (const land of seen) {
      const b = best.get(land); if (!b || b.deep / FINE < 0.8 || m.skip?.includes(NAMES[land])) { this.other.push(shapes[land]); continue; }
      number.set(land, this.lands.length);
      this.lands.push({ id: this.lands.length, name: NAMES[land], x: (b.at % cols + 0.5) / FINE, y: (Math.floor(b.at / cols) + 0.5) / FINE, r: b.deep / FINE, size: b.cells / FINE / FINE, rings: shapes[land], next: [], link: [] });
    }
    this.grid = world.map(v => v < 0 ? SEA : number.get(v) ?? OTHER);
    const side = (v: number) => v < 0 ? SEA : !shapes[v].length ? SEA : number.get(v) ?? OTHER;
    for (const l of all) {
      if ((l.a < 0 || !shapes[l.a].length) && (l.b < 0 || !shapes[l.b].length)) continue;
      const pts = new Float32Array(l.lon.length * 2); for (let i = 0; i < l.lon.length; i++) { pts[i * 2] = (l.lon[i] - m.west) * this.k; pts[i * 2 + 1] = m.north - l.lat[i]; }
      const a = side(l.a), b = side(l.b); this.lines.push({ a, b, pts });
      if (a >= 0 && b >= 0) { if (!this.lands[a].next.includes(b)) this.lands[a].next.push(b); if (!this.lands[b].next.includes(a)) this.lands[b].next.push(a); }
    }
    this.join();
  }
  /** Which lands hang together: neighbours, and lands a short way across the sea. Every land can be reached from every other. */
  private join() {
    const L = this.lands, coast: number[][] = L.map(() => []), far: Lane[] = [];
    for (const l of this.lines) { const land = l.a >= 0 && l.b === SEA ? l.a : l.b >= 0 && l.a === SEA ? l.b : -1; if (land >= 0) for (let i = 0; i < l.pts.length; i++) coast[land].push(l.pts[i]); }
    for (const l of L) l.link = [...l.next];
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
      if (L[a].next.includes(b)) continue; const p = coast[a], q = coast[b], lane: Lane = { a, b, x0: 0, y0: 0, x1: 0, y1: 0 }; let least = 1e9;
      for (let i = 0; i < p.length; i += 2) for (let j = 0; j < q.length; j += 2) { const d = (p[i] - q[j]) ** 2 + (p[i + 1] - q[j + 1]) ** 2; if (d < least) { least = d; lane.x0 = p[i]; lane.y0 = p[i + 1]; lane.x1 = q[j]; lane.y1 = q[j + 1]; } }
      if (least < 1e9) far.push(lane);
    }
    const long = (k: Lane) => Math.hypot(k.x1 - k.x0, k.y1 - k.y0), open = (k: Lane) => { this.lanes.push(k); L[k.a].link.push(k.b); L[k.b].link.push(k.a); };
    far.sort((x, y) => long(x) - long(y)); for (const k of far) if (long(k) <= LANE) open(k);
    // Whatever still hangs apart (an island far out) gets the shortest way to the rest.
    for (;;) {
      const group = new Int16Array(L.length).fill(-1); let groups = 0;
      for (let s = 0; s < L.length; s++) { if (group[s] >= 0) continue; const todo = [s]; group[s] = groups; while (todo.length) for (const n of L[todo.pop()!].link) if (group[n] < 0) { group[n] = groups; todo.push(n); } groups++; }
      const k = groups > 1 ? far.find(f => group[f.a] !== group[f.b]) : undefined; if (!k) break; open(k);
    }
  }

  /** The land of the match at this place, SEA, or OTHER. Beyond the map everything is sea. */
  at(x: number, y: number) { const c = Math.floor(x * FINE), r = Math.floor(y * FINE); return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? SEA : this.grid[r * this.cols + c]; }
  /** From longitude and latitude to the map. */
  spot(lon: number, lat: number): [number, number] { return [(lon - this.map.west) * this.k, this.map.north - lat]; }
  named(name: string) { return this.lands.findIndex(l => l.name === name); }
}
export { AREAS, NAMES as LAND_NAMES };
