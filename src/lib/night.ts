import type { Side } from "./evening.ts";
import { RULES_OF_PLAY } from "./roulette/constants.js";
import type { NightBuy } from "@/types/socket";

/**
 * The rules of Token Night (docs/TOKEN-NIGHT.md): who plays, who may bet on whom, what a bet pays and what a game earns.
 * Nothing here draws, sends or looks at a clock: whoever calls says what time it is.
 */
export type Mode = "points" | "tokens";
export const NIGHT = {
  /** Tokens at the start; what first and second place earn; what a bet is: free tokens, and at most this many of your own. */
  start: 50, first: 30, second: 15, free: 5, own: 5,
  /** Seconds: to bet, once everybody pressed Done, and with the bets on the TV before the game starts. */
  betting: 20, lastCall: 3, reveal: 4,
  /** Seconds the game's own results stay, and then who won what. */
  results: 4, payout: 9,
};
/** Games with fewer seats than a room has. In the others everybody plays. */
const SEATS: Record<string, number> = { pong: 4, polarbash: 4, worms: 4, rhythm: 4, tower: 4 };
/** Always one side against the other. */
const TWO_SIDES = ["pong", "tower"];
export const seatsOf = (game: string) => SEATS[game] ?? Infinity;
export const pays = (game: string, playing: number) => playing <= 2 || TWO_SIDES.includes(game) ? 2 : 3;

/** The most somebody may take to the roulette table: half of what they have. */
export const mostBuy = (balance: number) => Math.min(RULES_OF_PLAY.maxChips, Math.floor(balance / 2));

/** `turn`: the number of the last game they played, 0 is none yet. */
export interface InLine { id: string; turn: number; joinedAt: number }
/** Who plays next: longest since their last game, then who joined first. */
export const inLine = (people: InLine[]) => [...people].sort((a, b) => a.turn - b.turn || a.joinedAt - b.joinedAt).map(p => p.id);

export interface Bet { /** null: no bet */ on: string | null; own: number; done: boolean }
export interface Taken { on: string; own: number }

/** What a game earns, per person. As with points only people count, and it takes two sides of them. Ties share the average of their places. */
export function earnings(sides: Side[]): Map<string, number> {
  const people = sides.filter(s => s.ids.length), out = new Map<string, number>();
  if (people.length < 2) return out;
  const prize = (place: number) => place === 0 ? NIGHT.first : place === 1 && people.length > 2 ? NIGHT.second : 0;
  for (const s of people) {
    const better = people.filter(x => x.place < s.place).length, level = people.filter(x => x.place === s.place).length;
    const each = Array.from({ length: level }, (_, i) => prize(better + i)).reduce((a, b) => a + b) / level;
    for (const id of s.ids) out.set(id, Math.round(each / s.ids.length));
  }
  return out;
}

export type Outcome = "won" | "lost" | "back";
/** What a game changed for one person: earned by playing, and by the bet, if there was one. `chips`: roulette, what they brought to the table and left with; `earned` is the difference and can be less than nothing. */
export interface Change { earned: number; place: number; chips?: { in: number; out: number }; bet: null | { on: string; own: number; outcome: Outcome; net: number } }
export const totalOf = (c: { earned: number; bet: { net: number } | null }) => c.earned + (c.bet?.net ?? 0);

/** Everybody who earned something or had a bet. Stakes are only taken here, so a game that is stopped costs nobody anything. */
export function payout(sides: Side[], bets: ReadonlyMap<string, Taken>, rate: number): Map<string, Change> {
  const people = sides.filter(s => s.ids.length), first = Math.min(...people.map(s => s.place)), sideOf = (id: string) => people.find(s => s.ids.includes(id));
  const nobody = people.length < 2 || people.every(s => s.place === first), out = new Map<string, Change>();
  const change = (id: string) => { let c = out.get(id); if (!c) { const s = sideOf(id); out.set(id, c = { earned: 0, place: s ? 1 + people.filter(x => x.place < s.place).length : 0, bet: null }); } return c; };
  for (const [id, n] of earnings(sides)) change(id).earned = n;
  for (const [id, { on, own }] of bets) {
    const side = sideOf(on), outcome: Outcome = nobody || !side || (on !== id && sideOf(id)) ? "back" : side.place === first ? "won" : "lost";
    change(id).bet = { on, own, outcome, net: outcome === "won" ? (NIGHT.free + own) * rate - own : outcome === "lost" ? 0 - own : 0 };
  }
  return out;
}

