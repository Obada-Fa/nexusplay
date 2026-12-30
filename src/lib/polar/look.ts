import { free, type Label } from "../worms/look.ts";
import type { Bear } from "./engine";

// How PolarBash is laid out on the shared screen. Lengths are units of a 1920 x 1080 picture; the engine's are `k` of them each.
export const ICE = "#e3f5fa", SIDE = "#b5e0ee", THIN = "#a5cfe0";
/** Numbers on the ice: large, and pale enough for bears on top of them. */
export const COUNT = "#b2dcea";
/** The camera looks down at an angle: what is as deep as wide is drawn this much as high. */
export const PITCH = 0.6;
/** How thick the ice is, and half as long as the floe, both in the engine's units. */
export const THICK = 34, HALF_ICE = 300;
export const EDGE = 60;
/** From the back edge up to the name over a bear that stands there; under the floe one line of news and the row of names. */
const HEAD = 65, NAME = 66, BELOW = 196, BESIDE = 400;

export interface Floe { x: number; y: number; k: number }
/** The floe's middle, as large as the names above it, the rows below it and the water at its sides allow. */
export function floe(w: number, h: number): Floe {
  const back = HALF_ICE * PITCH + HEAD, all = back + HALF_ICE * PITCH + THICK, k = Math.min((h - NAME - BELOW) / all, (w - 2 * BESIDE) / (2 * HALF_ICE));
  return { x: w / 2, y: NAME + back * k + (h - NAME - BELOW - all * k) / 2, k };
}

export interface Place { x: number; y: number }
/** Whoever fell in swims beside the ice until the round is over: on the side they fell in, two on each at most. The first one to fall has the place above. */
export function swimmers(bears: Pick<Bear, "slot" | "x" | "fallT" | "alive">[], w: number, h: number): Map<number, Place> {
  const out = new Map<number, Place>(), used = { left: 0, right: 0 };
  for (const b of bears.filter(b => !b.alive).sort((a, b) => b.fallT - a.fallT || a.slot - b.slot)) {
    let side: "left" | "right" = b.x < 0 ? "left" : "right"; if (used[side] > 1) side = side === "left" ? "right" : "left";
    out.set(b.slot, { x: side === "left" ? BESIDE / 2 + 6 : w - BESIDE / 2 - 6, y: h / 2 + (used[side]++ ? 270 : -30) });
  }
  return out;
}
/** Sinking, and then coming up again beside the ice, in seconds after the fall. */
export const SINK = 0.95, RISE = 1.35;

/** Where each name may stand: over its bear, or right above another name. Null: it would cover another name or somebody else's bear (`others`). The first one has the first choice. */
export function roomFor(marks: Label[], others: Label[][]): (Label | null)[] {
  const taken: Label[] = [];
  return marks.map((l, i) => {
    const hit = taken.find(t => !free(l, [t])), at = hit ? { ...l, y: hit.y - (hit.h + l.h) / 2 - 5 } : l;
    if (!free(at, taken) || !free(at, others[i])) return null;
    taken.push(at); return at;
  });
}

/** The set-up and the results stand in the middle of the picture, 1080 units high (components/polar-tv.module.css has the same numbers). */
export const SEATS = { left: 60, wide: 350, gap: 24, floor: 716, k: 2.2 }, CHAMPION = { x: 1632, floor: 600, k: 4 };
export const seat = (i: number) => SEATS.left + SEATS.wide / 2 + i * (SEATS.wide + SEATS.gap);

/** The engine shouts and adds computers' names; the console says it in fewer words. */
export const news = (text: string) => text.startsWith("SUDDEN DEATH") ? "The ice is melting!" : text.replace(" into the sea!", " in").replace(" fell in!", " fell in").replace("a power fish!", "a fish: stronger pushes");
