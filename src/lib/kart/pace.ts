/** How sharp the picture is drawn: 1 is 1920 x 1080. */
export const SHARP = [1, 0.75, 0.55];
/** A picture later than this is one too few: a little under 50 a second. */
const LATE = 23, LOOK = 90;

/**
 * Watches how often the picture really comes. Too seldom, and it is drawn smaller; if that doesn't help, the screen
 * itself is that slow (some TVs show 30 a second), so it goes back and stays sharp.
 */
export class Pace {
  sharp = SHARP[0];
  private step = 0; private times: number[] = []; private before = 0; private done = false;
  /** Call with the milliseconds since the last picture. True: the sharpness has just changed. */
  frame(ms: number) {
    if (this.done || ms <= 0 || ms > 250) return false; // a pause or another tab says nothing
    this.times.push(ms); if (this.times.length < LOOK) return false;
    const usual = this.times.sort((a, b) => a - b)[LOOK >> 1]; this.times = [];
    if (this.before && usual > this.before * 0.9) { this.done = true; this.step--; } // that was no help
    else if (usual > LATE && this.step < SHARP.length - 1) { this.before = usual; this.step++; }
    else { this.before = 0; return false; }
    this.sharp = SHARP[this.step]; return true;
  }
}
