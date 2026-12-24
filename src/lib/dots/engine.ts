import { GOLD, placeName, SEA, type World } from "./world.ts";

export type Building = "base" | "city" | "mine";
export type Bomb = "rocket" | "atom";
export type DotsInput =
  | { kind: "pick"; at: number } | { kind: "army"; at: number; share: number } | { kind: "build"; what: Building; at: number }
  | { kind: "fire"; what: Bomb; at: number } | { kind: "ready" } | { kind: "lobby"; what: "cpus" | "length"; dir: 1 | -1 };
export type Phase = "lobby" | "pick" | "playing" | "matchover";
export interface Nation {
  id: string; name: string; color: string; cpu: boolean; ready: boolean; start: number;
  troops: number; gold: number; land: number; max: number; income: number; gone: number; best: number;
  say: string; sayFor: number; sayId: number; think: number;
}
/** Soldiers on the move over land; `to` is the nation they push into, or -1 for free land. */
export interface Attack { id: number; from: number; to: number; troops: number; goal: number; go: number; front: number[] }
export interface Ship { id: number; from: number; troops: number; goal: number; land: number; path: number[]; at: number }
export interface Shot { id: number; from: number; what: Bomb; a: number; b: number; t: number; len: number }
export interface House { at: number; what: Building; owner: number; wait: number }
export type Happening = { n: "take" | "base" | "city" | "mine" | "rocket" | "atom" | "boom" | "bigboom" | "stopped" | "ship" | "landing" | "fallen" | "start" | "pick" | "win" | "hurry"; at?: number; who?: number };

export const PALETTE = ["#FF5A5F", "#3B9DFF", "#FFE14D", "#2ED573", "#B66DFF", "#FF9416", "#F1F5F9", "#FF6FD0"];
const CPU_NAMES = ["Dotty", "Pixel", "Speck", "Polka", "Freckle", "Pebble", "Crumb", "Pip"];
export const MAX = 8, PICK_TIME = 25, LENGTHS = [5, 8, 12], RULE = 0.6, APART = 9;
export const PRICE: Record<Building | Bomb, number> = { base: 60, city: 90, mine: 70, rocket: 80, atom: 350 };
export const BASE_REACH = 6, ROCKET_RANGE = 45, SIZE: Record<Bomb, number> = { rocket: 1.9, atom: 5.2 }, BURN = 40;

/** Land owners as text for the phones: a letter for the owner and how many dots in a row it has. "a" is free land, "z" burnt. */
export const packMap = (owner: Int8Array, burnt: Float32Array) => {
  let out = "", last = "", n = 0;
  for (let i = 0; i <= owner.length; i++) { const c = i === owner.length ? "" : burnt[i] > 0 ? "z" : String.fromCharCode(98 + owner[i]); if (c === last) n++; else { if (last) out += last + (n > 1 ? n : ""); last = c; n = 1; } }
  return out;
};
/** The owner of every land dot: -1 for free land, -2 for burnt. */
export const readMap = (text: string, count: number) => {
  const out = new Int8Array(count).fill(-1); let at = 0;
  for (const [, c, n] of text.matchAll(/([a-z])(\d*)/g)) { const len = +n || 1; out.fill(c === "z" ? -2 : c.charCodeAt(0) - 98, at, at + len); at += len; }
  return out;
};

/** The whole game. It runs on the TV only; phones send orders and get back what they show. */
export class DotsEngine {
  phase: Phase = "lobby"; clock = 0; timer = 0; cpus = 4; length = 1;
  humans: { id: string; name: string; color: string; ready: boolean }[] = [];
  nations: Nation[] = []; owner: Int8Array; burnt: Float32Array;
  attacks: Attack[] = []; ships: Ship[] = []; shots: Shot[] = []; houses: House[] = [];
  happened: Happening[] = []; winner = -1; how = ""; gold: Set<number>;
  private ids = 1; private tick = 0; private fallen = 0;
  private world: World; private rnd: () => number;

