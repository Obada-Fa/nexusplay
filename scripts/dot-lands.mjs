// `node scripts/dot-lands.mjs`: makes src/lib/dots/lands.ts, the flat map of Dot World: every land with its real shape.
// The borders come from Natural Earth (public domain), art/dots/geo/ne_110m_admin_0_countries.geojson. The very big
// countries are split into a few lands and the very small ones are joined to a neighbour, so that every land is big
// enough to stand in. `--show` also prints every land with its size.
//
// How: the countries are painted on a fine grid (a tenth of a degree), the grid is cut into lands, and then the lines
// between two lands, or between a land and the sea, are followed and straightened. Two lands share the very same line,
// so there is never a gap between them.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = p => fileURLToPath(new URL(p, import.meta.url));
const geo = JSON.parse(readFileSync(at("../art/dots/geo/ne_110m_admin_0_countries.geojson"), "utf8"));
/** Grid cells in a degree, the northern edge and the southern edge of the map, and how far a line may be straightened (in cells). */
const RES = 10, NORTH = 84, SOUTH = -57, W = 360 * RES, H = (NORTH - SOUTH) * RES, SMOOTH = 1.3;
const RAD = Math.PI / 180, toVec = (lon, lat) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
const lonOf = x => -180 + (x + 0.5) / RES, latOf = y => NORTH - (y + 0.5) / RES;
/** The size of one cell in that row, in thousands of square kilometres. */
const cellArea = y => (111.2 / RES) ** 2 * Math.cos(latOf(y) * RAD) / 1000;

