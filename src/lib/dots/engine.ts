import { RES, type World } from "./world.ts";

export type Building = "hq" | "works" | "barracks" | "tower" | "factory";
export type Unit = "soldier" | "tank";
export type DotsInput =
  | { kind: "pick"; at: number } | { kind: "go"; to: number; army: number; share: number } | { kind: "build"; what: Building } | { kind: "place"; at: number }
  | { kind: "train"; what: Unit } | { kind: "ready" } | { kind: "lobby"; what: "cpus" | "length"; dir: 1 | -1 };
export type Phase = "lobby" | "pick" | "playing" | "matchover";
export interface Nation {
  id: string; name: string; color: string; cpu: boolean; ready: boolean; /** The country it starts in. */ start: number;
  /** Gold, food, steel and oil it has, and what comes in every second. */ stock: number[]; income: number[];
  land: number; lands: number; gone: number; best: number; say: string; sayFor: number; sayId: number; think: number;
  /** The building the headquarters is making, the one that is ready to be placed, and how much of the build menu is open. */
  making: { what: Building; left: number; all: number } | null; done: Building | null; step: number;
}
/** A building on one land dot. `age` counts up from the moment it was placed; while it is younger than RISE it still rises. */
export interface House { id: number; at: number; c: number; what: Building; owner: number; hp: number; age: number; queue: Unit[]; left: number; shot: number }
/** Soldiers and tanks that stand in a country or are on their way to the next one. */
export interface Army { id: number; owner: number; c: number; units: number[]; /** The countries it still wants to go to. */ path: number[]; /** On its way to the first of them; otherwise it stands in `c`. */ moving: boolean; /** It may leave a land that isn't taken yet: it was just ordered away. */ free: boolean; t: number; len: number; sea: number[] | null; take: number; entered: number; hot: number }
export type Happening = { n: "take" | "start" | "pick" | "win" | "hurry" | "open" | "making" | "ready" | "built" | "unit" | "march" | "sail" | "fight" | "shot" | "burst" | "won" | "lost" | "fallen" | "unlock" | "no"; at?: number; who?: number; what?: string; c?: number };

export const PALETTE = ["#FF5A5F", "#3B9DFF", "#FFE14D", "#2ED573", "#B66DFF", "#FF9416", "#F1F5F9", "#FF6FD0"];
const CPU_NAMES = ["Dotty", "Pixel", "Speck", "Polka", "Freckle", "Pebble", "Crumb", "Pip"];
export const MAX = 8, PICK_TIME = 25, LENGTHS = [8, 12, 20], RULE = 0.6, TRUCE = 60, RISE = 1.2;
/** What things cost, as gold, food, steel and oil, and how many seconds they take. */
export const COST: Record<Building | Unit, number[]> = { hq: [150, 0, 0, 0], works: [60, 0, 0, 0], barracks: [70, 0, 0, 0], tower: [50, 0, 20, 0], factory: [100, 0, 40, 0], soldier: [0, 20, 0, 0], tank: [0, 0, 30, 10] };
export const TIME: Record<Building | Unit, number> = { hq: 8, works: 5, barracks: 6, tower: 6, factory: 8, soldier: 5, tank: 9 };
/** One sentence about each, for whoever taps it the first time. */
export const ABOUT: Record<Building | Unit, string> = { hq: "It builds everything.", works: "Its land gives two and a half times as much.", barracks: "It trains soldiers for food.", tower: "It shoots every enemy in its land.", factory: "It builds tanks for steel and oil.", soldier: "They take land. Towers and tanks stop them.", tank: "It breaks towers and beats soldiers." };
export const NAMES: Record<Building | Unit, string> = { hq: "Headquarters", works: "Works", barracks: "Barracks", tower: "Tower", factory: "Tank factory", soldier: "Soldiers", tank: "Tank" };
/** The build menu opens step by step: what is new at every step, and the one sentence that goes with it. */
export const STEPS: { open: Building[]; say: string }[] = [
  { open: [], say: "" },
  { open: ["works"], say: "New: Works. A land with a Works gives much more." },
  { open: ["barracks"], say: "New: Barracks. It trains soldiers for food." },
  { open: ["tower", "factory"], say: "New: Tower and Tank factory. A tower guards a land, tanks break towers." },
];
export const MAKES: Record<Unit, Building> = { soldier: "barracks", tank: "factory" }, SQUAD: Record<Unit, number> = { soldier: 5, tank: 1 };
const SOLDIER = 0, TANK = 1, TOWER = 2;
/** A fight: what one soldier, tank or tower takes off a soldier, a tank or a tower every second, and how much each can take. */
const HIT = [[1, 0.5, 0.25], [5, 4, 6], [6, 1.5, 0]], HP = [10, 40, 150];
export const HOUSE_HP: Record<Building, number> = { hq: 1, works: 1, barracks: 1, factory: 1, tower: HP[TOWER] };
const BASE = [1.8, 1.2, 0.5, 0.3], WORKS = 2.5, QUEUE = 5, PER_COUNTRY = 4;
/** What a country gives every second to whoever holds it. */
export const yields = (dots: number) => Math.min(0.9, 0.15 + dots * 0.006);
export const strength = (units: number[]) => units[SOLDIER] + units[TANK] * 3.5;

/** Land owners as text for the phones: a letter for the owner and how many dots in a row it has. "a" is free land. */
export const packMap = (owner: Int8Array) => {
  let out = "", last = "", n = 0;
  for (let i = 0; i <= owner.length; i++) { const c = i === owner.length ? "" : String.fromCharCode(98 + owner[i]); if (c === last) n++; else { if (last) out += last + (n > 1 ? n : ""); last = c; n = 1; } }
  return out;
};
/** The owner of every land dot: -1 for free land. */
export const readMap = (text: string, count: number) => {
  const out = new Int8Array(count).fill(-1); let at = 0;
  for (const [, c, n] of text.matchAll(/([a-z])(\d*)/g)) { const len = +n || 1; out.fill(c.charCodeAt(0) - 98, at, at + len); at += len; }
  return out;
};

/** The whole game. It runs on the TV only; phones send orders and get back what they show. */
export class DotsEngine {
  phase: Phase = "lobby"; clock = 0; timer = 0; cpus = 4; length = 1; time = 0;
  humans: { id: string; name: string; color: string; ready: boolean }[] = [];
  nations: Nation[] = []; owner: Int8Array; /** Who has more than half of every country, or -1. */ holder: Int16Array;
  armies: Army[] = []; houses: House[] = []; happened: Happening[] = []; news: { text: string; who: number }[] = [];
  winner = -1; how = "";
  private ids = 1; private tick = 0; private fallen = 0; private lostArmy = new Map<number, { who: number; at: number }>(); private lostTower = new Map<number, { who: number; at: number }>(); private heat = new Map<number, number>();
  private world: World; private rnd: () => number;

