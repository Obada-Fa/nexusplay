import type { DashObstacle, DashParticle, DashStatus, Player } from "@/types/socket";
import type { OnSound } from "@/lib/sound/effects";

/** World units: always 600 high, as wide as the screen's shape. One step() is 1/60 s. */
export const DASH = { height: 600, ground: 450, cube: 32, cubeX: 80, gravity: 0.75, jump: -13, scroll: 7, retrySteps: 42,
  /** Frames a jump lasts: after this many steps the cube is on the ground again. */
  air: 34,
  /** At least this many frames (at 60 a second) to start every jump, at the start and at full difficulty. */
  window: [12, 9],
  /** Frames a group's window may be above that, at the start; later the groups are stretched until it is gone. */
  slack: 10,
  /** Solo, frames from one group to the next, at the start and at full difficulty (reached after `RACE.hardAt`). */
  gapEasy: [48, 66], gapHard: [42, 56] };
/** Race rules. Speed goes up for the whole round, so rounds end; `maxSteps` and `maxRounds` are the backstops. */
export const RACE = {
  wins: 3, maxRounds: 15, maxSteps: 90 * 60, startSpeed: 6.5, topSpeed: 16, speedUp: 0.12 / 60,
  firstCountdown: 300, countdown: 180, rolling: 120, roundOver: 170, rematch: 70, tapBuffer: 6,
  /** Frames from one group to the next, at the start and at full difficulty. */
  gapEasy: [52, 88], gapHard: [44, 62], hardAt: 45 * 60,
} as const;
const COLORS = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899"];

/** Half the width of the cube's hit box; it is also this much short of the drawn cube at the bottom. */
const HALF = DASH.cube / 2 - 4, FOOT = 4;
type Shape = Pick<DashObstacle, "x" | "width" | "height"> & { type?: DashObstacle["type"] };

/**
 * Whether a cube at height `y` (0 on the ground, negative in the air) hits the obstacle standing at `x`.
 * A spike is the triangle that is drawn, not the rectangle around it, and the hit box is smaller than the drawn cube.
 */
export function touches(o: Shape, y: number, x = o.x): boolean {
  const left = DASH.cubeX - HALF, right = DASH.cubeX + HALF, above = FOOT - y; // height of the hit box's lower edge
  if (right <= x || left >= x + o.width || above >= o.height) return false;
  if (o.type !== "spike") return true;
  const mid = x + o.width / 2, off = Math.max(0, left - mid, mid - right);
  return o.height * (1 - off / (o.width / 2)) > above;
}

/**
 * Where a jump can start so that one jump clears the whole group: the longest stretch of distances between the group's
 * left edge and the front of the cube, as [nearest, farthest]. `null` if no jump clears it.
 */
export function takeoff(group: Shape[], speed: number = DASH.scroll): [number, number] | null {
  const front = DASH.cubeX + HALF, lead = group[0].x, end = Math.max(...group.map(o => o.x + o.width)) - lead;
  const hits = (x: number, y: number) => group.some(o => touches(o, y, x + o.x - lead));
  let best: [number, number] | null = null, from: number | null = null;
  for (let d = -HALF * 2; d <= speed * 45; d += 0.5) {
    let clear = !hits(front + d, 0);
    for (let f = 1, y = 0, vy = DASH.jump; clear; f++) {
      vy += DASH.gravity; y += vy;
      const x = front + d - f * speed;
      if (y >= 0) { clear = x + end <= DASH.cubeX - HALF; break; }
      clear = !hits(x, y);
    }
    if (!clear) from = null;
    else {
      from ??= d;
      if (!best || d - from > best[1] - best[0]) best = [from, d];
    }
  }
  return best;
}
/** How many frames there are at least to start the jump over a group, however the frames happen to fall. */
export function jumpWindow(group: Shape[], speed: number = DASH.scroll): number {
  const t = takeoff(group, speed);
  return t ? Math.floor((t[1] - t[0]) / speed) : 0;
}