  constructor(world: World, rnd: () => number = Math.random) {
    this.world = world; this.rnd = rnd; const n = world.land.length; this.owner = new Int8Array(n).fill(-1); this.burnt = new Float32Array(n);
    this.gold = new Set(GOLD.map(([lon, lat]) => world.nearestLand(lon, lat)));
  }

  // ── Who plays ──
  addPlayer(p: { id: string; name: string; color: string }) {
    if (this.humans.some(h => h.id === p.id)) return;
    this.humans.push({ id: p.id, name: p.name, color: p.color, ready: false });
    // Somebody who comes in later takes over the biggest computer nation.
    if (this.phase === "pick" || this.phase === "playing") {
      const free = this.nations.filter(n => n.cpu && !n.gone).sort((a, b) => b.land - a.land)[0]; if (!free) return;
      const twin = this.nations.find(n => n !== free && n.color === p.color); if (twin) twin.color = free.color;
      Object.assign(free, { id: p.id, name: p.name, color: p.color, cpu: false, ready: false }); this.say(free, `You now rule from ${placeName(this.world, this.home(free))}.`);
    }
  }
  removePlayer(id: string) { this.humans = this.humans.filter(h => h.id !== id); const n = this.nation(id); if (n) { n.cpu = true; n.id = `cpu-${this.ids++}`; } if (!this.humans.length && this.phase !== "lobby") this.toLobby(); else this.ready(); }
  nation(id: string) { return this.nations.find(n => n.id === id); }
  setCpus(n: number) { if (this.phase === "lobby") this.cpus = Math.max(0, Math.min(MAX - 1, n)); }
  setLength(n: number) { if (this.phase === "lobby") this.length = (n + LENGTHS.length) % LENGTHS.length; }
  /** How many computer nations there will really be: always at least two nations, never more than eight. */
  get cpuCount() { return Math.max(this.humans.length < 2 ? 2 - this.humans.length : 0, Math.min(this.cpus, MAX - this.humans.length)); }

  private ready() {
    if (!this.humans.length) return;
    if (this.phase === "lobby" && this.humans.every(h => h.ready)) this.startPick();
    else if (this.phase === "pick" && this.nations.every(n => n.cpu || n.ready)) this.startWar();
    else if (this.phase === "matchover" && this.timer <= 0 && this.humans.some(h => h.ready)) this.toLobby();
  }
  toLobby() { this.phase = "lobby"; this.nations = []; this.clear(); for (const h of this.humans) h.ready = false; }
  private clear() { this.owner.fill(-1); this.burnt.fill(0); this.attacks = []; this.ships = []; this.shots = []; this.houses = []; this.winner = -1; this.fallen = 0; }

  startPick() {
    this.clear(); const free = PALETTE.filter(c => !this.humans.some(h => h.color === c)), names = [...CPU_NAMES].sort(() => this.rnd() - 0.5);
    const make = (id: string, name: string, color: string, cpu: boolean): Nation => ({ id, name, color, cpu, ready: false, start: -1, troops: 60, gold: 60, land: 0, max: 0, income: 0, gone: 0, best: 0, say: "", sayFor: 0, sayId: 0, think: 1 + this.rnd() * 2 });
    this.nations = this.humans.slice(0, MAX).map(h => make(h.id, h.name, h.color, false));
    for (let i = this.cpuCount; i > 0; i--) this.nations.push(make(`cpu-${this.ids++}`, names.pop()!, free.pop() ?? "#8A8F98", true));
    for (const n of this.nations) n.start = this.freeSpot();
    for (const h of this.humans) h.ready = false;
    this.phase = "pick"; this.timer = PICK_TIME; this.happened.push({ n: "pick" });
  }
  /** A start with room around it, on a real piece of land and away from everybody else. */
  private freeSpot() {
    let best = 0, most = -1;
    for (let i = 0; i < 40; i++) {
      const at = Math.floor(this.rnd() * this.owner.length), room = this.world.around(at, 5).length; if (room < 40) continue;
      const near = Math.min(35, ...this.nations.filter(n => n.start >= 0).map(n => this.world.farLand(n.start, at))), score = near + this.rnd() * 6; if (score > most) { most = score; best = at; }
    }
    return best;
  }
  private startWar() {
    this.nations.forEach((n, i) => { for (const l of this.world.around(n.start, 2.6)) if (this.owner[l] < 0) this.owner[l] = i; n.ready = false; });
    this.phase = "playing"; this.clock = LENGTHS[this.length] * 60; this.count(); this.happened.push({ n: "start" });
  }

