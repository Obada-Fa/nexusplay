import type { Player, Point, SnakeState } from "../../types/socket";
import type { OnSound } from "../sound/effects";

export const RULES = { radius: 10, spacing: 5, initialLength: 26, maxLength: 320, speed: 112, boostSpeed: 205, duration: 180, shield: 2.5,
  /** The open map. */
  width: 4800, height: 3000,
  /** How many snakes live on the map: wild ones take the places people leave, and there are always a few of them. */
  crowd: 12, wild: 4,
  /** Nobody can sell themselves shorter than `least`. A shot or a blast this near the head (`neck`) is the end. */
  least: 12, neck: 8,
  food: 2000, crates: 16 };
/** Seconds the results stay, so a thumb still on the boost button can't wipe them. */
export const RESULTS_PAUSE = 5;

export type Item = "gun" | "wheels" | "shield" | "magnet" | "mines";
export const ITEMS: Item[] = ["gun", "wheels", "shield", "magnet", "mines"];
/**
 * What a box gives, and what the shop takes for the same: `price` pieces of your own body.
 * `gives`: shots, mines, or seconds. `most`: more than this nobody carries.
 */
export const SHOP: Record<Item, { name: string; price: number; gives: number; most: number }> = {
  gun: { name: "Gun", price: 12, gives: 6, most: 12 },
  wheels: { name: "Wheels", price: 10, gives: 8, most: 16 },
  shield: { name: "Shield", price: 14, gives: 6, most: 6 },
  magnet: { name: "Magnet", price: 8, gives: 10, most: 20 },
  mines: { name: "Mines", price: 10, gives: 3, most: 6 },
};
/** With wheels: always faster, and boosting costs nothing. */
export const WHEELS = { speed: 150, boost: 250 };
export const GUN = { speed: 540, life: 0.85, every: 0.22 };
export const MINE = { blast: 64, trigger: 24, arming: 0.7, life: 30, most: 80 };
export const MAGNET = { reach: 160, pull: 320 };

export type Orb = Point & { color: string; value: number; phase: number };
export type Spark = Point & { vx: number; vy: number; life: number; color: string };
export interface Crate extends Point { born: number }
export interface Bullet extends Point { vx: number; vy: number; life: number; by: SnakeState }
export interface Mine extends Point { by: SnakeState; armed: number; until: number }
export interface Blast extends Point { life: number }
export const BLAST_LIFE = 0.45;
export type Phase = "waiting" | "countdown" | "playing" | "finished";
type End = { by: SnakeState | null; how: "edge" | "cut" | "shot" | "mine" };

const colors = ["#66f5c1", "#a78bfa", "#ffbd69", "#69caff", "#ff7ca9"];
/** Wild snakes are the colours of stones and straw, so no player is mistaken for one. */
export const WILD = ["#c9cdb8", "#bfae8e", "#a9b8a4", "#d9cba6"];
const CELL = 32;
const distance = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function createSnake(player: Player, bot = false): SnakeState {
  return { player, segments: [{ x: 0, y: 0 }], angle: 0, targetAngle: 0, targetLength: RULES.initialLength,
    isBoosting: false, score: 0, isDead: false, shield: 0, kills: 0, bank: 0, respawnAt: 0, boostTrail: 0,
    shots: 0, mines: 0, wheels: 0, magnet: 0, fireAt: 0, got: "", gotUntil: 0, bot, think: 0, wander: 0 };
}

