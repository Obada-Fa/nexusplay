// What fingers on the phone's betting table mean, without React or a screen, so it can be tested.
// One finger bets when it lifts. On the zoomed table a quick drag moves it, and holding still first lets the finger slide to its bet.
// Two fingers zoom and never bet. Twice on the zoomed table goes back to the whole table, and leaves no bet.
import { HIGH, WIDE, betAt, spot } from "./table.js";
import type { BetId } from "./types.ts";

/** How far the table is zoomed in and moved, in pixels. */
export interface View { k: number; x: number; y: number }
/** The room for the table in pixels. `up`: 0 is at the top; else the table lies down, with 0 on the left. */
export interface Box { w: number; h: number; up: boolean }

export const WHOLE: View = { k: 1, x: 0, y: 0 };
export const MOST_ZOOM = 3.2;
/** A finger that moved less than this many pixels has not moved. */
export const SLOP = 10;
/** Milliseconds: a finger that rests this long on the zoomed table aims; a second tap within this time makes a double-tap. */
export const HOLD_MS = 260, DOUBLE_MS = 280;
/** After a double-tap: a third tap was meant for the zoomed table, not for what is under the finger now. */
export const QUIET_MS = 400;
/** How far apart the two taps of a double-tap may be, and how many pixels beside a line still mean the line. */
const SAME = 32, LINE = 13;

/** The bet under a point of the screen, or null beside the table. */
export function betUnder(px: number, py: number, view: View, box: Box): BetId | null {
  const u = (px - view.x) / (view.k * box.w), v = (py - view.y) / (view.k * box.h);
  // How much of a cell counts as its line: the same width for a finger at every zoom, but there is always a middle left for the number.
  const near = (cell: number) => Math.min(.3, Math.max(.16, LINE / (cell * view.k)));
  return box.up ? betAt(v * WIDE, (1 - u) * HIGH, near(box.h / WIDE), near(box.w / HIGH)) : betAt(u * WIDE, v * HIGH, near(box.w / WIDE), near(box.h / HIGH));
}
/** Where a bet is drawn, in parts (0 to 1) of the table: its middle and its size. */
export function placeOf(bet: BetId, up: boolean) {
  const { x, y, w, h } = spot(bet);
  return up ? { x: 1 - y / HIGH, y: x / WIDE, w: h / HIGH, h: w / WIDE } : { x: x / WIDE, y: y / HIGH, w: w / WIDE, h: h / HIGH };
}
/** The table always fills its room, and is never larger than the most. */
export function within({ k, x, y }: View, { w, h }: Box): View {
  const z = Math.min(MOST_ZOOM, Math.max(1, k));
  return { k: z, x: Math.min(0, Math.max(w - w * z, x)), y: Math.min(0, Math.max(h - h * z, y)) };
}

interface Finger { x: number; y: number; x0: number; y0: number }
interface Deps {
  /** The bet that would be made now, or null. */
  aim: (bet: BetId | null) => void;
  bet: (bet: BetId) => void;
  /** `smooth`: a jump the eye should be able to follow. */
  view: (view: View, smooth: boolean) => void;
  now?: () => number;
}

export class TableTouch {
  view = WHOLE;
  private box: Box = { w: 1, h: 1, up: true };
  private fingers = new Map<number, Finger>();
  /** `tap`: may still become a drag. `aim`: slides over the bets. `second`: the second tap of two. `off`: means nothing until every finger is up. */
  private mode: "off" | "tap" | "aim" | "second" | "drag" | "pinch" = "off";
  private aimed: BetId | null = null;
  /** A tap on the zoomed table waits here until it can't be the first of a double-tap any more. */
  private waiting: { bet: BetId | null; x: number; y: number } | null = null;
  private quiet = 0;
  private betTimer?: ReturnType<typeof setTimeout>; private holdTimer?: ReturnType<typeof setTimeout>;
  private now: () => number;
  private deps: Deps;
  constructor(deps: Deps) { this.deps = deps; this.now = deps.now ?? (() => performance.now()); }

  /** The table got another size, or the phone was turned: whole again, and whatever the fingers were doing is over. */
  resize(box: Box) { this.stop(); this.box = box; this.show(WHOLE, false); }
  /** Nothing is bet any more: the round is over or the screen is gone. */
  stop() {
    clearTimeout(this.betTimer); clearTimeout(this.holdTimer);
    this.waiting = null; this.mode = "off"; this.fingers.clear(); this.aim(null);
  }

