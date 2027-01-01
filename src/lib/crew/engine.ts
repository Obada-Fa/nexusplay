import { LEVELS, type Level } from "./levels.ts";

/**
 * Clay Crew: friends help each other through the rooms of a broken space station. Everything that happens is decided here,
 * in steps of 1/60 s; the picture only shows it. One unit is a little less than an astronaut is high. y goes up, and a body's
 * x and y are its left and lower edge.
 */
export const CREW = {
  step: 1 / 60, w: 0.86, h: 1.3, run: 5.6, gravity: 30, jump: 2.35, toss: 2.4, throwX: 8.6, throwY: 9.4, rope: 5, seats: 8,
  /** Seconds: until a room starts again after a fall, a cleared room is shown, a lost phone is waited for. */
  resetFor: 1.3, doneFor: 9, waitFor: 6,
  /** Rooms until the evening gets its points. */
  chapter: 5,
};
/** Somebody at the TV's own keyboard, for when there are too few phones. */
export const KEYBOARD = "crew:keyboard";
/** The one astronaut that everybody steers together. */
export const TOGETHER = "crew:together";

export interface Rect { x: number; y: number; w: number; h: number }
export interface Pad extends Rect { id: string; need: number; latch: boolean; act?: "swap" | "fire"; zone: boolean; down: boolean; weight: number }
export interface Mover extends Rect { id: string; kind: "gate" | "bridge" | "lift"; home: { x: number; y: number }; to: { x: number; y: number }; out: number; back: number; pads: string[]; all: boolean; /** This button alone is enough as well. */ also: string; /** Once open it stays open. */ stays: boolean; load: number; cycle: boolean; at: number; way: 1 | -1; riders: number }
export interface Body extends Rect { vx: number; vy: number; on: unknown }
export interface Crate extends Body { id: string; need: number; home: { x: number; y: number }; pushers: number; going: -1 | 0 | 1 }
export type Role = "left" | "right" | "jump";
export interface Input { x: -1 | 0 | 1; jump: boolean; grab: boolean }
export interface Actor extends Body {
  id: string; color: string; face: -1 | 1; in: Input; size: number; state: "free" | "loaded" | "flung" | "inside" | "gone";
  buf: number; grabBuf: number; coyote: number; rising: boolean; carry: Actor | null; held: Actor | null; thrown: boolean; shot: boolean; doorFor: number; doorOff: number; hang: number;
  /** Without gravity: where the next kick goes, and how long until there is one. */ angle: number; puff: number;
  from: { x: number; y: number }; /** Where a flight ends; null: back at the start. */ goal: { x: number; y: number } | null; t: number; pushing: boolean; squash: number; oof: number;
}
export interface Stats { falls: number; jumps: number; throws: number; woke: number; letGo: number; carried: number }
export interface Person { id: string; name: string; color: string; away: boolean; lost: number; in: Input; roles: Role[]; stats: Stats }
export interface Alien extends Rect { from: number; to: number; mood: "asleep" | "stirring" | "awake"; t: number }
export interface Cannon { x: number; y: number; angle: number; t: number; low: number; high: number; power: number; who: Actor | null; recoil: number }
export interface Link { a: Actor; b: Actor; len: number; taut: boolean }
export type Phase = "lobby" | "ready" | "play" | "reset" | "done" | "over";
export type EventKind = "jump" | "land" | "oof" | "grab" | "throw" | "key" | "door" | "enter" | "press" | "release" | "crate" | "fall" | "stir" | "wake" | "caught" | "load" | "cannon" | "flag" | "clear" | "again" | "swap" | "lamp" | "puff" | "count" | "go" | "over";
export interface CrewEvent { kind: EventKind; x?: number; y?: number; who?: string }
export interface Award { id: string; name: string; color: string; text: string }
export interface CrewStatus {
  playerId: string; phase: Phase; level: number; title: string; hint: string; cleared: number[]; people: number; mode: Level["mode"];
  roles: Role[]; grab: "Grab" | "Throw" | "Pull" | "Lamp" | null; state: Actor["state"] | "wait"; held: boolean; key: boolean; lamp: boolean; size: number; falls: number;
}

const EPS = 1e-4;
const freshStats = (): Stats => ({ falls: 0, jumps: 0, throws: 0, woke: 0, letGo: 0, carried: 0 });
const idle = (): Input => ({ x: 0, jump: false, grab: false });
export const midX = (r: Rect) => r.x + r.w / 2, midY = (r: Rect) => r.y + r.h / 2;
const over = (a: number, aw: number, b: number, bw: number) => a + aw > b + EPS && b + bw > a + EPS;
export const hits = (a: Rect, b: Rect) => over(a.x, a.w, b.x, b.w) && over(a.y, a.h, b.y, b.h);
const towards = (v: number, goal: number, by: number) => v < goal ? Math.min(goal, v + by) : Math.max(goal, v - by);
const ROLES: Role[] = ["left", "right", "jump"];

export class CrewEngine {
  phase: Phase = "lobby";
  people: Person[] = [];
  actors: Actor[] = [];
  index = 0; time = 0; timer = 0; clock = 0; cleared = new Set<number>(); streak = 0;
  level!: Level; solids: Rect[] = []; pads: Pad[] = []; movers: Mover[] = []; crates: Crate[] = []; spikes: Rect[] = [];
  key: Rect & { home: { x: number; y: number }; by: Actor | null; used: boolean } = { x: 0, y: 0, w: 0.9, h: 0.9, home: { x: 0, y: 0 }, by: null, used: false };
  door: Rect & { open: boolean } = { x: 0, y: 0, w: 1.9, h: 2.5, open: false };
  flag = -1; alien: Alien | null = null; cannon: Cannon | null = null; lamp: Actor | null = null; links: Link[] = []; order = 0;
  events: CrewEvent[] = []; awards: Award[] = []; total = new Map<string, Stats>(); best = new Map<number, number>();
  /** Counts up with every room that is built, so the picture knows when to build too. */
  built = 0; fell: Actor | null = null;
  private random: () => number; private saved: (() => void) | null = null;

  constructor(random: () => number = Math.random) { this.random = random; this.build(0); this.phase = "lobby"; }

