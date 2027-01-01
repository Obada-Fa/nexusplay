// The rules of roulette, with no clock, socket or dice of its own: the caller passes the time (ms) and `random`.
// Plain JavaScript, like server.js, which runs it. Types: ./types.ts
import { RULES_OF_PLAY, TIMES, TOKEN_RULES } from "./constants.js";
import { RED, SPOTS, spot } from "./table.js";

/** @typedef {import("./types.ts").BetId} BetId */
/** @typedef {import("./types.ts").Bet} Bet */
/** @typedef {import("./types.ts").Phase} Phase */
/** @typedef {import("./types.ts").Paused} Paused */
/** @typedef {import("./types.ts").Refusal} Refusal */
/** @typedef {{ id: string, name: string, color: string, here: boolean }} Person */
/**
 * @typedef {Person & {
 *   gone: boolean, playing: boolean, fromStart: boolean, played: boolean, chips: number, loan: number,
 *   bets: Bet[], last: Bet[], done: boolean, auto: number, won: number, mustStake: number, taps: Set<number>,
 * }} Seat
 */

export { RED };
/** Every bet there is. Anything else is refused. */
export const BETS = new Set(SPOTS.keys());

/** @param {BetId} bet @param {number} number @returns {import("./table.js").Kind | null} null: the bet lost */
export function wins(bet, number) {
  const { kind, numbers } = spot(bet);
  return numbers.includes(number) ? kind : null;
}
/** Chips that come back for one bet. @param {Bet} bet @param {number} number @param {number[]} gold */
export function payout({ bet, amount }, number, gold, rules = RULES_OF_PLAY) {
  const kind = wins(bet, number);
  return kind ? amount * (gold.includes(number) ? rules.goldPays : rules.pays)[kind] : 0;
}

const staked = (/** @type {Seat} */ s) => s.bets.reduce((sum, b) => sum + b.amount, 0);
/** One line per bet, however many taps it took. @param {Bet[]} bets @returns {Bet[]} */
function summed(bets) {
  const out = new Map();
  for (const { bet, amount } of bets) out.set(bet, (out.get(bet) ?? 0) + amount);
  return [...out].map(([bet, amount]) => ({ bet, amount }));
}

export class Roulette {
  /**
   * @param {{ id: string, players: Person[], now: number, random: (n: number) => number, times?: typeof TIMES, rules?: typeof RULES_OF_PLAY, brought?: Map<string, number> | null }} options
   * `brought`: a Token Night; what each player has, by id. Whoever comes later sits down with `bring`.
   * `random(n)` gives a whole number from 0 to n-1, each as likely.
   */
  constructor({ id, players, now, random, times = TIMES, brought = null, rules = brought ? TOKEN_RULES : RULES_OF_PLAY }) {
    this.id = id; this.random = random; this.times = times; this.rules = rules; this.brought = brought;
    /** @type {Map<string, Seat>} */ this.seats = new Map();
    /** @type {Phase} */ this.phase = "bets";
    /** @type {Paused} */ this.paused = null;
    this.round = 0;
    /** @type {number | null} */ this.number = null;
    /** @type {number[]} */ this.gold = [];
    /** @type {number[]} */ this.history = [];
    this.reported = false;
    // While paused, `end` and `doneEnd` hold the time that is left instead of a moment.
    this.end = 0; this.length = 0;
    /** @type {number | null} */ this.doneEnd = null;
    this.setPlayers(players, now);
    this.startRound(now);
    if (brought && !this.holders().length) this.phase = "finished";
  }

  // ─── Money ─────────────────────────────────────────────────────────────────
  /** What of the bets still counts: once paid they only show what the round was. @param {Seat} s */
  onTable(s) { return this.phase === "result" || this.phase === "finished" ? 0 : staked(s); }
  /** What a player really has: chips in hand and unpaid on the table, less what the house lent. @param {Seat} s */
  total(s) { return s.chips + this.onTable(s) - s.loan; }

