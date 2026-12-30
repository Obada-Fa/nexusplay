// The main remote's swipe area in ArrowJam's menus: swipe to move, hold on to keep moving, tap for OK.
import type { RhythmKey } from "@/types/socket";
import { SwipeDetector } from "./swipe.ts";
import type { Dir } from "./types.ts";

/** slop: how far a tapping finger may wander. tap: longer than this and a finger is resting, not tapping.
 *  wait, travel: a finger that has moved less than `travel` for `wait` is holding, and then a step comes `every` so often. */
export const MENU = { slop: 16, tap: 800, travel: 8, wait: 500, every: 300 };

interface Finger { x: number; y: number; t: number; swipe: SwipeDetector; far: number; spoiled: boolean; dead: boolean }
export interface Timers { set: (fn: () => void, ms: number) => unknown; clear: (timer: unknown) => void }
const real: Timers = { set: (fn, ms) => setTimeout(fn, ms), clear: timer => clearTimeout(timer as ReturnType<typeof setTimeout>) };

export class MenuSwipe {
  private fingers = new Map<number, Finger>();
  /** The finger that swiped and is still down; only it can repeat. */
  private owner: number | null = null;
  private timer: unknown = null;
  /** While a finger still travels, it isn't holding yet: where it was when the wait last began. */
  private rest: { x: number; y: number; dir: Dir } | null = null;
  private send: (key: RhythmKey) => void;
  private may: () => boolean;
  private timers: Timers;
  /** may: false while the area must stay silent (paused, hidden, no connection). */
  constructor(send: (key: RhythmKey) => void, may: () => boolean = () => true, timers: Timers = real) { this.send = send; this.may = may; this.timers = timers; }

  /** t: event.timeStamp, here and below. */
  down(id: number, x: number, y: number, t: number) {
    let spoiled = false;
    // Two fingers never make an OK. One that has been resting (a thumb on the edge) doesn't count.
    for (const [other, f] of this.fingers) if (!f.dead && (other === this.owner || t - f.t <= MENU.tap)) { f.spoiled = true; spoiled = true; }
    this.fingers.set(id, { x, y, t, swipe: new SwipeDetector(x, y, t), far: 0, spoiled, dead: false });
  }
  move(id: number, x: number, y: number, t: number) {
    const dir = this.track(id, x, y, t);
    if (dir) { this.owner = id; this.step(dir); this.settle(x, y, dir); }
    else if (id === this.owner && this.rest && Math.hypot(x - this.rest.x, y - this.rest.y) >= MENU.travel) this.settle(x, y, this.rest.dir);
  }
  up(id: number, x: number, y: number, t: number) {
    const dir = this.track(id, x, y, t), f = this.fingers.get(id);
    this.cancel(id);
    if (!f || f.dead) return;
    if (dir) this.step(dir); // a flick so quick that only the lifting showed how far it went
    else if (!f.spoiled && f.far < MENU.slop && t - f.t <= MENU.tap) this.step("ok");
  }
  cancel(id: number) {
    this.fingers.delete(id);
    if (this.owner === id) this.halt();
  }
  /** Another screen came: fingers that are down do nothing any more until they are lifted. */
  reset() {
    this.halt();
    for (const f of this.fingers.values()) f.dead = true;
  }
  /** The page went away: forget every finger, their lifting may never be reported. */
  clear() { this.halt(); this.fingers.clear(); }

  /** The direction, at the one moment a finger becomes a swipe. */
  private track(id: number, x: number, y: number, t: number): Dir | null {
    const f = this.fingers.get(id);
    if (!f || f.dead) return null;
    f.far = Math.max(f.far, Math.abs(x - f.x), Math.abs(y - f.y));
    if (this.owner !== null) return null;
    return f.swipe.move(x, y, t)?.dir ?? null;
  }
  private step(key: RhythmKey) { if (this.may()) this.send(key); }
  private settle(x: number, y: number, dir: Dir) {
    if (this.timer !== null) this.timers.clear(this.timer);
    this.rest = { x, y, dir }; this.repeat(dir, MENU.wait);
  }
  private repeat(dir: Dir, ms: number) {
    this.timer = this.timers.set(() => {
      if (!this.may()) { this.reset(); return; }
      this.rest = null; this.send(dir); this.repeat(dir, MENU.every);
    }, ms);
  }
  private halt() {
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null; this.owner = null; this.rest = null;
  }
}