export type DashCube = {
  id: string | null; name: string; color: string; away: boolean; wins: number;
  y: number; vy: number; grounded: boolean; running: boolean; buffer: number;
  /** Takes part in the current round. */
  entered: boolean;
  /** Took part in this match at all. */
  raced: boolean;
  /** 1 is best, 0 while still running. Cubes that crash in the same frame share a place. */
  place: number;
  /** Players who are out hop on the bench; it changes nothing in the race. */
  bench: number; benchV: number;
};
const newCube = (p: Player | null): DashCube => ({
  id: p?.id ?? null, name: p?.name ?? "", color: p?.color ?? "#ef4444", away: false, wins: 0,
  y: 0, vy: 0, grounded: true, running: false, buffer: 0, entered: false, raced: false, place: 0, bench: 0, benchV: 0,
});

/** One player (or only the keyboard) runs for a high score; two or more race on one course, last one running wins. */
export class DashEngine {
  width = 1067;
  phase: "solo" | "countdown" | "run" | "roundover" | "matchover" = "solo";
  /** In join order; the index is the cube's lane. */
  cubes: DashCube[] = [newCube(null)];
  running = true;
  score = 0;
  best = 0;
  newBest = false;
  /** Solo, before the first run: nothing has crashed yet. */
  idle = false;
  hue = 0;
  retry = 0;
  timer = 0;
  round = 0;
  elapsed = 0;
  tiebreak = false;
  /** The winners as they were, so somebody who leaves afterwards doesn't hand the win to another player. */
  private roundWon: DashCube[] = [];
  private matchWon: DashCube[] = [];
  obstacles: DashObstacle[] = [];
  particles: DashParticle[] = [];
  private random: () => number;
  /** The group that came last: its first obstacle and the nearest distance its jump can start from. */
  private last?: { lead: DashObstacle; near: number };
  onSound?: OnSound;
  constructor(random: () => number = Math.random) { this.random = random; this.reset(); }

  // ── Players ───────────────────────────────────────────────────────────────
  private find(id: string) { return this.cubes.find(c => c.id === id); }
  addPlayer(player: Player) {
    if (this.find(player.id)) return;
    if (this.cubes[0].id === null) { Object.assign(this.cubes[0], { id: player.id, name: player.name, color: player.color }); return; }
    this.cubes.push(newCube(player));
    // A long solo run may finish first; step() starts the race after it.
    if (this.phase === "solo" && (!this.running || this.score < 3)) this.startMatch();
  }
  removePlayer(id: string) {
    if (!this.find(id)) return;
    const runner = this.phase === "solo" && this.cubes[0].id === id;
    this.cubes = this.cubes.filter(c => c.id !== id);
    if (!this.cubes.length) this.cubes = [newCube(null)];
    if (this.cubes.length === 1) {
      this.phase = "solo"; this.reset();
      this.running = this.cubes[0].running = false; this.idle = true;
    } else if (runner) this.startMatch(); // Those who waited for the solo run to end can race.
  }
  /** A phone that dropped keeps its wins but sits out until it is back. */
  setAway(id: string, away: boolean) { const c = this.find(id); if (c) c.away = away; }

