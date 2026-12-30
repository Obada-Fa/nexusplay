import { Evening, type Side } from "./evening.ts";
import { Betting, BuyIn, inLine, NIGHT, payout, seatsOf, type Bet, type Change, type Taken } from "./night.ts";
import { ROULETTE_NAME } from "./roulette/constants.js";
import type { TvState } from "./roulette/types";
import type { NightBuy, NightState } from "@/types/socket";

/** `bets`: choosing whom to back. `buyin`: roulette instead, choosing what to take to the table. `reveal`: closed, and everybody sees who backs whom, or who takes what. `over`: the game's own results. `payout`: who won what. `final`: the night is over, and whoever has the most tokens wins; it stays until the main remote goes on. */
export type NightPhase = "" | "bets" | "buyin" | "reveal" | "over" | "payout" | "final";
/** What the shared screen has to do now. `start`: the game, with the players in `order`. `lobby`: leave the game. */
export type NightStep = "" | "start" | "lobby" | "changed";
type Someone = { id: string; name: string; joinedAt: number };

/** One game after the other in a Token Night, on the shared screen. `now` is in ms, from any clock that only goes forward. */
export class NightFlow {
  phase: NightPhase = "";
  /** In which order to give the game its players, once the betting has closed. */
  order: string[] = [];
  changes: ReadonlyMap<string, Change> = new Map();
  /** The game the bets are on: its place in GAMES. */
  index = 0;
  taken: ReadonlyMap<string, Taken> = new Map();
  readonly evening: Evening;
  private betting: Betting | null = null;
  private buyin: BuyIn | null = null;
  /** Who takes what to the roulette table, once the buy-in has closed. */
  private buys: Map<string, number> | null = null;
  private rate = 2;
  /** Who has a seat; null: everybody. */
  private seated: string[] | null = null;
  private round = 0;
  private until = 0;
  private since = 0;
  /** Names, also of somebody who left with a bet on them. */
  private names = new Map<string, string>();
  constructor(evening = new Evening()) { this.evening = evening; }

  /** A game was chosen. Returns false when there is nothing to bet on: it starts at once. Roulette is against the house, so one person can play it. */
  open(index: number, game: string, people: Someone[], away: ReadonlySet<string>, now: number) {
    this.clear(); const table = game === "roulette";
    if (this.evening.mode !== "tokens" || people.filter(p => !away.has(p.id)).length < (table ? 1 : 2)) return false;
    const turns = new Map(this.evening.guests.map(g => [g.id, g.turn]));
    this.names = new Map(people.map(p => [p.id, p.name]));
    // Never a number this room has seen before, also after a reload of the page.
    this.round = Math.max(this.round + 1, Math.floor(Date.now() / 1000));
    if (table) { this.buyin = new BuyIn(this.round, people.map(p => p.id), away, now); this.index = index; this.phase = "buyin"; this.since = now; return true; }
    this.betting = new Betting(this.round, game, inLine(people.map(p => ({ id: p.id, joinedAt: p.joinedAt, turn: turns.get(p.id) ?? 0 }))), away, now);
    this.index = index; this.rate = this.betting.rate; this.phase = "bets"; this.since = now;
    return true;
  }
  arrive(id: string, name?: string) { if (name) this.names.set(id, name); (this.betting ?? this.buyin)?.arrive(id); }
  drop(id: string) { (this.betting ?? this.buyin)?.drop(id); }
  leave(id: string) { (this.betting ?? this.buyin)?.leave(id); this.buys?.delete(id); }
  bet(id: string, bet: Bet & { round: number }) {
    return this.phase === "bets" && this.betting!.place(id, bet, this.balance(id));
  }
  buy(id: string, buy: NightBuy & { round: number }) { return this.phase === "buyin" && this.buyin!.place(id, buy, this.balance(id)); }
  private balance(id: string) { return this.evening.guests.find(g => g.id === id)?.points ?? 0; }

  /** Call it often. */
  tick(now: number): NightStep {
    if (this.phase === "bets" || this.phase === "buyin") return (this.betting ?? this.buyin)!.left(now) > 0 ? "" : this.close(now);
    if (!this.phase || now < this.until) return "";
    if (this.phase === "reveal" && this.buys?.size !== 0) { this.phase = ""; return "start"; }
    if (this.phase === "over") return "lobby";
    this.clear(); return "changed";
  }
  /** The main remote goes on. Not with the press that brought this up. */
  skip(now: number): NightStep {
    if (!this.phase || this.phase === "over" || now - this.since < 700) return "";
    if (this.phase === "bets" || this.phase === "buyin") return this.close(now);
    this.until = now; return this.tick(now);
  }
  private close(now: number): NightStep {
    if (this.buyin) { this.buys = this.buyin.close(); this.buyin = null; this.since = now; this.phase = "reveal"; this.until = now + NIGHT.reveal * 1000; return "changed"; }
    this.seated = this.playing(); const { bets, order } = this.betting!.close(); this.taken = bets; this.order = order; this.betting = null; this.since = now;
    if (!bets.size) { this.phase = ""; return "start"; }
    this.phase = "reveal"; this.until = now + NIGHT.reveal * 1000; return "changed";
  }