  constructor(world: World, rnd: () => number = Math.random) { this.world = world; this.rnd = rnd; this.owner = new Int8Array(world.land.length).fill(-1); this.holder = new Int16Array(world.countries.length).fill(-1); }

  // ── Who plays ──
  addPlayer(p: { id: string; name: string; color: string }) {
    if (this.humans.some(h => h.id === p.id)) return;
    this.humans.push({ id: p.id, name: p.name, color: p.color, ready: false });
    // Somebody who comes in later takes over the biggest computer nation.
    if (this.phase === "pick" || this.phase === "playing") {
      const free = this.nations.filter(n => n.cpu && !n.gone).sort((a, b) => b.land - a.land)[0]; if (!free) return;
      const twin = this.nations.find(n => n !== free && n.color === p.color); if (twin) twin.color = free.color;
      Object.assign(free, { id: p.id, name: p.name, color: p.color, cpu: false, ready: false }); this.say(free, `You now rule from ${this.world.countries[this.homeCountry(free)].name}.`);
    }
  }
  removePlayer(id: string) { this.humans = this.humans.filter(h => h.id !== id); const n = this.nation(id); if (n) { n.cpu = true; n.id = `cpu-${this.ids++}`; } if (!this.humans.length && this.phase !== "lobby") this.toLobby(); else this.ready(); }
  nation(id: string) { return this.nations.find(n => n.id === id); }
  setCpus(n: number) { if (this.phase === "lobby") this.cpus = Math.max(0, Math.min(MAX - 1, n)); }
  setLength(n: number) { if (this.phase === "lobby") this.length = (n + LENGTHS.length) % LENGTHS.length; }
  /** How many computer nations there will really be: always at least two nations, never more than eight. */
  get cpuCount() { return Math.max(this.humans.length < 2 ? 2 - this.humans.length : 0, Math.min(this.cpus, MAX - this.humans.length)); }
  /** Seconds until nations may enter each other's land. */
  get truce() { return this.phase === "playing" ? Math.max(0, TRUCE - this.time) : 0; }

  private ready() {
    if (!this.humans.length) return;
    if (this.phase === "lobby" && this.humans.every(h => h.ready)) this.startPick();
    else if (this.phase === "pick" && this.nations.every(n => n.cpu || n.ready)) this.startWar();
    else if (this.phase === "matchover" && this.timer <= 0 && this.humans.some(h => h.ready)) this.toLobby();
  }
  toLobby() { this.phase = "lobby"; this.nations = []; this.clear(); for (const h of this.humans) h.ready = false; }
  private clear() { this.owner.fill(-1); this.holder.fill(-1); this.armies = []; this.houses = []; this.news = []; this.winner = -1; this.fallen = 0; this.time = 0; this.lostArmy.clear(); this.lostTower.clear(); this.heat.clear(); }

  startPick() {
    this.clear(); const free = PALETTE.filter(c => !this.humans.some(h => h.color === c)), names = [...CPU_NAMES].sort(() => this.rnd() - 0.5);
    const make = (id: string, name: string, color: string, cpu: boolean): Nation => ({ id, name, color, cpu, ready: false, start: -1, stock: [80, 40, 0, 0], income: [0, 0, 0, 0], land: 0, lands: 0, gone: 0, best: 0, say: "", sayFor: 0, sayId: 0, think: 2 + this.rnd() * 2, making: null, done: null, step: 0 });
    this.nations = this.humans.slice(0, MAX).map(h => make(h.id, h.name, h.color, false));
    for (let i = this.cpuCount; i > 0; i--) this.nations.push(make(`cpu-${this.ids++}`, names.pop()!, free.pop() ?? "#8A8F98", true));
    for (const n of this.nations) n.start = this.freeSpot(n);
    for (const h of this.humans) h.ready = false;
    this.phase = "pick"; this.timer = PICK_TIME; this.happened.push({ n: "pick" });
  }
  /** A country to start in: big enough, and far from everybody else. */
  private freeSpot(me: Nation) {
    const w = this.world; let best = 0, most = -1;
    for (let i = 0; i < 40; i++) {
      const c = Math.floor(this.rnd() * w.countries.length); if (w.countries[c].dots.length < 16) continue;
      const near = Math.min(40, ...this.nations.filter(n => n !== me && n.start >= 0).map(n => n.start === c ? 0 : w.farLand(w.countries[n.start].mid, w.countries[c].mid))), score = near + this.rnd() * 6; if (score > most) { most = score; best = c; }
    }
    return best;
  }
  private startWar() {
    const w = this.world;
    this.nations.forEach((n, i) => {
      // You start with most of your country; in a very big one the soldiers take the rest.
      const c = w.countries[n.start], first = [...c.dots].sort((a, b) => w.farLand(a, c.mid) - w.farLand(b, c.mid)).slice(0, Math.max(45, Math.ceil(c.dots.length * 0.55))); for (const l of first) if (this.owner[l] < 0) this.owner[l] = i; n.ready = false;
      this.houses.push({ id: this.ids++, at: c.mid, c: n.start, what: "hq", owner: i, hp: 1, age: RISE, queue: [], left: 0, shot: 0 });
      this.armies.push({ id: this.ids++, owner: i, c: n.start, units: [10, 0], path: [], moving: false, free: false, t: 0, len: 0, sea: null, take: 0, entered: c.mid, hot: 0 });
    });
    this.phase = "playing"; this.clock = LENGTHS[this.length] * 60; this.time = 0; this.count(); this.happened.push({ n: "start" });
    for (const n of this.nations) this.say(n, "Tap a land next to yours. Your soldiers take it.", 9);
  }

