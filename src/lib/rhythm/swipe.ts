import type { Dir } from "./types.ts";

export const SWIPE = { distance: 24, ratio: 1.3 };
/** One finger. Counts once, at the moment the finger had moved far enough, not when it lifts. */
export class SwipeDetector {
  private done = false;
  private far = 0;
  private x: number;
  private y: number;
  private t: number;
  constructor(x: number, y: number, t: number) { this.x = x; this.y = y; this.t = t; }
  /** t: event.timeStamp, not the time the code runs. On plain http browsers hide in-between samples, so the crossing is worked out from two of them. */
  move(x: number, y: number, t: number): { dir: Dir; t: number } | null {
    if (this.done) return null;
    const dx = x - this.x, dy = y - this.y, ax = Math.abs(dx), ay = Math.abs(dy), far = Math.max(ax, ay), was = this.far, before = this.t;
    this.far = far; this.t = t;
    if (far < SWIPE.distance || far < Math.min(ax, ay) * SWIPE.ratio) return null;
    this.done = true;
    const part = far > was ? Math.max(0, Math.min(1, (SWIPE.distance - was) / (far - was))) : 1;
    return { dir: ax > ay ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down", t: before + (t - before) * part };
  }
}