  /** A game has a result. Only the first one counts: a rematch would be a game without bets. Returns whether anything changed. */
  settle(game: string, sides: Side[], now: number, date = Date.now()) {
    if (this.phase === "over") return false;
    const changes = payout(sides, this.taken, this.rate);
    if (!changes.size) return false; // One person against the computer, and no bets: the game goes on as it likes.
    if ([...changes.values()].some(c => c.earned)) this.evening.pay(game, changes, new Set(sides.flatMap(s => s.ids)), date);
    this.changes = changes; this.taken = new Map(); this.phase = "over"; this.until = now + NIGHT.results * 1000;
    return true;
  }
  /** Roulette starts now: what each player brings, for the server. null: nobody brings anything, so there is no game. */
  sit() { const { buys } = this; this.buys = null; return buys && this.evening.sit(buys); }
  /** What the server says about a roulette game with tokens. The balances change when it is finished, once. */
  table({ gameId, phase, players }: Pick<TvState, "gameId" | "phase" | "players">, now: number, date = Date.now()): NightStep {
    if (this.phase) return "";
    const over = phase === "finished", news = this.evening.watch(gameId, players);
    if (news === null) return over ? "lobby" : ""; // Paid already, before this page was reloaded.
    if (!over) return news ? "changed" : "";
    this.changes = this.evening.rise(ROULETTE_NAME, true, date) ?? new Map(); this.phase = "over"; this.until = now + NIGHT.results * 1000;
    return "changed";
  }
  /** The game is gone. After a result everybody sees who won what; without one the bets are off, and whoever sat at the roulette table gets up with what they had last. */
  lobby(now: number, date = Date.now()) {
    if (this.phase !== "over") {
      const changes = this.evening.rise(ROULETTE_NAME, false, date);
      this.clear(); if (!changes) return;
      this.changes = changes;
    }
    this.phase = "payout"; this.since = now; this.until = now + NIGHT.payout * 1000;
  }
  /** The main remote ends the night. Not before a game was played, nor in the middle of something. */
  finish(now: number) {
    if (this.phase || this.evening.mode !== "tokens" || !this.evening.games || this.evening.table) return false;
    this.clear(); this.phase = "final"; this.since = now; this.until = Infinity;
    return true;
  }
  /** Nobody loses anything: stakes are only taken by `settle`. */
  clear() { this.phase = ""; this.betting = this.buyin = this.buys = null; this.taken = new Map(); this.changes = new Map(); this.order = []; this.seated = null; }

  /** Everything the phones and the TV's own page need to know. */
  view(ids: string[], now: number): NightState {
    const { betting, buyin, buys, evening } = this, nameOf = (id: string) => this.names.get(id) ?? evening.guests.find(g => g.id === id)?.name ?? "";
    return {
      mode: evening.mode, phase: this.phase, round: this.round, game: "", pays: betting?.rate ?? this.rate,
      msLeft: Math.max(0, Math.round(this.phase === "bets" || this.phase === "buyin" ? (betting ?? buyin)!.left(now) : this.phase && this.phase !== "final" ? this.until - now : 0)),
      people: ids.map(id => {
        const c = this.changes.get(id), taken = this.taken.get(id);
        return {
          id, balance: evening.guests.find(g => g.id === id)?.points ?? 0, place: evening.placeOf(id), may: betting?.mayBack(id) ?? [],
          bet: betting ? betting.betOf(id) : this.phase === "reveal" && taken ? { ...taken, done: true } : null,
          buy: buyin ? buyin.buyOf(id) : this.phase === "reveal" && buys ? { chips: buys.get(id) ?? 0, done: true } : null,
          change: c ? { earned: c.earned, place: c.place, chips: c.chips ?? null, bet: c.bet && { name: nameOf(c.bet.on), own: c.bet.own, net: c.bet.net, outcome: c.bet.outcome } } : null,
        };
      }),
    };
  }
  /** The question is what to take to the roulette table, or its answers are shown. */
  get buying() { return this.buyin !== null || this.buys !== null; }
  /** Who gets a seat, until the game starts. null: everybody plays. */
  playing(): string[] | null { return !this.betting ? this.seated : seatsOf(this.betting.game) === Infinity ? null : this.betting.playing; }
}
