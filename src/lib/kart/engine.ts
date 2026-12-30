import { BUTTONS, centre, half, heading, PINS, PLACES, road, TRACK, VERGE, WIDE } from "./track.ts";

/** One kart per player colour of the server, in its order: red, blue, yellow, green, purple, orange, white, pink. */
export const KARTS = ["trolley", "shoe", "banana", "snail", "toaster", "duck", "bath", "toilet"] as const;
export type KartId = (typeof KARTS)[number];
const COLORS = ["#ff5a5f", "#3b9dff", "#ffe14d", "#2ed573", "#b66dff", "#ff9416", "#f1f5f9", "#ff8ac4"];

export const KART = {
  wins: 3, fill: 4, most: 8, firstReady: 3, ready: 1.6, rest: 2.6, again: 1.5, skip: 1.5,
  top: 12, accel: 9, turn: 2, stop: 22, back: 3.4, tap: 0.15, press: 2.6, let: 10, cloth: 5.2, ball: 0.6, reach: 0.62, flight: 0.8, up: 7.2, lead: 17, row: 2.9, gone: 0.35, hurry: [12, 45, 5], pace: 0.92, easy: 0.5, wait: 10,
};
/** The picture, 1920 x 1080: the leader stands at midX, midY; the hem begins at floor. k: pixels per kart unit. */
export const VIEW = { midX: 960, midY: 430, floor: 966, near: 56, far: 36, tilt: 0.8, rise: 0.6 };
export const KEYBOARD = "keyboard";

export interface Person { id: string; name: string; color: string }
export interface Seat extends Person { kart: KartId; cpu: boolean; away: boolean; wins: number; steer: number; brake: boolean }
export interface Racer {
  seat: Seat; x: number; y: number; h: number; vx: number; vy: number;
  /** Distance along the road, and how far beside its middle. */
  s: number; o: number;
  z: number; vz: number; air: number; spin: number; safe: number; steer: number; slip: number; land: number; off: boolean;
  out: boolean; gone: number; when: number; last: [number, number];
  lane: number; care: number; pace: number; dodge: Map<number, boolean>;
}
export type Phase = "waiting" | "ready" | "go" | "won" | "over";
export type KartEvent = { kind: "tick" | "go" | "round" | "match" } | { kind: "pin" | "land" | "spool" | "out"; id: string } | { kind: "bump"; id: string; other: string };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** A tap nudges, holding turns: pressing builds up, letting go straightens at once. */
export function thumb(now: number, want: number, dt: number) {
  if (!want || want * now < 0) return Math.abs(now) <= KART.let * dt ? 0 : now - Math.sign(now) * KART.let * dt;
  return want * Math.min(1, Math.max(KART.tap, Math.abs(now) + KART.press * dt));
}
const LANES: Record<number, number[]> = { 1: [0], 2: [-1.7, 1.7], 3: [-2.8, 0, 2.8], 4: [-3.75, -1.25, 1.25, 3.75] };
/** No round starts in the zip, among the pins or at the spool: it starts just before them. */
const BUSY = [[PLACES.zip[0] - 2, PLACES.zip[1] + 8], [PLACES.pins[0] - 6, PLACES.pins[1] + 8], [PLACES.spool - 6, PLACES.spool + 8]];
export function startAt(s: number) { const l = TRACK.total, at = ((s % l) + l) % l, busy = BUSY.find(([a, b]) => at > a && at < b); return busy ? s - (at - busy[0]) : s; }

/**
 * The race, without any drawing. The camera follows the leader; whoever leaves the picture is out, and whoever is
 * last in it or far enough ahead wins the round. First to three rounds wins the match.
 */
export class KartEngine {
  phase: Phase = "waiting";
  t = 0; clock = 0; wait = 0; round = 0;
  people: Seat[] = [];
  racers: Racer[] = [];
  winner: Seat | null = null;
  champion: Seat | null = null;
  events: KartEvent[] = [];
  pins = PINS.map(([s, o]) => ({ ...road(s, o), s, o, shake: 0 }));
  buttons = BUTTONS.map(([s, o, r]) => ({ ...road(PLACES.buttons + s, o), r }));
  spool = { x: 0, y: 0, h: 0, s: PLACES.spool, o: 0, vo: 0 };
  cam = { x: 0, y: 0, h: 0, k: VIEW.near };
  private cpus = new Map<KartId, Seat>();
  private random: () => number;
  private front = 0; private best = 0; private lastOut = 0; private rushing = false;