  // ── Orders ──
  input(id: string, order: DotsInput) {
    const h = this.humans.find(p => p.id === id); if (!h) return; const n = this.nation(id), me = n ? this.nations.indexOf(n) : -1;
    if (order.kind === "ready") { if (this.phase === "matchover" && this.timer > 0) return; h.ready = this.phase === "lobby" ? !h.ready : true; if (n) n.ready = true; this.ready(); return; }
    if (order.kind === "lobby") { if (order.what === "cpus") this.setCpus(this.cpus + order.dir); else this.setLength(this.length + order.dir); return; }
    if (!n || n.gone || !Number.isInteger(order.at) || order.at < 0 || order.at >= this.owner.length) return;
    if (order.kind === "pick") { if (this.phase === "pick" && !n.ready) this.pick(n, order.at); return; }
    if (this.phase !== "playing") return;
    if (order.kind === "army") this.army(me, order.at, order.share); else if (order.kind === "build") this.build(me, order.what, order.at); else this.fire(me, order.what, order.at);
  }
  private say(n: Nation, text: string) { n.say = text; n.sayFor = 4; n.sayId++; }
  private pick(n: Nation, at: number) {
    // Computer nations make room; people don't.
    for (const o of this.nations) if (o !== n && this.world.farLand(o.start, at) < APART) { if (!o.cpu) { this.say(n, `Too close to ${o.name}.`); return; } }
    n.start = at; for (const o of this.nations) if (o.cpu && this.world.farLand(o.start, at) < APART) o.start = this.freeSpot();
    this.say(n, `Start in ${placeName(this.world, at)}.`);
  }

  /** The dots that hang together with `at` and have the same owner. */
  private region(at: number) { const who = this.owner[at], seen = new Set([at]), list = [at]; for (const l of list) for (const w of this.world.ways[l]) if (this.owner[w] === who && !seen.has(w) && this.burnt[w] <= 0) { seen.add(w); list.push(w); } return list; }

