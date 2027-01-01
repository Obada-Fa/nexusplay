import type { Player, Point, SnakeState } from "../../types/socket";
import type { OnSound } from "../sound/effects";

export const RULES = { radius: 10, spacing: 5, initialLength: 26, maxLength: 320, speed: 112, boostSpeed: 205, duration: 600, shield: 2.5,
  /** The open map. */
  width: 4800, height: 3000,
  /** How many snakes live on the map: wild ones take the places people leave, and there are always a few of them. */
  crowd: 12, wild: 4,
  /** Nobody can sell themselves shorter than `least`, and whoever is that short doesn't survive another shot. A mine this near the head (`neck`) is the end. */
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
  gun: { name: "Blaster", price: 12, gives: 10, most: 20 },
  wheels: { name: "Wheels", price: 10, gives: 8, most: 16 },
  shield: { name: "Shield", price: 14, gives: 6, most: 6 },
  magnet: { name: "Magnet", price: 8, gives: 10, most: 20 },
  mines: { name: "Mines", price: 10, gives: 3, most: 6 },
};
/** With wheels: always faster, boosting costs nothing, and a snake drives over the others unharmed. Who runs into it still crashes. */
export const WHEELS = { speed: 150, boost: 250 };
/**
 * The four guns. The shop sells the blaster; the others come out of boxes only. `gives`: shots from one box. `every`: seconds between two shots
 * while the button is held. `bite`: how many pieces a hit takes off the end of the tail, wherever it hits (a rocket: everybody in its blast). `speed` * `life`: how far a shot goes. The laser has no flight: it is there at once, and goes through everybody on its way.
 */
export type Gun = "blaster" | "shotgun" | "laser" | "rocket";
export const GUNS: Record<Gun, { name: string; gives: number; most: number; every: number; bite: number; speed: number; life: number }> = {
  blaster: { name: "Blaster", gives: 10, most: 20, every: 0.16, bite: 2, speed: 640, life: 0.8 },
  shotgun: { name: "Shotgun", gives: 5, most: 10, every: 0.6, bite: 1, speed: 620, life: 0.36 },
  laser: { name: "Laser", gives: 3, most: 6, every: 0.75, bite: 6, speed: 0, life: 0.32 },
  rocket: { name: "Rocket", gives: 3, most: 6, every: 0.8, bite: 8, speed: 340, life: 1.6 },
};
export const ARSENAL = Object.keys(GUNS) as Gun[];
/** The shotgun's pellets and how far they spread to each side; the laser's length; how far a rocket's blast reaches. */
export const PELLETS = 7, SPREAD = 0.3, BEAM = 680, ROCKET = 78;
/** How thick a snake is, in times of a new one: it grows with its length, to `1 + GROW`. Half the thickness of a new one is THIN. */
export const THIN = 9, GROW = 0.8;
export const girth = (s: Pick<SnakeState, "targetLength">) => 1 + GROW * Math.min(1, Math.max(0, s.targetLength - RULES.initialLength) / 234);
export const MINE = { blast: 64, trigger: 24, arming: 0.7, life: 30, most: 80 };
export const MAGNET = { reach: 160, pull: 320 };

