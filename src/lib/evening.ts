import { NIGHT, totalOf, type Change, type Mode } from "./night.ts";
import { RULES_OF_PLAY } from "./roulette/constants.js";

/**
 * The score of the whole evening. Every game reports its final places here and nothing else; points, late guests,
 * people who went home and what is remembered are the same for all of them. In a Token Night the same numbers are
 * tokens: everybody has some from the start, and night.ts says what a game changes.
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

/** tag: the server's name for a phone, so its owner is known after a server restart too. gained: in the last game, in a Token Night also less than nothing. turn: the number of the last game they played. */
export interface Guest { id: string; tag: string; name: string; color: string; points: number; games: number; gained: number; turn: number }
export interface Row extends Guest { place: number; here: boolean }
export interface Board { rows: Row[]; games: number; hidden: boolean; last: string; /** null: not chosen yet */ mode: Mode | null }
/** Tokens at the roulette table. They stay part of the balance until the game is over; then `left - in` is added, once. */
export interface Table {
  /** The server's name for this game; "" until it said something. */
  game: string;
  /** `in`: all they had when they sat down. `seat`: the player's id at the table; `id` is the guest's and changes when their phone gets another number. `left`: what they have there now. */
  stakes: { id: string; seat: string; in: number; left: number }[];
}
type Person = { id: string; name: string; color: string; tag?: string };
type Seated = { id: string; total: number; playing: boolean; gone: boolean };
const HOURS = 12, MOST = 40, RICH = 99999;
/** What somebody sits down with at the roulette table: everything, up to what the server takes. */
const bank = (points: number) => Math.min(RULES_OF_PLAY.maxChips, points);