  // ── Rounds ────────────────────────────────────────────────────────────────
  /** A fresh solo run. */
  reset() {
    Object.assign(this, { running: true, score: 0, newBest: false, hue: 0, retry: 0, elapsed: 0, idle: false, round: 0, tiebreak: false, obstacles: [], particles: [], matchWon: [], roundWon: [] });
    for (const c of this.cubes) this.place(c, true);
    this.cubes[0].wins = 0;
  }
  private place(c: DashCube, entered: boolean) { Object.assign(c, { y: 0, vy: 0, grounded: true, running: entered, entered, place: 0, buffer: 0, bench: 0, benchV: 0 }); }
  private startMatch() {
    this.round = 0; this.matchWon = []; this.hue = 0;
    for (const c of this.cubes) { c.wins = 0; c.raced = false; }
    this.startRound();
  }
  /** Players level at the winning score: the next round is theirs alone. */
  private leaders() {
    const top = Math.max(...this.cubes.map(c => c.wins));
    return top > 0 ? this.cubes.filter(c => c.wins === top) : [];
  }
  private startRound() {
    const level = this.leaders().filter(c => !c.away);
    this.tiebreak = level.length > 1 && level[0].wins >= RACE.wins;
    this.round++; this.phase = "countdown"; this.timer = this.round === 1 ? RACE.firstCountdown : RACE.countdown; this.elapsed = 0; this.running = true;
    this.roundWon = []; this.obstacles = [];
    for (const c of this.cubes) this.place(c, !c.away && (!this.tiebreak || level.includes(c)));
    for (const c of this.cubes) c.raced ||= c.entered;
  }
  private endRound(winners: DashCube[]) {
    for (const c of winners) c.place = 1;
    // A point is for outlasting somebody: if everybody goes down together, nobody scores.
    const scored = this.cubes.some(c => c.entered && !winners.includes(c)) ? winners : [];
    for (const c of scored) c.wins++;
    this.roundWon = scored;
    this.running = false; this.phase = "roundover"; this.timer = RACE.roundOver;
    this.onSound?.(scored.length ? "round" : "draw");
  }
  private afterRound() {
    const lead = this.leaders();
    if ((lead.length === 1 && lead[0].wins >= RACE.wins) || this.round >= RACE.maxRounds) {
      this.matchWon = lead;
      this.phase = "matchover"; this.timer = RACE.rematch; this.obstacles = [];
      this.onSound?.("win");
    } else this.startRound();
  }
  get roundWinners() { return this.roundWon.map(c => c.name); }
  get champions() { return this.matchWon.map(c => c.name); }
  /** Colour of the round's or the match's (first) winner. */
  get winnerColor() { return (this.phase === "matchover" ? this.matchWon : this.roundWon)[0]?.color ?? "#ffffff"; }
  get canRetry() { return this.phase === "solo" && !this.running && this.retry <= 0; }
  get canRematch() { return this.phase === "matchover" && this.timer <= 0; }
  rematch() { if (this.canRematch) this.startMatch(); else if (this.canRetry) this.reset(); }
  get speed() { return this.phase === "solo" ? DASH.scroll : Math.min(RACE.topSpeed, RACE.startSpeed + this.elapsed * RACE.speedUp); }
  /** Players who can run now; a round waits until there are two. */
  get present() { return this.cubes.filter(c => !c.away).length; }

  /** A tap jumps with the player's own cube. Solo it also starts the next run, once the crash has been on screen for a moment. */
  tap(id?: string) {
    const c = id === undefined ? (this.phase === "solo" ? this.cubes[0] : undefined) : this.find(id);
    if (!c) return;
    if (this.phase === "solo") {
      if (c !== this.cubes[0]) return;
      if (!this.running) { if (this.canRetry) this.reset(); return; }
    }
    if (c.running) {
      if (c.grounded) this.jump(c); else c.buffer = RACE.tapBuffer;
    } else if (c.bench === 0) c.benchV = -5;
  }
  private jump(c: DashCube) {
    c.vy = DASH.jump; c.grounded = false; c.buffer = 0;
    this.onSound?.("jump", { step: this.cubes.indexOf(c) }); // every lane a little higher
    for (let i = 0; i < 6; i++) this.spark(c, DASH.ground, (this.random() - 0.5) * 4, -this.random() * 3, c.color, this.random() * 3 + 2);
  }
  private spark(c: DashCube, y: number, vx: number, vy: number, color: string, size: number) {
    this.particles.push({ x: DASH.cubeX, y, vx, vy, life: 1, color, size, lane: this.cubes.indexOf(c) });
  }

