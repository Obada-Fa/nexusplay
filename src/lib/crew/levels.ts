import type { Alien, Cannon, Crate, Mover, Pad, Rect } from "./engine.ts";

/**
 * The rooms. Each is made for the number of friends who play, 2 to 8. Floors have their top at y = 0; one jump is 2.35 high
 * and about 4.4 wide, a friend to stand on adds 1.3. `tests/crew-rooms.test.mjs` plays every room with 2, 3, 4 and 8.
 */
export interface Level {
  solids: Rect[]; key: [number, number]; door: [number, number]; spawn: [number, number]; flags?: [number, number][]; /** Lower than this and you fell. */ bottom: number;
  /** What the picture shows at most: left, right, lower and upper edge. */ view: [number, number, number, number];
  pads?: (Pick<Pad, "id" | "x" | "y"> & Partial<Pad>)[]; movers?: (Rect & Pick<Mover, "id" | "kind" | "to"> & Partial<Mover>)[]; crates?: (Rect & Pick<Crate, "id" | "need">)[]; spikes?: Rect[];
  rope?: boolean; dark?: boolean; sizes?: boolean; /** Whoever falls goes back alone. */ alone?: boolean; mode?: "together" | "float";
  alien?: Omit<Alien, "mood" | "t">; cannon?: Pick<Cannon, "x" | "y" | "low" | "high" | "power">;
}
export interface Room { title: string; hint: string; make: (n: number) => Level }

const DEEP = 9;
/** A floor from x1 to x2 that goes down out of the picture. */
const deck = (x1: number, x2: number, top = 0): Rect => ({ x: x1, y: -DEEP, w: x2 - x1, h: DEEP + top });
const block = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
/** Both ends of a room: nobody walks out of it. */
const ends = (left: number, right: number): Rect[] => [block(left - 1, -DEEP, 1, DEEP + 22), block(right, -DEEP, 1, DEEP + 22)];