  constructor(random: () => number = Math.random) { this.random = random; this.moveSpool(); this.lookAt(PLACES.start - 2); }

  // ── Who plays ──
  seat(id: string) { return this.people.find(p => p.id === id); }
  addPlayer(p: Person) {
    const known = this.seat(p.id); if (known) { Object.assign(known, { name: p.name, away: false }); return; }
    if (p.id !== KEYBOARD && this.seat(KEYBOARD)) this.removePlayer(KEYBOARD);
    if (this.people.length >= KART.most) return;
    const free = KARTS.filter(k => !this.people.some(s => s.kart === k)), own = KARTS[COLORS.indexOf(p.color.toLowerCase())];
    this.people.push({ id: p.id, name: p.name, color: p.color, kart: free.includes(own) ? own : free[0], cpu: false, away: false, wins: 0, steer: 0, brake: false });
    // Whoever comes while the first grid still stands gets a place on it.
    if (this.phase === "waiting" || (this.phase === "ready" && this.round === 1)) this.startMatch();
  }
  removePlayer(id: string) {
    this.people = this.people.filter(p => p.id !== id);
    const r = this.racers.find(k => k.seat.id === id && !k.out); if (r) this.drop(r);
    if (!this.people.length) { this.phase = "waiting"; this.racers = []; this.winner = this.champion = null; }
  }
  setAway(id: string, away: boolean) { const p = this.seat(id); if (p) { p.away = away; p.steer = 0; p.brake = false; } }
  input(id: string, steer: number, brake: boolean) { const p = this.seat(id); if (p && !p.away) { p.steer = clamp(Math.sign(steer) || 0, -1, 1); p.brake = brake; } }
  /** Nobody's thumb is down any more, for example after a pause. */
  release() { for (const p of this.people) { p.steer = 0; p.brake = false; } }

  // ── Rounds ──
  startMatch() {
    for (const s of [...this.people, ...this.cpus.values()]) s.wins = 0;
    this.champion = null; this.round = 0; this.line(PLACES.start - 2);
  }
  get canAgain() { return this.phase === "over" && this.clock > KART.again; }
  again() { if (this.canAgain) this.startMatch(); }
  /** Everybody on the grid, in rows of up to four. Computer karts fill up to four. */
  private line(from: number) {
    const s0 = startAt(from), here = this.people.filter(p => !p.away), who: Seat[] = here.length ? here : [...this.people], free = KARTS.filter(k => !this.people.some(p => p.kart === k));
    // The computers of this match stay in it, as far as nobody took their kart.
    const order = [...free.filter(k => this.cpus.get(k)?.wins), ...this.mixed(free.filter(k => !this.cpus.get(k)?.wins))];
    for (const k of order.slice(0, Math.max(0, KART.fill - who.length))) {
      const cpu = this.cpus.get(k) ?? { id: `cpu-${k}`, name: k, color: COLORS[KARTS.indexOf(k)], kart: k, cpu: true, away: false, wins: 0, steer: 0, brake: false };
      this.cpus.set(k, cpu); who.push(cpu);
    }
    const grid = this.mixed(who);
    this.racers = grid.map((seat, i): Racer => {
      const row = i >> 2, inRow = Math.min(4, grid.length - row * 4), o = LANES[inRow][i % 4], s = s0 - row * KART.row, p = road(s, o);
      return { seat, ...p, vx: 0, vy: 0, s, o, z: 0, vz: 0, air: 0, spin: 0, safe: 0, steer: 0, slip: 0, land: 0, off: false, out: false, gone: 0, when: 0, last: [0, 0], lane: o, care: 0.68 + this.random() * 0.3, pace: KART.pace - (seat.kart === "snail" ? 0.02 : 0) + this.random() * 0.06, dodge: new Map() };
    });
    this.round++; this.phase = "ready"; this.clock = 0; this.wait = this.round === 1 ? KART.firstReady : KART.ready; this.winner = null; this.lookAt(s0);
  }
  private mixed<T>(list: T[]) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  private lookAt(s: number) { const [x, y] = centre(s); Object.assign(this.cam, { x, y, h: heading(s - 3), k: VIEW.near }); }
  get alive() { return this.racers.filter(k => !k.out); }
  get leader() { return this.alive.reduce((a, b) => b.s > a.s ? b : a); }
  /** Everybody who has a name in the hem: this round's karts, and whoever waits for the next one. */
  get shown() {
    const seats = this.racers.map(r => r.seat).filter(s => s.cpu || this.people.includes(s)); for (const p of this.people) if (!seats.includes(p)) seats.push(p);
    return seats.sort((a, b) => KARTS.indexOf(a.kart) - KARTS.indexOf(b.kart) || Number(a.cpu) - Number(b.cpu)).slice(0, KART.most);
  }
  standings() { return [...this.people, ...this.racers.map(r => r.seat).filter(s => s.cpu)].sort((a, b) => b.wins - a.wins); }