export class Evening {
  guests: Guest[] = [];
  games = 0; hidden = false; last = "";
  mode: Mode | null = null;
  /** Saved with the rest, so a page that was reloaded still knows who brought what. */
  table: Table | null = null;
  /** The last roulette game whose tokens were given back. */
  private paid = "";
  private at = 0;
  private here = new Set<string>();
  /** text: what `toString` gave. Anybody can edit the browser's storage, so it is checked. An evening ends 12 hours after its last game. */
  load(text: string | null, now = Date.now()) {
    let s: Record<string, unknown> = {}; try { s = JSON.parse(text ?? "") ?? {}; } catch { /* first time */ }
    const n = (v: unknown, hi: number, lo = 0) => typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : 0, t = (v: unknown, most: number) => typeof v === "string" ? v.slice(0, most) : "";
    this.here.clear(); this.at = n(s.at, now); this.hidden = s.hidden === true; this.games = n(s.games, 9999); this.last = t(s.last, 20); this.guests = [];
    this.mode = s.mode === "points" || s.mode === "tokens" ? s.mode : this.games ? "points" : null; // Before there was a choice it was points.
    const least = this.mode === "tokens" ? -NIGHT.own : 0, most = this.mode === "tokens" ? RICH : POINTS.first;
    if (Array.isArray(s.guests)) for (const g of s.guests.slice(0, MOST) as Partial<Guest>[]) {
      const id = t(g?.id, 40); if (!id || this.guests.some(x => x.id === id)) continue;
      this.guests.push({ id, tag: t(g.tag, 32), name: t(g.name, 16) || "Player", color: /^#[0-9a-f]{6}$/i.test(t(g.color, 7)) ? g.color! : "#ffffff", points: n(g.points, RICH), games: n(g.games, 9999), gained: n(g.gained, most, least), turn: n(g.turn, this.games) });
    }
    const table = s.table as Partial<Table> | null; this.table = null; this.paid = t(s.paid, 40);
    if (this.mode === "tokens" && table && Array.isArray(table.stakes)) {
      const stakes: Table["stakes"] = [];
      for (const k of table.stakes.slice(0, MOST)) {
        const g = this.guests.find(x => x.id === k?.id), seat = t(k?.seat, 40), brought = g && typeof k.in === "number" && k.in >= 0 ? n(k.in, bank(g.points)) : -1;
        if (brought >= 0 && seat && !stakes.some(x => x.id === g!.id || x.seat === seat)) stakes.push({ id: g!.id, seat, in: brought, left: n(k.left, RICH) });
      }
      const game = t(table.game, 40); if (stakes.length && (!game || game !== this.paid)) this.table = { game, stakes };
    }
    if (this.old(now)) this.reset();
  }
  private old(now: number) { return this.at > 0 && now - this.at > HOURS * 3600e3; }
  toString() { return JSON.stringify({ at: this.at, mode: this.mode, hidden: this.hidden, games: this.games, last: this.last, paid: this.paid, table: this.table, guests: this.guests }); }

  /** Somebody joined or came back. */
  arrive(p: Person) {
    const tag = p.tag ?? ""; let g = this.guests.find(x => x.id === p.id);
    // The same phone with a new number: only if nobody here has its old one.
    if (!g && tag && (g = this.guests.find(x => x.tag === tag && !this.here.has(x.id)))) { const k = this.table?.stakes.find(k => k.id === g!.id); if (k) k.id = p.id; g.id = p.id; }
    if (!g) {
      if (this.guests.length >= MOST) { const spare = this.guests.findIndex(x => !x.games && !this.here.has(x.id)); this.guests.splice(spare < 0 ? 0 : spare, 1); }
      this.guests.push(g = { id: p.id, tag, name: "", color: "", points: this.mode === "tokens" ? this.welcome() : 0, games: 0, gained: 0, turn: 0 });
    }
    this.here.add(p.id); Object.assign(g, { name: p.name, color: p.color, tag: tag || g.tag });
  }
  /** Tokens for somebody new: what everybody started with, and once a game was played as many as whoever has least of those who are here. */
  private welcome() {
    const here = this.guests.filter(g => this.here.has(g.id));
    return this.games ? Math.min(...(here.length ? here : this.guests).map(g => g.points), RICH) : NIGHT.start;
  }
  /** They keep their points and their row. */
  leave(id: string) { this.here.delete(id); }
  /** A game ended. Returns false when it gives no points: one player, only computers, or no result. */
  report(game: string, sides: Side[], now = Date.now()) {
    if (this.old(now)) this.clear();
    this.mode ??= "points"; // Somebody joined during a game, before the question came.
    const won = [...points(sides)].flatMap(([id, n]) => { const g = this.guests.find(x => x.id === id); return g ? [{ g, n }] : []; });
    if (!won.length) { this.last = ""; return false; }
    // Whoever plays their first game now starts level with the last of those who are here.
    const played = this.guests.filter(g => g.games), here = played.filter(g => this.here.has(g.id)), start = Math.min(...(here.length ? here : played).map(g => g.points));
    for (const g of this.guests) g.gained = 0;
    for (const { g, n } of won) { if (!g.games && played.length) g.points = start; g.points += n; g.gained = n; g.games++; g.turn = this.games + 1; }
    this.games++; this.last = game; this.at = now;
    return true;
  }
  /** Token Night: a game ended with these changes. `played`: who was in it. */
  pay(game: string, changes: ReadonlyMap<string, Change>, played: ReadonlySet<string>, now = Date.now()) {
    this.games++; this.last = game; this.at = now;
    for (const g of this.guests) {
      const c = changes.get(g.id); g.gained = c ? Math.max(-g.points, totalOf(c)) : 0; g.points = Math.min(RICH, g.points + g.gained);
      if (played.has(g.id)) { g.games++; g.turn = this.games; }
    }
  }
  /** Roulette with tokens begins: everybody in the room sits down with all they have, for the server. null: nobody has a token, so there is nothing to play for. */
  sit(ids: Iterable<string>, now = Date.now()): Record<string, number> | null {
    const here = new Set(ids), stakes = this.guests.filter(g => here.has(g.id)).map(g => ({ id: g.id, seat: g.id, in: bank(g.points), left: bank(g.points) }));
    if (this.mode !== "tokens" || this.table || !stakes.some(k => k.in)) return null;
    this.table = { game: "", stakes }; this.at = now;
    return Object.fromEntries(stakes.map(k => [k.seat, k.in]));
  }
  /** What the server says everybody has at the table; whoever sat down later is added. Returns whether that is new, and null when these aren't the tokens of this evening. */
  watch(game: string, players: Seated[]): boolean | null {
    const { table } = this;
    if (!table || !game || game === this.paid || (table.game && table.game !== game)) return null;
    let news = !table.game; table.game = game;
    for (const p of players) {
      let k = table.stakes.find(k => k.seat === p.id);
      if (!k && p.playing) {
        // The same person with a new number has their old seat; anybody else is new here.
        const g = this.guests.find(g => g.id === p.id); k = table.stakes.find(k => k.id === p.id);
        if (k) k.seat = p.id; else if (g) table.stakes.push(k = { id: p.id, seat: p.id, in: bank(g.points), left: bank(g.points) });
        news = true;
      }
      if (k && Number.isInteger(p.total) && p.total >= 0 && p.total !== k.left) { k.left = Math.min(RICH, p.total); news = true; }
    }
    return news;
  }
  /** Who is in the room but not at the table yet, and what they sit down with. `from`: the seat they had under another number. */
  latecomers(game: string, players: Seated[]): { playerId: string; chips: number; from?: string }[] {
    const { table } = this; if (!table || table.game !== game) return [];
    return players.filter(p => !p.playing && !p.gone).flatMap(p => {
      const g = this.guests.find(g => g.id === p.id), k = table.stakes.find(k => k.id === p.id);
      return !g ? [] : [{ playerId: p.id, chips: bank(k ? k.left : g.points), ...(k && k.seat !== p.id && { from: k.seat }) }];
    });
  }
  /** What somebody has right now, also in the middle of a roulette game. */
  holding(id: string) { const k = this.table?.stakes.find(k => k.id === id), points = this.guests.find(g => g.id === id)?.points ?? 0; return k ? Math.min(RICH, points + k.left - k.in) : points; }
  /** Everybody gets up with what they have left. The tokens and the end of the table are saved together, so it can't happen twice. Without `finished` a game in which nothing changed is no game. */
  rise(name: string, finished: boolean, now = Date.now()): ReadonlyMap<string, Change> | null {
    const { table } = this; if (!table) return null;
    this.table = null; this.paid = table.game || this.paid;
    const rows = table.stakes.flatMap(k => { const g = this.guests.find(g => g.id === k.id); return g ? [{ ...k, net: Math.min(k.left - k.in, RICH - g.points) }] : []; });
    if (!rows.length || (!finished && rows.every(r => !r.net))) return null;
    const changes = new Map(rows.map((r): [string, Change] => [r.id, { earned: r.net, place: 1 + rows.filter(x => x.net > r.net).length, chips: { in: r.in, out: r.in + r.net }, bet: null }]));
    this.pay(name, changes, new Set(changes.keys()), now);
    return changes;
  }
  /** How the evening is played. It starts from the beginning, for everybody who is here. */
  choose(mode: Mode, now = Date.now()) {
    this.clear(); this.mode = mode; this.at = now;
    if (mode === "tokens") for (const g of this.guests) g.points = NIGHT.start;
  }
  /** Too long ago to go on with: then it asks again. */
  expire(now = Date.now()) { if (!this.old(now)) return false; this.reset(); return true; }
  /** A new evening for everybody who is here, who may choose again how they play. */
  reset() { this.clear(); this.mode = null; }
  private clear() {
    this.guests = this.guests.filter(g => this.here.has(g.id)); for (const g of this.guests) g.points = g.games = g.gained = g.turn = 0;
    this.games = 0; this.last = ""; this.at = 0; this.table = null;
  }
  /** Somebody's place in the evening, level points share it; 0: not in it. */
  placeOf(id: string) { const g = this.guests.find(g => g.id === id); return g ? 1 + this.guests.filter(x => x.points > g.points).length : 0; }
  /** Everybody who played, or in a Token Night everybody, best first; level points share a place. At most `most` rows, and whoever is here goes before whoever left. */
  board(most = 8): Board {
    const played = this.guests.filter(g => g.games || this.mode === "tokens").sort((a, b) => b.points - a.points), rows = played.map((g): Row => ({ ...g, place: played.findIndex(x => x.points === g.points) + 1, here: this.here.has(g.id) }));
    const out = rows.filter(r => !r.here).reverse(); while (rows.length > most && out.length) rows.splice(rows.indexOf(out.shift()!), 1);
    return { rows: rows.slice(0, most), games: this.games, hidden: this.hidden, last: this.last, mode: this.mode };
  }
}