  // ─── Time ──────────────────────────────────────────────────────────────────
  get deadline() { return this.doneEnd === null ? this.end : Math.min(this.end, this.doneEnd); }
  /** When the next step is due, or null while nothing moves by itself. */
  nextAt() { return this.paused || this.phase === "finished" ? null : this.deadline; }
  /** @param {number} now */
  msLeft(now) { return this.phase === "finished" ? 0 : Math.max(0, Math.round(this.paused ? this.deadline : this.deadline - now)); }
  /** @param {Paused} reason @param {number} now */
  setPaused(reason, now) {
    if (Boolean(reason) !== Boolean(this.paused)) {
      const shift = reason ? -now : now;
      this.end += shift; if (this.doneEnd !== null) this.doneEnd += shift;
    }
    this.paused = reason;
  }
  /** Goes on to the next phase when its time is up. Returns whether it did. @param {number} now */
  tick(now) {
    if (this.paused || this.phase === "finished" || now < this.deadline) return false;
    if (this.phase === "bets") this.close(now);
    else if (this.phase === "closed") this.enter("spin", now);
    else if (this.phase === "spin") this.settle(now);
    else if (this.round < this.rules.rounds && !(this.brought && !this.holders().length)) this.startRound(now);
    else { this.phase = "finished"; this.doneEnd = null; }
    return true;
  }
  /** @param {"bets" | "closed" | "spin" | "result"} phase @param {number} now */
  enter(phase, now) { this.phase = phase; this.length = this.times[phase]; this.end = now + this.length; this.doneEnd = null; }

  // ─── Rounds ────────────────────────────────────────────────────────────────
  chaos() {
    const { golden, lastSpin } = this.rules;
    if (lastSpin.on && this.round === lastSpin.round) return "lastspin";
    return golden.on && golden.rounds.includes(this.round) ? "golden" : null;
  }
  /** @param {number} now */
  startRound(now) {
    this.round++; this.number = null; this.gold = [];
    if (this.chaos() === "golden") while (this.gold.length < this.rules.golden.pockets) {
      const n = this.random(37);
      if (!this.gold.includes(n)) this.gold.push(n);
    }
    this.enter("bets", now);
    for (const s of this.seats.values()) Object.assign(s, { fromStart: false, bets: [], done: false, auto: 0, won: 0, mustStake: 0, taps: new Set() });
    for (const s of this.seats.values()) if (!s.playing && !s.gone) this.seat(s);
    for (const s of this.seats.values()) if (s.playing) { s.fromStart = true; this.ready(s); }
  }
  /** With tokens: who still has any, of those who are in the room. */
  holders() { return [...this.seats.values()].filter(s => s.playing && !s.gone && this.total(s) > 0); }
  /** A newcomer starts level with the last of those who are in the room. @param {Seat} seat */
  seat(seat) {
    if (this.brought) { // Tokens: with their own, once. Until the TV has said how many they wait.
      const own = this.brought.get(seat.id); if (own === undefined) return;
      this.brought.delete(seat.id); seat.chips = own; seat.playing = true;
      return;
    }
    const others = [...this.seats.values()].filter(s => s !== seat && s.playing && !s.gone);
    const last = others.sort((a, b) => this.total(a) - this.total(b))[0];
    seat.chips = last ? last.chips + this.onTable(last) : this.rules.startChips;
    seat.loan = last ? last.loan : 0;
    seat.playing = true;
  }
  /**
   * Tokens: somebody who came later sits down, at once while the bets are open and else in the next round. Returns whether they are new.
   * `from`: the seat they left and come back to under another number, with the bets that still lie there.
   * @param {string} id @param {number} chips @param {string} from @param {number} now
   */
  bring(id, chips, from, now) {
    const s = this.seats.get(id), old = this.seats.get(from);
    if (!this.brought || this.phase === "finished" || !s || s.gone || s.playing || this.brought.has(id)) return false;
    if (old?.gone && old.playing) {
      this.seats.delete(from); this.seats.set(id, Object.assign(old, { id, name: s.name, color: s.color, here: s.here, gone: false }));
    } else {
      this.brought.set(id, chips);
      if (this.phase === "bets") { this.seat(s); this.ready(s); }
    }
    this.hurry(now); return true;
  }
  /** The loan and the least to bet, as a player enters a betting phase. @param {Seat} s */
  ready(s) {
    if (s.gone) return;
    if (s.chips + this.onTable(s) === 0) { s.chips += this.rules.loan; s.loan += this.rules.loan; }
    s.mustStake = this.chaos() === "lastspin" ? Math.ceil((s.chips + this.onTable(s)) * this.rules.lastSpin.share) : 0;
  }
  /** No more bets. Only now is the number drawn. @param {number} now */
  close(now) {
    for (const s of this.seats.values()) {
      // Not for a phone that is away, nor for somebody who only just came in.
      if (!s.playing || !s.here || s.gone) continue;
      if (s.fromStart) {
        const want = s.mustStake || (s.bets.length ? 0 : this.rules.autoBet);
        const amount = Math.min(s.chips, want - staked(s));
        if (amount > 0) { s.chips -= amount; s.bets.push({ bet: "red", amount }); s.auto = amount; }
      }
    }
    this.number = this.random(37);
    this.enter("closed", now);
  }
  /** The ball lies still: pay. @param {number} now */
  settle(now) {
    const number = /** @type {number} */ (this.number);
    for (const s of this.seats.values()) {
      if (!s.bets.length) continue;
      s.won = s.bets.reduce((sum, b) => sum + payout(b, number, this.gold, this.rules), 0);
      s.chips += s.won; s.played = true;
      // "Same again" repeats what the player chose, not what the house put down.
      const own = s.auto ? s.bets.slice(0, -1) : s.bets;
      if (own.length) s.last = own.map(b => ({ ...b }));
    }
    this.history = [number, ...this.history].slice(0, this.rules.history);
    this.enter("result", now);
  }