export type Orb = Point & { color: string; value: number; phase: number };
export type Spark = Point & { vx: number; vy: number; life: number; color: string };
export interface Crate extends Point { born: number }
export interface Bullet extends Point { vx: number; vy: number; life: number; by: SnakeState; gun: Gun }
/** A laser shot: from (x, y) to (x2, y2). `hit`: it has done what it does, and is only there to be seen. */
export interface Beam extends Point { x2: number; y2: number; life: number; by: SnakeState; hit: boolean }
/** Where a snake ended, for the eye. `big`: a player had to do with it. */
export interface Flare extends Point { life: number; color: string; big: boolean }
export const FLARE_LIFE = 0.5;
export interface Mine extends Point { by: SnakeState; armed: number; until: number }
export interface Blast extends Point { life: number; reach: number }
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
    gun: "blaster", shots: 0, mines: 0, wheels: 0, magnet: 0, fireAt: 0, firedAt: -9, trigger: false, hurtAt: -9, riding: false, spin: 0, got: "", gotUntil: 0, bot, think: 0, wander: 0 };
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
  beams: Beam[] = [];
  flares: Flare[] = [];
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
    this.food = []; this.particles = []; this.feed = []; this.crates = []; this.bullets = []; this.beams = []; this.flares = []; this.mines = []; this.blasts = [];
    this.grid.clear(); this.listed = []; this.crateAt = 0; this.bots = [];
    // Everybody is taken off the map first: the first one back starts in the middle, the others near.
    for (const snake of this.snakes.values()) { snake.bank = 0; snake.kills = 0; snake.isDead = true; snake.trigger = false; }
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
        const hw = Math.max(390, (Math.max(...xs) - Math.min(...xs)) / 2 + 200), hh = Math.max(240, (Math.max(...ys) - Math.min(...ys)) / 2 + 130);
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
      isDead: false, isBoosting: false, shield: RULES.shield, boostTrail: 0, gun: "blaster", shots: 0, mines: 0, wheels: 0, magnet: 0, fireAt: 0, firedAt: -9, hurtAt: -9, riding: false, spin: 0, got: "", gotUntil: 0 });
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
      const a = this.random() * Math.PI * 2, speed = 20 + this.random() ** 2 * 260;
      this.particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 0.7, color });
    }
  }
  /** The players, best first. Wild snakes are in nobody's way to the top. */
  rankings() {
    return [...this.snakes.values()].sort((a, b) => b.bank - a.bank || b.kills - a.kills || b.score - a.score);
  }

  /** How many pieces of itself a snake can spend in the shop. */
  spare(s: SnakeState) { return Math.max(0, Math.floor(s.targetLength) - RULES.least); }
  /** `gun`: which one. The same one again means more shots; another one takes the place of what the snake had. */
  private give(s: SnakeState, item: Item, gun: Gun = "blaster") {
    const { gives, most, name } = SHOP[item];
    s.got = name; s.gotUntil = this.time + 1.6;
    if (item === "gun") {
      const g = GUNS[gun];
      s.shots = Math.min(g.most, (s.gun === gun ? s.shots : 0) + g.gives); s.gun = gun; s.got = g.name;
    } else if (item === "mines") s.mines = Math.min(most, s.mines + gives);
    else if (item === "shield") s.shield = Math.max(s.shield, gives);
    else s[item] = Math.min(most, s[item] + gives);
  }
  /** Whether the shop has nothing to sell to this snake there: nobody pays to lose a better gun. */
  keeps(s: SnakeState, item: Item) { return item === "gun" && s.gun !== "blaster" && s.shots > 0; }
  /** The shop: the snake pays with its own tail. False when it is too short, has something better, or isn't playing. */
  buy(id: string, item: Item) {
    const s = this.snakes.get(id), deal = SHOP[item];
    if (!s || !deal || s.isDead || this.phase !== "playing" || this.spare(s) < deal.price || this.keeps(s, item)) return false;
    const tail = s.segments[s.segments.length - 1];
    s.targetLength -= deal.price;
    this.give(s, item); this.burst(tail, s.player.color, 10);
    this.onSound?.("buy", { pan: this.pan(s.segments[0]) });
    return true;
  }
  /** One press of the fire button: a shot while the gun has some, otherwise a mine behind the tail. */
  fire(id: string) { const s = this.snakes.get(id); return s ? this.shoot(s) : false; }
  /** The fire button goes down or up. Held, the gun goes on shooting until it is empty; mines are laid one by one. */
  hold(id: string, down: boolean) {
    const s = this.snakes.get(id);
    if (!s) return;
    s.trigger = down && !s.isDead;
    if (down) this.shoot(s);
  }
  private shoot(s: SnakeState) {
    if (this.phase !== "playing" || s.isDead || this.time < s.fireAt) return false;
    const head = s.segments[0], cos = Math.cos(s.angle), sin = Math.sin(s.angle);
    if (s.shots > 0) {
      const { every, speed, life } = GUNS[s.gun], out = 14 * girth(s), x = head.x + cos * out, y = head.y + sin * out;
      s.shots--; s.fireAt = this.time + every; s.firedAt = this.time;
      const shot = (off: number, quick = 1) => this.bullets.push({ x, y, vx: Math.cos(s.angle + off) * speed * quick, vy: Math.sin(s.angle + off) * speed * quick, life, by: s, gun: s.gun });
      if (s.gun === "laser") this.beams.push({ x, y, x2: x + cos * BEAM, y2: y + sin * BEAM, life, by: s, hit: false }); // It hits at the next step, when everybody's place is known.
      else if (s.gun === "shotgun") for (let n = 0; n < PELLETS; n++) shot((n / (PELLETS - 1) * 2 - 1) * SPREAD, 0.88 + 0.24 * this.random());
      else shot(0);
      if (!s.bot) this.onSound?.(s.gun === "blaster" ? "shot" : s.gun, { pan: this.pan(head) });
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
    const way = { shut: false }, own = girth(s);
    if (s.wheels <= 0) this.scan(x, y, THIN * (own + 2 + GROW), (o, index) => (way.shut = o !== s && distance(o.segments[index], { x, y }) < (THIN * (own + girth(o) + 1)) ** 2));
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

  /** A hit makes a snake a little shorter, always at the end of its tail. Only one that has nothing left to give dies of it. */
  private sting(s: SnakeState, pieces: number, by: SnakeState, deaths: Map<SnakeState, End>) {
    if (deaths.has(s) || s.isDead) return;
    const spare = this.spare(s), lost = Math.min(pieces, spare), long = s.segments.length;
    if (!spare) { deaths.set(s, { by, how: "shot" }); return; }
    s.hurtAt = this.time; s.targetLength -= lost;
    for (let i = Math.max(1, long - lost); i < long; i += 3) this.addOrb(s.segments[i], s.player.color, 2);
    s.segments.length = Math.min(long, Math.floor(s.targetLength));
    if (!s.bot || !by.bot) this.onSound?.("snip", { pan: this.pan(s.segments[0]) });
  }
  /** A mine takes the tail off from this piece on. Near the head it is the end. */
  private cutAt(s: SnakeState, index: number, by: SnakeState, deaths: Map<SnakeState, End>) {
    if (deaths.has(s) || s.isDead || index >= s.segments.length) return;
    if (index < RULES.neck) { deaths.set(s, { by, how: "mine" }); return; }
    for (let i = index; i < s.segments.length; i += 3) this.addOrb(s.segments[i], s.player.color, 2);
    this.burst(s.segments[index], s.player.color, 12);
    s.segments.length = index; s.targetLength = index;
    if (!s.bot || !by.bot) {
      this.onSound?.("snip", { pan: this.pan(s.segments[index - 1]) });
      if (!s.bot && !by.bot) this.tell(`${by.player.name} blew off ${s.player.name}'s tail`, by.player.color);
    }
  }
  private tell(text: string, color: string) {
    const news = text[0].toUpperCase() + text.slice(1), same = this.feed.find(f => f.text === news);
    if (same) { same.until = this.time + 4; return; }
    this.feed.unshift({ text: news, color, until: this.time + 4 });
    this.feed = this.feed.slice(0, 3);
  }

  step(dt: number) {
    this.time += dt;
    this.particles = this.particles.filter(p => {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; const slow = 1 - 3.2 * dt; p.vx *= slow; p.vy *= slow; return p.life > 0;
    });
    this.blasts = this.blasts.filter(b => (b.life -= dt) > 0);
    this.flares = this.flares.filter(f => (f.life -= dt) > 0);
    this.beams = this.beams.filter(b => !b.hit || (b.life -= dt) > 0);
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
      if (s.wheels > 0) s.riding = true;
      s.shield = Math.max(0, s.shield - dt); s.wheels = Math.max(0, s.wheels - dt); s.magnet = Math.max(0, s.magnet - dt);
      // A snake leans into a turn and out of it again, instead of turning like a tap.
      s.spin += (clamp(turn(s.angle, s.targetAngle) * 8, -4.3, 4.3) - s.spin) * Math.min(1, dt * 24);
      s.angle += s.spin * dt;
      if (s.trigger && s.shots > 0) this.shoot(s);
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
      const own = girth(s), edge = RULES.radius + THIN * (own - 1);
      if (h.x < edge || h.y < edge || h.x > this.width - edge || h.y > this.height - edge) {
        if (s.shield > 0) {
          h.x = clamp(h.x, edge + 1, this.width - edge - 1); h.y = clamp(h.y, edge + 1, this.height - edge - 1);
          s.targetAngle = Math.atan2(this.height / 2 - h.y, this.width / 2 - h.x);
        } else deaths.set(s, { by: null, how: "edge" });
      }
      if (s.shield > 0) continue;
      const on = { top: false };
      this.scan(h.x, h.y, THIN * (own + 1 + GROW), (o, index) => {
        if (o === s || distance(o.segments[index], h) >= (THIN * (own + girth(o))) ** 2) return;
        if (s.riding) { on.top = true; return; } // On wheels, over the other one.
        deaths.set(s, { by: o, how: "cut" });
        if (index < 3 && !o.riding) deaths.set(o, { by: s, how: "cut" });
      });
      // Wheels that run out on top of somebody hold until the head is down again: nobody dies for the clock.
      if (s.wheels <= 0 && !on.top) s.riding = false;
    }
    /** What goes off in this step: mines and rockets. */
    const off: (Point & { by: SnakeState; reach: number; rocket: boolean })[] = [];
    const mineAt = (p: Point) => { const m = this.mines.find(m => m.until > 0 && distance(m, p) < 16 ** 2); if (m) { m.until = 0; m.armed = 0; } return m; }; // It goes off below.
    // A laser is there at once, from the gun to the edge of its reach, and hits everybody it crosses.
    for (const b of this.beams) {
      if (b.hit) continue;
      b.hit = true;
      const cos = (b.x2 - b.x) / BEAM, sin = (b.y2 - b.y) / BEAM, crossed = new Map<SnakeState, number>(); let d = 0;
      for (; d <= BEAM; d += 8) {
        const x = b.x + cos * d, y = b.y + sin * d;
        if (x < 0 || y < 0 || x > this.width || y > this.height) break;
        this.scan(x, y, THIN * (1 + GROW) + 4, (o, index) => { if (o !== b.by && index < (crossed.get(o) ?? Infinity) && distance(o.segments[index], { x, y }) < (THIN * girth(o) + 4) ** 2) crossed.set(o, index); });
        mineAt({ x, y });
      }
      b.x2 = b.x + cos * d; b.y2 = b.y + sin * d;
      for (const [s, index] of crossed) { this.burst(s.segments[index], "#f04a22", 10); this.sting(s, GUNS.laser.bite, b.by, deaths); }
    }
    // Shots fly straight and make whoever they meet a little shorter. A rocket goes off where it meets something, or where its way ends.
    this.bullets = this.bullets.filter(b => {
      b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
      const rocket = b.gun === "rocket", gone = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > this.width || b.y > this.height;
      const bang = () => { if (rocket) off.push({ x: clamp(b.x, 0, this.width), y: clamp(b.y, 0, this.height), by: b.by, reach: ROCKET, rocket: true }); return false; };
      if (gone) return bang();
      const hit = { snake: null as SnakeState | null };
      this.scan(b.x, b.y, THIN * (1 + GROW) + 5, (o, index) => { if (o === b.by || distance(o.segments[index], b) >= (THIN * girth(o) + 5) ** 2) return; hit.snake = o; return true; });
      if (hit.snake) { if (rocket) return bang(); this.burst(b, "#f04a22", 7); this.sting(hit.snake, GUNS[b.gun].bite, b.by, deaths); return false; }
      return mineAt(b) ? bang() : true;
    });
    // Mines wait for a head that isn't their owner's. One blast sets off its neighbours.
    const ready = (m: Mine) => { off.push({ x: m.x, y: m.y, by: m.by, reach: MINE.blast, rocket: false }); m.until = -1; };
    for (const m of this.mines) {
      if (m.until <= 0) ready(m);
      else if (this.time >= m.until) m.until = -1; // Too old: it goes without a bang.
      else if (this.time >= m.armed && alive.some(s => s !== m.by && s.shield <= 0 && distance(s.segments[0], m) < (MINE.trigger + THIN * (girth(s) - 1)) ** 2)) ready(m);
    }
    for (let n = 0; n < off.length; n++) {
      const m = off[n];
      this.blasts.push({ x: m.x, y: m.y, life: BLAST_LIFE, reach: m.reach }); this.burst({ x: m.x, y: m.y }, "#f04a22", 26);
      const nearest = new Map<SnakeState, number>();
      this.scan(m.x, m.y, m.reach, (o, index) => { if (o !== m.by && index < (nearest.get(o) ?? Infinity)) nearest.set(o, index); });
      for (const [s, index] of nearest) if (m.rocket) this.sting(s, GUNS.rocket.bite, m.by, deaths); else this.cutAt(s, index, m.by, deaths);
      for (const o of this.mines) if (o.until > 0 && distance(o, m) < m.reach ** 2) ready(o);
      if (!m.by.bot || [...nearest.keys()].some(s => !s.bot)) this.onSound?.("boom", { pan: this.pan(m) });
    }
    this.mines = this.mines.filter(m => m.until > 0);

    for (const [s, end] of deaths) {
      const by = end.by && !deaths.has(end.by) ? end.by : null;
      s.isDead = true; s.isBoosting = s.trigger = s.riding = false; s.respawnAt = this.time + (s.bot ? 3 : 1.5);
      s.shots = s.mines = s.wheels = s.magnet = 0;
      if (by) { by.kills++; by.bank += 100; }
      // What is left of it lies scattered along its way, wider where it was thicker.
      const wide = 16 * girth(s);
      s.segments.forEach((p, i) => { if (i % 3 === 0) this.addOrb({ x: p.x + (this.random() - 0.5) * wide, y: p.y + (this.random() - 0.5) * wide }, s.player.color, 3); });
      this.burst(s.segments[0], s.player.color, 34);
      this.flares.push({ x: s.segments[0].x, y: s.segments[0].y, life: FLARE_LIFE, color: s.player.color, big: !s.bot || Boolean(end.by && !end.by.bot) });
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
      const head = s.segments[0], more = THIN * (girth(s) - 1); // A thicker snake has a wider mouth.
      for (let i = this.crates.length - 1; i >= 0; i--) {
        if (distance(head, this.crates[i]) > (30 + more) ** 2) continue;
        this.burst(this.crates[i], "#ffdb2e", 14);
        this.crates.splice(i, 1);
        // Wild snakes get the plain gun: a laser is for people.
        this.give(s, ITEMS[Math.floor(this.random() * ITEMS.length)], s.bot ? "blaster" : ARSENAL[Math.floor(this.random() * ARSENAL.length)]);
        if (!s.bot) this.onSound?.("box", { pan: this.pan(head) });
      }
      const pulls = s.magnet > 0, most = s.bot ? 140 : RULES.maxLength, bite = 20 + more, reach = pulls ? MAGNET.reach : bite;
      for (let i = this.food.length - 1; i >= 0; i--) {
        const orb = this.food[i], dx = orb.x - head.x;
        if (dx > reach || dx < -reach) continue; // Nearly all of the map's food is nowhere near this head.
        const d = dx * dx + (orb.y - head.y) ** 2;
        if (d > bite ** 2) {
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