  army(me: number, at: number, share: number): boolean {
    const n = this.nations[me], to = this.owner[at];
    if (to === me) { this.say(n, "That is yours. Tap the land you want."); return false; }
    if (this.burnt[at] > 0) { this.say(n, "That land is burnt. Wait a bit."); return false; }
    const troops = Math.floor(n.troops * Math.max(0.1, Math.min(1, share))); if (troops < 5) { this.say(n, "You need more soldiers."); return false; }
    const region = this.region(at);
    if (region.some(l => this.world.ways[l].some(w => this.owner[w] === me))) { n.troops -= troops; this.push(me, to, troops, at); return true; }
    if (this.ships.filter(s => s.from === me).length >= 3) { this.say(n, "All your ships are at sea."); return false; }
    const path = this.route(me, region, at); if (!path) { this.say(n, "No way to get there."); return false; }
    n.troops -= troops; this.ships.push({ id: this.ids++, from: me, troops, goal: at, land: path.land, path: path.dots, at: 0 }); this.happened.push({ n: "ship", at: this.world.land[at], who: me }); return true;
  }
  private push(from: number, to: number, troops: number, goal: number) {
    // Two armies that meet fight each other first.
    const against = to >= 0 && this.attacks.find(a => a.from === to && a.to === from);
    if (against) { const lost = Math.min(against.troops, troops); against.troops -= lost; troops -= lost; if (troops < 1) return; }
    const same = this.attacks.find(a => a.from === from && a.to === to && this.world.farLand(a.goal, goal) < 14);
    if (same) { same.troops += troops; same.goal = goal; } else this.attacks.push({ id: this.ids++, from, to, troops, goal, go: 0, front: [] });
  }
  /** The way over sea from my coast to the coast nearest to `goal`. */
  private route(me: number, region: number[], goal: number) {
    const w = this.world, mine = new Set<number>(); this.owner.forEach((o, l) => { if (o === me) for (const s of w.shore[l]) mine.add(s); }); if (!mine.size) return null;
    const coast = region.filter(l => w.shore[l].length).map(l => ({ l, d: w.farLand(l, goal) })).sort((a, b) => a.d - b.d);
    const tried = new Set<number>();
    for (const { l } of coast) {
      const from = w.shore[l].filter(s => !tried.has(s)); if (!from.length) continue;
      const back = new Map<number, number>(from.map(s => [s, -1])), list = [...from];
      for (const s of list) {
        tried.add(s);
        if (mine.has(s)) { const dots = [s]; for (let b = back.get(s)!; b >= 0; b = back.get(b)!) dots.push(b); return { dots, land: l }; }
        for (const k of w.near[s]) if (w.kind[k] === SEA && !back.has(k)) { back.set(k, s); list.push(k); }
      }
    }
    return null;
  }

  price(me: number, what: Building | Bomb) { const have = this.houses.filter(h => h.owner === me && h.what === what).length; return Math.round(PRICE[what] * (1 + have * 0.45)); }
  build(me: number, what: Building, at: number): boolean {
    const n = this.nations[me], cost = this.price(me, what);
    if (this.owner[at] !== me) { this.say(n, "Build on your own land."); return false; }
    if (this.houses.some(h => this.world.farLand(h.at, at) < 1.6)) { this.say(n, "Too close to another building."); return false; }
    if (n.gold < cost) { this.say(n, `You need ${Math.ceil(cost - n.gold)} more gold.`); return false; }
    n.gold -= cost; this.houses.push({ at, what, owner: me, wait: 0 }); this.happened.push({ n: what, at: this.world.land[at], who: me });
    if (what === "mine") this.say(n, this.rich(at) ? "Mine on a gold spot: three times the gold." : "Mine built. Next to a gold spot it gives more.");
    return true;
  }
  private rich(at: number) { for (const g of this.gold) if (this.world.farLand(g, at) <= 2.6) return true; return false; }
  fire(me: number, what: Bomb, at: number): boolean {
    const n = this.nations[me], bases = this.houses.filter(h => h.owner === me && h.what === "base").map(h => ({ h, d: this.world.farLand(h.at, at) })).sort((a, b) => a.d - b.d);
    if (!bases.length) { this.say(n, "Rockets start from a base. Build one first."); return false; }
    if (this.owner[at] === me) { this.say(n, "That is your own land!"); return false; }
    if (what === "rocket" && bases[0].d > ROCKET_RANGE) { this.say(n, "Too far. Build a base closer."); return false; }
    const cost = this.price(me, what); if (n.gold < cost) { this.say(n, `You need ${Math.ceil(cost - n.gold)} more gold.`); return false; }
    n.gold -= cost; this.shots.push({ id: this.ids++, from: me, what, a: bases[0].h.at, b: at, t: 0, len: what === "atom" ? 3 + bases[0].d / 30 : 1.2 + bases[0].d / 26 });
    const o = this.nations[this.owner[at]]; if (what === "atom" && o) this.say(o, `${n.name} fired an atomic bomb at you!`);
    this.happened.push({ n: what, at: this.world.land[bases[0].h.at], who: me }); return true;
  }