  step() {
    for (const c of this.cubes) {
      if (c.running) this.move(c);
      if (c.benchV || c.bench) { c.benchV += 0.5; c.bench = Math.min(0, c.bench + c.benchV); if (c.bench === 0) c.benchV = 0; }
    }
    if (this.phase === "solo") this.stepSolo(); else this.stepRace();
    for (const p of this.particles) { p.x += p.vx; p.y += p.vy; p.vy += 0.15; p.life -= 0.025; }
    this.particles = this.particles.filter(p => p.life > 0);
  }
  private move(c: DashCube) {
    if (!c.grounded) { c.vy += DASH.gravity; c.y += c.vy; }
    if (c.buffer > 0) c.buffer--;
    if (c.y >= 0) { c.y = 0; c.vy = 0; c.grounded = true; if (c.buffer > 0) this.jump(c); }
  }
  private scroll() {
    const speed = this.speed;
    for (const o of this.obstacles) o.x -= speed;
    this.obstacles = this.obstacles.filter(o => o.x > -500);
    this.spawn();
    this.hue = (this.hue + 0.3) % 360;
  }
  private stepSolo() {
    const c = this.cubes[0];
    if (this.running) {
      this.elapsed++;
      this.scroll();
      if (this.hits(c)) {
        this.burst(c);
        this.running = false; this.retry = DASH.retrySteps;
        const score = Math.floor(this.score);
        this.newBest = score > this.best; this.best = Math.max(this.best, score);
        if (this.newBest) this.onSound?.("round");
      } else this.score += 0.05;
    } else if (this.retry > 0) this.retry--;
    else if (this.cubes.length > 1) this.startMatch();
  }
  private stepRace() {
    // Rounds don't start against an empty lane: wait for the phone that dropped, or for its seat to be freed.
    if (this.phase === "countdown" && this.present < 2) { this.timer = RACE.countdown; this.obstacles = []; return; }
    if (this.phase === "countdown" && this.timer > 0 && this.timer <= 180 && this.timer % 60 === 0) this.onSound?.("tick");
    if (this.timer > 0) this.timer--;
    if (this.phase === "countdown") {
      // Until the course rolls in: a phone that drops sits out, one that comes back runs along.
      if (this.timer > RACE.rolling) { for (const c of this.cubes) if (c.away ? c.entered : !c.entered && !this.tiebreak) this.place(c, !c.away); return; }
      this.scroll();
      if (this.timer <= 0) { this.phase = "run"; this.onSound?.("go"); }
    } else if (this.phase === "run") {
      this.elapsed++;
      this.scroll();
      const down = this.cubes.filter(c => c.running && this.hits(c));
      for (const c of down) this.burst(c);
      const left = this.cubes.filter(c => c.running);
      for (const c of down) c.place = left.length + 1;
      if (left.length <= 1 || this.elapsed >= RACE.maxSteps) this.endRound(left.length ? left : down);
    } else if (this.phase === "roundover") {
      // The course sinks away, so the winner doesn't land in the next obstacle.
      for (const o of this.obstacles) o.height *= 0.8;
      this.obstacles = this.obstacles.filter(o => o.height > 1);
      if (this.timer <= 0) this.afterRound();
    }
  }

