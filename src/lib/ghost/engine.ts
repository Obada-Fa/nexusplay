import type { Player } from "../../types/socket";

// Ghost House. Host-authoritative; one world unit is one floor tile, y grows toward the viewer.
export interface House {
  w: number; h: number; wall: number;
  camera: { elevation: number; viewW: number; aspect: number; cx: number; cy: number };
  grid: string[];
  rooms: { id: string; name: string; x: number; y: number; w: number; h: number; floor: string; wallpaper: string }[];
  furniture: { kind: string; x: number; y: number; w: number; h: number; tall?: boolean }[];
  candles: number[][]; batteries: number[][];
  starts: { ghost: number[][]; hunters: number[][] };
}

export const RULES = {
  roundTime: 100, introTime: 5, replayTime: 7, matchDelay: 2, maxPlayers: 8,
  hunterSpeed: 3.1, aimSpeed: 2.2, ghostSpeed: 3.7, litSpeed: 0.62, spiritSpeed: 4.2, radius: 0.32,
  beamRange: 7.5, beamHalf: 0.42, burn: 15, lampBurn: 9, heal: 5, hpBase: 30, hpPerHunter: 60, hpCrowd: 50,
  drain: 8.4, trickle: 1.6, trickleCap: 18, pickup: 50, batteriesOut: 3,
  lungeTime: 0.3, lungeSpeed: 8.5, lungeCd: 1.8, grabReach: 0.72, slipCd: 6, slipTime: 0.35,
  sealTime: 6, lampTime: 2.6, spiritCd: 8, heartRange: 6.5, scareTime: 1, safeTime: 3.5, candleRange: 1.7, candleOut: 5,
};
// The colours of the players (server.js), so a computer player never looks like one of them.
export const HUNTER_COLORS = ["#FF5A5F", "#3B9DFF", "#FFE14D", "#2ED573", "#B66DFF", "#FF9416", "#F1F5F9", "#FF6FD0"];
const CPU_NAMES = ["Butler", "Maid", "Gardener", "Cook"];

export type Phase = "lobby" | "intro" | "playing" | "roundover" | "matchover";
export type Role = "ghost" | "hunter" | "spirit";
export type Ending = "banished" | "caught" | "dawn";
export type GhostInput =
  | { kind: "move"; a: number | null; m: number }
  | { kind: "aim"; on: boolean; a: number | null }
  | { kind: "grab" } | { kind: "slip" } | { kind: "spirit" } | { kind: "ready" }
  | { kind: "lobby"; what: "cpus" | "length"; dir: 1 | -1 };

export interface Actor {
  id: string; name: string; color: string; cpu: boolean; away: boolean; /** The phone lost its connection; its seat is held. */ gone?: boolean; look: number; role: Role;
  x: number; y: number; vx: number; vy: number; face: number; walk: number;
  move: { a: number | null; m: number }; aim: { on: boolean; a: number | null };
  light: boolean; battery: number; caughtT: number; lives: number; scareT: number; safeT: number; actCd: number; near: number;
  ready: boolean; score: number; gained: number; burned: number; catches: number; rescues: number;
  ai: { think: number; goal: [number, number] | null; sweep: number; lightT: number; flee: number };
}
export interface Lamp { room: number; t: number; by: string }
export interface Sfx { n: string; x?: number; y?: number; v?: number }
export interface Door { x: number; y: number; w: number; h: number; tiles: number[]; seal: number }
export interface Status {
  playerId: string; phase: Phase; round: number; rounds: number; clock: number; role: Role; seated: boolean;
  color: string; score: number; gained: number; ready: boolean; lead: boolean; cpus: number; short: boolean; players: number;
  ghostName: string; battery: number; light: boolean; near: number; caught: boolean; lives: number; scared: boolean; actCd: number; act: "seal" | "lamp";
  lit: number; hp: number; grabCd: number; slipCd: number; canSlip: boolean;
  ending: Ending | null; winner: string; isWinner: boolean; left: number;
  /** Only the ghost (its own place) and the spirits (everyone's) get a map. */
  map: { me: number[]; hunters: [number, number, number, number, string][]; cells: number[][]; seals: number[] } | null;
}

