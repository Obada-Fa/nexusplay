// `node scripts/dot-lands.mjs`: makes src/lib/dots/lands.ts, which land every land dot of the globe belongs to.
// The borders come from Natural Earth (public domain), art/dots/geo/ne_110m_admin_0_countries.geojson. One dot is about
// 150 km, so the very big countries are split into a few lands and the very small ones are joined to a neighbour.
// `--show` also prints every land with its size.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { World, toVec } from "../src/lib/dots/world.ts";

const at = p => fileURLToPath(new URL(p, import.meta.url));
const geo = JSON.parse(readFileSync(at("../art/dots/geo/ne_110m_admin_0_countries.geojson"), "utf8"));
const w = new World();

/** Countries that become several lands: a land's name, then points [longitude latitude] inside it. A dot goes to the nearest point. */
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
/** What a land gives: gold, oil, steel or food. Whatever is not named here gets what its neighbours lack. */
const GIVES = {
  o: "Alaska, Texas, the Prairies, Nunavut, Venezuela, Ecuador, Patagonia, Norway, Romania, the Caucasus, Siberia, Kazakhstan, Xinjiang, Iran, Iraq, Arabia, Oman, Libya, Algeria, Nigeria, Angola, Chad, South Sudan, Sumatra, Borneo, Turkestan, Cameroon",
  s: "Quebec, Ontario, the Midwest, the Rockies, Brazil, Chile, Bolivia, Britain, Germany, Sweden, Ukraine, Turkey, Russia, the Urals, Krasnoyarsk, Mongolia, Manchuria, Korea, Japan, Afghanistan, Niger, the Congo, Zambia, Zimbabwe, Mauritania, Western Australia, New South Wales, Guinea, Poland, the Deccan",
  g: "the Yukon, California, Mexico, Peru, Colombia, Guyana, Mato Grosso, Mali, Ghana, Tanzania, Namibia, Botswana, South Africa, Yakutia, Irkutsk, Tibet, the Far East, New Guinea, the Outback, Sudan, Yemen, British Columbia, Greenland, Iceland, the Gobi",
  f: "France, Spain, Italy, the Balkans, the Baltic, the Great Plains, Florida, New York, Central America, Cuba, the Amazon, Rio, Argentina, Paraguay, Uruguay, Egypt, Morocco, Ethiopia, Somalia, Kenya, Uganda, Mozambique, Madagascar, Central Africa, India, Pakistan, Nepal, Myanmar, Thailand, Vietnam, the Philippines, Java, Sulawesi, China, Queensland, New Zealand, Syria, Finland, Kamchatka, Ivory Coast",
};

// 1. The country of every land dot, straight from the borders.
const inside = (ring, x, y) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const countries = geo.features.map(f => { const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates; let box = [999, 999, -999, -999]; for (const p of polys) for (const [x, y] of p[0]) box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)]; return { name: f.properties.NAME, polys, box }; });
const split = Object.fromEntries(Object.entries(SPLIT).map(([country, text]) => [country, text.split("|").map(part => { const [name, pts] = part.split(":"); return { name: name.trim(), pts: pts.split(",").map(p => { const [lon, lat] = p.trim().split(" ").map(Number); return toVec(lon, lat); }) }; })]));
const join = {}; for (const [land, list] of Object.entries(JOIN)) for (const c of list.split(",")) join[c.trim()] = land;
const names = [], number = name => { let i = names.indexOf(name); if (i < 0) { i = names.length; names.push(name); } return i; };
const of = w.land.map(d => {
  const x = w.lon[d], y = w.lat[d], c = countries.find(c => x >= c.box[0] && x <= c.box[2] && y >= c.box[1] && y <= c.box[3] && c.polys.some(p => inside(p[0], x, y) && !p.slice(1).some(h => inside(h, x, y)))); if (!c) return -1;
  const parts = split[c.name]; if (!parts) return number(join[c.name] ?? c.name);
  const v = w.vec(d); let best = parts[0], most = -2; for (const part of parts) for (const p of part.pts) { const k = v[0] * p[0] + v[1] * p[1] + v[2] * p[2]; if (k > most) { most = k; best = part; } } return number(best.name);
});

