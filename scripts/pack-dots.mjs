// Packs the dot models that art/dots/dotify.py made into one file for the game. Run after dotify.py.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const at = p => fileURLToPath(new URL(`../${p}`, import.meta.url));
const all = {};
for (const f of readdirSync(at("art/dots/out")).filter(f => f.endsWith(".json")).sort()) {
  const m = JSON.parse(readFileSync(at(`art/dots/out/${f}`), "utf8"));
  // Per dot: x and y in half steps, z, colour (-1 is the nation's own) and shade (0 light, 1 middle, 2 dark).
  all[m.name] = { from: m.from, palette: m.palette, ...Object.fromEntries(Object.entries(m.sizes).map(([s, v]) => [s, v.dots])) };
  console.log(m.name.padEnd(10), m.from.padEnd(8), Object.entries(m.sizes).map(([s, v]) => `${s} ${v.dots.length / 5}`).join("  "));
}
writeFileSync(at("src/lib/dots/models.json"), JSON.stringify(all));
console.log(Math.round(statSync(at("src/lib/dots/models.json")).size / 1024) + " KB in src/lib/dots/models.json");
