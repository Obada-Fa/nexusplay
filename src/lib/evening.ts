/**
 * The score of the whole evening. Every game reports its final places here and nothing else; points, late guests,
 * people who went home and what is remembered are the same for all of them.
 */
export const RULE = "First place gets 10 points, last place 2, the rest in between; teams share a place, and latecomers start level with last place.";
export const POINTS = { first: 10, last: 2 };
/** One player or one team. Sides with the same place are tied; the numbers only have to be in order. */
export interface Side { ids: string[]; place: number }

/** Final places from a list and an order; equal in that order means the same place. Computer players have no id. */
export function placesOf<T>(list: readonly T[], order: (a: T, b: T) => number, ids: (item: T) => (string | null | undefined)[]): Side[] {
  const sorted = [...list].sort(order); let place = 1;
  return sorted.map((item, i) => { if (i && order(sorted[i - 1], item) !== 0) place = i + 1; return { ids: ids(item).filter(id => typeof id === "string"), place }; });
}
/** Points per player. Only people count, and it takes two sides of them; winning is worth the same against one side or seven. Ties get the average of their places. */
export function points(sides: Side[]): Map<string, number> {
  const people = sides.filter(s => s.ids.length), n = people.length, out = new Map<string, number>();
  if (n < 2) return out;
  for (const s of people) {
    const better = people.filter(x => x.place < s.place).length, level = people.filter(x => x.place === s.place).length, place = better + (level - 1) / 2;
    for (const id of s.ids) out.set(id, Math.round(POINTS.first - (POINTS.first - POINTS.last) * place / (n - 1)));
  }
  return out;
}
/** For a game that is looked at every frame: gives its places once when it ends, and again only after it ran since. */
export class Finish {
  private told = false;
  once<G>(rules: { over(g: G): boolean; places(g: G): Side[] }, g: G) { const over = rules.over(g), now = over && !this.told; this.told = over; return now ? rules.places(g) : null; }
}

/** tag: the server's name for a phone, so its owner is known after a server restart too. gained: in the last game. */
export interface Guest { id: string; tag: string; name: string; color: string; points: number; games: number; gained: number }
export interface Row extends Guest { place: number; here: boolean }
export interface Board { rows: Row[]; games: number; hidden: boolean; last: string }
type Person = { id: string; name: string; color: string; tag?: string };
const HOURS = 12, MOST = 40;

export class Evening {
  guests: Guest[] = [];
  games = 0; hidden = false; last = "";
  private at = 0;
  private here = new Set<string>();
  /** text: what `toString` gave. Anybody can edit the browser's storage, so it is checked. An evening ends 12 hours after its last game. */
  load(text: string | null, now = Date.now()) {
    let s: Record<string, unknown> = {}; try { s = JSON.parse(text ?? "") ?? {}; } catch { /* first time */ }
    const n = (v: unknown, hi: number) => typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(hi, Math.round(v))) : 0, t = (v: unknown, most: number) => typeof v === "string" ? v.slice(0, most) : "";
    this.here.clear(); this.at = n(s.at, now); this.hidden = s.hidden === true; this.games = n(s.games, 9999); this.last = t(s.last, 20); this.guests = [];
    if (Array.isArray(s.guests)) for (const g of s.guests.slice(0, MOST) as Partial<Guest>[]) {
      const id = t(g?.id, 40); if (!id || this.guests.some(x => x.id === id)) continue;
      this.guests.push({ id, tag: t(g.tag, 32), name: t(g.name, 16) || "Player", color: /^#[0-9a-f]{6}$/i.test(t(g.color, 7)) ? g.color! : "#ffffff", points: n(g.points, 99999), games: n(g.games, 9999), gained: n(g.gained, 10) });
    }
    if (this.old(now)) this.reset();
  }
  private old(now: number) { return this.at > 0 && now - this.at > HOURS * 3600e3; }
  toString() { return JSON.stringify({ at: this.at, hidden: this.hidden, games: this.games, last: this.last, guests: this.guests }); }

  /** Somebody joined or came back. */
  arrive(p: Person) {
    const tag = p.tag ?? ""; let g = this.guests.find(x => x.id === p.id);
    // The same phone with a new number: only if nobody here has its old one.
    if (!g && tag && (g = this.guests.find(x => x.tag === tag && !this.here.has(x.id)))) g.id = p.id;
    if (!g) {
      if (this.guests.length >= MOST) { const spare = this.guests.findIndex(x => !x.games && !this.here.has(x.id)); this.guests.splice(spare < 0 ? 0 : spare, 1); }
      this.guests.push(g = { id: p.id, tag, name: "", color: "", points: 0, games: 0, gained: 0 });
    }
    this.here.add(p.id); Object.assign(g, { name: p.name, color: p.color, tag: tag || g.tag });
  }
  /** They keep their points and their row. */
  leave(id: string) { this.here.delete(id); }
  /** A game ended. Returns false when it gives no points: one player, only computers, or no result. */
  report(game: string, sides: Side[], now = Date.now()) {
    if (this.old(now)) this.reset();
    const won = [...points(sides)].flatMap(([id, n]) => { const g = this.guests.find(x => x.id === id); return g ? [{ g, n }] : []; });
    if (!won.length) { this.last = ""; return false; }
    // Whoever plays their first game now starts level with the last of those who are here.
    const played = this.guests.filter(g => g.games), here = played.filter(g => this.here.has(g.id)), start = Math.min(...(here.length ? here : played).map(g => g.points));
    for (const g of this.guests) g.gained = 0;
    for (const { g, n } of won) { if (!g.games && played.length) g.points = start; g.points += n; g.gained = n; g.games++; }
    this.games++; this.last = game; this.at = now;
    return true;
  }
  /** A new evening for everybody who is here. */
  reset() {
    this.guests = this.guests.filter(g => this.here.has(g.id)); for (const g of this.guests) g.points = g.games = g.gained = 0;
    this.games = 0; this.last = ""; this.at = 0;
  }
  /** Everybody who played, best first; level points share a place. At most `most` rows, and whoever is here goes before whoever left. */
  board(most = 8): Board {
    const played = this.guests.filter(g => g.games).sort((a, b) => b.points - a.points), rows = played.map((g): Row => ({ ...g, place: played.findIndex(x => x.points === g.points) + 1, here: this.here.has(g.id) }));
    const out = rows.filter(r => !r.here).reverse(); while (rows.length > most && out.length) rows.splice(rows.indexOf(out.shift()!), 1);
    return { rows: rows.slice(0, most), games: this.games, hidden: this.hidden, last: this.last };
  }
}