  // ── Time ──
  step(dt: number) {
    if (this.phase === "lobby") return;
    if (this.phase === "matchover") { this.timer -= dt; return; }
    for (const n of this.nations) if (n.sayFor > 0 && (n.sayFor -= dt) <= 0) n.say = "";
    if (this.phase === "pick") { this.timer -= dt; if (this.timer <= 0) this.startWar(); return; }
    const before = this.clock; this.clock -= dt; if (this.clock < 10 && Math.ceil(before) !== Math.ceil(this.clock) && this.clock > 0) this.happened.push({ n: "hurry" });
    const pace = 0.35 + 0.08 * this.nations.length; // fewer nations have more room, so they grow slower
    for (const n of this.nations) if (!n.gone) {
      n.troops = n.troops < n.max ? Math.min(n.max, n.troops + (2.5 + n.land * 0.012 + n.troops * 0.055) * pace * (1 - n.troops / n.max) * dt * (n.cpu ? 0.85 : 1)) : Math.max(n.max, n.troops - n.troops * 0.02 * dt);
      n.gold += n.income * dt * (n.cpu ? 0.85 : 1);
    }
    for (const h of this.houses) h.wait = Math.max(0, h.wait - dt);
    for (const s of this.ships) s.at += dt * 5;
    for (const s of this.ships.filter(k => k.at >= k.path.length - 1)) this.lands(s);
    this.ships = this.ships.filter(s => s.at < s.path.length - 1);
    for (const s of this.shots) s.t += dt / s.len;
    for (const s of this.shots.filter(k => k.t >= 1)) this.hit(s);
    this.shots = this.shots.filter(s => s.t < 1);
    this.tick += dt; if (this.tick < 0.1) return; const gone = this.tick; this.tick = 0;
    for (let i = 0; i < this.burnt.length; i++) if (this.burnt[i] > 0) this.burnt[i] = Math.max(0, this.burnt[i] - gone);
    for (const a of this.attacks) this.march(a, gone);
    this.attacks = this.attacks.filter(a => a.troops >= 1 && !this.nations[a.from].gone);
    this.nations.forEach((n, i) => { if (n.cpu && !n.gone && (n.think -= gone) <= 0) { n.think = 1 + this.rnd() * 1.6; this.decide(i); } });
    this.count(); this.judge();
  }

