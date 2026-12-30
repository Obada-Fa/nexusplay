import DATA from "./models.json";
import { INK, mix } from "./figures";

/** The dot models that art/dots/dotify.py made from a Meshy file or from a simple built-in shape. */
const ALL = DATA as unknown as Record<string, { from: string; palette: string[]; s: number[]; m: number[]; l: number[] }>;
export type ModelName = "hq" | "refinery" | "barracks" | "tower" | "factory" | "soldier" | "tank" | "ship";
export type ModelSize = "s" | "m" | "l";
/** A model seen from one side: only the dots you can see, the far ones first. x to the right and y up, in dot steps. */
export interface Shape { n: number; x: Float32Array; y: Float32Array; /** 0 is the nation's own colour, otherwise 1 + the place in the palette. */ tint: Uint8Array; shade: Uint8Array; /** 0 at the ground to 1 at the top: the order it is built in. */ rank: Float32Array; palette: string[]; wide: number; high: number }
export const MODEL_OF = { hq: "hq", works: "refinery", barracks: "barracks", tower: "tower", factory: "factory", soldier: "soldier", tank: "tank" } as const;
/** How wide a model is in dots, per size. */
export const ACROSS: Record<ModelSize, number> = { s: 7, m: 11, l: 17 };
const LIGHT = [1, 0.84, 0.66], cache = new Map<string, Shape>(), tints = new Map<string, string[]>();

/** `yaw` turns the model around its own axis; buildings look best a little turned, and whatever moves looks left or right. */
export function shape(name: ModelName, size: ModelSize, yaw = -0.5): Shape {
  const key = `${name}${size}${yaw}`; let s = cache.get(key); if (s) return s;
  const m = ALL[name], d = m[size], c = Math.cos(yaw), k = Math.sin(yaw), n = d.length / 5, all: { x: number; y: number; z: number; tint: number; shade: number; rank: number }[] = [];
  for (let i = 0; i < n; i++) { const px = d[i * 5] / 2, py = d[i * 5 + 1] / 2, z = d[i * 5 + 2], xr = px * c - py * k, yr = px * k + py * c; all.push({ x: xr, y: z * 0.866 + yr * 0.5, z: -yr * 0.866 + z * 0.5, tint: d[i * 5 + 3] + 1, shade: d[i * 5 + 4], rank: n > 1 ? i / (n - 1) : 0 }); }
  // A dot right behind a nearer one is never seen: leaving those out saves about half of the drawing.
  all.sort((a, b) => b.z - a.z); const seen: typeof all = [];
  for (const p of all) if (!seen.some(q => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 0.2)) seen.push(p);
  seen.reverse(); let wide = 0, high = 0; for (const p of seen) { wide = Math.max(wide, Math.abs(p.x)); high = Math.max(high, p.y); }
  s = { n: seen.length, x: Float32Array.from(seen, p => p.x), y: Float32Array.from(seen, p => p.y), tint: Uint8Array.from(seen, p => p.tint), shade: Uint8Array.from(seen, p => p.shade), rank: Float32Array.from(seen, p => p.rank), palette: m.palette, wide: wide * 2 + 1.3, high: high + 1.3 };
  cache.set(key, s); return s;
}
/** The colours of a model for one nation: first the nation's own in three shades, then every palette colour in three shades. */
export function colours(s: Shape, own: string): string[] {
  const key = own + s.palette.join(""); let t = tints.get(key);
  if (!t) tints.set(key, t = [own, ...s.palette].flatMap((c, i) => LIGHT.map(l => l === 1 ? c : mix(c, i ? "#3a3340" : "#000000", 1 - l))));
  return t;
}
/** Draws a model on a canvas, standing on X/Y with `u` pixels per dot. `grow` below 1 shows it half built, from the ground up. */
export function drawModel(x: CanvasRenderingContext2D, s: Shape, X: number, Y: number, u: number, own: string, grow = 1, edge = 0.6) {
  const t = colours(s, own), r = u * 0.64;
  x.fillStyle = INK; x.beginPath(); for (let i = 0; i < s.n; i++) if (s.rank[i] <= grow) { const px = X + s.x[i] * u, py = Y - s.y[i] * u; x.moveTo(px + r + edge * u, py); x.arc(px, py, r + edge * u, 0, 7); } x.fill();
  for (let i = 0; i < s.n; i++) if (s.rank[i] <= grow) { x.fillStyle = t[s.tint[i] * 3 + s.shade[i]]; x.beginPath(); x.arc(X + s.x[i] * u, Y - s.y[i] * u, r, 0, 7); x.fill(); }
}