/** Host-authoritative simulation. All units are world units/seconds, independent of the canvas. */
export class SlitherEngine {
  width = RULES.width;
  height = RULES.height;
  time = 0;
  remaining = RULES.duration;
  countdown = 3;
  phase: Phase = "waiting";
  /** Counts the rounds, so the picture knows when everybody was put somewhere new. */
  round = 0;
  /** Seconds left before a rematch is allowed. */
  pause = 0;
  /** How many snakes the map wants; 0: no wild ones. */
  crowd = RULES.crowd;
  /** Wild snakes: the computer's. They are never in `snakes`, which is the room's players. */
  bots: SnakeState[] = [];
  food: Orb[] = [];
  crates: Crate[] = [];
  bullets: Bullet[] = [];
  mines: Mine[] = [];
  blasts: Blast[] = [];
  particles: Spark[] = [];
  feed: { text: string; color: string; until: number }[] = [];
  /** What the shared screen shows, for the ear: its left edge and its width. Set by whoever draws. */
  look: { x: number; w: number } | null = null;
  onDeath?: (snake: SnakeState) => void;
  onSound?: OnSound;
  private grid = new Map<number, number[]>();
  private listed: SnakeState[] = [];
  private crateAt = 0;
  private named = 0;
  constructor(public snakes: Map<string, SnakeState>, private random = Math.random) {}

  /** Players first, then the wild ones. */
  all() { return [...this.snakes.values(), ...this.bots]; }
  private wanted() { return this.crowd ? Math.max(RULES.wild, this.crowd - this.snakes.size) : 0; }

  reset() {
    this.width = RULES.width; this.height = RULES.height;
    this.time = 0; this.remaining = RULES.duration; this.countdown = 3; this.pause = 0; this.round++;
    this.phase = this.snakes.size ? "countdown" : "waiting";
    this.food = []; this.particles = []; this.feed = []; this.crates = []; this.bullets = []; this.mines = []; this.blasts = [];
    this.grid.clear(); this.listed = []; this.crateAt = 0; this.bots = [];
    // Everybody is taken off the map first: the first one back starts in the middle, the others near.
    for (const snake of this.snakes.values()) { snake.bank = 0; snake.kills = 0; snake.isDead = true; }
    for (const snake of this.snakes.values()) this.spawn(snake);
    if (this.snakes.size) while (this.bots.length < this.wanted()) this.addBot();
    // A few boxes where the round begins, so nobody has to look for the first one.
    const mid = this.middle();
    for (let i = 0; i < RULES.crates; i++) this.addCrate(i < 5 ? mid : undefined);
    this.replenish();
    if (this.phase === "countdown") this.onSound?.("tick");
  }
  /** Where something happens, for the ear: -1 left, 1 right of what the screen shows. */
  private pan(p: Point) { const { x, w } = this.look ?? { x: 0, w: this.width }; return clamp((p.x - x) / w * 2 - 1, -1, 1); }
  /** Starts the next round from the results; false when it is too soon or a round is running. */
  rematch() {
    if (this.phase !== "finished" || this.pause > 0) return false;
    this.reset();
    return true;
  }

  private middle() { return { x0: this.width / 2 - 750, y0: this.height / 2 - 475, x1: this.width / 2 + 750, y1: this.height / 2 + 475 }; }
  private addBot() {
    const n = this.named++;
    const bot = createSnake({ id: `wild-${n}`, name: "a wild snake", color: WILD[n % WILD.length], joinedAt: 0 }, true);
    bot.isDead = true; this.bots.push(bot); this.spawn(bot);
  }

