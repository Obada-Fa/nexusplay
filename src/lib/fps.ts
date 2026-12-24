/** Frame rate since the game started. The first second is skipped (loading), pauses and hidden tabs don't count. */
export class FpsMeter {
  current = 0; average = 0; worst = 0; longest = 0;
  private last = 0; private skip = 1000; private frames = 0; private time = 0;
  private second = 0; private inSecond = 0;

  /** Forgets the previous frame, so the time in between isn't counted. */
  pause() { this.last = 0; this.second = 0; this.inSecond = 0; }

  /** Call once per animation frame with its time in ms. Worst is the slowest full second, longest the longest single frame in ms. */
  frame(now: number) {
    const dt = this.last ? now - this.last : 0;
    this.last = now;
    if (dt <= 0) return;
    if (this.skip > 0) { this.skip -= dt; return; }
    this.frames++; this.time += dt; this.inSecond++; this.second += dt;
    this.longest = Math.max(this.longest, dt);
    this.average = this.frames * 1000 / this.time;
    if (this.second >= 1000) {
      this.current = this.inSecond * 1000 / this.second;
      this.worst = this.worst ? Math.min(this.worst, this.current) : this.current;
      this.second = 0; this.inSecond = 0;
    }
  }
}