  // ─── Players ───────────────────────────────────────────────────────────────
  /** Everybody in the room right now; `here` is false while a phone is away. Whoever is missing has left: their bets still count. @param {Person[]} people @param {number} now */
  setPlayers(people, now) {
    for (const s of this.seats.values()) if (!people.some(p => p.id === s.id)) { s.gone = true; s.here = false; }
    for (const { id, name, color, here } of people) {
      const known = this.seats.get(id);
      if (known) {
        const returned = known.gone;
        Object.assign(known, { name, color, here, gone: false });
        if (returned && this.phase === "bets") { if (!known.playing) this.seat(known); this.ready(known); }
        continue;
      }
      if (this.phase === "finished") continue;
      if (this.seats.size >= this.rules.maxPlayers) {
        const spare = [...this.seats.values()].find(s => s.gone && !s.bets.length && !(this.brought && s.chips));
        if (!spare) continue;
        this.seats.delete(spare.id);
      }
      /** @type {Seat} */
      const s = { id, name, color, here, gone: false, playing: false, fromStart: false, played: false, chips: 0, loan: 0, bets: [], last: [], done: false, auto: 0, won: 0, mustStake: 0, taps: new Set() };
      this.seats.set(id, s);
      // Round 0: startRound seats the first players. Later, while the table is open, they are in at once.
      if (this.round && this.phase === "bets") { this.seat(s); this.ready(s); }
    }
    this.hurry(now);
  }
  /** Everybody who can bet pressed Done: a few seconds are left. Somebody changing their mind gives the time back. @param {number} now */
  hurry(now) {
    if (this.phase !== "bets") return;
    const can = this.brought ? this.holders() : [...this.seats.values()].filter(s => s.playing && !s.gone), there = can.filter(s => s.here);
    // With tokens nobody waits for people who have none, nor for a table that everybody left.
    const empty = !there.length && !(this.brought && !can.length);
    if (empty || !there.every(s => s.done)) this.doneEnd = null;
    else this.doneEnd ??= (this.paused ? 0 : now) + this.times.done;
  }