  // ── People ──────────────────────────────────────────────────────────────────────────────────────────────────────
  person(id: string) { return this.people.find(p => p.id === id); }
  get here() { return this.people.filter(p => !p.away); }
  add(p: { id: string; name: string; color: string }) {
    const old = this.person(p.id); if (old) { Object.assign(old, { name: p.name, color: p.color }); return; }
    if (this.people.length >= CREW.seats + 1) return;
    this.people.push({ id: p.id, name: p.name, color: p.color, away: false, lost: 0, in: idle(), roles: [], stats: freshStats() });
    this.latecomer();
  }
  /** Somebody comes in during a room: they start where the others start. More friends never make a room impossible. */
  private latecomer() {
    if (this.phase === "lobby" || this.phase === "over" || this.phase === "done") return;
    if (this.level.mode === "together") { this.deal(); return; }
    for (const p of this.here) if (!this.actors.some(a => a.id === p.id)) { const a = this.actor(p.id, p.color); this.actors.push(a); this.seat([a]); }
    this.sizes(); this.tie();
  }
  remove(id: string) { const at = this.people.findIndex(p => p.id === id); if (at < 0) return; const was = !this.people[at].away; this.people.splice(at, 1); if (was || this.actors.some(a => a.id === id)) this.fewer(); }
  away(id: string, gone: boolean) {
    const p = this.person(id); if (!p || p.away === gone) return;
    p.away = gone; p.lost = 0; p.in = idle(); const a = this.actors.find(a => a.id === id); if (a) a.in = idle();
    if (!gone) this.latecomer();
  }
  /** With one friend less a room may need more than there are: it is built again for those who are left. */
  private fewer() {
    if (this.phase === "ready" || this.phase === "play" || this.phase === "reset") { if (this.here.length < 2) this.lobby(); else this.start(this.index); }
    else this.actors = this.actors.filter(a => a.id === TOGETHER || this.person(a.id));
  }

  // ── What phones do ──────────────────────────────────────────────────────────────────────────────────────────────
  input(id: string, x: number, jump: boolean, grab: boolean) {
    const p = this.person(id); if (!p || p.away) return;
    const was = p.in; p.in = { x: x < 0 ? -1 : x > 0 ? 1 : 0, jump, grab };
    if (this.phase !== "play") return;
    if (this.level.mode === "together") { this.joint(p, was); return; }
    const a = this.actors.find(a => a.id === id); if (!a) return;
    a.in = p.in; if (jump && !was.jump) a.buf = 0.13; if (grab && !was.grab) a.grabBuf = 0.1;
  }
  private joint(p: Person, was: Input) {
    const a = this.actors[0]; if (!a) return;
    const has = (r: Role) => this.here.some(q => q.roles.includes(r) && (r === "jump" ? q.in.jump : r === "left" ? q.in.x < 0 : q.in.x > 0));
    a.in = { x: (Number(has("right")) - Number(has("left"))) as Input["x"], jump: has("jump"), grab: false };
    if (p.roles.includes("jump") && p.in.jump && !was.jump) a.buf = 0.13;
  }
  /** Lets go of everything, for example after a pause. */
  release() { for (const p of this.people) p.in = idle(); for (const a of this.actors) a.in = idle(); }
  lobby() { this.phase = "lobby"; this.timer = 0; }
  /** After a cleared room: the next one. */
  next() {
    if (this.phase === "done") { if (this.streak >= CREW.chapter || this.index === LEVELS.length - 1) this.finish(); else this.start(this.index + 1); }
    else if (this.phase === "over") { this.total.clear(); this.streak = 0; if (this.index < LEVELS.length - 1) this.index++; else this.index = 0; this.lobby(); }
  }
  private finish() { this.phase = "over"; this.timer = 0; this.awards = this.honours(this.total); this.say("over"); }

