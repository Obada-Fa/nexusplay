// Players made of code for Clay Crew: they press the same three buttons as a phone, and nothing else.
import { CrewEngine, midX, midY } from '../src/lib/crew/engine.ts';
export function rng(seed = 7) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
const over = (a, aw, b, bw) => a + aw > b + 1e-3 && b + bw > a + 1e-3;

export class Bots {
  constructor(room, n, seed = 7) {
    this.g = new CrewEngine(rng(seed)); this.n = n; this.falls = 0;
    for (let i = 0; i < n; i++) this.g.add({ id: `p${i}`, name: `P${i}`, color: '#3B9DFF' });
    this.g.start(room); while (this.g.phase === 'ready') this.g.step(); this.g.events = []; if (n > 4 && !this.g.level.mode) this.flat();
  }
  a(i) { return this.g.actors[i]; }
  get all() { return this.g.actors.map((_, i) => i); }
  /** Who is furthest right goes first. */
  front(list = this.all) { return [...list].sort((p, q) => midX(this.a(q)) - midX(this.a(p))); }
  press(i, x = 0, jump = false, grab = false) {
    const g = this.g;
    if (g.level.mode === 'together') { for (const p of g.people) g.input(p.id, p.roles.includes('left') && x < 0 ? -1 : p.roles.includes('right') && x > 0 ? 1 : 0, p.roles.includes('jump') && jump, false); return; }
    g.input(`p${i}`, x, jump, grab);
  }
  tick() { this.g.step(); for (const e of this.g.events.splice(0)) if (e.kind === 'fall') this.falls++; if (this.g.time > 400) throw new Error('too slow'); }
  /** `act` every step until `done`; fails with what it was doing. */
  until(what, done, act = () => {}, seconds = 25) {
    for (let t = 0; t < seconds * 60; t++) { if (done()) { this.still(); return; } act(t); this.tick(); }
    throw new Error(`${what}: not in ${seconds} s. ${this.where()}`);
  }
  where() { return this.g.phase + ' ' + this.g.actors.map(a => `${midX(a).toFixed(1)},${a.y.toFixed(1)}${a.state === 'free' ? '' : a.state}`).join(' | ') + ` key ${this.g.key.used ? 'used' : this.g.key.by?.id ?? 'there'}`; }
  wait(s) { for (let t = 0; t < s * 60; t++) this.tick(); }
  still(list = this.all) { for (const i of list) this.press(i); }
  ground(x, y) { return [...this.g.solids, ...this.g.movers, ...this.g.crates].some(o => x > o.x && x < o.x + o.w && o.y + o.h <= y + 0.1 && o.y + o.h > y - 3); }
  /** One step of walking to x: jumps over holes, spikes and steps by itself. */
  towards(i, x, { near = 0.12, calm = false, hop = false } = {}) {
    const a = this.a(i), d = x - midX(a), way = Math.sign(d), g = this.g; if (!a || a.state !== 'free') return true;
    if (Math.abs(d) < near) { this.press(i); return a.on !== null; }
    const nose = way > 0 ? a.x + a.w : a.x, hole = a.on && !this.ground(nose + way * 0.12, a.y), spike = g.spikes.some(s => over(a.y, a.h, s.y, s.h) && (way > 0 ? s.x - nose : nose - s.x - s.w) < 0.7 && (way > 0 ? s.x + s.w > nose : s.x < nose));
    const step = [...g.solids, ...g.movers, ...g.crates].some(o => over(a.y, a.h, o.y, o.h) && Math.abs(way > 0 ? o.x - nose : nose - o.x - o.w) < 0.08);
    const mate = hop && g.actors.some(o => o !== a && o.state === 'free' && over(a.y, a.h, o.y, o.h) && (way > 0 ? o.x - nose : nose - o.x - o.w) > -0.3 && (way > 0 ? o.x - nose : nose - o.x - o.w) < 0.35);
    const jump = !calm && (a.on ? hole || spike || step || mate : a.vy > 0);
    this.press(i, calm && hole ? 0 : way, jump); return false;
  }
  go(i, x, o = {}) { let was = 0, stuck = 0; this.until(`go ${i} ${x}`, () => this.a(i).state !== 'free' || (Math.abs(midX(this.a(i)) - x) < (o.near ?? 0.12) && this.a(i).on !== null), () => { const a = this.a(i); stuck = a.in.x && Math.abs(a.x - was) < 0.02 ? stuck + 1 : Math.max(0, stuck - 2); was = a.x; this.towards(i, x, { ...o, hop: o.hop || stuck > 25 }); }, o.seconds); }
  /** Nobody on anybody's head any more: whoever is up there walks off, the others stand close together. */
  flat(way = 1, calm = false) { const g = this.g, up = a => g.actors.includes(a.on) || a.on === null; this.until('flat', () => !g.actors.some(a => a.state === 'free' && up(a)), () => { for (const i of this.all) { const a = this.a(i); this.press(i, up(a) ? way : !calm && g.actors.some(o => o.on === a) ? -way : 0); } }, 12); this.still(); }
  /** One after the other, in a row whose front is at x. */
  row(x, list = this.front(), o = {}) { list.forEach((i, k) => this.go(i, x - 0.98 * k, { near: 0.5, seconds: 15, ...o })); }
  /** Jumps now and steers to x in the air. */
  leap(i, x, ok = () => true) {
    const a = this.a(i); let up = false;
    this.until(`leap ${i} ${x}`, () => up && a.on !== null && ok(a), t => { const d = x - midX(a); if (!a.on) up = true; this.press(i, Math.abs(d) < 0.1 ? 0 : Math.sign(d), t < 30 && t > 0); }, 3); this.press(i);
  }
  /** Onto a friend's helmet, from the left. */
  mount(i, j, from = -1.25) {
    const low = this.a(j); this.go(i, midX(low) + from); this.wait(0.2);
    const a = this.a(i), top = () => low.y + low.h; let up = false;
    this.until(`mount ${i} on ${j}`, () => a.on === low, t => {
      const d = midX(low) - midX(a); if (!a.on) up = true;
      this.press(i, a.y > top() - 0.9 - (d < 0.9 ? 1 : 0) && up && Math.abs(d) > 0.08 ? Math.sign(d) : 0, t > 0 && t < 30);
    }, 3); this.press(i);
  }
  home(list = this.front()) {
    const { g } = this; if (!g.door.open) { const k = this.all.find(i => this.a(i) === g.key.by); if (k === undefined) throw new Error(`no key. ${this.where()}`); this.until('key to the door', () => g.door.open, t => this.towards(k, midX(g.door), { hop: t > 60 || this.n > 2 }), 25); }
    this.until('everybody to the door', () => this.g.phase === 'done', () => { for (const i of this.front(this.all.filter(i => list.includes(i)))) { const a = this.a(i); if (a.state === 'free') this.towards(i, midX(this.g.door), { near: 0.3 }); } }, 40);
  }
}
const order = b => b.front();