  // ── Orders ──
  input(id: string, order: DotsInput) {
    const h = this.humans.find(p => p.id === id); if (!h) return; const n = this.nation(id), me = n ? this.nations.indexOf(n) : -1;
    if (order.kind === "ready") { if (this.phase === "matchover" && this.timer > 0) return; h.ready = this.phase === "lobby" ? !h.ready : true; if (n) n.ready = true; this.ready(); return; }
    if (order.kind === "lobby") { if (order.what === "cpus") this.setCpus(this.cpus + order.dir); else this.setLength(this.length + order.dir); return; }
    if (!n || n.gone) return; const dot = (at: number) => Number.isInteger(at) && at >= 0 && at < this.owner.length, country = (c: number) => Number.isInteger(c) && c >= 0 && c < this.world.countries.length;
    if (order.kind === "pick") { if (this.phase === "pick" && !n.ready && dot(order.at)) this.pick(n, this.world.country[order.at]); return; }
    if (this.phase !== "playing") return;
    if (order.kind === "go") { if (!country(order.to)) return; const a = this.armies.find(k => k.id === order.army && k.owner === me); if (a) this.order(a, order.to, order.share); else this.go(me, order.to, -1, order.share); }
    else if (order.kind === "build") this.build(me, order.what); else if (order.kind === "place") { if (dot(order.at)) this.place(me, order.at); } else if (order.kind === "train") this.train(me, order.what);
  }
  private say(n: Nation, text: string, seconds = 5) { n.say = text; n.sayFor = seconds; n.sayId++; }
  private no(me: number, text: string) { this.say(this.nations[me], text); this.happened.push({ n: "no", who: me }); return false; }
  private tell(text: string, who: number) { this.news.push({ text, who }); if (this.news.length > 3) this.news.shift(); }
  private pick(n: Nation, c: number) {
    const w = this.world; if (w.countries[c].dots.length < 7) { this.say(n, `${w.countries[c].name} is too small to start in.`); return; }
    // Computer nations make room; people don't.
    for (const o of this.nations) if (o !== n && !o.cpu && (o.start === c || w.countries[c].next.includes(o.start))) { this.say(n, `Too close to ${o.name}.`); return; }
    n.start = c; for (const o of this.nations) if (o.cpu && (o.start === c || w.countries[c].next.includes(o.start))) o.start = this.freeSpot(o);
    this.say(n, `Start in ${w.countries[c].name}.`);
  }
  has(me: number, what: Building) { return this.houses.some(h => h.owner === me && h.what === what); }
  /** What the next one costs: every further building of a kind costs a bit more. */
  price(me: number, what: Building | Unit) { const have = what in MAKES || what === "hq" ? 0 : this.houses.filter(h => h.owner === me && h.what === what).length; return COST[what].map(v => Math.round(v * (1 + have * 0.3))); }
  private pays(me: number, cost: number[], what: string) {
    const n = this.nations[me], short = cost.findIndex((v, i) => n.stock[i] < v);
    if (short >= 0) return this.no(me, `${what}: you need ${Math.ceil(cost[short] - n.stock[short])} more ${RES[short]}.`);
    cost.forEach((v, i) => { n.stock[i] -= v; }); return true;
  }
  open(me: number, what: Building) { return what === "hq" ? !this.has(me, "hq") : STEPS.slice(0, this.nations[me].step + 1).some(s => s.open.includes(what)); }

  build(me: number, what: Building): boolean {
    const n = this.nations[me]; if (!(what in HOUSE_HP)) return false;
    if (what !== "hq" && !this.has(me, "hq")) return this.no(me, "Rebuild your headquarters first.");
    if (!this.open(me, what)) return this.no(me, what === "hq" ? "You have a headquarters." : "Not yet. Take more land first.");
    if (n.done) return this.no(me, `Place your ${NAMES[n.done]} first: tap one of your lands.`);
    if (n.making) return this.no(me, `Still building the ${NAMES[n.making.what]}.`);
    if (!this.pays(me, this.price(me, what), NAMES[what])) return false;
    n.making = { what, left: TIME[what], all: TIME[what] }; this.happened.push({ n: "making", who: me, what }); this.say(n, `${NAMES[what]}: ${ABOUT[what]} Ready in ${TIME[what]} seconds.`, TIME[what]); return true;
  }
  /** Countries where the building in your hand does the most good, best first. */
  good(me: number, what: Building): number[] {
    const w = this.world, held = w.countries.map((_, c) => c).filter(c => this.holder[c] === me), count = (c: number) => this.houses.filter(h => h.c === c).length;
    const foe = (c: number) => [...w.countries[c].next, ...w.countries[c].sea.map(s => s.to)].filter(b => this.holder[b] >= 0 && this.holder[b] !== me).length, edge = (c: number) => w.countries[c].next.filter(b => this.holder[b] !== me).length;
    if (what === "hq" && !held.length) return [...new Set(this.owner.reduce<number[]>((all, o, l) => { if (o === me) all.push(w.country[l]); return all; }, []))];
    const list = held.filter(c => count(c) < PER_COUNTRY && !(what !== "hq" && what !== "barracks" && what !== "factory" && this.houses.some(h => h.c === c && h.what === what)));
    if (what === "works") return list.sort((a, b) => w.countries[b].dots.length - w.countries[a].dots.length);
    if (what === "tower") return list.filter(c => edge(c) > 0).sort((a, b) => foe(b) * 3 + edge(b) - foe(a) * 3 - edge(a));
    return list.sort((a, b) => foe(b) * 2 + edge(b) + count(a) - foe(a) * 2 - edge(a) - count(b));
  }
  place(me: number, at: number): boolean {
    const n = this.nations[me], w = this.world, what = n.done, c = w.country[at]; if (!what) return this.no(me, "Nothing to place. Choose a building first.");
    if (this.owner[at] !== me) return this.no(me, "Place it on your own land.");
    if (this.holder[c] !== me && what !== "hq") return this.no(me, `Take ${w.countries[c].name} first.`);
    const here = this.houses.filter(h => h.c === c);
    if ((what === "works" || what === "tower") && here.some(h => h.what === what)) return this.no(me, `${w.countries[c].name} already has a ${NAMES[what]}.`);
    if (here.length >= PER_COUNTRY) return this.no(me, `${w.countries[c].name} is full.`);
    // A finger is not that exact: the nearest free dot of this land that is yours.
    const free = (l: number) => this.owner[l] === me && !this.houses.some(h => w.farLand(h.at, l) < 2.4), spot = free(at) ? at : w.countries[c].dots.filter(free).sort((a, b) => w.farLand(a, at) - w.farLand(b, at))[0];
    if (spot === undefined) return this.no(me, "No room there. Tap another land.");
    n.done = null; this.houses.push({ id: this.ids++, at: spot, c, what, owner: me, hp: HOUSE_HP[what], age: 0, queue: [], left: 0, shot: 0 }); this.happened.push({ n: "built", at: w.land[spot], who: me, what });
    if (what === "works") this.say(n, `Works in ${w.countries[c].name}: ${RES[w.countries[c].gives]} comes in faster.`);
    else if (what === "barracks") this.say(n, "Barracks built. Tap Soldiers to train a squad.");
    else if (what === "factory") this.say(n, "Tank factory built. Tap Tank to build one.");
    else if (what === "tower") this.say(n, `The tower guards ${w.countries[c].name}.`);
    if (n.step === 1 && what === "works") this.unlock(me, 2); else if (n.step === 2 && what === "barracks") this.unlock(me, 3);
    return true;
  }
  private unlock(me: number, step: number) { const n = this.nations[me]; if (n.step >= step) return; n.step = step; this.say(n, STEPS[step].say, 8); this.happened.push({ n: "unlock", who: me }); }
  train(me: number, what: Unit): boolean {
    if (!(what in MAKES)) return false; const made = this.houses.filter(h => h.owner === me && h.what === MAKES[what] && h.age >= RISE).sort((a, b) => a.queue.length - b.queue.length)[0];
    if (!made) return this.no(me, `${NAMES[what]} come from a ${NAMES[MAKES[what]]}. Build one first.`);
    if (made.queue.length >= QUEUE) return this.no(me, `The ${NAMES[MAKES[what]]} is busy.`);
    if (!this.pays(me, COST[what], NAMES[what])) return false;
    if (!made.queue.length) made.left = TIME[what]; made.queue.push(what); if (!this.nations[me].say) this.say(this.nations[me], `${NAMES[what]}: ${ABOUT[what]}`, 4); return true;
  }