  // ── Rooms ───────────────────────────────────────────────────────────────────────────────────────────────────────
  start(index: number) {
    if (this.here.length < 2 || !LEVELS[index]) return false;
    for (const p of this.people) p.stats = freshStats();
    this.build(index); this.phase = "ready"; this.timer = 3; this.clock = 0; this.say("count"); return true;
  }
  again() { if (this.phase === "play" || this.phase === "ready" || this.phase === "reset") this.start(this.index); }
  private build(index: number) {
    this.index = index; const n = Math.max(2, this.here.length), L = this.level = LEVELS[index].make(n); this.built++; this.fell = null;
    this.solids = L.solids; this.spikes = L.spikes ?? [];
    this.pads = (L.pads ?? []).map(p => ({ w: 1.5, h: 0.25, need: 1, latch: false, zone: false, ...p, down: false, weight: 0 }));
    this.movers = (L.movers ?? []).map(m => ({ out: 4, back: 2.5, pads: [], all: false, also: "", stays: false, load: 0, cycle: false, ...m, home: { x: m.x, y: m.y }, at: 0, way: 1, riders: 0 }));
    this.crates = (L.crates ?? []).map(c => ({ ...c, home: { x: c.x, y: c.y }, vx: 0, vy: 0, on: null, pushers: 0, going: 0 }));
    this.key = { x: L.key[0] - 0.45, y: L.key[1], w: 0.9, h: 0.9, home: { x: L.key[0] - 0.45, y: L.key[1] }, by: null, used: false };
    this.door = { x: L.door[0] - 0.95, y: L.door[1], w: 1.9, h: 2.5, open: false };
    this.alien = L.alien ? { ...L.alien, mood: "asleep", t: 4 } : null;
    this.cannon = L.cannon ? { ...L.cannon, angle: L.cannon.low, t: 0, who: null, recoil: 0 } : null;
    this.flag = -1; this.time = 0; this.order = 0; this.links = [];
    this.actors = L.mode === "together" ? [this.actor(TOGETHER, "#efe7d8")] : this.here.map(p => this.actor(p.id, p.color));
    if (L.mode === "together") this.deal();
    this.sizes(); this.seat(this.actors); this.tie(); this.lamp = L.dark ? this.actors[0] ?? null : null; this.save();
  }
  private actor(id: string, color: string): Actor {
    return { id, color, x: 0, y: 0, w: CREW.w, h: CREW.h, vx: 0, vy: 0, on: null, face: 1, in: idle(), size: 1, state: "free", buf: 0, grabBuf: 0, coyote: 0, rising: false, carry: null, held: null, thrown: false, shot: false, doorFor: 0, doorOff: 0, hang: 0, angle: 0, puff: 0, from: { x: 0, y: 0 }, goal: null, t: 0, pushing: false, squash: 0, oof: 0 };
  }
  /** Side by side at the start or at the last flag; with many, the second four stand on the heads of the first. */
  private seat(list: Actor[]) {
    const at = this.flag < 0 ? this.level.spawn : this.level.flags![this.flag], wide = Math.max(...list.map(a => a.w)) + 0.14, across = Math.min(4, list.length), tall = new Array(across).fill(0);
    list.forEach((a, i) => { const col = i % across; this.drop(a); Object.assign(a, { x: at[0] + (col - (across - 1) / 2) * wide - a.w / 2, y: at[1] + tall[col] + 0.02, vx: 0, vy: 0, on: null, state: "free", thrown: false, shot: false, face: 1, doorFor: 0, goal: null, in: this.person(a.id)?.in ?? idle() }); tall[col] += a.h + 0.02; });
  }
  /** Who has which button of the one astronaut; dealt again at every flag. */
  private deal() {
    const here = this.here, n = here.length; if (!n) return;
    here.forEach((p, i) => { p.roles = n === 2 ? ((i + this.order) % 2 ? ["right"] : ["left", "jump"]) : [ROLES[(i + this.order) % 3]]; p.in = idle(); });
    if (this.actors[0]) this.actors[0].in = idle();
  }
  /** One giant, one tiny, and the rest as always. */
  private sizes() {
    if (!this.level.sizes) return; const n = this.actors.length;
    this.actors.forEach((a, i) => { const turn = (i + this.order) % n, size = turn === 0 ? 1.7 : turn === 1 ? 0.62 : 1; this.resize(a, size); });
  }
  private resize(a: Actor, size: number) { const mid = midX(a); a.size = size; a.w = CREW.w * size; a.h = CREW.h * size; a.x = mid - a.w / 2; }
  private tie() { this.links = []; if (this.level.rope) this.relink(); }
  private relink() {
    const list = this.actors.filter(a => a.state === "free" || a.state === "gone" || a.state === "flung"), old = this.links;
    this.links = list.slice(1).map((b, i) => { const a = list[i], was = old.find(l => l.a === a && l.b === b); return was ?? { a, b, len: Math.max(CREW.rope, Math.hypot(midX(a) - midX(b), midY(a) - midY(b))), taut: false }; });
  }
  /** Remembers the room as it is now, for the next fall. */
  private save() {
    const crates = this.crates.map(c => ({ x: c.x, y: c.y })), movers = this.movers.map(m => ({ x: m.x, y: m.y, at: m.at, way: m.way })), pads = this.pads.map(p => p.latch && p.down), { used } = this.key, { open } = this.door, by = this.key.by, order = this.order;
    this.saved = () => {
      this.crates.forEach((c, i) => Object.assign(c, crates[i], { vx: 0, vy: 0, on: null })); this.movers.forEach((m, i) => Object.assign(m, movers[i])); this.pads.forEach((p, i) => { p.down = pads[i]; p.weight = 0; });
      this.door.open = open; Object.assign(this.key, this.key.home, { used, by: by && this.actors.includes(by) ? by : null }); this.order = order;
    };
  }
  private restore() {
    this.saved?.(); this.fell = null; for (const a of this.actors) { a.carry = a.held = null; }
    if (this.cannon) { this.cannon.who = null; } if (this.alien) Object.assign(this.alien, { mood: "asleep", t: 3 });
    this.sizes(); if (this.level.mode === "together") this.deal(); this.seat(this.actors); this.tie(); if (this.level.dark && (!this.lamp || !this.actors.includes(this.lamp))) this.lamp = this.actors[0] ?? null;
    this.phase = "play"; this.say("again");
  }

  say(kind: EventKind, r?: Rect | null, who?: string) { this.events.push({ kind, ...(r && { x: midX(r), y: midY(r) }), ...(who && { who }) }); }
  private stat(a: Actor, what: keyof Stats) { const p = this.person(a.id); if (p) p.stats[what]++; }

  // ── Time ────────────────────────────────────────────────────────────────────────────────────────────────────────
  step() {
    const dt = CREW.step; this.clock += dt;
    let gone = false; for (const p of this.people) if (p.away && (p.lost += dt) >= CREW.waitFor && this.actors.some(a => a.id === p.id)) { this.actors = this.actors.filter(a => a.id !== p.id); gone = true; }
    if (gone) { this.fewer(); return; }
    if (this.phase === "ready") { const was = Math.ceil(this.timer); this.timer -= dt; if (this.timer <= 0) { this.phase = "play"; this.release(); this.say("go"); } else if (Math.ceil(this.timer) < was) this.say("count"); return; }
    if (this.phase === "done") { this.timer -= dt; if (this.timer <= 0) this.next(); return; }
    if (this.phase === "reset") { this.timer -= dt; for (const a of this.actors) if (a === this.fell) { a.vy -= CREW.gravity * dt; a.y += a.vy * dt; } if (this.timer <= 0) this.restore(); return; }
    if (this.phase !== "play") return;
    this.time += dt;
    this.moveMovers(dt); this.moveCrates(dt);
    const free = this.actors.filter(a => a.state === "free" && !a.held);
    if (this.level.mode === "float") for (const a of free) this.float(a, dt);
    else {
      for (const a of free) this.wish(a, dt);
      // Whoever is in front goes first, so nobody is pushed twice in one step.
      for (const a of [...free.filter(a => a.vx > 0).sort((a, b) => b.x - a.x), ...free.filter(a => a.vx < 0).sort((a, b) => a.x - b.x)]) { const d = a.vx * dt, went = this.push(a, d, []); if (Math.abs(went) < Math.abs(d) - 1e-3) a.vx = a.shot ? -a.vx * 0.25 : went / dt; }
      for (const a of free.sort((a, b) => a.y - b.y)) { a.vy = Math.max(-19, a.vy - CREW.gravity * dt); this.fallBy(a, a.vy * dt); }
      if (this.level.rope) this.pull(dt);
    }
    for (const a of this.actors) { if (a.held) { a.x = midX(a.held) - a.w / 2; a.y = a.held.y + a.held.h; a.vx = a.held.vx; a.vy = 0; a.on = null; } this.acts(a, dt); }
    this.press(); this.watch(dt); this.shoot(dt); this.things(dt);
  }

