// What the server and the two screens of roulette say to each other. Explained in docs/ROULETTE.md.

/** On numbers: "n" and the numbers from small to large, as in "n17", "n17-20", "n1-2-4-5". All of them are in ./table.js. */
export type BetId = "red" | "black" | "low" | "high" | "odd" | "even" | `dozen${1 | 2 | 3}` | `col${1 | 2 | 3}` | `n${number}` | `n${number}-${string}`;
export interface Bet { bet: BetId; amount: number }
export type Phase = "bets" | "closed" | "spin" | "result" | "finished";
export type Chaos = "golden" | "lastspin" | null;
/** Why the clock stands still. */
export type Paused = "tv" | "rules" | "menu" | "empty" | null;

interface CommonState {
  /** New for every game, also after "Restart game". */
  gameId: string;
  /** Played with the tokens of a Token Night: no loan, no bet by the house, and whoever has nothing watches. */
  tokens: boolean;
  phase: Phase;
  round: number;
  rounds: number;
  chaos: Chaos;
  /** The golden numbers of this round; empty in other rounds. */
  gold: number[];
  /** Time left in this phase when the message was sent, and the length of the phase. */
  msLeft: number;
  msTotal: number;
  paused: Paused;
  /** Winning numbers already shown, newest first. */
  history: number[];
}

export interface TvPlayer {
  id: string; name: string; color: string;
  /** False while the phone is away or gone. */
  here: boolean;
  /** Left the room. Bets and chips stay. */
  gone: boolean;
  /** False: came in after the table closed, and plays from the next round. */
  playing: boolean;
  /** Chips in hand (not on the table), what the house lent, and what the player really has: chips + unpaid bets - loan. */
  chips: number; loan: number; total: number;
  place: number | null;
  bets: Bet[]; staked: number; done: boolean;
  /** How much of `staked` the house put on Red. */
  auto: number;
  /** Chips that came back this round, from phase "result" on. */
  won: number;
}
export interface TvState extends CommonState {
  role: "tv";
  /** The winning number, from phase "closed" on. */
  number: number | null;
  players: TvPlayer[];
  /** `report`: give `places` to the score of the evening, then send roulette_scored. */
  final: { places: { ids: string[]; place: number }[]; report: boolean } | null;
}

export interface PhonePlayer {
  id: string; playing: boolean;
  chips: number; loan: number; total: number; place: number | null;
  bets: Bet[]; staked: number; done: boolean; auto: number; won: number;
  /** Last spin: the least to have on the table. 0 in other rounds. */
  mustStake: number;
  canUndo: boolean; canAgain: boolean;
}
export interface PhoneState extends CommonState {
  role: "phone";
  /** The winning number, only in "result" and "finished". */
  number: number | null;
  /** How many players `place` is among. */
  of: number;
  me: PhonePlayer | null;
}

export type Refusal = "bad" | "player" | "game" | "round" | "phase" | "paused" | "bet" | "amount" | "chips" | "limit" | "duplicate" | "nothing" | "already" | "half" | "rate";
export type Answer = { ok: true } | { ok: false; error: Refusal };

export interface RouletteClientEvents {
  roulette_bet: (payload: { roomCode: string; round: number; bet: BetId; amount: number; tap: number }, ack: (answer: Answer) => void) => void;
  roulette_undo: (payload: { roomCode: string; round: number; tap: number }, ack: (answer: Answer) => void) => void;
  roulette_again: (payload: { roomCode: string; round: number }, ack: (answer: Answer) => void) => void;
  roulette_done: (payload: { roomCode: string; round: number }, ack: (answer: Answer) => void) => void;
  roulette_sync: (payload: { roomCode: string }) => void;
  roulette_scored: (payload: { gameId: string }) => void;
}
export interface RouletteServerEvents {
  roulette_state: (payload: TvState | PhoneState) => void;
}