  /** The shortest way from one country to another: rather through your own land, then free land, then somebody else's. Null when there is none; while the borders are closed nobody else's land is on any way. */
  route(me: number, from: number, to: number): number[] | null {
    if (from === to) return []; const w = this.world, closed = this.truce > 0, cost = new Map<number, number>([[from, 0]]), back = new Map<number, number>(), open = [from];
    const foreign = (c: number) => this.holder[c] >= 0 && this.holder[c] !== me || (closed && w.countries[c].dots.some(l => this.owner[l] >= 0 && this.owner[l] !== me));
    while (open.length) {
      let i = 0; for (let k = 1; k < open.length; k++) if (cost.get(open[k])! < cost.get(open[i])!) i = k; const c = open.splice(i, 1)[0]; if (c === to) break;
      for (const b of [...w.countries[c].next, ...w.countries[c].sea.map(s => s.to)]) {
        const other = foreign(b); if (other && closed) continue;
        const d = cost.get(c)! + (this.holder[b] === me ? 1 : other ? 5 : 2.5) + (w.countries[c].next.includes(b) ? 0 : 3); if (d < (cost.get(b) ?? Infinity)) { cost.set(b, d); back.set(b, c); if (!open.includes(b)) open.push(b); }
      }
    }
    if (!back.has(to)) return null; const path = [to]; for (let k = back.get(to)!; k !== from; k = back.get(k)!) path.push(k); return path.reverse();
  }
  /** Sends the army that stands in `from` to a country, or with -1 whichever is nearest. Land on the way that is not yours is taken first. */
  go(me: number, to: number, from: number, share: number): boolean {
    const mine = this.armies.filter(a => a.owner === me); if (!mine.length) return this.no(me, this.has(me, "barracks") ? "You have no army. Tap Soldiers to train one." : "You have no army. Build a barracks.");
    let best: Army | null = null, most = Infinity;
    for (const a of mine) { if (a.moving || (from >= 0 && a.c !== from)) continue; const path = a.c === to ? [] : this.route(me, a.c, to), far = path ? path.length - strength(a.units) / 1000 : Infinity; if (far < most) { most = far; best = a; } }
    if (!best) { const a = mine.find(k => !k.moving && (from < 0 || k.c === from)); if (!a) return this.no(me, "That army is on its way."); best = a; }
    return this.order(best, to, share);
  }
  /** Gives one army a new place to go. An army on its way finishes its step first. */
  order(a: Army, to: number, share: number): boolean {
    const me = a.owner, n = this.nations[me], w = this.world, start = a.moving ? a.path[0] : a.c;
    if (to === start) { if (a.moving && a.path.length === 1) { this.say(n, `It is already on its way to ${w.countries[to].name}.`, 3); return true; } if (a.moving || a.path.length) { a.path = a.moving ? [start] : []; this.say(n, `The army stops in ${w.countries[to].name}.`, 3); return true; } return this.no(me, `This army is in ${w.countries[to].name}. Tap the land it should go to.`); }
    const path = this.route(me, start, to);
    if (!path) return this.no(me, this.truce > 0 ? `Borders open in ${Math.ceil(this.truce)} seconds. Take free land first.` : "No way there.");
    const k = Math.max(0.1, Math.min(1, share)), part = [Math.min(a.units[SOLDIER], Math.round(a.units[SOLDIER] * k)), Math.min(a.units[TANK], Math.round(a.units[TANK] * k))];
    if (!a.moving && k < 1 && strength(part) > 0 && (part[0] < a.units[0] || part[1] < a.units[1])) { a.units[0] -= part[0]; a.units[1] -= part[1]; a = { ...a, id: this.ids++, units: part, take: 0, hot: 0 }; this.armies.push(a); }
    if (a.moving) { a.path = [start, ...path]; return true; }
    a.path = path; a.free = true; this.hop(a); this.happened.push({ n: a.sea ? "sail" : "march", at: w.land[w.countries[a.c].mid], who: me, c: to });
    const owner = this.nations[this.holder[to]]; if (owner && owner !== n && !owner.cpu) this.say(owner, `${n.name} is marching on ${w.countries[to].name}!`, 6);
    return true;
  }
  /** Starts the next step of an army's way. */
  private hop(a: Army) {
    const w = this.world, to = a.path[0], sea = w.countries[a.c].next.includes(to) ? null : w.countries[a.c].sea.find(s => s.to === to)?.path ?? null;
    a.moving = true; a.free = false; a.t = 0; a.sea = sea; a.len = sea ? 4 + sea.length * 0.7 : Math.min(9, 2.5 + w.farLand(w.countries[a.c].mid, w.countries[to].mid) * 0.35);
  }
  private arrive(a: Army) {
    const w = this.world, from = a.c, to = a.path.shift()!; a.c = to; a.sea = null; a.t = 0; a.take = 0; a.moving = false;
    const mid = w.countries[from].mid; let near = Infinity; for (const l of w.countries[to].dots) { const d = w.farLand(l, mid); if (d < near) { near = d; a.entered = l; } }
    if (a.path.length) { if (this.truce > 0 && w.countries[a.path[0]].dots.some(l => this.owner[l] >= 0 && this.owner[l] !== a.owner)) a.path = []; else if (this.holder[to] === a.owner) this.hop(a); return; }
    const same = this.armies.find(b => b !== a && b.owner === a.owner && b.c === to && !b.moving && !b.path.length);
    if (same) { same.units[0] += a.units[0]; same.units[1] += a.units[1]; a.units = [0, 0]; }
  }

