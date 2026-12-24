// `npm run kit`: Nexus Play for Nexus TV in kit/nexus-play/: the pages as plain files and one server.js, on one
// port, with nothing to install. Copy that folder to tvapp/games/nexus-play/ of Nexus TV.
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bundleServer } from "./kit-bundle.mjs";

const root = join(import.meta.dirname, ".."), out = join(root, "kit", "nexus-play"), pages = join(root, ".next-kit");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
let hash = "nogit";
try { hash = git("rev-parse", "--short", "HEAD") + (git("status", "--porcelain", "--untracked-files=no") ? "-changed" : ""); } catch { /* not a git checkout */ }
const version = `${JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version}+${hash}`;

for (const dir of [out, pages]) rmSync(dir, { recursive: true, force: true });
// Next.js builds in .next whatever distDir says (that only names where the plain files go), and `npm start` would
// then serve the kit's pages: phones stay offline. So the app's own build steps aside for the length of this one.
const app = join(root, ".next"), aside = join(root, ".next-app");
if (existsSync(aside) && !existsSync(app)) renameSync(aside, app); // a kit build that was cut off left it there
rmSync(aside, { recursive: true, force: true });
if (existsSync(app)) renameSync(app, aside);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {}); // Ctrl+C ends the build below, then we tidy up
const next = spawnSync(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "build"], { cwd: root, stdio: "inherit", env: { ...process.env, NEXT_PUBLIC_NEXUS_KIT: "1" } });
rmSync(app, { recursive: true, force: true });
if (existsSync(aside)) renameSync(aside, app);
if (next.status !== 0) process.exit(next.status ?? 1);
mkdirSync(out, { recursive: true });
cpSync(pages, join(out, "www"), { recursive: true });

await bundleServer(join(out, "server.js"));
writeFileSync(join(out, "kit.json"), JSON.stringify({
  id: "nexus-play", name: "Nexus Play", version, minNode: "22.12.0", start: ["server.js"], port: 8091, health: "/health", host: "/host", join: "/",
}, null, 2) + "\n");
console.log(`Kit ${version} is ready in ${out}`);
