import { W, H } from "./terrain.ts";

// How WormBlitz is laid out on the shared screen. Lengths are units of a 1920 x 1080 picture unless they say otherwise.

/** The strip under the battle: every team's name and health, and the weapon. */
export const STRIP = 138;
/** What a keyboard team chooses its weapon from, above the strip. */
export const TRAY = 176;

/** How many units one of the engine's is while following somebody. As much of the battle is seen as under the old bar: 487 of the engine's units from top to bottom at 16:9. */
export const near = (w: number) => Math.min(w / 992, 2.2);
export const far = (w: number, h: number) => Math.min(w / W, h / (H * 0.8));

/** The engine shouts; the console doesn't. Names keep their letters. */
export function calm(text: string) { return text === text.toUpperCase() && /[A-Z]{3}/.test(text) ? text[0] + text.slice(1).toLowerCase() : text; }
/** Without pictures from an emoji font: the console draws its own. */
export const plain = (text: string) => text.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").trim();
/** The banner that opens each turn only says what the tab says. */
export const opensTurn = (banner: string, team: string, worm: string) => banner === `${team} — ${worm}`;

export interface Label { x: number; y: number; w: number; h: number }
const over = (a: Label, b: Label, gap = 4) => Math.abs(a.x - b.x) * 2 < a.w + b.w + 2 * gap && Math.abs(a.y - b.y) * 2 < a.h + b.h + 2 * gap;
/** Labels stand above their worms; where two would cover each other, the later one moves up. `x`, `y`: their middles. */
export function stack(labels: Label[]): Label[] {
  const done: Label[] = [];
  for (const l of labels) {
    const at = { ...l };
    for (let i = 0; i <= done.length; i++) { const hit = done.find(d => over(at, d)); if (!hit) break; at.y = hit.y - (hit.h + at.h) / 2 - 5; }
    done.push(at);
  }
  return done;
}
export const free = (l: Label, others: Label[]) => !others.some(o => over(l, o));

export interface Edge { x: number; y: number; side: "left" | "right" | "top" | "bottom" }
/** Where on the edge of the picture something outside it is pointed at, or null when it can be seen. `box`: where a pointer may stand. */
export function edgeOf(x: number, y: number, w: number, h: number, box: { left: number; right: number; top: number; bottom: number }): Edge | null {
  const out = { left: -x, right: x - w, top: -y, bottom: y - h }, side = (Object.keys(out) as Edge["side"][]).reduce((a, b) => out[b] > out[a] ? b : a);
  if (out[side] <= 0) return null;
  const cx = Math.max(box.left, Math.min(box.right, x)), cy = Math.max(box.top, Math.min(box.bottom, y));
  return { side, x: side === "left" ? box.left : side === "right" ? box.right : cx, y: side === "top" ? box.top : side === "bottom" ? box.bottom : cy };
}