/** Everybody says something on their phone before a game: who is here, and when it closes. `now` is in ms, from any clock that only goes forward. */
abstract class Asking {
  readonly round: number;
  protected order: string[];
  protected away: Set<string>;
  private end: number;
  /** When everybody was done. */
  private called: number | null = null;
  /** `order`: everybody in the room, next to play first. `round`: an answer has to name it, so a late one can't end up in the next game. */
  constructor(round: number, order: string[], away: Iterable<string>, now: number) {
    this.round = round; this.order = [...order]; this.away = new Set(away); this.end = now + NIGHT.betting * 1000;
  }
  protected get here() { return this.order.filter(id => !this.away.has(id)); }
  protected abstract done(id: string): boolean;

  arrive(id: string) { this.away.delete(id); if (!this.order.includes(id)) this.order.push(id); }
  drop(id: string) { this.away.add(id); }
  leave(id: string) { this.order = this.order.filter(x => x !== id); this.away.delete(id); }
  /** Milliseconds until it closes. */
  left(now: number) {
    const { here } = this, done = here.length > 0 && here.every(id => this.done(id));
    this.called = done ? this.called ?? now : null;
    return Math.max(0, Math.min(this.end, this.called === null ? Infinity : this.called + NIGHT.lastCall * 1000) - now);
  }
}

/** The bets on one game, from choosing it until it starts. */
export class Betting extends Asking {
  readonly bets = new Map<string, Bet>();
  readonly rate: number; readonly game: string;
  constructor(round: number, game: string, order: string[], away: Iterable<string>, now: number) {
    super(round, order, away, now); this.game = game; this.rate = pays(game, this.playing.length);
  }
  /** Whoever is away is passed over, and has their place again when they come back in time. */
  get playing() { return this.here.slice(0, seatsOf(this.game)); }
  /** Whoever plays can only back themselves; betting on somebody else would pay them to lose. */
  mayBack(id: string) { const { playing } = this; return playing.includes(id) ? [id] : playing; }

  leave(id: string) { super.leave(id); this.bets.delete(id); }
  protected done(id: string) { return this.betOf(id)?.done === true; }

  /** Everything is checked again here: the message came from a phone. Returns whether it counts. */
  place(id: string, bet: Bet & { round: number }, balance: number) {
    if (bet.round !== this.round || !this.here.includes(id) || !Number.isInteger(bet.own) || bet.own < 0 || bet.own > NIGHT.own || bet.own > balance) return false;
    if (bet.on !== null && !this.mayBack(id).includes(bet.on)) return false;
    this.bets.set(id, { on: bet.on, own: bet.on === null ? 0 : bet.own, done: bet.done === true });
    return true;
  }
  /** The bet as it stands. Not one on somebody who doesn't play any more. */
  betOf(id: string): Bet | null { const b = this.bets.get(id); return b ? b.on !== null && !this.mayBack(id).includes(b.on) ? { on: null, own: 0, done: false } : b : null; }

  /** It closed: the bets that count, and the order in which to give the game its players. Whoever is away comes last. */
  close(): { bets: Map<string, Taken>; order: string[] } {
    const bets = new Map<string, Taken>();
    for (const id of this.bets.keys()) { const b = this.betOf(id)!; if (b.on !== null) bets.set(id, { on: b.on, own: b.own }); }
    return { bets, order: [...this.here, ...this.order.filter(id => this.away.has(id))] };
  }
}

/** Roulette takes the place of the bets: how many tokens everybody brings to the table. Whoever brings none watches. */
export class BuyIn extends Asking {
  private buys = new Map<string, NightBuy>();
  leave(id: string) { super.leave(id); this.buys.delete(id); }
  protected done(id: string) { return this.buys.get(id)?.done === true; }
  /** Checked again here, like a bet. */
  place(id: string, { round, chips, done }: NightBuy & { round: number }, balance: number) {
    if (round !== this.round || !this.here.includes(id) || !Number.isInteger(chips) || chips < 0 || chips > mostBuy(balance)) return false;
    this.buys.set(id, { chips, done: done === true });
    return true;
  }
  buyOf(id: string): NightBuy | null { return this.buys.get(id) ?? null; }
  /** It closed: who brings something. As with the bets, what somebody chose counts without Done as well. */
  close() { return new Map([...this.buys].filter(([, b]) => b.chips > 0).map(([id, b]) => [id, b.chips])); }
}
