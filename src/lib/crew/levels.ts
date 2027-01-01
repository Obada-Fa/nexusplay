import type { Alien, Cannon, Crate, Gust, Mover, Pad, PieMaker, Plank, Rect, Spring } from "./engine.ts";

/**
 * The rooms. Each is made for the number of friends who play, 2 to 8. Floors have their top at y = 0; one jump is 2.35 high
 * and about 4.4 wide, a friend to stand on adds 1.3. `tests/crew-rooms.test.mjs` plays every room with 2 to 8.
 */
export interface Level {
  solids: Rect[]; key: [number, number]; door: [number, number]; spawn: [number, number]; flags?: [number, number][]; /** Lower than this and you fell. */ bottom: number;
  /** What the picture shows at most: left, right, lower and upper edge. */ view: [number, number, number, number];
  pads?: (Pick<Pad, "id" | "x" | "y"> & Partial<Pad>)[]; movers?: (Rect & Pick<Mover, "id" | "kind" | "to"> & Partial<Mover>)[]; crates?: (Rect & Pick<Crate, "id" | "need">)[]; spikes?: Rect[];
  rope?: boolean; dark?: boolean; sizes?: boolean; /** Whoever falls goes back alone. */ alone?: boolean; mode?: "together" | "float";
  /** Who can toot: everybody, or only the last one. */ beans?: "all" | "one"; /** Every phone moves the next one's astronaut. */ wrong?: boolean; /** One jumps, all jump. */ everyJump?: boolean; /** Seconds until the key burns. */ hot?: number; ice?: boolean;
  chickens?: [number, number][]; springs?: (Pick<Spring, "x" | "y" | "high"> & Partial<Spring>)[]; planks?: (Rect & Pick<Plank, "most">)[]; pies?: (Pick<PieMaker, "x" | "y"> & Partial<PieMaker>)[]; sneeze?: Omit<Gust, "mood" | "t">; /** Here left is right. */ dizzy?: Rect[];
  /** Planks that all look alike, and those of them that aren't there. */ tiles?: Rect[]; fakes?: Rect[];
  alien?: Omit<Alien, "mood" | "t">; cannon?: Pick<Cannon, "x" | "y" | "low" | "high" | "power">;
}
export interface Room { title: string; hint: string; make: (n: number, luck: () => number) => Level }