  // ── Walking, jumping, pushing ───────────────────────────────────────────────────────────────────────────────────
  private solid(a: Body) { return this.actors.filter(o => o !== a && o.state === "free" && !o.held && !(a as Actor).shot && !o.shot); }
  /** How high it is with whoever is carried. */
  private tall(a: Body) { return a.h + ((a as Actor).carry?.h ?? 0); }
  private rider(a: Body) { return this.actors.some(o => o !== a && o.state === "free" && o.on === a) || this.crates.some(c => c.on === a); }
  private wish(a: Actor, dt: number) {
    const ground = a.on !== null, goal = a.in.x * CREW.run * (a.carry ? 0.72 : 1) * (a.size > 1.2 ? 0.85 : 1);
    if (a.in.x) a.face = a.in.x;
    a.pushing = false; let most = Math.abs(goal);
    if (a.in.x) {
      const front = this.ahead(a, a.in.x);
      if (front.some(o => this.crates.includes(o as Crate))) { a.pushing = true; most = Math.min(most, 2.4); }
      else if (front.length) { a.pushing = true; const o = front[0] as Actor; most = Math.min(most, o.in.x === -a.in.x && o.on ? 0 : 3.6); }
    }
    a.vx = towards(a.vx, Math.sign(goal) * most, (a.shot ? 0 : a.thrown ? a.in.x ? 9 : 1 : ground ? 62 : 40) * dt);
    a.coyote = ground ? 0.09 : Math.max(0, a.coyote - dt); a.buf = Math.max(0, a.buf - dt); a.hang = Math.max(0, a.hang - dt); a.doorOff = Math.max(0, a.doorOff - dt); a.squash = Math.max(0, a.squash - dt * 4); a.oof = Math.max(0, a.oof - dt);
    const rope = !ground && a.hang <= 0 && this.links.some(l => l.taut && (l.a === a || l.b === a) && (o => o.on !== null && o.y > a.y)(l.a === a ? l.b : l.a));
    if (a.buf > 0 && (a.coyote > 0 || rope)) {
      a.buf = 0;
      if (a.carry || this.rider(a)) { a.oof = 0.4; this.say("oof", a, a.id); } // too heavy
      else { a.vy = Math.sqrt(2 * CREW.gravity * CREW.jump); a.coyote = 0; a.on = null; a.rising = true; if (rope) a.hang = 0.7; this.stat(a, "jumps"); this.say("jump", a, a.id); }
    }
    if (a.rising && !a.in.jump && a.vy > 4) a.vy = towards(a.vy, 4, 70 * dt);
    if (a.vy <= 0) a.rising = false;
  }
  /** Friends and crates right in front. */
  private ahead(a: Actor, way: number): Body[] {
    return [...this.crates, ...this.solid(a)].filter(o => over(a.y, this.tall(a), o.y, o.h) && (way > 0 ? o.x - a.x - a.w : a.x - o.x - o.w) < 0.04 && (way > 0 ? o.x + o.w > a.x + a.w : o.x < a.x));
  }
  /** Moves sideways as far as there is room, taking along who is in the way and who stands on top. Returns how far. */
  push(b: Body, dx: number, seen: Body[]): number {
    if (Math.abs(dx) < 1e-7) return 0;
    const way = Math.sign(dx), tall = this.tall(b); let go = Math.abs(dx);
    const gap = (o: Rect) => over(b.y, tall, o.y, o.h) ? way > 0 ? o.x - b.x - b.w : b.x - o.x - o.w : Infinity;
    for (const o of this.solids) { const g = gap(o); if (g > -0.3 && g < go) go = Math.max(0, g); }
    for (const o of this.movers) { const g = gap(o); if (g > -0.3 && g < go) go = Math.max(0, g); }
    const near = [...this.crates, ...("id" in b && this.actors.includes(b as Actor) ? this.solid(b) : this.actors.filter(o => o.state === "free" && !o.held))];
    for (const o of near) {
      if (o === b || seen.includes(o)) continue; const g = gap(o); if (g < -0.3 || g >= go) continue;
      const crate = this.crates.includes(o as Crate), rest = go - Math.max(0, g), may = !crate || (o as Crate).going === way;
      go = Math.max(0, g) + (may ? Math.abs(this.push(o, rest * way, [...seen, b])) : 0);
    }
    b.x += go * way;
    for (const r of [...this.actors, ...this.crates]) if (r !== b && r.on === b && !seen.includes(r) && !("state" in r && (r.state !== "free" || r.held))) this.push(r, go * way, [...seen, b]);
    return go * way;
  }
  /** Moves up or down until something is there. */
  private fallBy(b: Body, dy: number, quiet = false) {
    const down = dy < 0, tall = this.tall(b), hero = this.actors.includes(b as Actor) ? b as Actor : null; let go = Math.abs(dy), stop: unknown = null;
    const look = (o: Rect) => { if (!over(b.x + 0.03, b.w - 0.06, o.x, o.w)) return; const g = down ? b.y - o.y - o.h : o.y - b.y - tall; if (g > -0.35 && g < go + (down ? 0.001 : 0)) { go = Math.max(0, g); stop = o; } };
    for (const o of this.solids) look(o); for (const o of this.movers) look(o); for (const o of this.crates) if (o !== b) look(o);
    for (const o of hero ? this.solid(b) : this.actors.filter(o => o.state === "free" && !o.held)) {
      if (!down) { if (over(b.x + 0.03, b.w - 0.06, o.x, o.w)) { const g = o.y - b.y - tall; if (g > -0.35 && g < go) { const rest = go - Math.max(0, g), at = o.y; this.fallBy(o, rest, true); if (o.y - at < rest - 1e-5) { go = Math.max(0, g) + o.y - at; stop = o; } } } }
      else look(o);
    }
    b.y += down ? -go : go; if (quiet) return;
    if (!down) { b.on = null; if (stop) b.vy = Math.min(0, b.vy); return; }
    const was = b.on; b.on = stop;
    if (stop) { if (hero) { if (!was && b.vy < -7) { hero.squash = Math.min(1, -b.vy / 15); this.say("land", b); if (this.actors.includes(stop as Actor)) { (stop as Actor).squash = 1; (stop as Actor).oof = 0.3; } } hero.thrown = false; if (hero.shot) { hero.shot = false; hero.vx *= 0.3; } } else if (!was && b.vy < -4) this.say("crate", b); b.vy = 0; }
  }

