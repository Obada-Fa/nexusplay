import type { Point, SnakeState } from "../../types/socket";

// How SlitherPlay is laid out on the shared screen. Lengths are units of a 1920 x 1080 picture; the engine's are `k` of them each.
/** Small things lie about the lawn, a few to every square of this size: the ground is seen to move when the picture does. */
export const TILE = 300;
/** Outline of the window onto the map, and everything beside it. */
export const FRAME = 12, EDGE = 60;
const LIST = 423, RIGHT = 43, TOP = 103, BELOW = 104;

/**
 * Half the thickness of a snake with its outline, in the engine's units: two snakes that touch are exactly as far apart
 * as the engine's crash (18), from the head to the tail.
 */
export const BODY = 9;
/** The lawn begins this far inside the engine's edge, so a head that touches the outline is a head that hits the edge (10). */
export const INSET = 1;

export interface Field { x: number; y: number; w: number; h: number }
/** The window onto the map stands on the right, the list on the left of it, one line of news below. */
export function field(w: number, h: number): Field {
  const left = EDGE + LIST + 30 + FRAME, right = w - RIGHT - FRAME, top = TOP + FRAME, bottom = h - BELOW - FRAME;
  return { x: left, y: top, w: right - left, h: bottom - top };
}
/** The list: each row's height, the size of its letters, and the last pixel of a name. */
export const list = (players: number) => ({ row: players > 6 ? 84 : 92, size: players > 4 ? 48 : 60, width: LIST });

/** Where the picture is: the point of the map in its middle, and how many units of the screen one unit of the map is. */
export interface Cam { x: number; y: number; k: number }
/** Never nearer than this; map units around the outermost heads; and how much of the earth beyond the map's edge may show. */
export const NEAR = 1, ROOM = 320, BEYOND = 80;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** The whole map in the window. */
export const far = (f: Field, map: { width: number; height: number }) => Math.min(f.w / map.width, f.h / map.height);
/** Where the picture wants to be: every head in it with room around, as near as that allows. Nobody there: the whole map. */
export function aim(f: Field, map: { width: number; height: number }, heads: Point[]): Cam {
  const whole = far(f, map);
  if (!heads.length) return { x: map.width / 2, y: map.height / 2, k: whole };
  const xs = heads.map(p => p.x), ys = heads.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = clamp(Math.min(f.w / (x1 - x0 + 2 * ROOM), f.h / (y1 - y0 + 2 * ROOM)), whole, NEAR), hw = f.w / 2 / k, hh = f.h / 2 / k;
  // It stops at the map's edge, and a map smaller than the window stands in its middle.
  const hold = (v: number, half: number, size: number) => 2 * half >= size + 2 * BEYOND ? size / 2 : clamp(v, half - BEYOND, size - half + BEYOND);
  return { x: hold((x0 + x1) / 2, hw, map.width), y: hold((y0 + y1) / 2, hh, map.height), k };
}
/** One step of the picture towards where it wants to be. It goes back faster than it comes nearer: nobody may leave it. */
export function follow(now: Cam, to: Cam, dt: number): Cam {
  const move = 1 - Math.exp(-dt * 3.2), zoom = 1 - Math.exp(-dt * (to.k < now.k ? 3.2 : 1.6));
  return { x: now.x + (to.x - now.x) * move, y: now.y + (to.y - now.y) * move, k: now.k * (to.k / now.k) ** zoom };
}

/** Up to four players have their names on the lawn all the time. With more, only while a snake is new, or names would cover the game. */
export const named = (players: number, s: Pick<SnakeState, "shield">) => players < 5 || s.shield > 0;

/** Whether a name stands under its head (true) or above it: on the side the body isn't, and inside the lawn. `now`: where it stands, so it doesn't jump to and fro. */
export function below(now: boolean, angle: number, y: number, room: number, h: number) {
  const way = Math.sin(angle), wants = way > 0.35 ? true : way < -0.35 ? false : now;
  return y < room ? true : y > h - room ? false : wants;
}
