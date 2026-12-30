import { SEA, type World } from "./world.ts";

export type DotsInput =
  | { kind: "move"; a: number | null; m: number } | { kind: "guard" } | { kind: "send" } | { kind: "ready" }
  | { kind: "lobby"; what: "cpus" | "length"; dir: 1 | -1 };
export type Phase = "lobby" | "countdown" | "playing" | "matchover";
/** Anything that marches and fights: a general's army, or a part of it that he sent ahead. Places are in units of the map (see world.ts). */
export interface Body {
  x: number; y: number; soldiers: number; /** Which way it faces. A blow from behind counts double. */ face: number;
  /** Fighting right now (counts down after the last blow), and where its enemy is. */ hot: number; fx: number; fy: number;
  /** Being hit from behind right now (counts down), and how long until that is said again. */ back: number; told: number; hurt: number; busy: boolean;
}
/** A nation is one general with his army. */
export interface Nation extends Body {
  id: string; name: string; color: string; cpu: boolean;
  /** Where the stick points, and how far it is pushed (0 to 1). */ a: number; m: number;
  /** His capital: the land he started in and comes back to (-1 when he has none). */ home: number; lands: number;
  /** Seconds until he is back after losing his army; 0 while he is on the map. */ down: number;
  /** Just back: for this long nobody can fight him. */ safe: number;
  /** How often he beat a general, and was beaten. */ wins: number; losses: number; /** New soldiers on their way to him. */ coming: number;
  /** Seconds of horses left, and whether he has a cannon loaded. */ fast: number; cannon: boolean;
  /** How many farms he owns, and whether he owns a port: then his armies sail as fast as they walk. */ farms: number; port: boolean;
  say: string; sayId: number; /** When he was last told something (the clock then). */ said: number; alarm: number; think: number; goal: number; sent: number;
  /** How long he has stood still, and whether his army has closed into a shield wall. */ still: number; wall: boolean;
  /** How long he has walked straight ahead and which way that is; at CHARGE_AFTER he charges. How long his blows still count double after the charge hit. */ run: number; dir: number; impact: number;
  /** How many of his lands are cut off from his capital. Seconds until it is said again that he cut a line, and that his own line is cut. */ cut: number; snip: number; lined: number;
}
/** Half of an army that was sent ahead: it marches straight on, takes every land on its way and fights whoever it meets. */
export interface Squad extends Body { id: number; /** Whose it is. */ n: number; /** Where it marches. */ a: number; /** The land it is taking (-1 on the march). */ land: number; /** Seconds of marching left. */ left: number }
/** Something that fell on the map. Whoever's general gets there first has it. */
export interface Drop { id: number; kind: "soldiers" | "horses" | "cannon"; x: number; y: number; land: number; left: number }
/** A new soldier running from his land to his general. */
export interface Recruit { n: number; x: number; y: number }
export type Happening = {
  n: "start" | "count" | "take" | "fight" | "beaten" | "back" | "guard" | "win" | "hurry" | "no" | "behind" | "cannon" | "crown" | "alarm" | "drop" | "pick" | "send" | "lost" | "king" | "bounty"
    | "wall" | "rush" | "charge" | "block" | "cut" | "cutoff";
  who?: number; by?: number; land?: number; x?: number; y?: number; kind?: Drop["kind"];
};
interface Unit { b: Body; /** Whose. */ i: number; /** The general himself, or null for a part he sent. */ g: Nation | null; gone?: boolean }

export const PALETTE = ["#FF5A5F", "#3B9DFF", "#FFE14D", "#2ED573", "#B66DFF", "#FF9416", "#F1F5F9", "#FF6FD0"];
const CPU_NAMES = ["Dotty", "Pixel", "Speck", "Polka", "Freckle", "Pebble", "Crumb", "Pip"];
/** At most this many nations; the lengths of a match in minutes; and the part of all lands that wins at once. */
export const MAX = 8, LENGTHS = [3, 5, 8], RULE = 0.6, COUNTDOWN = 3;
/** Every general starts with this many soldiers. */
export const START = 100;
/** Units a second for a general with a small army; a big army is up to this much slower; and how fast it sails. */
export const SPEED = 9, HEAVY = 0.3, SAIL = 0.6;
/** A computer's general is this much slower than a person's, so a person can catch him or get away. */
export const CPU_PACE = 0.9;
/** Seconds to take a free land of middle size with a hundred soldiers. A land that belongs to somebody takes this much longer. */
export const TAKE = 1.6, OWNED = 1.5;
/** Every land sends its owner a soldier this often (seconds), one after the other so they run in a line, until the army is as big as it may be. */
export const GROW = 0.7, ROOM = 150, ROOM_PER_LAND = 50, ROOM_MOST = 1000, RUN = 16;
/** Soldiers each side loses in a second of fighting. */
export const FIGHT = 45;
/** This many soldiers stay in every land that is taken, as its guards: taking land costs soldiers. */
export const HOLD = 25;
/** One press leaves this many more guards; a land holds no more than the second number; a general keeps at least the third. */
export const GUARDS = 50, GUARDS_MOST = 150, KEEP = 25;
/** Seconds until a beaten general is back, and how long nobody can touch him then. He brings a small army, a little bigger for every land he still has. */
export const BACK = 3, SAFE = 1.5, FRESH = 50, FRESH_PER_LAND = 10, FRESH_MOST = 200;
/** A blow from behind counts this much. "Behind" is anywhere in the half an army has its back to (this is the cosine of the angle where that starts).
 * An army turns this fast (radians a second) on the march, and this slowly once it fights: whoever is caught from behind pays for it. */
export const FLANK = 2, BEHIND = 0, TURN = 6, TURN_FIGHT = 1.3;
/** A capital has at least this many guards when it becomes one, and takes this much longer to take. Whoever takes it gets half of that nation's lands. */
export const CROWN = 75, CROWN_SLOW = 2;
/** Sending half ahead: the army needs this many soldiers, a general has at most this many parts out, and a part marches this many seconds before it comes back. */
export const SPLIT = 60, SQUADS = 2, MARCH = 7;
/** Things that fall on the map: the first after this many seconds, then one this often, at most this many at once, and each lies this long. */
export const DROP_FIRST = 10, DROP_EVERY = 16, DROPS = 2, DROP_STAYS = 30;
/** What they are: this many soldiers; horses that make an army this much faster for this long; a cannon that takes this many soldiers at the first touch. A general picks one up from this near. */
export const GIFT = 100, HORSES = 1.8, HORSES_LAST = 15, CANNON = 60, PICK = 1.4;
/** Guards stand this far above the middle of their land. */
export const CAMP = 0.95;
/** What a land can be besides a land (the numbers in `kind`): a fort, where guards count double; a farm, which counts as two lands for new soldiers;
 * a port, whose owner sails as fast as he walks. About one land in SPECIAL is one of them, never a land somebody starts in. */
export const KINDS = ["", "fort", "farm", "port"] as const, FORT = 1, FARM = 2, PORT = 3, SPECIAL = 5, FORT_HOLDS = 2, FARM_FEEDS = 2;
/** Whoever has more lands than everybody else, and at least this many, wears the crown. Whoever beats his army gets this many soldiers. */
export const KING_FROM = 3, BOUNTY = 100;
/** The shield wall: a general who stands still this long (seconds), where there is nothing for him to take, closes his army into a ring.
 * A ring has no back, and a charge breaks on it. It does not close once the fight has begun, and it opens as soon as he walks. */
