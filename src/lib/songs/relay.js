// Music from a phone to the TV: phone → this server (one temporary file) → TV page. Home network only, and everything a
// phone says is untrusted. Plain JavaScript, like server.js.
//
// phone  song_offer  → a one-time ticket for one file        POST /song/<id>  Bearer ticket
// TV     song_ready  ← a key of its own for the same file    GET  /song/<id>  Bearer key
// TV     song_taken (the file is deleted), song_result       phone: song_status until it knows how it ended
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createReadStream, createWriteStream, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const num = (name, or) => Number(process.env[name]) || or;
export const LIMITS = {
  bytes: num("SONG_MAX_BYTES", 200 * 1024 * 1024), // one file, as in src/lib/rhythm/library.ts
  atOnce: num("SONG_AT_ONCE", 4), // under way in one room; one per phone
  disk: num("SONG_MAX_DISK", 600 * 1024 * 1024), // all temporary files together
  perPhone: num("SONG_PER_PHONE", 40), // accepted from one player while the room lives
  ticket: num("SONG_TICKET_MS", 20000), // to begin sending
  stall: num("SONG_STALL_MS", 20000), // no byte arrives
  held: num("SONG_HELD_MS", 30 * 60000), // from the offer until the TV has it, whatever happens
  told: 2 * 60000, // how long a phone can still ask how it ended
};
const secret = () => randomBytes(16).toString("hex");
// Lengths are compared in bytes: a header may hold other letters, and timingSafeEqual throws on unequal ones.
const matches = (given, real) => {
  if (typeof given !== "string" || !given.startsWith("Bearer ")) return false;
  const a = Buffer.from(given.slice(7)), b = Buffer.from(real);
  return a.length === b.length && timingSafeEqual(a, b);
};
/** A name is only ever text that is shown. */
export function cleanName(value) {
  const given = typeof value === "string" ? value : "";
  // Cut before the work below, from the middle.
  const text = given ? (given.length > 2000 ? given.slice(0, 1000) + given.slice(-100) : given).toWellFormed().replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, "").replace(/[\\/]/g, " ").trim() : "";
  const all = Array.from(text);
  // Long names keep their ending, which says what kind of file it is.
  return (all.length <= 120 ? text : all.slice(0, 110).join("") + all.slice(-10).join("")) || "Song";
}
// An address of this network. A name from the internet that was pointed here (DNS rebinding) is not.
const atHome = host => /^(\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:.]+\]|localhost|[a-z0-9-]+|[a-z0-9.-]+\.(local|lan|home|home\.arpa|ts\.net))$/i.test(host);
/** Is this our own page? Browsers name the page they act for; without a name it is the page of this server (or no browser at all).
 *  `pagePort`: where Next.js serves the pages, or "" when this server does (the TV kit). */
export function ownPage(headers, pagePort) {
  const { origin, host } = headers;
  if (origin === undefined) return true;
  try {
    const from = new URL(origin), here = new URL(`http://${host}`);
    return from.protocol === "http:" && from.hostname === here.hostname && atHome(here.hostname) && (from.host === here.host || (pagePort !== "" && (from.port || "80") === pagePort));
  } catch { return false; }
}

