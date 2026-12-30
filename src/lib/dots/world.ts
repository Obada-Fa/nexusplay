import { rows, STEP } from "./grid.ts";
import { LAND_RUNS } from "./land.ts";
import { LANDS, LAND_RUNS as COUNTRY_RUNS } from "./lands.ts";

export const SEA = 0, LAND = 1, ICE = 2;
export const STEP_RAD = STEP * Math.PI / 180;
export type Vec = [number, number, number];
const RAD = Math.PI / 180;
/** What lands give, in the order everything counts them. */
export const RES = ["gold", "food", "steel", "oil"] as const;
export type Res = typeof RES[number];
const BUSY = "India, the Deccan, China, Japan, Korea, Java, Germany, France, Britain, Italy, Poland, the Balkans, Spain, Turkey, Egypt, Nigeria, Ghana, New York, the Midwest, Florida, California, Texas, Mexico, Rio, Pakistan, Nepal, Vietnam, Thailand, the Philippines, Ukraine, Romania, Syria, Iraq, Uganda, Cuba, Central America, the Baltic, Manchuria";
const EMPTY = "Mali, Niger, Chad, Mauritania, Libya, Algeria, Siberia, Krasnoyarsk, Yakutia, Kamchatka, the Far East, Irkutsk, Nunavut, the Yukon, Alaska, Greenland, the Outback, Western Australia, the Amazon, Mongolia, Tibet, Xinjiang, the Gobi, Kazakhstan, Patagonia, Namibia, Botswana, Iceland, Quebec, British Columbia, Sudan, Arabia, Oman, Central Africa, the Congo, Angola, Mato Grosso, New Guinea, Borneo";
/** A land of the Earth, with a name and a border. In the code it is a country, because "land" already means a dot of land. */
export interface Country {
  name: string; /** Which of RES it gives. */ gives: number; /** Its land numbers. */ dots: number[]; /** The land number in its middle. */ mid: number;
  /** Countries it touches. */ next: number[]; /** Countries a short way over the sea, with the sea dots in between. */ sea: { to: number; path: number[] }[];
  /** One of a few shades, never the same as a neighbour's. */ tone: number;
}
/** East is +x and north +y when you look at 0° north, 0° east. */
export const toVec = (lon: number, lat: number): Vec => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];

/** All dots of the globe, the same on the TV and on every phone. Players only ever own land, so land has its own short numbers. */
export class World {
  count = 0;
  kind: Uint8Array; lon: Float32Array; lat: Float32Array; pos: Float32Array;
  /** Neighbours of every dot. */
  near: number[][];
  /** Land number to dot, and back (-1 for sea and ice). */
  land: number[] = []; landOf: Int32Array;
  /** For land numbers: neighbours that are land too, and the sea dots next to it. */
  ways: number[][]; shore: number[][];
  /** The country of every land number, and the countries themselves. */
  country: Uint8Array; countries: Country[];
  /** Pairs of land numbers that lie on two sides of a border. */
  borders: number[] = [];
  /** Land numbers with a town on them: many where many people live, few in deserts, ice and forest. */
  lights: number[] = [];