  // ── Time ──
  step(dt: number) {
    if (this.phase === "lobby") return;
    if (this.phase === "matchover") { this.timer -= dt; return; }
    for (const n of this.nations) if (n.sayFor > 0 && (n.sayFor -= dt) <= 0) n.say = "";
    if (this.phase === "pick") { this.timer -= dt; if (this.timer <= 0) this.startWar(); return; }
    const before = this.clock, truce = this.truce; this.clock -= dt; this.time += dt;
    if (this.clock < 10 && Math.ceil(before) !== Math.ceil(this.clock) && this.clock > 0) this.happened.push({ n: "hurry" });
    if (truce > 0 && this.truce <= 0) { this.happened.push({ n: "open" }); this.tell("The borders are open.", -1); for (const n of this.nations) if (!n.gone) this.say(n, "The borders are open. Watch your neighbours.", 6); }
    this.nations.forEach((n, me) => {
      if (n.gone) return; n.income.forEach((v, i) => { n.stock[i] += v * dt; });
      if (n.making && (n.making.left -= dt) <= 0) { n.done = n.making.what; n.making = null; this.happened.push({ n: "ready", who: me, what: n.done }); this.say(n, `${NAMES[n.done]} ready. Tap one of your lands to place it.`, 8); }
      if (n.step === 0 && (n.lands >= 2 || this.time > 15)) this.unlock(me, 1); else if (n.step === 1 && this.time > 45) this.unlock(me, 2); else if (n.step === 2 && this.time > 80) this.unlock(me, 3);
    });
    for (const h of this.houses) {
      h.age += dt; h.shot = Math.max(0, h.shot - dt); if (!h.queue.length || h.age < RISE) continue;
      if ((h.left -= dt) <= 0) { const what = h.queue.shift()!; this.join(h.owner, h.c, what === "soldier" ? [SQUAD.soldier, 0] : [0, SQUAD.tank], h.at); this.happened.push({ n: "unit", at: this.world.land[h.at], who: h.owner, what }); if (h.queue.length) h.left = TIME[h.queue[0]]; }
    }
    for (const a of this.armies) {
      if (a.moving) { if ((a.t += dt / a.len) >= 1) this.arrive(a); }
      // An army with further to go moves on as soon as the land it stands in is its nation's.
      else if (a.path.length && this.holder[a.c] === a.owner && !this.armies.some(b => b.c === a.c && b.owner !== a.owner && !b.moving)) this.hop(a);
    }
    this.armies = this.armies.filter(a => a.units[0] + a.units[1] > 0);
    this.tick += dt; if (this.tick < 0.1) return; const gone = this.tick; this.tick = 0;
    this.battles(gone);
    this.nations.forEach((n, i) => { if (n.cpu && !n.gone && (n.think -= gone) <= 0) { n.think = 1.2 + this.rnd() * 1.6; this.decide(i); } });
    this.count(); this.judge();
  }
  /** New units join the army that stands in their country, or become one. */
  private join(owner: number, c: number, units: number[], at: number) {
    const a = this.armies.find(k => k.owner === owner && k.c === c && !k.moving && !k.path.length);
    if (a) { a.units[0] += units[0]; a.units[1] += units[1]; } else this.armies.push({ id: this.ids++, owner, c, units, path: [], moving: false, free: false, t: 0, len: 0, sea: null, take: 0, entered: at, hot: 0 });
  }