  // ── Without gravity ─────────────────────────────────────────────────────────────────────────────────────────────
  private float(a: Actor, dt: number) {
    a.angle -= a.in.x * 3.6 * dt; a.face = Math.cos(a.angle) < 0 ? -1 : 1; a.puff = Math.max(0, a.puff - dt); a.buf = Math.max(0, a.buf - dt); a.doorOff = Math.max(0, a.doorOff - dt); a.on = null;
    const drag = Math.exp(-0.75 * dt); a.vx *= drag; a.vy *= drag;
    if (a.buf > 0 && a.puff <= 0) {
      const reach = { x: a.x - 0.25, y: a.y - 0.25, w: a.w + 0.5, h: a.h + 0.5 }, mate = this.solid(a).find(o => hits(reach, o)) as Actor | undefined, wall = [...this.solids, ...this.movers].some(o => hits(reach, o));
      const kick = mate || wall ? 7 : 3.4, c = Math.cos(a.angle), s = Math.sin(a.angle);
      a.vx = a.vx * 0.4 + c * kick; a.vy = a.vy * 0.4 + s * kick; if (mate) { mate.vx -= c * 5; mate.vy -= s * 5; }
      a.buf = 0; a.puff = 0.38; this.stat(a, "jumps"); this.say("puff", a, a.id);
    }
    const dx = a.vx * dt, dy = a.vy * dt, went = this.push(a, dx, []); if (Math.abs(went - dx) > 1e-4) a.vx *= -0.35;
    const y = a.y, vy = a.vy; this.fallBy(a, dy); a.on = null; if (Math.abs(a.y - y - dy) > 1e-4) a.vy = -vy * 0.35; else a.vy = vy;
  }

  // ── The line between friends ────────────────────────────────────────────────────────────────────────────────────
  private pull(dt: number) {
    this.relink();
    for (const l of this.links) {
      const reel = [l.a, l.b].some(a => a.in.grab && a.on !== null);
      l.len = reel ? Math.max(1.5, Math.min(l.len, Math.hypot(midX(l.a) - midX(l.b), midY(l.a) - midY(l.b)) + 0.1) - 3 * dt) : towards(l.len, CREW.rope, (l.len > CREW.rope ? 6 : 3.5) * dt); l.taut = false;
    }
    for (const l of this.links) for (const [up, low] of [[l.a, l.b], [l.b, l.a]]) if (up.in.grab && up.on !== null && up.state === "free" && low.state === "free" && low.on === null && low.y < up.y + 0.05 && low.vy < 1 && l.len <= 1.56) this.hoist(up, low);
    /** Standing still and holding on is as good as a rock. */
    const give = (a: Actor) => (a.on === null ? 1 : a.in.x === 0 ? 0.02 : 0.14) / (a.size * a.size);
    for (let round = 0; round < 5; round++) for (const l of this.links) {
      const { a, b } = l; if (a.state !== "free" || b.state !== "free") continue;
      const dx = midX(b) - midX(a), dy = midY(b) - midY(a), d = Math.hypot(dx, dy); if (d <= l.len || d < 0.01) continue;
      l.taut = true; const ux = dx / d, uy = dy / d, wa = give(a), wb = give(b), sum = wa + wb, part = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (part > 0) { const j = part / sum; a.vx += ux * j * wa; a.vy += uy * j * wa; b.vx -= ux * j * wb; b.vy -= uy * j * wb; }
      const fix = Math.min(0.25, d - l.len) * 0.6 / sum;
      for (const [who, by] of [[a, fix * wa], [b, -fix * wb]] as const) { this.push(who, ux * by, []); if (Math.abs(uy * by) > 1e-6) this.fallBy(who, uy * by, true); }
    }
  }

  /** Pulled up all the way: over the edge, onto the helmet of whoever pulled. */
  private hoist(up: Actor, low: Actor) {
    let top = up; for (let more: Actor | undefined; (more = this.actors.find(o => o !== low && o.state === "free" && o.on === top)); ) top = more;
    const goal = { x: midX(up) - low.w / 2, y: top.y + top.h + 0.03 }; if ([...this.solids, ...this.movers].some(s => hits({ ...goal, w: low.w, h: low.h }, s))) return;
    low.from = { x: low.x, y: low.y }; low.goal = goal; low.t = 1; low.state = "flung"; low.vx = low.vy = 0; this.say("grab", low, up.id);
  }