  spawn(snake: SnakeState) {
    // A player comes back near the others, so the screen can keep everybody in one picture. Wild snakes come back anywhere.
    let area = { x0: 160, y0: 140, x1: this.width - 160, y1: this.height - 140 };
    if (!snake.bot) {
      const others = [...this.snakes.values()].filter(o => o !== snake && !o.isDead);
      if (!others.length) area = this.middle();
      else {
        const xs = others.map(o => o.segments[0].x), ys = others.map(o => o.segments[0].y), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        const hw = Math.max(650, (Math.max(...xs) - Math.min(...xs)) / 2 + 300), hh = Math.max(420, (Math.max(...ys) - Math.min(...ys)) / 2 + 200);
        area = { x0: Math.max(area.x0, cx - hw), y0: Math.max(area.y0, cy - hh), x1: Math.min(area.x1, cx + hw), y1: Math.min(area.y1, cy + hh) };
      }
    }
    // Sample clear positions away from heads and bodies, then grant a visible shield.
    const everyone = this.all();
    let best = { x: (area.x0 + area.x1) / 2, y: (area.y0 + area.y1) / 2 }, clearance = -1;
    for (let n = 0; n < 40; n++) {
      const p = { x: area.x0 + this.random() * (area.x1 - area.x0), y: area.y0 + this.random() * (area.y1 - area.y0) };
      let nearest = Infinity;
      for (const other of everyone) {
        if (other === snake || other.isDead) continue;
        for (let i = 0; i < other.segments.length; i += 3) nearest = Math.min(nearest, distance(p, other.segments[i]));
      }
      for (const m of this.mines) nearest = Math.min(nearest, distance(p, m));
      if (nearest > clearance) { best = p; clearance = nearest; }
      if (clearance > 180 ** 2) break;
    }
    // Aim past the centre, not at it: two snakes left alone would otherwise meet head-on seconds after the start.
    const angle = Math.atan2(this.height / 2 - best.y, this.width / 2 - best.x) + 0.7;
    Object.assign(snake, { angle, targetAngle: angle, targetLength: RULES.initialLength, score: 0, wander: angle,
      isDead: false, isBoosting: false, shield: RULES.shield, boostTrail: 0, shots: 0, mines: 0, wheels: 0, magnet: 0, fireAt: 0, got: "", gotUntil: 0 });
    snake.segments = Array.from({ length: RULES.initialLength }, (_, i) => ({
      x: best.x - Math.cos(angle) * i * RULES.spacing, y: best.y - Math.sin(angle) * i * RULES.spacing,
    }));
  }

  respawn(id: string) {
    const snake = this.snakes.get(id);
    if (snake?.isDead && this.phase === "playing" && this.time >= snake.respawnAt) this.spawn(snake);
  }

  addOrb(p: Point, color: string, value: number) {
    if (this.food.length >= RULES.food + 1200) return;
    this.food.push({ x: clamp(p.x, 20, this.width - 20), y: clamp(p.y, 20, this.height - 20), color, value, phase: this.random() * Math.PI * 2 });
  }
  replenish() {
    while (this.food.length < RULES.food) {
      const gold = this.random() < 0.07;
      this.addOrb({ x: 35 + this.random() * (this.width - 70), y: 35 + this.random() * (this.height - 70) }, gold ? "#ffe39a" : colors[Math.floor(this.random() * colors.length)], gold ? 5 : 1);
    }
  }
  /** A box, somewhere with room around it. */
  private addCrate(area = { x0: 120, y0: 120, x1: this.width - 120, y1: this.height - 120 }) {
    for (let n = 0; n < 12; n++) {
      const p = { x: area.x0 + this.random() * (area.x1 - area.x0), y: area.y0 + this.random() * (area.y1 - area.y0) };
      if (n < 11 && this.crates.some(c => distance(c, p) < 220 ** 2)) continue;
      this.crates.push({ ...p, born: this.time }); return;
    }
  }
  burst(p: Point, color: string, count: number) {
    for (let i = 0; i < count && this.particles.length < 400; i++) {
      const a = this.random() * Math.PI * 2, speed = 20 + this.random() * 100;
      this.particles.push({ ...p, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 0.7, color });
    }
  }
  /** The players, best first. Wild snakes are in nobody's way to the top. */
  rankings() {
    return [...this.snakes.values()].sort((a, b) => b.bank - a.bank || b.kills - a.kills || b.score - a.score);
  }