  /** Everything that happens where armies stand: they fight each other and towers, and whoever stands alone takes the land dot by dot. */
  private battles(dt: number) {
    const here = new Map<number, Army[]>(); for (const a of this.armies) { a.hot = Math.max(0, a.hot - dt); if (!a.moving) { const list = here.get(a.c); if (list) list.push(a); else here.set(a.c, [a]); } }
    for (const [c, list] of here) {
      const towers = this.truce > 0 ? [] : this.houses.filter(h => h.c === c && h.what === "tower" && h.age >= RISE), sides = new Set([...list.map(a => a.owner), ...towers.map(h => h.owner)]);
      if (sides.size > 1 && this.truce <= 0) this.fight(c, list, towers, [...sides], dt); else for (const who of new Set(list.map(a => a.owner))) this.take(c, list.filter(a => a.owner === who), dt);
    }
    this.armies = this.armies.filter(a => a.units[0] + a.units[1] > 0);
  }
  private fight(c: number, list: Army[], towers: House[], sides: number[], dt: number) {
    // What every side has here: soldiers, tanks, and what its towers can still take.
    const w = this.world, have = sides.map(() => [0, 0, 0]), guns = sides.map(() => 0);
    for (const a of list) { const s = sides.indexOf(a.owner); have[s][SOLDIER] += a.units[SOLDIER]; have[s][TANK] += a.units[TANK]; }
    for (const h of towers) { const s = sides.indexOf(h.owner); have[s][TOWER] += h.hp; guns[s]++; }
    const hurt = sides.map(() => [0, 0, 0]);
    sides.forEach((_, s) => {
      let mass = 0; sides.forEach((_, o) => { if (o !== s) mass += have[o][SOLDIER] * HP[SOLDIER] + have[o][TANK] * HP[TANK] + have[o][TOWER]; }); if (mass <= 0) return;
      sides.forEach((_, o) => { if (o === s) return; for (let t = 0; t < 3; t++) { const share = have[o][t] * (t === TOWER ? 1 : HP[t]) / mass; hurt[o][t] += (have[s][SOLDIER] * HIT[SOLDIER][t] + have[s][TANK] * HIT[TANK][t] + guns[s] * HIT[TOWER][t]) * share * dt; } });
    });
    sides.forEach((who, s) => {
      for (const t of [SOLDIER, TANK]) { if (hurt[s][t] <= 0 || have[s][t] <= 0) continue; const left = Math.max(0, 1 - hurt[s][t] / HP[t] / have[s][t]); for (const a of list) if (a.owner === who) { a.units[t] *= left; if (a.units[t] < (t === SOLDIER ? 0.5 : 0.2)) a.units[t] = 0; a.hot = 1.5; } }
      for (const h of towers) if (h.owner === who && hurt[s][TOWER] > 0) { h.hp -= hurt[s][TOWER] / guns[s]; if (h.hp <= 0) { this.lostTower.set(c, { who, at: this.time }); this.destroy(h); } }
      if (guns[s]) for (const h of towers) if (h.owner === who && h.shot <= 0 && h.hp > 0) { h.shot = 0.7; this.happened.push({ n: "shot", at: w.land[h.at], who, c }); }
      if (list.some(a => a.owner === who) && !list.some(a => a.owner === who && a.units[0] + a.units[1] > 0)) this.lostArmy.set(c, { who, at: this.time });
    });
    if (this.time - (this.heat.get(c) ?? -9) > 0.45) { this.heat.set(c, this.time); this.happened.push({ n: "fight", at: w.land[w.countries[c].mid], c, what: list.some(a => a.units[TANK] > 0) ? "tank" : "soldier" }); }
  }
  private take(c: number, list: Army[], dt: number) {
    const w = this.world, me = list[0].owner, a = list[0], dots = w.countries[c].dots, truce = this.truce > 0;
    let open = 0, free = 0; for (const l of dots) if (this.owner[l] !== me && !(truce && this.owner[l] >= 0)) { open++; if (this.owner[l] < 0) free++; }
    if (!open) { a.take = 0; return; }
    let power = 0; for (const k of list) power += k.units[SOLDIER] + k.units[TANK] * 3;
    a.take += Math.min(14, 1.4 + power * 0.11) * (free === open ? 1.5 : 1) * dt; let n = Math.floor(a.take); if (n < 1) return; a.take -= n;
    const next: { l: number; s: number }[] = [];
    for (const l of dots) { if (this.owner[l] === me || (truce && this.owner[l] >= 0)) continue; let k = 0; for (const b of w.ways[l]) if (this.owner[b] === me) k++; next.push({ l, s: (k ? -k : 20 + w.farLand(l, a.entered)) + this.rnd() * 0.8 + (this.houses.some(h => h.at === l) ? 100 : 0) }); }
    next.sort((x, y) => x.s - y.s);
    for (const { l } of next) { if (n-- < 1) break; this.give(l, me); this.happened.push({ n: "take", at: w.land[l], who: me }); }
  }
  private give(at: number, to: number) {
    const from = this.owner[at]; if (from >= 0) this.nations[from].land--; this.owner[at] = to; if (to >= 0) this.nations[to].land++;
    const h = this.houses.find(k => k.at === at); if (h && h.owner !== to) this.destroy(h);
  }
  private destroy(h: House) {
    const i = this.houses.indexOf(h); if (i < 0) return; this.houses.splice(i, 1); const n = this.nations[h.owner], w = this.world; this.happened.push({ n: "burst", at: w.land[h.at], who: h.owner, what: h.what });
    if (h.what === "hq" && !n.gone) { n.making = null; n.done = null; this.say(n, "Your headquarters is gone! Rebuild it to build again.", 8); this.tell(`${n.name} lost the headquarters.`, h.owner); }
  }
  /** What is left of a beaten nation goes to whoever beat it. */
  private falls(who: number, by: number) {
    const n = this.nations[who]; if (n.gone) return; this.owner.forEach((o, l) => { if (o === who) this.give(l, by); });
    n.gone = ++this.fallen; n.land = 0; n.lands = 0; n.making = null; n.done = null; for (const h of this.houses.filter(h => h.owner === who)) this.destroy(h); this.armies = this.armies.filter(a => a.owner !== who);
    if (by >= 0) { const o = this.nations[by]; n.stock.forEach((v, i) => { o.stock[i] += v / 2; }); this.say(o, `You beat ${n.name}!`); } n.stock = [0, 0, 0, 0];
    this.tell(`${n.name} is beaten.`, who); this.happened.push({ n: "fallen", who, at: this.world.land[this.world.countries[n.start].mid] });
  }
  private count() {
    const w = this.world, N = this.nations.length, tally = new Int16Array(w.countries.length * N);
    for (const n of this.nations) { n.land = 0; n.lands = 0; n.income = [0, 0, 0, 0]; }
    for (let l = 0; l < this.owner.length; l++) { const o = this.owner[l]; if (o >= 0) { this.nations[o].land++; tally[w.country[l] * N + o]++; } }
    w.countries.forEach((c, i) => {
      let now = -1; for (let o = 0; o < N; o++) if (tally[i * N + o] * 2 > c.dots.length) now = o;
      const was = this.holder[i]; this.holder[i] = now; if (now >= 0) { const n = this.nations[now]; n.lands++; n.income[c.gives] += yields(c.dots.length) * (this.houses.some(h => h.c === i && h.what === "works" && h.owner === now && h.age >= RISE) ? WORKS : 1); }
      if (now !== was && this.time > 0) this.changed(i, was, now);
    });
    // Whoever lost the headquarters still gets half of what a nation earns by itself, so there is a way back.
    this.nations.forEach((n, i) => { if (!n.gone) BASE.forEach((v, k) => { n.income[k] += this.has(i, "hq") ? v : v / 2; }); n.best = Math.max(n.best, n.land); });
  }
  /** A country has a new holder: says who won it, and tells the loser why. */
  private changed(c: number, was: number, now: number) {
    const w = this.world, name = w.countries[c].name, gives = RES[w.countries[c].gives];
    if (now >= 0) { this.happened.push({ n: "won", who: now, c, at: w.land[w.countries[c].mid] }); const n = this.nations[now]; if (!n.say || n.sayFor < 2) this.say(n, `${name} is yours: more ${gives}.`, 4); }
    if (was < 0 || this.nations[was].gone) return;
    const army = this.lostArmy.get(c), tower = this.lostTower.get(c), fresh = (k?: { who: number; at: number }) => k && k.who === was && this.time - k.at < 40;
    const why = fresh(tower) ? "its tower was broken" : fresh(army) ? "your army there was beaten" : "no army was there";
    this.say(this.nations[was], `You lost ${name}: ${why}.`, 7); this.happened.push({ n: "lost", who: was, c, at: w.land[w.countries[c].mid] });
    if (now >= 0) this.tell(`${this.nations[was].name} lost ${name}: ${why.replace("your army", "the army")}.`, was);
  }
  private judge() {
    this.nations.forEach((n, i) => { if (!n.gone && n.land === 0 && !this.armies.some(a => a.owner === i)) { const by = this.ranking().find(o => o !== n && !o.gone); this.falls(i, by ? this.nations.indexOf(by) : -1); } });
    const alive = this.nations.filter(n => !n.gone), top = this.ranking()[0];
    if (alive.length <= 1) this.end(top, "Nobody else is left"); else if (top.land >= this.owner.length * RULE) this.end(top, "Rules most of the Earth"); else if (this.clock <= 0) this.end(top, "Has the most land");
  }
  ranking() { return [...this.nations].sort((a, b) => (a.gone ? 1 : 0) - (b.gone ? 1 : 0) || b.land - a.land || b.gone - a.gone); }
  private end(n: Nation, how: string) { this.phase = "matchover"; this.timer = 5; this.winner = this.nations.indexOf(n); this.how = how; for (const h of this.humans) h.ready = false; this.happened.push({ n: "win", who: this.winner }); }