const DEEP = 9;
/** A floor from x1 to x2 that goes down out of the picture. */
const deck = (x1: number, x2: number, top = 0): Rect => ({ x: x1, y: -DEEP, w: x2 - x1, h: DEEP + top });
const block = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
/** Both ends of a room: nobody walks out of it. */
const ends = (left: number, right: number): Rect[] => [block(left - 1, -DEEP, 1, DEEP + 22), block(right, -DEEP, 1, DEEP + 22)];
/** Four coloured buttons from x on, and the lock they open. */
const code = (x: number, lock: number): NonNullable<Level["pads"]> => [...[["RED", "#d8553f"], ["BLUE", "#3f6fd6"], ["YELLOW", "#f5c52e"], ["GREEN", "#5fa83c"]].map(([word, tint], i) => ({ id: word, x: x + i * 6, y: 0, w: 1.1, act: "code" as const, word, tint })), { id: "lock", x: lock, y: 4, w: 1, ghost: true }];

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
      const need = n < 4 ? n : Math.ceil(n * 0.75), m = Math.max(0, n - 5); // everybody fits between the wall and the second crate
      return {
        solids: [...ends(0, 46 + m), deck(0, 33.2 + m), block(20, 0, 3, 4.1), block(28.5 + m, 2.1, 4.7, 7), { x: 33.2 + m, y: -DEEP, w: 2.3, h: DEEP - 2 }, deck(35.5 + m, 46 + m)],
        crates: [{ id: "a", x: 10.5, y: 0, w: 2, h: 2, need }, { id: "b", x: 29 + m, y: 0, w: 2, h: 2, need: Math.min(need, 4) }],
        key: [39 + m, 1.2], door: [43 + m, 0], spawn: [4, 0], flags: [[25.6, 0]], bottom: -7, view: [0, 46 + m, -3.5, 11],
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
      solids: [...ends(0, 58), deck(0, 58), block(27.6, 0, 2, 4)],
      pads: [{ id: "a", x: 18.8, y: 0, latch: true }, { id: "s", x: 37, y: 0, act: "swap", latch: true }, { id: "b", x: 48, y: 0, latch: true }],
      movers: [
        { id: "way1", kind: "gate", x: 12, y: 0.95, w: 5, h: 6.5, to: { x: 12, y: 4.4 }, pads: ["a"], out: 2.5 },
        { id: "way2", kind: "gate", x: 42, y: 0.95, w: 4.5, h: 6.5, to: { x: 42, y: 4.4 }, pads: ["b"], out: 2.5 },
      ],
      crates: [{ id: "c", x: 21.5, y: 0, w: 2, h: 2, need: n === 2 ? 3 : n + 1 }],
      key: [28.6, 4.5], door: [55, 0], spawn: [4, 0], flags: [[33, 0]], bottom: -6, view: [0, 58, -3, 13], sizes: true,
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
  // ── The second part: more to think about, and a lot sillier ──
  {
    title: "Beans for lunch", hint: "Everybody ate beans. Jump, then Toot in the air. Mind who stands behind you!",
    make: () => ({
      solids: [...ends(0, 54), deck(0, 10), deck(16.7, 32), block(27, 0, 1.2, 3.4), deck(38.6, 54)],
      key: [27.6, 4.1], door: [50.5, 0], spawn: [4, 0], flags: [[19, 0], [41, 0]], bottom: -6, view: [0, 54, -3.5, 11], beans: "all",
    }),
  },
  {
    title: "Toot express", hint: "Only one of you ate beans, but it is strong enough to send everybody over.",
    make: () => ({
      solids: [...ends(0, 52), deck(0, 11), deck(17.2, 31), deck(37.2, 52)],
      key: [24, 0.6], door: [48.5, 0], spawn: [4, 0], flags: [[20.5, 0], [41, 0]], bottom: -6, view: [0, 52, -3.5, 11], beans: "one",
    }),
  },
  {
    title: "Stop that chicken!", hint: "It swallowed the key. Alone you are too slow: come from both sides.",
    make: () => ({ solids: [...ends(0, 32), deck(0, 32), block(12, 3.4, 8, 0.6)], key: [18, 0], door: [28.5, 0], spawn: [4, 0], bottom: -6, view: [0, 32, -3, 11], chickens: [[18, 0]] }),
  },
  {
    title: "Wrong phone", hint: "Somebody mixed up the cables. Who is moving you? Talk to each other!",
    make: () => ({
      solids: [...ends(0, 50), deck(0, 11), deck(13.6, 24), deck(26.8, 50), block(32.5, 0, 1.6, 1.4)], spikes: [block(18.5, 0, 0.9, 0.45)],
      pads: [{ id: "a", x: 36.5, y: 0 }, { id: "b", x: 43, y: 0, latch: true }],
      movers: [{ id: "gate", kind: "gate", x: 40, y: 0, w: 1.2, h: 3.4, to: { x: 40, y: -3.6 }, pads: ["a", "b"], out: 6, back: 3 }],
      key: [33.3, 2], door: [47, 0], spawn: [4, 0], flags: [[16, 0], [29, 0]], bottom: -6, view: [0, 50, -3.5, 11], wrong: true,
    }),
  },
  {
    title: "Hot key", hint: "The key gets hot! Pass it to a friend before it burns you.",
    make: () => ({
      solids: [...ends(0, 64), deck(0, 13), deck(16, 31), block(23, 0, 1.6, 1.4), deck(34, 64), block(45, 0, 1.6, 1.4)], spikes: [block(51, 0, 0.9, 0.45)],
      key: [8, 0.6], door: [60, 0], spawn: [4, 0], flags: [[19.5, 0], [37.5, 0]], bottom: -6, view: [0, 64, -3.5, 11], hot: 2.6,
    }),
  },
  {
    title: "The secret code", hint: "Press the colours in the right order. Each phone knows only a part: read it out!",
    make: () => ({
      solids: [...ends(0, 50), deck(0, 50)],
      pads: code(10.2, 36),
      movers: [{ id: "gate", kind: "gate", x: 36, y: 0, w: 1.3, h: 5.4, to: { x: 36, y: -5.6 }, pads: ["lock"], stays: true, out: 4 }],
      key: [41, 0.7], door: [46, 0], spawn: [4, 0], bottom: -7, view: [0, 50, -3, 11],
    }),
  },
  {
    title: "One jumps, all jump", hint: "When one of you jumps, everybody jumps. So count to three first.",
    make: n => {
      const s = 18 + n * 0.6, p = s + 11 + n * 0.5;
      return {
        solids: [...ends(0, p + 23), deck(0, 10), deck(13.2, p + 23), block(s + 5, 0, 1.6, 1.4)], spikes: [block(s, 0, 0.9, 0.45), block(p + 9.5, 0, 0.9, 0.45)],
        pads: [{ id: "a", x: p, y: 0 }, { id: "b", x: p + 13, y: 0, latch: true }],
        movers: [{ id: "gate", kind: "gate", x: p + 5, y: 0, w: 1.2, h: 3.6, to: { x: p + 5, y: -3.8 }, pads: ["a", "b"], out: 7, back: 1.4 }],
        key: [s + 5.8, 3], door: [p + 19, 0], spawn: [4, 0], flags: [[15.6, 0], [s + 9, 0], [p + 14, 0]], bottom: -6, view: [0, p + 23, -3.5, 11], everyJump: true,
      };
    },
  },
  {
    title: "Boing!", hint: "Stand on the spring. A friend jumps on the button. Goodbye!",
    make: n => ({
      solids: [...ends(0, 47 + n), deck(0, 47 + n), block(14.5, 5.2, 6, 0.8), block(34 + n, 0, 1.2, 4)],
      springs: [{ x: 10.6, y: 0, high: 8, pads: ["p"] }, { x: 30 + n, y: 0, high: 5.6 }],
      pads: [{ id: "p", x: 6.6, y: 0 }, { id: "a", x: 24, y: 0, latch: true }],
      movers: [{ id: "gate", kind: "gate", x: 18, y: 0, w: 1.3, h: 5.2, to: { x: 18, y: -5.4 }, pads: ["a"], out: 4 }],
      key: [17.5, 6.7], door: [43 + n, 0], spawn: [4, 0], flags: [[26.6, 0]], bottom: -7, view: [0, 47 + n, -3, 12],
    }),
  },
  {
    title: "Everyone has their own", hint: "Every button has a colour. Yours works only for you. All at the same time!",
    make: n => {
      const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => a % 2 - b % 2 || b - a), end = 10 + n * 1.5;
      return {
        solids: [...ends(0, end + 31), deck(0, end + 31), ...order.flatMap((_, k) => k % 2 ? [block(10 + k * 1.5, 0, 1.5, 1.2)] : []), block(end + 14, 2.6, 4, 0.7)],
        pads: [...order.map((who, k) => ({ id: `o${k}`, who, x: 10.2 + k * 1.5, y: k % 2 ? 1.2 : 0, w: 1.1 })), { id: "h", who: n - 1, x: end + 15.2, y: 3.3 }, { id: "l", who: 0, x: end + 20, y: 0 }],
        movers: [{ id: "g1", kind: "gate", x: end + 4, y: 0, w: 1.2, h: 3.6, to: { x: end + 4, y: -3.8 }, pads: order.map((_, k) => `o${k}`), all: true, stays: true }, { id: "g2", kind: "gate", x: end + 23.5, y: 0, w: 1.2, h: 3.6, to: { x: end + 23.5, y: -3.8 }, pads: ["h", "l"], all: true, stays: true }],
        key: [end + 8, 0.7], door: [end + 28, 0], spawn: [4, 0], flags: [[end + 9.5, 0]], bottom: -6, view: [0, end + 31, -3, 11],
      };
    },
  },
  {
    title: "Bless you!", hint: "It has a cold. Hide behind something big before it sneezes!",
    make: n => {
      const s = 10 + n * 0.9, a = 11, b = a + s, c = b + s, crate = c + 5, e = crate + 17;
      return {
        solids: [...ends(0, e + 13), deck(0, a + 2.4), deck(a + 4.6, b + 2.4), deck(b + 4.6, e + 13), block(a, 0, 1, 1.6), block(b, 0, 1, 1.6), block(c, 0, 1, 1.6), block(e, 0, 0.8, 1.4)],
        crates: [{ id: "c", x: crate, y: 0, w: 2, h: 2, need: Math.min(n, 3) }],
        key: [b + 0.5, 2.1], door: [e + 4, 0], spawn: [4, 0], flags: [[b - 2.6, 0], [c - 2.6, 0]], bottom: -6, view: [0, e + 13, -3.5, 12],
        sneeze: { x: e + 9, y: 0, from: 7, to: e + 1, reach: 2.5 + n, rest: 3.4 + n * 0.25 }, alone: true,
      };
    },
  },
  {
    title: "Exactly enough", hint: "The plates want exactly this many of you. Not one less, and not one more!",
    make: n => {
      const w = Math.max(2.4, n * 0.98), a = 9, g1 = a + w + 5, b = g1 + 6, c = b + w + 2.4, g2 = c + w + 4, d = g2 + 8, g3 = d + 6;
      return {
        solids: [...ends(0, g3 + 9), deck(0, g3 + 9), block(d, 0, 1, 0.6)],
        pads: [{ id: "a", x: a, y: 0, w, need: n - 1, exact: true }, { id: "b", x: b, y: 0, w, need: Math.ceil(n / 2), exact: true }, { id: "c", x: c, y: 0, w, need: Math.floor(n / 2), exact: true }, { id: "d", x: d + 0.1, y: 0.6, w: 0.8, need: Math.min(n, 3), exact: true }],
        movers: [{ id: "g1", kind: "gate", x: g1, y: 0, w: 1.2, h: 3.6, to: { x: g1, y: -3.8 }, pads: ["a"], stays: true, out: 3 }, { id: "g2", kind: "gate", x: g2, y: 0, w: 1.2, h: 3.6, to: { x: g2, y: -3.8 }, pads: ["b", "c"], all: true, stays: true, out: 3 }, { id: "g3", kind: "gate", x: g3, y: 0, w: 1.2, h: 3.6, to: { x: g3, y: -3.8 }, pads: ["d"], stays: true, out: 3 }],
        key: [g1 + 3.4, 0.7], door: [g3 + 6, 0], spawn: [4, 0], flags: [[g1 + 4, 0], [g2 + 4, 0]], bottom: -6, view: [0, g3 + 9, -3, 11],
      };
    },
  },
  {
    title: "Fake floor", hint: "Some planks are only painted. Your phone knows which. Warn the others!",
    make: (_, luck) => {
      const w = 1.7, a = 8, b = a + 7 * w + 8, tiles = [a, b].flatMap(x => Array.from({ length: 7 }, (_, i) => block(x + i * w, -0.5, w, 0.5))), one = Math.floor(luck() * 2), two = Math.floor(luck() * 2), bad = [1 + one, 4 + one + Math.floor(luck() * 2), 8 + two, 11 + two + Math.floor(luck() * 2)];
      return {
        solids: [...ends(0, b + 7 * w + 12), deck(0, a), deck(a + 7 * w, b), deck(b + 7 * w, b + 7 * w + 12)], tiles, fakes: bad.map(i => tiles[i]), planks: tiles.filter((_, i) => !bad.includes(i)).map(t => ({ ...t, most: 99 })),
        key: [b - 3, 0.7], door: [b + 7 * w + 8.5, 0], spawn: [4, 0], flags: [[b - 4.5, 0]], bottom: -6, view: [0, b + 7 * w + 12, -3.5, 11],
      };
    },
  },
  {
    title: "Throw me over", hint: "Too far to jump. But a friend can carry you to the edge and throw you!",
    make: () => ({
      solids: [...ends(0, 56), deck(0, 13), deck(18.4, 35), deck(40.4, 56)],
      pads: [{ id: "a", x: 24, y: 0, latch: true }, { id: "b", x: 46, y: 0, latch: true }],
      movers: [{ id: "b1", kind: "bridge", x: 7.4, y: -0.55, w: 5.4, h: 0.5, to: { x: 13, y: -0.5 }, pads: ["a"], out: 6 }, { id: "b2", kind: "bridge", x: 29.4, y: -0.55, w: 5.4, h: 0.5, to: { x: 35, y: -0.5 }, pads: ["b"], out: 6 }],
      key: [28, 0.7], door: [52, 0], spawn: [4, 0], flags: [[25.5, 0]], bottom: -6, view: [0, 56, -3.5, 11],
    }),
  },
  {
    title: "Slippery and asleep", hint: "On ice you can't just stop. Let go before its eyes open!",
    make: () => ({
      solids: [...ends(0, 48), deck(0, 12), deck(14.2, 48), block(20.5, 0, 1.6, 1.2)],
      key: [34, 0.7], door: [44.5, 0], spawn: [4, 0], flags: [[17, 0]], bottom: -6, view: [0, 48, -3.5, 11], alien: { x: 26, y: 0, w: 4.4, h: 3.4, from: 8, to: 40 }, ice: true,
    }),
  },
  {
    title: "Find your star", hint: "Floating again. Everybody has to hold their own star at the same time.",
    make: n => ({
      solids: [block(0, 0, 40, 1), block(0, 15, 40, 1), block(-1, 0, 1, 16), block(40, 0, 1, 16), block(26, 1, 1.2, 4.6), block(26, 10.4, 1.2, 4.6)],
      pads: [[14, 1.2], [19, 11.8], [21.5, 1.2], [13, 11.8], [7, 1.2], [14.5, 6.5], [7, 11.8], [20, 6.5]].slice(0, n).map(([x, y], i) => ({ id: `s${i}`, who: n - 1 - i, x, y, w: 3, h: 3, zone: true })),
      movers: [{ id: "gate", kind: "gate", x: 26.1, y: 5.6, w: 1, h: 4.8, to: { x: 26.1, y: 10.6 }, pads: Array.from({ length: n }, (_, i) => `s${i}`), all: true, stays: true, out: 5 }],
      key: [32, 12.4], door: [37, 1], spawn: [4, 6.5], bottom: -4, view: [0, 40, 0, 16], mode: "float",
    }),
  },
  {
    title: "The mountain", hint: "One climbs up on a friend. Then hold Pull and bring the others up.",
    make: n => {
      const w = 6 + n * 0.9, a = 8 + n * 0.5, b = a + w, c = b + w;
      return { solids: [...ends(0, c + 7 + n), deck(0, a), block(a, -DEEP, w, DEEP + 3.3), block(b, -DEEP, c + 7 + n - b, DEEP + 6.6)], key: [b - 1.6, 4], door: [c + 5, 6.6], spawn: [4, 0], flags: [[b - 2.6, 3.3]], bottom: -6, view: [0, c + 7 + n, -3, 14], rope: true };
    },
  },
  {
    title: "Who is there?", hint: "One lamp, and something is asleep in the dark. Stop when you hear it!",
    make: () => ({
      solids: [...ends(0, 52), deck(0, 12), deck(14.4, 52), block(21, 0, 1.6, 1.4), block(38, 0, 1.6, 1.4)], spikes: [block(34.5, 0, 0.9, 0.45)],
      key: [38.8, 2], door: [49, 0], spawn: [4, 0], flags: [[17.5, 0], [31, 0], [44.6, 0]], bottom: -6, view: [0, 52, -3.5, 10], alien: { x: 25, y: 0, w: 4.4, h: 3.4, from: 8, to: 42 }, dark: true,
    }),
  },
  {
    title: "The tiny boss", hint: "The giant can throw the tiny one very high. Yellow buttons swap you.",
    make: () => ({
      solids: [...ends(0, 56), deck(0, 56), block(13, 3.2, 4.4, 0.7), block(36, 3.2, 4.4, 0.7)],
      pads: [{ id: "a", x: 14.6, y: 3.9, latch: true }, { id: "s", x: 27, y: 0, act: "swap", latch: true }, { id: "b", x: 37.6, y: 3.9, latch: true }, { id: "c", x: 44, y: 0, need: 3, exact: true }],
      movers: [{ id: "g1", kind: "gate", x: 20.5, y: 0, w: 1.3, h: 4.6, to: { x: 20.5, y: -4.8 }, pads: ["a"] }, { id: "g2", kind: "gate", x: 48, y: 0, w: 1.3, h: 4.6, to: { x: 48, y: -4.8 }, pads: ["b", "c"], all: true, stays: true }],
      key: [39.4, 4.6], door: [53, 0], spawn: [4, 0], flags: [[25, 0]], bottom: -6, view: [0, 56, -3, 13], sizes: true,
    }),
  },
  {
    title: "Over the wall", hint: "The cannon again, but now with a wall. Too low and you go splat.",
    make: () => ({
      solids: [...ends(0, 56), deck(0, 19), block(27, -DEEP, 1.3, DEEP + 5.6), deck(33, 41), deck(44, 56)], spikes: [block(33.6, 0, 1, 0.45)],
      pads: [{ id: "fire", x: 10, y: 0, act: "fire" }], cannon: { x: 16, y: 0, low: 0.55, high: 1.25, power: 25.5 },
      key: [46, 0.7], door: [52, 0], spawn: [4, 0], bottom: -7, view: [0, 56, -4, 15], alone: true,
    }),
  },
  {
    title: "One bean astronaut", hint: "One astronaut for all of you, and it ate beans. Who has the Toot button?",
    make: () => ({
      solids: [...ends(0, 54), deck(0, 9), deck(15.2, 28), block(22, 0, 1.3, 3.3), deck(34.2, 54), block(44, 0, 1.3, 3.3)],
      key: [22.6, 4.1], door: [50, 0], spawn: [4, 0], flags: [[17.2, 0], [25, 0], [36.6, 0]], bottom: -6, view: [0, 54, -3.5, 11], mode: "together", beans: "all",
    }),
  },
  {
    title: "Tick tock", hint: "More buttons than friends! But each stays down for a moment.",
    make: n => {
      const k = Math.min(n, 4) + 1, end = 9 + k * 4.6;
      return {
        solids: [...ends(0, end + 36), deck(0, end + 36)],
        pads: [...Array.from({ length: k }, (_, i) => ({ id: `t${i}`, x: 9 + i * 4.6, y: 0, hold: 2 })), { id: "far", x: end + 10, y: 0, hold: 2.8 }],
        movers: [{ id: "g1", kind: "gate", x: end + 2, y: 0, w: 1.2, h: 3.6, to: { x: end + 2, y: -3.8 }, pads: Array.from({ length: k }, (_, i) => `t${i}`), all: true, stays: true }, { id: "g2", kind: "gate", x: end + 24, y: 0, w: 1.2, h: 3.6, to: { x: end + 24, y: -3.8 }, pads: ["far"], out: 9, back: 5 }],
        key: [end + 7, 0.7], door: [end + 32, 0], spawn: [4, 0], flags: [[end + 7.5, 0]], bottom: -6, view: [0, end + 36, -3, 11],
      };
    },
  },
  {
    title: "Nobody stays behind", hint: "You need everybody later. So what else could hold the button down?",
    make: n => ({
      solids: [...ends(0, 54), deck(0, 54), block(41, 0, 2.6, 4.1)],
      pads: [{ id: "a", x: 18, y: 0 }], movers: [{ id: "gate", kind: "gate", x: 25, y: 0, w: 1.3, h: 4.2, to: { x: 25, y: -4.4 }, pads: ["a"], out: 3, back: 4 }],
      crates: [{ id: "one", x: 10, y: 0, w: 2, h: 2, need: Math.min(n, 3) }, { id: "two", x: 32, y: 0, w: 2, h: 2, need: n }],
      key: [42.3, 4.8], door: [50, 0], spawn: [4, 0], flags: [[28.5, 0]], bottom: -6, view: [0, 54, -3, 11],
    }),
  },
  {
    title: "Free pie", hint: "Pies for everybody! Right in the face. Jump, and turn off the machine.",
    make: () => ({
      solids: [...ends(0, 50), deck(0, 17), deck(19.2, 50), block(12.5, 0, 1.4, 1), block(27, 0, 1.4, 1)],
      pies: [{ x: 41, y: 0.35, off: "off" }, { x: 41, y: 2.2, every: 2.7, speed: 9, off: "off" }], pads: [{ id: "off", x: 38, y: 0, latch: true }],
      key: [27.7, 1.7], door: [46, 0], spawn: [4, 0], flags: [[22.5, 0]], bottom: -6, view: [0, 50, -3.5, 11],
    }),
  },
  {
    title: "Dizzy gas", hint: "In the purple gas left is right, and right is left. Good luck.",
    make: () => ({
      solids: [...ends(0, 58), deck(0, 13), deck(15.4, 34), deck(36.4, 58), block(43, 0, 1.6, 1.4)], spikes: [block(21, 0, 0.9, 0.45), block(47.5, 0, 0.9, 0.45)],
      dizzy: [block(9, -9, 14, 18), block(32, -9, 18, 18)], key: [43.8, 2], door: [55, 0], spawn: [4, 0], flags: [[17.6, 0], [27, 0], [38.5, 0], [51.4, 0]], bottom: -6, view: [0, 58, -3.5, 11],
    }),
  },
  {
    title: "Flip flop", hint: "A button opens one door and closes another. Think first, then step!",
    make: () => ({
      solids: [...ends(0, 62), deck(0, 62)],
      pads: [{ id: "a", x: 8, y: 0, w: 1.1, word: "1 3", tint: "#d8553f" }, { id: "b", x: 14.5, y: 0, w: 1.1, word: "1 2", tint: "#3f6fd6" }, { id: "c", x: 27.5, y: 0, w: 1.1, word: "2 3", tint: "#f5c52e" }, { id: "d", x: 40.5, y: 0, w: 1.1, word: "3", tint: "#5fa83c" }],
      movers: [{ id: "g1", kind: "gate", x: 21, y: 0, w: 1.2, h: 3.6, to: { x: 21, y: -3.8 }, flips: ["a", "b"] }, { id: "g2", kind: "gate", x: 34, y: 0, w: 1.2, h: 3.6, to: { x: 34, y: -3.8 }, flips: ["b", "c"] }, { id: "g3", kind: "gate", x: 47, y: 0, w: 1.2, h: 3.6, to: { x: 47, y: -3.8 }, flips: ["a", "c", "d"], start: 1 }],
      key: [52, 0.7], door: [58, 0], spawn: [4, 0], bottom: -6, view: [0, 62, -3, 11],
    }),
  },
  {
    title: "The full lift", hint: "It only goes up with everybody on it. Is it too small? Then sit on a friend.",
    make: n => {
      const w = Math.ceil(n / 2) * 0.98 + 0.25, a = 11, b = a + w;
      return { solids: [...ends(0, b + 20), deck(0, a), block(a, -DEEP, w, DEEP - 0.4), deck(b, b + 20, 5.2)], movers: [{ id: "lift", kind: "lift", x: a, y: -0.35, w, h: 0.35, to: { x: a, y: 4.85 }, load: n, stays: true, out: 2, back: 3 }], key: [b + 6, 6], door: [b + 15, 5.2], spawn: [4, 0], bottom: -6, view: [0, b + 20, -3, 14] };
    },
  },
  {
    title: "One at a time", hint: "The old planks carry one of you each. And who ordered all this pie?",
    make: () => ({
      solids: [...ends(0, 50), deck(0, 11), deck(29, 50)], planks: [0, 1, 2].map(i => ({ ...block(11 + i * 6, -0.45, 6, 0.45), most: 1 })),
      pies: [{ x: 38, y: 0.35, every: 2.4, speed: 7, off: "off" }], pads: [{ id: "off", x: 34, y: 0, latch: true }],
      key: [20, 2.6], door: [45.5, 0], spawn: [4, 0], bottom: -6, view: [0, 50, -3.5, 11],
    }),
  },
  {
    title: "Which chicken?", hint: "Three chickens, one key. Work together and catch them all if you must.",
    make: () => ({ solids: [...ends(0, 42), deck(0, 42), block(8, 3.4, 7, 0.6), block(26, 3.4, 7, 0.6)], key: [20, 0], door: [38, 0], spawn: [4, 0], bottom: -6, view: [0, 42, -3, 12], chickens: [[16, 0], [24, 0], [32, 0]] }),
  },
  {
    title: "Hot and slippery", hint: "A hot key, and ice under your feet. What could go wrong?",
    make: () => ({
      solids: [...ends(0, 62), deck(0, 14), deck(16.6, 32), deck(34.6, 62), block(44, 0, 1.6, 1.2)], spikes: [block(25, 0, 0.9, 0.45)],
      key: [8, 0.6], door: [58, 0], spawn: [4, 0], flags: [[20, 0], [38, 0]], bottom: -6, view: [0, 62, -3.5, 11], hot: 3, ice: true,
    }),
  },
  {
    title: "The way out", hint: "Beans, a code, pies and a chicken. Show what you learned!",
    make: () => ({
      solids: [...ends(0, 104), deck(0, 10), deck(16.5, 104), block(76, 0, 1.2, 2.2)],
      pads: [...code(24, 48), { id: "off", x: 68, y: 0, latch: true }],
      movers: [{ id: "gate", kind: "gate", x: 48, y: 0, w: 1.3, h: 5.4, to: { x: 48, y: -5.6 }, pads: ["lock"], stays: true, out: 4 }],
      pies: [{ x: 72, y: 0.35, off: "off" }, { x: 72, y: 2.2, every: 2.7, speed: 9, off: "off" }], chickens: [[90, 0]],
      key: [90, 0], door: [100, 0], spawn: [4, 0], flags: [[19.5, 0], [52, 0], [80.5, 0]], bottom: -7, view: [0, 104, -3.5, 12], beans: "all",
    }),
  },
];
