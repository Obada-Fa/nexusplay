import { Arsenal, type Item } from "./items.ts";
import { course, type Course, type MapId, MAPS, WIDE } from "./track.ts";

/** One kart per player colour of the server, in its order: red, blue, yellow, green, purple, orange, white, pink. */
export const KARTS = ["trolley", "shoe", "banana", "snail", "toaster", "duck", "bath", "toilet"] as const;
export type KartId = (typeof KARTS)[number];
const COLORS = ["#ff5a5f", "#3b9dff", "#ffe14d", "#2ed573", "#b66dff", "#ff9416", "#f1f5f9", "#ff8ac4"];

export const KART = {
  wins: 3, fill: 4, most: 8, firstReady: 3, ready: 2.4, rest: 2.6, again: 1.5, skip: 1.5,
  top: 12, accel: 13, turn: 2, stop: 22, back: 3.4, tap: 0.15, press: 2.6, let: 10, cloth: 8, ball: 0.6, reach: 0.62, flight: 0.8, up: 7.2, lead: 18, row: 3.4, gone: 0.9, hurry: [18, 50, 5], pace: 0.86, easy: 0.5, wait: 10,
  vote: 14, sure: 0.9, fell: 0.55, afloat: 0.35, fast: 0.65, pick: 15, sling: 1.42, steam: 1.2, drift: [0.6, 1.1], push: [0.7, 1.2],
  /** The map waits longer than the kart, so there is time to change one's mind. */
  sureMap: 2,
  /** One early mistake should not decide a round: whoever is left behind is pulled along by up to this much, in full until the first second, not at all from the last. */
  aid: 0.35, aided: [8, 16],
  /** Start boost: a brake pressed this shortly before GO, or this shortly after (one reads GO, then presses, and Wi-Fi takes its time), how long it pushes, how long a brake still held is ignored, and how often a computer does it. */
  rev: 0.5, late: 0.4, calm: 0.8, tow: 0.1, start: 1, latch: 1.2, keen: 0.2,
  /** Whoever is out may throw after `heckle` seconds, and once more every `reload` seconds: a button this far ahead of the leader, and this far from pins and spool. */
  heckle: 2, reload: 8, toss: 9, clear: 8,
  /** Pixels before the edge where a kart is warned. */
  edge: 150,
};
/** The picture, 1920 x 1080: the leader stands at midX, midY; the hem begins at floor. k: pixels per kart unit.
 * tilt and rise: how long the ground and how tall things look, sine and cosine of the camera's angle. A flatter tilt shows more
 * road, so far goes up with it: far * tilt decides how far back is still in the picture, and with that who is out. */
export const VIEW = { midX: 960, midY: 430, floor: 966, near: 56, far: 38, tilt: 0.68, rise: 0.733 };
/** Past these the kart is off the picture, and after KART.gone out. */
const DROP = { left: -40, right: 1960, low: VIEW.floor + 30 };
export const KEYBOARD = "keyboard";

export interface Person { id: string; name: string; color: string }
export interface Seat extends Person { kart: KartId;
  /** Whose colour it wears: the kart that has this colour by nature. */
  paint: KartId; ready: boolean;
  /** The map it wants. */
  vote: MapId | null; cpu: boolean; away: boolean; wins: number; steer: number; brake: boolean }