  // ─── What a phone may ask for; each returns why not, or null ───────────────
  /** @param {string} id @param {number} round @param {number} now @returns {Seat | Refusal} */
  may(id, round, now) {
    this.tick(now);
    const s = this.seats.get(id);
    if (!s || s.gone) return "player";
    if (round !== this.round) return "round";
    if (this.phase !== "bets" || !s.playing) return "phase";
    return this.paused ? "paused" : s;
  }
  /** @param {string} id @param {{ round: number, bet: unknown, amount: unknown, tap: unknown }} ask @param {number} now @returns {Refusal | null} */
  bet(id, { round, bet, amount, tap }, now) {
    const s = this.may(id, round, now);
    if (typeof s === "string") return s;
    if (typeof bet !== "string" || !BETS.has(/** @type {BetId} */ (bet))) return "bet";
    if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 1) return "amount";
    if (typeof tap !== "number" || !Number.isSafeInteger(tap)) return "bad";
    if (s.taps.has(tap)) return "duplicate";
    if (amount > s.chips) return "chips";
    if (s.bets.length >= this.rules.maxBets) return "limit";
    s.taps.add(tap); s.chips -= amount; s.bets.push({ bet: /** @type {BetId} */ (bet), amount });
    s.done = false; this.hurry(now);
    return null;
  }
  /** Takes the latest bet back. @param {string} id @param {{ round: number, tap: unknown }} ask @param {number} now @returns {Refusal | null} */
  undo(id, { round, tap }, now) {
    const s = this.may(id, round, now);
    if (typeof s === "string") return s;
    if (typeof tap !== "number" || !Number.isSafeInteger(tap)) return "bad";
    if (s.taps.has(tap)) return "duplicate";
    const back = s.bets.pop();
    if (!back) return "nothing";
    s.taps.add(tap); s.chips += back.amount; s.done = false; this.hurry(now);
    return null;
  }
  /** The bets of the last round this player bet in, all of them or none. @param {string} id @param {{ round: number }} ask @param {number} now @returns {Refusal | null} */
  again(id, { round }, now) {
    const s = this.may(id, round, now);
    if (typeof s === "string") return s;
    if (s.bets.length) return "already";
    if (!s.last.length) return "nothing";
    const cost = s.last.reduce((sum, b) => sum + b.amount, 0);
    if (cost > s.chips) return "chips";
    s.chips -= cost; s.bets = s.last.map(b => ({ ...b })); s.done = false; this.hurry(now);
    return null;
  }
  /** @param {string} id @param {{ round: number }} ask @param {number} now @returns {Refusal | null} */
  done(id, { round }, now) {
    const s = this.may(id, round, now);
    if (typeof s === "string") return s;
    if (s.done) return "already";
    if (staked(s) < s.mustStake) return "half";
    s.done = true; this.hurry(now);
    return null;
  }

  // ─── Places and what each screen sees ──────────────────────────────────────
  /** Best first; equal totals share a place. @param {Seat[]} seats */
  ranked(seats) {
    const sorted = [...seats].sort((a, b) => this.total(b) - this.total(a));
    let place = 1;
    return sorted.map((seat, i) => { if (i && this.total(seat) !== this.total(sorted[i - 1])) place = i + 1; return { seat, place }; });
  }
  /** Those whose places count: at the end, whoever had chips on the table at least once. */
  standings() {
    return this.ranked([...this.seats.values()].filter(s => this.phase === "finished" && !this.brought ? s.played : s.playing));
  }
  /** The TV took the places for the score of the evening. */
  scored() { if (this.phase === "finished") this.reported = true; }
  /** @param {number} now */
  common(now) {
    return {
      gameId: this.id, tokens: this.brought !== null, phase: this.phase, round: this.round, rounds: this.rules.rounds,
      chaos: /** @type {import("./types.ts").Chaos} */ (this.chaos()), gold: [...this.gold],
      msLeft: this.msLeft(now), msTotal: this.phase === "finished" ? 0 : this.length, paused: this.paused,
      history: [...this.history],
    };
  }
  /** @param {number} now @returns {import("./types.ts").TvState} */
  tvState(now) {
    const list = this.standings(), places = new Map(list.map(r => [r.seat.id, r.place]));
    return {
      ...this.common(now), role: "tv", number: this.number,
      players: [...this.seats.values()].map(s => ({
        id: s.id, name: s.name, color: s.color, here: s.here, gone: s.gone, playing: s.playing,
        chips: s.chips, loan: s.loan, total: this.total(s), place: places.get(s.id) ?? null,
        bets: summed(s.bets), staked: staked(s), done: s.done, auto: s.auto, won: s.won,
      })),
      final: this.phase !== "finished" ? null : {
        places: list.map(r => ({ ids: [r.seat.id], place: r.place })),
        report: !this.brought && !this.reported && list.length >= 2,
      },
    };
  }
  /** Never the number before the ball lies still. @param {string} id @param {number} now @returns {import("./types.ts").PhoneState} */
  phoneState(id, now) {
    const list = this.standings(), s = this.seats.get(id), shown = this.phase === "result" || this.phase === "finished";
    return {
      ...this.common(now), role: "phone", number: shown ? this.number : null, of: list.length,
      me: !s ? null : {
        id: s.id, playing: s.playing, chips: s.chips, loan: s.loan, total: this.total(s),
        place: list.find(r => r.seat === s)?.place ?? null,
        bets: summed(s.bets), staked: staked(s), done: s.done, auto: s.auto, won: s.won, mustStake: s.mustStake,
        canUndo: s.bets.length > 0, canAgain: !s.bets.length && s.last.length > 0 && s.last.reduce((n, b) => n + b.amount, 0) <= s.chips,
      },
    };
  }
}
