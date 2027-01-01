// Players made of code for Clay Crew: they press the same three buttons as a phone, and nothing else.
import { CrewEngine, hits, midX, midY } from '../src/lib/crew/engine.ts';
export function rng(seed = 7) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
const over = (a, aw, b, bw) => a + aw > b + 1e-3 && b + bw > a + 1e-3;

export class Bots {
  constructor(room, n, seed = 7) {
    this.g = new CrewEngine(rng(seed)); this.n = n; this.falls = 0; /** Buttons to jump over. */ this.avoid = []; this.shaken = new Set();
    for (let i = 0; i < n; i++) this.g.add({ id: `p${i}`, name: `P${i}`, color: '#3B9DFF' });
    this.g.start(room); while (this.g.phase === 'ready') this.g.step(); this.g.events = []; if (n > 4 && !this.g.level.mode) this.flat();
  }
  a(i) { return this.g.actors[i]; }
  get all() { return this.g.actors.map((_, i) => i); }
  /** Who is furthest right goes first. */
  front(list = this.all) { return [...list].sort((p, q) => midX(this.a(q)) - midX(this.a(p))); }
  press(i, x = 0, jump = false, grab = false) {
    const g = this.g;
    if (g.level.mode === 'together') { for (const p of g.people) g.input(p.id, p.roles.includes('left') && x < 0 ? -1 : p.roles.includes('right') && x > 0 ? 1 : 0, p.roles.includes('jump') && jump, p.roles.includes('toot') && grab); return; }
    const a = g.actors[i]; if (!a) return; if (g.level.dizzy?.some(z => hits(a, z))) x = -x;
    g.input(`p${g.level.wrong ? (i + this.n - 1) % this.n : i}`, x, jump, grab);
  }
  tick() { this.g.step(); for (const k of this.shaken) { const a = this.a(k); if (!a || (a.on && !this.g.actors.includes(a.on))) { this.shaken.delete(k); if (a) this.press(k); } } for (const e of this.g.events.splice(0)) if (e.kind === 'fall') this.falls++; if (this.g.time > 900) throw new Error('too slow'); }
  /** `act` every step until `done`; fails with what it was doing. */
  until(what, done, act = () => {}, seconds = 25) {
    for (let t = 0; t < seconds * 60; t++) { if (done()) { this.still(); return; } act(t); this.tick(); }
    throw new Error(`${what}: not in ${seconds} s. ${this.where()}`);
  }
  where() { return this.g.phase + ' ' + this.g.actors.map(a => `${midX(a).toFixed(1)},${a.y.toFixed(1)}${a.state === 'free' ? '' : a.state}`).join(' | ') + ` key ${this.g.key.used ? 'used' : this.g.key.by?.id ?? 'there'}`; }
  wait(s) { for (let t = 0; t < s * 60; t++) this.tick(); }
  still(list = this.all) { for (const i of list) this.press(i); }
  ground(x, y) { return [...this.g.solids, ...this.g.movers, ...this.g.crates].some(o => x > o.x && x < o.x + o.w && o.y + o.h <= y + 0.1 && o.y + o.h > y - 4.5); }
  /** One step of walking to x: jumps over holes, spikes and steps by itself. */
  towards(i, x, { near = 0.12, calm = false, hop = false } = {}) {
    const a = this.a(i), d = x - midX(a), way = Math.sign(d), g = this.g; if (!a || a.state !== 'free') return true;
    if (Math.abs(d) < near) { this.press(i); return a.on !== null; }
    const nose = way > 0 ? a.x + a.w : a.x, hole = a.on && !this.ground(nose + way * 0.12, a.y), spike = [...g.spikes, ...this.avoid.map(p => ({ ...p, x: p.x + 0.1, w: p.w - 0.2 }))].some(s => over(a.y, a.h, s.y, s.h) && (way > 0 ? s.x - nose : nose - s.x - s.w) < 0.7 && (way > 0 ? s.x + s.w > nose : s.x < nose));
    const step = [...g.solids, ...g.movers, ...g.crates].some(o => over(a.y, a.h, o.y, o.h) && Math.abs(way > 0 ? o.x - nose : nose - o.x - o.w) < 0.08);
    const mate = hop && g.actors.some(o => o !== a && o.state === 'free' && over(a.y, a.h, o.y, o.h) && (way > 0 ? o.x - nose : nose - o.x - o.w) > -0.3 && (way > 0 ? o.x - nose : nose - o.x - o.w) < 0.35);
    const jump = !calm && (a.on ? (hole || spike || step || mate) && (!a.in.jump || a.buf > 0) : a.vy > 0);
    if (jump && a.on && !a.in.jump && this.all.some(k => this.a(k).on === a)) { this.press(i); this.shake(a, Math.floor(g.time * 60)); return false; }
    if (g.level.fakes && a.vy > 0 && !a.on && this.ground(nose + way * 0.2, 0)) { this.press(i, way); return false; }
    // Beans: one more push in the air, over what is too wide or too high for a jump.
    const gas = !calm && !a.on && (g.level.beans === 'all' || g.bean === a) && a.gas >= 1 && a.vy < 0.5, wall = g.solids.some(o => over(a.y - 0.2, a.h, o.y, o.h) && Math.abs(way > 0 ? o.x - nose : nose - o.x - o.w) < 0.08), land = [0, 1, 2.2].some(k => this.ground(nose + way * k, a.y));
    this.press(i, calm && hole ? 0 : way, jump, gas && (wall || !land) && !a.in.grab); return false;
  }
  go(i, x, o = {}) { let was = 0, stuck = 0; this.until(`go ${i} ${x}`, () => this.a(i).state !== 'free' || (Math.abs(midX(this.a(i)) - x) < (o.near ?? 0.12) && this.a(i).on !== null), () => { const a = this.a(i); stuck = a.in.x && Math.abs(a.x - was) < 0.02 ? stuck + 1 : Math.max(0, stuck - 2); was = a.x; this.towards(i, x, { ...o, hop: o.hop || stuck > 25 }); if (stuck > 30) this.shake(a, stuck); }, o.seconds); }
  /** Whoever sits on a's helmet, off! */
  shake(a, t) { for (const k of this.all) if (this.a(k).on === a) { this.shaken.add(k); this.press(k, t % 160 < 90 ? 1 : -1); } }
  /** One after the other to x, whoever is in front first, and again after a fall. */
  gather(x, { near = 1.6, seconds = 90, flag, list = this.all } = {}) {
    near = Math.max(near, this.n * 0.47); const there = i => { const a = this.a(i); return a.state !== 'free' || (Math.abs(midX(a) - x) < near && (a.on !== null || this.g.level.everyJump) && !this.g.actors.includes(a.on)) || (this.n > 5 && Math.abs(midX(a) - x) < near && (a.on !== null || this.g.level.everyJump)); }; let who = -1, was = 0, stuck = 0;
    this.until(`all to ${x}`, () => this.g.phase === 'play' && (flag === undefined || this.g.flag >= flag) && list.every(there), t => {
      const q = this.front(list).filter(i => !there(i)), i = q.find(k => midX(this.a(k)) < x) ?? q[0]; this.still(); if (i === undefined) { for (const k of list) this.towards(k, x, { near: 0.5, calm: true }); return; } if (i !== who) { who = i; stuck = 0; } const a = this.a(i);
      stuck = Math.abs(a.x - was) < 0.02 ? stuck + 1 : Math.max(0, stuck - 2); was = a.x; const k = list.filter(there).length, up = this.g.actors.includes(a.on) && Math.abs(midX(a) - x) < near; if (up) { this.press(i, t % 200 < 120 ? -1 : 1); return; } if (a.on && this.all.some(o => this.a(o).on === a)) { this.shake(a, t); return; } this.towards(i, x + near * 0.6 - Math.min(0.9 * k, near * 1.3), { near: 0.3, hop: stuck > 15 }); if (stuck > 25) this.shake(a, stuck);
    }, seconds);
  }
  /** Nobody on anybody's head any more: whoever is up there walks off, the others stand close together. */
  flat(way = 1, calm = false) { let time = 0; const g = this.g, up = a => g.actors.includes(a.on) || a.on === null; this.until('flat', () => !g.actors.some(a => a.state === 'free' && up(a)), () => { const to = time++ % 660 < 480 ? way : -way; for (const i of this.all) { const a = this.a(i); this.press(i, up(a) ? to : !calm && g.actors.some(o => o.on === a) ? -to : 0); } }, 12); this.still(); }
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
  /** `solo`: one after the other, where it is dangerous to run together. */
  home(solo = false) {
    const { g } = this, list = this.all; if (!g.door.open) { const k = this.all.find(i => this.a(i) === g.key.by); if (k === undefined) throw new Error(`no key. ${this.where()}`); this.until('key to the door', () => g.door.open, t => this.towards(k, midX(g.door), { hop: t > 60 || this.n > 2 }), 25); }
    if (solo) { for (let t = 0; t < 40 && g.phase !== 'done'; t++) { const i = this.front().find(i => this.a(i).state === 'free'); if (i === undefined) break; try { this.go(i, midX(g.door), { seconds: 20, near: 0.25 }); this.wait(0.3); } catch { /* fell: the next one tries */ } } }
    this.until('everybody to the door', () => this.g.phase === 'done', () => { for (const i of this.front(this.all.filter(i => list.includes(i)))) { const a = this.a(i); if (a.state === 'free') this.towards(i, midX(this.g.door), { near: 0.3 }); } }, 40);
  }
}
const order = b => b.front();