  private isBase(at: number) { return this.houses.some(h => h.at === at && h.what === "base"); }
  private guarded(at: number, who: number) { return this.houses.some(h => h.what === "base" && h.owner === who && this.world.farLand(h.at, at) <= BASE_REACH); }
  /** What one dot costs the attacker. Free land is cheaper when there are fewer nations. */
  private cost(at: number, to: number) { if (to < 0) return 0.35 + 0.045 * this.nations.length; const d = this.nations[to]; return 0.7 + d.troops / Math.max(8, d.land) * 1.15 * (this.isBase(at) ? 12 : this.guarded(at, to) ? 4 : 1); }
  private give(at: number, to: number) {
    const from = this.owner[at]; if (from >= 0) this.nations[from].land--; this.owner[at] = to; if (to >= 0) this.nations[to].land++;
    const h = this.houses.findIndex(k => k.at === at); if (h >= 0) { if (to < 0 || this.houses[h].what === "base") this.houses.splice(h, 1); else this.houses[h].owner = to; }
  }
  private march(a: Attack, dt: number) {
    const w = this.world; a.go += dt * (a.to < 0 ? Math.min(70, 6 + a.troops * 0.3) : Math.min(50, 5 + a.troops * 0.14)); let n = Math.floor(a.go); if (n < 1) return; a.go -= n;
    if (a.to >= 0 && this.nations[a.to].gone) a.to = -1;
    const next: { l: number; s: number }[] = [];
    for (let l = 0; l < this.owner.length; l++) if (this.owner[l] === a.to && this.burnt[l] <= 0) { let k = 0; for (const b of w.ways[l]) if (this.owner[b] === a.from) k++; if (k) next.push({ l, s: w.farLand(l, a.goal) - k * 1.3 + this.rnd() * 3 + (a.to >= 0 && this.isBase(l) ? 8 : 0) }); }
    if (!next.length) { this.nations[a.from].troops += a.troops; a.troops = 0; return; }
    next.sort((x, y) => x.s - y.s); a.front = next.slice(0, 10).map(x => x.l);
    for (const { l } of next) {
      if (n-- < 1) break; const c = this.cost(l, a.to); if (a.troops < c) { a.troops = 0; return; }
      a.troops -= c; if (a.to >= 0) { const d = this.nations[a.to]; d.troops = Math.max(0, d.troops - d.troops / Math.max(8, d.land) * 0.8); }
      this.give(l, a.from); this.happened.push({ n: "take", at: w.land[l], who: a.from });
      if (a.to >= 0 && this.nations[a.to].land < 8) { this.falls(a.to, a.from); return; }
    }
  }
  /** What is left of a beaten nation goes to whoever beat it. */
  private falls(who: number, by: number) {
    const n = this.nations[who]; if (n.gone) return; this.owner.forEach((o, l) => { if (o === who) this.give(l, by); });
    n.gone = ++this.fallen; n.land = 0; n.troops = 0; this.houses = this.houses.filter(h => h.owner !== who); this.ships = this.ships.filter(s => s.from !== who);
    if (by >= 0) { this.nations[by].gold += n.gold / 2; this.say(this.nations[by], `You beat ${n.name}!`); } n.gold = 0;
    this.happened.push({ n: "fallen", who, at: this.world.land[n.start] });
  }
  private lands(s: Ship) {
    const n = this.nations[s.from], to = this.owner[s.land]; if (n.gone) return; if (to === s.from || this.burnt[s.land] > 0) { n.troops += s.troops; return; }
    const left = s.troops - this.cost(s.land, to); if (left < 1) { this.say(n, "Your landing was beaten back."); return; }
    this.give(s.land, s.from); this.happened.push({ n: "landing", at: this.world.land[s.land], who: s.from }); this.push(s.from, to, left, s.goal);
  }
  private hit(s: Shot) {
    const w = this.world, at = w.land[s.b], shield = s.what === "rocket" && this.houses.find(h => h.what === "base" && h.owner !== s.from && h.wait <= 0 && w.farLand(h.at, s.b) <= BASE_REACH);
    if (shield) { shield.wait = 25; this.happened.push({ n: "stopped", at, who: shield.owner }); this.say(this.nations[shield.owner], "Your base shot down a rocket."); this.say(this.nations[s.from], "A base shot your rocket down."); return; }
    const lost = this.nations.map(() => 0);
    for (const l of w.around(s.b, SIZE[s.what])) { const o = this.owner[l]; if (s.what === "rocket" && o === s.from) continue; if (o >= 0) lost[o]++; this.give(l, -1); this.burnt[l] = s.what === "atom" ? BURN * (0.7 + this.rnd() * 0.6) : 4; }
    lost.forEach((k, o) => { const n = this.nations[o]; if (!k) return; n.troops *= 1 - Math.min(0.6, k / (n.land + k) * (s.what === "atom" ? 1.6 : 1.2)); if (n.land < 8 && !n.gone) this.falls(o, o === s.from ? -1 : s.from); });
    if (s.what === "atom") for (const a of this.attacks) if (a.front.some(l => w.farLand(l, s.b) <= SIZE.atom)) a.troops *= 0.4;
    this.happened.push({ n: s.what === "atom" ? "bigboom" : "boom", at, who: s.from });
  }
  private count() {
    for (const n of this.nations) { n.land = 0; n.max = 80; n.income = 1.5; }
    for (let l = 0; l < this.owner.length; l++) { const o = this.owner[l]; if (o >= 0) { const n = this.nations[o]; n.land++; n.max += 1.5; n.income += 0.01; } }
    for (const g of this.gold) if (this.owner[g] >= 0) this.nations[this.owner[g]].income += 0.7;
    for (const h of this.houses) { const n = this.nations[h.owner]; if (h.what === "city") n.max += 120; if (h.what === "mine") n.income += this.rich(h.at) ? 3 : 1; }
    for (const n of this.nations) n.best = Math.max(n.best, n.land);
  }
  private judge() {
    this.nations.forEach((n, i) => { if (!n.gone && n.land === 0 && !this.ships.some(s => s.from === i)) this.falls(i, -1); });
    const alive = this.nations.filter(n => !n.gone), top = this.ranking()[0];
    if (alive.length <= 1) this.end(top, "Nobody else is left"); else if (top.land >= this.owner.length * RULE) this.end(top, "Rules most of the Earth"); else if (this.clock <= 0) this.end(top, "Has the most land");
  }
  ranking() { return [...this.nations].sort((a, b) => (a.gone ? 1 : 0) - (b.gone ? 1 : 0) || b.land - a.land || b.gone - a.gone); }
  private end(n: Nation, how: string) { this.phase = "matchover"; this.timer = 5; this.shots = []; this.attacks = []; this.winner = this.nations.indexOf(n); this.how = how; for (const h of this.humans) h.ready = false; this.happened.push({ n: "win", who: this.winner }); }