/** Countries that become several lands: a land's name, then points [longitude latitude] inside it. A place goes to the nearest point. */
const SPLIT = {
  "Russia": "Russia: 38 56, 36 62, 42 52, 33 67, 45 46, 47 58 | the Urals: 58 57, 60 64, 56 52, 63 68 | Siberia: 75 60, 72 66, 80 55, 70 57, 78 70 | Krasnoyarsk: 95 60, 95 68, 100 73, 92 54, 90 64 | Irkutsk: 108 56, 112 60, 105 52, 115 53, 110 64 | Yakutia: 128 64, 125 70, 135 67, 120 62, 140 70 | the Far East: 135 50, 138 57, 133 46, 142 52 | Kamchatka: 160 57, 165 65, 150 62, 175 66, 170 68, 155 68",
  "China": "China: 113 30, 116 36, 110 24, 118 27, 108 34, 104 28, 121 24 | Tibet: 88 32, 95 33, 82 33, 98 30 | Xinjiang: 85 41, 80 38, 90 43 | Manchuria: 126 46, 122 42, 130 47 | the Gobi: 108 41, 100 40, 114 43, 96 38",
  "Canada": "British Columbia: -125 55, -122 51, -128 58 | the Yukon: -135 63, -125 66, -118 63, -112 66 | the Prairies: -110 54, -104 52, -100 56, -112 58, -98 52 | Nunavut: -95 68, -85 71, -105 70, -75 69, -80 78, -100 76, -120 73, -90 64 | Ontario: -85 50, -82 46, -88 53, -92 50 | Quebec: -72 52, -75 47, -68 56, -76 58, -72 61, -62 53, -65 48, -56 49",
  "United States of America": "Alaska: -152 64, -158 60, -150 68, -162 66 | California: -120 38, -121 44, -122 47, -117 34 | the Rockies: -110 43, -111 37, -113 47, -107 34, -106 40 | Texas: -99 31, -100 35, -97 28, -95 35 | the Great Plains: -98 42, -99 47, -94 40, -93 45 | the Midwest: -87 41, -84 43, -89 45, -85 38 | New York: -76 42, -72 44, -78 40, -70 45 | Florida: -82 28, -84 32, -88 33, -80 35, -90 31, -78 37",
  "Brazil": "the Amazon: -62 -5, -56 -3, -68 -6, -52 -2, -60 -10, -65 0 | Mato Grosso: -55 -14, -52 -18, -57 -19 | Brazil: -42 -8, -40 -13, -45 -5, -38 -6, -44 -14 | Rio: -45 -21, -50 -24, -52 -28, -43 -19, -48 -18",
  "Australia": "Western Australia: 121 -26, 118 -31, 124 -20, 127 -17 | the Outback: 134 -23, 133 -16, 135 -30, 132 -27, 138 -32 | Queensland: 146 -23, 143 -17, 145 -27, 141 -21 | New South Wales: 147 -33, 144 -37, 146 -42, 150 -31",
  "India": "India: 78 25, 75 27, 82 26, 86 24, 73 22, 80 21, 88 26, 93 26 | the Deccan: 77 15, 78 11, 80 17, 75 18",
  "Argentina": "Argentina: -64 -33, -61 -28, -64 -37, -66 -26 | Patagonia: -69 -45, -69 -50, -68 -41, -70 -53",
  "France": "France: 2 47, 2 44, 9 42 | Guyana: -53 4",
  "Indonesia": "Sumatra: 101 0, 98 3, 104 -3 | Borneo: 114 0, 112 -2, 116 2 | Java: 110 -7, 114 -8, 107 -7, 122 -9 | Sulawesi: 121 -2, 120 -4, 123 0, 128 -3 | New Guinea: 138 -4, 135 -3, 133 -1",
  "Malaysia": "Thailand: 102 4, 101 6 | Borneo: 114 3, 117 5",
};
/** Countries that share one land. */
const JOIN = {
  "the Balkans": "Serbia, Croatia, Bosnia and Herz., Albania, North Macedonia, Montenegro, Kosovo, Slovenia, Greece, Bulgaria",
  "Romania": "Romania, Moldova, Hungary", "Germany": "Germany, Austria, Switzerland, Netherlands, Belgium, Denmark, Luxembourg", "Poland": "Poland, Czechia, Slovakia",
  "Spain": "Spain, Portugal", "Britain": "United Kingdom, Ireland", "the Baltic": "Estonia, Latvia, Lithuania, Belarus", "the Caucasus": "Georgia, Armenia, Azerbaijan",
  "Syria": "Syria, Lebanon, Israel, Palestine, Jordan", "Iraq": "Iraq, Kuwait", "Arabia": "Saudi Arabia, Qatar", "Oman": "Oman, United Arab Emirates",
  "Turkestan": "Turkmenistan, Uzbekistan, Tajikistan, Kyrgyzstan", "Korea": "South Korea, North Korea", "Nepal": "Nepal, Bhutan", "Vietnam": "Vietnam, Laos, Cambodia",
  "New Guinea": "Papua New Guinea", "Morocco": "Morocco, W. Sahara", "Ethiopia": "Ethiopia, Eritrea, Djibouti", "Somalia": "Somalia, Somaliland", "Uganda": "Uganda, Rwanda, Burundi",
  "Guinea": "Senegal, Gambia, Guinea-Bissau, Guinea, Sierra Leone, Liberia", "Ivory Coast": "Côte d'Ivoire, Burkina Faso", "Ghana": "Ghana, Togo, Benin",
  "Cameroon": "Cameroon, Gabon, Congo, Eq. Guinea", "Central Africa": "Central African Rep.", "the Congo": "Dem. Rep. Congo", "Zambia": "Zambia, Malawi", "South Africa": "South Africa, Lesotho, eSwatini",
  "South Sudan": "S. Sudan", "Central America": "Guatemala, Belize, Honduras, El Salvador, Nicaragua, Costa Rica, Panama", "Cuba": "Cuba, Haiti, Dominican Rep., Jamaica, Bahamas, Puerto Rico",
  "Guyana": "Guyana, Suriname", "the Philippines": "Philippines", "Turkey": "Turkey, Cyprus, N. Cyprus",
};
const LEFT_OUT = ["Antarctica", "Fr. S. Antarctic Lands"];
/** A land smaller than this (thousands of km²) joins a neighbour; an island land smaller than the second joins the nearest land, and smaller than the third it is left out. A scrap of land under the last number is left out too. */
const SMALL = 110, SMALL_ISLAND = 90, NO_ISLAND = 40, SCRAP = 3;
/** A piece of a land that lies apart from the rest of it and is smaller than this joins the land it lies against. */
const APART = 60;