export function createRelay({ name, pagePort, toHost }) {
  // Only files of this server are in here; whatever a crash left behind goes now.
  const dir = join(tmpdir(), `nexus-songs-${name}`);
  const clean = () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* somebody else's */ } };
  clean();
  /** id → transfer. state: "offered" | "sending" | "waiting" (for the TV) | "done" */
  const all = new Map();
  let sweeper = null;
  const live = () => [...all.values()].filter(t => t.state !== "done");

  /** Every way it can end comes through here: the file goes at once. */
  function end(t, why = "", text = "") {
    if (t.state === "done") return;
    const complete = t.state === "waiting";
    t.state = "done"; t.why = why; t.text = text; t.until = Date.now() + LIMITS.told;
    t.key = t.ticket = "";
    // Once more when it is closed: a file still being opened would turn up after the line below.
    if (t.out) { t.out.once("close", () => remove(t)); t.out.destroy(); t.out = null; }
    if (t.res && !t.res.headersSent) { // still arriving: say so and hang up
      t.res.writeHead(409, { ...t.cors, Connection: "close" }); t.res.end();
      const req = t.req; setTimeout(() => req.destroy(), 500).unref();
    }
    t.req = t.res = null;
    remove(t);
    if (why) toHost(t.room, "song_gone", { id: t.id, complete });
  }
  const remove = t => { try { rmSync(join(dir, t.id), { force: true }); } catch { /* gone with the folder at the next start */ } };

  function sweep() {
    const now = Date.now();
    for (const t of all.values()) {
      if (t.state === "done") { if (now > t.until) all.delete(t.id); }
      else if (now - t.began > LIMITS.held) end(t, "slow");
      else if (t.state === "offered" && now - t.began > LIMITS.ticket) end(t, "lost");
      // While a song plays nothing is read, so silence is our own doing then.
      else if (t.state === "sending" && t.room.songOpen && now - t.moved > LIMITS.stall) end(t, "lost");
    }
    if (!all.size) { clearInterval(sweeper); sweeper = null; }
  }

  function offer(room, player, { name, size, modified }) {
    if (!room.hostSocketId || room.currentGame?.gameName !== "ArrowJam") return { ok: false, why: "closed" };
    if (!Number.isSafeInteger(size) || size <= 0) return { ok: false, why: "empty" };
    if (size > LIMITS.bytes) return { ok: false, why: "large" };
    if (!room.songOpen) return { ok: false, why: "playing" };
    room.songCount ??= new Map();
    if ((room.songCount.get(player.id) ?? 0) >= LIMITS.perPhone) return { ok: false, why: "many" };
    const now = live(), here = now.filter(t => t.room === room);
    if (here.some(t => t.playerId === player.id)) return { ok: false, why: "crowd" };
    if (here.length >= LIMITS.atOnce || now.reduce((n, t) => n + t.size, 0) + size > LIMITS.disk) return { ok: false, why: "crowd" };
    const t = { id: secret(), ticket: secret(), key: secret(), room, playerId: player.id, from: player.name, size, got: 0, state: "offered", why: "", text: "", began: Date.now(), moved: Date.now(), until: 0, out: null, req: null, res: null, cors: {},
      name: cleanName(name), modified: Number.isSafeInteger(modified) && modified > 0 ? modified : 0 };
    all.set(t.id, t);
    room.songCount.set(player.id, (room.songCount.get(player.id) ?? 0) + 1);
    sweeper ??= setInterval(sweep, Math.min(1000, LIMITS.stall / 4, LIMITS.ticket / 4)).unref();
    toHost(room, "song_incoming", { id: t.id, from: t.from });
    return { ok: true, id: t.id, ticket: t.ticket };
  }

  function receive(t, req, res) {
    t.ticket = ""; // once
    t.state = "sending"; t.req = req; t.res = res; t.moved = Date.now();
    const gone = () => end(t, "lost");
    try {
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      t.out = createWriteStream(join(dir, t.id), { flags: "wx", mode: 0o600 });
    } catch { end(t, "disk"); return; }
    t.out.on("error", () => end(t, "disk"));
    t.out.on("drain", () => { t.moved = Date.now(); if (t.room.songOpen) req.resume(); });
    req.on("data", chunk => {
      if (t.state !== "sending") return;
      t.got += chunk.length; t.moved = Date.now();
      if (t.got > t.size) { end(t, "large"); return; } // more than it said
      if (!t.out.write(chunk) || !t.room.songOpen) req.pause();
    });
    req.on("end", () => {
      if (t.state !== "sending") return;
      if (t.got !== t.size) { gone(); return; }
      const out = t.out; t.out = null;
      out.end(() => {
        if (t.state !== "sending") { remove(t); return; }
        t.state = "waiting"; t.req = t.res = null;
        res.writeHead(204, t.cors); res.end();
        ready(t);
      });
    });
    req.on("error", gone);
    res.on("close", () => { if (t.state === "sending" && t.res === res && !res.writableEnded) gone(); });
    if (!t.room.songOpen) req.pause();
  }
  const ready = t => toHost(t.room, "song_ready", { id: t.id, key: t.key, from: t.from, name: t.name, size: t.size, modified: t.modified });

  /** True: the request was about a song and is answered here. */
  function http(req, res) {
    if (!req.url?.startsWith("/song/")) return false;
    const origin = req.headers.origin;
    const no = status => { res.writeHead(status, { ...cors, Connection: "close" }); res.end(); if (req.method === "POST") setTimeout(() => req.destroy(), 500).unref(); return true; };
    let cors = { "Cache-Control": "no-store" };
    if (!ownPage(req.headers, pagePort)) return no(403);
    if (origin !== undefined) cors = { ...cors, "Access-Control-Allow-Origin": origin, Vary: "Origin" };
    if (req.method === "OPTIONS") { res.writeHead(204, { ...cors, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Max-Age": "600" }); res.end(); return true; }
    const t = all.get(/^\/song\/([0-9a-f]{32})$/.exec(req.url)?.[1]);
    if (req.method === "POST") {
      if (!t || t.state !== "offered" || !matches(req.headers.authorization, t.ticket)) return no(403);
      if (Number(req.headers["content-length"] ?? t.size) !== t.size) { end(t, "large"); return no(413); }
      t.cors = cors; receive(t, req, res); return true;
    }
    if (req.method === "GET") {
      if (!t || t.state !== "waiting" || !matches(req.headers.authorization, t.key)) return no(403);
      const file = createReadStream(join(dir, t.id));
      file.on("error", () => { if (res.headersSent) res.destroy(); else no(500); end(t, "disk"); });
      file.once("open", () => { res.writeHead(200, { ...cors, "Content-Type": "application/octet-stream", "Content-Length": String(t.size), "X-Content-Type-Options": "nosniff" }); file.pipe(res); });
      res.on("close", () => file.destroy());
      return true;
    }
    return no(405);
  }

  /** The events of one connection. `me()`: who it is right now, as server.js knows it. */
  function listen(socket, me, asks) {
    // A player of this room, on the connection that holds the seat now, from our own page.
    const player = () => { const { room, playerId, isHost } = me(); return room && !isHost && room.seats.get(playerId)?.socketId === socket.id && ownPage(socket.handshake.headers, pagePort) ? room.players.get(playerId) : null; };
    const host = () => { const { room } = me(); return room && room.hostSocketId === socket.id ? room : null; };
    const mine = id => { const p = player(), t = p && all.get(id); return t && t.room === me().room && t.playerId === p.id ? t : null; };
    const theirs = id => { const room = host(), t = room && all.get(id); return t && t.room === room && t.state === "waiting" ? t : null; };
    socket.on("song_offer", (payload, ack) => {
      if (typeof ack !== "function") return;
      const p = player(), { room } = me();
      if (!asks.take(performance.now())) ack({ ok: false, why: "crowd" });
      else ack(p && payload.roomCode === me().roomCode ? offer(room, p, payload) : { ok: false, why: "join" });
    });
    socket.on("song_status", ({ id }, ack) => {
      if (typeof ack !== "function") return;
      if (!player()) { ack({ state: "join" }); return; }
      const t = mine(id);
      ack(t ? { state: t.state, why: t.why, text: t.text } : { state: "done", why: "lost", text: "" });
    });
    socket.on("song_cancel", ({ id }) => { const t = mine(id); if (t) end(t, "cancel"); });
    // The TV: whether it takes songs now (not while one plays).
    socket.on("song_taking", ({ open }) => {
      const room = host();
      if (!room) return;
      room.songOpen = open === true;
      for (const t of live()) if (t.room === room && t.state === "sending" && room.songOpen) { t.moved = Date.now(); if (!t.out?.writableNeedDrain) t.req.resume(); } else if (t.room === room && t.state === "sending") t.req.pause();
    });
    socket.on("song_taken", ({ id }) => { const t = theirs(id); if (t) { t.key = ""; remove(t); } });
    socket.on("song_result", ({ id, why, text }) => {
      const t = theirs(id);
      if (t) end(t, ["", "there", "full", "no"].includes(why) ? why : "no", typeof text === "string" ? text.slice(0, 120) : "");
    });
  }

  return {
    http, listen, dir,
    /** The player left or their seat ran out. A song that has arrived whole still goes to the TV. */
    dropPlayer(room, playerId) { for (const t of live()) if (t.room === room && t.playerId === playerId && t.state !== "waiting") end(t, "lost"); },
    /** The TV is gone, or ArrowJam or the room is over. */
    dropRoom(room, why) { for (const t of live()) if (t.room === room) end(t, why); room.songOpen = false; },
  };
}