  /** How far ahead wins the round: less and less when it goes on for long. */
  get lead() { const [from, to, least] = KART.hurry; return KART.lead + (least - KART.lead) * clamp((this.clock - from) / (to - from), 0, 1); }

  // ── The picture ──
  view(x: number, y: number, z = 0): [number, number] {
    const c = this.cam, a = x - c.x, b = y - c.y, u = Math.cos(c.h), v = Math.sin(c.h);
    return [VIEW.midX + (a * u - b * v) * c.k, VIEW.midY - ((a * v + b * u) * VIEW.tilt + z * VIEW.rise) * c.k];
  }
  private camera(dt: number) {
    const l = this.leader, c = this.cam, e = (n: number) => 1 - Math.exp(-n * dt);
    c.x += l.vx * dt; c.y += l.vy * dt; c.x += (l.x - c.x) * e(3.6); c.y += (l.y - c.y) * e(3.6); c.h += wrap(heading(l.s - 1.5) - c.h) * e(3.2);
    let gap = 0; for (const k of this.alive) gap = Math.max(gap, -((k.x - c.x) * Math.sin(c.h) + (k.y - c.y) * Math.cos(c.h)));
    const want = this.phase === "go" ? clamp((VIEW.floor - VIEW.midY - 40) / (VIEW.tilt * (gap + 1.4)), VIEW.far, VIEW.near) : VIEW.near;
    c.k += (want - c.k) * e(want < c.k ? 3 : 0.9);
  }

