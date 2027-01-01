// What the phone of roulette knows and does, without React or a socket, so it can be tested.
// A tap is shown at once and laid over the server's last state until the server has answered: docs/ROULETTE.md
import { RULES_OF_PLAY } from "./constants.js";
import { payout } from "./engine.js";
import { RED, spot } from "./table.js";
import type { Answer, Bet, BetId, PhonePlayer, PhoneState, Refusal } from "./types.ts";

export type Pick = number | "all";
export type Ask = { kind: "bet"; bet: BetId; amount: number } | { kind: "undo" } | { kind: "again" } | { kind: "done" };
type Tap = Ask & { id: number; at: number; round: number; counted: boolean };
type Trouble = Refusal | "offline" | "slow" | "lost" | "empty";
export interface Note { text: string; id: number }

/** An answer that takes longer than this: the connection hangs, so no more taps go into the pipe. */
export const SLOW_MS = 1500;
const NOTE_MS = 2600;
export const BUZZ = { tap: 10, no: [18, 40, 18], tick: 8, chaos: [30, 50, 30, 50, 60], won: [40, 60, 40, 60, 140], lost: 70 };

// ─── Words ───────────────────────────────────────────────────────────────────
const NAMES: Record<string, [string, string]> = {
  red: ["Red", ""], black: ["Black", ""], low: ["Low", "1–18"], high: ["High", "19–36"], odd: ["Odd", ""], even: ["Even", ""],
  dozen1: ["1–12", ""], dozen2: ["13–24", ""], dozen3: ["25–36", ""], col1: ["Column 1", ""], col2: ["Column 2", ""], col3: ["Column 3", ""],
};
/** The number of a bet on one number, else null. */
export const numberOf = (bet: BetId) => /^n\d+$/.test(bet) ? Number(bet.slice(1)) : null;
/** A chip between numbers is called by its numbers: "17 + 20", or "1–6" for six of them. */
function between(bet: BetId): [string, string] {
  const { numbers } = spot(bet);
  return numbers.length > 4 ? [`${numbers[0]}–${numbers[numbers.length - 1]}`, "six numbers"] : [numbers.join(" + "), ""];
}
export const betWords = (bet: BetId): [string, string] => NAMES[bet] ?? (numberOf(bet) === null ? between(bet) : ["Number", bet.slice(1)]);
export const betName = (bet: BetId) => betWords(bet).filter(Boolean).join(" ");
/** How many chips come back for each chip, on a normal and on a golden number. */
export const pays = (bet: BetId, golden = false) => (golden ? RULES_OF_PLAY.goldPays : RULES_OF_PLAY.pays)[spot(bet).kind];
export const colourOf = (n: number) => n === 0 ? "green" : RED.has(n) ? "red" : "black";

/** Short and friendly, or null where nothing needs saying. */
export function words(trouble: Trouble, me?: PhonePlayer | null): string | null {
  switch (trouble) {
    case "player": return "This phone lost its seat. Scan the code";
    case "round": return "Too late for that round";
    case "phase": return "Too late, no more bets";
    case "paused": return "Paused. One moment";
    case "chips": return "Not enough chips for that";
    case "empty": return "No chips left. Undo takes some back";
    case "limit": return "That's enough bets for one round";
    case "half": return `Bet at least ${me?.mustStake ?? 0} first`;
    case "rate": return "Easy! That was too fast";
    case "offline": return "No connection. That tap didn't count";
    case "slow": return "Slow connection. Wait a moment";
    case "lost": return "Slow connection. Check your bets";
    default: return null; // bad, game, bet, amount, duplicate, nothing, already
  }
}

// ─── Sums ────────────────────────────────────────────────────────────────────
/** The chip a tap puts down: the picked one, or the largest that can still be paid. */
export function chipFor(pick: Pick, chips: number): Pick {
  if (pick === "all" || pick <= chips) return pick;
  return RULES_OF_PLAY.chipSizes.filter(size => size <= chips).pop() ?? "all";
}
export const secondsOf = (ms: number) => Math.max(0, Math.ceil(ms / 1000));
const add = (bets: Bet[], bet: BetId, amount: number): Bet[] => {
  const next = bets.some(b => b.bet === bet) ? bets.map(b => b.bet === bet ? { bet, amount: b.amount + amount } : b) : [...bets, { bet, amount }];
  return next.filter(b => b.amount > 0);
};
const sum = (bets: Bet[]) => bets.reduce((n, b) => n + b.amount, 0);
export const onBet = (me: PhonePlayer, bet: BetId) => me.bets.find(b => b.bet === bet)?.amount ?? 0;

