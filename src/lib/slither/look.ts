import type { SnakeState } from "../../types/socket";

// How SlitherPlay is laid out on the shared screen. Lengths are units of a 1920 x 1080 picture; the engine's are `k` of them each.
export const LAWN = "#dcedb9";
/** The count before the start: large, and pale enough for names and snakes on top of it. */
export const COUNT = "#a8c574";
/** Outline of the lawn, and everything beside it. */
export const FRAME = 12, EDGE = 60;
const LIST = 423, RIGHT = 43, TOP = 103, BELOW = 104;

/**
 * Half the thickness of a snake with its outline, in the engine's units: two snakes that touch are exactly as far apart
 * as the engine's crash (18), from the head to the tail.
 */
export const BODY = 9;
/** The lawn begins this far inside the engine's edge, so a head that touches the outline is a head that hits the edge (10). */
export const INSET = 1;

export interface Field { x: number; y: number; w: number; h: number; k: number }
/** The lawn stands on the right, the list on the left of it, one line of news below. */
export function field(w: number, h: number, game: { width: number; height: number }): Field {
  const left = EDGE + LIST + 30 + FRAME, right = w - RIGHT - FRAME, top = TOP + FRAME, bottom = h - BELOW - FRAME;
  const k = Math.min((right - left) / game.width, (bottom - top) / game.height), fw = game.width * k, fh = game.height * k;
  return { x: left + (right - left - fw) / 2, y: top + (bottom - top - fh) / 2, w: fw, h: fh, k };
}
/** The list: each row's height, the size of its letters, and the last pixel of a name. */
export const list = (players: number) => ({ row: players > 6 ? 84 : 92, size: players > 4 ? 48 : 60, width: LIST });

/** Up to four players have their names on the lawn all the time. With more, only while a snake is new, or names would cover the game. */
export const named = (players: number, s: Pick<SnakeState, "shield">) => players < 5 || s.shield > 0;

/** Whether a name stands under its head (true) or above it: on the side the body isn't, and inside the lawn. `now`: where it stands, so it doesn't jump to and fro. */
export function below(now: boolean, angle: number, y: number, room: number, h: number) {
  const way = Math.sin(angle), wants = way > 0.35 ? true : way < -0.35 ? false : now;
  return y < room ? true : y > h - room ? false : wants;
}
