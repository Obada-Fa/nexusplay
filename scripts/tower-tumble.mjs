// Runs Tower Tumble next to Nexus Play, on its own port. `build` builds its pages first (npm run party).
// Whatever goes wrong here, the other games go on: this script never ends with an error.
import { existsSync } from "node:fs";
import { fork, spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { towerPort, towerState } from "../src/lib/tower/server.js";

const DIR = resolve(process.env.TOWER_TUMBLE_DIR || join(import.meta.dirname, "..", "..", "tower-tumble"));
const SERVER = join(DIR, "server", "index.ts"), PORT = towerPort();
const say = text => console.log(`Tower Tumble: ${text}`);
const without = "The other games work without it.";

function missing() {
  if (!existsSync(SERVER)) return `not found in ${DIR}. ${without} (Another folder: set TOWER_TUMBLE_DIR.)`;
  if (!process.features.typescript) return `needs Node 24; this is ${process.version}. ${without}`;
  if (!existsSync(join(DIR, "node_modules"))) return `run "npm ci" once in ${DIR}. ${without}`;
}

if (process.argv[2] === "build") {
  const why = missing();
  if (why) say(why);
  else {
    const args = [join(DIR, "node_modules", "vite", "bin", "vite.js"), "build"];
    if (spawnSync(process.execPath, args, { cwd: DIR, stdio: ["ignore", "ignore", "inherit"] }).status !== 0) say(`its pages could not be built. ${without}`);
    else say("pages built.");
  }
} else if (process.argv[2] === "serve") {
  // The child: Tower Tumble's own server. It ends with its parent, so nothing keeps the port.
  process.on("disconnect", () => process.exit(0));
  const { createGameServer } = await import(pathToFileURL(SERVER).href);
  const server = createGameServer({ port: PORT });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(0));
  await server.start();
  say(`ready on port ${PORT}. Phones need this port too.`);
} else await run();

async function run() {
  const why = missing() ?? (existsSync(join(DIR, "dist", "host", "index.html")) ? null : `its pages aren't built: use "npm run party" once. ${without}`);
  if (why) return say(why);
  if (await towerState(PORT) !== "missing") return say(`port ${PORT} is already in use, so it isn't started again.`);
  let child = null, quick = 0, stopping = false;
  const start = () => {
    const at = Date.now();
    child = fork(fileURLToPath(import.meta.url), ["serve"]);
    child.on("exit", code => {
      if (stopping) return;
      quick = Date.now() - at < 5000 ? quick + 1 : 0;
      if (quick >= 3) return say(`stopped (${code}) three times in a row and stays off. ${without}`);
      say(`stopped (${code}). Starting it again.`);
      setTimeout(start, 1000);
    });
  };
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { stopping = true; child?.kill(); process.exit(0); });
  start();
}