  // ── Crates, lifts, bridges and buttons ──────────────────────────────────────────────────────────────────────────
  strength(a: Actor) { return a.size > 1.2 ? 3 : 1; }
  private moveCrates(dt: number) {
    for (const c of this.crates) {
      let best = 0; c.going = 0;
      for (const way of [-1, 1] as const) {
        const line = this.actors.filter(a => a.state === "free" && !a.held && a.on !== null && a.in.x === way), got = new Set<Actor>(), queue: Rect[] = [c];
        while (queue.length) { const at = queue.pop()!; for (const a of line) if (!got.has(a) && over(a.y, a.h, at.y, at.h) && Math.abs(way > 0 ? at.x - a.x - a.w : a.x - at.x - at.w) < 0.06) { got.add(a); queue.push(a); } }
        const force = [...got].reduce((n, a) => n + this.strength(a), 0); best = Math.max(best, force); if (force >= c.need) c.going = way;
      }
      c.pushers = best; c.vy = Math.max(-16, c.vy - CREW.gravity * dt); this.fallBy(c, c.vy * dt);
      if (c.y < this.level.bottom) { Object.assign(c, c.home, { vy: 0 }); }
    }
  }
  private moveMovers(dt: number) {
    for (const m of this.movers) {
      const pads = m.pads.map(id => this.pads.find(p => p.id === id)!); m.riders = this.actors.filter(a => a.state === "free" && (a.on === m || (a.on as Actor | null)?.on === m)).length;
      let goal = m.at;
      if (m.cycle) { if (m.at >= 1.25) m.way = -1; else if (m.at <= -0.25) m.way = 1; goal = m.way > 0 ? 1.25 : -0.25; }
      else goal = (m.stays && m.at >= 1) || (this.pads.some(p => p.id === m.also && p.down) || (m.load ? m.riders >= m.load : pads.length > 0 && (m.all ? pads.every(p => p.down) : pads.some(p => p.down)))) ? 1 : 0;
      const long = Math.hypot(m.to.x - m.home.x, m.to.y - m.home.y) || 1, next = towards(m.at, goal, (goal > m.at ? m.out : m.back) * dt / long), t = Math.max(0, Math.min(1, next));
      if (this.shift(m, m.home.x + (m.to.x - m.home.x) * t - m.x, m.home.y + (m.to.y - m.home.y) * t - m.y)) m.at = next; else if (m.cycle) m.way = m.way > 0 ? -1 : 1;
    }
  }
  private bodies() { return [...this.actors.filter(a => a.state === "free" && !a.held), ...this.crates] as Body[]; }
  /** A lift takes along who stands on it, and stops when somebody is in its way. */
  private shift(m: Mover, dx: number, dy: number) {
    const was = { x: m.x, y: m.y }, top = this.bodies().filter(b => b.on === m), rideUp = (b: Body, by: number): boolean => { const at = b.y; this.fallBy(b, by, true); return b.y - at >= by - 1e-4; };
    if (Math.abs(dy) > 1e-7) {
      if (dy > 0) { for (const b of this.bodies()) if (over(b.x, b.w, m.x, m.w) && b.y >= m.y + m.h - 0.05 && b.y < m.y + m.h + dy && !rideUp(b, m.y + m.h + dy - b.y)) return false; m.y += dy; }
      else { const next = { ...m, y: m.y + dy }; if (this.bodies().some(b => hits(next, b) && b.y < m.y)) return false; m.y += dy; for (const b of top) this.fallBy(b, dy, true); }
    }
    if (Math.abs(dx) > 1e-7) {
      const next = { ...m, x: m.x + dx };
      for (const b of this.bodies()) if (hits(next, b) && !hits(m, b) && Math.abs(this.push(b, dx, [])) < Math.abs(dx) - 1e-4) { m.x = was.x; m.y = was.y; return false; }
      m.x += dx; for (const b of top) this.push(b, dx, []);
    }
    return true;
  }
  private press() {
    for (const p of this.pads) {
      const on = p.zone ? this.actors.filter(a => a.state === "free" && hits(a, p)) : this.actors.filter(a => a.state === "free" && !a.held && a.on !== null && a.y <= p.y + 0.45 && a.y >= p.y - 0.2 && over(a.x, a.w, p.x + 0.1, p.w - 0.2));
      let weight = on.reduce((n, a) => n + this.strength(a) + (a.carry ? 1 : 0), 0); if (!p.zone) for (const c of this.crates) if (over(c.x, c.w, p.x, p.w) && Math.abs(c.y - p.y) < 0.3) weight += 9;
      p.weight = weight; const down = weight >= p.need || (p.latch && p.down); if (down === p.down) continue;
      p.down = down; this.say(down ? "press" : "release", p);
      if (down && p.act === "swap") { this.order++; this.say("swap", p); this.regrow = true; }
      if (down && p.act === "fire") this.fire(on[0]);
      if (!down) { const victim = this.movers.some(m => m.pads.includes(p.id) && this.actors.some(a => a.on === m)); if (victim) for (const a of this.actors) if (a.state === "free" && Math.abs(midX(a) - midX(p)) < 2.4 && Math.abs(a.y - p.y) < 3) { this.stat(a, "letGo"); break; } }
    }
    if (this.regrow) this.grow();
  }
  private regrow = false;
  /** New sizes, but nobody grows into a wall: then they wait until there is room. */
  private grow() {
    const n = this.actors.length; this.regrow = false;
    this.actors.forEach((a, i) => {
      const turn = (i + this.order) % n, size = turn === 0 ? 1.7 : turn === 1 ? 0.62 : 1; if (a.size === size) return;
      const w = CREW.w * size, want = { x: midX(a) - w / 2, y: a.y + 0.01, w, h: CREW.h * size }, mates = this.actors.filter(o => o !== a && o.state === "free" && o.on !== a);
      const wall = [...this.solids, ...this.movers, ...this.crates].some(o => hits(want, o));
      if (size > a.size && (wall || this.rider(a))) { this.regrow = true; return; }
      this.drop(a); this.resize(a, size);
      for (const o of mates) if (hits(a, o)) { const way = midX(o) < midX(a) ? -1 : 1, by = way > 0 ? a.x + a.w - o.x : o.x + o.w - a.x; this.push(o, way * (by + 0.02), [a]); if (hits(a, o)) o.y = a.y + a.h + 0.02; }
    });
  }

