import type { Point, SnakeState } from "../../types/socket";

// How SlitherPlay is laid out on the shared screen. Lengths are units of a 1920 x 1080 picture; the engine's are `k` of them each.
/**
 * Half the thickness of a new snake, in the engine's units (THIN there; a longer one is `girth` times as thick): two snakes that
 * touch are exactly as far apart as the engine's crash, from the head to the tail.
 */
export const BODY = 9;
/** The map begins this far inside the engine's edge, so a head that touches the outline is a head that hits the edge (10). */
export const INSET = 1;

export interface Field { x: number; y: number; w: number; h: number }
/** The map has the whole screen. Time, points, news and the small map lie on top of it, straight on the black. */
export const field = (w: number, h: number): Field => ({ x: 0, y: 0, w, h });

/** The line along the top: the time at the left edge, then everybody's colour and points, best first. The room code has the right end of it. */
export const LINE = { edge: 50, time: 78, points: 48, dot: 15, from: 296, right: 420, base: 84, row: 58 };
/** Where each player's points stand. `wide`: the widest number. One line if they fit, otherwise two. */
export function chips(players: number, wide: number, w: number): { x: number; y: number }[] {
  const each = 2 * LINE.dot + 12 + wide + 38, room = w - LINE.from - LINE.right, one = Math.max(1, Math.floor((room + 38) / each)), line = players <= one ? players : Math.ceil(players / 2);
  return Array.from({ length: players }, (_, i) => ({ x: LINE.from + (i % line) * each, y: LINE.base - (players > one ? 26 : 8) + Math.floor(i / line) * LINE.row }));
}

/** Where the picture is: the point of the map in its middle, and how many units of the screen one unit of the map is. */
export interface Cam { x: number; y: number; k: number }
/** Never nearer than this; map units around the outermost heads; and how much of what is beyond the map's edge may show. */
export const NEAR = 1.65, ROOM = 215, BEYOND = 90;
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

/** Up to four players have their names on the map all the time. With more, only while a snake is new, or names would cover the game. */
export const named = (players: number, s: Pick<SnakeState, "shield">) => players < 5 || s.shield > 0;

/** Whether a name stands under its head (true) or above it: on the side the body isn't, and inside the picture. `now`: where it stands, so it doesn't jump to and fro. */
export function below(now: boolean, angle: number, y: number, room: number, h: number) {
  const way = Math.sin(angle), wants = way > 0.35 ? true : way < -0.35 ? false : now;
  return y < room ? true : y > h - room ? false : wants;
}
