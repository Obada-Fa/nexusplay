// The pages of the Nexus TV kit, on the same port as the game server (see scripts/kit.mjs). Without the kit, Next.js does this.
// Plain JavaScript, like server.js, which loads it only when NEXUS_WWW is set.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { extname, join } from "node:path";
import { FORCE_HOST_PARAM, isControllerRequest } from "../device.ts";
import { lanAddresses } from "../lan.js";
import { towerPort, towerState } from "../tower/server.js";

/** @type {Record<string, string>} */
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav",
};

/**
 * Every file of the exported pages, read once. A request only ever looks up a name in this list, so no
 * address, however it is written, reaches another file on the computer. Links to elsewhere are left out.
 * @param {string} dir
 * @returns {Map<string, { body: Buffer, type: string, etag: string, forever: boolean }>}
 */
function readSite(dir, base = "", files = new Map()) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = `${base}/${entry.name}`, file = join(dir, entry.name);
    if (entry.isDirectory()) readSite(file, path, files);
    else if (entry.isFile()) {
      const body = readFileSync(file), type = TYPES[extname(entry.name)] ?? "application/octet-stream";
      files.set(path, { body, type, etag: `"${createHash("sha256").update(body).digest("hex").slice(0, 20)}"`, forever: path.startsWith("/_next/static/") });
    }
  }
  return files;
}

/**
 * @param {string} www folder with the exported pages
 * @param {() => string | null} onlyRoom code of the room on this TV
 * @returns {(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse) => Promise<void>}
 */
export function openSite(www, onlyRoom) {
  const files = readSite(www);
  if (!files.has("/host.html") || !files.has("/join.html")) throw new Error(`No Nexus Play pages in ${www}`);
  return async (req, res) => {
    /** @param {number} status @param {import("node:http").OutgoingHttpHeaders} headers @param {string | Buffer} [body] */
    const send = (status, headers, body) => {
      res.writeHead(status, { "X-Content-Type-Options": "nosniff", ...headers });
      res.end(req.method === "HEAD" ? undefined : body);
    };
    if (req.method !== "GET" && req.method !== "HEAD") return send(405, { Allow: "GET, HEAD" });
    let path = "", query = new URLSearchParams();
    try {
      const url = new URL(`http://tv${req.url}`);
      path = decodeURIComponent(url.pathname); query = url.searchParams;
    } catch { return send(400, {}); }

    if (path === "/api/local-ip" || path === "/api/tower") {
      const port = towerPort();
      const answer = path === "/api/tower" ? { port, state: await towerState(port) }
        : { fixed: process.env.LAN_IP?.trim() || null, all: lanAddresses(networkInterfaces()) };
      return send(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }, JSON.stringify(answer));
    }
    // Same rule as src/proxy.ts. The room's code comes along when there is no doubt which one is meant.
    if ((path === "/" || path === "/host") && !(path === "/host" && query.get(FORCE_HOST_PARAM) === "host")
      && isControllerRequest(req.headers["user-agent"] ?? null, String(req.headers["sec-ch-ua-mobile"] ?? ""))) {
      const code = onlyRoom();
      if (code && !query.has("code")) query.set("code", code);
      return send(307, { Location: `/join${query.size ? `?${query}` : ""}`, "Cache-Control": "no-store", Vary: "User-Agent, Sec-CH-UA-Mobile" });
    }
    const found = files.get(path === "/" ? "/index.html" : path) ?? files.get(`${path}.html`), file = found ?? files.get("/404.html");
    if (!file) return send(404, {});
    const headers = { "Content-Type": file.type, ETag: file.etag, "Access-Control-Allow-Origin": "*", "Cache-Control": file.forever ? "public, max-age=31536000, immutable" : "no-cache" };
    if (found && req.headers["if-none-match"] === file.etag) return send(304, headers);
    send(found ? 200 : 404, { ...headers, "Content-Length": file.body.length }, file.body);
  };
}