  /** How many pieces of itself a snake can spend in the shop. */
  spare(s: SnakeState) { return Math.max(0, Math.floor(s.targetLength) - RULES.least); }
  private give(s: SnakeState, item: Item) {
    const { gives, most, name } = SHOP[item];
    if (item === "gun") s.shots = Math.min(most, s.shots + gives);
    else if (item === "mines") s.mines = Math.min(most, s.mines + gives);
    else if (item === "shield") s.shield = Math.max(s.shield, gives);
    else s[item] = Math.min(most, s[item] + gives);
    s.got = name; s.gotUntil = this.time + 1.6;
  }
  /** The shop: the snake pays with its own tail. False when it is too short, or not playing. */
  buy(id: string, item: Item) {
    const s = this.snakes.get(id), deal = SHOP[item];
    if (!s || !deal || s.isDead || this.phase !== "playing" || this.spare(s) < deal.price) return false;
    const tail = s.segments[s.segments.length - 1];
    s.targetLength -= deal.price;
    this.give(s, item); this.burst(tail, s.player.color, 10);
    this.onSound?.("buy", { pan: this.pan(s.segments[0]) });
    return true;
  }
  /** The fire button: a shot while the gun has some, otherwise a mine behind the tail. */
  fire(id: string) { const s = this.snakes.get(id); return s ? this.shoot(s) : false; }
  private shoot(s: SnakeState) {
    if (this.phase !== "playing" || s.isDead || this.time < s.fireAt) return false;
    const head = s.segments[0], cos = Math.cos(s.angle), sin = Math.sin(s.angle);
    if (s.shots > 0) {
      s.shots--; s.fireAt = this.time + GUN.every;
      this.bullets.push({ x: head.x + cos * 14, y: head.y + sin * 14, vx: cos * GUN.speed, vy: sin * GUN.speed, life: GUN.life, by: s });
      if (!s.bot) this.onSound?.("shot", { pan: this.pan(head) });
      return true;
    }
    if (s.mines > 0 && this.mines.length < MINE.most) {
      s.mines--; s.fireAt = this.time + 0.35;
      const tail = s.segments[s.segments.length - 1];
      this.mines.push({ x: tail.x, y: tail.y, by: s, armed: this.time + MINE.arming, until: this.time + MINE.life });
      if (!s.bot) this.onSound?.("drop", { pan: this.pan(tail) });
      return true;
    }
    return false;
  }