/** Half of them to the other side of the chicken, then from both sides. */
function hunt(b) {
  const { g } = b; b.until('the key', () => g.key.by, () => { const c = g.chickens.filter(c => !c.by).sort((p, q) => p.x - q.x)[0], x = midX(c), q = b.front().filter(i => b.a(i).state === 'free'), right = q.filter(i => midX(b.a(i)) > x), left = q.filter(i => midX(b.a(i)) <= x);
    if (right.length && left.length) { for (const i of q) b.towards(i, x, { near: 0.05 }); return; } const list = right.length ? right : left; list.forEach((i, k) => k ? b.press(i) : b.towards(i, x, { near: 0.05 })); }, 60);
}
/** Two run with the hot key and pass it on in time; then the others come. */
function relay(b, [[, first]]) {
  const { g } = b, hot = g.level.hot, ice = g.level.ice; let was = false; const [A, B] = b.front();
  const run = x => { for (const i of [A, B]) { const a = b.a(i), mate = b.a(i === A ? B : A), ahead = midX(a) > midX(mate) + 2.6; if (ahead && a.on && !(ice && a.vx > 1)) b.press(i); else b.towards(i, x, { near: 0.3, hop: Math.abs(a.vx) < 0.5 }); } const k = g.key.by; if (k && g.heat > hot * 0.5 && !was) { const i = g.actors.indexOf(k); b.press(i, k.in.x, k.in.jump, true); was = true; } else was = false; };
  b.until('key', () => g.key.by, () => run(Math.min(9, first)), 10); b.until('door', () => g.door.open, () => run(g.key.by ? midX(g.door) : midX(g.key)), 120); b.home(true);
}
function dial(b) { const { g } = b, [A] = b.front(), pads = g.pads.filter(p => p.act === 'code'); for (const id of g.code) { const p = pads.find(p => p.id === id); b.avoid = pads.filter(q => q !== p); b.go(A, midX(p), { near: 0.25, hop: true, seconds: 15 }); } b.avoid = pads; b.until('gate', () => g.movers[0].at >= 1, () => {}, 4); b.go(A, g.movers[0].x + 3, { seconds: 15 }); b.avoid = []; }
/** Picks up, runs to the edge and throws. */
function hurl(b, i, j, edge) {
  const { g } = b; b.go(j, edge - 4, { hop: true }); b.go(i, edge - 5.1, { hop: true }); b.press(i, 1); b.tick(); b.press(i, 0, false, true); b.tick(); b.press(i); if (b.a(i).carry !== b.a(j)) throw new Error(`no grip ${b.where()}`);
  b.until('run up', () => b.a(i).x + b.a(i).w > edge + 0.2, () => b.press(i, 1), 6); b.press(i, 1, false, true); b.tick(); b.press(i); b.until('landed', () => b.a(j).on, () => b.press(j, 1), 4); b.press(j); void g;
}
/** Past the alien from flag to flag, and still in time, also on ice. */
function careful(b, stops) {
  const { g } = b, step = b.tick.bind(b), walk = b.towards.bind(b), slow = g.level.ice;
  b.tick = () => { const e = g.alien; if (e.mood !== 'asleep' && (slow || e.mood === 'awake' || e.t < 0.45)) for (const i of b.all) b.press(i, 0, g.actors[i].in.jump && g.actors[i].vy > 0); step(); };
  b.towards = (i, x, o = {}) => { const e = g.alien, a = b.a(i); if (a.on !== null && e.mood !== 'asleep') { b.press(i); return false; } if (slow && a.on !== null && Math.abs(a.vx) > 2.4 && Math.abs(x - midX(a)) < a.vx * a.vx / 17 + 0.2) { b.press(i); return false; } return walk(i, x, o); };
  for (const x of stops) b.gather(x, { near: 1.8, seconds: 150 });
}
function flier(b) { return (i, x, y, speed = 3) => { const a = b.a(i); if (a.state !== 'free') return; const dx = x - midX(a), dy = y - midY(a), d = Math.hypot(dx, dy), want = Math.min(speed, d * 1.3), ex = dx / (d || 1) * want - a.vx, ey = dy / (d || 1) * want - a.vy, e = Math.hypot(ex, ey); let turn = Math.atan2(ey, ex) - a.angle; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); b.press(i, e < 0.9 ? 0 : Math.abs(turn) < 0.12 ? 0 : turn > 0 ? -1 : 1, e > 1.2 && Math.abs(turn) < 0.3 && a.puff <= 0); }; }
function pieKey(b, x) { const K = b.front().at(-1); b.go(K, x, { hop: true, seconds: 15 }); if (!b.g.key.by) b.until('key', () => b.g.key.by, t => b.press(K, 0, t % 60 < 30), 3); }
function cannon(b, i, by, ok) {
  const { g } = b, c = g.cannon, lands = angle => { let x = c.x + Math.cos(angle) * 1.5, y = c.y + 0.9 + Math.sin(angle) * 1.2, vy = Math.sin(angle) * c.power; const vx = Math.cos(angle) * c.power; for (;;) { x += vx / 60; vy = Math.max(-19, vy - 0.5); const was = y; y += vy / 60; for (const s of g.solids) if (x + 0.43 > s.x && x - 0.43 < s.x + s.w) { if (vy < 0 && was >= s.y + s.h - 1e-6 && y < s.y + s.h) return [x, s.y + s.h]; if (y < s.y + s.h && y + 1.3 > s.y) return [x, -99]; } if (y < -8) return [x, -99]; } };
  b.until(`load ${i}`, () => b.a(i).state === 'loaded', () => { if (by !== i) b.towards(by, 8.4, { hop: true, near: 0.3 }); b.towards(i, c.x, { near: 0.05, hop: midX(b.a(i)) < 12 }); }, 14); b.still(); b.until('helper', () => b.a(by).state !== 'gone', () => {}, 4); if (i !== by) b.go(by, 9, { hop: true, near: 0.3 });
  const t0 = g.time; b.until('aim', () => b.a(i).state !== 'loaded' || g.time - t0 > 12, () => { const good = [0, -0.03, 0.03].every(d => ok(lands(c.angle + d))); if (i === by) b.press(i, 0, good && !g.people[i].in.jump); else if (good || b.a(by).vx > 0.5) b.towards(by, 10.75); }, 30); b.still(); if (b.a(i).state !== 'loaded') b.until('landed', () => b.a(i).on !== null || b.a(i).state === 'gone', () => {}, 6); b.wait(0.4); if (midX(b.a(i)) > 30) b.go(i, 49, { near: 2, hop: true, seconds: 8 });
}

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
    for (const i of order(b)) b.go(i, 25.4 + 0.02 * i + Math.max(0, b.n - 5) * 0.5, { near: 1.2 + Math.max(0, b.n - 5) * 0.5, seconds: 12 }); b.flat(-1); b.until('flag', () => b.g.flag === 0, () => {}, 2);
    b.until('pit', () => c[1].y < -1.9, () => { for (const i of b.all) b.press(i, 1, false); }, 20); b.go(b.front()[0], 39 + Math.max(0, b.n - 5)); b.home();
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
    for (const i of b.front()) b.go(i, 33, { near: 2, seconds: 12 }); b.until('flag', () => g.flag === 0, () => { for (const i of b.front()) b.towards(i, 33, { near: 1 }); }, 4); b.go(b.front()[0], 37.75); b.wait(0.5); s = tiny();
    for (const i of b.front()) if (i !== s && midX(b.a(i)) > 38) b.go(i, 37.5, { near: 0.5 }); b.go(s, 41, { hop: true, near: 0.4 }); b.go(s, 48.75); b.until('way 2', () => g.movers[1].at >= 1, () => {}, 4); if (!g.key.by) throw new Error('no key'); b.home();
  },
  b => { // The cannon
    const { g } = b, c = g.cannon, lands = (angle, w) => { let x = c.x + Math.cos(angle) * 1.5, y = c.y + 0.9 + Math.sin(angle) * 1.2, vx = Math.cos(angle) * c.power, vy = Math.sin(angle) * c.power; for (;;) { x += vx / 60; vy = Math.max(-19, vy - 0.5); const was = y; y += vy / 60; for (const s of g.solids) if (x + w / 2 > s.x && x - w / 2 < s.x + s.w) { if (vy < 0 && was >= s.y + s.h - 1e-6 && y < s.y + s.h) return [x, s.y + s.h]; if (y < s.y + s.h && y + 1.3 > s.y) return [x, -99]; } if (y < -8) return [x, -99]; } };
    const shoot = (i, by, ok) => { b.until(`load ${i}`, () => b.a(i).state === 'loaded', () => { if (b.a(by) !== b.a(i)) b.towards(by, 8.4, { hop: true, near: 0.3 }); b.towards(i, c.x, { near: 0.05, hop: midX(b.a(i)) < 12 }); }, 14); b.still();
      b.until('helper', () => b.a(by).state !== 'gone', () => {}, 4); if (i !== by) b.go(by, 9, { hop: true, near: 0.3 }); let t0 = b.g.time; b.until('aim', () => b.a(i).state !== 'loaded' || b.g.time - t0 > 9, () => { const good = ok(lands(c.angle, 0.86)) && ok(lands(c.angle - 0.03, 0.86)) && ok(lands(c.angle + 0.03, 0.86)) ; if (i === by) b.press(i, 0, good && !b.g.people[i].in.jump); else if (good || b.a(by).vx > 0.5) b.towards(by, 10.75); }, 30); b.still(); if (b.a(i).state !== 'loaded') b.until('landed', () => b.a(i).on !== null || b.a(i).state === 'gone', () => {}, 6); b.wait(0.4); };
    const floor = p => p[1] === 0 && p[0] > 35.5, perch = p => p[1] > 3 && p[0] > 27.9 && p[0] < 30.4; 
    for (let t = 0; !g.key.by && t < 12; t++) { const [i, k] = b.front().filter(i => midX(b.a(i)) < 19); shoot(i, k, perch); } b.go(b.all.find(i => b.a(i) === g.key.by), 39, { near: 2 });
    for (let t = 0; t < 30; t++) { const [i, k = i] = b.front().filter(i => midX(b.a(i)) < 19); if (i === undefined) break; shoot(i, k, floor); } b.home();
  },
  b => { // Beans for lunch
    const { g } = b; b.gather(19.5, { flag: 0 }); b.go(b.front()[0], 27.6, { near: 0.4, seconds: 15 }); b.until('key', () => g.key.by, () => {}, 2); b.gather(42, { flag: 1, near: 2 }); b.home();
  },
  b => { // Toot express
    const { g } = b, B = b.n - 1, others = () => b.front().filter(i => i !== B);
    const express = (edge, far) => {
      for (let t = 0; t < 30 && others().some(i => midX(b.a(i)) < far); t++) { const left = others().filter(i => midX(b.a(i)) < far), i = left[0]; b.go(i, edge - 0.6, { near: 0.15, hop: true, seconds: 15 }); b.go(B, edge - 1.9, { near: 0.25, hop: true }); b.press(B, -1); b.tick(); b.press(B, 0); b.wait(0.2); b.press(B, 0, false, true); b.tick(); b.press(B); b.until('flown', () => b.a(i).on !== null, () => b.press(i, 1), 3); b.still(); b.wait(0.3); for (const k of others()) if (midX(b.a(k)) > far) try { b.go(k, far + 5.5, { near: 3.2, hop: true, seconds: 8 }); } catch { /* in the way: never mind */ } }
      b.go(B, edge - 3, { near: 1 }); b.go(B, far + 2, { near: 1.5 });
    };
    express(11, 17.2); b.until('flag', () => g.flag === 0, () => { for (const i of b.front()) b.towards(i, 22, { near: 2, hop: true }); }, 5); b.go(b.front()[0], 24.5); for (let t = 0; t < 6 && g.flag < 1; t++) { express(31, 37.2); try { b.gather(41.5, { near: 3, flag: 1, seconds: 20 }); } catch { /* somebody fell: once more */ } } b.home();
  },
  b => { hunt(b); b.home(); }, // Stop that chicken!
  b => { // Wrong phone
    const { g } = b; b.gather(b.n > 5 ? 30.2 : 28.9, { flag: 1, near: 1.9 }); b.go(b.front()[0], 33.3); b.until('key', () => g.key.by, () => {}, 2);
    b.go(order(b)[0], 39, { near: 0.4 }); const [A, B] = order(b); b.go(B, 37.25, { hop: true }); b.until('gate', () => g.movers[0].at >= 0.9, () => {}, 4); b.go(A, 43.75); b.home();
  },
  b => relay(b, [[4, 13], [19.5, 31], [37.5, 60]]), // Hot key
  b => { dial(b); b.go(b.front()[0], 41); b.home(); }, // The secret code
  b => { // One jumps, all jump
    const { g } = b; const s = g.spikes[0].x, p = g.pads[0].x; b.gather(s - 2.2, { near: 1.3 }); b.gather(s + 9, { flag: 1 });
    if (!g.key.by) { const k = b.front().at(-1); b.go(k, s + 5.8); b.until('key', () => g.key.by, t => b.press(k, 0, t % 50 > 5 && t % 50 < 40), 4); b.go(k, s + 9, { near: 1 }); }
    const [A, B] = order(b); b.go(A, p + 3.5, { near: 0.5 }); b.go(B, p + 0.75, { hop: true }); b.until('gate', () => g.movers[0].at >= 0.95, () => {}, 4); b.go(A, p + 13.75, { seconds: 15 }); b.gather(p + 16, { flag: 2, near: 3 }); b.home();
  },
  b => { // Boing!
    const { g } = b, [A] = order(b), P = order(b).at(-1); for (const i of b.front().filter(i => i !== A && i !== P)) b.go(i, 3, { near: 2, hop: true }); b.go(A, 11.55, { near: 0.1 });  if (midX(b.a(P)) > 8) b.go(P, 8.6, { near: 0.2 });
    b.until('up', () => b.a(A).y > 5.9 && b.a(A).on, () => { if (b.a(A).on && b.a(A).y < 1) b.towards(P, 7.35); else b.press(P); b.press(A, b.a(A).y > 5.4 && midX(b.a(A)) < 17 ? 1 : 0); }, 5); b.go(A, 17.5); b.until('key', () => g.key.by, () => {}, 2); b.go(A, 24.75);
    b.gather(25 + b.n * 0.7, { flag: 0 }); b.gather(38.5 + b.n, { near: 2.2 }); b.home();
  },
  b => { // Everyone has their own
    const { g } = b, mine = () => g.pads.filter(p => p.id[0] === 'o'), end = 10 + b.n * 1.5;
    for (const p of mine().reverse()) b.go(p.who, midX(p), { near: 0.25, hop: true }); b.until('all on their own', () => g.movers[0].at >= 1, () => { for (const p of mine()) b.towards(p.who, midX(p), { near: 0.25 }); }, 30); b.gather(end + 9.4, { flag: 0, near: 2 }); const H = b.n - 1, S = b.n > 2 ? 1 : 0;
    b.go(S, end + 13.1, { hop: true }); b.go(H, end + 11.4, { hop: true }); for (const i of b.front()) if (i !== H && i !== S && midX(b.a(i)) > end + 9) b.go(i, end + 7, { near: 1.5 }); b.go(S, end + 13.1); b.mount(H, S, -1.25); b.leap(H, end + 15.95); b.go(H, end + 15.95); b.go(0, end + 20.75, { hop: true }); b.until('gate', () => g.movers[1].at >= 1, () => {}, 5); if (!g.key.by) b.go(S, end + 8); b.home();
  },
  b => { // Bless you!
    const { g } = b, s = 10 + b.n * 0.9, hide = [11, 11 + s, 11 + 2 * s], e = g.gust;
    /** In every quiet moment a few run to the next wall, one after the other. */
    const to = stop => { let gone = [], wait = 0, flag = g.flag; const there = i => midX(b.a(i)) < stop && midX(b.a(i)) > stop - b.n * 0.98 - 1.2; b.until('behind it', () => g.phase === 'play' && b.all.every(i => there(i) && b.a(i).on), () => {
      if (g.phase !== 'play') { gone = []; return; } if (g.flag !== flag) flag = g.flag; b.still(); wait--; const next = b.front().find(i => !gone.includes(i) && !there(i) && b.a(i).state === 'free'); if (next !== undefined && e.mood === 'calm' && e.t > 2.9 && wait <= 0 && b.a(next).on) { gone.push(next); wait = b.n > 5 ? 45 : 24; }
      for (const i of b.all) if (there(i) && !gone.includes(i)) gone.unshift(i); gone = gone.filter(i => b.a(i).state === 'free').filter(i => b.a(i).on === null || there(i) || e.mood !== 'choo'); gone.forEach((i, k) => b.towards(i, stop - 0.5 - 0.95 * k, { near: 0.3, hop: false })); }, 300); b.still(); };
    to(hide[0]); to(hide[1]); b.until('key', () => g.key.by, t => b.press(b.front()[0], b.a(b.front()[0]).y > 1.5 && t % 60 < 25 ? 1 : 0, t % 60 < 25), 6); b.until('behind it', () => !b.all.some(i => b.a(i).on === null), () => b.still(), 3); to(hide[2]);
    const c = g.crates[0], far = c.x; to(c.x + 0.05); b.until('crate', () => c.x > far + 14.9, t => { for (const i of b.all) { const a = b.a(i), up = a.y > 0.5; b.press(i, up ? t % 200 < 100 ? -1 : 1 : 1); } }, 40); b.home();
  },
  b => { // Exactly enough
    const { g } = b, [pa, pb, pc, pd] = g.pads, fill = (p, list, k = 0) => list.forEach((i, m) => b.go(i, p.x + p.w - 0.6 - 0.95 * (m + k), { near: 0.3, hop: true, seconds: 15 }));
    let q = order(b); fill(pa, q.slice(0, -1)); b.until('first', () => g.movers[0].at >= 1, () => {}, 4); const past = g.movers[0].x + 5.5; b.gather(past, { flag: 0, near: 2 });
    q = order(b); const half = Math.floor(b.n / 2); fill(pc, q.slice(0, half)); fill(pb, q.slice(half)); b.until('second', () => g.movers[1].at >= 1, () => {}, 4); const on = g.movers[1].x + 5; b.gather(on, { flag: 1, near: 1.8 });
    q = order(b); for (const i of q.slice(3)) b.go(i, on - 2, { near: 1.5, hop: true }); b.go(q[0], pd.x + 0.86, { near: 0.05 }); b.go(q[1], pd.x - 0.06, { near: 0.05 });
    if (b.n > 2) { const a = b.a(q[2]), low = b.a(q[1]); b.go(q[2], low.x - 1.1, { near: 0.1 }); let air = false; b.until('on top', () => g.actors.includes(a.on), t => { const d = pd.x + 0.3 - midX(a); if (!a.on) air = true; b.press(q[2], air && a.y > 1 && Math.abs(d) > 0.08 ? Math.sign(d) : 0, t > 0 && t < 30); }, 3); b.press(q[2]); }
    b.until('third', () => g.movers[2].at >= 1, () => {}, 5); b.home();
  },
  b => { const { g } = b, mid = g.level.flags[0][0]; b.gather(mid + 1, { flag: 0, near: 2 }); b.gather(g.door.x - 2, { near: 2.5 }); if (!g.key.by) b.go(b.front()[0], g.key.x); b.home(); }, // Fake floor
  b => { // Throw me over
    const { g } = b; for (const [edge, pad, bridge] of [[13, 0, 0], [35, 1, 1]]) { const [B, A] = order(b); b.gather(bridge ? 25.5 : 3.2, { list: order(b).slice(2), near: 2 }); hurl(b, A, B, edge); b.go(B, midX(g.pads[pad])); b.until('bridge', () => g.movers[bridge].at >= 1, () => {}, 4); b.gather(bridge ? 47 : 26, { near: 2, ...(!bridge && { flag: 0 }) }); if (!bridge) { b.go(b.front()[0], 28); } } b.home();
  },
  b => { careful(b, [17, 30, 34]); b.home(); }, // Slippery and asleep
  b => { // Find your star
    const { g } = b, fly = flier(b), safe = (i, x, y) => fly(i, x, y, 2.6);
    b.until('stars', () => g.movers[0].at >= 1, () => { for (const p of g.pads) safe(p.who, midX(p), midY(p)); }, 90);
    b.until('key', () => g.key.by, () => { for (const i of b.all) { const a = b.a(i); if (midX(a) < 25) safe(i, Math.abs(midY(a) - 8) < 1.3 && midX(a) > 22 ? 28.5 : 23.6, 8); else if (midX(a) < 28) safe(i, 29.5, 8); else safe(i, i ? 31 : 32, i ? 6 : 12.8); } if (b.all.every(i => midX(b.a(i)) > 28)) safe(0, 32, 12.8); }, 60);
    b.until('door', () => g.phase === 'done', () => { for (const i of b.all) { const a = b.a(i); if (midX(a) < 25) safe(i, Math.abs(midY(a) - 8) < 1.3 && midX(a) > 22 ? 28.5 : 23.6, 8); else if (midX(a) < 28) safe(i, 29.5, 8); else safe(i, 37, 2.2); } }, 60);
  },
  b => { // The mountain
    const { g } = b, [, , , s1, s2] = g.solids, n = b.n;
    for (const [wall, top] of [[s1.x, 3.3], [s2.x, 6.6]]) {
      const up = () => b.front().filter(i => b.a(i).y > top - 0.5 && b.a(i).state === 'free' && b.a(i).on !== null), low = () => b.all.filter(i => !up().includes(i));
      for (let tries = 0; g.phase === 'play' && low().length && tries < 40; tries++) {
        const pair = up().flatMap(k => [k - 1, k + 1].filter(i => low().includes(i)).map(i => [k, i]))[0];
        if (!pair) { const q = b.front(low()), A = q[0], B = q[1 + tries % Math.max(1, q.length - 1)] ?? q[0]; b.until('to the wall', () => midX(b.a(A)) > wall - 0.6 && midX(b.a(B)) < wall - 1.4 && b.a(B).on && b.a(A).on, () => { b.towards(A, wall - 0.5, { near: 0.1, hop: true }); low().filter(i => i !== A).sort((p, q) => Number(q === B) - Number(p === B) || Math.abs(p - B) - Math.abs(q - B)).forEach((i, k) => b.towards(i, wall - 2 - 0.95 * k, { near: 0.35, hop: true })); }, 40); b.still(); try { b.mount(B, A, -1.25); b.leap(B, wall + 1.2); b.go(B, wall + 1.6, { near: 0.3, seconds: 6 }); } catch { /* once more */ } continue; }
        const [k, i] = pair; try { b.until(`pull ${i}`, () => up().includes(i), () => { b.still(); b.press(k, 0, false, true); if (b.a(i).on && midX(b.a(i)) < wall - 1.2) b.press(i, 1); }, 9); } catch { /* another pair */ }
        b.still(); const row = up(); for (let t = 0; t < 110; t++) { row.forEach(q => b.press(q, g.actors.includes(b.a(q).on) ? 1 : 0)); up().forEach((q, m) => { if (!g.actors.includes(b.a(q).on)) b.towards(q, wall + 1.1 + 0.95 * (row.length - 1 - m), { calm: true, near: 0.25 }); }); b.tick(); } b.still();
      }
      if (top < 4) { b.until('key', () => g.key.by && g.flag === 0, t => { b.front().forEach((i, k) => b.towards(i, s2.x - 0.7 - 0.95 * k, { near: 0.3, calm: true })); if (!g.key.by && t > 200) { const k = b.front()[t % 300 < 150 ? 1 : 0]; b.press(k, 0, t % 50 < 30); } }, 20); b.still(); b.wait(0.5); }
    } b.until('door', () => g.phase === 'done', t => { for (const i of b.all) b.towards(i, midX(g.door) + (g.door.open || b.a(i) === g.key.by ? 0 : n + 1), { near: 0.3, calm: true }); if (t % 400 > 300) for (const i of b.all) if (g.actors.includes(b.a(i).on)) b.press(i, t % 800 > 400 ? 1 : -1); }, 90);
  },
  b => { careful(b, [17.5, 31.5]); let K = b.front()[0]; for (let t = 0; t < 6 && !b.g.key.by; t++) try { K = b.front()[0]; b.go(K, 38.8, { seconds: 30, near: 0.3 }); } catch { /* again */ } if (!b.g.key.by) b.until('key', () => b.g.key.by, t => { if (b.g.alien.mood === 'asleep' && b.g.alien.t > 1) b.press(K, 0, t % 60 < 30); else b.press(K); }, 20); b.gather(45, { near: 2, flag: 2, seconds: 200 }); b.home(); }, // Who is there?
  b => { // The tiny boss
    const { g } = b, tiny = () => g.actors.findIndex(a => a.size < 1), giant = () => g.actors.findIndex(a => a.size > 1.2), up = (wall, to) => {
      const G = giant(), T = tiny(); for (const i of b.front()) if (i !== G && i !== T && midX(b.a(i)) > wall - 7) b.go(i, wall - 9, { near: 1.5, hop: true }); b.go(T, wall - 5.5, { hop: true, near: 0.4 }); b.go(G, wall - 1.1, { hop: true }); b.flat(-1); for (const i of b.front()) if (i !== G && i !== T && midX(b.a(i)) > wall - 7) b.go(i, wall - 9, { near: 1.5, hop: true }); b.go(T, midX(b.a(G)) - 1.3, { near: 0.15 });
      for (let t = 0; b.a(T).y < 3.5 && t < 4; t++) { b.press(G, 0, false, true); b.tick(); b.press(G); b.wait(0.3); if (b.a(G).carry !== b.a(T)) throw new Error(`no grip ${b.where()}`); b.press(G, 0, false, true); b.tick(); b.press(G); b.until('thrown up', () => b.a(T).on, () => b.press(T, b.a(T).y > 3.9 && midX(b.a(T)) < wall + 1 ? 1 : 0), 4); } b.press(T); b.go(T, to); };
    up(13, 15.35); b.until('gate', () => g.movers[0].at >= 1, () => {}, 4); b.gather(25, { flag: 0, near: 1.7 }); b.go(b.front()[0], 27.75); b.wait(0.6); up(36, 38.35); const T = tiny(); b.go(T, 39.4); b.until('key', () => g.key.by, () => {}, 2); const G = giant(); b.go(G, 44.75, { hop: true }); b.until('gate', () => g.movers[1].at >= 1, () => {}, 4); b.home();
  },
  b => { // Over the wall
    const { g } = b, floor = p => p[1] === 0 && p[0] > 35.4 && !(p[0] > 40.4 && p[0] < 44.6); for (let t = 0; t < 60 && g.phase !== 'done'; t++) { const [i, k = i] = b.front().filter(i => midX(b.a(i)) < 19); if (i === undefined) { const k = b.all.find(k => b.a(k).on && b.a(k).state === 'free' && midX(b.a(k)) < 33); if (k !== undefined) b.go(k, 49, { near: 2 }); b.wait(0.6); if (b.all.every(i => midX(b.a(i)) > 33 && b.a(i).on || b.a(i).state === 'inside')) { b.go(b.front()[0], 46); try { b.home(); } catch { /* one went back: shoot again */ } } continue; } cannon(b, i, k, floor); }
  },
  b => { b.go(0, 17.2, { near: 0.4 }); b.go(0, 22.6, { near: 0.4 }); b.until('key', () => b.g.key.by, () => {}, 2); b.go(0, 25, { near: 0.5 }); b.go(0, 36.8, { near: 0.5 }); b.home(); }, // One bean astronaut
  b => { // Tick tock
    const { g } = b, t = g.pads.filter(p => p.id[0] === 't'), q = order(b), m = t.length - 1; for (const i of q.slice(m)) b.go(i, 6, { near: 1.5, hop: true }); q.slice(0, m).forEach((i, k) => b.go(i, midX(t[m - k]), { near: 0.3, hop: true, seconds: 12 }));
    b.go(q[m - 1], midX(t[0]), { near: 0.4 }); b.go(q[m - 1], midX(t[1]), { near: 0.4 }); b.until('gate', () => g.movers[0].at >= 1, () => {}, 4); const far = g.pads.at(-1); for (const i of order(b)) b.go(i, far.x - 1.5, { near: 1.6, hop: true, seconds: 25 }); b.until('flag', () => g.flag === 0, () => {}, 3); if (!g.key.by) b.go(b.front()[0], g.key.x);
    b.until('through', () => b.all.every(i => midX(b.a(i)) > g.movers[1].x + 2), () => { const back = b.front().at(-1); for (const i of b.front()) { const a = b.a(i), x = midX(a), gate = g.movers[1]; if (x > gate.x + 1.2) b.towards(i, gate.x + 7, { near: 0.6, hop: true }); else if (i === back && !far.down) b.towards(i, midX(far), { near: 0.2, hop: true }); else b.towards(i, gate.x + 7, { hop: true }); } }, 40); b.home();
  },
  b => { // Nobody stays behind
    const { g } = b, [one, two] = g.crates, [p] = g.pads; b.until('crate on the button', () => one.x > p.x - 0.9, () => { for (const i of b.all) b.press(i, 1); }, 15); b.still(); b.wait(0.3); if (!p.down) throw new Error('crate not on the button'); b.gather(29.3, { flag: 0, near: 2 }); b.flat(-1);
    b.until('second crate', () => two.x > 38.9, () => { for (const i of b.all) b.press(i, 1); }, 20); b.still(); const K = b.front()[0]; b.go(K, 42.3, { seconds: 15 }); b.until('key', () => g.key.by, () => {}, 2); b.home();
  },
  b => { b.until('off', () => b.g.pads[0].down, () => { b.still(); b.towards(b.front()[0], 38.75, { near: 0.3 }); }, 60); pieKey(b, 27.7); b.home(true); }, // Free pie
  b => { const { g } = b; [17.9, 27.6, 39.4].forEach((x, flag) => b.gather(x, { near: 1.6, flag })); const K = b.front()[0]; b.go(K, 43.8); if (!g.key.by) b.until('key', () => g.key.by, t => b.press(K, 0, t % 60 < 30), 3); b.gather(52, { near: 2, flag: 3 }); b.home(); }, // Dizzy gas
  b => { // Flip flop
    const { g } = b, [pa, , pc] = g.pads; b.avoid = g.pads; const [A] = order(b), on = p => { b.avoid = g.pads.filter(q => q !== p); b.go(A, midX(p), { near: 0.3, hop: true }); b.avoid = g.pads; };
    on(pa); b.wait(1.2); on(pc); b.until('open', () => g.movers.every(m => m.at >= 1), () => {}, 3); b.avoid = g.pads; b.go(A, 53, { near: 1.5, seconds: 15 }); b.gather(52, { near: 2.5 }); b.home();
  },
  b => { // The full lift
    const { g } = b, [m] = g.movers, q = order(b), half = Math.ceil(b.n / 2); q.slice(0, half).forEach((i, k) => { b.go(i, m.x + m.w - 0.47 - 0.97 * k, { near: 0.06, hop: false, seconds: 12 }); const r = q[half + k]; if (r === undefined) return; b.go(r, midX(b.a(i)) - 1.3, { near: 0.1, hop: true }); b.mount(r, i, -1.3); });
    b.until('up', () => m.at >= 1, () => {}, 8); for (const i of order(b)) b.go(i, m.x + m.w + 4, { near: 2.5, hop: true, seconds: 12 }); if (!g.key.by) b.go(b.front()[0], g.key.x + 0.45); b.home();
  },
  b => { // One at a time
    const { g } = b; const [A] = order(b); b.until('off', () => g.pads[0].down, () => b.towards(A, 34.75, { near: 0.3 }), 40); for (const i of order(b)) if (i !== A) { b.until('over', () => midX(b.a(i)) > 30.5 && b.a(i).on, t => { const a = b.a(i); if (!g.key.by && Math.abs(midX(a) - 20) < 0.5) b.press(i, 0, t % 50 < 30); else b.towards(i, 32, { near: 1.5, hop: true }); }, 25); } b.home();
  },
  b => { hunt(b); b.home(); }, // Which chicken?
  b => relay(b, [[4, 14], [20, 32], [38, 58]]), // Hot and slippery
  b => { // The way out
    const { g } = b; b.gather(20, { flag: 0 }); dial(b); b.avoid = g.pads.slice(0, 4); b.gather(52, { near: 2, flag: 1 }); b.avoid = [];
    b.until('off', () => g.pads.at(-1).down, () => { b.still(); b.towards(b.front()[0], 68.75, { near: 0.3 }); }, 60); b.gather(80.5, { near: 2, flag: 2 }); hunt(b); b.home();
  },
];
