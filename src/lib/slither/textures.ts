// Everything in SlitherPlay that is painted once and then only copied onto the screen: the grass, what lies on it, and the skins of the snakes.
// All of it is made here from nothing, so the game needs no picture files. Browser only.
import type { Point } from "../../types/socket";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** Pixels that a sprite has for each unit of the map: enough for a 4K screen at the nearest view. */
const PX = 4;

function sheet(w: number, h: number) {
  const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h);
  return { c, g: c.getContext("2d")! };
}
/** The same numbers every time, so the lawn looks the same on every screen and after every reload. */
function dice(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ─── Colours ──────────────────────────────────────────────────────────────────
const parts = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
/** `t` of the way from one colour to the other. */
export function mix(a: string, b: string, t: number) {
  const x = parts(a), y = parts(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
const glass = (hex: string, alpha: number) => `rgba(${parts(hex).join(",")},${alpha})`;

// ─── The lawn ─────────────────────────────────────────────────────────────────
/** One square of grass is this many map units; it repeats without a seam. */
export const GRASS = 384;
/** The mean colour of the grass, for the first frame and for tests of what can be read on it. */
export const GRASS_TONE = "#47702f";
/** The square of grass in halving sizes, largest first: a far view copies a small one, which keeps it from flickering. */
let lawns: HTMLCanvasElement[] | null = null;
export function lawn(): HTMLCanvasElement[] {
  if (lawns) return lawns;
  const S = GRASS * 2, { c, g } = sheet(S, S), r = dice(7);
  /** Draws at every place where a thing near an edge comes in again on the other side. */
  const around = (x: number, y: number, reach: number, draw: (x: number, y: number) => void) => {
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx + reach > 0 && x + dx - reach < S && y + dy + reach > 0 && y + dy - reach < S) draw(x + dx, y + dy);
  };
  g.fillStyle = GRASS_TONE; g.fillRect(0, 0, S, S);
  // Lighter and darker places, as every lawn has.
  for (let i = 0; i < 80; i++) {
    const x = r() * S, y = r() * S, rad = 50 + r() * 130, tone = r() < 0.5 ? "#274a1b" : "#7fa344", strong = 0.12 + r() * 0.16;
    around(x, y, rad, (px, py) => { const fade = g.createRadialGradient(px, py, 0, px, py, rad); fade.addColorStop(0, glass(tone, strong)); fade.addColorStop(1, glass(tone, 0)); g.fillStyle = fade; g.fillRect(px - rad, py - rad, 2 * rad, 2 * rad); });
  }
  // Blades: many short bent strokes in the greens of real grass, the dark ones first.
  const greens = ["#294d1c", "#335c22", "#3f6e29", "#4c7f30", "#5b8f38", "#6c9f41", "#80b04d", "#9ac25f", "#b2cf74"];
  g.lineCap = "round";
  for (let i = 0; i < 21000; i++) {
    const x = r() * S, y = r() * S, len = 5 + r() * 12, a = -Math.PI / 2 + (r() - 0.5) * 2.2, curl = (r() - 0.5) * 0.9, shade = Math.min(greens.length - 1, Math.floor((i / 21000) * 6 + r() * 4));
    const wide = 0.9 + r() * 1.5, alpha = 0.5 + r() * 0.5;
    around(x, y, len + 2, (px, py) => {
      g.strokeStyle = greens[shade]; g.globalAlpha = alpha; g.lineWidth = wide;
      g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + Math.cos(a) * len * 0.55, py + Math.sin(a) * len * 0.55, px + Math.cos(a + curl) * len, py + Math.sin(a + curl) * len); g.stroke();
    });
  }
  // Clover and the odd dry blade.
  for (let i = 0; i < 260; i++) {
    const x = r() * S, y = r() * S, rad = 0.8 + r() * 1.3, tone = r() < 0.55 ? "#e9f0c8" : "#c9b36a";
    g.globalAlpha = 0.35 + r() * 0.4; g.fillStyle = tone; around(x, y, 3, (px, py) => { g.beginPath(); g.arc(px, py, rad, 0, TAU); g.fill(); });
  }
  g.globalAlpha = 1;
  lawns = [c];
  for (let size = S / 2; size >= 48; size /= 2) { const small = sheet(size, size); small.g.imageSmoothingQuality = "high"; small.g.drawImage(lawns[lawns.length - 1], 0, 0, size, size); lawns.push(small.c); }
  return lawns;
}

/**
 * What makes one part of the map look different from another, laid over the grass: dry and bare places, and shade.
 * One picture for the whole map, an eighth of its size; it is soft, so that is enough.
 */
const lands = new Map<string, HTMLCanvasElement>();
export function land(width: number, height: number): HTMLCanvasElement {
  const key = `${width} ${height}`, known = lands.get(key);
  if (known) return known;
  const W = width / 8, H = height / 8, { c, g } = sheet(W, H), r = dice(23);
  const blot = (x: number, y: number, rad: number, tone: string, strong: number) => { const fade = g.createRadialGradient(x, y, 0, x, y, rad); fade.addColorStop(0, glass(tone, strong)); fade.addColorStop(0.55, glass(tone, strong * 0.6)); fade.addColorStop(1, glass(tone, 0)); g.fillStyle = fade; g.fillRect(x - rad, y - rad, 2 * rad, 2 * rad); };
  for (let i = 0; i < 34; i++) { // Shade, and places in the sun.
    const x = r() * W, y = r() * H, sun = r() < 0.4;
    for (let n = 0; n < 4; n++) blot(x + (r() - 0.5) * 70, y + (r() - 0.5) * 50, 26 + r() * 46, sun ? "#c9dc7c" : "#10260f", sun ? 0.13 : 0.26);
  }
  for (let i = 0; i < 22; i++) { // Dry grass, and bare earth in the middle of the largest.
    const x = r() * W, y = r() * H, big = r() < 0.4;
    for (let n = 0; n < (big ? 9 : 5); n++) blot(x + (r() - 0.5) * (big ? 80 : 40), y + (r() - 0.5) * (big ? 56 : 30), 14 + r() * (big ? 34 : 20), r() < 0.6 ? "#a58b4c" : "#8a6c3c", 0.3 + r() * 0.22);
    if (big) for (let n = 0; n < 3; n++) blot(x + (r() - 0.5) * 30, y + (r() - 0.5) * 20, 9 + r() * 12, "#6f5330", 0.5);
  }
  lands.set(key, c);
  return c;
}

// ─── Small things ─────────────────────────────────────────────────────────────
/** A picture and how large it is on the map. It is drawn with its middle on the spot. */
export interface Sprite { c: HTMLCanvasElement; w: number; h: number }
/** `w`, `h`: map units. `paint` draws in map units, with (0, 0) in the middle. */
function sprite(w: number, h: number, paint: (g: Ctx) => void): Sprite {
  const { c, g } = sheet(w * PX, h * PX);
  g.scale(PX, PX); g.translate(w / 2, h / 2); paint(g);
  return { c, w, h };
}
/** Draws a sprite with its middle at the point, `scale` times its size. */
export function put(ctx: Ctx, s: Sprite, x: number, y: number, scale = 1) { ctx.drawImage(s.c, x - s.w * scale / 2, y - s.h * scale / 2, s.w * scale, s.h * scale); }

/** The light comes from the upper left, so everything throws its shadow to the lower right. */
function shadow(g: Ctx, x: number, y: number, rx: number, ry: number, strong = 0.34) {
  const fade = g.createRadialGradient(x, y, 0, x, y, rx); fade.addColorStop(0, `rgba(0,0,0,${strong})`); fade.addColorStop(0.6, `rgba(0,0,0,${strong * 0.7})`); fade.addColorStop(1, "rgba(0,0,0,0)");
  g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y); g.fillStyle = fade; g.beginPath(); g.arc(x, y, rx, 0, TAU); g.fill(); g.restore();
}
/** A round thing with light on it. */
function ball(g: Ctx, x: number, y: number, r: number, tone: string) {
  const fade = g.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.08, x, y, r);
  fade.addColorStop(0, mix(tone, "#ffffff", 0.62)); fade.addColorStop(0.32, tone); fade.addColorStop(1, mix(tone, "#000000", 0.55));
  g.fillStyle = fade; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}