  /** The country a nation rules from: where its headquarters stands, or else its biggest one. */
  homeCountry(n: Nation) {
    const me = this.nations.indexOf(n), hq = this.houses.find(h => h.owner === me && h.what === "hq"); if (hq) return hq.c; if (this.phase === "pick") return n.start;
    let best = n.start, most = 0; this.world.countries.forEach((c, i) => { if (this.holder[i] === me && c.dots.length > most) { most = c.dots.length; best = i; } }); return best;
  }
  /** The land number a nation's name stands on. */
  home(n: Nation) { const me = this.nations.indexOf(n), hq = this.houses.find(h => h.owner === me && h.what === "hq"); return hq ? hq.at : this.world.countries[this.homeCountry(n)].mid; }

  // ── Computer nations ──
  private decide(me: number) {
    const n = this.nations[me], w = this.world, C = w.countries, any = <T>(a: T[]) => a[Math.floor(this.rnd() * a.length)], truce = this.truce > 0;
    const around = (c: number) => [...C[c].next, ...C[c].sea.map(s => s.to)], held = C.map((_, c) => c).filter(c => this.holder[c] === me), count = (what: Building) => this.houses.filter(h => h.owner === me && h.what === what).length;
    const foes = (c: number) => { let s = 0; for (const a of this.armies) if (a.owner !== me && (a.moving ? a.path[0] === c : a.c === c)) s += strength(a.units); for (const h of this.houses) if (h.c === c && h.owner !== me && h.what === "tower") s += 22; return s; };
    const waiting = (what: Building) => this.houses.filter(h => h.owner === me && h.what === what).reduce((s, h) => s + h.queue.length, 0);
    // Buildings: first what brings resources, then soldiers, then a tower where a neighbour stands.
    if (n.done) { const spots = this.good(me, n.done); if (spots.length) { const c = n.done === "works" || n.done === "tower" ? spots[0] : any(spots.slice(0, 3)), dots = C[c].dots.filter(l => this.owner[l] === me); this.place(me, any(dots)); } }
    else if (!n.making) {
      const can = (what: Building) => this.open(me, what) && this.price(me, what).every((v, i) => n.stock[i] >= v);
      if (!this.has(me, "hq")) { if (can("hq")) this.build(me, "hq"); }
      else {
        const works = this.good(me, "works").length, border = this.good(me, "tower").filter(c => around(c).some(b => this.holder[b] >= 0 && this.holder[b] !== me));
        const want: Building[] = []; if (works && count("works") < 1) want.push("works"); if (!count("barracks")) want.push("barracks"); if (works && count("works") < 2) want.push("works");
        if (!count("factory") && n.income[2] > 0.5 && n.stock[2] > 60) want.push("factory"); if (!truce && border.length && count("tower") < 1 + held.length / 5) want.push("tower"); if (works && count("works") < 2 + held.length / 3) want.push("works"); if (count("barracks") < Math.min(4, 1 + Math.floor(n.stock[1] / 150)) && waiting("barracks") >= count("barracks")) want.push("barracks"); if (count("factory") && count("factory") < Math.min(3, 1 + Math.floor(Math.min(n.stock[2] / 150, n.stock[3] / 60))) && waiting("factory") >= count("factory")) want.push("factory");
        const what = want.find(k => this.open(me, k)); if (what && can(what)) this.build(me, what);
      }
    }
    // Units: soldiers as long as there is food, tanks once there is a factory.
    if (count("factory") && waiting("factory") < count("factory") * 2 && COST.tank.every((v, i) => n.stock[i] >= v)) this.train(me, "tank");
    if (count("barracks") && waiting("barracks") < count("barracks") * 2 && n.stock[1] >= COST.soldier[1] + (n.making || n.done ? 0 : 10)) this.train(me, "soldier");
    // Armies: finish the land you stand in, then free land, then a neighbour who is weaker; help where somebody walked in.
    const standing = this.armies.filter(a => a.owner === me && !a.moving && !a.path.length), busy = new Set(this.armies.filter(a => a.owner === me && a.path.length).map(a => a.path[a.path.length - 1]));
    for (const a of standing) {
      const s = strength(a.units), here = foes(a.c);
      if (here > 0 && !truce) { if (here > s * 1.6) { const back = around(a.c).filter(b => this.holder[b] === me && foes(b) === 0); if (back.length) this.go(me, any(back), a.c, 1); } continue; }
      if (C[a.c].dots.some(l => this.owner[l] !== me && (!truce || this.owner[l] < 0))) continue;
      const invaded = held.filter(c => c !== a.c && foes(c) > 0 && !busy.has(c) && foes(c) < s * 1.3).sort((x, y) => w.farLand(C[x].mid, C[a.c].mid) - w.farLand(C[y].mid, C[a.c].mid))[0];
      if (invaded !== undefined && !truce && this.route(me, a.c, invaded)) { busy.add(invaded); this.go(me, invaded, a.c, 1); continue; }
      const near = around(a.c).filter(b => !busy.has(b)), free = near.filter(b => this.holder[b] < 0 && C[b].dots.every(l => this.owner[l] < 0 || this.owner[l] === me) && !this.armies.some(k => k.owner !== me && k.c === b && truce));
      if (free.length) { const to = free.sort((x, y) => C[y].dots.length + (C[y].gives === n.income.indexOf(Math.min(...n.income)) ? 25 : 0) - C[x].dots.length - (C[x].gives === n.income.indexOf(Math.min(...n.income)) ? 25 : 0) + (this.rnd() - 0.5) * 20)[0]; busy.add(to); this.go(me, to, a.c, free.length > 1 && a.units[0] >= 12 ? 0.5 : 1); continue; }
      if (truce) { const edge = this.frontier(me, a.c); if (edge >= 0 && edge !== a.c) this.go(me, edge, a.c, 1); continue; }
      const weak = near.filter(b => this.holder[b] !== me && this.holder[b] >= 0).map(b => ({ b, f: foes(b) })).sort((x, y) => x.f - y.f)[0];
      if (weak && s > Math.max(8, weak.f * 1.5)) { busy.add(weak.b); this.go(me, weak.b, a.c, weak.f === 0 && s > 16 ? 0.6 : 1); continue; }
      const edge = this.frontier(me, a.c); if (edge >= 0 && edge !== a.c && this.rnd() < 0.5) this.go(me, edge, a.c, 1);
    }
  }
  /** The nearest country of mine that touches land which is not mine: where an army is of use. */
  private frontier(me: number, from: number) {
    const w = this.world, seen = new Set([from]), list = [from];
    for (const c of list) { const near = [...w.countries[c].next, ...w.countries[c].sea.map(s => s.to)]; if (near.some(b => this.holder[b] !== me)) return c; for (const b of near) if (!seen.has(b)) { seen.add(b); list.push(b); } }
    return -1;
  }