export const WALL = 1;
/** The charge: after this many seconds straight ahead (the stick may wander this far, in radians) an army is this much faster,
 * and when it hits another army its blows count this much for this many seconds. It picks up that speed over the last CHARGE_RAMP seconds.
 * On this map that is a run of about twelve units, from France to Poland: long enough to be seen coming, short enough to happen. */
export const CHARGE_AFTER = 1.3, CHARGE_RAMP = 0.5, CHARGE_BEND = 0.5, CHARGE_PACE = 1.4, CHARGE_HITS = 2, CHARGE_LAST = 1;

/** How different two colours look: 0 for the same colour. */
const unlike = (a: string, b: string) => { const v = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16) || 0; return Math.hypot(v(a, 0) - v(b, 0), v(a, 1) - v(b, 1), v(a, 2) - v(b, 2)); };
/** How far one soldier stands from the next, in units of the map. */
export const SPACE = 0.2;
/** How far around the general his army reaches: a circle as big as the block the picture draws. */
export const reach = (soldiers: number) => 0.5 + SPACE * Math.sqrt(Math.max(0, soldiers) / Math.PI);
/** How fast an army of this size walks, in units a second. */
const pace = (soldiers: number) => SPEED * (1 - HEAVY * Math.min(1, soldiers / 750));

/** The whole game. It runs on the TV only; phones send the stick and the button and get back a few numbers. */
export class DotsEngine {
  phase: Phase = "lobby"; clock = 0; timer = 0; cpus = 3; length = 1;
  humans: { id: string; name: string; color: string; ready: boolean }[] = [];
  nations: Nation[] = []; recruits: Recruit[] = []; squads: Squad[] = []; drops: Drop[] = [];
  /** Per land: who owns it (-1 nobody), its guards, who is taking it (-1 nobody) and how far that is (0 to 1). */
  owner: Int8Array; guards: Int16Array; by: Int8Array; take: Float32Array;
  /** Per land: what it is besides a land (see KINDS). */ kind: Uint8Array; /** Who wears the crown (-1 nobody). */ king = -1;
  /** Per land: 1 when it hangs together with its owner's capital through his own lands. Only such a land sends him soldiers. */ joined: Uint8Array;
  /** Who took a land in this step, and which (-1 nobody). */ private taker = -1; private took = -1;
  happened: Happening[] = []; news: { text: string; color: string; left: number }[] = []; winner = -1; how = "";
  private grow: Float32Array; /** Counted as exactly as a general's own losses, so that guards and army fall one for one. */ private worn: Float64Array; private ids = 1; private warned = false; private nextDrop = DROP_FIRST;
  readonly world: World; private rnd: () => number;

  constructor(world: World, rnd: () => number = Math.random) {
    this.world = world; this.rnd = rnd; const n = world.lands.length;
    this.owner = new Int8Array(n).fill(-1); this.guards = new Int16Array(n); this.by = new Int8Array(n).fill(-1); this.take = new Float32Array(n); this.grow = new Float32Array(n); this.worn = new Float64Array(n); this.kind = new Uint8Array(n); this.joined = new Uint8Array(n);
  }

  // ── Who plays ──
  addPlayer(p: { id: string; name: string; color: string }) {
    if (this.humans.some(h => h.id === p.id)) return;
    this.humans.push({ id: p.id, name: p.name, color: p.color, ready: false });
    if (this.phase !== "countdown" && this.phase !== "playing") return;
    // Somebody who comes in later takes over the biggest computer nation; with none left, a new general lands on the map.
    const free = this.nations.map((n, i) => ({ n, i })).filter(k => k.n.cpu).sort((a, b) => b.n.lands - a.n.lands || b.n.soldiers - a.n.soldiers)[0];
    if (free) { const twin = this.nations.find(n => n !== free.n && n.color === p.color); if (twin) twin.color = free.n.color; Object.assign(free.n, { id: p.id, name: p.name, color: p.color, cpu: false, a: 0, m: 0 }); this.say(free.n, "You took over a computer's army. Find your flag on the TV."); }
    else if (this.nations.length < MAX) { const n = this.make(p.id, p.name, p.color, false); this.nations.push(n); this.comeBack(n, this.nations.length - 1); }
  }
  removePlayer(id: string) {
    this.humans = this.humans.filter(h => h.id !== id); const n = this.nation(id); if (n) { n.cpu = true; n.id = `cpu-${this.ids++}`; n.goal = -1; }
    if (!this.humans.length && this.phase !== "lobby") this.toLobby();
  }
  nation(id: string) { return this.nations.find(n => n.id === id); }
  setCpus(n: number) { if (this.phase === "lobby") this.cpus = Math.max(0, Math.min(MAX - 1, n)); }
  setLength(n: number) { if (this.phase === "lobby") this.length = (n + LENGTHS.length) % LENGTHS.length; }
  /** How many computer nations there will really be: always at least two nations, never more than eight. */
  get cpuCount() { return Math.max(this.humans.length < 2 ? 2 - this.humans.length : 0, Math.min(this.cpus, MAX - this.humans.length)); }
  /** How many lands win the match at once. */
  get need() { return Math.ceil(this.world.lands.length * RULE); }

  toLobby() { this.phase = "lobby"; this.nations = []; this.clear(); for (const h of this.humans) h.ready = false; }
  private clear() { this.owner.fill(-1); this.guards.fill(0); this.by.fill(-1); this.take.fill(0); this.worn.fill(0); this.kind.fill(0); this.joined.fill(0); this.taker = this.took = -1; this.king = -1; this.recruits = []; this.squads = []; this.drops = []; this.nextDrop = DROP_FIRST; this.news = []; this.winner = -1; this.how = ""; this.warned = false; }
  private make(id: string, name: string, color: string, cpu: boolean): Nation {
    return { id, name, color, cpu, x: 0, y: 0, a: 0, m: 0, face: -Math.PI / 2, soldiers: START, home: -1, lands: 0, down: 0, safe: 0, hot: 0, fx: 0, fy: 0, back: 0, told: 0, wins: 0, losses: 0, coming: 0, fast: 0, cannon: false, farms: 0, port: false, say: "", sayId: 0, said: -1, alarm: 0, hurt: 0, busy: false, think: this.rnd(), goal: -1, sent: -1, still: 0, wall: false, run: 0, dir: 0, impact: 0, cut: 0, snip: 0, lined: 0 };
  }

