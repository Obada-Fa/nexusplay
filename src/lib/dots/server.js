const BUILDINGS = ["base", "city", "mine"], BOMBS = ["rocket", "atom"];
const place = at => Number.isInteger(at) && at >= 0 && at < 20000;

/** What a phone may send in Dot World, without anything else it put in there; null when it is none of that. */
export function cleanDotsInput(action) {
  if (!action || typeof action !== "object") return null;
  const { kind, at, share, what, dir } = action;
  if (kind === "ready") return { kind };
  if (kind === "pick" && place(at)) return { kind, at };
  if (kind === "army" && place(at) && Number.isFinite(share)) return { kind, at, share: Math.max(0.1, Math.min(1, share)) };
  if (kind === "build" && place(at) && BUILDINGS.includes(what)) return { kind, what, at };
  if (kind === "fire" && place(at) && BOMBS.includes(what)) return { kind, what, at };
  if (kind === "lobby" && (what === "cpus" || what === "length") && (dir === 1 || dir === -1)) return { kind, what, dir };
  return null;
}