// 1. Every country painted on the grid, line by line.
const split = Object.fromEntries(Object.entries(SPLIT).map(([country, text]) => [country, text.split("|").map(part => { const [name, pts] = part.split(":"); return { name: name.trim(), pts: pts.split(",").map(p => { const [lon, lat] = p.trim().split(" ").map(Number); return toVec(lon, lat); }) }; })]));
const join = {}; for (const [land, list] of Object.entries(JOIN)) for (const c of list.split(",")) join[c.trim()] = land;
const names = [], number = name => { let i = names.indexOf(name); if (i < 0) { i = names.length; names.push(name); } return i; };
const L = new Int16Array(W * H).fill(-1);
for (const f of geo.features) {
  const country = f.properties.NAME; if (LEFT_OUT.includes(country)) continue;
  const parts = split[country], whole = parts ? -1 : number(join[country] ?? country), ids = parts?.map(p => number(p.name));
  for (const rings of f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) {
    let lo = 999, hi = -999; for (const [, y] of rings[0]) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    for (let row = Math.max(0, Math.floor((NORTH - hi) * RES)); row <= Math.min(H - 1, Math.ceil((NORTH - lo) * RES)); row++) {
      const lat = latOf(row), cuts = [];
      for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > lat) !== (yj > lat)) cuts.push((xj - xi) * (lat - yi) / (yj - yi) + xi); }
      cuts.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k += 2) for (let x = Math.max(0, Math.ceil((cuts[k] + 180) * RES - 0.5)); x <= Math.min(W - 1, Math.floor((cuts[k + 1] + 180) * RES - 0.5)); x++) {
        let id = whole;
        if (parts) { const v = toVec(lonOf(x), lat); let most = -2; parts.forEach((part, n) => { for (const p of part.pts) { const d = v[0] * p[0] + v[1] * p[1] + v[2] * p[2]; if (d > most) { most = d; id = ids[n]; } } }); }
        L[row * W + x] = id;
      }
    }
  }
}

// Crimea is drawn with Ukraine, as on the maps of the United Nations.
{ const from = names.indexOf("Russia"), to = names.indexOf("Ukraine"); for (let y = Math.floor((NORTH - 46.3) * RES); y < (NORTH - 44.3) * RES; y++) for (let x = Math.floor((32.4 + 180) * RES); x < (36.7 + 180) * RES; x++) if (L[y * W + x] === from) L[y * W + x] = to; }

// 2. Scraps of land are left out. A small piece of a land that lies apart from the rest of it, against another land,
//    joins that land: nobody should have to guess whose a corner of the map is.
{
  const seen = new Uint8Array(W * H), stack = [], pieces = [];
  for (let start = 0; start < W * H; start++) {
    if (L[start] < 0 || seen[start]) continue; const id = L[start], cells = [], beside = new Map(); let area = 0; stack.push(start); seen[start] = 1;
    while (stack.length) {
      const c = stack.pop(), x = c % W, y = (c - x) / W; cells.push(c); area += cellArea(y);
      for (const n of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1]) { if (n < 0) continue; if (L[n] === id) { if (!seen[n]) { seen[n] = 1; stack.push(n); } } else if (L[n] >= 0) beside.set(L[n], (beside.get(L[n]) || 0) + 1); }
    }
    pieces.push({ id, cells, area, beside });
  }
  const biggest = new Map(); for (const p of pieces) if (!biggest.has(p.id) || biggest.get(p.id).area < p.area) biggest.set(p.id, p);
  for (const p of pieces) {
    if (p.area < SCRAP) for (const c of p.cells) L[c] = -1;
    else if (p.area < APART && p.beside.size && biggest.get(p.id) !== p) { const to = [...p.beside].sort((x, y) => y[1] - x[1])[0][0]; for (const c of p.cells) L[c] = to; }
  }
}

