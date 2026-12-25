const BUILDINGS = ["hq", "works", "barracks", "tower", "factory"], UNITS = ["soldier", "tank"];
const place = at => Number.isInteger(at) && at >= 0 && at < 20000, country = c => Number.isInteger(c) && c >= 0 && c < 400;

/** What a phone may send in Dot World, without anything else it put in there; null when it is none of that. */
export function cleanDotsInput(action) {
  if (!action || typeof action !== "object") return null;
  const { kind, at, to, from, share, what, dir } = action;
  if (kind === "ready") return { kind };
  if (kind === "pick" && place(at)) return { kind, at };
  if (kind === "go" && country(to) && (from === -1 || country(from)) && Number.isFinite(share)) return { kind, to, from, share: Math.max(0.1, Math.min(1, share)) };
  if (kind === "build" && BUILDINGS.includes(what)) return { kind, what };
  if (kind === "place" && place(at)) return { kind, at };
  if (kind === "train" && UNITS.includes(what)) return { kind, what };
  if (kind === "lobby" && (what === "cpus" || what === "length") && (dir === 1 || dir === -1)) return { kind, what, dir };
  return null;
}
