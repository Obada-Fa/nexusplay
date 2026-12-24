// Packs what art/ghost renders into public/games/ghost. Run after house.py / cast.py.
import sharp from "sharp";
import { existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
const at = p => fileURLToPath(new URL(`../${p}`, import.meta.url));
const jobs = [["house-color", { quality: 90 }], ["house-moon", { quality: 84 }], ["house-data", { lossless: true }], ["cast-color", { quality: 90, alphaQuality: 95 }], ["cast-data", { quality: 94 }]];
await Promise.all(jobs.map(async ([name, opt]) => {
  const src = at(`art/ghost/out/${name}.png`), out = at(`public/games/ghost/${name}.webp`);
  if (!existsSync(src)) return console.log("skip", name);
  let img = sharp(src);
  if (name === "house-moon") img = img.resize(1024);
  await img.webp({ effort: 5, ...opt }).toFile(out);
  console.log(name, Math.round(statSync(out).size / 1024) + " KB");
}));
