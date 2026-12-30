// Every number of roulette the owner may want to change. Plain JavaScript: server.js uses this too.

export const ROULETTE_NAME = "SpinRoyale";

/** Milliseconds. `done`: what is left of the betting once everybody pressed Done. */
export const TIMES = { bets: 35000, done: 3000, closed: 2000, spin: 9000, result: 5000 };

export const RULES_OF_PLAY = {
  rounds: 8,
  startChips: 100,
  /** Lent by the house to whoever has no chips when a round starts; taken off at the end. */
  loan: 50,
  /** Put on Red for somebody who is there and bet nothing. */
  autoBet: 5,
  /** The chips to pick on the phone; "all" is the fourth. */
  chipSizes: [5, 10, 25],
  /** What comes back in total for each chip, on a normal and on a golden winning number. */
  /** `even`: red, black, low, high, odd, even. `dozen`: also a column. `two` to `six`: one bet on that many numbers. */
  pays: { even: 2, dozen: 3, number: 36, two: 18, three: 12, four: 9, six: 6 },
  goldPays: { even: 3, dozen: 4, number: 72, two: 36, three: 24, four: 18, six: 12 },
  /** Golden pockets: in these rounds `pockets` numbers turn gold. */
  golden: { on: true, rounds: [3, 6], pockets: 3 },
  /** Last spin: in this round everybody bets at least this share of their chips (rounded up). */
  lastSpin: { on: true, round: 8, share: 0.5 },
  /** How many of the last winning numbers are shown. */
  history: 5,
  /** Guards: bets a player can have on the table, and players one game remembers. */
  maxBets: 100,
  maxPlayers: 32,
  /** Most tokens somebody can bring to the table in a Token Night. */
  maxChips: 50000,
};
/** With the tokens of a Token Night the house gives nothing and takes nothing by itself: what you bring is what you have. */
export const TOKEN_RULES = { ...RULES_OF_PLAY, loan: 0, autoBet: 0, lastSpin: { ...RULES_OF_PLAY.lastSpin, on: false } };