  // ── Driving ──
  private moveSpool() { const s = PLACES.spool, most = WIDE - 1.4, o = Math.sin(this.t * 0.9) * most; Object.assign(this.spool, road(s, o), { o, vo: Math.cos(this.t * 0.9) * 0.9 * most }); }
  private follow(k: Racer) {
    for (let i = 0; i < 3; i++) { const c = centre(k.s), h = heading(k.s); k.s += clamp((k.x - c[0]) * Math.sin(h) + (k.y - c[1]) * Math.cos(h), -1.5, 1.5); }
    const c = centre(k.s), h = heading(k.s); k.o = (k.x - c[0]) * Math.cos(h) - (k.y - c[1]) * Math.sin(h);
  }
  /** A computer driver looks a little ahead. It mostly sees the pins, not always. */
  private think(k: Racer) {
    const l = TRACK.total, ahead = 4 + Math.hypot(k.vx, k.vy) * 0.32, after = (s: number) => (((s - k.s) % l) + l) % l; let o = k.lane, brake = false;
    this.pins.forEach((p, i) => {
      const d = after(p.s); if (d > 20) k.dodge.delete(i); if (d >= 11) return;
      if (!k.dodge.has(i)) k.dodge.set(i, this.random() < k.care);
      if (k.dodge.get(i) && Math.abs(p.o - o) < 1.9) o = p.o + (p.o > 0 ? -2.3 : 2.3);
    });
    const d = after(this.spool.s); if (d < 9 && Math.abs(this.spool.o - k.o) < 2.4) { o = this.spool.o > 0 ? -WIDE + 1 : WIDE - 1; brake = d < 4.5 && k.care > 0.6; }
    const m = half(k.s + ahead) - 0.95, p = road(k.s + ahead, clamp(o, -m, m));
    return { steer: clamp(wrap(Math.atan2(p.x - k.x, p.y - k.y) - k.h) * 2.4, -1, 1), brake };
  }
  /** A computer in front of every person takes it easier, so the race stays one. */
  private easy(k: Racer) { return 1 - KART.easy * clamp((k.s - this.best) / KART.wait, 0, 1); }
  private drive(k: Racer, inp: { steer: number; brake: boolean }, dt: number) {
    k.land = Math.max(0, k.land - dt); k.safe = Math.max(0, k.safe - dt);
    if (k.air > 0) {
      k.air -= dt; k.x += k.vx * dt; k.y += k.vy * dt; k.h += k.spin * dt; k.z = Math.max(0, k.z + k.vz * dt); k.vz -= 2 * KART.up / KART.flight * dt;
      if (k.air <= 0) { k.z = k.air = 0; k.vx *= 0.3; k.vy *= 0.3; k.safe = 0.7; k.land = 0.28; this.events.push({ kind: "land", id: k.seat.id }); }
      this.follow(k); return;
    }
    const fx = Math.sin(k.h), fy = Math.cos(k.h); let sp = k.vx * fx + k.vy * fy, lx = k.vx - fx * sp, ly = k.vy - fy * sp;
    const person = inp === k.seat, slippery = this.buttons.some(b => Math.hypot(k.x - b.x, k.y - b.y) < b.r + 0.25); k.off = Math.abs(k.o) > half(k.s);
    // Behind the leader is a little faster, for everybody alike.
    const top = KART.top * (k.seat.cpu ? k.pace * this.easy(k) : 1) * (1 + 0.05 * clamp((this.front - k.s) / 10, 0, 1)), goal = inp.brake ? (person ? -KART.back : 3.5) : k.off ? KART.cloth : top;
    sp += clamp(goal - sp, -(inp.brake ? KART.stop : k.off ? 15 : 4) * dt, KART.accel * dt); k.steer = person ? thumb(k.steer, inp.steer, dt) : k.steer + (inp.steer - k.steer) * Math.min(1, dt * 12);
    k.h += k.steer * KART.turn * clamp(sp / 5, 0, 1) * (slippery ? 0.4 : 1) * dt;
    const f = Math.exp(-(slippery ? 0.5 : 5.5 - 3 * Math.abs(k.steer) * clamp(sp / KART.top, 0, 1)) * dt); lx *= f; ly *= f;
    const gx = Math.sin(k.h), gy = Math.cos(k.h); k.vx = gx * sp + lx; k.vy = gy * sp + ly;
    const v = k.vx * gx + k.vy * gy; k.slip = (k.vx - gx * v) * gy - (k.vy - gy * v) * gx;
    k.x += k.vx * dt; k.y += k.vy * dt; this.follow(k); this.rope(k, dt);
    if (k.safe) return;
    // The ball of a pin: one touch, and you are beside the track.
    for (const p of this.pins) {
      if (Math.hypot(k.x - p.x, k.y - p.y) > KART.ball + KART.reach) continue;
      p.shake = 1; const h = heading(k.s), side = k.o >= p.o ? 1 : -1, across = side * (half(k.s) + VERGE - 0.7 - side * k.o) / KART.flight;
      k.air = KART.flight; k.vz = KART.up; k.spin = side * 2 * Math.PI / KART.flight; k.vx = Math.cos(h) * across + Math.sin(h) * 2.5; k.vy = -Math.sin(h) * across + Math.cos(h) * 2.5;
      this.events.push({ kind: "pin", id: k.seat.id }); return;
    }
    const q = this.spool, dx = k.x - q.x, dy = k.y - q.y, d = Math.hypot(dx, dy) || 0.01;
    if (d < 1.75) {
      const nx = dx / d, ny = dy / d, h = heading(q.s), vn = k.vx * nx + k.vy * ny; k.x = q.x + nx * 1.76; k.y = q.y + ny * 1.76;
      if (vn < 0) { k.vx -= 1.5 * vn * nx; k.vy -= 1.5 * vn * ny; }
      k.vx = (k.vx + Math.cos(h) * q.vo * 0.8) * 0.7; k.vy = (k.vy - Math.sin(h) * q.vo * 0.8) * 0.7; this.events.push({ kind: "spool", id: k.seat.id });
    }
  }
  /** The yarn rope beside the road gives a little and turns the kart along: nobody gets past it, and nobody gets stuck on it. */
  private rope(k: Racer, dt: number) {
    const most = half(k.s) + VERGE - 0.6, side = Math.sign(k.o); if (Math.abs(k.o) <= most) return;
    const h = heading(k.s), nx = side * Math.cos(h), ny = -side * Math.sin(h), over = Math.abs(k.o) - most, out = k.vx * nx + k.vy * ny;
    k.x -= nx * over; k.y -= ny * over; k.o = side * most;
    if (out > 0) { k.vx -= out * 1.3 * nx; k.vy -= out * 1.3 * ny; if (out > 2.5) this.events.push({ kind: "bump", id: k.seat.id, other: k.seat.id }); }
    const away = wrap(h - k.h); if (away * side < 0 && Math.abs(away) < 2) k.h += away * Math.min(1, 4 * dt);
  }
  private bumps() {
    const a = this.alive;
    for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
      const p = a[i], q = a[j]; if (p.z > 0.7 || q.z > 0.7) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 0.01, nx = dx / d, ny = dy / d, along = nx * Math.sin(p.h) + ny * Math.cos(p.h), room = 1.5 + 0.75 * along * along; // longer than wide
      if (d >= room) continue;
      const g = (room - d) / 2; p.x -= nx * g; p.y -= ny * g; q.x += nx * g; q.y += ny * g;
      const v = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny; if (v <= 0) continue;
      const w = v * 0.75; p.vx -= w * nx; p.vy -= w * ny; q.vx += w * nx; q.vy += w * ny; if (v > 1.5) this.events.push({ kind: "bump", id: p.seat.id, other: q.seat.id });
    }
  }
  private drop(k: Racer) { const [x, y] = this.view(k.x, k.y); k.out = true; k.last = [clamp(x, 30, 1890), clamp(y, 30, 960)]; k.when = this.lastOut = this.t; this.events.push({ kind: "out", id: k.seat.id }); }

  step(dt = 1 / 60) {
    if (this.phase === "waiting") return;
    this.t += dt; const before = this.clock; this.clock += dt; this.moveSpool(); for (const p of this.pins) p.shake = Math.max(0, p.shake - dt * 1.4);
    if (this.phase === "ready") {
      if (this.wait > 2 && Math.floor(before) !== Math.floor(this.clock) && this.clock < this.wait) this.events.push({ kind: "tick" });
      if (this.clock > this.wait) { this.phase = "go"; this.clock = 0; this.events.push({ kind: "go" }); }
      return;
    }
    if (!this.alive.length) { this.line(PLACES.start - 2); return; }
    this.front = this.leader.s; this.best = Math.max(...this.alive.filter(k => !k.seat.cpu && !k.seat.away).map(k => k.s), -Infinity); if (!Number.isFinite(this.best)) this.best = this.front;
    // After the finish everybody drives on by themselves, and so does a kart whose phone is gone.
    for (const k of this.alive) this.drive(k, k.seat.cpu || k.seat.away || this.phase !== "go" ? this.think(k) : k.seat, dt);
    this.bumps(); this.camera(dt);
    if (this.phase === "go") {
      const l = this.leader;
      for (const k of this.alive) { if (k === l) continue; const [x, y] = this.view(k.x, k.y); k.gone = y > VIEW.floor + 30 || x < -40 || x > 1960 ? k.gone + dt : 0; if (k.gone > KART.gone) this.drop(k); }
      const a = this.alive.sort((p, q) => q.s - p.s);
      if (a.length === 1 || a[0].s - a[1].s > this.lead) { this.win(a[0].seat); return; }
      // Only computers left: the rest of the round takes no time.
      if (!this.rushing && !a.some(k => !k.seat.cpu) && this.t - this.lastOut > KART.skip) this.rush();
    } else if (this.phase === "won" && this.clock > KART.rest) this.line(this.leader.s);
  }
  private win(seat: Seat) {
    this.winner = seat; seat.wins++; this.clock = 0;
    if (seat.wins >= KART.wins) { this.champion = seat; this.phase = "over"; this.events.push({ kind: "match" }); } else { this.phase = "won"; this.events.push({ kind: "round" }); }
  }
  private rush() {
    const heard = this.events; this.rushing = true;
    for (let i = 0; i < 7200 && this.phase === "go"; i++) { this.events = []; this.step(); }
    this.rushing = false; if (this.phase === "go") this.win(this.leader.seat);
    this.events = [...heard, { kind: this.phase === "over" ? "match" : "round" }];
  }

  /** What one phone needs to know. */
  status(id: string) {
    const p = this.seat(id), r = this.racers.find(k => k.seat.id === id);
    return { playerId: id, phase: this.phase, kart: p?.kart ?? null, role: !r ? "wait" as const : r.out ? "out" as const : "in" as const, wins: p?.wins ?? 0, won: Boolean(p) && (this.champion ?? this.winner) === p, again: this.canAgain };
  }
}
export type KartStatus = ReturnType<KartEngine["status"]>;