  constructor() {
    this.count = rows.reduce((n, r) => n + r.n, 0);
    const n = this.count;
    this.kind = new Uint8Array(n); this.lon = new Float32Array(n); this.lat = new Float32Array(n); this.pos = new Float32Array(n * 3); this.landOf = new Int32Array(n).fill(-1);
    let at = 0; LAND_RUNS.split(" ").forEach((run, i) => { const len = parseInt(run, 36); this.kind.fill(i % 3, at, at + len); at += len; });
    let c = 0; const start: number[] = [];
    for (const r of rows) { start.push(c); for (let i = 0; i < r.n; i++, c++) { this.lon[c] = (i + r.shift) / r.n * 360 - 180; this.lat[c] = r.lat; this.pos.set(toVec(this.lon[c], r.lat), c * 3); } }
    const reach = Math.cos(STEP * 1.3 * RAD);
    this.near = Array.from({ length: n }, () => []);
    rows.forEach((r, y) => {
      for (let i = 0; i < r.n; i++) {
        const a = start[y] + i; this.near[a].push(start[y] + (i + 1) % r.n, start[y] + (i + r.n - 1) % r.n);
        const below = rows[y + 1]; if (!below) continue;
        const x = (i + r.shift) / r.n * below.n - below.shift;
        for (let k = Math.floor(x) - 1; k <= Math.floor(x) + 2; k++) { const b = start[y + 1] + ((k % below.n) + below.n) % below.n; if (this.dot(a, b) > reach && !this.near[a].includes(b)) { this.near[a].push(b); this.near[b].push(a); } }
      }
    });
    for (let i = 0; i < n; i++) if (this.kind[i] === LAND) { this.landOf[i] = this.land.length; this.land.push(i); }
    this.ways = this.land.map(d => this.near[d].filter(b => this.kind[b] === LAND).map(b => this.landOf[b]));
    this.shore = this.land.map(d => this.near[d].filter(b => this.kind[b] === SEA));
    this.country = new Uint8Array(this.land.length);
    this.countries = LANDS.split("|").map(t => { const [name, g] = t.split(":"); return { name, gives: "gfso".indexOf(g), dots: [], mid: 0, next: [], sea: [], tone: 0 }; });
    let l = 0; for (const run of COUNTRY_RUNS.split(" ")) { const [c, len] = run.split("."); const k = parseInt(c, 36); for (let i = len ? parseInt(len, 36) : 1; i > 0; i--) { this.country[l] = k; this.countries[k].dots.push(l++); } }
    this.ways.forEach((list, a) => { for (const b of list) if (this.country[a] !== this.country[b]) { const A = this.countries[this.country[a]]; if (!A.next.includes(this.country[b])) A.next.push(this.country[b]); if (a < b) this.borders.push(a, b); } });
    this.countries.forEach(c => {
      const sum = [0, 0, 0]; for (const k of c.dots) { const d = this.land[k] * 3; sum[0] += this.pos[d]; sum[1] += this.pos[d + 1]; sum[2] += this.pos[d + 2]; }
      let most = -Infinity; for (const k of c.dots) { const d = this.land[k] * 3, v = this.pos[d] * sum[0] + this.pos[d + 1] * sum[1] + this.pos[d + 2] * sum[2]; if (v > most) { most = v; c.mid = k; } }
    });
    // Shades: the countries with the most neighbours choose first, and each takes one that no neighbour has yet.
    const order = this.countries.map((_, i) => i).sort((a, b) => this.countries[b].next.length - this.countries[a].next.length), done = new Set<number>();
    for (const i of order) { const c = this.countries[i], used = new Set(c.next.filter(j => done.has(j)).map(j => this.countries[j].tone)); c.tone = [0, 1, 2, 3, 4].find(t => !used.has(t)) ?? 0; done.add(i); }
    const busy = new Set(BUSY.split(", ")), empty = new Set(EMPTY.split(", "));
    this.country.forEach((c, k) => { const name = this.countries[c].name, v = Math.sin(k * 12.9898) * 43758.5453, share = busy.has(name) ? 0.42 : empty.has(name) ? 0.05 : 0.2; if (v - Math.floor(v) < share) this.lights.push(k); });
    this.seaWays();
  }
  /** Finds for every country the countries across a narrow sea, and joins whatever would still be cut off to its nearest coast. */
  private seaWays() {
    const back = new Int32Array(this.count), stamp = new Int32Array(this.count), deep = new Int16Array(this.count); let mark = 0;
    /** From the coast of `from` over the sea, at most `far` dots: the first way found to every other country. */
    const sail = (from: number, far: number) => {
      mark++; const list: number[] = [], found = new Map<number, number[]>();
      for (const k of this.countries[from].dots) for (const s of this.shore[k]) if (stamp[s] !== mark) { stamp[s] = mark; back[s] = -1; deep[s] = 1; list.push(s); }
      for (const s of list) {
        for (const k of this.near[s]) {
          if (this.kind[k] === LAND) { const to = this.country[this.landOf[k]]; if (to !== from && !found.has(to)) { const path = [s]; for (let b = back[s]; b >= 0; b = back[b]) path.push(b); found.set(to, path.reverse()); } }
          else if (this.kind[k] === SEA && stamp[k] !== mark && deep[s] < far) { stamp[k] = mark; back[k] = s; deep[k] = deep[s] + 1; list.push(k); }
        }
      }
      return found;
    };
    const link = (a: number, b: number, path: number[]) => { const A = this.countries[a], B = this.countries[b]; if (A.next.includes(b) || A.sea.some(w => w.to === b)) return; A.sea.push({ to: b, path }); B.sea.push({ to: a, path: [...path].reverse() }); };
    this.countries.forEach((_, i) => { for (const [to, path] of sail(i, 7)) if (to > i) link(i, to, path); });
    // Whatever is still an island of its own gets one long way to the nearest other part of the world.
    for (;;) {
      const group = new Int16Array(this.countries.length).fill(-1); let groups = 0;
      this.countries.forEach((_, i) => { if (group[i] >= 0) return; const list = [i]; group[i] = groups; for (const a of list) for (const b of [...this.countries[a].next, ...this.countries[a].sea.map(w => w.to)]) if (group[b] < 0) { group[b] = groups; list.push(b); } groups++; });
      if (groups < 2) break;
      const size = Array.from({ length: groups }, (_, g) => group.filter(k => k === g).length), small = size.indexOf(Math.min(...size));
      let best: [number, number, number[]] | null = null;
      this.countries.forEach((_, i) => { if (group[i] !== small) return; for (const [to, path] of sail(i, 400)) if (group[to] !== small && (!best || path.length < best[2].length)) best = [i, to, path]; });
      if (!best) break; link(best[0], best[1], best[2]);
    }
  }
  private dot(a: number, b: number) { const p = this.pos; return p[a * 3] * p[b * 3] + p[a * 3 + 1] * p[b * 3 + 1] + p[a * 3 + 2] * p[b * 3 + 2]; }
  /** How far two dots are apart, counted in dots. */
  far(a: number, b: number) { return Math.acos(Math.min(1, this.dot(a, b))) / RAD / STEP; }
  farLand(a: number, b: number) { return this.far(this.land[a], this.land[b]); }
  vec(dot: number): Vec { return [this.pos[dot * 3], this.pos[dot * 3 + 1], this.pos[dot * 3 + 2]]; }
  nearestLand(lon: number, lat: number) { const v = toVec(lon, lat); let best = 0, most = -2; this.land.forEach((d, i) => { const k = v[0] * this.pos[d * 3] + v[1] * this.pos[d * 3 + 1] + v[2] * this.pos[d * 3 + 2]; if (k > most) { most = k; best = i; } }); return best; }
  /** Land numbers at most `r` dots away. */
  around(at: number, r: number) { const d = this.land[at], out: number[] = []; for (let i = 0; i < this.land.length; i++) if (Math.abs(this.lat[this.land[i]] - this.lat[d]) <= (r + 0.5) * STEP && this.far(d, this.land[i]) <= r) out.push(i); return out; }
}