const TAU = Math.PI * 2;
export const angleDiff = (a: number, b: number) => { const d = (a - b) % TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class GhostEngine {
  phase: Phase = "lobby";
  timer = 0; clock = RULES.roundTime; time = 0; round = 0; rounds = 0;
  actors: Actor[] = [];
  order: string[] = [];
  ghostId = "";
  hp = 0; maxHp = 1; lit = 0; shown = 0;          // shown: how visible the ghost is on the TV, 0..1
  lungeT = 0; lungeA = 0; grabCd = 0; slipCd = 0; slipT = 0;
  slip: { x0: number; y0: number; x1: number; y1: number } | null = null;
  frost: { x: number; y: number; t: number }[] = [];
  cells: { x: number; y: number; t: number }[] = [];
  candles: { x: number; y: number; z: number; out: number }[];
  lamps: Lamp[] = [];
  doors: Door[] = [];
  flash = 0; private flashIn = 14; private cellIn = 4; private trailIn = 0; private burnSfx = 0;
  trail: { x: number; y: number; e: number }[] = []; // e: 1 grab, 2 slip
  ending: Ending | null = null;
  cpus = 1; short = false;
  sfx: Sfx[] = [];
  feed: { text: string; color: string; until: number }[] = [];
  /** 0 floor, 1 wall, 2 low furniture, 3 tall furniture */
  readonly solid: Uint8Array;
  private doorAt: Int16Array;
  private fields = new Map<string, Int16Array>();
  private cpuSeq = 0;

  constructor(readonly house: House, private random: () => number = Math.random) {
    const { w, h, grid } = house;
    this.solid = new Uint8Array(w * h); this.doorAt = new Int16Array(w * h).fill(-1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (grid[y][x] === "#") this.solid[y * w + x] = 1;
    for (const f of house.furniture) for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) this.solid[y * w + x] = f.tall ? 3 : 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (grid[y][x] !== "+" || this.doorAt[y * w + x] >= 0) continue;
      const wide = grid[y][x + 1] === "+", tall = !wide && grid[y + 1]?.[x] === "+";
      const d: Door = { x, y, w: wide ? 2 : 1, h: tall ? 2 : 1, tiles: [y * w + x], seal: 0 };
      if (wide) d.tiles.push(y * w + x + 1); else if (tall) d.tiles.push((y + 1) * w + x);
      for (const t of d.tiles) this.doorAt[t] = this.doors.length;
      this.doors.push(d);
    }
    this.candles = house.candles.map(([x, y, z]) => ({ x, y, z, out: 0 }));
  }

  // ─── People ────────────────────────────────────────────────────────────────
  get humans() { return this.actors.filter(a => !a.cpu && !a.away); }
  get ghost() { return this.actors.find(a => a.id === this.ghostId); }
  get hunters() { return this.actors.filter(a => a.role === "hunter"); }
  find(id: string) { return this.actors.find(a => a.id === id); }

  private make(id: string, name: string, color: string, cpu: boolean): Actor {
    const used = new Set(this.actors.map(a => a.look)); let look = 0; while (used.has(look)) look++;
    return {
      id, name, color, cpu, away: false, look: look % 8, role: "hunter", x: 16, y: 9.5, vx: 0, vy: 0, face: Math.PI / 2, walk: 0,
      move: { a: null, m: 0 }, aim: { on: false, a: null }, light: false, battery: 100, caughtT: 0, lives: 1, scareT: 0, safeT: 0, actCd: 0, near: 0,
      ready: false, score: 0, gained: 0, burned: 0, catches: 0, rescues: 0,
      ai: { think: 0, goal: null, sweep: 0, lightT: 0, flee: 0 },
    };
  }
  addPlayer(p: Player) {
    const known = this.find(p.id);
    if (known && !known.away) { known.gone = false; return true; } // The TV itself was away: it hears everybody's name again.
    if (this.humans.length >= RULES.maxPlayers) return false;
    if (known) { // Left during this round and is back: takes over from the CPU again.
      Object.assign(known, { cpu: false, away: false, gone: false, name: p.name, color: p.color, move: { a: null, m: 0 }, aim: { on: false, a: null } });
      if (!this.short && !this.order.includes(p.id)) { this.order.push(p.id); this.rounds++; }
      return true;
    }
    const a = this.make(p.id, p.name, p.color, false);
    this.actors.push(a);
    if (this.phase === "intro" || this.phase === "playing") { a.role = "spirit"; a.caughtT = 9; if (!this.short) { this.order.push(a.id); this.rounds++; } }
    return true;
  }
  /** Someone who leaves mid-round is played on by the CPU, so the round stays fair. */
  removePlayer(id: string) {
    const a = this.find(id); if (!a) return;
    if (this.phase === "intro" || this.phase === "playing") { a.cpu = true; a.away = true; a.move = { a: null, m: 0 }; a.aim = { on: false, a: null }; }
    else this.actors = this.actors.filter(b => b !== a);
    const at = this.order.indexOf(id);
    if (at >= this.round) { this.order.splice(at, 1); this.rounds = Math.max(this.round, this.rounds - 1); }
    if (this.phase === "lobby") this.maybeStart();
  }

  setAway(id: string, gone: boolean) {
    const a = this.find(id); if (!a || a.cpu) return;
    a.gone = gone; if (gone) { a.move = { a: null, m: 0 }; a.aim = { on: false, a: null }; }
    if (this.phase === "lobby") this.maybeStart();
  }

  /** `lead`: this phone may also change the set-up. */
  input(id: string, act: GhostInput, lead = this.humans[0]?.id === id) {
    const a = this.find(id); if (!a || a.cpu) return;
    if (act.kind === "ready") {
      if (this.phase === "lobby") { a.ready = !a.ready; this.maybeStart(); }
      else if (this.phase === "matchover" && this.timer <= 0) this.toLobby();
    } else if (act.kind === "lobby") {
      if (!lead) return;
      if (act.what === "cpus") this.setCpus(this.cpus + act.dir); else this.setShort(!this.short);
    } else if (act.kind === "move") { a.move.a = act.a; a.move.m = act.a === null ? 0 : clamp(act.m, 0, 1); }
    else if (act.kind === "aim") { a.aim.on = act.on; a.aim.a = act.a; }
    else if (this.phase !== "playing") return;
    else if (act.kind === "grab") this.grab(a);
    else if (act.kind === "slip") this.slipThrough(a);
    else if (act.kind === "spirit") this.spiritAct(a);
  }
  /** Lets go of every stick and button, e.g. when the game is paused. */
  release() { for (const a of this.actors) if (!a.cpu) { a.move = { a: null, m: 0 }; a.aim = { on: false, a: null }; } }

  // ─── Match flow ────────────────────────────────────────────────────────────
  setCpus(n: number) { if (this.phase === "lobby") this.cpus = clamp(n, 0, 4); }
  setShort(on: boolean) { if (this.phase === "lobby") this.short = on; }
  private maybeStart() { const h = this.humans.filter(a => !a.gone); if (h.length && h.every(a => a.ready)) this.startMatch(); }
  startMatch() {
    if (this.phase !== "lobby") return;
    this.actors = this.actors.filter(a => !a.cpu);
    const people = this.actors.length, want = Math.min(Math.max(this.cpus, 3 - people), RULES.maxPlayers - people);
    for (let i = 0; i < want; i++) {
      const color = HUNTER_COLORS.find(c => !this.actors.some(a => a.color.toLowerCase() === c.toLowerCase())) ?? "#dddddd";
      this.actors.push(this.make(`cpu-${this.cpuSeq++}`, CPU_NAMES[i % CPU_NAMES.length], color, true));
    }
    for (const a of this.actors) { a.score = a.gained = a.catches = a.rescues = a.burned = 0; a.ready = false; }
    const humans = this.actors.filter(a => !a.cpu).map(a => a.id);
    for (let i = humans.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [humans[i], humans[j]] = [humans[j], humans[i]]; }
    this.order = humans.length > 1 ? humans : [...humans, ...this.actors.filter(a => a.cpu).map(a => a.id)].slice(0, 2);
    if (this.short) this.order = this.order.slice(0, 3);
    this.rounds = this.order.length; this.round = 0;
    this.nextRound();
  }
  toLobby() { this.phase = "lobby"; this.actors = this.actors.filter(a => !a.cpu); for (const a of this.actors) { a.ready = false; a.role = "hunter"; } this.ghostId = ""; this.ending = null; this.feed = []; this.lamps = []; this.cells = []; this.trail = []; }

  private nextRound() {
    this.actors = this.actors.filter(a => !a.away);
    while (this.round < this.rounds && !this.find(this.order[this.round])) this.round++;
    // Whoever is still here needs somebody to play against.
    while (this.actors.length < 3) this.actors.push(this.make(`cpu-${this.cpuSeq++}`, CPU_NAMES[this.actors.length % CPU_NAMES.length], HUNTER_COLORS.find(c => !this.actors.some(a => a.color === c))!, true));
    if (this.round >= this.rounds) { this.phase = "matchover"; this.timer = RULES.matchDelay; this.sfx.push({ n: "win" }); return; }
    this.ghostId = this.order[this.round++];
    const pick = <T>(list: T[]) => list[Math.floor(this.random() * list.length)];
    const spots = this.house.starts.hunters; let i = Math.floor(this.random() * spots.length);
    for (const a of this.actors) {
      const g = a.id === this.ghostId, [x, y] = g ? pick(this.house.starts.ghost) : spots[i++ % spots.length];
      Object.assign(a, { role: g ? "ghost" : "hunter", x, y, vx: 0, vy: 0, face: g ? 0 : Math.PI / 2, light: false, battery: 100, caughtT: 0, lives: this.actors.length <= 4 ? 2 : 1, scareT: 0, safeT: 0, actCd: 0, near: 0, gained: 0, burned: 0 });
      a.move = { a: null, m: 0 }; a.aim = { on: false, a: null }; a.ai = { think: this.random(), goal: null, sweep: 0, lightT: 0, flee: 0 };
    }
    this.maxHp = this.hp = this.hpFor(this.actors.length - 1);
    this.lit = this.shown = this.lungeT = this.grabCd = this.slipCd = this.slipT = this.flash = 0; this.slip = null;
    this.frost = []; this.cells = []; this.lamps = []; this.trail = []; this.feed = []; this.ending = null;
    for (const c of this.candles) c.out = 0; for (const d of this.doors) d.seal = 0;
    this.flashIn = 9 + this.random() * 8; this.cellIn = 5; this.trailIn = 0;
    this.clock = RULES.roundTime; this.phase = "intro"; this.timer = RULES.introTime; this.sfx.push({ n: "intro" });
  }
  hpFor(hunters: number) { return RULES.hpBase + RULES.hpPerHunter * hunters + RULES.hpCrowd * Math.max(0, hunters - 4); }
  private finish(why: Ending) {
    if (this.phase !== "playing") return;
    this.ending = why; this.phase = "roundover"; this.timer = RULES.replayTime;
    const ghost = this.ghost!;
    if (why === "caught") this.give(ghost, 4);
    else for (const a of this.actors) if (a !== ghost) this.give(a, a.role === "hunter" ? 3 : 1);
    if (why === "banished") for (const a of this.actors) this.give(a, Math.round(4 * a.burned / this.maxHp));
    this.sfx.push({ n: why });
    for (const a of this.actors) { a.light = false; a.near = 0; }
  }
  private give(a: Actor, n: number) { a.score += n; a.gained += n; }
  private say(text: string, color: string) { this.feed.push({ text, color, until: this.time + 4 }); if (this.feed.length > 4) this.feed.shift(); }

  // ─── Geometry ──────────────────────────────────────────────────────────────
  private at(x: number, y: number) { const { w, h } = this.house, tx = Math.floor(x), ty = Math.floor(y); return tx < 0 || ty < 0 || tx >= w || ty >= h ? 1 : this.solid[ty * w + tx]; }
  private blocks(role: Role, x: number, y: number) {
    const { w, h } = this.house, tx = Math.floor(x), ty = Math.floor(y);
    if (tx < 1 || ty < 1 || tx >= w - 1 || ty >= h - 1) return true;
    if (role === "spirit") return false;
    const s = this.solid[ty * w + tx];
    if (role === "hunter") return s > 0;
    const d = this.doorAt[ty * w + tx];
    return s === 1 || (d >= 0 && this.doors[d].seal > 0);
  }
  roomAt(x: number, y: number) { return this.house.rooms.findIndex(r => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h); }
  /** Light stops at walls and tall furniture. */
  sees(x0: number, y0: number, x1: number, y1: number) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d * 6);
    for (let i = 1; i < n; i++) { const k = i / n, s = this.at(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k); if (s === 1 || s === 3) return false; }
    return true;
  }
  private slide(a: Actor, dx: number, dy: number) {
    const r = RULES.radius;
    const free = (x: number, y: number) => !this.blocks(a.role, x - r, y - r) && !this.blocks(a.role, x + r, y - r) && !this.blocks(a.role, x - r, y + r) && !this.blocks(a.role, x + r, y + r);
    const stuck = !free(a.x, a.y);
    if (stuck) {
      // Squeezed against a wall (after a slip) or caught in a door that was just sealed: ease back to the middle of the
      // tile, and allow walking out of it, but never into a wall.
      const cx = Math.floor(a.x) + 0.5, cy = Math.floor(a.y) + 0.5, ease = Math.max(0.03, Math.hypot(dx, dy));
      const open = (x: number, y: number) => a.role === "spirit" || (a.role === "hunter" ? this.at(x, y) === 0 : this.at(x, y) !== 1);
      if (open(a.x + dx + Math.sign(dx) * r, a.y)) a.x += dx; else a.x += clamp(cx - a.x, -ease, ease);
      if (open(a.x, a.y + dy + Math.sign(dy) * r)) a.y += dy; else a.y += clamp(cy - a.y, -ease, ease);
      if (!dx) a.x += clamp(cx - a.x, -0.03, 0.03);
      if (!dy) a.y += clamp(cy - a.y, -0.03, 0.03);
      return;
    }
    let hit = false;
    if (free(a.x + dx, a.y)) a.x += dx; else hit = true;
    if (free(a.x, a.y + dy)) a.y += dy; else hit = true;
    // Slipping round a corner: nudge toward the free side of a doorway.
    if (hit) {
      const push = Math.max(Math.abs(dx), Math.abs(dy)) * 0.7;
      if (Math.abs(dx) > Math.abs(dy) * 1.5) { for (const s of [-1, 1]) if (free(a.x + Math.sign(dx) * 0.2, a.y + s * 0.4) && free(a.x, a.y + s * push)) { a.y += s * push; break; } }
      else if (Math.abs(dy) > Math.abs(dx) * 1.5) { for (const s of [-1, 1]) if (free(a.x + s * 0.4, a.y + Math.sign(dy) * 0.2) && free(a.x + s * push, a.y)) { a.x += s * push; break; } }
    }
    a.x = clamp(a.x, 1.3, this.house.w - 1.3); a.y = clamp(a.y, 1.3, this.house.h - 1.3);
  }

  // ─── Abilities ─────────────────────────────────────────────────────────────
  private grab(a: Actor) {
    if (a.role !== "ghost" || this.grabCd > 0 || this.slipT > 0) return;
    if (this.lit > 0.35) { this.sfx.push({ n: "fizzle", x: a.x }); this.grabCd = 0.5; return; }
    this.lungeT = RULES.lungeTime; this.lungeA = a.move.a ?? a.face; this.grabCd = RULES.lungeCd;
    this.trail.push({ x: a.x, y: a.y, e: 1 }); this.sfx.push({ n: "lunge", x: a.x });
  }
  /** Where the ghost would come out if it slipped now, or null. */
  slipSpot(a: Actor): [number, number] | null {
    const f = a.move.a ?? a.face, q = Math.round(f / (Math.PI / 2)) * (Math.PI / 2), cx = Math.round(Math.cos(q)), cy = Math.round(Math.sin(q));
    let wall = -1;
    for (let i = 0; i < 4; i++) {
      const x = Math.floor(a.x) + cx * i, y = Math.floor(a.y) + cy * i, b = this.blocks("ghost", x + 0.5, y + 0.5);
      if (b && wall < 0) wall = i;
      else if (!b && wall >= 0) { const ox = cx ? x + 0.5 : a.x, oy = cy ? y + 0.5 : a.y; return this.blocks("ghost", ox, oy) ? [x + 0.5, y + 0.5] : [ox, oy]; }
    }
    return null;
  }
  private slipThrough(a: Actor) {
    if (a.role !== "ghost" || this.slipCd > 0 || this.lungeT > 0 || this.slipT > 0) return;
    const to = this.slipSpot(a); if (!to) return;
    this.slip = { x0: a.x, y0: a.y, x1: to[0], y1: to[1] }; this.slipT = RULES.slipTime; this.slipCd = RULES.slipCd;
    this.frost.push({ x: (a.x + to[0]) / 2, y: (a.y + to[1]) / 2, t: 5 });
    this.trail.push({ x: a.x, y: a.y, e: 2 }); this.sfx.push({ n: "slip", x: a.x });
  }
  nearDoor(a: Actor) { return this.doors.find(d => Math.hypot(d.x + d.w / 2 - a.x, d.y + d.h / 2 - a.y) < 1.7); }
  private spiritAct(a: Actor) {
    if (a.role !== "spirit" || a.actCd > 0 || a.caughtT < 1.2) return;
    const d = this.nearDoor(a), room = this.roomAt(a.x, a.y);
    if (d) { d.seal = RULES.sealTime; this.sfx.push({ n: "seal", x: a.x }); }
    else if (room >= 0) { this.lamps = this.lamps.filter(l => l.room !== room); this.lamps.push({ room, t: RULES.lampTime, by: a.id }); this.sfx.push({ n: "lamp", x: a.x }); }
    else return;
    a.actCd = RULES.spiritCd;
  }

  // ─── Simulation ────────────────────────────────────────────────────────────
  step(dt: number) {
    this.time += dt;
    this.feed = this.feed.filter(f => f.until > this.time);
    if (this.phase === "lobby") return;
    if (this.phase !== "playing") {
      this.timer = Math.max(0, this.timer - dt);
      if (this.timer <= 0) { if (this.phase === "intro") { this.phase = "playing"; this.sfx.push({ n: "start" }); } else if (this.phase === "roundover") this.nextRound(); }
      return;
    }
    const ghost = this.ghost; if (!ghost) { this.finish("banished"); return; }
    this.clock = Math.max(0, this.clock - dt);
    this.house_(dt, ghost);
    for (const a of this.actors) if (a.cpu) { if (a.role === "ghost") this.thinkGhost(a, dt); else if (a.role === "hunter") this.thinkHunter(a, dt); else this.thinkSpirit(a, dt); }
    this.moveAll(dt, ghost);
    this.shine(dt, ghost);
    if (this.hp <= 0) this.finish("banished");
    else if (!this.hunters.some(a => a.caughtT <= 0)) this.finish("caught");
    else if (this.clock <= 0) this.finish("dawn");
  }

  private house_(dt: number, ghost: Actor) {
    const down = (v: number) => Math.max(0, v - dt);
    this.grabCd = down(this.grabCd); this.slipCd = down(this.slipCd); this.flash = down(this.flash);
    this.frost = this.frost.filter(f => (f.t -= dt) > 0); this.lamps = this.lamps.filter(l => (l.t -= dt) > 0);
    for (const d of this.doors) d.seal = down(d.seal);
    for (const c of this.candles) {
      if (c.out > 0) c.out = down(c.out);
      if (Math.hypot(c.x - ghost.x, c.y - ghost.y) < RULES.candleRange && this.sees(ghost.x, ghost.y, c.x, c.y)) { if (!c.out) this.sfx.push({ n: "puff", x: c.x }); c.out = RULES.candleOut; }
    }
    if ((this.flashIn -= dt) <= 0) { this.flash = 0.55; this.flashIn = 13 + this.random() * 13; this.sfx.push({ n: "thunder" }); }
    if ((this.cellIn -= dt) <= 0) {
      this.cellIn = 4.5;
      const free = this.house.batteries.filter(([x, y]) => !this.cells.some(c => c.x === x && c.y === y));
      if (this.cells.length < RULES.batteriesOut + (this.hunters.length > 4 ? 2 : 0) && free.length) { const [x, y] = free[Math.floor(this.random() * free.length)]; this.cells.push({ x, y, t: this.time }); }
    }
    if ((this.trailIn -= dt) <= 0) { this.trailIn = 0.15; this.trail.push({ x: ghost.x, y: ghost.y, e: 0 }); }
  }

  private moveAll(dt: number, ghost: Actor) {
    for (const a of this.actors) {
      a.actCd = Math.max(0, a.actCd - dt);
      if (a.caughtT > 0 && a.role !== "ghost") { a.caughtT += dt; if (a.role === "hunter" && a.caughtT > 1.5) { a.role = "spirit"; a.battery = 0; } if (a.role === "hunter") { a.light = false; continue; } }
      if (a === ghost && this.slipT > 0 && this.slip) {
        this.slipT = Math.max(0, this.slipT - dt); const k = 1 - this.slipT / RULES.slipTime;
        a.x = this.slip.x0 + (this.slip.x1 - this.slip.x0) * k; a.y = this.slip.y0 + (this.slip.y1 - this.slip.y0) * k;
        if (this.slipT === 0) this.slip = null;
        continue;
      }
      a.scareT = Math.max(0, a.scareT - dt); a.safeT = Math.max(0, a.safeT - dt);
      a.light = a.role === "hunter" && a.aim.on && a.battery > 0 && a.scareT <= 0;
      if (a.role === "hunter") {
        if (a.light) { a.battery = Math.max(0, a.battery - RULES.drain * dt); if (!a.battery) this.sfx.push({ n: "empty", x: a.x }); }
        else if (!a.aim.on && a.battery < RULES.trickleCap) a.battery += RULES.trickle * dt;
      }
      let speed = a.role === "ghost" ? RULES.ghostSpeed * (this.lit > 0.2 ? RULES.litSpeed : 1) : a.role === "spirit" ? RULES.spiritSpeed : a.light ? RULES.aimSpeed : RULES.hunterSpeed;
      let ang = a.move.a, m = a.move.m;
      if (a === ghost && this.lungeT > 0) { this.lungeT = Math.max(0, this.lungeT - dt); ang = this.lungeA; m = 1; speed = RULES.lungeSpeed; }
      const tx = ang === null ? 0 : Math.cos(ang) * speed * m, ty = ang === null ? 0 : Math.sin(ang) * speed * m, k = 1 - Math.exp(-dt * (a.role === "hunter" ? 14 : 8));
      a.vx += (tx - a.vx) * k; a.vy += (ty - a.vy) * k;
      if (a === ghost && this.lungeT > 0) { a.vx = tx; a.vy = ty; }
      this.slide(a, a.vx * dt, a.vy * dt);
      const v = Math.hypot(a.vx, a.vy); a.walk += v * dt;
      const want = a.role === "hunter" && a.aim.on && a.aim.a !== null ? a.aim.a : v > 0.4 && !(a.role === "hunter" && a.aim.on) ? Math.atan2(a.vy, a.vx) : null;
      if (want !== null) a.face += clamp(angleDiff(want, a.face), -dt * 11, dt * 11);
      if (a.role === "hunter") {
        const i = this.cells.findIndex(c => Math.hypot(c.x - a.x, c.y - a.y) < 0.7);
        if (i >= 0 && a.battery < 97) { this.cells.splice(i, 1); a.battery = Math.min(100, a.battery + RULES.pickup); this.sfx.push({ n: "battery", x: a.x }); }
        const d = Math.hypot(ghost.x - a.x, ghost.y - a.y);
        a.near = clamp(1 - d / RULES.heartRange, 0, 1);
        if (this.lungeT > 0 && a.safeT <= 0 && d < RULES.grabReach && this.sees(ghost.x, ghost.y, a.x, a.y)) this.take(a, ghost);
      } else a.near = 0;
    }
  }
  private take(a: Actor, ghost: Actor) {
    a.light = false; this.lungeT = 0; this.trail.push({ x: a.x, y: a.y, e: 1 });
    if (--a.lives > 0) {
      a.scareT = RULES.scareTime; a.safeT = RULES.safeTime; this.give(ghost, 1); this.grabCd = RULES.lungeCd + 1;
      this.say(`${a.name} got a fright!`, a.color); this.sfx.push({ n: "scare", x: a.x }); return;
    }
    a.caughtT = 0.01; a.near = 0; a.vx = a.vy = 0; ghost.catches++; this.give(ghost, 2); this.say(`${ghost.name} got ${a.name}!`, a.color); this.sfx.push({ n: "scream", x: a.x });
  }

  /** Is this spot inside the hunter's beam? */
  inBeam(a: Actor, x: number, y: number) {
    const d = Math.hypot(x - a.x, y - a.y);
    return d < RULES.beamRange && (d < 0.5 || Math.abs(angleDiff(Math.atan2(y - a.y, x - a.x), a.face)) < RULES.beamHalf + 0.18 / d) && this.sees(a.x, a.y, x, y);
  }
  private shine(dt: number, ghost: Actor) {
    let beams = 0, exposed = 0;
    if (this.slipT <= 0) {
      const on = this.actors.filter(a => a.light && this.inBeam(a, ghost.x, ghost.y));
      on.forEach((a, i) => { const n = RULES.burn * [1, 0.7, 0.5, 0.35][Math.min(i, 3)] * dt; this.hp -= n; a.burned += n; });
      beams = on.length; exposed = Math.min(1, beams);
      const lamp = this.lamps.find(l => l.room === this.roomAt(ghost.x, ghost.y));
      if (lamp) { this.hp -= RULES.lampBurn * dt; const by = this.find(lamp.by); if (by) by.burned += RULES.lampBurn * dt; exposed = Math.max(exposed, 0.7); }
    }
    if (!exposed && this.lit <= 0) this.hp = Math.min(this.maxHp, this.hp + RULES.heal * dt); // the dark mends it
    this.hp = Math.max(0, this.hp);
    this.lit += clamp(exposed - this.lit, -dt * 2.4, dt * 7);
    if (beams && (this.burnSfx -= dt) <= 0) { this.burnSfx = 0.28; this.sfx.push({ n: "burn", x: ghost.x }); }
    const flash = this.flash > 0 ? 0.9 : 0, grab = this.lungeT > 0 ? 0.55 : 0;
    this.shown += clamp(Math.max(this.lit, flash, grab) - this.shown, -dt * 2.2, dt * 12);
  }

  // ─── CPU players ───────────────────────────────────────────────────────────
  /** Steps to a tile for a role; -1 where it can't go. */
  private field(role: Role, tx: number, ty: number) {
    const { w, h } = this.house, key = `${role}${tx},${ty}`, hit = this.fields.get(key); if (hit) return hit;
    const f = new Int16Array(w * h).fill(-1), q = [ty * w + tx]; f[q[0]] = 0;
    for (let i = 0; i < q.length; i++) for (const d of [1, -1, w, -w]) { const n = q[i] + d, s = this.solid[n]; if (f[n] < 0 && (role === "ghost" ? s !== 1 : s === 0)) { f[n] = f[q[i]] + 1; q.push(n); } }
    this.fields.set(key, f); return f;
  }
  private walkTo(a: Actor, x: number, y: number, m = 1) {
    const { w } = this.house, f = this.field(a.role === "ghost" ? "ghost" : "hunter", Math.floor(x), Math.floor(y));
    let cx = Math.floor(a.x), cy = Math.floor(a.y), gx = x, gy = y;
    if (f[cy * w + cx] > 0) {
      for (let n = 0; n < 3 && f[cy * w + cx] > 0; n++) {
        let best = f[cy * w + cx], bx = cx, by = cy;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = f[(cy + dy) * w + cx + dx]; if (v >= 0 && v < best) { best = v; bx = cx + dx; by = cy + dy; } }
        // Look a few tiles ahead, but never round a corner.
        if (n && !this.clear(a, bx + 0.5, by + 0.5)) break;
        cx = bx; cy = by; gx = cx + 0.5; gy = cy + 0.5;
      }
    }
    const d = Math.hypot(gx - a.x, gy - a.y);
    a.move = d < 0.12 ? { a: null, m: 0 } : { a: Math.atan2(gy - a.y, gx - a.x), m };
    return Math.hypot(x - a.x, y - a.y) < 0.5;
  }
  private clear(a: Actor, x: number, y: number) {
    const n = Math.ceil(Math.hypot(x - a.x, y - a.y) * 4), r = 0.3;
    for (let i = 1; i <= n; i++) { const px = a.x + (x - a.x) * i / n, py = a.y + (y - a.y) * i / n; for (const [dx, dy] of [[r, r], [-r, r], [r, -r], [-r, -r]]) if (this.blocks(a.role, px + dx, py + dy)) return false; }
    return true;
  }
  private wander(a: Actor): [number, number] { const b = this.house.batteries; const [x, y] = b[Math.floor(this.random() * b.length)]; return a.role === "spirit" ? [x + 0.2, y] : [x, y]; }

  private thinkHunter(a: Actor, dt: number) {
    if (a.caughtT > 0) return;
    const g = this.ghost!, ai = a.ai, d = Math.hypot(g.x - a.x, g.y - a.y), seen = this.shown > 0.3 && d < 9 && this.sees(a.x, a.y, g.x, g.y);
    ai.think -= dt; ai.lightT -= dt;
    if (seen && a.battery > 1) {
      const wobble = Math.sin(this.time * 2.3 + a.look * 2) * 0.13;
      a.aim = { on: true, a: Math.atan2(g.y - a.y, g.x - a.x) + wobble }; ai.lightT = 0.7;
      if (d > 4) this.walkTo(a, g.x, g.y); else a.move = d < 1.8 ? { a: Math.atan2(a.y - g.y, a.x - g.x), m: 1 } : { a: null, m: 0 };
      return;
    }
    const cell = a.battery < 45 ? [...this.cells].sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))[0] : undefined;
    if (cell) ai.goal = [cell.x, cell.y];
    else if (!ai.goal || ai.think <= 0) {
      const mate = this.hunters.filter(b => b !== a && !b.caughtT)[0];
      ai.goal = mate && this.random() < 0.3 && this.blocks("hunter", mate.x, mate.y) === false ? [mate.x, mate.y] : this.wander(a); ai.think = 5 + this.random() * 4;
    }
    if (ai.goal && this.walkTo(a, ai.goal[0], ai.goal[1])) ai.goal = null;
    // Nervous: the closer the ghost, the likelier a sweep of the light in a guessed direction.
    if (ai.lightT <= 0 && a.battery > 12 && this.random() < dt * (0.25 + a.near * 2.6)) {
      ai.lightT = 0.7 + this.random() * 0.9;
      ai.sweep = a.near > 0.3 && this.random() < 0.55 ? Math.atan2(g.y - a.y, g.x - a.x) + (this.random() - 0.5) * 1.6 : a.face + (this.random() - 0.5) * 2.4;
    }
    a.aim = ai.lightT > 0 ? { on: true, a: ai.sweep + Math.sin(this.time * 4) * 0.5 } : { on: false, a: null };
  }

  private thinkGhost(a: Actor, dt: number) {
    const ai = a.ai; ai.flee -= dt; ai.think -= dt;
    const beam = this.hunters.find(h => h.light && this.inBeam(h, a.x, a.y));
    if (beam) ai.flee = 0.9;
    if (ai.flee > 0) {
      const from = beam ?? [...this.hunters].sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))[0];
      if (from) {
        // Out of the cone sideways, or straight through a wall if there is one.
        const away = Math.atan2(a.y - from.y, a.x - from.x), side = angleDiff(away, from.face) >= 0 ? 1 : -1;
        a.move = { a: away + side * 0.95, m: 1 };
        if (this.slipCd <= 0 && beam && this.random() < dt * 3) for (const t of [away, away + 1.57, away - 1.57]) { a.move.a = t; if (this.slipSpot(a)) { this.slipThrough(a); break; } }
      }
      return;
    }
    const prey = this.hunters.filter(h => !h.caughtT); if (!prey.length) return;
    const cost = (h: Actor) => (h.safeT > 0 ? 9 : 0) + Math.hypot(h.x - a.x, h.y - a.y) + (h.light ? 4 : 0) - (Math.abs(angleDiff(Math.atan2(a.y - h.y, a.x - h.x), h.face)) > 1.7 ? 2 : 0);
    const t = prey.sort((p, q) => cost(p) - cost(q))[0], d = Math.hypot(t.x - a.x, t.y - a.y), facing = Math.abs(angleDiff(Math.atan2(a.y - t.y, a.x - t.x), t.face)) < 0.9;
    if (this.grabCd > 0.7 || t.safeT > 0.6 || (t.light && facing && d < 5)) {
      // Circle while the light points this way or the grab is recharging.
      const out = Math.atan2(a.y - t.y, a.x - t.x); a.move = d < 4.5 ? { a: out + (a.look % 2 ? 1.1 : -1.1), m: 1 } : { a: null, m: 0 };
      return;
    }
    // Aim for the back of the target.
    const bx = t.x - Math.cos(t.face) * 0.9, by = t.y - Math.sin(t.face) * 0.9;
    if (facing && d < 6 && d > 2 && !this.blocks("ghost", bx, by)) this.walkTo(a, bx, by, 0.9); else this.walkTo(a, t.x, t.y);
    if (d < 2 && this.sees(a.x, a.y, t.x, t.y) && this.random() < dt * 6) { a.move.a = Math.atan2(t.y - a.y, t.x - a.x); this.grab(a); }
  }
  private thinkSpirit(a: Actor, dt: number) {
    const ai = a.ai; if ((ai.think -= dt) <= 0 || !ai.goal) { ai.goal = this.wander(a); ai.think = 4; }
    const d = Math.hypot(ai.goal[0] - a.x, ai.goal[1] - a.y); a.move = d < 0.4 ? { a: null, m: 0 } : { a: Math.atan2(ai.goal[1] - a.y, ai.goal[0] - a.x), m: 0.7 };
    if (a.actCd <= 0 && this.random() < dt * 0.25) this.spiritAct(a);
  }

  // ─── What the screens need ─────────────────────────────────────────────────
  ranking() { return [...this.actors].filter(a => !a.away).sort((a, b) => b.score - a.score || b.catches - a.catches); }
  /** Whoever is first; more than one when they are level, as in the score of the evening. */
  private winners() { const r = this.ranking(), top = r[0]; return r.filter(a => a.score === top.score && a.catches === top.catches); }
  private winnerNames() { const n = this.winners().map(a => a.name); return n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n.at(-1)} win` : `${n[0] ?? "Nobody"} wins`; }
  snapshot() {
    const g = this.ghost;
    return {
      phase: this.phase, round: this.round, rounds: this.rounds, clock: Math.ceil(this.clock), timer: Math.ceil(this.timer), hp: this.hp / this.maxHp, lit: this.lit > 0.2,
      cpus: this.cpus, short: this.short, ending: this.ending, canRematch: this.phase === "matchover" && this.timer <= 0,
      ghost: g ? { name: g.name, color: g.color } : null, feed: this.feed.map(f => ({ text: f.text, color: f.color })),
      players: this.actors.map(a => ({ id: a.id, name: a.name, color: a.color, cpu: a.cpu, role: a.role, caught: a.caughtT > 0, lives: a.lives, battery: Math.round(a.battery), light: a.light, ready: a.ready, score: a.score, gained: a.gained })),
      winner: this.phase === "matchover" ? this.winnerNames() : "",
      ranking: this.ranking().map((a, _, all) => ({ place: all.findIndex(b => b.score === a.score && b.catches === a.catches) + 1, name: a.name, color: a.color, score: a.score, catches: a.catches, cpu: a.cpu })),
    };
  }
  status(id: string, lead = this.humans[0]?.id === id): Status {
    const a = this.find(id), g = this.ghost, r = (v: number) => Math.round(v * 100) / 100;
    const ghost = a?.role === "ghost", spirit = a?.role === "spirit" && a.caughtT > 1.2;
    const live = this.phase === "playing" || this.phase === "intro";
    return {
      playerId: id, phase: this.phase, round: this.round, rounds: this.rounds, clock: this.phase === "playing" ? Math.ceil(this.clock) : Math.ceil(this.timer),
      role: a?.role ?? "hunter", seated: !!a, color: a?.color ?? "#ffffff", score: a?.score ?? 0, gained: a?.gained ?? 0, ready: !!a?.ready,
      lead, cpus: this.cpus, short: this.short, players: this.humans.length, ghostName: g?.name ?? "",
      battery: Math.round(a?.battery ?? 0), light: !!a?.light, near: ghost ? 0 : r(a?.near ?? 0), caught: !!a?.caughtT && !ghost, lives: a?.lives ?? 1, scared: (a?.scareT ?? 0) > 0, actCd: Math.ceil(a?.actCd ?? 0), act: a && this.nearDoor(a) ? "seal" : "lamp",
      lit: ghost ? r(this.lit) : 0, hp: ghost ? r(this.hp / this.maxHp) : 0, grabCd: ghost ? r(this.grabCd / RULES.lungeCd) : 0, slipCd: ghost ? r(this.slipCd / RULES.slipCd) : 0, canSlip: !!(ghost && a && this.phase === "playing" && this.slipSpot(a)),
      ending: this.ending, winner: this.phase === "matchover" ? this.winnerNames() : "", isWinner: this.phase === "matchover" && this.winners().some(w => w.id === id), left: this.hunters.filter(h => !h.caughtT).length,
      map: a && live && (ghost || spirit) ? {
        me: [r(a.x), r(a.y), r(a.face)],
        hunters: this.actors.filter(h => h !== a && h.role === "hunter" && !h.caughtT).map(h => [r(h.x), r(h.y), r(h.face), h.light ? 1 : 0, h.color]),
        cells: this.cells.map(c => [c.x, c.y]), seals: this.doors.flatMap((d, i) => d.seal > 0 ? [i] : []),
      } : null,
    };
  }
}