  down(id: number, x: number, y: number) {
    if (this.fingers.has(id)) return;
    this.fingers.set(id, { x, y, x0: x, y0: y });
    if (this.fingers.size > 1) {
      // Zooming. The first finger didn't mean a bet, and neither did a tap just before it.
      this.drop(); this.rest(); this.aim(null); this.mode = "pinch";
      return;
    }
    if (this.now() < this.quiet) { this.mode = "off"; return; }
    const first = this.waiting;
    if (first && Math.hypot(x - first.x, y - first.y) <= SAME) { clearTimeout(this.betTimer); this.mode = "second"; }
    else { this.place(); this.mode = this.view.k > 1 ? "tap" : "aim"; this.aimAt(x, y); }
    if (this.mode !== "aim") this.holdTimer = setTimeout(() => { this.place(); this.mode = "aim"; this.aimAt(x, y); }, HOLD_MS);
  }
  move(id: number, x: number, y: number) {
    const f = this.fingers.get(id);
    if (!f) return;
    const [dx, dy] = [x - f.x, y - f.y];
    if (this.mode === "pinch") { this.pinch(id, x, y); return; }
    f.x = x; f.y = y;
    if (this.mode === "aim") this.aimAt(x, y);
    else if (this.mode === "drag") this.show({ ...this.view, x: this.view.x + dx, y: this.view.y + dy }, false);
    else if ((this.mode === "tap" || this.mode === "second") && Math.hypot(x - f.x0, y - f.y0) > SLOP) {
      // The tap before this drag was a whole tap: it counts.
      this.rest(); this.place(); this.aim(null); this.mode = "drag";
      this.show({ ...this.view, x: this.view.x + x - f.x0, y: this.view.y + y - f.y0 }, false);
    }
  }
  up(id: number, x: number, y: number) {
    this.move(id, x, y);
    if (!this.fingers.delete(id)) return;
    this.rest();
    const { mode, aimed } = this;
    if (mode === "pinch" || this.fingers.size) return this.lifted();
    this.mode = "off";
    if (mode === "second") { this.drop(); this.aim(null); this.quiet = this.now() + QUIET_MS; this.show(WHOLE, true); }
    else if (mode === "tap") {
      // Stays lit until it counts.
      this.waiting = { bet: aimed, x, y }; this.betTimer = setTimeout(() => this.place(), DOUBLE_MS);
    } else if (mode === "aim") { this.aim(null); if (aimed) this.deps.bet(aimed); }
  }
  /** The system took the finger away (a call, a notification): it bets nothing. */
  cancel(id: number) {
    if (!this.fingers.delete(id)) return;
    this.rest();
    if (this.mode === "pinch" || this.fingers.size) return this.lifted();
    if (this.mode === "second") this.place();
    this.mode = "off"; this.aim(null);
  }

  /** One finger of a pinch is up: what is left may move the table, but never bets. */
  private lifted() {
    if (this.fingers.size > 1) return;
    this.mode = this.fingers.size && this.view.k > 1 ? "drag" : "off";
    if (this.view.k < 1.12) { this.mode = "off"; this.show(WHOLE, true); }
  }
  private pinch(id: number, x: number, y: number) {
    const pair = [...this.fingers.values()].slice(0, 2), f = this.fingers.get(id)!;
    const measure = () => ({ x: (pair[0].x + pair[1].x) / 2, y: (pair[0].y + pair[1].y) / 2, far: Math.max(20, Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y)) });
    const was = measure(); f.x = x; f.y = y; const is = measure(), { view } = this;
    // What was between the fingers stays between them.
    const k = Math.min(MOST_ZOOM, Math.max(1, view.k * is.far / was.far)), grow = k / view.k;
    this.show({ k, x: is.x - (was.x - view.x) * grow, y: is.y - (was.y - view.y) * grow }, false);
  }
  /** The waiting tap counts now. */
  private place() {
    const tap = this.waiting; if (!tap) return;
    this.drop(); this.aim(null);
    if (tap.bet) this.deps.bet(tap.bet);
  }
  private drop() { clearTimeout(this.betTimer); this.waiting = null; }
  private rest() { clearTimeout(this.holdTimer); }
  private aimAt(x: number, y: number) {
    const { w, h } = this.box;
    this.aim(x < 0 || y < 0 || x > w || y > h ? null : betUnder(x, y, this.view, this.box));
  }
  private aim(bet: BetId | null) { if (bet !== this.aimed) { this.aimed = bet; this.deps.aim(bet); } }
  private show(view: View, smooth: boolean) { this.view = within(view, this.box); this.deps.view(this.view, smooth); }
}