  /** The middle of a nation, on its own land. */
  home(n: Nation) {
    const me = this.nations.indexOf(n), p = this.world.pos; let x = 0, y = 0, z = 0, any = false;
    this.owner.forEach((o, l) => { if (o === me) { const d = this.world.land[l] * 3; x += p[d]; y += p[d + 1]; z += p[d + 2]; any = true; } }); if (!any) return n.start;
    let best = n.start, most = -Infinity; this.owner.forEach((o, l) => { if (o === me) { const d = this.world.land[l] * 3, k = p[d] * x + p[d + 1] * y + p[d + 2] * z; if (k > most) { most = k; best = l; } } }); return best;
  }

  // ── Computer nations ──
  private decide(me: number) {
    const n = this.nations[me], w = this.world, any = <T>(a: T[]) => a[Math.floor(this.rnd() * a.length)], free: number[] = [], mine: number[] = [], edge = new Map<number, number[]>();
    this.owner.forEach((o, l) => { if (o !== me) return; mine.push(l); for (const b of w.ways[l]) { const t = this.owner[b]; if (t === -1 && this.burnt[b] <= 0) free.push(b); else if (t >= 0 && t !== me) { const e = edge.get(t); if (e) e.push(l, b); else edge.set(t, [l, b]); } } });
    if (!mine.length) return;
    // Money: first grow, then guard the borders, then rockets.
    const have = (what: Building) => this.houses.filter(h => h.owner === me && h.what === what).length, border = [...edge.values()].flat().filter(l => this.owner[l] === me);
    if (n.gold > PRICE.mine) {
      const gold = [...this.gold].filter(g => this.owner[g] === me && !this.houses.some(h => w.farLand(h.at, g) < 3));
      const rival = this.ranking().find(o => o !== n && !o.gone), rich = rival && this.nations.indexOf(rival);
      if (have("base") && this.clock < LENGTHS[this.length] * 36 && n.gold > PRICE.atom && rich !== undefined && this.rnd() < 0.3) this.fire(me, "atom", this.home(this.nations[rich]));
      else if (gold.length && have("mine") < 4) this.build(me, "mine", any(gold));
      else if (border.length && have("base") < 1 + n.land / 250) this.build(me, "base", any(border));
      else if (have("city") < 1 + n.land / 160) this.build(me, "city", any(mine));
      else if (have("base") && edge.size && this.rnd() < 0.25) { const foe = any([...edge.keys()]), aim = this.houses.filter(h => h.owner === foe); if (aim.length) this.fire(me, "rocket", any(aim).at); }
    }
    const busy = this.attacks.filter(a => a.from === me);
    if (free.length) { if (!busy.some(a => a.to === -1) && n.troops > 20) this.army(me, any(free), 0.4); }
    const full = n.troops / n.max, foes = [...edge.keys()].map(t => ({ t, d: this.nations[t].troops / this.nations[t].land })).sort((a, b) => a.d - b.d);
    if (foes.length && !busy.some(a => a.to >= 0) && full > (free.length ? 0.7 : 0.45)) { const { t, d } = foes[0]; if (d < n.troops / n.land * 1.25 || full > 0.85) this.army(me, any(edge.get(t)!.filter(l => this.owner[l] === t)), 0.45); }
    else if (!free.length && full > 0.5 && this.ships.filter(s => s.from === me).length < (full > 0.8 ? 2 : 1) && this.rnd() < 0.5) {
      // Look over the sea, and rather at land nobody has.
      const from = any(mine), goals = Array.from({ length: 24 }, () => Math.floor(this.rnd() * this.owner.length)).filter(l => this.owner[l] !== me && this.burnt[l] <= 0 && w.shore[l].length).map(l => ({ l, d: w.farLand(from, l) + (this.owner[l] >= 0 ? 25 : 0) })).sort((a, b) => a.d - b.d);
      if (goals.length) this.army(me, goals[0].l, full > 0.8 ? 0.5 : 0.3);
    }
  }

