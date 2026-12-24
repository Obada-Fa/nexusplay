// Plain JavaScript: server.js and scripts/tower-tumble.mjs use this too, and must run on a Node that can't read TypeScript.

export const TOWER_NAME = "Tower Tumble";
export const CONTRACT = 1;
/** Tower Tumble's port, also in the frames of the phones. */
export const towerPort = (env = process.env) => {
  const n = Number(env.TOWER_PORT || 8090);
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : 8090;
};

/**
 * Is it there, and does it speak this contract? `other`: something else, or an older Tower Tumble, has the port.
 * @param {number} port
 * @returns {Promise<"ready" | "missing" | "other">}
 */
export async function towerState(port, fetcher = fetch) {
  try {
    const res = await fetcher(`http://127.0.0.1:${port}/health`, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(1500) });
    const body = await res.json().catch(() => null);
    return res.ok && body?.ok === true && body.contract === CONTRACT ? "ready" : "other";
  } catch { return "missing"; }
}

/** What the TV page tells a phone about Tower Tumble. Built anew, so nothing else gets through. @param {any} p */
export function cleanTowerStatus(p) {
  if (!p || typeof p !== "object" || typeof p.playerId !== "string" || typeof p.seated !== "boolean" || typeof p.soon !== "boolean") return null;
  if (!Number.isInteger(p.queue) || p.queue < 0 || p.queue > 8 || !["lobby", "match", "results"].includes(p.phase)) return null;
  if (typeof p.playing !== "string" || ![null, "stay", "out"].includes(p.after)) return null;
  return { playerId: p.playerId, seated: p.seated, soon: p.soon, queue: p.queue, phase: p.phase, playing: p.playing.slice(0, 100), after: p.after };
}
/** @param {unknown} t */
export const isTicket = t => typeof t === "string" && /^[A-Za-z0-9_-]{20,64}$/.test(t);
