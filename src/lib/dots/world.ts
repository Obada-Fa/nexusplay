import { rows, STEP } from "./grid.ts";
import { LAND_RUNS } from "./land.ts";

export const SEA = 0, LAND = 1, ICE = 2;
export const STEP_RAD = STEP * Math.PI / 180;
export type Vec = [number, number, number];
const RAD = Math.PI / 180;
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

const NAMES = `Alaska -152 64|the Yukon -133 63|Canada -108 56|Quebec -72 52|Greenland -42 72|California -120 38|the Rockies -110 43|Texas -99 31|the Great Plains -97 42|New York -76 42|Florida -82 28|Mexico -102 23|Central America -86 13|Cuba -79 22|Colombia -74 4|Venezuela -65 7|the Amazon -62 -5|Brazil -46 -12|Peru -76 -10|Bolivia -65 -17|Chile -71 -32|Argentina -65 -34|Patagonia -70 -48|Iceland -19 65|Britain -2 53|Ireland -8 53|Spain -4 40|France 2 47|Germany 10 51|the Netherlands 5 52|Italy 12 43|Norway 9 61|Sweden 16 62|Finland 26 64|Poland 20 52|the Balkans 21 43|Ukraine 32 49|Turkey 33 39|Russia 42 56|the Urals 60 60|Siberia 90 62|Yakutia 128 65|Kamchatka 160 57|Kazakhstan 67 48|Mongolia 104 47|China 108 33|Tibet 88 32|Manchuria 126 46|Korea 128 37|Japan 138 36|Taiwan 121 24|India 78 22|Pakistan 68 29|Iran 54 33|Syria 38 35|Iraq 44 33|Arabia 46 23|Yemen 47 16|Egypt 30 27|Libya 18 27|Algeria 3 29|Morocco -7 32|the Sahara -4 22|West Africa -8 11|Nigeria 8 9|Sudan 30 15|Ethiopia 40 8|Kenya 38 0|the Congo 23 -2|Angola 18 -12|Zambia 27 -14|South Africa 24 -30|Madagascar 47 -19|Thailand 101 16|Vietnam 107 14|the Philippines 122 13|Sumatra 101 0|Borneo 114 1|Java 110 -7|New Guinea 141 -5|Western Australia 121 -26|the Outback 134 -23|Queensland 146 -23|New South Wales 147 -33|New Zealand 173 -42|Hawaii -156 20`
  .split("|").map(t => { const [, name, lon, lat] = /^(.*) (-?\d+) (-?\d+)$/.exec(t)!; return { name, at: toVec(+lon, +lat) }; });
export function placeName(w: World, land: number) { const v = w.vec(w.land[land]); let best = "", most = -2; for (const p of NAMES) { const k = v[0] * p.at[0] + v[1] * p.at[1] + v[2] * p.at[2]; if (k > most) { most = k; best = p.name; } } return most > 0.985 ? best : "a far island"; }

/** Where there is gold in the ground: whoever owns the dot gets paid. */
export const GOLD: [number, number][] = [[-150, 65], [-120, 39], [-101, 32], [-112, 57], [-73, 47], [-101, 24], [-70, 6], [-52, -8], [-70, -24], [-65, -40], [-45, -19], [-42, 70], [-1, 53], [3, 45], [18, 64], [30, 47], [46, 31], [50, 23], [60, 58], [75, 62], [115, 60], [130, 64], [155, 62], [80, 24], [90, 42], [112, 38], [138, 36], [103, 16], [114, 1], [140, -5], [120, -29], [142, -23], [172, -42], [0, 30], [-2, 8], [8, 6], [28, 16], [26, -8], [27, -27], [40, 6]];