  /** A new match: everybody gets a land far from the others, his capital, and stands in it with his army. */
  start() {
    if (!this.humans.length) return;
    this.clear(); const names = [...CPU_NAMES].sort(() => this.rnd() - 0.5);
    this.nations = this.humans.slice(0, MAX).map(h => this.make(h.id, h.name, h.color, false));
    // A computer nation gets the colour that looks least like the ones already on the map, so that no two armies are mixed up.
    for (let i = this.cpuCount; i > 0; i--) {
      const taken = this.nations.map(n => n.color), free = PALETTE.filter(c => !taken.some(t => t.toLowerCase() === c.toLowerCase()));
      const color = free.sort((a, b) => Math.min(...taken.map(t => unlike(b, t))) - Math.min(...taken.map(t => unlike(a, t))))[0] ?? "#8A8F98";
      this.nations.push(this.make(`cpu-${this.ids++}`, names.pop()!, color, true));
    }
    // The first home by chance, every next one as far from the others as it can be.
    const L = this.world.lands, homes: number[] = [];
    for (let k = 0; k < this.nations.length; k++) {
      let best = 0, most = -1;
      L.forEach((l, j) => { if (homes.includes(j)) return; const far = homes.length ? Math.min(...homes.map(h => Math.hypot(L[h].x - l.x, L[h].y - l.y))) : 10; const score = far + this.rnd() * (homes.length ? 3 : 100); if (score > most) { most = score; best = j; } });
      homes.push(best);
    }
    homes.sort(() => this.rnd() - 0.5);
    this.nations.forEach((n, i) => { n.home = homes[i]; this.owner[n.home] = i; this.guards[n.home] = CROWN; n.x = L[n.home].x; n.y = L[n.home].y; n.face = Math.atan2(this.world.h / 2 - n.y, this.world.w / 2 - n.x); this.grow[n.home] = GROW; });
    // The special lands: forts, farms and ports in turn, each as far from the others as it can be. A port lies at the sea.
    const coast = new Uint8Array(L.length), special: number[] = []; for (const l of this.world.lines) { if (l.a >= 0 && l.b === SEA) coast[l.a] = 1; if (l.b >= 0 && l.a === SEA) coast[l.b] = 1; }
    for (let k = 0; k < Math.round(L.length / SPECIAL); k++) {
      const what = k % 3 + 1; let best = -1, most = -1;
      L.forEach((l, j) => { if (homes.includes(j) || special.includes(j) || (what === PORT && !coast[j])) return; const score = Math.min(10, ...special.map(q => Math.hypot(L[q].x - l.x, L[q].y - l.y))) + this.rnd() * 6; if (score > most) { most = score; best = j; } });
      if (best >= 0) { special.push(best); this.kind[best] = what; }
    }
    for (const h of this.humans) h.ready = false;
    this.count(); this.phase = "countdown"; this.timer = COUNTDOWN; this.clock = LENGTHS[this.length] * 60; this.happened.push({ n: "count" });
  }

  // ── What the phones send ──
  input(id: string, order: DotsInput) {
    const h = this.humans.find(p => p.id === id); if (!h) return; const n = this.nation(id);
    if (order.kind === "ready") {
      if (this.phase === "lobby") { h.ready = !h.ready; if (this.humans.every(p => p.ready)) this.start(); }
      else if (this.phase === "matchover" && this.timer <= 0) this.start();
      return;
    }
    if (order.kind === "lobby") { if (order.what === "cpus") this.setCpus(this.cpus + order.dir); else this.setLength(this.length + order.dir); return; }
    if (!n) return;
    if (order.kind === "move") { if (order.a === null) n.m = 0; else { n.a = order.a; n.m = Math.max(0, Math.min(1, order.m)); } return; }
    if (this.phase !== "playing") return;
    if (order.kind === "guard") this.leaveGuards(this.nations.indexOf(n)); else if (order.kind === "send") this.send(this.nations.indexOf(n));
  }
  private say(n: Nation, text: string) { n.say = text; n.sayId++; n.said = this.clock; }
  private tell(text: string, color: string) { this.news.unshift({ text, color, left: 5 }); this.news.length = Math.min(this.news.length, 3); }

  /** Some of the army stays behind. Whoever wants this land has to beat the guards first. */
  leaveGuards(i: number) {
    const n = this.nations[i]; if (!n || n.down > 0) return false;
    const land = this.world.at(n.x, n.y);
    if (land < 0 || this.owner[land] !== i) { this.say(n, "Guards only stay in a land of your own."); this.happened.push({ n: "no", who: i }); return false; }
    const k = Math.min(GUARDS, n.soldiers - KEEP, GUARDS_MOST - this.guards[land]);
    if (k <= 0) { this.say(n, n.soldiers - KEEP <= 0 ? "Your army is too small to leave guards." : `${this.world.lands[land].name} has all the guards it can hold.`); this.happened.push({ n: "no", who: i }); return false; }
    n.soldiers -= k; this.guards[land] += k; this.say(n, `${k} guards stay in ${this.world.lands[land].name}.`); this.happened.push({ n: "guard", who: i, land }); return true;
  }

  /** Half of the army marches straight ahead on its own. */
  send(i: number) {
    const n = this.nations[i]; if (!n || n.down > 0) return false;
    const no = n.soldiers < SPLIT ? `You need ${SPLIT} soldiers to send half of them ahead.` : this.squads.filter(s => s.n === i).length >= SQUADS ? "Your other armies are still on the march." : "";
    if (no) { this.say(n, no); this.happened.push({ n: "no", who: i }); return false; }
    const k = Math.floor(n.soldiers / 2), a = n.m > 0.1 ? n.a : n.face, d = reach(k) + 0.6, W = this.world; n.soldiers -= k;
    this.squads.push({ id: this.ids++, n: i, a, face: a, x: Math.max(0.5, Math.min(W.w - 0.5, n.x + Math.cos(a) * d)), y: Math.max(0.5, Math.min(W.h - 0.5, n.y + Math.sin(a) * d)), soldiers: k, hot: 0, fx: 0, fy: 0, back: 0, told: 0, hurt: 0, busy: false, land: -1, left: MARCH });
    this.say(n, `${k} soldiers march ahead on their own.`); this.happened.push({ n: "send", who: i, x: n.x, y: n.y }); return true;
  }
  /** Whose capital this land is, or -1. */
  capital(l: number) { return this.nations.findIndex((n, i) => n.home === l && this.owner[l] === i); }