const berry = (tone: string) => sprite(16, 16, g => {
  shadow(g, 1.6, 2.4, 6, 5);
  ball(g, 0, 0, 4.8, tone);
  g.strokeStyle = "#3b2a14"; g.lineWidth = 0.9; g.lineCap = "round"; g.beginPath(); g.moveTo(0.3, -4.2); g.quadraticCurveTo(0.8, -6.4, 2.6, -6.8); g.stroke();
  g.fillStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.arc(-1.7, -1.9, 0.95, 0, TAU); g.fill();
});
const mushroom = () => sprite(18, 18, g => {
  shadow(g, 1.8, 2.6, 7, 5.6);
  const cap = g.createRadialGradient(-1.6, -1.8, 0.5, 0, 0, 5.8); cap.addColorStop(0, "#fff6e2"); cap.addColorStop(0.55, "#e9cfa0"); cap.addColorStop(1, "#a9824e");
  g.fillStyle = cap; g.beginPath(); g.arc(0, 0, 5.8, 0, TAU); g.fill();
  g.fillStyle = "rgba(120,80,40,.55)"; for (const [x, y, r] of [[1.6, 0.8, 1], [-2, 1.6, 0.7], [0.4, -2.4, 0.8], [2.8, -1.6, 0.55]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
});
const acorn = () => sprite(16, 18, g => {
  shadow(g, 1.6, 2.6, 6, 5.4);
  g.save(); g.rotate(0.5);
  const nut = g.createLinearGradient(-4, 0, 4, 0); nut.addColorStop(0, "#d9a25a"); nut.addColorStop(0.45, "#b9772f"); nut.addColorStop(1, "#6e4217");
  g.fillStyle = nut; g.beginPath(); g.ellipse(0, 1.2, 3.9, 5.2, 0, 0, TAU); g.fill();
  g.fillStyle = "#6b4a25"; g.beginPath(); g.ellipse(0, -2.4, 4.4, 2.8, 0, Math.PI, TAU); g.fill(); g.fillRect(-4.4, -2.6, 8.8, 1.2);
  g.strokeStyle = "#4a3218"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -5); g.lineTo(0.4, -6.8); g.stroke();
  g.fillStyle = "rgba(255,240,210,.55)"; g.beginPath(); g.ellipse(-1.6, 0.6, 0.8, 2, 0, 0, TAU); g.fill();
  g.restore();
});
/** The large bite, worth five: a field mouse. It looks to the right; whoever draws it turns it. */
const mouse = () => sprite(34, 22, g => {
  shadow(g, 0.5, 1, 14, 9.5); // Nearly under it: the mouse is turned every way, and its shadow with it.
  g.strokeStyle = "#c9a093"; g.lineWidth = 1.3; g.lineCap = "round"; g.beginPath(); g.moveTo(-8, 0.5); g.bezierCurveTo(-12, 4, -14, -4, -16, 1); g.stroke();
  const fur = g.createRadialGradient(-2, -2.4, 1, 0, 0, 9); fur.addColorStop(0, "#c2ad94"); fur.addColorStop(0.6, "#8f7a64"); fur.addColorStop(1, "#54463a");
  g.fillStyle = fur; g.beginPath(); g.ellipse(-1, 0, 8, 5.6, 0, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(3, -4.2); g.quadraticCurveTo(11, -3.4, 12.6, 0); g.quadraticCurveTo(11, 3.4, 3, 4.2); g.closePath(); g.fill();
  for (const y of [-4.2, 4.2]) { g.fillStyle = "#6b5a4b"; g.beginPath(); g.arc(4.6, y, 2.7, 0, TAU); g.fill(); g.fillStyle = "#e3b2a8"; g.beginPath(); g.arc(4.8, y, 1.7, 0, TAU); g.fill(); }
  g.fillStyle = "#14100c"; for (const y of [-1.9, 1.9]) { g.beginPath(); g.arc(9, y, 0.75, 0, TAU); g.fill(); }
  g.fillStyle = "#e7a3a0"; g.beginPath(); g.arc(12.5, 0, 0.8, 0, TAU); g.fill();
});
/** What is left where a snake ended: pieces in its colour. */
const piece = (tone: string) => sprite(20, 20, g => {
  shadow(g, 1.8, 2.8, 8, 6.6);
  g.fillStyle = mix(tone, "#000000", 0.62); g.beginPath(); g.arc(0, 0, 6.6, 0, TAU); g.fill();
  ball(g, 0, 0, 5.4, tone);
});
const crate = () => sprite(56, 56, g => {
  shadow(g, 3.5, 5, 27, 24, 0.42);
  const S = 20;
  g.fillStyle = "#3b2612"; g.fillRect(-S - 1.2, -S - 1.2, 2 * S + 2.4, 2 * S + 2.4);
  const r = dice(5), boards = ["#b98444", "#a9743a", "#c08d4c", "#b07c40", "#a26e36"];
  for (let i = 0; i < 5; i++) { // Boards, each with its own grain.
    const x = -S + i * 8;
    g.fillStyle = boards[i]; g.fillRect(x + 0.35, -S, 7.3, 2 * S);
    g.strokeStyle = "rgba(70,40,15,.35)"; g.lineWidth = 0.35;
    for (let n = 0; n < 5; n++) { const gx = x + 1 + r() * 6; g.beginPath(); g.moveTo(gx, -S); g.bezierCurveTo(gx + (r() - 0.5) * 2, -S / 2, gx + (r() - 0.5) * 2, S / 2, gx + (r() - 0.5), S); g.stroke(); }
  }
  // The frame on top of the boards, with a brace from corner to corner.
  const frame = (x: number, y: number, w: number, h: number) => { g.fillStyle = "#8b5e2c"; g.fillRect(x, y, w, h); g.fillStyle = "rgba(255,225,170,.28)"; g.fillRect(x, y, w, 0.9); g.fillStyle = "rgba(40,20,5,.35)"; g.fillRect(x, y + h - 0.9, w, 0.9); };
  g.save(); g.rotate(Math.PI / 4); frame(-S * 1.32, -2.6, S * 2.64, 5.2); g.restore();
  frame(-S, -S, 2 * S, 5.4); frame(-S, S - 5.4, 2 * S, 5.4);
  g.fillStyle = "#8b5e2c"; g.fillRect(-S, -S, 5.4, 2 * S); g.fillRect(S - 5.4, -S, 5.4, 2 * S);
  g.fillStyle = "rgba(255,225,170,.22)"; g.fillRect(-S, -S, 0.9, 2 * S); g.fillStyle = "rgba(40,20,5,.3)"; g.fillRect(S - 0.9, -S, 0.9, 2 * S);
  g.fillStyle = "#2a2a2a"; for (const x of [-S + 2.7, S - 2.7]) for (const y of [-S + 2.7, S - 2.7]) { g.beginPath(); g.arc(x, y, 1.05, 0, TAU); g.fill(); }
  // A question mark, stencilled on, a little worn.
  g.fillStyle = "#f6e7c1"; g.beginPath(); g.arc(0, 0, 10.4, 0, TAU); g.fill();
  g.strokeStyle = "#3b2612"; g.lineWidth = 1.2; g.stroke();
  g.fillStyle = "#2b1b0c"; g.font = `900 17px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("?", 0, 0.9);
});
const bomb = () => sprite(34, 34, g => {
  shadow(g, 2, 3.2, 14, 11, 0.4);
  g.fillStyle = "#23272b";
  for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * TAU / 8 + 0.2); g.beginPath(); g.moveTo(7.4, -2.2); g.lineTo(13, -0.9); g.lineTo(13, 0.9); g.lineTo(7.4, 2.2); g.closePath(); g.fill(); g.restore(); }
  const steel = g.createRadialGradient(-3.2, -3.6, 0.8, 0, 0, 9.4); steel.addColorStop(0, "#aab3ba"); steel.addColorStop(0.35, "#5d666d"); steel.addColorStop(1, "#15181b");
  g.fillStyle = steel; g.beginPath(); g.arc(0, 0, 9.2, 0, TAU); g.fill();
  g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = 0.7; g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.stroke();
  g.fillStyle = "#0c0d0e"; g.beginPath(); g.arc(0, 0, 3.3, 0, TAU); g.fill();
});
/** What a blast leaves on the grass for a while. */
const scorch = () => sprite(150, 150, g => {
  const r = dice(3), burn = g.createRadialGradient(0, 0, 4, 0, 0, 70); burn.addColorStop(0, "rgba(14,10,6,.78)"); burn.addColorStop(0.45, "rgba(24,17,9,.5)"); burn.addColorStop(1, "rgba(30,22,10,0)");
  g.fillStyle = burn; g.beginPath(); g.arc(0, 0, 70, 0, TAU); g.fill();
  g.fillStyle = "rgba(10,7,4,.5)"; for (let i = 0; i < 40; i++) { const a = r() * TAU, d = 18 + r() * 44; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 1 + r() * 3.2, 0, TAU); g.fill(); }
});
/** A stone: no two alike. */
const stone = (seed: number, size: number) => sprite(size * 2.6, size * 2.6, g => {
  const r = dice(seed), n = 9, at = Array.from({ length: n }, (_, i) => { const a = i / n * TAU, d = size * (0.72 + r() * 0.34); return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.8 }; });
  const shape = () => { g.beginPath(); for (let i = 0; i <= n; i++) { const p = at[i % n], q = at[(i + 1) % n], mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2; if (i === 0) g.moveTo(mx, my); else g.quadraticCurveTo(p.x, p.y, mx, my); } g.closePath(); };
  shadow(g, size * 0.16, size * 0.3, size * 1.18, size * 0.92, 0.4);
  const rock = g.createLinearGradient(-size, -size, size, size); rock.addColorStop(0, "#c9c6bb"); rock.addColorStop(0.5, "#8f8c82"); rock.addColorStop(1, "#4f4c45");
  g.fillStyle = rock; shape(); g.fill();
  g.save(); shape(); g.clip();
  g.fillStyle = "rgba(40,38,34,.3)"; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc((r() - 0.5) * 2 * size, (r() - 0.5) * 1.6 * size, 0.4 + r() * 0.9, 0, TAU); g.fill(); }
  g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = size * 0.14; shape(); g.stroke();
  g.restore();
});
const leaf = (seed: number) => sprite(22, 22, g => {
  const r = dice(seed), tone = ["#b5822e", "#9a5b22", "#c9a13b", "#7d6a2c"][Math.floor(r() * 4)];
  g.rotate(r() * TAU);
  shadow(g, 0.8, 1.4, 8, 4, 0.22);
  const blade = g.createLinearGradient(0, -4, 0, 4); blade.addColorStop(0, mix(tone, "#ffffff", 0.22)); blade.addColorStop(1, mix(tone, "#000000", 0.3));
  g.fillStyle = blade; g.beginPath(); g.moveTo(-8, 0); g.quadraticCurveTo(0, -5.6, 8, 0); g.quadraticCurveTo(0, 5.6, -8, 0); g.fill();
  g.strokeStyle = "rgba(60,35,10,.55)"; g.lineWidth = 0.5; g.beginPath(); g.moveTo(-8, 0); g.lineTo(9.6, 0); for (const x of [-4, -1, 2, 5]) { g.moveTo(x, 0); g.lineTo(x + 2, -2.4); g.moveTo(x, 0); g.lineTo(x + 2, 2.4); } g.stroke();
});

/** What lies on the map, by name; each is painted when it is first wanted. */
const made = new Map<string, Sprite>();
function once(key: string, make: () => Sprite) { let s = made.get(key); if (!s) made.set(key, s = make()); return s; }
/** Small food has the engine's five colours; here each is something a snake might find on a lawn. */
const BITES: Record<string, () => Sprite> = {
  "#ff7ca9": () => berry("#d3202f"), "#ffbd69": () => berry("#f07a16"), "#a78bfa": () => berry("#5b68d8"), "#69caff": mushroom, "#66f5c1": acorn,
};
export const SPRITES = {
  bite: (color: string) => once(`bite ${color}`, BITES[color] ?? (() => berry("#d3202f"))),
  mouse: () => once("mouse", mouse),
  piece: (color: string) => once(`piece ${color}`, () => piece(skin(color).base)),
  crate: () => once("crate", crate),
  bomb: () => once("bomb", bomb),
  scorch: () => once("scorch", scorch),
  /** `n`: any whole number; the same one is always the same thing. */
  litter: (n: number) => once(`litter ${n % 9}`, () => n % 9 < 5 ? stone(n % 9 + 11, 5 + (n % 9) * 2.2) : leaf(n % 9)),
};

// ─── Skins ────────────────────────────────────────────────────────────────────
export type Marking = "rings" | "bands" | "saddles" | "diamonds" | "stripe" | "speckles";
/** A snake's colours, made from its player's colour, and the kind of marks on its back. */
export interface Skin { base: string; rim: string; dark: string; pale: string; marking: Marking }
/** The room's eight colours in the server's order, each as a different kind of snake. Anything else: by its own letters. */
const MARKINGS: Record<string, Marking> = {
  "#ff5a5f": "rings", "#3b9dff": "stripe", "#ffe14d": "saddles", "#2ed573": "diamonds", "#b66dff": "bands", "#ff9416": "saddles", "#f1f5f9": "speckles", "#ff6fd0": "diamonds",
  "#c9cdb8": "saddles", "#bfae8e": "diamonds", "#a9b8a4": "bands", "#d9cba6": "diamonds",
};
const ORDER: Marking[] = ["diamonds", "bands", "saddles", "speckles", "stripe", "rings"];
/** Wild snakes have the earth colours of real ones, whatever the engine calls them. */
const WILD: Record<string, string> = { "#c9cdb8": "#8a7a52", "#bfae8e": "#9c6b3c", "#a9b8a4": "#6f7b4c", "#d9cba6": "#b59a62" };
/** A player's colour is brought a little way to this, so a snake has the colour of an animal and not of paint, and is still theirs. */
export const TAME = "#5a4a2a";
const skins = new Map<string, Skin>();
export function skin(color: string): Skin {
  let s = skins.get(color);
  if (s) return s;
  const key = color.toLowerCase(), tone = WILD[key] ?? mix(key, TAME, 0.22);
  let sum = 0; for (const ch of key) sum += ch.charCodeAt(0);
  skins.set(color, s = { base: tone, rim: mix(tone, "#000000", 0.7), dark: mix(tone, "#0d0a06", 0.72), pale: mix(tone, "#f6e6b4", 0.8), marking: MARKINGS[key] ?? ORDER[sum % ORDER.length] });
  return s;
}

/** Scales, as a pattern to stroke a body with: rows of small arcs, each row shifted by half a scale, each scale about 4 map units wide. */
let scaly: HTMLCanvasElement | null = null;
const patterns = new WeakMap<Ctx, CanvasPattern>();
export function scales(ctx: Ctx): CanvasPattern | null {
  let p = patterns.get(ctx);
  if (p) return p;
  if (!scaly) {
    const S = 40, { c, g } = sheet(S, S); scaly = c;
    for (const [tone, shift, wide] of [["rgba(0,0,0,.6)", 0, 1.5], ["rgba(255,255,255,.3)", -1.3, 1]] as const) {
      g.strokeStyle = tone; g.lineWidth = wide;
      for (let row = -1; row < 5; row++) for (let col = -1; col < 5; col++) { const x = col * 10 + (row % 2 ? 5 : 0), y = row * 10 + shift; g.beginPath(); g.arc(x + 5, y, 5.4, 0.12 * Math.PI, 0.88 * Math.PI); g.stroke(); }
    }
  }
  const made = ctx.createPattern(scaly, "repeat");
  if (!made) return null;
  made.setTransform(new DOMMatrix([0.42, 0, 0, 0.42, 0, 0]));
  patterns.set(ctx, p = made);
  return p;
}

/** Where a blast went off, for the mark it leaves. */
export interface Burn extends Point { at: number }
