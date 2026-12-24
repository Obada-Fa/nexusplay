import type { DashObstacle, DashParticle, DashStatus } from "@/types/socket";

/** World units: always 600 high, as wide as the screen's shape. One step() is 1/60 s. */
export const DASH = { height: 600, ground: 450, cube: 32, cubeX: 80, gravity: 0.75, jump: -13, scroll: 7, minGap: 220, maxGap: 420, retrySteps: 42 };
const COLORS = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899"];

/** How many consecutive take-off frames clear the whole group in a single jump. */
export function jumpWindow(group: Pick<DashObstacle, "x" | "width" | "height">[]): number {
  const half = DASH.cube / 2 - 4, end = Math.max(...group.map(o => o.x + o.width));
  let best = 0, run = 0;
  for (let start = 0; start < 60; start++) {
    // The group's left edge is `start` frames of scrolling ahead of the cube's front when it jumps.
    let y = 0, vy = DASH.jump, clear = true;
    for (let f = 1; clear; f++) {
      vy += DASH.gravity; y += vy;
      const front = (f - start) * DASH.scroll + group[0].x, back = front - half * 2;
      if (y >= 0) { clear = back >= end; break; }
      clear = !group.some(o => front > o.x && back < o.x + o.width && -y + 4 < o.height);
    }
    run = clear ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export class DashEngine {
  width = 1067;
  y = 0; // cube centre height above the ground line, negative is up
  vy = 0;
  grounded = true;
  running = true;
  score = 0;
  best = 0;
  newBest = false;
  hue = 0;
  retry = 0;
  jumper = "#ef4444";
  obstacles: DashObstacle[] = [];
  particles: DashParticle[] = [];
  private random: () => number;
  constructor(random: () => number = Math.random) { this.random = random; }

  reset() {
    Object.assign(this, { y: 0, vy: 0, grounded: true, running: true, score: 0, newBest: false, hue: 0, retry: 0 });
    this.obstacles = []; this.particles = [];
  }
  get canRetry() { return !this.running && this.retry <= 0; }
  /** A tap jumps, or starts the next run once the crash has been on screen for a moment. */
  tap(color?: string) {
    if (!this.running) { if (this.canRetry) this.reset(); return; }
    if (!this.grounded) return;
    if (color) this.jumper = color;
    this.vy = DASH.jump; this.grounded = false;
    for (let i = 0; i < 6; i++) this.spark(DASH.cubeX, DASH.ground, (this.random() - 0.5) * 4, -this.random() * 3, this.jumper, this.random() * 3 + 2);
  }
  private spark(x: number, y: number, vx: number, vy: number, color: string, size: number) { this.particles.push({ x, y, vx, vy, life: 1, color, size }); }

  step() {
    if (this.running) {
      if (!this.grounded) { this.vy += DASH.gravity; this.y += this.vy; }
      if (this.y >= 0) { this.y = 0; this.vy = 0; this.grounded = true; }
      for (const o of this.obstacles) o.x -= DASH.scroll;
      this.obstacles = this.obstacles.filter(o => o.x > -80);
      this.spawn();
      if (this.hits()) this.crash();
      else { this.score += 0.05; this.hue = (this.hue + 0.3) % 360; }
    } else if (this.retry > 0) this.retry--;
    for (const p of this.particles) { p.x += p.vx; p.y += p.vy; p.vy += 0.15; p.life -= 0.025; }
    this.particles = this.particles.filter(p => p.life > 0);
  }

  private hits() {
    const half = DASH.cube / 2 - 4, bottom = this.y - 4;
    return this.obstacles.some(o => DASH.cubeX + half > o.x && DASH.cubeX - half < o.x + o.width && bottom > -o.height);
  }
  private crash() {
    this.running = false; this.retry = DASH.retrySteps;
    const score = Math.floor(this.score);
    this.newBest = score > this.best; this.best = Math.max(this.best, score);
    for (let i = 0; i < 20; i++) this.spark(DASH.cubeX, DASH.ground + this.y - DASH.cube / 2, (this.random() - 0.5) * 10, (this.random() - 0.7) * 8, COLORS[Math.floor(this.random() * COLORS.length)], this.random() * 5 + 3);
  }
  private spawn() {
    const last = this.obstacles.at(-1), from = last ? last.x + last.width : this.width + 50;
    if (from >= this.width + 200) return;
    const r = this.random, count = r() < 0.3 ? 3 : r() < 0.5 ? 2 : 1, group: DashObstacle[] = [];
    let x = from + DASH.minGap + r() * (DASH.maxGap - DASH.minGap);
    for (let i = 0; i < count; i++) {
      const kind = r();
      const [type, width, height] = kind < 0.45 ? ["spike", 28 + r() * 12, 30 + r() * 30] as const
        : kind < 0.8 ? ["block", 24 + r() * 20, 30 + r() * 40] as const : ["tall", 14 + r() * 10, 50 + r() * 40] as const;
      const next = { x, type, width, height };
      // Never add an obstacle that makes the group impossible, or a frame-perfect jump.
      if (group.length && jumpWindow([...group, next]) < 4) break;
      group.push(next);
      x += width + 40 + r() * 40;
    }
    this.obstacles.push(...group);
  }

  status(playerId: string): DashStatus {
    return { playerId, running: this.running, score: Math.floor(this.score), best: this.best, newBest: this.newBest, canRetry: this.canRetry };
  }
}
