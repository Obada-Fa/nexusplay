// The betting table: every bet there is, the numbers it covers and where it lies. One table for the server, the TV and the phones.
// Plain JavaScript, no clock, no screen. Places are in cells of the table lying down, 14 wide and 5 high:
// 0 on the left, 1 to 36 in twelve columns of three (3 on top), the three columns' fields on the right, dozens below, then the simple bets.

/** @typedef {import("./types.ts").BetId} BetId */
/** @typedef {"even" | "dozen" | "number" | "two" | "three" | "four" | "six"} Kind What a bet pays; the amounts are in constants.js. */
/** @typedef {{ kind: Kind, numbers: number[], x: number, y: number, w: number, h: number }} Spot `x`, `y`: the middle. `w`, `h`: the size of its field; 0 for a chip on a line or a corner. */

export const WIDE = 14, HIGH = 5;
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

const all = Array.from({ length: 36 }, (_, i) => i + 1);
/** @type {Map<BetId, Spot>} */
const spots = new Map();
/** The id of a bet on numbers is those numbers from small to large: "n17", "n17-20", "n1-2-4-5". */
const inside = (/** @type {Kind} */ kind, /** @type {number[]} */ numbers, /** @type {number} */ x, /** @type {number} */ y, size = 0) =>
  spots.set(/** @type {BetId} */ (`n${numbers.join("-")}`), { kind, numbers, x, y, w: size, h: size });
const field = (/** @type {BetId} */ id, /** @type {Kind} */ kind, /** @type {(n: number) => boolean} */ has, /** @type {number} */ x, /** @type {number} */ y, w = 1) =>
  spots.set(id, { kind, numbers: all.filter(has), x, y, w, h: 1 });

field("red", "even", n => RED.has(n), 6, 4.5, 2);
field("black", "even", n => !RED.has(n), 8, 4.5, 2);
field("low", "even", n => n <= 18, 2, 4.5, 2);
field("high", "even", n => n > 18, 12, 4.5, 2);
field("even", "even", n => n % 2 === 0, 4, 4.5, 2);
field("odd", "even", n => n % 2 === 1, 10, 4.5, 2);
for (const d of /** @type {const} */ ([1, 2, 3])) {
  field(`dozen${d}`, "dozen", n => Math.ceil(n / 12) === d, 4 * d - 1, 3.5, 4);
  field(`col${d}`, "dozen", n => (n - d) % 3 === 0, 13.5, 3.5 - d);
}
spots.set("n0", { kind: "number", numbers: [0], x: .5, y: 1.5, w: 1, h: 3 });
for (const n of all) inside("number", [n], 1.5 + Math.floor((n - 1) / 3), 2.5 - (n - 1) % 3, 1);
for (let s = 0; s < 12; s++) {
  // `a` is the lowest of three numbers in a row; `x` the line on their left. Three and six numbers lie on the outer line, next to the dozens.
  const a = 3 * s + 1, x = s + 1;
  inside("two", [a, a + 1], x + .5, 2); inside("two", [a + 1, a + 2], x + .5, 1);
  inside("three", [a, a + 1, a + 2], x + .5, 3);
  if (s === 11) break;
  for (let i = 0; i < 3; i++) inside("two", [a + i, a + i + 3], x + 1, 2.5 - i);
  for (let i = 0; i < 2; i++) inside("four", [a + i, a + i + 1, a + i + 3, a + i + 4], x + 1, 2 - i);
  inside("six", [a, a + 1, a + 2, a + 3, a + 4, a + 5], x + 1, 3);
}
for (let i = 0; i < 3; i++) inside("two", [0, i + 1], 1, 2.5 - i);
inside("three", [0, 1, 2], 1, 2); inside("three", [0, 2, 3], 1, 1); inside("four", [0, 1, 2, 3], 1, 3);

/** Every bet there is. Anything else is refused. @type {ReadonlyMap<BetId, Readonly<Spot>>} */
export const SPOTS = spots;
/** @param {BetId} bet @returns {Readonly<Spot>} */
export function spot(bet) {
  const found = spots.get(bet);
  if (!found) throw new Error(`No such bet: ${bet}`);
  return found;
}

const byPlace = new Map([...spots].filter(([, s]) => !s.w).map(([bet, s]) => [`${s.x}:${s.y}`, bet]));
/**
 * The bet at a point of the table, or null beside it. `nearX`, `nearY`: how close to a line, in cells, still means the line.
 * @param {number} x @param {number} y @returns {BetId | null}
 */
export function betAt(x, y, nearX = .25, nearY = nearX) {
  if (!(x >= 0 && x < WIDE && y >= 0 && y < HIGH)) return null;
  const lineX = Math.round(x), lineY = Math.round(y), onX = Math.abs(x - lineX) <= nearX, onY = Math.abs(y - lineY) <= nearY;
  // Lines and corners around the numbers; their places are in the list, so a line that means nothing falls through to its field.
  const col = Math.floor(x) + .5, row = Math.floor(y) + .5;
  const line = (onX && onY && byPlace.get(`${lineX}:${lineY}`)) || (onX && byPlace.get(`${lineX}:${row}`)) || (onY && byPlace.get(`${col}:${lineY}`));
  if (line) return line;
  for (const [bet, s] of spots) if (s.w && Math.abs(x - s.x) <= s.w / 2 && Math.abs(y - s.y) <= s.h / 2) return bet;
  return null;
}
