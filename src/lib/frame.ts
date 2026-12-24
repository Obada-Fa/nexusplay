/**
 * The messages between the console and a game in a frame: docs/GAME-CONTRACT.md. What a game sends is checked here
 * before anything uses it.
 */
import type { Side } from "@/lib/evening";

export const CONTRACT = 1;
/** Letters, digits, - and _ only, so a player's id or a ticket can't be anything else on its way. */
export const isTicket = (x: unknown): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{20,64}$/.test(x);
const isId = (x: unknown): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(x);

export type FromTv =
  | { type: "ready" } | { type: "again" }
  | { type: "state"; resting: boolean; over: boolean; online: boolean }
  | { type: "ticket"; id: string; ticket: string }
  | { type: "result"; matchId: string; ranking: Side[] };
export type FromPhone = { type: "ticket" } | { type: "wide" };

const record = (x: unknown) => typeof x === "object" && x !== null && (x as { nexus?: unknown }).nexus === CONTRACT ? x as Record<string, unknown> : null;

export function parseFromTv(x: unknown): FromTv | null {
  const m = record(x);
  if (!m) return null;
  if (m.type === "ready" || m.type === "again") return { type: m.type };
  if (m.type === "state") {
    const { resting, over, online } = m;
    return typeof resting === "boolean" && typeof over === "boolean" && typeof online === "boolean" ? { type: "state", resting, over, online } : null;
  }
  if (m.type === "ticket") return isId(m.id) && isTicket(m.ticket) ? { type: "ticket", id: m.id, ticket: m.ticket } : null;
  if (m.type === "result") {
    if (!isId(m.matchId) || !Array.isArray(m.ranking) || m.ranking.length < 1 || m.ranking.length > 8) return null;
    const ranking: Side[] = [];
    for (const s of m.ranking as unknown[]) {
      const { ids, place } = (s ?? {}) as Record<string, unknown>;
      if (!Array.isArray(ids) || ids.length > 8 || !ids.every(isId) || !Number.isInteger(place) || (place as number) < 1 || (place as number) > 8) return null;
      ranking.push({ ids: [...ids], place: place as number });
    }
    const all = ranking.flatMap(s => s.ids);
    return new Set(all).size === all.length ? { type: "result", matchId: m.matchId, ranking } : null;
  }
  return null;
}
export function parseFromPhone(x: unknown): FromPhone | null {
  const type = record(x)?.type;
  return type === "ticket" || type === "wide" ? { type } : null;
}

/** A game can only give points to people the console gave a place in that match, and only once per match. */
export class Results {
  private told = new Set<string>();
  take(result: { matchId: string; ranking: Side[] }, playing: readonly string[]): Side[] | null {
    if (this.told.has(result.matchId)) return null;
    this.told.add(result.matchId);
    return result.ranking.map(s => ({ ids: s.ids.filter(id => playing.includes(id)), place: s.place }));
  }
}

/** The game's page on this same computer, told on which port the console is. */
export function framePage(page: { hostname: string; port: string }, port: number, path: "/" | "/host") {
  const origin = new URL(`http://${page.hostname}:${port}`).origin;
  return { origin, url: `${origin}${path}?console=${page.port || "80"}` };
}

/** Hears one frame and answers it: the sender must be that window at that origin, and nothing goes anywhere else. */
export function openFrame<T>(frame: () => Window | null | undefined, origin: string, parse: (x: unknown) => T | null, on: (msg: T) => void) {
  const hear = (e: MessageEvent) => {
    if (e.origin !== origin || !e.source || e.source !== frame()) return;
    const msg = parse(e.data);
    if (msg) on(msg);
  };
  window.addEventListener("message", hear);
  return {
    send: (type: string, data: object = {}) => frame()?.postMessage({ nexus: CONTRACT, type, ...data }, origin),
    close: () => window.removeEventListener("message", hear),
  };
}
