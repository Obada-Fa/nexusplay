const angle = a => a === null || (typeof a === "number" && Math.abs(a) <= 7); // atan2 gives -π to π

/** What a phone may send in Dot World, without anything else it put in there; null when it is none of that. */
export function cleanDotsInput(action) {
  if (!action || typeof action !== "object") return null;
  const { kind, a, m, what, dir } = action;
  if (kind === "ready" || kind === "guard" || kind === "send") return { kind };
  if (kind === "move" && angle(a) && Number.isFinite(m)) return { kind, a, m: Math.max(0, Math.min(1, m)) };
  if (kind === "lobby" && (what === "cpus" || what === "length") && (dir === 1 || dir === -1)) return { kind, what, dir };
  return null;
}