// 3. A land too small to stand in joins the neighbour it shares the longest border with; a small island the nearest land.
const measure = () => {
  const size = names.map(() => 0), edge = names.map(() => new Map()), sum = names.map(() => [0, 0, 0]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = L[y * W + x]; if (a < 0) continue; size[a] += cellArea(y); const v = toVec(lonOf(x), latOf(y)); sum[a][0] += v[0]; sum[a][1] += v[1]; sum[a][2] += v[2];
    for (const b of [x < W - 1 ? L[y * W + x + 1] : -1, y < H - 1 ? L[(y + 1) * W + x] : -1]) if (b >= 0 && b !== a) { edge[a].set(b, (edge[a].get(b) || 0) + 1); edge[b].set(a, (edge[b].get(a) || 0) + 1); }
  }
  return { size, edge, sum };
};
const rename = (from, to) => { for (let i = 0; i < L.length; i++) if (L[i] === from) L[i] = to; };
for (;;) {
  const { size, edge, sum } = measure();
  const small = names.map((_, i) => i).filter(i => size[i] > 0 && size[i] < (edge[i].size ? SMALL : SMALL_ISLAND)).sort((a, b) => size[a] - size[b])[0]; if (small === undefined) break;
  if (edge[small].size) rename(small, [...edge[small]].sort((a, b) => b[1] - a[1])[0][0]);
  else if (size[small] < NO_ISLAND) rename(small, -1);
  else { const dot = (a, b) => (sum[a][0] * sum[b][0] + sum[a][1] * sum[b][1] + sum[a][2] * sum[b][2]) / Math.hypot(...sum[a]) / Math.hypot(...sum[b]); rename(small, names.map((_, i) => i).filter(i => i !== small && size[i] > 0).sort((a, b) => dot(small, b) - dot(small, a))[0]); }
}
const { size: sizes } = measure(), used = names.map((_, i) => i).filter(i => sizes[i] > 0).sort((a, b) => names[a].localeCompare(names[b])), order = names.map((_, i) => used.indexOf(i));
for (let i = 0; i < L.length; i++) if (L[i] >= 0) L[i] = order[L[i]];
const lands = used.map(i => names[i]), area = used.map(i => sizes[i]);

// 4. Where two lands touch only at a corner the lines would cross: one of the corners gives way.
const cell = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? -1 : L[y * W + x];
for (let again = true; again;) {
  again = false;
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const a = L[y * W + x], b = L[y * W + x + 1], c = L[(y + 1) * W + x], d = L[(y + 1) * W + x + 1];
    if (a === d && a !== b && a !== c) { L[y * W + x + 1] = a; again = true; } else if (b === c && b !== a && b !== d) { L[y * W + x] = b; again = true; }
  }
}

// 5. The lines. A corner of the grid where three lands (or two and the sea) meet is a knot; a line runs from knot to knot,
//    or round an island back to where it began. Directions: 0 east, 1 south, 2 west, 3 north.
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
/** The two cells beside the step from corner (x, y) in direction d: on the left hand and on the right hand. */
const sides = (x, y, d) => d === 0 ? [cell(x, y - 1), cell(x, y)] : d === 1 ? [cell(x, y), cell(x - 1, y)] : d === 2 ? [cell(x - 1, y), cell(x - 1, y - 1)] : [cell(x - 1, y - 1), cell(x, y - 1)];
const isLine = (x, y, d) => { const [l, r] = sides(x, y, d); return l !== r; };
const ways = (x, y) => [0, 1, 2, 3].filter(d => isLine(x, y, d));
const done = new Set(), key = (x, y, d) => d === 0 ? (y * (W + 1) + x) * 2 : d === 1 ? (y * (W + 1) + x) * 2 + 1 : d === 2 ? (y * (W + 1) + x - 1) * 2 : ((y - 1) * (W + 1) + x) * 2 + 1;
const arcs = [];
const follow = (x, y, d) => {
  const [left, right] = sides(x, y, d), pts = [[x, y]], x0 = x, y0 = y;
  for (;;) {
    done.add(key(x, y, d)); x += DX[d]; y += DY[d]; pts.push([x, y]);
    const next = ways(x, y); if (next.length !== 2 || (x === x0 && y === y0)) break;
    d = next.find(n => n !== (d + 2) % 4);
  }
  arcs.push({ left, right, pts });
};
for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) { const out = ways(x, y); if (out.length > 2) for (const d of out) if (!done.has(key(x, y, d))) follow(x, y, d); }
for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) for (const d of ways(x, y)) if (!done.has(key(x, y, d))) follow(x, y, d);

