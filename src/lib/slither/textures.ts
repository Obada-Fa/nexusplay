// Everything in SlitherPlay that is painted once and then only copied onto the screen: the dust on the black ground, what lies on it,
// the guns, and the skins and heads of the snakes. All of it is made here from nothing, so the game needs no picture files. Browser only.
import type { Gun } from "./engine";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** Pixels that a sprite has for each unit of the map: enough for a 4K screen at the nearest view. */
const PX = 4;

function sheet(w: number, h: number) {
  const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h);
  return { c, g: c.getContext("2d")! };
}
/** The same numbers every time, so everything looks the same on every screen and after every reload. */
function dice(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ─── Colours ──────────────────────────────────────────────────────────────────
const parts = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
/** `t` of the way from one colour to the other. */
export function mix(a: string, b: string, t: number) {
  const x = parts(a), y = parts(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
export const glass = (hex: string, alpha: number) => `rgba(${parts(hex).join(",")},${alpha})`;

// ─── The ground ───────────────────────────────────────────────────────────────
/** The ground is black. On nothing but black nobody could see that the picture moves, so there is a little dust on it. */
export const GROUND = "#000000";
/** One square of dust is this many map units; it repeats without a seam. */
export const DUST = 640;
let dusty: HTMLCanvasElement | null = null;
export function dust(): HTMLCanvasElement {
  if (dusty) return dusty;
  const S = DUST * 2, { c, g } = sheet(S, S), r = dice(7);
  for (let i = 0; i < 210; i++) {
    const big = r() < 0.16, x = 6 + r() * (S - 12), y = 6 + r() * (S - 12), rad = big ? 1.7 + r() * 1.5 : 0.8 + r() * 0.9;
    g.fillStyle = glass(["#ffffff", "#cfd8e6", "#e8d9c4"][Math.floor(r() * 3)], big ? 0.16 + r() * 0.1 : 0.1 + r() * 0.16);
    g.beginPath(); g.ellipse(x, y, rad * (1 + r()), rad, r() * TAU, 0, TAU); g.fill();
  }
  return dusty = c;
}

// ─── Small things ─────────────────────────────────────────────────────────────
/** A picture and how large it is on the map. It is drawn with its middle on the spot. */
export interface Sprite { c: HTMLCanvasElement; w: number; h: number }
/** `w`, `h`: map units. `paint` draws in map units, with (0, 0) in the middle. */
function sprite(w: number, h: number, paint: (g: Ctx) => void, px = PX): Sprite {
  const { c, g } = sheet(w * px, h * px);
  g.scale(px, px); g.translate(w / 2, h / 2); paint(g);
  return { c, w, h };
}
/** Draws a sprite with its middle at the point, `scale` times its size. */
export function put(ctx: Ctx, s: Sprite, x: number, y: number, scale = 1) { ctx.drawImage(s.c, x - s.w * scale / 2, y - s.h * scale / 2, s.w * scale, s.h * scale); }

const made = new Map<string, Sprite>();
function once(key: string, make: () => Sprite) { let s = made.get(key); if (!s) made.set(key, s = make()); return s; }

/** Light around a point, fading to nothing. */
function halo(g: Ctx, r: number, tone: string, strong: number, x = 0, y = 0) {
  const fade = g.createRadialGradient(x, y, 0, x, y, r);
  fade.addColorStop(0, glass(tone, strong)); fade.addColorStop(0.25, glass(tone, strong * 0.5)); fade.addColorStop(0.55, glass(tone, strong * 0.14)); fade.addColorStop(1, glass(tone, 0));
  g.fillStyle = fade; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}
/** A round thing with light on it. */
function ball(g: Ctx, x: number, y: number, r: number, tone: string, deep = 0.55) {
  const fade = g.createRadialGradient(x - r * 0.36, y - r * 0.42, r * 0.06, x, y, r);
  fade.addColorStop(0, mix(tone, "#ffffff", 0.75)); fade.addColorStop(0.34, tone); fade.addColorStop(1, mix(tone, "#000000", deep));
  g.fillStyle = fade; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}

/** Small food: a berry with a light in it. The engine's five colours, a little stronger. */
const BERRIES: Record<string, string> = { "#ff7ca9": "#ff3d63", "#ffbd69": "#ff9a1f", "#a78bfa": "#8d72ff", "#69caff": "#2fb9ff", "#66f5c1": "#2fe58f" };
export const berryTone = (color: string) => BERRIES[color] ?? skin(color).base;
const berry = (tone: string) => sprite(30, 30, g => {
  halo(g, 15, tone, 0.5);
  // Three drupelets and a leaf, so it is a fruit and not a dot.
  for (const [x, y, r] of [[-1.9, 1.3, 2.9], [2, 1.2, 2.8], [0, -1.7, 3]]) ball(g, x, y, r, tone, 0.35);
  g.fillStyle = "#1f6b3a"; g.beginPath(); g.moveTo(0.2, -3.6); g.quadraticCurveTo(2, -7.4, 5, -6.6); g.quadraticCurveTo(4, -3.4, 0.2, -3.6); g.fill();
  halo(g, 4.6, "#ffffff", 0.55, 0, 0.2);
});
/** The large bite, worth five: a firefly. `open`: its wings, up or down. It looks to the right; whoever draws it turns it. */
const firefly = (open: boolean) => sprite(54, 54, g => {
  halo(g, 27, "#ffcf3a", 0.55, -3, 0);
  g.fillStyle = "rgba(225,238,255,.42)"; g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 0.35;
  for (const side of [-1, 1]) for (const [turn, len] of [[open ? 1.15 : 0.62, 9.5], [open ? 1.75 : 1.2, 7.5]]) { g.save(); g.translate(2, 0); g.rotate(side * (Math.PI - turn)); g.beginPath(); g.ellipse(len * 0.55, 0, len * 0.55, 2.3, 0, 0, TAU); g.fill(); g.stroke(); g.restore(); }
  const tail = g.createRadialGradient(-4.4, 0, 0.4, -4, 0, 6); tail.addColorStop(0, "#fffbe0"); tail.addColorStop(0.45, "#ffd83d"); tail.addColorStop(1, "#c77b08");
  g.fillStyle = tail; g.beginPath(); g.ellipse(-4, 0, 5.6, 3.3, 0, 0, TAU); g.fill();
  g.strokeStyle = "rgba(120,60,0,.5)"; g.lineWidth = 0.6; for (const x of [-6.4, -4.2, -2]) { g.beginPath(); g.ellipse(x, 0, 0.7, 2.9, 0, -Math.PI / 2, Math.PI / 2); g.stroke(); }
  ball(g, 2.2, 0, 2.9, "#5c4630"); ball(g, 5.4, 0, 2, "#7a2c20");
  g.strokeStyle = "#b79a6a"; g.lineWidth = 0.45; for (const y of [-1, 1]) { g.beginPath(); g.moveTo(6.6, y * 0.7); g.quadraticCurveTo(8.6, y * 1.2, 9.6, y * 3); g.stroke(); }
});
/** What is left where a snake ended: nuggets that still glow in its colour. */
const piece = (tone: string) => sprite(38, 38, g => {
  halo(g, 19, tone, 0.6);
  const r = dice(9), at = Array.from({ length: 7 }, (_, i) => { const a = i / 7 * TAU, d = 5.4 + r() * 1.9; return [Math.cos(a) * d, Math.sin(a) * d]; });
  const body = g.createRadialGradient(-2, -2.4, 0.5, 0, 0, 7.4); body.addColorStop(0, "#ffffff"); body.addColorStop(0.3, mix(tone, "#ffffff", 0.35)); body.addColorStop(0.75, tone); body.addColorStop(1, mix(tone, "#000000", 0.45));
  g.fillStyle = body; g.beginPath(); at.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.lineJoin = "round"; g.lineWidth = 1.6; g.strokeStyle = mix(tone, "#000000", 0.3); g.stroke(); g.fill();
  g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 0.5; for (const [x, y] of at) { g.beginPath(); g.moveTo(-0.8, -1); g.lineTo(x, y); g.stroke(); }
});

const round = (g: Ctx, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
/** A bar of metal or wood lying from left to right, rounder in the middle. */
function bar(g: Ctx, x: number, y: number, w: number, h: number, tone: string, r = Math.min(w, h) * 0.22) {
  const fade = g.createLinearGradient(0, y, 0, y + h);
  fade.addColorStop(0, mix(tone, "#000000", 0.25)); fade.addColorStop(0.24, mix(tone, "#ffffff", 0.55)); fade.addColorStop(0.5, tone); fade.addColorStop(1, mix(tone, "#000000", 0.68));
  g.fillStyle = fade; round(g, x, y, w, h, r); g.fill();
}
/** A box of dark steel with light in its seams: what is in it, nobody knows. */
const crate = () => sprite(96, 96, g => {
  halo(g, 48, "#ffb02e", 0.42);
  const S = 20;
  const steel = g.createLinearGradient(-S, -S, S, S); steel.addColorStop(0, "#7c8794"); steel.addColorStop(0.35, "#3d454f"); steel.addColorStop(1, "#14181d");
  g.fillStyle = "#05070a"; round(g, -S - 1.4, -S - 1.4, 2 * S + 2.8, 2 * S + 2.8, 6); g.fill();
  g.fillStyle = steel; round(g, -S, -S, 2 * S, 2 * S, 5); g.fill();
  // Scratches, as on anything that fell from somewhere.
  g.save(); round(g, -S, -S, 2 * S, 2 * S, 5); g.clip(); const r = dice(4);
  for (let i = 0; i < 34; i++) { const x = (r() - 0.5) * 40, y = (r() - 0.5) * 40, a = 0.5 + r() * 0.6, l = 2 + r() * 7; g.strokeStyle = r() < 0.5 ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.25)"; g.lineWidth = 0.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  g.restore();
  g.strokeStyle = "rgba(255,255,255,.3)"; g.lineWidth = 0.7; round(g, -S + 0.5, -S + 0.5, 2 * S - 1, 2 * S - 1, 4.6); g.stroke();
  // The lit seam, wide and weak first, then narrow and bright.
  for (const [wide, tone] of [[4.4, "rgba(255,160,30,.28)"], [2.2, "#ff9d1c"], [0.8, "#fff0c2"]] as const) { g.strokeStyle = tone; g.lineWidth = wide; round(g, -14, -14, 28, 28, 4); g.stroke(); }
  for (const x of [-17, 17]) for (const y of [-17, 17]) ball(g, x, y, 1.3, "#98a3ae");
  g.fillStyle = "#0c0f13"; round(g, -11, -11, 22, 22, 3); g.fill();
  g.font = "900 21px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.shadowColor = "#ff9d1c"; g.shadowBlur = 18; g.fillStyle = "#ffd98a"; g.fillText("?", 0, 1.2); g.fillText("?", 0, 1.2);
});
/** A steel mine with spikes, lit from the upper left. */
const bomb = () => sprite(36, 36, g => {
  for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * TAU / 8 + 0.2); const spike = g.createLinearGradient(0, -2.4, 0, 2.4); spike.addColorStop(0, "#c6d0d9"); spike.addColorStop(1, "#2c333a"); g.fillStyle = spike; g.beginPath(); g.moveTo(7.4, -2.5); g.lineTo(14.6, 0); g.lineTo(7.4, 2.5); g.closePath(); g.fill(); g.restore(); }
  const steel = g.createRadialGradient(-3.6, -4, 0.6, 0, 0, 9.8); steel.addColorStop(0, "#e6edf3"); steel.addColorStop(0.28, "#8a96a1"); steel.addColorStop(0.72, "#3a424a"); steel.addColorStop(1, "#14181c");
  g.fillStyle = steel; g.beginPath(); g.arc(0, 0, 9.6, 0, TAU); g.fill();
  g.strokeStyle = "rgba(190,205,220,.4)"; g.lineWidth = 0.6; g.beginPath(); g.arc(0, 0, 9.3, 0.3, 2.2); g.stroke();
  g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 0.8; g.beginPath(); g.arc(0, 0, 5.8, 0, TAU); g.stroke();
  g.fillStyle = "#090b0d"; g.beginPath(); g.arc(0, 0, 3.6, 0, TAU); g.fill();
});
/** What a blast leaves on the ground for a while: embers that go out. */
const embers = () => sprite(150, 150, g => {
  const r = dice(3); halo(g, 75, "#ff5a14", 0.3);
  for (let i = 0; i < 70; i++) { const a = r() * TAU, d = 8 + r() * 58, x = Math.cos(a) * d, y = Math.sin(a) * d, s = 0.4 + r() * 1.3; g.fillStyle = glass(["#ff7a1c", "#ffb347", "#e23d10"][Math.floor(r() * 3)], 0.35 + r() * 0.6); g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); }
});

// ─── Guns ─────────────────────────────────────────────────────────────────────
/** Every gun as it sits on a head, seen from above, its mouth to the right. `mouth`: how far in front of its middle the shots come out. */
export const MOUTH: Record<Gun, number> = { blaster: 15, shotgun: 15, laser: 18, rocket: 15 };
const GUN_PICTURES: Record<Gun, (g: Ctx) => void> = {
  blaster: g => {
    bar(g, -12, -4.4, 15, 8.8, "#4c5866"); bar(g, -14, -2.6, 4, 5.2, "#2b323a");
    for (const y of [-3.7, 0.5]) { bar(g, 2, y, 12, 3.2, "#8b98a6", 0.8); bar(g, 11.6, y - 0.4, 3.2, 4, "#2b323a", 0.8); }
    for (const [h, tone] of [[3.4, "rgba(40,220,255,.35)"], [1.9, "#27d3ff"], [0.7, "#e9fdff"]] as const) { g.fillStyle = tone; round(g, -9.4, -h / 2, 9.4, h, h / 2); g.fill(); }
  },
  shotgun: g => {
    g.fillStyle = "#3c2310"; round(g, -15, -2.7, 9, 5.4, 1.8); g.fill(); bar(g, -14.6, -2.4, 9, 4.8, "#9a602b", 1.6);
    bar(g, -7.4, -4.4, 7, 8.8, "#59636d");
    for (const y of [-4, 0.2]) { bar(g, -1, y, 16, 3.8, "#7e8a96", 0.7); g.fillStyle = "#050607"; g.beginPath(); g.ellipse(14.6, y + 1.9, 0.8, 1.35, 0, 0, TAU); g.fill(); }
    bar(g, 2.4, -4.9, 6.4, 9.8, "#a5682f", 1.5); g.strokeStyle = "rgba(40,18,4,.55)"; g.lineWidth = 0.6; for (const x of [4, 5.6, 7.2]) { g.beginPath(); g.moveTo(x, -4.4); g.lineTo(x, 4.4); g.stroke(); }
  },
  laser: g => {
    bar(g, -13, -4.2, 13, 8.4, "#dfe5ec", 2.4); bar(g, -1, -1.9, 17, 3.8, "#9aa6b3", 1);
    for (const x of [1.2, 5, 8.8]) { g.fillStyle = "rgba(255,40,90,.35)"; round(g, x - 0.8, -4.6, 3.8, 9.2, 1.4); g.fill(); bar(g, x, -3.8, 2.2, 7.6, "#ff2f63", 0.9); }
    halo(g, 5.5, "#ff2f63", 0.9, 16, 0); g.fillStyle = "#ffe3ea"; g.beginPath(); g.arc(16, 0, 1.6, 0, TAU); g.fill();
    g.fillStyle = "#1a1f26"; round(g, -10.4, -2, 7, 4, 1); g.fill(); g.fillStyle = "#ff2f63"; for (const x of [-9.4, -7.4, -5.4]) g.fillRect(x, -1, 1.2, 2);
  },
  rocket: g => {
    bar(g, -15, -6, 4, 12, "#39442a", 1.2); bar(g, -12, -5, 25, 10, "#6d7f48", 1.6);
    for (const x of [-8, 9]) bar(g, x, -5.5, 2.4, 11, "#39442a", 0.8);
    g.fillStyle = "#ffcf3a"; g.fillRect(-3.4, -4.6, 1.6, 9.2); g.fillRect(-0.6, -4.6, 1.6, 9.2);
    const nose = g.createLinearGradient(0, -3.6, 0, 3.6); nose.addColorStop(0, "#ff9c8a"); nose.addColorStop(0.45, "#e5301c"); nose.addColorStop(1, "#6d0f06");
    g.fillStyle = nose; g.beginPath(); g.moveTo(12.6, -3.7); g.quadraticCurveTo(17.6, -2.4, 19, 0); g.quadraticCurveTo(17.6, 2.4, 12.6, 3.7); g.closePath(); g.fill();
  },
};
const gun = (kind: Gun) => sprite(44, 22, GUN_PICTURES[kind], 7);
/** A rocket on its way, its nose to the right. */
const missile = () => sprite(30, 16, g => {
  g.fillStyle = "#8f1c0e"; for (const side of [-1, 1]) { g.beginPath(); g.moveTo(-10, side * 1.6); g.lineTo(-12.4, side * 6); g.lineTo(-7.6, side * 5.4); g.lineTo(-4, side * 2); g.closePath(); g.fill(); }
  bar(g, -11, -2.9, 17, 5.8, "#dfe5ea", 1); g.fillStyle = "#e5301c"; g.fillRect(-7.6, -2.8, 2, 5.6);
  const nose = g.createLinearGradient(0, -2.9, 0, 2.9); nose.addColorStop(0, "#ffae9e"); nose.addColorStop(0.45, "#e5301c"); nose.addColorStop(1, "#6d0f06");
  g.fillStyle = nose; g.beginPath(); g.moveTo(6, -2.9); g.quadraticCurveTo(11.4, -2, 13, 0); g.quadraticCurveTo(11.4, 2, 6, 2.9); g.closePath(); g.fill();
}, 7);

export const SPRITES = {
  /** A soft round light, 100 units across. Put it with "lighter". */
  glow: (tone: string) => once(`glow ${tone}`, () => sprite(100, 100, g => halo(g, 50, tone, 1), 1.28)),
  /** Food from far away. */
  dot: (tone: string) => once(`dot ${tone}`, () => sprite(16, 16, g => { halo(g, 8, tone, 0.75); g.fillStyle = mix(tone, "#ffffff", 0.25); g.beginPath(); g.arc(0, 0, 2.7, 0, TAU); g.fill(); }, 1.5)),
  smoke: () => once("smoke", () => sprite(60, 60, g => { const r = dice(6); for (let i = 0; i < 9; i++) { const a = r() * TAU, d = r() * 13; halo(g, 15 + r() * 4, "#8b8580", 0.34, Math.cos(a) * d, Math.sin(a) * d); } }, 2)),
  bite: (color: string) => once(`bite ${color}`, () => berry(berryTone(color))),
  firefly: (open: boolean) => once(`firefly ${open}`, () => firefly(open)),
  piece: (color: string) => once(`piece ${color}`, () => piece(skin(color).glow)),
  crate: () => once("crate", crate),
  bomb: () => once("bomb", bomb),
  embers: () => once("embers", embers),
  gun: (kind: Gun) => once(`gun ${kind}`, () => gun(kind)),
  missile: () => once("missile", missile),
  head: (color: string) => once(`head ${color}`, () => head(skin(color))),
};

// ─── Skins ────────────────────────────────────────────────────────────────────
export type Marking = "rings" | "bands" | "saddles" | "diamonds" | "stripe" | "speckles";
/** A snake's colours, made from its player's colour, and the kind of marks on its back. `glow`: the light it throws on the ground. */
export interface Skin { base: string; rim: string; dark: string; pale: string; glow: string; marking: Marking }
/** The room's eight colours in the server's order, each as a different kind of snake. Anything else: by its own letters. */
const MARKINGS: Record<string, Marking> = {
  "#ff5a5f": "rings", "#3b9dff": "stripe", "#ffe14d": "saddles", "#2ed573": "diamonds", "#b66dff": "bands", "#ff9416": "saddles", "#f1f5f9": "speckles", "#ff6fd0": "diamonds",
  "#c9cdb8": "saddles", "#bfae8e": "diamonds", "#a9b8a4": "bands", "#d9cba6": "diamonds",
};
const ORDER: Marking[] = ["diamonds", "bands", "saddles", "speckles", "stripe", "rings"];
/** Wild snakes have the earth colours of real ones, whatever the engine calls them. */
const WILD: Record<string, string> = { "#c9cdb8": "#8a7a52", "#bfae8e": "#9c6b3c", "#a9b8a4": "#6f7b4c", "#d9cba6": "#b59a62" };
/** A player's colour is brought a very little way to this, so a snake has the colour of an animal and not of paint, and is still theirs. */
export const TAME = "#5a4a2a", TAMED = 0.07;
const skins = new Map<string, Skin>();
export function skin(color: string): Skin {
  let s = skins.get(color);
  if (s) return s;
  const key = color.toLowerCase(), tone = WILD[key] ?? mix(key, TAME, TAMED);
  let sum = 0; for (const ch of key) sum += ch.charCodeAt(0);
  skins.set(color, s = { base: tone, rim: mix(tone, "#000000", 0.72), dark: mix(tone, "#0d0a10", 0.74), pale: mix(tone, "#fff3cf", 0.72), glow: WILD[key] ?? mix(key, "#ffffff", 0.08), marking: MARKINGS[key] ?? ORDER[sum % ORDER.length] });
  return s;
}

/** A piece of a body is this long, and the marks come again after so many pieces. */
const STEP = 5, PERIODS: Record<Marking, number> = { rings: 28, bands: 30, saddles: 32, diamonds: 36, stripe: 24, speckles: 40 };
/** Half the thickness of a new snake, in map units; how much more of the hide hangs over each end of a piece, so that no bend shows a gap; how many pieces are drawn at once at most. */
const HALF = 9, BEFORE = 1.5, AFTER = 4.5;
export const MOST = 3;
/** Which colour a scale has: `u` pieces along the back, `v` across it, from -1 to 1. */
function toneAt(look: Skin, u: number, v: number, chance: number): string {
  const in_ = (period: number) => ((u % period) + period) % period, off = (period: number) => Math.abs(in_(period) - period / 2);
  switch (look.marking) {
    case "rings": { const a = in_(14); return a < 2 || (a >= 4 && a < 6) ? look.dark : a < 4 ? look.pale : look.base; } // Dark, pale, dark, then a stretch of its colour: a coral snake.
    case "bands": { const a = in_(10); return a < 2.4 ? look.dark : look.base; }
    case "stripe": return Math.abs(v) < 0.14 ? look.pale : Math.abs(v) < 0.34 ? look.dark : look.base; // One dark line down the back, with a pale one in it.
    case "saddles": { const d = (off(8) / 2.7) ** 2 + (v / 0.7) ** 2; return d < 0.36 ? look.pale : d < 1 ? look.dark : look.base; } // Pale patches with a dark edge: a python.
    case "diamonds": { const d = off(9) / 3.7 + Math.abs(v) / 0.82; return d < 0.46 ? look.pale : d < 0.98 ? look.dark : look.base; } // A rattlesnake's.
    case "speckles": return chance < 0.2 ? look.dark : chance > 0.9 ? look.pale : look.base;
  }
}
/**
 * The hide of a snake, laid out flat from left (towards the head) to right: scales one by one, each in the colour the marks have there, narrower towards the sides
 * as on a round body, and the light and shade of that roundness. It belongs to the pieces of the body, so it travels with it.
 * In halving sizes, largest first: a snake far away copies a small one, which keeps it from flickering.
 */
export interface Hide { sizes: { c: HTMLCanvasElement; px: number }[]; period: number }
const hides = new Map<string, Hide>();
export function hide(color: string): Hide {
  const known = hides.get(color);
  if (known) return known;
  const look = skin(color), period = PERIODS[look.marking], long = period * STEP, px = 6, all = long + (MOST + 2) * STEP, { c, g } = sheet(all * px, 2 * HALF * px), r = dice(31);
  // One piece of room before the first one, so that what hangs over there is in the picture too.
  g.scale(px, px); g.translate(STEP, HALF);
  g.fillStyle = look.rim; g.fillRect(-STEP, -HALF, all, 2 * HALF);
  const row = 2.5, rows = long / row, across = 11, each = Math.PI / across;
  const scales = Array.from({ length: rows }, (_, i) => Array.from({ length: across + 1 }, (_, n) => { const a = -Math.PI / 2 + (n + (i % 2 ? 0 : 0.5)) * each; return { a, light: r(), chance: r() }; }));
  // From the tail forwards: every scale lies over the one behind it. A few rows more than the period, which are the first ones again.
  for (let i = rows + 8; i >= -3; i--) for (const { a, light, chance } of scales[(i + rows) % rows]) {
    const v = Math.sin(a), flat = Math.cos(a);
    if (flat < 0.1) continue;
    const x = i * row, y = v * HALF, wide = HALF * flat * each * 0.56, len = 3.5;
    const tone = mix(mix(toneAt(look, x / STEP, v, chance), look.glow, 0.1), light < 0.5 ? "#000000" : "#ffffff", Math.abs(light - 0.5) * 0.2);
    g.beginPath(); g.moveTo(x - 1, y); g.bezierCurveTo(x - 0.4, y - wide * 1.25, x + len * 0.55, y - wide * 1.2, x + len, y); g.bezierCurveTo(x + len * 0.55, y + wide * 1.2, x - 0.4, y + wide * 1.25, x - 1, y); g.closePath();
    g.fillStyle = tone; g.fill(); g.lineWidth = 0.24; g.strokeStyle = "rgba(0,0,0,.4)"; g.stroke();
    // The back of each scale catches the light: wet and shiny in the middle, dull at the sides.
    const shine = 0.1 + 0.62 * flat ** 5;
    g.beginPath(); g.ellipse(x + 0.9, y - wide * 0.3, 1.05, Math.max(0.12, wide * 0.3), 0, 0, TAU); g.fillStyle = `rgba(255,255,255,${shine})`; g.fill();
  }
  const roundness = g.createLinearGradient(0, -HALF, 0, HALF);
  for (const [at, alpha] of [[0, 0.72], [0.1, 0.5], [0.26, 0.16], [0.42, 0], [0.56, 0], [0.72, 0.2], [0.9, 0.6], [1, 0.84]]) roundness.addColorStop(at, `rgba(0,0,0,${alpha})`);
  g.fillStyle = roundness; g.fillRect(-STEP, -HALF, all, 2 * HALF);
  // A thin light along both sides, or a dark snake would have no outline on the black ground.
  g.fillStyle = glass(mix(look.base, "#ffffff", 0.35), 0.55); g.fillRect(-STEP, -HALF, all, 0.55); g.fillStyle = glass(look.base, 0.5); g.fillRect(-STEP, HALF - 0.55, all, 0.55);
  const sizes = [{ c, px }];
  for (let n = 0; n < 3; n++) { const last = sizes[sizes.length - 1], small = sheet(c.width / 2 ** (n + 1), c.height / 2 ** (n + 1)); small.g.imageSmoothingQuality = "high"; small.g.drawImage(last.c, 0, 0, small.c.width, small.c.height); sizes.push({ c: small.c, px: last.px / 2 }); }
  const made = { sizes, period };
  hides.set(color, made);
  return made;
}
/** Draws one piece of hide: the context stands on the piece, turned so that x goes towards the tail. `n` pieces at once, `half` the thickness here, `need` pixels for a unit. */
export function wrap(ctx: Ctx, h: Hide, i: number, n: number, half: number, need: number) {
  let size = h.sizes[0];
  for (const s of h.sizes) { if (s.px >= need) size = s; else break; }
  const wide = BEFORE + n * STEP + AFTER;
  ctx.drawImage(size.c, ((i % h.period) * STEP + STEP - BEFORE) * size.px, 0, wide * size.px, size.c.height, -BEFORE, -half, wide, 2 * half);
}

/** A head as real snakes have it, looking to the right: wider than the neck behind the eyes, narrow at the snout, with plates, brows, and eyes at its sides. */
function head(look: Skin): Sprite {
  return sprite(40, 32, g => {
    const shape = (o = 0) => {
      g.beginPath(); g.moveTo(-13, -8.6 + o); g.bezierCurveTo(-9, -9.4 + o, -7, -12.4 + o, -1, -11.9 + o); g.bezierCurveTo(5, -11.2 + o, 8.4, -8 + o, 12 - o, -4.7 + o * 0.6);
      g.quadraticCurveTo(15.8 - o, 0, 12 - o, 4.7 - o * 0.6); g.bezierCurveTo(8.4, 8 - o, 5, 11.2 - o, -1, 11.9 - o); g.bezierCurveTo(-7, 12.4 - o, -9, 9.4 - o, -13, 8.6 - o); g.closePath();
    };
    g.fillStyle = mix(look.base, "#000000", 0.45); shape(); g.fill();
    g.save(); shape(0.5); g.clip();
    g.fillStyle = look.base; g.fillRect(-20, -16, 40, 32);
    // The mark of its kind on the crown, and a dark band from each eye to the neck.
    g.fillStyle = look.dark;
    g.beginPath(); g.moveTo(-14, -4.4); g.quadraticCurveTo(-5, -5.6, 1, -2.4); g.quadraticCurveTo(4.6, 0, 1, 2.4); g.quadraticCurveTo(-5, 5.6, -14, 4.4); g.closePath(); g.fill();
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(5, s * 6.2); g.quadraticCurveTo(-3, s * 7.4, -14, s * 6.8); g.lineTo(-14, s * 9.4); g.quadraticCurveTo(-3, s * 11, 5, s * 8.8); g.closePath(); g.fill(); }
    g.fillStyle = look.pale; g.beginPath(); g.moveTo(-13, 0); g.quadraticCurveTo(-7, -2.4, -2.4, 0); g.quadraticCurveTo(-7, 2.4, -13, 0); g.fill();
    // Small scales at the back, large plates in front.
    const r = dice(12); g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = 0.28;
    for (let x = 0; x > -14; x -= 2.1) for (let y = -12; y <= 12; y += 2.2) { const yy = y + (Math.round(x / 2.1) % 2 ? 1.1 : 0); g.beginPath(); g.ellipse(x, yy, 1.5, 1.05, 0, 0, TAU); g.stroke(); g.fillStyle = `rgba(255,255,255,${0.05 + 0.2 * r() * Math.max(0, 1 - Math.abs(yy) / 10)})`; g.beginPath(); g.ellipse(x + 0.3, yy - 0.35, 0.7, 0.4, 0, 0, TAU); g.fill(); }
    g.strokeStyle = "rgba(0,0,0,.42)"; g.lineWidth = 0.45;
    g.beginPath(); g.moveTo(1, -5.4); g.quadraticCurveTo(7, -4.6, 9.4, -2); g.moveTo(1, 5.4); g.quadraticCurveTo(7, 4.6, 9.4, 2); g.moveTo(4, 0); g.lineTo(14, 0); g.moveTo(9.4, -2.4); g.quadraticCurveTo(10.6, 0, 9.4, 2.4); g.stroke();
    // Round like the body: dark sides, and a wet shine on top.
    const sides = g.createLinearGradient(0, -12, 0, 12); for (const [at, alpha] of [[0, 0.5], [0.2, 0.14], [0.42, 0], [0.58, 0], [0.8, 0.24], [1, 0.72]]) sides.addColorStop(at, `rgba(0,0,0,${alpha})`);
    g.fillStyle = sides; g.fillRect(-20, -16, 40, 32);
    const shine = g.createRadialGradient(3.4, -3, 0.3, 3, -2.6, 8.5); shine.addColorStop(0, "rgba(255,255,255,.62)"); shine.addColorStop(0.35, "rgba(255,255,255,.2)"); shine.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = shine; g.fillRect(-20, -16, 40, 32);
    g.restore();
    g.strokeStyle = glass(mix(look.base, "#ffffff", 0.35), 0.6); g.lineWidth = 0.5; shape(0.3); g.stroke();
    for (const s of [-1, 1]) {
      // The brow throws its shadow on the eye.
      g.fillStyle = "#0a0806"; g.beginPath(); g.ellipse(5.6, s * 7.3, 3.5, 2.7, s * 0.42, 0, TAU); g.fill();
      const iris = g.createRadialGradient(5.2, s * 7.3 - 0.6, 0.2, 5.6, s * 7.3, 2.7); iris.addColorStop(0, "#fff3a8"); iris.addColorStop(0.5, "#ffb81f"); iris.addColorStop(1, "#b04a05");
      g.fillStyle = iris; g.beginPath(); g.ellipse(5.7, s * 7.3, 2.7, 2.05, s * 0.42, 0, TAU); g.fill();
      g.fillStyle = "#050302"; g.beginPath(); g.ellipse(5.9, s * 7.3, 2.2, 0.62, s * 0.3, 0, TAU); g.fill();
      g.fillStyle = "rgba(255,255,255,.95)"; g.beginPath(); g.arc(4.9, s * 7.3 - 0.85, 0.55, 0, TAU); g.fill();
      g.strokeStyle = mix(look.base, "#000000", 0.35); g.lineWidth = 0.9; g.lineCap = "round"; g.beginPath(); g.moveTo(2.4, s * 5.2); g.quadraticCurveTo(5.6, s * 4.7, 8.6, s * 5.6); g.stroke();
      g.fillStyle = "#060404"; g.beginPath(); g.ellipse(12, s * 2, 0.75, 0.5, s * 0.7, 0, TAU); g.fill();
    }
  }, 8);
}
