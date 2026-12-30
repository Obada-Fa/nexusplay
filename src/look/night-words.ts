import { NIGHT } from "../lib/night.ts";
import { ordinal } from "../lib/format.ts";
import type { NightChange } from "@/types/socket";

/** The words of a Token Night that both screens use, or that have a rule in them. */
export const signed = (n: number) => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0";
export const tokens = (n: number) => `${n} ${n === 1 ? "token" : "tokens"}`;
export const bets = { won: "bet won", lost: "bet lost", back: "bet back" };
/** What a bet can do to your tokens. */
export const stakes = (own: number, pays: number) => `Right: ${signed((NIGHT.free + own) * pays - own)}. Wrong: ${own ? signed(-own) : "you lose nothing"}.`;
/** What somebody has chosen to take to the roulette table. */
export const taking = (chips: number) => chips ? `Take ${tokens(chips)} to the table` : "Just watch";
/** One line for each thing that changed, for the person it is about. `table`: the game was roulette. */
export function story(change: NightChange | null, me: string, table = false): string[] {
  if (table && !change) return ["You brought no tokens to the table."];
  if (change?.chips) return [`You took ${tokens(change.chips.in)} to the table and left with ${change.chips.out}.`];
  if (!change || (!change.place && !change.bet)) return ["You sat this one out, without a bet."];
  const { earned, place, bet } = change, lines: string[] = [];
  if (place) lines.push(`${ordinal(place)} place: ${earned ? signed(earned) : "no tokens"}.`);
  if (bet) {
    const on = `Your bet on ${bet.name === me ? "yourself" : bet.name}`;
    lines.push(bet.outcome === "back" ? `${on} doesn't count. You keep your tokens.` : `${on} was ${bet.outcome === "won" ? "right" : "wrong"}: ${bet.net ? signed(bet.net) : "it was a free one"}.`);
  }
  return lines;
}