  // ── What others see ──
  private share(n: Nation) { return Math.round(n.land / this.owner.length * 1000) / 10; }
  snapshot() {
    return { phase: this.phase, clock: Math.max(0, Math.ceil(this.clock)), timer: Math.max(0, Math.ceil(this.timer)), cpus: this.cpuCount, minutes: LENGTHS[this.length], how: this.how, winner: this.nations[this.winner] ?? null,
      humans: this.humans.map(h => ({ ...h })), nations: this.ranking().map(n => ({ id: n.id, name: n.name, color: n.color, cpu: n.cpu, share: this.share(n), troops: Math.floor(n.troops), gone: n.gone > 0, ready: n.ready, place: this.phase === "pick" ? placeName(this.world, n.start) : "" })) };
  }
  status(id: string, map: boolean) {
    const n = this.nation(id), me = n ? this.nations.indexOf(n) : -1, h = this.humans.find(p => p.id === id);
    return { playerId: id, phase: this.phase, me, ready: h?.ready || n?.ready || false, clock: Math.max(0, Math.ceil(this.phase === "playing" ? this.clock : this.timer)), cpus: this.cpuCount, minutes: LENGTHS[this.length],
      nations: this.nations.map(o => ({ name: o.name, color: o.color, share: this.share(o), gone: o.gone > 0, start: o.start })), place: n ? this.ranking().indexOf(n) + 1 : 0, winner: this.winner,
      troops: Math.floor(n?.troops ?? 0), max: Math.round(n?.max ?? 0), away: Math.floor(this.attacks.filter(a => a.from === me).reduce((s, a) => s + a.troops, 0) + this.ships.filter(s => s.from === me).reduce((s, a) => s + a.troops, 0)),
      gold: Math.floor(n?.gold ?? 0), income: Math.round((n?.income ?? 0) * 10) / 10, say: n?.say ?? "", sayId: n?.sayId ?? 0,
      price: n ? { base: this.price(me, "base"), city: this.price(me, "city"), mine: this.price(me, "mine"), rocket: PRICE.rocket, atom: PRICE.atom } : PRICE, bases: this.houses.filter(k => k.owner === me && k.what === "base").length,
      ...(map ? { map: packMap(this.owner, this.burnt), houses: this.houses.map(k => [k.at, k.what === "base" ? 0 : k.what === "city" ? 1 : 2, k.owner]) } : {}),
      moving: [...this.ships.map(s => [s.path[Math.min(s.path.length - 1, Math.floor(s.at))], s.from]), ...this.attacks.filter(a => a.front.length).map(a => [this.world.land[a.front[0]], a.from])] };
  }
}
export type DotsStatus = Omit<ReturnType<DotsEngine["status"]>, "map" | "houses"> & { map?: string; houses?: number[][]; lead?: boolean };