/** How every room can be done. */
export const WAYS = [
  b => { // Stand on me
    const [A, B, C] = order(b), many = b.n > 2; b.go(A, many ? 12.75 : 12.9); b.mount(B, A, many ? -1.3 : -1.25);
    const top = many ? C : B; if (many) b.mount(C, B, -1.4); b.leap(top, 15.7); b.go(top, 15.7); b.until('key', () => b.g.key.by, () => {}, 2);
    if (many) b.go(B, 11); b.go(A, 21.35); b.go(top, 19.6); b.mount(top, A); b.leap(top, 24.3); b.go(top, 26.75); b.home();
  },
  b => { // Tied together
    let line;
    /** Everybody over a hole, whoever stands in front first; and when somebody hangs, all the others pull. */
    const cross = (edge, far) => {
      const near = () => b.front().filter(i => midX(b.a(i)) < far), hangs = i => b.a(i).on === null && b.a(i).y < 0.04 && (Math.abs(b.a(i).vy) < 2 || b.a(i).y < -0.3);
      b.until('everybody to the edge', () => near().every((i, k) => midX(b.a(i)) > edge - 1.2 - 0.95 * k), () => near().forEach(i => b.towards(i, edge - 0.5, { calm: true, near: 0.1 })), 12); b.wait(0.3);
      b.until('everybody over the hole', () => b.all.every(i => midX(b.a(i)) > far && b.a(i).on !== null), () => {
        if (b.all.some(hangs)) { for (const k of b.all) b.press(k, 0, false, b.a(k).on !== null); return; }
        const [i, ...rest] = near(), up = b.all.filter(k => b.g.actors.includes(b.a(k).on)), over = b.front().filter(k => !near().includes(k)); if (i === undefined) { b.still(); return; }
        if (up.some(k => b.a(k).on === b.a(i))) { b.still(); for (const k of up) b.press(k, midX(b.a(k)) > far ? 1 : -1); return; }
        b.towards(i, far + 0.9); for (const k of rest) b.towards(k, edge - 0.5, { calm: true }); over.reverse().forEach((k, m) => b.towards(k, far + 0.9 + 0.9 * (m + 1), { near: 0.3, calm: true }));
      }, 45);
    };
    const more = Math.max(0, b.n - 4) * 0.9, e1 = 17.6 + more, f1 = e1 + 3, e2 = f1 + 7.8 + more; cross(9.5, 12.4); cross(e1, f1); b.until('flag', () => b.g.flag === 0, () => { for (const k of b.all) b.towards(k, e2 - 0.8, { calm: true }); }, 10);
    line = b.front(); const [A, B] = line; b.until('edge', () => midX(b.a(B)) > e2 - 1.4 && midX(b.a(A)) > e2 - 0.5, () => { b.towards(A, e2 - 0.3, { calm: true }); b.towards(B, e2 - 1.1, { calm: true }); for (const k of line.slice(2)) b.towards(k, e2 - 1.9, { calm: true }); }, 8); b.still();
    b.until('key', () => b.g.key.by, t => b.press(A, b.a(A).on || b.a(A).y > -2 || t % 90 < 60 ? 1 : -1), 8);
    b.until('up again', () => b.all.every(i => b.a(i).on !== null && b.a(i).y > -0.1), () => { for (const i of b.all) b.press(i, 0, false, b.a(i).on !== null); }, 12); b.still();
    cross(e2, e2 + 3); b.home();
  },
  b => { // Heave!
    const c = b.g.crates; b.until('push', () => c[0].x > 17.9, () => { for (const i of b.all) b.press(i, 1); }, 20); b.still();
    for (const i of order(b)) b.go(i, 25.4 + 0.02 * i, { near: 1.2, seconds: 12 }); b.flat(-1); b.until('flag', () => b.g.flag === 0, () => {}, 2);
    b.until('pit', () => c[1].y < -1.9, () => { for (const i of b.all) b.press(i, 1, false); }, 20); b.go(b.front()[0], 39); b.home();
  },
  b => { // Somebody has to stay
    const [A, ...rest] = order(b); b.until('bridge', () => b.g.movers[0].at >= 1, () => b.towards(A, 8.75), 8);
    const B = b.front(rest).at(-1); b.front(rest).slice(0, -1).forEach((i, k) => { b.go(A, 8.75); b.go(i, 32 - 0.98 * k, { near: 0.5, seconds: 15, hop: true }); }); b.go(A, 8.75); b.go(B, 21.35, { hop: midX(b.a(B)) < midX(b.a(A)) }); b.go(A, b.n > 2 ? 19.6 : 27.1, { near: 0.6, hop: b.n === 2 }); const S = B, R = b.n > 2 ? b.front(rest).at(-2) : A; if (b.n > 2) b.go(R, 30.5, { near: 2 }); b.go(R, 27.1); b.until('up', () => b.g.movers[1].at >= 1, () => b.towards(S, 23.75), 8);
    b.go(R, 30.8); b.go(R, 34.75); b.row(33.6, b.front().slice(1), { near: 0.9 }); b.until('flag', () => b.g.flag === 0, () => {}, 2);
    const q = b.front(), last = q[0]; if (b.n > 2) { b.go(q[1], 37.35, { near: 0.5 }); b.until('two stay', () => b.g.pads[3].down && b.g.pads[4].down, () => { b.towards(q[2], 34.75); }, 8); b.still(); }
    else b.go(q[1], 34.75);
    const held = () => b.g.movers[2].at > 0.9, runner = b.n > 2 ? last : q[0]; b.until('gate', held, () => b.towards(runner, 39, { calm: true }), 8); b.go(runner, 43.75); b.home();
  },
  b => { // Don't wake it
    const { g } = b, step = b.tick.bind(b); let freeze = false;
    b.tick = () => { const e = g.alien; freeze = e.mood === 'awake' || (e.mood === 'stirring' && e.t < 0.45); if (freeze) for (const i of b.all) b.press(i, 0, g.people[i].in.jump && g.actors[i].vy > 0); step(); };
    const walk = b.towards.bind(b); b.towards = (i, x, o = {}) => { const e = g.alien, a = b.a(i), calm = a.on !== null && !(e.mood === 'asleep'); if (e.mood === 'awake') { b.press(i); return false; } if (calm) { b.press(i); return false; } return walk(i, x, o); };
    const safe = () => b.until('asleep', () => g.alien.mood === 'asleep' && g.alien.t > 1.2, () => b.still(), 30);
    const many = b.n > 2; for (const i of order(b)) b.go(i, 19.5, { near: 1.8, seconds: 40 }); b.until('flag', () => g.flag === 0, () => {}, 2);
    const [A, B, C] = order(b); b.go(A, many ? 31.5 : 31.7, { seconds: 40 });
    const climb = (i, j, from) => { b.go(i, midX(b.a(j)) + from, { seconds: 40 }); safe(); b.mount(i, j, from); };
    climb(B, A, many ? -1.3 : -1.25); const top = many ? C : B; if (many) climb(C, B, -1.4); safe(); b.leap(top, 34); b.go(top, 34.1, { seconds: 30 }); b.until('key', () => g.key.by, () => {}, 2); b.home();
  },
  b => { // One astronaut
    const ferry = b.g.movers[0], a = b.a(0); b.go(0, 13.3); b.go(0, 22.6); b.until('key', () => b.g.key.by, t => b.press(0, 0, t % 60 > 5 && t % 60 < 30), 4); b.go(0, 32.9);
    b.until('ferry here', () => ferry.way < 0 && ferry.at < 0.02, () => b.press(0), 15); b.go(0, 35.8); b.until('over', () => ferry.at > 0.98, () => b.press(0), 15); b.go(0, 43.4); b.home(); void a;
  },
  b => { // No gravity
    const { g } = b, fly = (i, x, y, speed = 3) => { const a = b.a(i); if (a.state !== 'free') return; const dx = x - midX(a), dy = y - midY(a), d = Math.hypot(dx, dy), want = Math.min(speed, d * 1.3), ex = dx / (d || 1) * want - a.vx, ey = dy / (d || 1) * want - a.vy, e = Math.hypot(ex, ey); let turn = Math.atan2(ey, ex) - a.angle; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); b.press(i, e < 0.9 ? 0 : Math.abs(turn) < 0.12 ? 0 : turn > 0 ? -1 : 1, e > 1.2 && Math.abs(turn) < 0.3 && a.puff <= 0); };
    const by = (stops, done, what, s = 40) => { const at = stops.map(() => 0); b.until(what, done, () => stops.forEach((path, i) => { let p = path[at[i]]; const a = b.a(i); if (path.home && a.x < 24) p = a.x < 15.2 ? Math.abs(midY(a) - 5.2) > 0.9 ? [14, 5.2] : [21.4, 5] : a.x < 20 ? [21.6, 5] : Math.abs(midY(a) - 8) > 1.5 ? [21.8, 8] : p; fly(i, p[0], p[1]); if (at[i] < path.length - 1 && Math.hypot(p[0] - midX(b.a(i)), p[1] - midY(b.a(i))) < 0.95) at[i]++; }), s); };
    const spots = g.pads.map(p => [midX(p), midY(p)]), zones = b.n > 3 ? 3 : 2;
    by(b.all.map(i => { const k = i % zones, s = spots[k]; return k === 2 ? [[9.8, 8], [13.4, 8]] : [[9.8, k ? 7 : 9], [14.2, k ? 7 : 9], s]; }), () => g.movers[0].at >= 1, 'gate');
    b.still(); by(b.all.map(i => [[21.5, 8 + (i % 2 ? 1 : -1)], [27, 8], i ? [29, 6] : [29, 12.8]]), () => g.key.by, 'key'); by(b.all.map(() => Object.assign([[27, 8], [33, 2.2]], { home: true })), () => g.phase === 'done', 'door');
  },
  b => { // Lights out
    const [K] = order(b); b.go(K, 20.3); b.until('key', () => b.g.key.by, t => b.press(K, 0, t % 60 > 5 && t % 60 < 30), 4); b.go(K, 31); b.row(30, order(b).slice(1));
    b.until('flag', () => b.g.flag === 0, () => {}, 2); const [A, B] = order(b); b.go(A, 35.15); b.mount(B, A, -1.25); b.leap(B, 37.8); b.go(B, 39.35); b.home();
  },
  b => { // Big and small
    const { g } = b, tiny = () => g.actors.findIndex(a => a.size < 1), c = g.crates[0]; let s = tiny(); for (const i of b.front()) if (i !== s && midX(b.a(i)) > 7) b.go(i, 7, { near: 0.5 }); b.go(s, 10.5, { hop: true, near: 0.4 }); b.go(s, 19.55); b.until('way 1', () => g.movers[0].at >= 1, () => {}, 4); b.go(s, 20);
    b.until('crate', () => c.x > 25.5, () => { for (const i of b.front()) if (midX(b.a(i)) < c.x) b.press(i, 1); else b.towards(i, 20); }, 25); b.still();
    for (const i of b.front()) b.go(i, 31, { near: 1, seconds: 12 }); b.until('flag', () => g.flag === 0, () => { for (const i of b.front()) b.towards(i, 31, { near: 1 }); }, 4); b.go(b.front()[0], 32.95); b.wait(0.5); s = tiny();
    for (const i of b.front()) if (i !== s && midX(b.a(i)) > 35) b.go(i, 34.5, { near: 0.5 }); b.go(s, 37, { hop: true, near: 0.4 }); b.go(s, 44.75); b.until('way 2', () => g.movers[1].at >= 1, () => {}, 4); if (!g.key.by) throw new Error('no key'); b.home();
  },
  b => { // The cannon
    const { g } = b, c = g.cannon, lands = (angle, w) => { let x = c.x + Math.cos(angle) * 1.5, y = c.y + 0.9 + Math.sin(angle) * 1.2, vx = Math.cos(angle) * c.power, vy = Math.sin(angle) * c.power; for (;;) { x += vx / 60; vy = Math.max(-19, vy - 0.5); const was = y; y += vy / 60; for (const s of g.solids) if (x + w / 2 > s.x && x - w / 2 < s.x + s.w) { if (vy < 0 && was >= s.y + s.h - 1e-6 && y < s.y + s.h) return [x, s.y + s.h]; if (y < s.y + s.h && y + 1.3 > s.y) return [x, -99]; } if (y < -8) return [x, -99]; } };
    const shoot = (i, by, ok) => { b.until(`load ${i}`, () => b.a(i).state === 'loaded', () => { if (b.a(by) !== b.a(i)) b.towards(by, 8.4, { hop: true, near: 0.3 }); b.towards(i, c.x, { near: 0.05, hop: midX(b.a(i)) < 12 }); }, 14); b.still();
      b.until('helper', () => b.a(by).state !== 'gone', () => {}, 4); if (i !== by) b.go(by, 9, { hop: true, near: 0.3 }); let t0 = b.g.time; b.until('aim', () => b.a(i).state !== 'loaded' || b.g.time - t0 > 9, () => { const good = ok(lands(c.angle, 0.86)) && ok(lands(c.angle - 0.03, 0.86)) && ok(lands(c.angle + 0.03, 0.86)) ; if (i === by) b.press(i, 0, good && !b.g.people[i].in.jump); else if (good || b.a(by).vx > 0.5) b.towards(by, 10.75); }, 30); b.still(); if (b.a(i).state !== 'loaded') b.until('landed', () => b.a(i).on !== null || b.a(i).state === 'gone', () => {}, 6); b.wait(0.4); };
    const floor = p => p[1] === 0 && p[0] > 35.5, perch = p => p[1] > 3 && p[0] > 27.9 && p[0] < 30.4; 
    for (let t = 0; !g.key.by && t < 12; t++) { const [i, k] = b.front().filter(i => midX(b.a(i)) < 19); shoot(i, k, perch); } b.go(b.all.find(i => b.a(i) === g.key.by), 39, { near: 2 });
    for (let t = 0; t < 30; t++) { const [i, k = i] = b.front().filter(i => midX(b.a(i)) < 19); if (i === undefined) break; shoot(i, k, floor); } b.home();
  },
];