  // ── Time ──
  step(dt: number) {
    for (const k of this.news) k.left -= dt; this.news = this.news.filter(k => k.left > 0);
    if (this.phase === "matchover") { this.timer = Math.max(0, this.timer - dt); return; }
    if (this.phase === "countdown") { const before = Math.ceil(this.timer); this.timer -= dt; if (this.timer <= 0) { this.phase = "playing"; this.happened.push({ n: "start" }); } else if (Math.ceil(this.timer) < before) this.happened.push({ n: "count" }); return; }
    if (this.phase !== "playing") return;
    this.clock -= dt; if (this.clock <= 30 && !this.warned) { this.warned = true; this.happened.push({ n: "hurry" }); }
    const N = this.nations, W = this.world;
    N.forEach((n, i) => {
      n.busy = false; n.hot = Math.max(0, n.hot - dt); n.safe = Math.max(0, n.safe - dt); n.back = Math.max(0, n.back - dt); n.told = Math.max(0, n.told - dt); n.fast = Math.max(0, n.fast - dt); n.alarm = Math.max(0, n.alarm - dt);
      n.impact = Math.max(0, n.impact - dt); n.snip = Math.max(0, n.snip - dt); n.lined = Math.max(0, n.lined - dt);
      if (n.down > 0) { n.down -= dt; if (n.down <= 0) this.comeBack(n, i); return; }
      if (n.cpu) this.think(n, i, dt);
      const here = W.at(n.x, n.y);
      // Standing still, where there is nothing to take, the army closes into a shield wall. Not once the fight has begun: whoever is caught is caught.
      if (n.m > 0.1) { n.still = 0; n.wall = false; }
      else { if (n.hot <= 0) n.still += dt; if (!n.wall && n.still >= WALL && (here < 0 || this.owner[here] === i)) { n.wall = true; this.happened.push({ n: "wall", who: i, x: n.x, y: n.y }); } }
      // Straight ahead for a while and the army charges: faster, and its first blows count double.
      if (n.m > 0.7 && n.hot <= 0 && Math.abs(Math.atan2(Math.sin(n.a - n.dir), Math.cos(n.a - n.dir))) < CHARGE_BEND) { const was = n.run; n.run += dt; if (was < CHARGE_AFTER && n.run >= CHARGE_AFTER) this.happened.push({ n: "rush", who: i, x: n.x, y: n.y }); }
      else { n.run = 0; n.dir = n.a; }
      const rush = 1 + (CHARGE_PACE - 1) * Math.max(0, Math.min(1, (n.run - CHARGE_AFTER + CHARGE_RAMP) / CHARGE_RAMP));
      if (!n.wall) this.turn(n, n.m > 0.1 ? n.a : n.face, dt);
      const v = pace(n.soldiers) * (here === SEA && !n.port ? SAIL : 1) * (n.cpu ? CPU_PACE : 1) * (n.fast > 0 ? Math.max(HORSES, rush) : rush) * n.m * dt;
      n.x = Math.max(0.5, Math.min(W.w - 0.5, n.x + Math.cos(n.a) * v)); n.y = Math.max(0.5, Math.min(W.h - 0.5, n.y + Math.sin(n.a) * v));
    });
    this.march(dt); const U = this.units(); this.fight(dt, U); this.lands(dt, U); this.squads = this.squads.filter(s => s.soldiers > 0); this.grown(dt, U); this.fall(dt); this.count(); this.reign(); this.judge();
  }
  /** Every army on the map: the generals who are not beaten, and the parts they sent ahead. */
  private units() { const U: Unit[] = []; this.nations.forEach((n, i) => { if (n.down <= 0) U.push({ b: n, i, g: n }); }); for (const s of this.squads) if (s.soldiers > 0) U.push({ b: s, i: s.n, g: null }); return U; }
  /** An army turns to where it walks. Once it fights it turns to its enemy, and slowly. */
  private turn(b: Body, want: number, dt: number) {
    const to = b.hot > 0 ? Math.atan2(b.fy - b.y, b.fx - b.x) : want, most = (b.hot > 0 ? TURN_FIGHT : TURN) * dt, d = Math.atan2(Math.sin(to - b.face), Math.cos(to - b.face));
    b.face = Math.atan2(Math.sin(b.face + Math.max(-most, Math.min(most, d))), Math.cos(b.face + Math.max(-most, Math.min(most, d))));
  }
  /** The parts that were sent ahead march straight on. In a land that is not theirs they stop where it is nearest to its middle, until it is taken. */
  private march(dt: number) {
    const W = this.world, L = W.lands;
    for (const s of this.squads) {
      s.busy = false; s.hot = Math.max(0, s.hot - dt); s.back = Math.max(0, s.back - dt); s.told = Math.max(0, s.told - dt);
      const here = W.at(s.x, s.y); if (s.land >= 0 && this.owner[s.land] === s.n) s.land = -1; if (s.land < 0 && here >= 0 && this.owner[here] !== s.n) s.land = here;
      this.turn(s, s.a, dt); if (s.hot > 0) continue;
      const v = pace(s.soldiers) * (here === SEA && !this.nations[s.n].port ? SAIL : 1) * dt, x = s.x + Math.cos(s.a) * v, y = s.y + Math.sin(s.a) * v, edge = x < 0.5 || y < 0.5 || x > W.w - 0.5 || y > W.h - 0.5;
      if (s.land >= 0) { const l = L[s.land]; if (edge || (l.x - s.x) * Math.cos(s.a) + (l.y - s.y) * Math.sin(s.a) <= 0 || W.at(x, y) !== s.land) continue; }
      else { s.left -= dt; if (s.left <= 0 || edge) { this.rejoin(s, s.soldiers); continue; } }
      s.x = x; s.y = y;
    }
  }
  /** Soldiers of a part run back to their general. */
  private rejoin(s: Squad, k: number) {
    const n = this.nations[s.n]; k = Math.min(k, s.soldiers); s.soldiers -= k; n.coming += k;
    for (let j = 0; j < k; j++) this.recruits.push({ n: s.n, x: s.x + (this.rnd() - 0.5) * 1.6, y: s.y + (this.rnd() - 0.5) * 1.6 });
  }