export const LEVELS: Room[] = [
  {
    title: "Stand on me", hint: "Too high? Stand on a friend's helmet, or throw somebody up.",
    make: n => {
      const high = n > 2 ? 4.6 : 3.3;
      return {
        solids: [...ends(0, 33), deck(0, 33), ...(n > 2 ? [block(10.2, 0, 1.6, 0.6)] : []), block(13.6, high - 0.7, 4.2, 0.7)],
        key: [15.7, high + 0.1], door: [30.5, 0], spawn: [3.5, 0], bottom: -6, view: [0, 33, -3, 11],
        pads: [{ id: "a", x: 26, y: 0, latch: true }],
        movers: [{ id: "wall", kind: "gate", x: 22, y: 0, w: 1.3, h: 3.3, to: { x: 22, y: -3.5 }, pads: ["a"] }],
      };
    },
  },
  {
    title: "Tied together", hint: "You share one rope. Jump together. Hold Pull to bring a friend up.",
    make: n => {
      const more = Math.max(0, n - 4) * 0.9, a = 17.6 + more, b = a + 3, c = b + 7.8 + more, d = c + 3; // everybody fits on the island
      return {
        solids: [...ends(0, d + 9.6 + more), deck(0, 9.5), deck(12.4, a), deck(b, c), deck(d, d + 9.6 + more)],
        key: [c + 1.5, -3.2], door: [d + 6.6 + more, 0], spawn: [4, 0], flags: [[b + 3.4, 0]], bottom: -8, view: [0, d + 9.6 + more, -8, 9], rope: true,
      };
    },
  },
  {
    title: "Heave!", hint: "Heavy crates only move when enough of you push the same way.",
    make: n => {
      const need = n < 4 ? n : Math.ceil(n * 0.75);
      return {
        solids: [...ends(0, 46), deck(0, 33.2), block(20, 0, 3, 4.1), block(28.5, 2.1, 4.7, 7), { x: 33.2, y: -DEEP, w: 2.3, h: DEEP - 2 }, deck(35.5, 46)],
        crates: [{ id: "a", x: 10.5, y: 0, w: 2, h: 2, need }, { id: "b", x: 29, y: 0, w: 2, h: 2, need: Math.min(need, 4) }],
        key: [39, 1.2], door: [43, 0], spawn: [4, 0], flags: [[25.6, 0]], bottom: -7, view: [0, 46, -3.5, 11],
      };
    },
  },
  {
    title: "Somebody has to stay", hint: "A red button only works while somebody stands on it. Don't let go!",
    make: n => ({
      solids: [...ends(-5, 50), deck(-5, 12), deck(18.4, 50), block(28.6, 4.4, 4, 0.6)],
      pads: [{ id: "a", x: 8, y: 0 }, { id: "b", x: 20.6, y: 0 }, { id: "c", x: 23, y: 0 }, { id: "d", x: 34, y: 0 }, ...(n > 2 ? [{ id: "e", x: 36.6, y: 0 }] : []), { id: "f", x: 43, y: 0, latch: true }],
      movers: [
        { id: "bridge", kind: "bridge", x: 5.5, y: -0.55, w: 6.4, h: 0.5, to: { x: 12, y: -0.5 }, pads: ["a", "b"], out: 9, back: 3.4 },
        { id: "lift", kind: "lift", x: 25.8, y: -0.3, w: 2.6, h: 0.3, to: { x: 25.8, y: 4.7 }, pads: ["c"], out: 2.6, back: 2.2 },
        { id: "gate", kind: "gate", x: 40, y: 0, w: 1.2, h: 9, to: { x: 40, y: 3.2 }, pads: n > 2 ? ["d", "e"] : ["d"], all: true, also: "f", out: 5, back: 4 },
      ],
      key: [30.8, 5.1], door: [47, 0], spawn: [0, 0], flags: [[33, 0]], bottom: -6, view: [-5, 50, -3.5, 11],
    }),
  },
  {
    title: "Don't wake it", hint: "When its eyes open, stand still. Completely still.",
    make: n => ({
      solids: [...ends(0, 42), deck(0, 13), deck(15.4, 42), block(21.5, 0, 2.2, 1.5), ...(n > 2 ? [block(29.3, 0, 1.5, 0.6)] : []), block(32.4, (n > 2 ? 4.4 : 3.3) - 0.7, 3.4, 0.7)],
      key: [34.1, n > 2 ? 4.5 : 3.4], door: [39.2, 0], spawn: [4, 0], flags: [[18.5, 0]], bottom: -6, view: [0, 42, -3.5, 11],
      alien: { x: 24.6, y: 0, w: 4.4, h: 3.4, from: 8, to: 37 },
    }),
  },
  {
    title: "One astronaut", hint: "You all steer the same one. Every flag mixes the buttons!",
    make: () => ({
      solids: [...ends(0, 52), deck(0, 9), deck(11.6, 15), block(17, -DEEP, 2.4, DEEP + 1.4), block(21.4, -DEEP, 2.4, DEEP + 2.8), deck(26, 34), deck(42, 52), block(45, 0, 1.6, 1.6)],
      spikes: [block(30, 0, 1.2, 0.45)],
      movers: [{ id: "ferry", kind: "lift", x: 34.4, y: -0.3, w: 2.8, h: 0.3, to: { x: 38.8, y: -0.3 }, cycle: true, out: 2, back: 2 }],
      key: [22.6, 4.2], door: [49.5, 0], spawn: [4, 0], flags: [[13.3, 0], [27.6, 0], [43.4, 0]], bottom: -6, view: [0, 52, -3.5, 11], mode: "together",
    }),
  },
  {
    title: "No gravity", hint: "Left and right turn you, Jump kicks. Kick off a wall or a friend to go faster.",
    make: n => ({
      solids: [block(0, 0, 36, 1), block(0, 15, 36, 1), block(-1, 0, 1, 16), block(36, 0, 1, 16), block(11, 1, 1.2, 4.2), block(11, 10.8, 1.2, 4.2), block(24, 1, 1.2, 4.6), block(24, 10.4, 1.2, 4.6), block(16.5, 6.6, 2.8, 2.8)],
      pads: [{ id: "a", x: 15.9, y: 12, w: 4, h: 3, zone: true }, { id: "b", x: 15.9, y: 1, w: 4, h: 3, zone: true }, ...(n > 3 ? [{ id: "c", x: 12.3, y: 6.5, w: 2.6, h: 3, zone: true }] : [])],
      movers: [{ id: "gate", kind: "gate", x: 24.1, y: 5.6, w: 1, h: 4.8, to: { x: 24.1, y: 10.6 }, pads: n > 3 ? ["a", "b", "c"] : ["a", "b"], all: true, stays: true, out: 5 }],
      key: [29, 12.4], door: [33, 1], spawn: [5, 6.5], bottom: -4, view: [0, 36, 0, 16], mode: "float",
    }),
  },
  {
    title: "Lights out", hint: "Only one of you has the lamp. Stay close, and pass it on.",
    make: () => ({
      solids: [...ends(0, 52), deck(0, 9), deck(11.4, 17), block(19.2, -DEEP, 2.2, DEEP + 1.3), deck(23.8, 52), block(44, 0, 1.2, 1.7)],
      spikes: [block(13.6, 0, 0.9, 0.45), block(31.8, 0, 1.3, 0.45)],
      pads: [{ id: "a", x: 38.6, y: 0, latch: true }],
      movers: [{ id: "wall", kind: "gate", x: 35.8, y: 0, w: 1.3, h: 3.3, to: { x: 35.8, y: -3.5 }, pads: ["a"] }],
      key: [20.3, 3.5], door: [49, 0], spawn: [4, 0], flags: [[26, 0]], bottom: -6, view: [0, 52, -3.5, 10], dark: true,
    }),
  },
  {
    title: "Big and small", hint: "The giant is strong, the tiny one fits anywhere. Yellow buttons swap you.",
    make: n => ({
      solids: [...ends(0, 54), deck(0, 54), block(27.6, 0, 2, 4)],
      pads: [{ id: "a", x: 18.8, y: 0, latch: true }, { id: "s", x: 32.2, y: 0, act: "swap", latch: true }, { id: "b", x: 44, y: 0, latch: true }],
      movers: [
        { id: "way1", kind: "gate", x: 12, y: 0.95, w: 5, h: 6.5, to: { x: 12, y: 4.4 }, pads: ["a"], out: 2.5 },
        { id: "way2", kind: "gate", x: 38, y: 0.95, w: 4.5, h: 6.5, to: { x: 38, y: 4.4 }, pads: ["b"], out: 2.5 },
      ],
      crates: [{ id: "c", x: 21.5, y: 0, w: 2, h: 2, need: n === 2 ? 3 : n + 1 }],
      key: [28.6, 4.5], door: [51, 0], spawn: [4, 0], flags: [[31, 0]], bottom: -6, view: [0, 54, -3, 13], sizes: true,
    }),
  },
  {
    title: "The cannon", hint: "Climb in. A friend fires with the red button. Aim well!",
    make: () => ({
      solids: [...ends(0, 51), deck(0, 19), block(27.5, 2.4, 3.4, 0.7), deck(34.5, 51)],
      pads: [{ id: "fire", x: 10, y: 0, act: "fire" }],
      cannon: { x: 16, y: 0, low: 0.5, high: 1.25, power: 25.5 },
      key: [29.2, 3.4], door: [46, 0], spawn: [4, 0], bottom: -7, view: [0, 51, -4, 15], alone: true,
    }),
  },
];