  private hits(c: DashCube) {
    return this.obstacles.some(o => touches(o, c.y));
  }
  private burst(c: DashCube) {
    c.running = false;
    this.onSound?.("smash");
    for (let i = 0; i < 20; i++) this.spark(c, DASH.ground + c.y - DASH.cube / 2, (this.random() - 0.5) * 10, (this.random() - 0.7) * 8, i % 2 ? c.color : COLORS[Math.floor(this.random() * COLORS.length)], this.random() * 5 + 3);
  }
  private spawn() {
    const last = this.obstacles.at(-1), from = last ? last.x + last.width : this.width + 50;
    if (from >= this.width + 200) return;
    const r = this.random, speed = this.speed, solo = this.phase === "solo", group: DashObstacle[] = [];
    const count = r() < 0.3 ? 3 : r() < 0.5 ? 2 : 1;
    const hard = Math.min(1, this.elapsed / RACE.hardAt), rules = solo ? DASH : RACE;
    const mix = (i: 0 | 1) => (rules.gapEasy[i] + (rules.gapHard[i] - rules.gapEasy[i]) * hard) * speed;
    const need = Math.round(DASH.window[0] + (DASH.window[1] - DASH.window[0]) * hard);
    // The speed the group will have when it reaches the cube: a race keeps getting faster on the way.
    const arrival = solo ? speed : Math.min(RACE.topSpeed, Math.sqrt(speed * speed + 2 * RACE.speedUp * (from + mix(1) - DASH.cubeX)));
    let dx = 0, near = 0, widest = 0;
    for (let i = 0; i < count; i++) {
      const kind = r();
      const [type, width, height] = kind < 0.45 ? ["spike", 28 + r() * 12, 30 + r() * 30] as const
        : kind < 0.8 ? ["block", 24 + r() * 20, 30 + r() * 40] as const : ["tall", 14 + r() * 10, 50 + r() * 40] as const;
      const next: DashObstacle = { x: dx, type, width, height };
      let lead = takeoff([...group, next], arrival);
      // A first obstacle that is too tight to jump is made lower; a further one ends the group.
      while (!group.length && (!lead || lead[1] - lead[0] < need * arrival)) { next.height *= 0.9; lead = takeoff([next], arrival); }
      if (!lead || lead[1] - lead[0] < need * arrival) break;
      group.push(next); near = lead[0]; widest = lead[1] - lead[0];
      dx += width + 12 + r() * 28;
    }
    // Later in a round the groups are stretched towards the smallest window allowed, or nobody would ever fall.
    const aim = (need + DASH.slack * (1 - hard)) * arrival;
    for (let k = 0; hard > 0 && widest > aim && k < 12; k++) {
      const bigger = group.map(o => ({ ...o, x: o.x * 1.1, width: o.width * 1.08, height: Math.min(100, o.height * 1.07) }));
      const t = takeoff(bigger, arrival);
      if (!t || t[1] - t[0] < Math.max(need * arrival, aim)) break;
      group.splice(0, group.length, ...bigger); near = t[0]; widest = t[1] - t[0];
    }
    let x = from + mix(0) + r() * (mix(1) - mix(0));
    // Whoever jumped the group before as late as possible still lands with the whole window of this one ahead.
    const prev = this.last;
    if (prev && this.obstacles.includes(prev.lead)) x = Math.max(x, prev.lead.x + near - prev.near + (DASH.air + need + 1) * arrival);
    for (const o of group) o.x += x;
    this.last = { lead: group[0], near };
    this.obstacles.push(...group);
  }

  status(playerId: string): DashStatus {
    const c = this.find(playerId), left = this.cubes.filter(k => k.running).length;
    return {
      playerId, phase: this.phase, running: c?.running ?? false, score: Math.floor(this.score), best: this.best, newBest: this.newBest, idle: this.idle, canRetry: this.canRetry,
      // During a long solo run, somebody who just joined waits for it to end.
      waiting: this.phase === "solo" ? c !== this.cubes[0] : !c?.entered,
      place: c?.place ?? 0, entered: this.cubes.filter(k => k.entered).length, left, wins: c?.wins ?? 0, target: RACE.wins, round: this.round, tiebreak: this.tiebreak,
      countdown: this.phase === "countdown" && this.present > 1 ? Math.ceil(this.timer / 60) : 0,
      roundWinners: this.roundWinners, champions: this.champions, canRematch: this.canRematch,
      won: c !== undefined && (this.phase === "matchover" ? this.matchWon.includes(c) : c.place === 1),
      table: [...this.cubes].sort((a, b) => b.wins - a.wins).map(k => ({ name: k.name, color: k.color, wins: k.wins })),
    };
  }
}