  /** Armies that touch fight: one soldier for one soldier, so the bigger army is left standing, unless one is caught from behind. */
  private fight(dt: number, U: Unit[]) {
    const foe: number[] = U.map(() => -1), near: number[] = U.map(() => 1e9);
    for (let p = 0; p < U.length; p++) for (let q = p + 1; q < U.length; q++) {
      const A = U[p], B = U[q], a = A.b, b = B.b; if (A.i === B.i || (A.g && A.g.safe > 0) || (B.g && B.g.safe > 0)) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y); if (d > reach(a.soldiers) + reach(b.soldiers)) continue;
      if (a.hot <= 0 || b.hot <= 0) this.happened.push({ n: "fight", who: A.i, by: B.i, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      // A charge hits: its blows count double for a moment, unless it runs into a shield wall.
      for (const [X, Y] of [[A, B], [B, A]]) {
        const c = X.g; if (!c || c.run < CHARGE_AFTER) continue; c.run = 0; const hit = this.nations[Y.i], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
        if (Y.g?.wall) { this.happened.push({ n: "block", who: Y.i, by: X.i, x, y }); this.say(c, `${hit.name}'s shield wall stopped your charge.`); this.say(hit, `Your shield wall stopped ${c.name}'s charge.`); }
        else { c.impact = CHARGE_LAST; this.happened.push({ n: "charge", who: X.i, by: Y.i, x, y }); this.say(c, "Charge! Your blows count double for a moment."); this.say(hit, `${c.name} charged into ${Y.g ? "you" : "the soldiers you sent ahead"}.`); }
      }
      this.blow(A, B, dt); this.blow(B, A, dt); a.busy = b.busy = true; a.hot = b.hot = 0.5;
      if (d < near[p]) { near[p] = d; foe[p] = q; a.fx = b.x; a.fy = b.y; } if (d < near[q]) { near[q] = d; foe[q] = p; b.fx = a.x; b.fy = a.y; }
    }
    U.forEach((u, p) => { if (foe[p] >= 0) this.bleed(u, U[foe[p]].i); else if (!u.b.busy && u.b.hot <= 0) u.b.hurt = 0; });
  }
  /** What one army does to another in this moment: one for one, double from behind (a shield wall has no behind), double for a moment after a charge, and a cannon's volley once. */
  private blow(from: Unit, to: Unit, dt: number) {
    const a = from.b, b = to.b, behind = !to.g?.wall && Math.cos(b.face - Math.atan2(a.y - b.y, a.x - b.x)) < BEHIND;
    b.hurt += FIGHT * dt * ((behind ? FLANK : 1) + (from.g && from.g.impact > 0 ? CHARGE_HITS - 1 : 0));
    if (behind) {
      if (b.told <= 0) {
        b.told = 4; const hit = this.nations[to.i], by = this.nations[from.i]; this.happened.push({ n: "behind", who: from.i, by: to.i, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        this.say(by, `You hit ${hit.name} from behind: double!`); this.say(hit, `${by.name} hit you from behind. Turn to face them.`);
      }
      b.back = 0.4;
    }
    if (from.g?.cannon) { from.g.cannon = false; b.hurt += CANNON; this.happened.push({ n: "cannon", who: from.i, by: to.i, x: b.x, y: b.y }); }
  }
  private bleed(u: Unit, by: number) {
    const b = u.b, n = this.nations[u.i], i = u.i, w = this.nations[by]; while (b.hurt >= 1 && b.soldiers > 0) { b.hurt--; b.soldiers--; }
    if (b.soldiers > 0 || u.gone) return;
    if (!u.g) { u.gone = true; this.happened.push({ n: "lost", who: i, by, x: b.x, y: b.y }); this.say(n, w ? `${w.name} beat the soldiers you sent ahead.` : "The soldiers you sent ahead are gone."); return; }
    if (n.down > 0) return;
    n.down = BACK; n.hurt = 0; n.m = n.cpu ? 0 : n.m; n.losses++; n.goal = -1; n.fast = 0; n.cannon = false; n.hot = 0; n.back = 0; n.wall = false; n.still = 0; n.run = 0; n.impact = 0; if (w) w.wins++;
    for (let l = 0; l < this.by.length; l++) if (this.by[l] === i && !this.squads.some(s => s.n === i && s.soldiers > 0 && s.land === l)) { this.by[l] = -1; this.take[l] = 0; }
    this.happened.push({ n: "beaten", who: i, by, x: n.x, y: n.y }); this.say(n, w ? `${w.name} beat your army. You are back in ${BACK} seconds.` : `Your army is gone. You are back in ${BACK} seconds.`);
    if (!w) return;
    if (i !== this.king) { this.tell(`${w.name} beat ${n.name}'s army`, w.color); if (!w.cpu) this.say(w, `You beat ${n.name}'s army!`); return; }
    // He wore the crown: the winner gets new soldiers, who run to him from where it happened.
    const k = Math.max(0, Math.min(BOUNTY, ROOM_MOST - w.soldiers - w.coming)); w.coming += k;
    for (let j = 0; j < k; j++) this.recruits.push({ n: by, x: n.x + (this.rnd() - 0.5) * 2.4, y: n.y + (this.rnd() - 0.5) * 2.4 });
    this.happened.push({ n: "bounty", who: by, by: i, x: n.x, y: n.y }); this.tell(`${w.name} beat ${n.name}, who wears the crown: +${BOUNTY} soldiers`, w.color); this.say(w, `You beat the crown! ${BOUNTY} soldiers join you.`);
  }
  /** A beaten general starts again: at home, or in another land of his, or where there is room. Nobody is ever out. */
  private comeBack(n: Nation, i: number) {
    const L = this.world.lands, others = this.nations.filter(o => o !== n && o.down <= 0);
    const far = (l: number) => others.length ? Math.min(...others.map(o => Math.hypot(o.x - L[l].x, o.y - L[l].y))) : 99;
    const pick = (ok: (l: number) => boolean) => { let best = -1, most = -1; L.forEach((_, l) => { if (ok(l) && far(l) > most) { most = far(l); best = l; } }); return best; };
    let at = n.home >= 0 && this.owner[n.home] === i ? n.home : pick(l => this.owner[l] === i);
    if (at < 0) at = pick(l => this.owner[l] < 0); if (at < 0) at = pick(() => true);
    n.x = L[at].x; n.y = L[at].y; n.down = 0; n.safe = SAFE; n.hurt = 0; n.hot = 0; n.wall = false; n.still = 0; n.run = 0; n.soldiers = Math.min(FRESH_MOST, FRESH + FRESH_PER_LAND * n.lands); n.goal = -1;
    this.happened.push({ n: "back", who: i, x: n.x, y: n.y }); this.say(n, `You are back in ${L[at].name} with ${n.soldiers} soldiers.`);
  }

  /** Standing in a land takes it: guards first, then the land itself. Its owner standing in it stops that. */
  private lands(dt: number, U: Unit[]) {
    const N = this.nations, W = this.world, L = W.lands, claim: (Unit | undefined)[] = [], held = new Uint8Array(L.length);
    for (const u of U) {
      if (u.b.soldiers <= 0 || (u.g && u.g.down > 0)) continue; const l = W.at(u.b.x, u.b.y); if (l < 0) continue;
      if (this.owner[l] === u.i) { held[l] = 1; continue; }
      if (!(u.g && u.g.safe > 0) && (!claim[l] || claim[l]!.b.soldiers < u.b.soldiers)) claim[l] = u;
    }
    for (let l = 0; l < L.length; l++) {
      const u = claim[l], o = this.owner[l];
      if (!u) { if (this.take[l] > 0) { this.take[l] -= dt * 0.7; if (this.take[l] <= 0) { this.take[l] = 0; this.by[l] = -1; } } continue; }
      const i = u.i, b = u.b, n = N[i], crown = o >= 0 && N[o].home === l;
      if (this.by[l] !== i) {
        this.by[l] = i; this.take[l] = 0;
        if (crown && N[o].alarm <= 0) { N[o].alarm = 8; this.say(N[o], `${n.name} is attacking your capital, ${L[l].name}!`); this.tell(`${n.name} attacks ${N[o].name}'s capital`, n.color); this.happened.push({ n: "alarm", who: o, by: i, land: l, x: L[l].x, y: L[l].y }); }
      }
      if (this.guards[l] > 0) {
        // The guards and the army wear each other down, one for one.
        if (u.g?.cannon) { u.g.cannon = false; this.worn[l] += CANNON; this.happened.push({ n: "cannon", who: i, by: o, x: L[l].x, y: L[l].y - CAMP }); }
        this.worn[l] += FIGHT * dt / (this.kind[l] === FORT ? FORT_HOLDS : 1); b.hurt += FIGHT * dt; if (b.hot <= 0) { this.happened.push({ n: "fight", who: i, by: o, x: L[l].x, y: L[l].y }); b.fx = L[l].x; b.fy = L[l].y - CAMP; } b.hot = 0.5; b.busy = true;
        while (this.worn[l] >= 1 && this.guards[l] > 0) { this.worn[l]--; this.guards[l]--; }
        this.bleed(u, o); if (this.guards[l] <= 0) this.worn[l] = 0;
        continue;
      }
      if (held[l] || b.busy || b.soldiers <= 0) continue;
      const size = Math.max(0.7, Math.min(1.6, Math.sqrt(L[l].size) / 7)), force = Math.max(0.4, Math.min(2, b.soldiers / START));
      this.take[l] += dt * force / (TAKE * size * (o >= 0 ? OWNED : 1) * (crown ? CROWN_SLOW : 1));
      if (this.take[l] < 1) continue;
      const stay = Math.max(0, Math.min(HOLD, b.soldiers - 1)); b.soldiers -= stay; this.guards[l] = stay;
      this.owner[l] = i; this.take[l] = 0; this.by[l] = -1; this.grow[l] = GROW * 0.6; this.taker = i; this.took = l; this.happened.push({ n: "take", who: i, by: o, land: l, x: L[l].x, y: L[l].y });
      // A general without a capital makes the first land he takes his capital.
      if (n.home < 0 || this.owner[n.home] !== i) n.home = l;
      const what = this.kind[l]; if (what) { this.say(n, `${L[l].name} is a ${KINDS[what]}: ${what === FORT ? "guards here count double." : what === FARM ? "it sends you soldiers twice as fast." : "your armies sail at full speed now."}`); this.tell(`${n.name} took the ${KINDS[what]} in ${L[l].name}`, n.color); }
      if (o >= 0) { this.say(N[o], `${n.name} took ${L[l].name} from you.`); if (crown) this.crown(i, o, l); }
      // A part with only a handful left stays where it is, as guards.
      if (!u.g && b.soldiers < HOLD) { this.guards[l] = Math.min(GUARDS_MOST, this.guards[l] + b.soldiers); b.soldiers = 0; }
      if (u.g && n.cpu && n.soldiers > START * (what === FORT ? 1.4 : 2.2) && (what === FORT || this.rnd() < 0.3)) this.leaveGuards(i);
    }
  }
  /** A capital falls: half of that nation's lands go over to whoever took it, the nearest first. What is left gets a new capital. */
  private crown(i: number, o: number, l: number) {
    const N = this.nations, L = this.world.lands, n = N[i], loser = N[o], rest: number[] = [], far = (k: number) => Math.hypot(L[k].x - L[l].x, L[k].y - L[l].y);
    for (let k = 0; k < L.length; k++) if (this.owner[k] === o) rest.push(k);
    rest.sort((a, b) => far(a) - far(b)); const turned = rest.splice(0, Math.max(0, Math.round((rest.length + 1) / 2) - 1));
    for (const k of turned) { this.owner[k] = i; this.by[k] = -1; this.take[k] = 0; this.happened.push({ n: "take", who: i, by: o, land: k, x: L[k].x, y: L[k].y }); }
    // The new capital: where most of what is left hangs together, and of those lands the one with the most guards.
    const hangs = (s: number) => { const seen = [s]; for (let q = 0; q < seen.length; q++) for (const k of L[seen[q]].link) if (rest.includes(k) && !seen.includes(k)) seen.push(k); return seen.length; }, group = rest.map(hangs);
    loser.home = rest.length ? rest[rest.reduce((a, _, b) => group[b] > group[a] || (group[b] === group[a] && this.guards[rest[b]] > this.guards[rest[a]]) ? b : a, 0)] : -1;
    if (loser.home >= 0) this.guards[loser.home] = Math.max(this.guards[loser.home], CROWN);
    this.happened.push({ n: "crown", who: i, by: o, land: l, x: L[l].x, y: L[l].y });
    this.tell(`${n.name} took ${loser.name}'s capital${turned.length ? ` and ${turned.length} more of their lands` : ""}`, n.color);
    this.say(n, `You took ${loser.name}'s capital!${turned.length ? ` ${turned.length} more of their lands are yours.` : ""}`);
    this.say(loser, `${n.name} took your capital${turned.length ? ` and ${turned.length} more of your lands` : ""}.${loser.home >= 0 ? ` Your new capital is ${L[loser.home].name}.` : ""}`);
  }

  /** Every land that hangs together with its owner's capital sends him new soldiers, who run to wherever the general is. An enemy army that stands in their way catches them. */
  private grown(dt: number, U: Unit[]) {
    const N = this.nations, L = this.world.lands, out = N.map(() => 0); for (const s of this.squads) out[s.n] += s.soldiers;
    for (let l = 0; l < L.length; l++) {
      const o = this.owner[l]; if (o < 0 || !this.joined[l]) continue; this.grow[l] -= dt; if (this.grow[l] > 0) continue; this.grow[l] += GROW / (this.kind[l] === FARM ? FARM_FEEDS : 1);
      const n = N[o]; if (n.soldiers + n.coming + out[o] >= Math.min(ROOM_MOST, ROOM + ROOM_PER_LAND * (n.lands + n.farms * (FARM_FEEDS - 1)))) continue;
      n.coming++; this.recruits.push({ n: o, x: L[l].x, y: L[l].y });
    }
    // An army that is busy fighting catches nobody, and neither does a general who is just back.
    const nets = U.filter(u => u.b.soldiers > 0 && u.b.hot <= 0 && !(u.g && (u.g.safe > 0 || u.g.down > 0))).map(u => ({ u, r: reach(u.b.soldiers) ** 2 }));
    let kept = 0;
    for (const r of this.recruits) {
      const n = N[r.n]; if (!n) continue;
      const net = nets.find(k => k.u.i !== r.n && (k.u.b.x - r.x) ** 2 + (k.u.b.y - r.y) ** 2 < k.r);
      if (net) { n.coming--; this.snipped(net.u.i, r); continue; }
      if (n.down <= 0) { const dx = n.x - r.x, dy = n.y - r.y, d = Math.hypot(dx, dy), go = RUN * dt; if (d <= Math.max(go, reach(n.soldiers) * 0.6)) { n.soldiers++; n.coming--; continue; } r.x += dx / d * go; r.y += dy / d * go; }
      this.recruits[kept++] = r;
    }
    this.recruits.length = kept;
  }
  /** A new soldier ran into an enemy army and is lost. It is shown and said now and then, not for every soldier. */
  private snipped(by: number, r: Recruit) {
    const c = this.nations[by], v = this.nations[r.n];
    if (c.snip <= 0) { c.snip = 1.2; this.happened.push({ n: "cut", who: by, by: r.n, x: r.x, y: r.y }); }
    if (v.lined > 0) return; v.lined = 8;
    if (v.said !== this.clock) this.say(v, `${c.name} stands in your line: your new soldiers are lost.`); if (c.said !== this.clock) this.say(c, `You cut ${v.name}'s line: their new soldiers are lost.`);
    if (!c.cpu || !v.cpu) this.tell(`${c.name} cut ${v.name}'s line of new soldiers`, c.color);
  }
  /** Which of this nation's lands would hang apart from its capital without this one: how many. */
  private severs(o: number, without: number) {
    const N = this.nations, L = this.world.lands, home = N[o].home; if (home < 0 || home === without || this.owner[home] !== o) return 0;
    const seen = [home]; for (let q = 0; q < seen.length; q++) for (const k of L[seen[q]].link) if (k !== without && this.owner[k] === o && !seen.includes(k)) seen.push(k);
    let n = 0; for (let l = 0; l < L.length; l++) if (l !== without && this.owner[l] === o && this.joined[l] && !seen.includes(l)) n++; return n;
  }
  /** Now and then something lands on the map, far from everybody. Whoever's general gets there first has it. */
  private fall(dt: number) {
    const N = this.nations, L = this.world.lands, up = N.filter(n => n.down <= 0);
    this.nextDrop -= dt;
    if (this.nextDrop <= 0) {
      this.nextDrop = DROP_EVERY;
      if (this.drops.length < DROPS) {
        let land = 0, most = -1;
        L.forEach((p, l) => { if (this.drops.some(d => d.land === l)) return; const far = Math.min(12, ...up.map(n => Math.hypot(n.x - p.x, n.y - p.y))), score = far + this.rnd() * 8; if (score > most) { most = score; land = l; } });
        const t = this.rnd() * 6.2832, r = L[land].r * 0.5, roll = this.rnd(), kind = roll < 0.45 ? "soldiers" : roll < 0.75 ? "horses" : "cannon", x = L[land].x + Math.cos(t) * r, y = L[land].y + Math.sin(t) * r;
        this.drops.push({ id: this.ids++, kind, land, x, y, left: DROP_STAYS }); this.happened.push({ n: "drop", land, x, y, kind });
        this.tell(`${kind === "soldiers" ? `${GIFT} soldiers` : kind === "horses" ? "Horses" : "A cannon"} landed in ${L[land].name}`, "");
      }
    }
    this.drops = this.drops.filter(d => {
      d.left -= dt; if (d.left <= 0) return false;
      let who = -1, least = PICK; N.forEach((n, i) => { if (n.down > 0) return; const far = Math.hypot(n.x - d.x, n.y - d.y) - reach(n.soldiers) * 0.5; if (far < least) { least = far; who = i; } });
      if (who < 0) return true; const n = N[who];
      if (d.kind === "soldiers") { const k = Math.max(0, Math.min(GIFT, ROOM_MOST - n.soldiers)); n.soldiers += k; this.say(n, `${k} new soldiers join you.`); this.tell(`${n.name} got the ${GIFT} soldiers`, n.color); }
      else if (d.kind === "horses") { n.fast = HORSES_LAST; this.say(n, `Horses! Your army is fast for ${HORSES_LAST} seconds.`); this.tell(`${n.name} got the horses`, n.color); }
      else { n.cannon = true; this.say(n, "A cannon! Your next fight starts with a volley."); this.tell(`${n.name} got the cannon`, n.color); }
      this.happened.push({ n: "pick", who, x: d.x, y: d.y, kind: d.kind }); return false;
    });
  }
  private count() {
    const N = this.nations, L = this.world.lands; for (const n of N) { n.lands = n.farms = 0; n.port = false; } this.owner.forEach((o, l) => { if (o < 0) return; N[o].lands++; if (this.kind[l] === FARM) N[o].farms++; else if (this.kind[l] === PORT) N[o].port = true; });
    // Which lands hang together with their capital, through their owner's own lands and the short ways across the sea.
    this.joined.fill(0);
    N.forEach((n, i) => { if (n.home < 0 || this.owner[n.home] !== i) return; const todo = [n.home]; this.joined[n.home] = 1; while (todo.length) for (const k of L[todo.pop()!].link) if (this.owner[k] === i && !this.joined[k]) { this.joined[k] = 1; todo.push(k); } });
    N.forEach((n, i) => {
      const before = n.cut; n.cut = 0; this.owner.forEach((o, l) => { if (o === i && !this.joined[l]) n.cut++; });
      // What he was told about a capital in this very moment is worth more than this.
      const loud = n.said === this.clock && /capital/.test(n.say);
      if (n.cut < before && n.cut === 0 && n.lands > 0 && n.said !== this.clock) this.say(n, "All your lands are joined to your capital again.");
      if (n.cut <= before || loud) return; const k = n.cut - before, t = this.taker, by = N[t];
      if (t === i) { if (this.took >= 0 && n.said !== this.clock) this.say(n, `${L[this.took].name} is not joined to your capital: it sends no soldiers.`); return; }
      this.say(n, `${by ? `${by.name} cut ${k} of your lands off` : `${k} of your lands are cut off`} from your capital: ${k === 1 ? "it sends" : "they send"} no soldiers.`);
      if (!by) return; this.happened.push({ n: "cutoff", who: t, by: i, land: this.took, x: L[this.took].x, y: L[this.took].y });
      this.tell(`${by.name} cut off ${k} of ${n.name}'s lands`, by.color); if (!(by.said === this.clock && /capital/.test(by.say))) this.say(by, `You cut off ${k} of ${n.name}'s lands: ${k === 1 ? "it sends" : "they send"} no soldiers now.`);
    });
    this.taker = this.took = -1;
  }
  /** The crown goes to whoever has more lands than everybody else. He keeps it while nobody has more than he has. */
  private reign() {
    const N = this.nations; let most = 0, who = -1, alone = false; N.forEach((n, i) => { if (n.lands > most) { most = n.lands; who = i; alone = true; } else if (n.lands === most) alone = false; });
    if (this.king >= 0 && most > 0 && N[this.king] && N[this.king].lands === most) return;
    const next = alone && most >= KING_FROM ? who : -1; if (next === this.king) return; this.king = next; if (next < 0) return;
    const n = N[next]; this.happened.push({ n: "king", who: next, x: n.x, y: n.y }); this.tell(`${n.name} wears the crown: beat them for ${BOUNTY} soldiers`, n.color);
    // What he was told in this very moment (that he took a capital, say) is worth more than this; the crown is on the TV and on his phone anyway.
    if (n.said !== this.clock) this.say(n, `You wear the crown. Whoever beats your army gets ${BOUNTY} soldiers.`);
  }
  private judge() {
    const top = this.ranking()[0]; if (!top) return;
    if (top.lands >= this.need) this.end(top, `${top.name} holds ${top.lands} of the ${this.world.lands.length} lands.`);
    else if (this.clock <= 0) this.end(top, `Time is up. ${top.name} holds the most lands: ${top.lands}.`);
  }
  private end(n: Nation, how: string) { this.phase = "matchover"; this.timer = 5; this.clock = 0; this.winner = this.nations.indexOf(n); this.how = how; for (const k of this.nations) k.m = 0; this.happened.push({ n: "win", who: this.winner }); }
  /** The most lands first; with as many lands, the bigger army with its guards. */
  ranking() { const force = this.nations.map(() => 0); this.owner.forEach((o, l) => { if (o >= 0) force[o] += this.guards[l]; }); for (const s of this.squads) force[s.n] += s.soldiers; return [...this.nations].sort((a, b) => b.lands - a.lands || b.soldiers + force[this.nations.indexOf(b)] - a.soldiers - force[this.nations.indexOf(a)]); }

  // ── The computer nations ──
  private think(n: Nation, i: number, dt: number) {
    n.think -= dt; if (n.think > 0) return; n.think = 0.2 + this.rnd() * 0.3;
    const W = this.world, L = W.lands, head = (x: number, y: number, m = 1) => { n.a = Math.atan2(y - n.y, x - n.x); n.m = m; };
    // A bigger army close by: run. A much smaller general: after him. One of about its own size that comes close: turn to face it.
    let threat: Body | null = null, prey: Body | null = null, rival: Body | null = null, near = 4.5, close = 7, tight = 2.5 + reach(n.soldiers), charged = false;
    for (const u of this.units()) {
      if (u.i === i || (u.g && u.g.safe > 0)) continue; const o = u.b, d = Math.hypot(o.x - n.x, o.y - n.y) - reach(o.soldiers);
      // A general of about its own size who comes straight at it at a run.
      if (u.g && u.g.run > CHARGE_AFTER * 0.4 && d < 16 && o.soldiers > n.soldiers * 0.6 && o.soldiers <= n.soldiers * 1.2 && Math.cos(u.g.a - Math.atan2(n.y - o.y, n.x - o.x)) > 0.93) charged = true;
      // Whoever wears the crown is worth a longer way and a harder fight.
      const king = u.g !== null && u.i === this.king;
      if (o.soldiers > n.soldiers * 1.2 && d < near) { near = d; threat = o; } else if (u.g && o.soldiers < n.soldiers * (king ? 0.9 : 0.7) && d < close + (king ? 4 : 0)) { close = d - (king ? 4 : 0); prey = o; } else if (d < tight) { tight = d; rival = o; }
    }
    if (threat) { const away = Math.atan2(n.y - threat.y, n.x - threat.x), mid = Math.atan2(W.h / 2 - n.y, W.w / 2 - n.x), turn = Math.atan2(Math.sin(mid - away), Math.cos(mid - away)); n.a = away + turn * 0.35; n.m = 1; n.goal = -1; return; }
    const here = W.at(n.x, n.y), busy = here >= 0 && this.by[here] === i && this.take[here] > 0.3, cap = n.home >= 0 && this.owner[n.home] === i ? n.home : -1;
    // Somebody is in its capital: home, at once.
    if (cap >= 0 && here !== cap && this.by[cap] >= 0 && this.by[cap] !== i) { head(L[cap].x, L[cap].y); n.goal = -1; return; }
    // A charge is coming and there is nothing to take here: half of the time it sees it in time, stands, and lets the charge break on its shield wall.
    if (charged && !busy && (here < 0 || this.owner[here] === i) && Math.floor(this.clock / 7 + i) % 2 === 0) { n.m = 0; n.goal = -1; return; }
    // It lets a small army go when it is about to take a land.
    if (prey && !busy) { head(prey.x, prey.y); n.goal = -1; return; }
    if (rival) { head(rival.x, rival.y, busy ? 0.12 : 0.6); return; }
    // At home with soldiers to spare, it makes its capital strong.
    if (here === cap && cap >= 0 && this.guards[cap] < 100 && n.soldiers > START * 2) this.leaveGuards(i);
    // In a fort of its own, too: there the guards count double.
    else if (here >= 0 && this.owner[here] === i && this.kind[here] === FORT && this.guards[here] < 75 && n.soldiers > START * 1.5) this.leaveGuards(i);
    // Something fell close by: get it.
    if (!busy) { let drop: Drop | null = null, least = 12; for (const d of this.drops) { const far = Math.hypot(d.x - n.x, d.y - n.y); if (far < least) { least = far; drop = d; } } if (drop) { head(drop.x, drop.y); return; } }
    const mine = this.squads.some(q => q.n === i); if (!mine) n.sent = -1;
    if (n.goal < 0 || this.owner[n.goal] === i || n.goal === n.sent || this.guards[n.goal] >= n.soldiers - 10 || this.rnd() < 0.05) {
      // The nearest land it can afford. A capital it can take is worth a detour; when somebody is close to winning, his lands first.
      let best = -1, least = 1e9; const top = this.ranking()[0], danger = top !== n && top.lands >= this.need * 0.65 ? this.nations.indexOf(top) : -1;
      for (let l = 0; l < L.length; l++) {
        if (this.owner[l] === i || l === n.sent) continue; const g = this.guards[l], o = this.owner[l]; if (g >= n.soldiers - 10) continue;
        // A land that hangs together with its own is worth more than one far off, which would send nothing; one that joins lands of its own that are cut off, more still; and one that cuts an enemy's lands off.
        const hangs = n.lands === 0 || L[l].link.some(k => this.owner[k] === i && this.joined[k]), mends = hangs && n.cut > 0 && L[l].link.some(k => this.owner[k] === i && !this.joined[k]);
        const cost = Math.hypot(L[l].x - n.x, L[l].y - n.y) + (o >= 0 ? 3 : 0) + g * (this.kind[l] === FORT ? 0.2 : 0.1) + (this.kind[l] ? -3 : 0) + (o === danger ? -8 : 0) + (o >= 0 && this.nations[o].home === l && g + 60 < n.soldiers ? -6 : 0)
          + (hangs ? 0 : 3) + (mends ? -4 : 0) + (o >= 0 ? -2 * Math.min(3, this.severs(o, l)) : 0) + this.rnd() * 3;
        if (cost < least) { least = cost; best = l; }
      }
      n.goal = best;
    }
    // Nothing it can take: it waits at home for new soldiers.
    if (n.goal < 0) { const home = L[cap >= 0 ? cap : Math.max(0, this.owner.indexOf(i))]; if (Math.hypot(home.x - n.x, home.y - n.y) < 1) n.m = 0; else head(home.x, home.y); return; }
    const g = L[n.goal], far = Math.hypot(g.x - n.x, g.y - n.y); if (far < 0.5) n.m = 0; else head(g.x, g.y);
    // With a big army and a weak land far ahead, half goes there on its own and the general looks for another land.
    if (!mine && !busy && far > 4 && n.soldiers >= START * 2.2 && this.guards[n.goal] + 40 < n.soldiers / 2 && Math.cos(n.face - n.a) > 0.9 && this.rnd() < 0.3 && this.send(i)) { n.sent = n.goal; n.goal = -1; }
  }

  // ── What the screens show ──
  share(n: Nation) { return Math.round(n.lands / Math.max(1, this.world.lands.length) * 100); }
  /** For the TV's own words around the map. */
  snapshot() {
    const w = this.nations[this.winner];
    return {
      phase: this.phase, clock: Math.max(0, Math.ceil(this.clock)), timer: Math.ceil(this.timer), cpus: this.cpuCount, minutes: LENGTHS[this.length], map: this.world.map.name, need: this.need, total: this.world.lands.length,
      winner: w ? { name: w.name, color: w.color } : null, how: this.how, news: this.news.map(k => ({ text: k.text, color: k.color })),
      humans: this.humans.map(h => ({ ...h })),
      nations: this.ranking().map(n => ({ id: n.id, name: n.name, color: n.color, cpu: n.cpu, lands: n.lands, share: this.share(n), soldiers: n.soldiers, down: n.down > 0, king: this.nations[this.king] === n })),
    };
  }
  /** For one phone: its own numbers. The map is on the TV only. */
  status(id: string) {
    const h = this.humans.find(p => p.id === id), n = this.nation(id), i = n ? this.nations.indexOf(n) : -1, land = n && n.down <= 0 ? this.world.at(n.x, n.y) : -1;
    return {
      phase: this.phase, clock: Math.max(0, Math.ceil(this.clock)), timer: Math.ceil(this.timer), cpus: this.cpuCount, minutes: LENGTHS[this.length], map: this.world.map.name, need: this.need, ready: !!h?.ready,
      won: i >= 0 && this.winner === i, winner: this.nations[this.winner]?.name ?? "", place: n ? this.ranking().indexOf(n) + 1 : 0, of: this.nations.length,
      me: n ? {
        color: n.color, soldiers: n.soldiers, lands: n.lands, down: n.down > 0 ? Math.ceil(n.down) : 0, say: n.say, sayId: n.sayId, fighting: n.hot > 0,
        where: land >= 0 ? this.world.lands[land].name : n.down > 0 ? "" : "At sea", own: land >= 0 && this.owner[land] === i, guards: land >= 0 ? this.guards[land] : 0,
        taking: land >= 0 && this.by[land] === i ? Math.round(this.take[land] * 100) : 0,
        capital: land >= 0 && n.home === land && this.owner[land] === i, half: n.down <= 0 && n.soldiers >= SPLIT && this.squads.filter(s => s.n === i).length < SQUADS, fast: Math.ceil(n.fast), cannon: n.cannon,
        kind: land >= 0 ? KINDS[this.kind[land]] : "", king: i === this.king, port: n.port,
        wall: n.wall, charge: n.run >= CHARGE_AFTER, off: land >= 0 && this.owner[land] === i && !this.joined[land], cut: n.cut,
      } : null,
    };
  }
}
export type DotsStatus = ReturnType<DotsEngine["status"]> & { playerId?: string; lead?: boolean };