  // ── Grabbing, throwing, the lamp, the door ──────────────────────────────────────────────────────────────────────
  private drop(a: Actor) { if (a.held) { a.held.carry = null; a.held = null; } if (a.carry) { a.carry.held = null; a.carry = null; } }
  mate(a: Actor): Actor | null {
    if (this.level.mode) return null;
    const near = this.actors.filter(o => o !== a && o.state === "free" && !o.held && !o.carry && o.size <= a.size + 0.01 && Math.abs(midX(o) - midX(a)) < (a.w + o.w) / 2 + 0.55 && Math.abs(o.y - a.y) < 0.9 && !this.rider(o));
    return near.sort((p, q) => Number((midX(q) - midX(a)) * a.face > 0) - Number((midX(p) - midX(a)) * a.face > 0) || Math.abs(midX(p) - midX(a)) - Math.abs(midX(q) - midX(a)))[0] ?? null;
  }
  private acts(a: Actor, dt: number) {
    a.grabBuf = Math.max(0, a.grabBuf - dt);
    if (a.state === "inside") { if (a.buf > 0) { a.buf = 0; a.state = "free"; a.doorOff = 1.2; a.doorFor = 0; a.y = this.door.y + 0.02; a.vx = a.vy = 0; } return; }
    if (a.held) { a.buf = Math.max(0, a.buf - dt); if (a.buf > 0 && !this.blocked(a)) { const by = a.held; a.buf = 0; by.carry = null; a.held = null; a.vy = Math.sqrt(2 * CREW.gravity * CREW.jump); a.rising = true; this.say("jump", a, a.id); } return; }
    if (a.grabBuf <= 0 || a.state !== "free" || this.level.mode) return;
    if (this.lamp === a) { const to = this.actors.filter(o => o !== a && o.state === "free").sort((p, q) => Math.abs(midX(p) - midX(a)) - Math.abs(midX(q) - midX(a)))[0]; if (to && Math.hypot(midX(to) - midX(a), to.y - a.y) < 3.2) { a.grabBuf = 0; this.lamp = to; this.say("lamp", to); } return; }
    if (a.carry) {
      const o = a.carry; if (this.blocked(o)) return; a.grabBuf = 0; a.carry = null; o.held = null; o.thrown = true; o.rising = false; o.on = null; o.coyote = 0;
      if (a.in.x) { o.vx = a.in.x * CREW.throwX; o.vy = CREW.throwY; } else { o.vx = 0; o.vy = Math.sqrt(2 * CREW.gravity * CREW.toss); }
      this.stat(a, "throws"); this.stat(o, "carried"); this.say("throw", o, a.id); return;
    }
    if (this.level.rope || a.on === null || this.rider(a)) return;
    const o = this.mate(a); if (!o) return;
    const above = { x: midX(a) - o.w / 2, y: a.y + a.h + 0.01, w: o.w, h: o.h };
    if ([...this.solids, ...this.movers, ...this.crates].some(s => hits(above, s)) || this.solid(a).some(p => p !== o && hits(above, p))) return;
    a.grabBuf = 0; a.carry = o; o.held = a; o.vx = o.vy = 0; o.on = null; this.say("grab", o, a.id);
  }
  private blocked(a: Actor) { return [...this.solids, ...this.movers].some(s => hits(a, s)); }
  private things(dt: number) {
    const k = this.key, d = this.door;
    for (const a of this.actors) {
      if (a.state !== "free") continue;
      if (!k.used && !k.by && hits(a, k)) { k.by = a; this.say("key", k, a.id); }
      if (k.by === a && !k.used && hits(a, d)) { k.used = true; k.by = null; d.open = true; this.say("door", d); }
      const mid = { x: midX(a) - 0.1, y: a.y + 0.1, w: 0.2, h: 0.3 };
      if (d.open && !a.held && !a.carry && a.doorOff <= 0 && hits(mid, { x: d.x + 0.25, y: d.y - 0.2, w: d.w - 0.5, h: d.h + 0.2 }) && (a.on !== null || this.level.mode === "float")) { a.doorFor += dt; if (a.doorFor > 0.18) { a.state = "inside"; a.vx = a.vy = 0; this.drop(a); if (this.lamp === a) this.lamp = this.actors.find(o => o.state === "free") ?? a; this.say("enter", d, a.id); } } else a.doorFor = 0;
      if (a.y < this.level.bottom || this.spikes.some(s => hits({ x: a.x + 0.12, y: a.y, w: a.w - 0.24, h: a.h - 0.1 }, s))) { this.fall(a); if ((this.phase as Phase) !== "play") return; }
    }
    if (k.by && !this.actors.includes(k.by)) k.by = null;
    if (k.by) { const a = k.by, tx = midX(a) - a.face * (a.w / 2 + 0.55) - k.w / 2, ty = a.y + a.h * 0.45; k.x += (tx - k.x) * 0.16; k.y += (ty - k.y) * 0.16; } else if (!k.used) { k.x = k.home.x; k.y = k.home.y; }
    const flags = this.level.flags ?? [], next = flags[this.flag + 1];
    if (next && this.actors.every(a => a.state !== "free" || a.held || (midX(a) > next[0] - Math.max(3.5, this.actors.length * 0.75) && a.y > next[1] - 0.5))) { this.flag++; if (this.level.mode === "together") { this.order++; this.deal(); this.say("swap"); } this.save(); this.say("flag", { x: next[0], y: next[1], w: 0, h: 1 }); }
    if (this.actors.length && this.actors.every(a => a.state === "inside")) this.clear();
  }
  private fall(a: Actor) {
    if (a.id === TOGETHER) { for (const p of this.here) p.stats.falls++; } else this.stat(a, "falls"); this.say("fall", a, a.id); this.drop(a);
    if (this.key.by === a) this.key.by = null;
    if (this.level.alone) { a.from = { x: a.x, y: a.y }; a.state = "gone"; a.t = 1; return; }
    this.fell = a; a.vy = Math.max(a.vy, a.y < this.level.bottom ? -6 : 8); this.phase = "reset"; this.timer = CREW.resetFor;
  }
  private clear() {
    this.phase = "done"; this.timer = CREW.doneFor; this.cleared.add(this.index); this.streak++; const best = this.best.get(this.index); if (best === undefined || this.time < best) this.best.set(this.index, this.time);
    const now = new Map<string, Stats>();
    for (const p of this.here) { now.set(p.id, p.stats); const t = this.total.get(p.id) ?? freshStats(); for (const k of Object.keys(t) as (keyof Stats)[]) t[k] += p.stats[k]; this.total.set(p.id, t); }
    this.awards = this.honours(now); this.say("clear");
  }
  /** Who did what most. Only what really happened, each friend at most once as long as there are others. */
  private honours(from: ReadonlyMap<string, Stats>): Award[] {
    const times = (n: number) => n === 1 ? "once" : n === 2 ? "twice" : `${n} times`, out: Award[] = [], had = new Set<string>();
    const kinds: [keyof Stats, number, (n: number) => string][] = [["letGo", 1, n => `let go of the button ${times(n)}`], ["falls", 1, n => `fell ${times(n)}`], ["woke", 1, n => `woke the alien ${times(n)}`], ["throws", 1, n => `threw a friend ${times(n)}`], ["carried", 1, n => `was thrown ${times(n)}`], ["jumps", 3, n => `jumped ${times(n)}`]];
    for (const [what, least, text] of this.level.mode === "together" ? [] : kinds) {
      const row = this.here.map(p => ({ p, n: from.get(p.id)?.[what] ?? 0 })).filter(r => r.n >= least).sort((a, b) => Number(had.has(a.p.id)) - Number(had.has(b.p.id)) || b.n - a.n)[0];
      if (row && !had.has(row.p.id) && out.length < 3) { had.add(row.p.id); out.push({ id: row.p.id, name: row.p.name, color: row.p.color, text: text(row.n) }); }
    }
    return out;
  }