  /** Every piece of a living, unshielded snake within `r` of the point, as it was at the last step. Stops when `see` says true. */
  private scan(x: number, y: number, r: number, see: (s: SnakeState, index: number) => boolean | void) {
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL), rr = r * r;
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const bucket = this.grid.get((cx + 4) * 1024 + cy + 4);
      if (!bucket) continue;
      for (const packed of bucket) {
        const s = this.listed[packed >> 9], p = s.segments[packed & 511];
        if (!p || s.isDead) continue; // Cut off, or gone, since the grid was made.
        if ((p.x - x) ** 2 + (p.y - y) ** 2 < rr && see(s, packed & 511)) return;
      }
    }
  }
  /** Whether a snake's way is free at this point: the map, other snakes, and mines that aren't its own. */
  private blocked(s: SnakeState, x: number, y: number) {
    if (x < 40 || y < 40 || x > this.width - 40 || y > this.height - 40) return true;
    const way = { shut: false };
    this.scan(x, y, 27, o => (way.shut = o !== s));
    return way.shut || this.mines.some(m => m.by !== s && (m.x - x) ** 2 + (m.y - y) ** 2 < 46 ** 2);
  }
  /** A wild snake decides where to go: to a box or to food, around whatever is in the way. */
  private decide(b: SnakeState) {
    const h = b.segments[0];
    b.wander = (b.wander ?? b.angle) + (this.random() - 0.5) * 0.9;
    let want = b.wander, best = 420 ** 2, box = false;
    for (const c of this.crates) { const d = distance(h, c); if (d < best) { best = d; box = true; want = Math.atan2(c.y - h.y, c.x - h.x); } }
    if (!box) {
      let score = 0;
      for (const o of this.food) { const d = distance(h, o); if (d < 260 ** 2 && o.value / (d + 400) > score) { score = o.value / (d + 400); want = Math.atan2(o.y - h.y, o.x - h.x); } }
    }
    // The nearest free way to where it wants to go; if there is none, the way that stays free longest.
    let chosen = want, furthest = -1;
    for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) {
      const a = want + off, cos = Math.cos(a), sin = Math.sin(a);
      let free = 0;
      for (const d of [28, 56, 90, 130]) { if (this.blocked(b, h.x + cos * d, h.y + sin * d)) break; free = d; }
      if (free > furthest) { furthest = free; chosen = a; }
      if (free === 130) break;
    }
    if (chosen !== want) b.wander = chosen;
    b.targetAngle = chosen;
    b.isBoosting = b.targetLength > 46 && this.random() < 0.1;
    if (b.shots > 0) {
      const cos = Math.cos(b.angle), sin = Math.sin(b.angle);
      const ahead = { seen: false };
      for (let d = 70; d <= 390 && !ahead.seen; d += 40) this.scan(h.x + cos * d, h.y + sin * d, 20, o => (ahead.seen = o !== b));
      if (ahead.seen && this.random() < 0.5) this.shoot(b); // Not every time: a wild snake is no sharpshooter.
    } else if (b.mines > 0 && this.random() < 0.04) this.shoot(b);
  }

  /** A shot or a blast takes the tail off from this piece on. Near the head it is the end. */
  private cutAt(s: SnakeState, index: number, by: SnakeState, how: "shot" | "mine", deaths: Map<SnakeState, End>) {
    if (deaths.has(s) || s.isDead || index >= s.segments.length) return;
    if (index < RULES.neck) { deaths.set(s, { by, how }); return; }
    for (let i = index; i < s.segments.length; i += 3) this.addOrb(s.segments[i], s.player.color, 2);
    this.burst(s.segments[index], s.player.color, 12);
    s.segments.length = index; s.targetLength = index;
    if (!s.bot || !by.bot) {
      this.onSound?.("snip", { pan: this.pan(s.segments[index - 1]) });
      if (!s.bot && !by.bot) this.tell(`${by.player.name} ${how === "shot" ? "shot off" : "blew off"} ${s.player.name}'s tail`, by.player.color);
    }
  }
  private tell(text: string, color: string) {
    this.feed.unshift({ text: text[0].toUpperCase() + text.slice(1), color, until: this.time + 4 });
    this.feed = this.feed.slice(0, 3);
  }

  step(dt: number) {
    this.time += dt;
    this.particles = this.particles.filter(p => {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; return p.life > 0;
    });
    this.blasts = this.blasts.filter(b => (b.life -= dt) > 0);
    this.feed = this.feed.filter(f => f.until > this.time);
    if (this.phase === "waiting") {
      if (this.snakes.size) this.reset();
      return;
    }
    if (this.phase === "finished") { this.pause = Math.max(0, this.pause - dt); return; }
    if (!this.snakes.size) { this.phase = "waiting"; return; }
    if (this.phase === "countdown") {
      const shown = Math.ceil(this.countdown);
      this.countdown -= dt;
      if (this.countdown <= 0) { this.phase = "playing"; this.onSound?.("go"); }
      else if (Math.ceil(this.countdown) < shown) this.onSound?.("tick");
      return;
    }
    const left = Math.ceil(this.remaining);
    this.remaining = Math.max(0, this.remaining - dt);
    if (this.remaining <= 0) { this.phase = "finished"; this.pause = RESULTS_PAUSE; this.onSound?.("win"); return; }
    if (left <= 11 && Math.ceil(this.remaining) < left) this.onSound?.("hurry");

    // Wild snakes: as many as the map wants, back a moment after they were caught, and thinking a few times a second.
    const wanted = this.wanted();
    while (this.bots.length < wanted) this.addBot();
    for (let i = this.bots.length - 1; i >= 0; i--) {
      const b = this.bots[i];
      if (b.isDead) { if (this.bots.length > wanted) this.bots.splice(i, 1); else if (this.time >= b.respawnAt) this.spawn(b); continue; }
      if (this.time >= (b.think ?? 0)) { b.think = this.time + 0.16 + this.random() * 0.08; this.decide(b); }
    }

    const everyone = this.all(), alive = everyone.filter(s => !s.isDead);
    for (const s of alive) {
      s.shield = Math.max(0, s.shield - dt); s.wheels = Math.max(0, s.wheels - dt); s.magnet = Math.max(0, s.magnet - dt);
      s.angle += clamp(turn(s.angle, s.targetAngle), -3.8 * dt, 3.8 * dt);
      const rolling = s.wheels > 0, boost = s.isBoosting && (rolling || s.targetLength > RULES.initialLength + 1);
      if (boost && !rolling) {
        s.targetLength = Math.max(RULES.initialLength, s.targetLength - 6 * dt);
        s.boostTrail += dt;
        if (s.boostTrail > 0.16) {
          s.boostTrail = 0;
          this.addOrb(s.segments[s.segments.length - 1], s.player.color, 1);
        }
      }
      const speed = rolling ? (boost ? WHEELS.boost : WHEELS.speed) : boost ? RULES.boostSpeed : RULES.speed;
      const head = s.segments[0];
      head.x += Math.cos(s.angle) * speed * dt;
      head.y += Math.sin(s.angle) * speed * dt;
      const length = Math.max(1, Math.floor(s.targetLength));
      while (s.segments.length < length) s.segments.push({ ...s.segments[s.segments.length - 1] });
      s.segments.length = length;
      for (let i = 1; i < length; i++) {
        const p = s.segments[i], prev = s.segments[i - 1];
        const d = Math.hypot(p.x - prev.x, p.y - prev.y);
        if (d > RULES.spacing) {
          p.x = prev.x + (p.x - prev.x) / d * RULES.spacing;
          p.y = prev.y + (p.y - prev.y) / d * RULES.spacing;
        }
      }
      s.score = Math.max(0, Math.floor((s.targetLength - RULES.initialLength) * 5));
    }
    // Spatial buckets keep collision work bounded even with many long snakes.
    this.grid.clear(); this.listed = alive;
    alive.forEach((s, n) => {
      if (s.shield > 0) return;
      for (let i = 0; i < s.segments.length; i++) {
        const p = s.segments[i], key = (Math.floor(p.x / CELL) + 4) * 1024 + Math.floor(p.y / CELL) + 4, bucket = this.grid.get(key);
        if (bucket) bucket.push(n * 512 + i); else this.grid.set(key, [n * 512 + i]);
      }
    });
    // Resolve all deaths together so head-on hits and kills don't depend on join order.
    const deaths = new Map<SnakeState, End>();
    for (const s of alive) {
      const h = s.segments[0];
      if (h.x < RULES.radius || h.y < RULES.radius || h.x > this.width - RULES.radius || h.y > this.height - RULES.radius) {
        if (s.shield > 0) {
          h.x = clamp(h.x, 11, this.width - 11); h.y = clamp(h.y, 11, this.height - 11);
          s.targetAngle = Math.atan2(this.height / 2 - h.y, this.width / 2 - h.x);
        } else deaths.set(s, { by: null, how: "edge" });
      }
      if (s.shield > 0) continue;
      this.scan(h.x, h.y, 18, (o, index) => {
        if (o === s) return;
        deaths.set(s, { by: o, how: "cut" });
        if (index < 3) deaths.set(o, { by: s, how: "cut" });
      });
    }
    // Shots fly straight and take off the tail they meet.
    this.bullets = this.bullets.filter(b => {
      b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.life <= 0 || b.x < 0 || b.y < 0 || b.x > this.width || b.y > this.height) return false;
      const hit = { snake: null as SnakeState | null, at: 0 };
      this.scan(b.x, b.y, 14, (o, index) => { if (o === b.by) return; hit.snake = o; hit.at = index; return true; });
      if (hit.snake) { this.burst(b, "#f04a22", 6); this.cutAt(hit.snake, hit.at, b.by, "shot", deaths); return false; }
      const mine = this.mines.find(m => distance(m, b) < 16 ** 2);
      if (mine) { mine.until = 0; mine.armed = 0; return false; } // It goes off below.
      return true;
    });
    // Mines wait for a head that isn't their owner's. One blast sets off its neighbours.
    const off: Mine[] = [];
    for (const m of this.mines) {
      if (m.until <= 0) off.push(m);
      else if (this.time >= m.until) m.until = -1; // Too old: it goes without a bang.
      else if (this.time >= m.armed && alive.some(s => s !== m.by && s.shield <= 0 && distance(s.segments[0], m) < MINE.trigger ** 2)) { m.until = 0; off.push(m); }
    }
    for (let n = 0; n < off.length; n++) {
      const m = off[n];
      m.until = -1;
      this.blasts.push({ x: m.x, y: m.y, life: BLAST_LIFE }); this.burst(m, "#f04a22", 22);
      const nearest = new Map<SnakeState, number>();
      this.scan(m.x, m.y, MINE.blast, (o, index) => { if (o !== m.by && index < (nearest.get(o) ?? Infinity)) nearest.set(o, index); });
      for (const [s, index] of nearest) this.cutAt(s, index, m.by, "mine", deaths);
      for (const o of this.mines) if (o.until > 0 && distance(o, m) < MINE.blast ** 2) { o.until = 0; off.push(o); }
      if (!m.by.bot || [...nearest.keys()].some(s => !s.bot)) this.onSound?.("boom", { pan: this.pan(m) });
    }
    this.mines = this.mines.filter(m => m.until > 0);

    for (const [s, end] of deaths) {
      const by = end.by && !deaths.has(end.by) ? end.by : null;
      s.isDead = true; s.isBoosting = false; s.respawnAt = this.time + (s.bot ? 3 : 1.5);
      s.shots = s.mines = s.wheels = s.magnet = 0;
      if (by) { by.kills++; by.bank += 100; }
      s.segments.forEach((p, i) => { if (i % 3 === 0) this.addOrb(p, s.player.color, 3); });
      this.burst(s.segments[0], s.player.color, 28);
      if (!s.bot) this.onDeath?.(s);
      // What happens among the wild ones is nobody's news.
      if (s.bot && (!end.by || end.by.bot)) continue;
      const who = s.player.name, them = end.by?.player.name;
      this.tell(end.how === "edge" ? `${who} hit the edge` : end.how === "shot" ? `${them} shot ${who}` : end.how === "mine" ? `${them} blew up ${who}` : `${them} cut off ${who}`, s.player.color);
      this.onSound?.("crash", { pan: this.pan(s.segments[0]) });
      if (by && !by.bot) this.onSound?.("cut", { pan: this.pan(by.segments[0]) });
    }

    for (const s of alive) {
      if (s.isDead) continue;
      const head = s.segments[0];
      for (let i = this.crates.length - 1; i >= 0; i--) {
        if (distance(head, this.crates[i]) > 30 ** 2) continue;
        this.burst(this.crates[i], "#ffdb2e", 14);
        this.crates.splice(i, 1);
        this.give(s, ITEMS[Math.floor(this.random() * ITEMS.length)]);
        if (!s.bot) this.onSound?.("box", { pan: this.pan(head) });
      }
      const pulls = s.magnet > 0, most = s.bot ? 140 : RULES.maxLength, reach = pulls ? MAGNET.reach : 20;
      for (let i = this.food.length - 1; i >= 0; i--) {
        const orb = this.food[i], dx = orb.x - head.x;
        if (dx > reach || dx < -reach) continue; // Nearly all of the map's food is nowhere near this head.
        const d = dx * dx + (orb.y - head.y) ** 2;
        if (d > 20 ** 2) {
          if (pulls && d < MAGNET.reach ** 2) { const far = Math.sqrt(d), go = Math.min(far, MAGNET.pull * dt); orb.x += (head.x - orb.x) / far * go; orb.y += (head.y - orb.y) / far * go; }
          continue;
        }
        s.targetLength = Math.min(most, s.targetLength + orb.value);
        s.bank += orb.value * 5;
        this.burst(orb, orb.color, orb.value > 1 ? 5 : 2);
        this.food[i] = this.food[this.food.length - 1]; this.food.pop();
        // Longer snakes eat a little higher, so everybody's own growth can be heard.
        if (!s.bot) this.onSound?.(orb.value === 5 ? "gold" : "eat", { pan: this.pan(orb), step: Math.floor((s.targetLength - RULES.initialLength) / 25) % 5 });
      }
    }
    this.replenish();
    if (this.crates.length < RULES.crates && this.time >= this.crateAt) { this.crateAt = this.time + 1.5; this.addCrate(); }
  }
}