/** Won or lost, and what every bet brought back. */
export function outcome({ number, gold, me }: PhoneState) {
  if (number === null || !me) return null;
  return { net: me.won - me.staked, lines: me.bets.map(b => ({ ...b, back: payout(b, number, gold) })) };
}

/**
 * The player as this phone shows them: the server's word, with the taps it hasn't answered on top.
 * `log`: this phone's own bets of the round, one per tap, oldest first. `last`: the same of the round before.
 */
function laidOver(me: PhonePlayer, taps: Tap[], log: Bet[], last: Bet[]) {
  let { chips, staked, bets, done, canUndo, canAgain } = me, unsure = false;
  const stack = [...log];
  for (const tap of taps) {
    if (tap.kind === "done") { done = true; continue; }
    done = false;
    if (tap.kind === "bet") { bets = add(bets, tap.bet, tap.amount); chips -= tap.amount; stack.push(tap); }
    else if (tap.kind === "undo") {
      const top = stack.pop();
      if (top && bets.some(b => b.bet === top.bet && b.amount >= top.amount)) { bets = add(bets, top.bet, -top.amount); chips += top.amount; } else unsure = true;
    } else if (last.length && sum(last) <= chips) { for (const b of last) { bets = add(bets, b.bet, b.amount); stack.push(b); } chips -= sum(last); }
    else unsure = true;
    staked = sum(bets); canUndo = staked > 0; canAgain = false;
  }
  // After a reload this phone doesn't know its latest bet: then the server says what went back.
  if (unsure) canUndo = canAgain = false;
  return { ...me, chips, staked, bets, done, canUndo, canAgain };
}

// ─── The table ───────────────────────────────────────────────────────────────
export interface Look {
  /** The server's last state; `me` is the player with this phone's unanswered taps. */
  state: PhoneState | null; me: PhonePlayer | null;
  seconds: number;
  /** False from a lost connection until the server's next word. */
  online: boolean;
  note: Note | null;
  /** What a tap puts down now. */
  chip: Pick; amount: number;
  /** The house has just lent this player chips. */
  lent: boolean;
}
interface Deps {
  /** Sends one tap. Null: no answer in time. It may never be sent again. */
  send: (ask: Ask & { round: number; tap: number }) => Promise<Answer | null>;
  /** Asks for the state. */
  sync: () => void;
  buzz: (pattern: number | number[]) => void;
  now?: () => number;
}

const START: Look = { state: null, me: null, seconds: 0, online: true, note: null, chip: 10, amount: 10, lent: false };

export class PhoneTable {
  look: Look = START;
  private taps: Tap[] = []; private log: Bet[] = []; private last: Bet[] = [];
  private pick: Pick = 10; private before: Pick = 10;
  private deadline = 0; private lentIn = 0; private online = true; private note: Note | null = null;
  private counter = Date.now(); private listeners = new Set<() => void>();
  private clock?: ReturnType<typeof setTimeout>; private noteTimer?: ReturnType<typeof setTimeout>;
  private now: () => number;
  private deps: Deps;
  constructor(deps: Deps) { this.deps = deps; this.now = deps.now ?? (() => performance.now()); }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  snapshot = () => this.look;
  /** No more timers. */
  close() { clearTimeout(this.clock); clearTimeout(this.noteTimer); }

  // ─── From the server ───────────────────────────────────────────────────────
  receive(state: PhoneState) {
    const was = this.look.state, same = was?.gameId === state.gameId;
    if (!same) { this.taps = []; this.log = []; this.last = []; this.lentIn = 0; }
    // The server answers before it sends the state, so this state has everything that was counted, and nothing else.
    for (const tap of this.taps) if (tap.counted) this.settle(tap);
    this.taps = this.taps.filter(tap => !tap.counted);
    if (same && was.round !== state.round) {
      // "Same again" can only be shown at once if this phone saw every bet of that round.
      const own = was.me ? was.me.staked - was.me.auto : 0;
      if (own) this.last = sum(this.log) === own ? this.log : [];
      this.log = [];
    }
    if (same && was.me && state.me && was.me.playing && state.me.loan > was.me.loan) this.lentIn = state.round;
    this.online = true;
    this.deadline = this.now() + state.msLeft;
    const live = same && was.phase !== state.phase;
    if (live && state.phase === "result" && state.me?.staked) this.deps.buzz(state.me.won > state.me.staked ? BUZZ.won : BUZZ.lost);
    if ((!same || live) && state.phase === "bets" && state.chaos) this.deps.buzz(BUZZ.chaos);
    this.look = { ...this.look, state };
    this.tick();
  }
  /** Whatever was on its way may or may not have arrived: the next state tells, and nothing is sent again. */
  offline() { this.taps = []; this.log = []; this.online = false; this.changed(); }
  private settle(tap: Tap) {
    if (tap.kind === "bet") this.log.push({ bet: tap.bet, amount: tap.amount });
    else if (tap.kind === "undo") this.log.pop();
    else if (tap.kind === "again") this.log = [...this.last];
  }