// 2. The hand-drawn coast is not the real one: a dot outside every border takes the land of its neighbours, an island far out the nearest land.
for (let again = true; again;) { again = false; const next = of.slice(); of.forEach((c, l) => { if (c >= 0) return; const near = w.ways[l].map(b => of[b]).filter(k => k >= 0); if (near.length) { next[l] = near.sort((a, b) => near.filter(k => k === b).length - near.filter(k => k === a).length)[0]; again = true; } }); next.forEach((c, l) => { of[l] = c; }); }
const nearest = (l, ok) => { let best = -1, far = 1e9; of.forEach((c, k) => { if (c < 0 || !ok(c)) return; const d = w.farLand(l, k); if (d < far) { far = d; best = c; } }); return best; };
of.forEach((c, l) => { if (c < 0) of[l] = nearest(l, () => true); });

// 3. A land too small to tap joins the neighbour it shares the longest border with; a tiny island the nearest land.
for (;;) {
  const size = names.map(() => 0), edge = names.map(() => new Map()); of.forEach(c => size[c]++);
  w.ways.forEach((list, a) => { for (const b of list) if (of[a] !== of[b]) edge[of[a]].set(of[b], (edge[of[a]].get(of[b]) || 0) + 1); });
  const small = names.map((_, i) => i).filter(i => size[i] > 0 && size[i] < (edge[i].size ? 7 : 4)).sort((a, b) => size[a] - size[b])[0]; if (small === undefined) break;
  const to = edge[small].size ? [...edge[small]].sort((a, b) => b[1] - a[1])[0][0] : nearest(of.indexOf(small), c => c !== small);
  of.forEach((c, l) => { if (c === small) of[l] = to; });
}
const used = [...new Set(of)].sort((a, b) => names[a].localeCompare(names[b])), lands = used.map(i => names[i]), land = of.map(c => used.indexOf(c));

// 4. What every land gives.
const gives = {}; for (const [k, list] of Object.entries(GIVES)) for (const n of list.split(",")) gives[n.trim()] = k;
const size = lands.map(() => 0), next = lands.map(() => new Set()); land.forEach(c => size[c]++); w.ways.forEach((list, a) => { for (const b of list) if (land[a] !== land[b]) next[land[a]].add(land[b]); });
const total = { g: 0, o: 0, s: 0, f: 0 }; lands.forEach((n, i) => { if (gives[n]) total[gives[n]] += size[i]; });
lands.forEach((n, i) => { if (gives[n]) return; const near = [...next[i]].map(j => gives[lands[j]]), pick = Object.keys(total).sort((a, b) => near.filter(k => k === a).length - near.filter(k => k === b).length || total[a] - total[b])[0]; gives[n] = pick; total[pick] += size[i]; });
for (const n of Object.keys(gives)) if (!lands.includes(n)) console.log("no such land:", n);

let runs = "", last = -1, len = 0; for (let i = 0; i <= land.length; i++) { if (land[i] === last) len++; else { if (len) runs += (runs ? " " : "") + last.toString(36) + (len > 1 ? "." + len.toString(36) : ""); last = land[i]; len = 1; } }
writeFileSync(at("../src/lib/dots/lands.ts"), `// Made by scripts/dot-lands.mjs from the borders of Natural Earth (public domain).
/** Every land: its name and what it gives (g gold, o oil, s steel, f food). */
export const LANDS = ${JSON.stringify(lands.map(n => `${n}:${gives[n]}`).join("|"))};
/** The land of every land dot, as runs: the land's number, then after a point how many dots in a row. */
export const LAND_RUNS = ${JSON.stringify(runs)};
`);
console.log(lands.length, "lands,", land.length, "dots. Gives:", Object.entries(total).map(([k, v]) => `${k} ${v} dots in ${lands.filter(n => gives[n] === k).length}`).join(", "));
if (process.argv.includes("--show")) console.log(lands.map((n, i) => `${n} ${size[i]}${gives[n]}`).join(", "));