  // ── The alien and the cannon ────────────────────────────────────────────────────────────────────────────────────
  private watch(dt: number) {
    for (const a of this.actors) if (a.state === "flung" || a.state === "gone") {
      const { goal } = a, at = this.flag < 0 ? this.level.spawn : this.level.flags![this.flag], x = goal ? goal.x : at[0] - a.w / 2, y = goal ? goal.y : at[1] + 0.1;
      a.t -= dt / (goal ? 0.32 : a.state === "gone" ? 1 : 1.15);
      if (a.state === "flung") { const t = 1 - Math.max(0, a.t); a.x = a.from.x + (x - a.from.x) * t; a.y = a.from.y + (y - a.from.y) * (goal ? Math.sin(t * Math.PI / 2) : t) + (goal ? 0 : Math.sin(t * Math.PI) * 6); }
      if (a.t > 0) continue;
      if (goal) { Object.assign(a, { state: "free", goal: null, on: null, vx: 0, vy: 0 }); continue; }
      const hold = a.in; this.seat([a]); a.in = hold; for (let i = 0; i < 8 && this.solid(a).some(o => hits(a, o)); i++) a.y += CREW.h;
    }
    const e = this.alien; if (!e) return; e.t -= dt;
    if (e.t <= 0) { if (e.mood === "asleep") { e.mood = "stirring"; e.t = 0.95; this.say("stir", e); } else if (e.mood === "stirring") { e.mood = "awake"; e.t = 1.5 + this.random() * 1.1; this.say("wake", e); } else { e.mood = "asleep"; e.t = 2.6 + this.random() * 2.8; } }
    if (e.mood !== "awake" || e.t > 2.35) return;
    for (const a of this.actors) if (a.state === "free" && midX(a) > e.from && midX(a) < e.to && !a.held && (a.in.x !== 0 || Math.abs(a.vx) > 0.7 || (a.on === null && Math.abs(a.vy) > 1.5)) && !(a.on as Actor | null)?.in?.x) {
      a.oof += dt * 2; if (a.oof < 0.24) continue; // a moment to let go
      if (this.key.by === a) this.key.by = null;
      this.drop(a); a.from = { x: a.x, y: a.y }; a.goal = null; a.t = 1; a.state = "flung"; a.oof = 0; this.stat(a, "woke"); this.say("caught", a, a.id);
    }
  }
  private shoot(dt: number) {
    const c = this.cannon; if (!c) return;
    c.recoil = Math.max(0, c.recoil - dt * 2.5); c.t += dt; c.angle = c.low + (c.high - c.low) * (0.5 - 0.5 * Math.cos(c.t * 1.25));
    if (!c.who) { const a = this.actors.find(a => a.state === "free" && !a.held && !a.carry && a.doorOff <= 0 && hits(a, { x: c.x - 0.4, y: c.y, w: 0.8, h: 1.6 })); if (a && c.recoil <= 0) { c.who = a; a.state = "loaded"; a.buf = 0; this.say("load", a, a.id); } }
    const a = c.who; if (!a) return;
    a.x = c.x - a.w / 2; a.y = c.y + 0.5; a.vx = a.vy = 0; a.buf = Math.max(0, a.buf - dt);
    // The last one has nobody to fire it: then its own jump does.
    if (a.buf > 0 && !this.actors.some(o => o !== a && o.state === "free" && midX(o) < c.x + 5)) this.fire(a);
  }
  private fire(by?: Actor) {
    const c = this.cannon, a = c?.who; if (!c || !a) return;
    c.who = null; c.recoil = 1; Object.assign(a, { state: "free", shot: true, thrown: true, on: null, coyote: 0, buf: 0, rising: false, doorOff: 0.6, x: c.x + Math.cos(c.angle) * 1.5 - a.w / 2, y: c.y + 0.9 + Math.sin(c.angle) * 1.2, vx: Math.cos(c.angle) * c.power, vy: Math.sin(c.angle) * c.power, face: 1 });
    if (by && by !== a) this.stat(by, "throws"); this.say("cannon", a, a.id);
  }

  // ── What phones are told ────────────────────────────────────────────────────────────────────────────────────────
  status(id: string): CrewStatus {
    const p = this.person(id), L = this.level, a = L.mode === "together" ? this.actors[0] : this.actors.find(a => a.id === id), playing = this.phase === "play" || this.phase === "ready" || this.phase === "reset";
    const grab = !a || L.mode ? null : this.lamp === a ? "Lamp" : a.carry ? "Throw" : L.rope ? "Pull" : "Grab";
    return { playerId: id, phase: this.phase, level: this.index, title: LEVELS[this.index].title, hint: LEVELS[this.index].hint, cleared: [...this.cleared].sort((a, b) => a - b), people: this.here.length, mode: L.mode, roles: playing && L.mode === "together" ? p?.roles ?? [] : [], grab, state: a?.state ?? "wait", held: Boolean(a?.held), key: Boolean(a && this.key.by === a), lamp: Boolean(a && this.lamp === a), size: a?.size ?? 1, falls: p?.stats.falls ?? 0 };
  }
  /** Everybody won together. */
  ranking() { return [...this.total.keys()].filter(id => id !== KEYBOARD && this.person(id)); }
}