export interface Racer {
  seat: Seat; x: number; y: number; h: number; vx: number; vy: number;
  /** Distance along the road, and how far beside its middle. */
  s: number; o: number;
  z: number; vz: number; air: number; spin: number; safe: number; steer: number; slip: number; land: number; off: boolean;
  out: boolean; gone: number; when: number; last: [number, number];
  lane: number; care: number; pace: number; dodge: Map<number, boolean>;
  /** What it holds, how long the box still opens, and how long a computer keeps it. */
  item: Item | null; open: number; itch: number;
  /** Seconds left of whatever is going on. charge: how long this drift has been held. */
  boost: number; cosy: number; iron: number; tangle: number; skid: number; flat: number; eaten: number; grace: number; charge: number;
  /** Fell off the road: seconds until it is back. */
  fell: number;
  /** rev: pressed the brake just in time. held: that brake is still down and does not count. threw: when it last heckled. */
  /** When it last pressed during the countdown: hammering the brake gets no boost. */
  press: number;
  rev: boolean; held: boolean; threw: number;
}
export type Phase = "waiting" | "map" | "pick" | "ready" | "go" | "won" | "over";
export type KartEvent = { kind: "tick" | "go" | "round" | "match" } | { kind: "pin" | "land" | "spool" | "out" | "splash" | "fast" | "box" | "drift" | "tangle" | "skid" | "flat" | "eaten" | "pop" | "rev" | "heckle" | Item; id: string } | { kind: "bump"; id: string; other: string };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** A tap nudges, holding turns: pressing builds up, letting go straightens at once. */
export function thumb(now: number, want: number, dt: number) {
  if (!want || want * now < 0) return Math.abs(now) <= KART.let * dt ? 0 : now - Math.sign(now) * KART.let * dt;
  return want * Math.min(1, Math.max(KART.tap, Math.abs(now) + KART.press * dt));
}
const LANES: Record<number, number[]> = { 1: [0], 2: [-1.7, 1.7], 3: [-2.8, 0, 2.8], 4: [-3.75, -1.25, 1.25, 3.75] };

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
  map: Course = course("wool");
  pins: { x: number; y: number; h: number; s: number; o: number; shake: number }[] = [];
  buttons: { x: number; y: number; h: number; r: number }[] = [];
  spool = { x: 0, y: 0, h: 0, s: 0, o: 0, vo: 0 };
  cam = { x: 0, y: 0, h: 0, k: VIEW.near };
  arms: Arsenal;
  private cpus = new Map<KartId, Seat>();
  private random: () => number;
  private front = 0; private best = 0; private lastOut = 0; private rushing = false;
  /** The map of the match before, and how long everybody has been ready. */
  private last: MapId | null = null; private since = 0;
  /** Who has had a kart in this match. */
  private raced = new Set<Seat>();

  constructor(random: () => number = Math.random) { this.random = random; this.arms = new Arsenal(this, random); this.setMap("wool"); }
  /** Everything of this map in its place. */
  setMap(id: MapId) {
    const m = this.map = course(id); this.pins = m.plan.pins.map(([s, o]) => ({ ...m.road(s, o), s, o, shake: 0 })); this.buttons = m.plan.slicks.map(([s, o, r]) => ({ ...m.road(s, o), r })); this.spool.s = m.plan.spool;
    this.arms.fresh(KART.fill); this.moveSpool(); this.lookAt(m.plan.start - 2);
  }

  // ── Who plays ──
  seat(id: string) { return this.people.find(p => p.id === id); }
  addPlayer(p: Person) {
    const known = this.seat(p.id); if (known) { Object.assign(known, { name: p.name, away: false }); return; }
    if (p.id !== KEYBOARD && this.seat(KEYBOARD)) this.removePlayer(KEYBOARD);
    if (this.people.length >= KART.most) return;
    // Rather not what a computer is driving right now. The first grid is lined up anew, so there it doesn't matter.
    const racing = this.phase === "ready" && this.round === 1 ? [] : this.racers.map(r => r.seat);
    const rather = (free: KartId[], used: KartId[]) => { const idle = free.filter(k => !used.includes(k)); return idle.length ? idle : free; };
    const own = KARTS[COLORS.indexOf(p.color.toLowerCase())], karts = rather(KARTS.filter(k => !this.people.some(s => s.kart === k)), racing.map(s => s.kart)), kart = karts.includes(own) ? own : karts[0];
    const paints = rather(KARTS.filter(k => !this.people.some(s => s.paint === k)), racing.map(s => s.paint)), paint = paints.includes(own) ? own : paints.includes(kart) ? kart : paints[0];
    this.people.push({ id: p.id, name: p.name, color: p.color, kart, paint, ready: false, vote: null, cpu: false, away: false, wins: 0, steer: 0, brake: false });
    // Whoever comes while the first grid still stands gets a place on it.
    if (this.phase === "waiting") this.startMatch(); else if (this.phase === "ready" && this.round === 1) this.startRace();
  }
  removePlayer(id: string) {
    this.people = this.people.filter(p => p.id !== id);
    const r = this.racers.find(k => k.seat.id === id && !k.out); if (r) this.drop(r);
    if (!this.people.length) { this.phase = "waiting"; this.racers = []; this.winner = this.champion = null; }
  }
  setAway(id: string, away: boolean) { const p = this.seat(id); if (p) { p.away = away; p.steer = 0; p.brake = false; } }
  input(id: string, steer: number, brake: boolean) { const p = this.seat(id); if (!p || p.away) return;
    const r = this.racers.find(k => k.seat === p);
    if (r && brake && !p.brake) {
      const calm = this.t - r.press > KART.calm; r.press = this.t;
      if (this.phase === "ready") r.rev = calm && this.clock >= this.wait - KART.rev;
      // A little late is still a start, never a brake
      else if (this.phase === "go" && this.clock < KART.latch && !r.out) { r.held = true; if (calm && !r.rev && this.clock <= KART.late) { r.rev = true; this.sling(r); } }
    }
    if (r && !brake) r.held = false;
    p.steer = clamp(Math.sign(steer) || 0, -1, 1); p.brake = brake;
  }
  /** Taps on the item: out it goes. Whoever is out throws a button at the leader instead. */
  use(id: string) { const k = this.racers.find(r => r.seat.id === id); if (!k || k.seat.away) return; if (!k.out) this.arms.use(k); else if (this.canHeckle(k)) this.heckle(k); }
  private canHeckle(k: Racer) { return this.phase === "go" && k.out && this.t - k.threw > KART.reload && !k.seat.cpu && !k.seat.away && this.t - k.when > KART.heckle && this.alive.length > 0; }
  private heckle(k: Racer) {
    const { road, half, lap, total, plan } = this.map, marks = [...plan.pins.map(([s]) => s), plan.spool];
    const crowded = (s: number) => marks.some(m => { const d = lap(s - m); return Math.min(d, total - d) < KART.clear; });
    // Never right at a pin or the spool, where nobody could get round it: then a little further on.
    let s = this.leader.s + KART.toss; for (let i = 0; i < 60 && crowded(s); i++) s += 1;
    const o = (this.random() - 0.5) * half(s);
    k.threw = this.t; this.arms.drop({ ...road(s, o), t: 0, owner: k.seat.id, paint: k.seat.paint }); this.events.push({ kind: "heckle", id: k.seat.id });
  }
  /** Before a match: any kart that no other person has. */
  choose(id: string, kart: string) {
    const p = this.seat(id), want = KARTS.find(k => k === kart); if (this.phase !== "pick" || !p || p.ready || !want || this.people.some(q => q !== p && q.kart === want)) return;
    p.kart = want;
  }
  ready(id: string) { const p = this.seat(id); if (!p) return; if (this.phase === "pick") p.ready = !p.ready; else if (this.phase === "map" && p.vote) p.ready = true; }
  /** Before that: which map. It may be changed until everybody has said so. */
  vote(id: string, map: string, sure = true) { const p = this.seat(id), want = MAPS.find(m => m === map); if (p && want && this.phase === "map") { if (p.vote !== want) this.since = 0; p.vote = want; p.ready = sure; } }
  /** Most votes; a draw is decided by chance, and without any vote it is the next map. */
  private voted(): MapId {
    const count = MAPS.map(m => this.people.filter(p => p.vote === m && !p.away).length), most = Math.max(...count); if (!most) return this.last ? MAPS[(MAPS.indexOf(this.last) + 1) % MAPS.length] : "wool";
    const best = MAPS.filter((_, i) => count[i] === most); return best[Math.floor(this.random() * best.length) % best.length];
  }
  /** Nobody's thumb is down any more, for example after a pause. */
  release() { for (const p of this.people) { p.steer = 0; p.brake = false; } }

  // ── Rounds ──
  /** Everybody votes for a map, then chooses a kart; once all are ready, or time is up, it goes on. */
  startMatch() { this.reset(); this.racers = []; this.arms.fresh(KART.fill); for (const s of this.people) s.vote = null; this.ask("map"); }
  private ask(what: "map" | "pick") { for (const s of this.people) s.ready = false; this.phase = what; this.clock = this.since = 0; }
  startRace() { this.reset(); this.last = this.map.id; this.line(this.map.plan.start - 2); }
  private reset() { this.raced.clear(); for (const s of [...this.people, ...this.cpus.values()]) s.wins = 0; this.champion = this.winner = null; this.round = 0; }
  get canAgain() { return this.phase === "over" && this.clock > KART.again; }
  again() { if (this.canAgain) this.startMatch(); }
  /** Everybody on the grid, in rows of up to four. Computer karts fill up to four. */
  private line(from: number) {
    const { road, startAt } = this.map, s0 = startAt(from), here = this.people.filter(p => !p.away), who: Seat[] = here.length ? here : [...this.people], free = KARTS.filter(k => !this.people.some(p => p.kart === k));
    // The computers of this match stay in it, as far as nobody took their kart.
    // One in a colour that a person wears comes last, so nobody looks at the wrong kart.
    const twin = (k: KartId) => Number(this.people.some(p => p.paint === k));
    const order = [...free.filter(k => this.cpus.get(k)?.wins), ...this.mixed(free.filter(k => !this.cpus.get(k)?.wins))].sort((a, b) => twin(a) - twin(b));
    for (const k of order.slice(0, Math.max(0, KART.fill - who.length))) {
      const cpu = this.cpus.get(k) ?? { id: `cpu-${k}`, name: k, color: COLORS[KARTS.indexOf(k)], kart: k, paint: k, ready: true, vote: null, cpu: true, away: false, wins: 0, steer: 0, brake: false };
      this.cpus.set(k, cpu); who.push(cpu);
    }
    const grid = this.mixed(who);
    this.racers = grid.map((seat, i): Racer => {
      const row = i >> 2, inRow = Math.min(4, grid.length - row * 4), o = LANES[inRow][i % 4], s = s0 - row * KART.row, p = road(s, o);
      this.raced.add(seat);
      return { seat, ...p, vx: 0, vy: 0, s, o, z: 0, vz: 0, air: 0, spin: 0, safe: 0, steer: 0, slip: 0, land: 0, off: false, out: false, gone: 0, when: 0, last: [0, 0], lane: o, care: 0.68 + this.random() * 0.3, pace: KART.pace - (seat.kart === "snail" ? 0.02 : 0) + this.random() * 0.06, dodge: new Map(),
        item: null, open: 0, itch: 0, boost: 0, cosy: 0, iron: 0, tangle: 0, skid: 0, flat: 0, eaten: 0, grace: 0, charge: 0, fell: 0, press: -9, rev: false, held: false, threw: -99 };
    });
    this.arms.fresh(grid.length);
    this.round++; this.phase = "ready"; this.clock = 0; this.wait = this.round === 1 ? KART.firstReady : KART.ready; this.winner = null; this.lookAt(s0);
  }
  private mixed<T>(list: T[]) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  private lookAt(s: number) { const [x, y] = this.map.centre(s); Object.assign(this.cam, { x, y, h: this.map.heading(s - 3), k: VIEW.near }); }
  get alive() { return this.racers.filter(k => !k.out); }
  /** With nobody left, for example when the champion went home, it is any kart of the round; without a round there is none. */
  get leader() { const a = this.alive; return a.reduce((l, k) => k.s > l.s ? k : l, a[0] ?? this.racers[0]); }
  /** Only two left: the renderer draws the line that wins the round. */
  get duel() { return this.phase === "go" && this.alive.length === 2; }
  /** How near this kart is to dropping off the picture: 0 safe, 1 there. */
  danger(k: Racer) {
    if (this.phase !== "go" || k.out || k === this.leader) return 0;
    const [x, y] = this.view(k.x, k.y), e = KART.edge;
    return clamp(Math.max(y - DROP.low + e, DROP.left + e - x, x - DROP.right + e) / e, 0, 1);
  }
  /** Everybody who has a name in the hem: this round's karts, and whoever waits for the next one. */
  get shown() {
    const seats = this.racers.map(r => r.seat).filter(s => s.cpu || this.people.includes(s)); for (const p of this.people) if (!seats.includes(p)) seats.push(p);
    // People first, computers fill what is left.
    return seats.sort((a, b) => Number(a.cpu) - Number(b.cpu)).slice(0, KART.most).sort((a, b) => KARTS.indexOf(a.kart) - KARTS.indexOf(b.kart) || Number(a.cpu) - Number(b.cpu));
  }
  /** Whoever never had a kart in this match is left out, not placed level with those who raced. */
  standings() { const all = [...this.people, ...this.racers.map(r => r.seat).filter(s => s.cpu)], raced = all.filter(s => this.raced.has(s)); return (raced.length ? raced : all).sort((a, b) => b.wins - a.wins); }

  private get aid() { const [from, to] = KART.aided; return KART.aid * clamp((to - this.clock) / (to - from), 0, 1); }
  /** How far ahead wins the round: less and less when it goes on for long. */
  get lead() { const [from, to, least] = KART.hurry; return KART.lead + (least - KART.lead) * clamp((this.clock - from) / (to - from), 0, 1); }

  // ── The picture ──
  view(x: number, y: number, z = 0): [number, number] {
    const c = this.cam, a = x - c.x, b = y - c.y, u = Math.cos(c.h), v = Math.sin(c.h);
    return [VIEW.midX + (a * u - b * v) * c.k, VIEW.midY - ((a * v + b * u) * VIEW.tilt + z * VIEW.rise) * c.k];
  }
  private camera(dt: number) {
    const l = this.leader, c = this.cam, e = (n: number) => 1 - Math.exp(-n * dt);
    c.x += l.vx * dt; c.y += l.vy * dt; c.x += (l.x - c.x) * e(3.6); c.y += (l.y - c.y) * e(3.6); c.h += wrap(this.map.heading(l.s - 1.5) - c.h) * e(3.2);
    let gap = 0; for (const k of this.alive) gap = Math.max(gap, -((k.x - c.x) * Math.sin(c.h) + (k.y - c.y) * Math.cos(c.h)));
    const want = this.phase === "go" ? clamp((VIEW.floor - VIEW.midY - 40) / (VIEW.tilt * (gap + 1.4)), VIEW.far, VIEW.near) : VIEW.near;
    c.k += (want - c.k) * e(want < c.k ? 3 : 0.9);
  }

  // ── Driving ──
  private moveSpool() { const s = this.map.plan.spool, most = WIDE - 1.4, o = Math.sin(this.t * 0.9) * most; Object.assign(this.spool, this.map.road(s, o), { o, vo: Math.cos(this.t * 0.9) * 0.9 * most }); }
  private follow(k: Racer) {
    const { centre, heading } = this.map;
    for (let i = 0; i < 3; i++) { const c = centre(k.s), h = heading(k.s); k.s += clamp((k.x - c[0]) * Math.sin(h) + (k.y - c[1]) * Math.cos(h), -1.5, 1.5); }
    const c = centre(k.s), h = heading(k.s); k.o = (k.x - c[0]) * Math.cos(h) - (k.y - c[1]) * Math.sin(h);
  }
  /** A computer driver looks a little ahead. It mostly sees the pins, not always. */
  private think(k: Racer) {
    const { total: l, half, road } = this.map, ahead = 4 + Math.hypot(k.vx, k.vy) * 0.32, after = (s: number) => (((s - k.s) % l) + l) % l; let o = k.lane, brake = false;
    this.pins.forEach((p, i) => {
      const d = after(p.s); if (d > 20) k.dodge.delete(i); if (d >= 11) return;
      if (!k.dodge.has(i)) k.dodge.set(i, this.random() < k.care);
      if (k.dodge.get(i) && Math.abs(p.o - o) < 1.9) o = p.o + (p.o > 0 ? -2.3 : 2.3);
    });
    for (const q of this.arms.traps) { const c = road(k.s, 0), h = c.h, d = (q.x - c.x) * Math.sin(h) + (q.y - c.y) * Math.cos(h), at = (q.x - c.x) * Math.cos(h) - (q.y - c.y) * Math.sin(h); if (d > 0 && d < 8 && k.care > 0.8 && Math.abs(at - o) < 1.6) o = at + (at > 0 ? -2.1 : 2.1); }
    for (const [s, at] of this.map.plan.fast) { const d = after(s); if (d < 14 && k.care > 0.78 && Math.abs(at - k.o) < 4) o = at; }
    const d = after(this.spool.s); if (d < 9 && Math.abs(this.spool.o - k.o) < 2.4) { o = this.spool.o > 0 ? -WIDE + 1 : WIDE - 1; brake = d < 4.5 && k.care > 0.6; }
    const m = half(k.s + ahead) - 0.95, p = road(k.s + ahead, clamp(o, -m, m));
    return { steer: clamp(wrap(Math.atan2(p.x - k.x, p.y - k.y) - k.h) * 2.4, -1, 1), brake };
  }
  /** A computer in front of every person takes it easier, so the race stays one. */
  private easy(k: Racer) { return 1 - KART.easy * clamp((k.s - this.best) / KART.wait, 0, 1); }
  private drive(k: Racer, inp: { steer: number; brake: boolean }, dt: number) {
    const { half, heading } = this.map, VERGE = this.map.plan.verge;
    if (k.fell > 0) {
      // Fished out: back in the middle of the road, already rolling.
      k.fell -= dt; if (k.fell > 0) return;
      const h = heading(k.s); k.fell = 0; Object.assign(k, this.map.road(k.s, 0), { o: 0, vx: Math.sin(h) * 6, vy: Math.cos(h) * 6, steer: 0, slip: 0, safe: 0.8, grace: 1.2, land: 0.28 }); return;
    }
    k.land = Math.max(0, k.land - dt); k.safe = Math.max(0, k.safe - dt);
    for (const n of ["boost", "cosy", "iron", "tangle", "skid", "flat", "eaten", "grace"] as const) k[n] = Math.max(0, k[n] - dt);
    if (k.air > 0) {
      k.air -= dt; k.x += k.vx * dt; k.y += k.vy * dt; k.h += k.spin * dt; k.z = Math.max(0, k.z + k.vz * dt); k.vz -= 2 * KART.up / KART.flight * dt;
      if (k.air <= 0) { k.z = k.air = 0; k.vx *= 0.3; k.vy *= 0.3; k.safe = 0.7; k.land = 0.28; this.events.push({ kind: "land", id: k.seat.id }); }
      this.follow(k); return;
    }
    const fx = Math.sin(k.h), fy = Math.cos(k.h); let sp = k.vx * fx + k.vy * fy, lx = k.vx - fx * sp, ly = k.vy - fy * sp;
    const person = inp === k.seat, slippery = this.buttons.some(b => Math.hypot(k.x - b.x, k.y - b.y) < b.r + 0.25); k.off = Math.abs(k.o) > half(k.s);
    // Behind the leader is a little faster, for everybody alike.
    const top = KART.top * (k.seat.cpu ? k.pace * this.easy(k) : k.seat.away ? KART.pace * this.easy(k) : 1) * (1 + KART.tow * clamp((this.front - k.s) / 10, 0, 1) + (k.seat.cpu || k.seat.away ? 0 : this.aid * clamp((this.front - k.s - 5) / 8, 0, 1))), quick = k.iron > 0 ? KART.steam : k.boost > 0 ? KART.sling : 1;
    // Tangled up or on a button it hardly goes; flat or eaten at, it goes slowly.
    const lame = k.tangle > 0 ? 0.15 : k.skid > 0 ? 0.35 : k.flat > 0 || k.eaten > 0 ? 0.6 : 1, helpless = k.tangle > 0 || k.skid > 0;
    const braking = inp.brake && !(person && k.held), goal = braking && !helpless ? (person ? -KART.back : 3.5) : (k.off && quick === 1 ? KART.cloth : top * quick) * lame;
    sp += clamp(goal - sp, -(braking || helpless ? KART.stop : k.off || lame < 1 ? 15 : 4) * dt, (quick > 1 ? 3 : 1) * KART.accel * dt);
    const want = helpless ? 0 : inp.steer; k.steer = person ? thumb(k.steer, want, dt) : k.steer + (want - k.steer) * Math.min(1, dt * 12); if (person) this.drift(k, sp, dt);
    k.h += k.steer * KART.turn * clamp(sp / 5, 0, 1) * (slippery ? 0.4 : 1) * dt;
    const f = Math.exp(-(slippery ? 0.5 : 5.5 - 3 * Math.abs(k.steer) * clamp(sp / KART.top, 0, 1)) * dt); lx *= f; ly *= f;
    const gx = Math.sin(k.h), gy = Math.cos(k.h); k.vx = gx * sp + lx; k.vy = gy * sp + ly;
    const v = k.vx * gx + k.vy * gy; k.slip = (k.vx - gx * v) * gy - (k.vy - gy * v) * gx;
    k.x += k.vx * dt; k.y += k.vy * dt; this.follow(k);
    if (this.map.open(k.s)) { if (Math.abs(k.o) > half(k.s) + KART.afloat) { this.splash(k); return; } } else this.rope(k, dt);
    for (const [s, o] of this.map.plan.fast) if (Math.abs(this.map.lap(k.s) - s) < 1.6 && Math.abs(k.o - o) < 1.5 && !helpless) { if (k.boost < KART.fast - 0.3) this.events.push({ kind: "fast", id: k.seat.id }); k.boost = Math.max(k.boost, KART.fast); }
    if (k.safe) return;
    // The ball of a pin: one touch, and you are beside the track. An iron runs it over, a tea cosy takes the knock.
    for (const p of this.pins) {
      if (Math.hypot(k.x - p.x, k.y - p.y) > KART.ball + KART.reach) continue;
      if (k.iron > 0) { p.shake = 1; continue; }
      if (k.cosy > 0) { p.shake = 1; k.cosy = 0; k.safe = 0.7; this.events.push({ kind: "pop", id: k.seat.id }); return; }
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
  private splash(k: Racer) { k.fell = KART.fell; k.vx = k.vy = k.boost = k.iron = k.cosy = k.tangle = k.skid = k.flat = k.eaten = k.charge = 0; this.events.push({ kind: "splash", id: k.seat.id }); }
  /** Holding a bend winds the kart up; letting go lets it spring ahead. */
  private drift(k: Racer, speed: number, dt: number) {
    if (Math.abs(k.steer) > 0.8 && speed > 7 && !k.off) { k.charge += dt; return; }
    if (Math.abs(k.steer) > 0.4 && speed > 7) return;
    const step = k.charge >= KART.drift[1] ? 1 : k.charge >= KART.drift[0] ? 0 : -1; k.charge = 0;
    if (step >= 0 && !k.off && speed > 7) { k.boost = Math.max(k.boost, KART.push[step]); this.events.push({ kind: "drift", id: k.seat.id }); }
  }
  /** The yarn rope beside the road gives a little and turns the kart along: nobody gets past it, and nobody gets stuck on it. */
  private rope(k: Racer, dt: number) {
    const { half, heading } = this.map, most = half(k.s) + this.map.plan.verge - 0.6, side = Math.sign(k.o); if (Math.abs(k.o) <= most) return;
    const h = heading(k.s), nx = side * Math.cos(h), ny = -side * Math.sin(h), over = Math.abs(k.o) - most, out = k.vx * nx + k.vy * ny;
    k.x -= nx * over; k.y -= ny * over; k.o = side * most;
    if (out > 0) { k.vx -= out * 1.3 * nx; k.vy -= out * 1.3 * ny; if (out > 2.5) this.events.push({ kind: "bump", id: k.seat.id, other: k.seat.id }); }
    const away = wrap(h - k.h); if (away * side < 0 && Math.abs(away) < 2) k.h += away * Math.min(1, 4 * dt);
  }
  private bumps() {
    const a = this.alive;
    for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
      const p = a[i], q = a[j]; if (p.z > 0.7 || q.z > 0.7 || p.fell || q.fell) continue;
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
    if (this.phase === "map" || this.phase === "pick") {
      const here = this.people.filter(p => !p.away), all = this.phase === "map" ? KART.vote : KART.pick; if (all - this.clock < 3 && Math.floor(before) !== Math.floor(this.clock)) this.events.push({ kind: "tick" });
      this.since = here.length && here.every(p => p.ready) ? this.since + dt : 0; if (this.clock < all && this.since < (this.phase === "map" ? KART.sureMap : KART.sure)) return;
      if (this.phase === "map") { this.setMap(this.voted()); this.ask("pick"); } else this.startRace();
      return;
    }
    if (this.phase === "ready") {
      if (Math.floor(before) !== Math.floor(this.clock) && this.clock < this.wait) this.events.push({ kind: "tick" });
      if (this.clock > this.wait) this.go();
      return;
    }
    // Nobody left: a new round, but a match that is over stays over.
    if (!this.alive.length) { if (this.phase === "over") this.arms.step(dt); else this.line(this.map.plan.start - 2); return; }
    this.front = this.leader.s; this.best = Math.max(...this.alive.filter(k => !k.seat.cpu && !k.seat.away).map(k => k.s), -Infinity); if (!Number.isFinite(this.best)) this.best = this.front;
    if (this.phase === "go" && this.clock >= KART.latch) for (const k of this.racers) k.held = false;
    // After the finish everybody drives on by themselves, and so does a kart whose phone is gone.
    for (const k of this.alive) this.drive(k, k.seat.cpu || k.seat.away || this.phase !== "go" ? this.think(k) : k.seat, dt);
    this.arms.step(dt); this.bumps(); this.camera(dt);
    if (this.phase === "go") {
      const l = this.leader;
      for (const k of this.alive) { if (k === l) continue; const [x, y] = this.view(k.x, k.y); k.gone = y > DROP.low || x < DROP.left || x > DROP.right ? k.gone + dt : 0; if (k.gone > KART.gone) this.drop(k); }
      const a = this.alive.sort((p, q) => q.s - p.s);
      if (a.length === 1 || a[0].s - a[1].s > this.lead) { this.win(a[0].seat); return; }
      // Only computers left: the rest of the round takes no time.
      if (!this.rushing && !a.some(k => !k.seat.cpu) && this.t - this.lastOut > KART.skip) this.rush();
    } else if (this.phase === "won" && this.clock > KART.rest) this.line(this.leader.s);
  }
  /** Off they go. Whoever pressed the brake just in time is slung ahead. */
  private go() {
    this.phase = "go"; this.clock = 0; this.events.push({ kind: "go" });
    for (const k of this.alive) {
      k.held = !k.seat.cpu && k.seat.brake;
      if (k.seat.cpu ? this.random() < KART.keen : k.rev) this.sling(k);
    }
  }
  private sling(k: Racer) { k.boost = KART.start; this.events.push({ kind: "rev", id: k.seat.id }); }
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
    const p = this.seat(id), r = this.racers.find(k => k.seat.id === id), picking = this.phase === "pick", asking = picking || this.phase === "map";
    return { playerId: id, phase: this.phase, kart: p?.kart ?? null, paint: p?.paint ?? null, item: r && !r.out ? r.item : null, opening: Boolean(r && r.open > 0),
      ready: Boolean(p?.ready), vote: p?.vote ?? null, map: this.map.id, left: asking ? Math.ceil((picking ? KART.pick : KART.vote) - this.clock) : 0, taken: picking ? this.people.filter(q => q !== p).map(q => q.kart) : [], role: !r ? "wait" as const : r.out ? "out" as const : "in" as const, wins: p?.wins ?? 0, won: Boolean(p) && (this.champion ?? this.winner) === p, again: this.canAgain,
      danger: Boolean(r) && this.danger(r!) > 0.35, charge: (!r || r.out || r.charge < KART.drift[0] ? 0 : r.charge < KART.drift[1] ? 1 : 2) as 0 | 1 | 2, heckle: Boolean(r) && this.canHeckle(r!), rev: this.phase === "ready" };
  }
}
export type KartStatus = ReturnType<KartEngine["status"]>;