// 6. Every line straightened once, so both lands beside it get the same one. East and west count less far north, as on a globe.
const straighten = pts => {
  const k = Math.cos((NORTH - pts[0][1] / RES) * RAD), keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const far = (p, a, b) => { const ax = a[0] * k, bx = b[0] * k, px = p[0] * k, dx = bx - ax, dy = b[1] - a[1], len = dx * dx + dy * dy; if (!len) return Math.hypot(px - ax, p[1] - a[1]); const t = Math.max(0, Math.min(1, ((px - ax) * dx + (p[1] - a[1]) * dy) / len)); return Math.hypot(px - ax - t * dx, p[1] - a[1] - t * dy); };
  const cut = (a, b) => { let most = 0, at = -1; for (let i = a + 1; i < b; i++) { const d = far(pts[i], pts[a], pts[b]); if (d > most) { most = d; at = i; } } if (most > SMOOTH) { keep[at] = 1; cut(a, at); cut(at, b); } };
  const last = pts.length - 1;
  if (pts[0][0] === pts[last][0] && pts[0][1] === pts[last][1]) { let most = 0, at = 1; for (let i = 1; i < last; i++) { const d = Math.hypot((pts[i][0] - pts[0][0]) * k, pts[i][1] - pts[0][1]); if (d > most) { most = d; at = i; } } keep[at] = 1; cut(0, at); cut(at, last); } else cut(0, last);
  return pts.filter((_, i) => keep[i]);
};
for (const a of arcs) a.pts = straighten(a.pts);
const closed = a => a.pts[0][0] === a.pts[a.pts.length - 1][0] && a.pts[0][1] === a.pts[a.pts.length - 1][1];
// An island that became a line there and back is nothing to draw.
const kept = arcs.filter(a => !(closed(a) && a.pts.length < 4));

// 7. The shape of a land: its lines put end to end, with the land always on the left hand.
const node = p => p[1] * (W + 1) + p[0];
const rings = lands.map((_, land) => {
  const from = new Map(), out = []; let loose = 0;
  kept.forEach((a, i) => { if (a.left === land) from.set(node(a.pts[0]), i); else if (a.right === land) from.set(node(a.pts[a.pts.length - 1]), ~i); });
  while (from.size) {
    const [start, first] = from.entries().next().value, ring = []; let ref = first, guard = 0;
    for (;;) { ring.push(ref); const a = kept[ref < 0 ? ~ref : ref]; from.delete(node(ref < 0 ? a.pts[a.pts.length - 1] : a.pts[0])); const end = node(ref < 0 ? a.pts[0] : a.pts[a.pts.length - 1]); if (end === start) break; const next = from.get(end); if (next === undefined || guard++ > 5000) { loose++; break; } ref = next; }
    out.push(ring);
  }
  if (loose) console.log("a shape of", lands[land], "does not close");
  return out;
});

const flat = a => { const out = [a.left, a.right]; let px = 0, py = 0; for (const [x, y] of a.pts) { out.push(x - px, y - py); px = x; py = y; } return out; };
writeFileSync(at("../src/lib/dots/lands.ts"), `// Made by scripts/dot-lands.mjs from the borders of Natural Earth (public domain).
/** A place on the map is counted in steps: this many in a degree, east from 180° west and south from this latitude. */
export const STEPS = ${RES}, NORTH = ${NORTH};
/** The name of every land. */
export const LANDS = ${JSON.stringify(lands.join("|"))};
/** How big every land is, in thousands of square kilometres. */
export const AREAS = ${JSON.stringify(area.map(a => Math.round(a)))};
/** Every line of the map: the land on its left hand and on its right hand (-1 is the sea), then its points, each as the step from the one before. */
export const LINES: number[][] = ${JSON.stringify(kept.map(flat))};
/** The shape of every land: its rings, each a row of lines; ~n is line n walked backwards. */
export const SHAPES: number[][][] = ${JSON.stringify(rings)};
`);
const points = kept.reduce((n, a) => n + a.pts.length, 0);
console.log(lands.length, "lands,", kept.length, "lines,", points, "points.");
if (process.argv.includes("--show")) console.log(lands.map((n, i) => `${n} ${Math.round(area[i])}`).join(", "));