  // ─── From the fingers ──────────────────────────────────────────────────────
  choose(pick: Pick) { this.before = this.pick === "all" ? this.before : this.pick; this.pick = pick; this.deps.buzz(BUZZ.tap); this.changed(); }
  bet(bet: BetId) {
    const { me, amount } = this.look;
    if (this.blocked() || !me) return;
    if (amount < 1) return this.say("empty");
    this.press({ kind: "bet", bet, amount });
    // One "All" at a time: the next tap isn't everything again by accident.
    if (this.pick === "all") { this.pick = this.before; this.changed(); }
  }
  undo() { if (this.look.me?.canUndo && !this.blocked()) this.press({ kind: "undo" }); }
  again() { if (this.look.me?.canAgain && !this.blocked()) this.press({ kind: "again" }); }
  done() {
    const { me } = this.look;
    if (!me || me.done || this.blocked()) return;
    if (me.staked < me.mustStake) return this.say("half");
    this.press({ kind: "done" });
  }
  /** Says why nothing can be pressed now. */
  private blocked() {
    const { state } = this.look, waiting = this.taps.find(tap => !tap.counted);
    const why: Trouble | null = !state ? "game" : !this.online ? "offline" : state.paused ? "paused" : state.phase !== "bets" || !state.me?.playing ? "phase"
      : waiting && this.now() - waiting.at > SLOW_MS ? "slow" : null;
    if (why) this.say(why);
    return why !== null;
  }
  private press(ask: Ask) {
    const { round, gameId } = this.look.state!, tap: Tap = { ...ask, id: ++this.counter, at: this.now(), round, counted: false };
    this.taps.push(tap); this.note = null;
    this.deps.buzz(BUZZ.tap);
    this.changed();
    void this.deps.send({ ...ask, round, tap: tap.id }).then(answer => {
      // Gone already: another game, or the connection was lost.
      if (!this.taps.includes(tap) || this.look.state?.gameId !== gameId) return;
      if (answer?.ok) { tap.counted = true; return; } // stays on top until the state that has it
      this.taps = this.taps.filter(t => t !== tap);
      if (!answer) { this.log = []; this.deps.sync(); }
      this.say(answer ? answer.error : "lost");
    });
  }

  // ─── For the screen ────────────────────────────────────────────────────────
  private say(trouble: Trouble) {
    const text = words(trouble, this.look.me);
    if (text) {
      this.deps.buzz(BUZZ.no);
      this.note = { text, id: ++this.counter };
      clearTimeout(this.noteTimer);
      this.noteTimer = setTimeout(() => { this.note = null; this.changed(); }, NOTE_MS);
    }
    this.changed();
  }
  /** Counts down by this phone's own clock, once a second. The next phase starts when the server says so. */
  private tick() {
    clearTimeout(this.clock);
    const { state } = this.look, was = this.look.seconds;
    this.changed();
    if (!state || state.paused || state.phase === "finished") return;
    const left = this.deadline - this.now(), { seconds, me } = this.look;
    if (seconds < was && seconds > 0 && seconds <= 3 && state.phase === "bets" && me?.playing && !me.done) this.deps.buzz(BUZZ.tick);
    if (left > 0) this.clock = setTimeout(() => this.tick(), left - (seconds - 1) * 1000 + 5);
  }
  private changed() {
    const { state } = this.look;
    const me = state?.me ? state.phase === "bets" ? laidOver(state.me, this.taps.filter(tap => tap.round === state.round), this.log, this.last) : state.me : null;
    const chip = chipFor(this.pick, me?.chips ?? 0);
    this.look = {
      state, me, online: this.online, note: this.note, chip, amount: chip === "all" ? me?.chips ?? 0 : chip,
      seconds: !state ? 0 : secondsOf(state.paused ? state.msLeft : this.deadline - this.now()),
      lent: Boolean(state) && this.lentIn === state!.round,
    };
    for (const listener of this.listeners) listener();
  }
}
