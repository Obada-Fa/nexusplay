// What a finger, a key or a phone's message means: one of the four directions, or nothing.
import type { Dir } from "./engine.ts";

/** How far a finger goes for one turn, in CSS pixels, and how much more along one way than across. */
export const SWIPE = { step: 22, clear: 1.25 };
export interface Drag { x: number; y: number; dir: Dir | null }
export const drag = (x: number, y: number): Drag => ({ x, y, dir: null });

/** The finger moved. Says where to turn at the moment it goes a new way, several times in one drag. */
export function move(d: Drag, x: number, y: number): Dir | null {
  const dx = x - d.x, dy = y - d.y, ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) < SWIPE.step) return null;
  if (Math.max(ax, ay) < Math.min(ax, ay) * SWIPE.clear) {
    // Slanting: wait for it to become clear, but don't drag the old corner along for ever.
    if (Math.max(ax, ay) > SWIPE.step * 2) { d.x = x; d.y = y; }
    return null;
  }
  d.x = x; d.y = y;
  const dir: Dir = ax > ay ? dx > 0 ? "right" : "left" : dy > 0 ? "down" : "up";
  if (dir === d.dir) return null;
  d.dir = dir;
  return dir;
}

// The phone sends a turn as the angle of the `steer` message, the screen's y pointing down.
export const ANGLE: Record<Dir, number> = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
/** Phone input is untrusted: exactly one of the four angles, or nothing. */
export function dirOf(angle: unknown): Dir | null {
  return (Object.keys(ANGLE) as Dir[]).find(d => ANGLE[d] === angle) ?? null;
}
export const KEYS: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
