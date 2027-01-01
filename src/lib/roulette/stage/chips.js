// What is written on the betting table and where everybody's chips lie. No three.js here: the 3D table, the flat one and the tests use it.
import { spot } from "../table.js";
import { colorOf } from "./spin.js";

/** What is written on every field: [bet, words, colour or nothing, size]. */
export const FIELDS = [
  ...Array.from({ length: 37 }, (_, n) => [`n${n}`, String(n), colorOf(n), n ? 72 : 96]),
  ...[1, 2, 3].map(c => [`col${c}`, "3×", "", 64]), ["dozen1", "1 – 12", "", 66], ["dozen2", "13 – 24", "", 66], ["dozen3", "25 – 36", "", 66],
  ["low", "1 – 18", "", 60], ["even", "EVEN", "", 60], ["red", "RED", "red", 60], ["black", "BLACK", "black", 60], ["odd", "ODD", "", 60], ["high", "19 – 36", "", 60],
];

/**
 * Where the chips lie, in cells of the table. On a number, a line or a corner everybody's chips make one pile exactly there, so it can't be
 * taken for another bet; on the large fields each player has a place of their own.
 * `below`: how many chips are already under these. `count`: how many chips to draw; one stands for 5, and a pile never becomes a tower.
 * @param {{ color: string, bets: { bet: string, amount: number }[] }[]} players
 */
export function piles(players) {
  const many = new Map(), seen = new Map(), high = new Map(), out = [];
  for (const p of players) for (const { bet } of p.bets) many.set(bet, (many.get(bet) ?? 0) + 1);
  for (const p of players) for (const { bet, amount } of p.bets) {
    const { x, y, w } = spot(bet), k = seen.get(bet) ?? 0, chips = Math.max(1, Math.ceil(amount / 5)); seen.set(bet, k + 1);
    if (w > 1) {
      // Two rows; on a dozen on both sides of its words, else from the middle outwards
      const row = w * 2, i = Math.floor(k / 2) % row, step = (i % 2 ? 1 : -1) * ((Math.floor(i / 2) + (w > 2 ? w / 2 : 0)) % w + .5);
      out.push({ x: x + step * .5, y: y + (k % 2 ? .25 : -.25), color: p.color, below: 0, count: Math.min(12, chips) });
      continue;
    }
    const below = high.get(bet) ?? 0, count = Math.min(chips, Math.max(2, Math.floor(14 / many.get(bet)))); high.set(bet, below + count);
    out.push({ x, y, color: p.color, below, count });
  }
  return out;
}