  /** The one thing that is worth doing now, for the line on the phone. */
  next(me: number): string {
    const n = this.nations[me], w = this.world, mine = this.armies.filter(a => a.owner === me), can = (what: Building | Unit) => this.price(me, what).every((v, i) => n.stock[i] >= v);
    if (n.done) return `Place your ${NAMES[n.done]}: tap one of your lands.`;
    if (!this.has(me, "hq")) return can("hq") ? "Rebuild your headquarters." : "Save 150 gold for a new headquarters.";
    if (n.lands < 2 && mine.length) return "Tap a land next to yours: your army takes it.";
    if (n.making) return `Building the ${NAMES[n.making.what]}. Send your army on meanwhile.`;
    if (n.step >= 1 && !this.has(me, "works")) return can("works") ? "Build a Works: more of what your land gives." : "Save gold for a Works.";
    if (n.step >= 2 && !this.has(me, "barracks")) return can("barracks") ? "Build a Barracks to train soldiers." : "Save gold for a Barracks.";
    if (this.has(me, "barracks") && can("soldier") && !this.houses.some(h => h.owner === me && h.queue.length)) return "Train soldiers: tap Soldiers.";
    const border = w.countries.findIndex((c, i) => this.holder[i] === me && c.next.some(b => this.holder[b] >= 0 && this.holder[b] !== me) && !this.houses.some(h => h.c === i && h.what === "tower"));
    if (n.step >= 3 && this.truce <= 0 && border >= 0 && can("tower")) return `${w.countries[border].name} touches an enemy: a Tower would guard it.`;
    if (n.step >= 3 && !this.has(me, "factory") && can("factory")) return "Build a Tank factory: tanks break towers.";
    if (this.truce > 0) return "Take free land before the borders open.";
    return "Take more land. 60% of the Earth wins.";
  }

  // ── What others see ──
  private share(n: Nation) { return Math.round(n.land / this.owner.length * 1000) / 10; }
  snapshot() {
    return { phase: this.phase, clock: Math.max(0, Math.ceil(this.clock)), timer: Math.max(0, Math.ceil(this.timer)), truce: Math.ceil(this.truce), cpus: this.cpuCount, minutes: LENGTHS[this.length], how: this.how, winner: this.nations[this.winner] ?? null, news: this.news.map(k => ({ text: k.text, color: this.nations[k.who]?.color ?? "" })),
      humans: this.humans.map(h => ({ ...h })), nations: this.ranking().map(n => ({ id: n.id, name: n.name, color: n.color, cpu: n.cpu, share: this.share(n), lands: n.lands, gone: n.gone > 0, ready: n.ready, place: this.phase === "pick" ? this.world.countries[n.start].name : "" })) };
  }
  status(id: string, map: boolean) {
    const n = this.nation(id), me = n ? this.nations.indexOf(n) : -1, h = this.humans.find(p => p.id === id), pct = (left: number, all: number) => Math.round((1 - left / all) * 100);
    const made = (what: Unit) => { const list = this.houses.filter(k => k.owner === me && k.what === MAKES[what]), first = list.filter(k => k.queue.length).sort((a, b) => a.left - b.left)[0]; return [list.length, list.reduce((s, k) => s + k.queue.filter(u => u === what).length, 0), first ? pct(first.left, TIME[what]) : 0]; };
    return { playerId: id, phase: this.phase, me, ready: h?.ready || n?.ready || false, clock: Math.max(0, Math.ceil(this.phase === "playing" ? this.clock : this.timer)), truce: Math.ceil(this.truce), cpus: this.cpuCount, minutes: LENGTHS[this.length],
      nations: this.nations.map(o => ({ name: o.name, color: o.color, share: this.share(o), gone: o.gone > 0, start: o.start })), place: n ? this.ranking().indexOf(n) + 1 : 0, winner: this.winner,
      stock: n ? n.stock.map(Math.floor) : [0, 0, 0, 0], income: n ? n.income.map(v => Math.round(v * 10) / 10) : [0, 0, 0, 0], lands: n?.lands ?? 0, say: n?.say ?? "", sayId: n?.sayId ?? 0,
      hq: n ? this.has(me, "hq") : false, open: n ? (["hq", "works", "barracks", "tower", "factory"] as Building[]).filter(k => this.open(me, k)) : [], making: n?.making ? [n.making.what, pct(n.making.left, n.making.all)] as [Building, number] : null, done: n?.done ?? null,
      price: n ? { hq: this.price(me, "hq"), works: this.price(me, "works"), barracks: this.price(me, "barracks"), tower: this.price(me, "tower"), factory: this.price(me, "factory"), soldier: COST.soldier, tank: COST.tank } : COST,
      units: n ? { soldier: made("soldier"), tank: made("tank") } : { soldier: [0, 0, 0], tank: [0, 0, 0] }, next: n && !n.gone && this.phase === "playing" ? this.next(me) : "", good: n?.done ? this.good(me, n.done).slice(0, 4) : [],
      ...(map ? { map: packMap(this.owner), houses: this.houses.map(k => [k.at, ["hq", "works", "barracks", "tower", "factory"].indexOf(k.what), k.owner, k.age < RISE ? 0 : 1]) } : {}),
      armies: this.armies.map(a => [a.id, a.owner, a.c, Math.ceil(a.units[0]), Math.ceil(a.units[1]), a.moving ? a.path[0] : -1, Math.round(a.t * 100), a.hot > 0 ? 1 : 0, a.path.length ? a.path[a.path.length - 1] : -1, a.sea ? 1 : 0]) };
  }
}
export type DotsStatus = Omit<ReturnType<DotsEngine["status"]>, "map" | "houses"> & { map?: string; houses?: number[][]; lead?: boolean };
