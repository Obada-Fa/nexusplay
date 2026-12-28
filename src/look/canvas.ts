import { LEAST } from "./fit.ts";
import { face, INK } from "./grounds.ts";

/** What the games in the console's look draw with. Sizes are units of a 1920 x 1080 picture (look.css). */
type Ctx = CanvasRenderingContext2D;

export function widthOf(g: Ctx, text: string, size: number) { g.font = face(size); return g.measureText(text).width; }
/** The text as it fits into `room`: smaller letters down to the smallest a TV may have, then cut off with "…". */
export function fitted(text: string, room: number, size: number, width: (text: string, size: number) => number, least = LEAST): { text: string; size: number } {
  const wide = width(text, size);
  if (wide <= room) return { text, size };
  const small = Math.max(Math.min(least, size), Math.floor(size * room / wide));
  if (width(text, small) <= room) return { text, size: small };
  const letters = [...new Intl.Segmenter().segment(text)].map(s => s.segment);
  while (letters.length > 1 && width(`${letters.join("").trimEnd()}…`, small) > room) letters.pop();
  return { text: `${letters.join("").trimEnd()}…`, size: small };
}
/** Writes on one line and says how wide it became. `y` is the bottom of the letters. */
export function write(g: Ctx, text: string, x: number, y: number, size: number, o: { align?: CanvasTextAlign; room?: number; color?: string; least?: number } = {}) {
  const fit = o.room === undefined ? { text, size } : fitted(text, o.room, size, (t, s) => widthOf(g, t, s), o.least);
  g.font = face(fit.size); g.textAlign = o.align ?? "left"; g.textBaseline = "alphabetic"; g.fillStyle = o.color ?? INK;
  g.fillText(fit.text, x, y);
  return g.measureText(fit.text).width;
}
/** A rectangle in the dark outline. The outline lies inside, so the picture is exactly as large as what it stands for. */
export function box(g: Ctx, x: number, y: number, w: number, h: number, fill: string, line = 10) {
  g.fillStyle = INK; g.fillRect(x, y, w, h);
  g.fillStyle = fill; g.fillRect(x + line, y + line, Math.max(0, w - 2 * line), Math.max(0, h - 2 * line));
}
/** Won rounds: filled and open circles, starting at `x`. */
export function pips(g: Ctx, won: number, of: number, x: number, y: number, r: number) {
  const n = Math.max(of, won);
  for (let i = 0; i < n; i++) {
    g.beginPath(); g.arc(x + r + i * pipStep(r), y, r - 2.5, 0, Math.PI * 2);
    g.lineWidth = 5; g.strokeStyle = g.fillStyle = INK; g.stroke(); if (i < won) g.fill();
  }
  return n * pipStep(r) - (pipStep(r) - 2 * r);
}
const pipStep = (r: number) => 2 * r + Math.round(r * 0.8);
