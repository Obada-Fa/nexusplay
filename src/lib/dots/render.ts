import { BOUNTY, CAMP, CHARGE_AFTER, CHARGE_HITS, FARM, FORT, GIFT, KINDS, reach, SPACE, type Body, type DotsEngine, type Happening, type Nation } from "./engine.ts";
import { BORDER, COAST, FREE, INK, landColor, mix, OTHER_FILL, SEA_FILL, TEXT } from "./figures.ts";
import { SEA, type Land, type World } from "./world.ts";

/** The part of the screen the map may use, in CSS pixels. The picture itself fills the whole canvas. */
export interface Layout { x: number; y: number; w: number; h: number }
/** How far the picture may move in: 1 shows the whole map. */
const CLOSE = 1.5, EDGE = 9;
/** A soldier is a speck this big (in units of the map), but never smaller than this many pixels. An army is drawn up to MOST_DOTS soldiers. */
const DOT = 0.07, LEAST = 1.15, MOST_DOTS = 1100;
/** An army stands in rows and columns, this much wider than deep. Where each soldier stands, counted from the middle outwards:
 * a new soldier joins at the edge and nobody else has to move. [across, forward], in steps of SPACE. */
const WIDE = 1.7;
const SLOTS = (() => {
  const all: [number, number, number][] = [];
  for (let x = -30; x <= 30; x++) for (let y = -18; y <= 18; y++) all.push([x, y, Math.max(Math.abs(x) / WIDE, Math.abs(y)) + Math.hypot(x / WIDE, y) * 0.001]);
  return all.sort((a, b) => a[2] - b[2]).slice(0, MOST_DOTS).map(([x, y]) => [x * SPACE, y * SPACE]);
})();
/** Where each soldier stands in a shield wall: ring after ring round the flag. */
const RINGS = (() => {
  const all: number[][] = [[0, 0]];
  for (let k = 1; all.length < MOST_DOTS; k++) { const m = Math.round(6.2832 * k); for (let j = 0; j < m; j++) { const t = j / m * 6.2832 + k * 0.6; all.push([Math.cos(t) * k * SPACE, Math.sin(t) * k * SPACE]); } }
  return all.slice(0, MOST_DOTS);
})();
/** The soldiers of one army as they are drawn: where each one is now. */
interface Army { x: Float32Array; y: Float32Array; n: number; quiet: number }
interface Spark { kind: "pop" | "take" | "burst" | "back" | "boom" | "word"; x: number; y: number; t: number; len: number; color: string; land: number; text: string }
/** What a thing that fell on the map is called on the TV. */
const WORDS = { soldiers: `+${GIFT}`, horses: "SPEED", cannon: "CANNON" };

/** Draws Dot World on the TV: the map once, on a canvas of its own, and on top of it every frame the soldiers and flags. */
export class DotsRenderer {
  private ctx: CanvasRenderingContext2D; private base: HTMLCanvasElement; private bx: CanvasRenderingContext2D;
  private world: World; private paths: Path2D[]; private canvas: HTMLCanvasElement;
  private owners: Int8Array; private colors: string[] = []; private key = "";
  /** Per land: 1 when it is drawn as cut off from its capital, and the box it lies in. */
  private off: Uint8Array; private boxes: number[][];
  /** The picture: which place of the map is in the middle of the layout, and how close. */
  private cam = { x: 0, y: 0, z: 1 }; private region = { x0: 0, y0: 0, x1: 1, y1: 1 }; private s0 = 1; private bs = 1;
  private armies = new WeakMap<Body, Army>(); private sparks: Spark[] = []; private font = "sans-serif"; private light = new Map<string, string>();
  /** How far under the middle of each land its capital's star stands: under the name. */
  private under: number[] = [];
  /** How many dots the last picture had, for the frame meter. */
  drawn = 0;

  constructor(canvas: HTMLCanvasElement, world: World) {
    const ctx = canvas.getContext("2d", { alpha: false }); this.base = document.createElement("canvas"); const bx = this.base.getContext("2d", { alpha: false });
    if (!ctx || !bx) throw new Error("This browser can't draw the map.");
    this.canvas = canvas; this.ctx = ctx; this.bx = bx; this.world = world; this.owners = new Int8Array(world.lands.length).fill(-9); this.cam.x = world.w / 2; this.cam.y = world.h / 2;
    this.paths = world.lands.map(l => { const p = new Path2D(); for (const r of l.rings) { p.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) p.lineTo(r[i], r[i + 1]); p.closePath(); } return p; });
    this.off = new Uint8Array(world.lands.length);
    this.boxes = world.lands.map(l => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const r of l.rings) for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); } return [x0, y0, x1, y1]; });
  }
  dispose() { this.base.width = this.base.height = 0; }

  /** Something happened in the match that the picture answers. */
  event(e: Happening, g: DotsEngine) {
    const who = e.who !== undefined ? g.nations[e.who] : undefined, other = e.by !== undefined ? g.nations[e.by] : undefined;
    const add = (kind: Spark["kind"], len: number, text = "", color = who?.color ?? TEXT) => this.sparks.push({ kind, x: e.x ?? 0, y: e.y ?? 0, t: 0, len, color, land: e.land ?? -1, text });
    // Between two computers it shows in the picture itself; the words are for the people.
    const ours = (who && !who.cpu) || (other && !other.cpu);
    if (e.n === "take") { add("take", 0.45); const what = e.land !== undefined ? g.kind[e.land] : 0; if (what && who && !who.cpu) add("word", 1.5, KINDS[what].toUpperCase()); }
    // The words stand above his name, not on it.
    else if (e.n === "king") { add("back", 0.9); add("word", 2.4, "THE CROWN"); this.sparks[this.sparks.length - 1].y -= 3.4; }
    else if (e.n === "bounty") { add("burst", 0.7); add("word", 1.8, `+${BOUNTY}`); }
    else if (e.n === "beaten") add("burst", 0.7); else if (e.n === "lost") add("burst", 0.45); else if (e.n === "back") add("back", 0.5);
    else if ((e.n === "guard" || e.n === "send") && who) { const a = this.armies.get(who); if (a) a.quiet = 2; }
    // Between two computers a blow from behind shows in the fight itself; the words are for the people.
    else if (e.n === "behind") { if ((who && !who.cpu) || (other && !other.cpu)) add("word", 1.3, "FROM BEHIND ×2"); }
    else if (e.n === "cannon") { add("boom", 0.6, "", "#ffffff"); add("word", 1.2, "BOOM", "#ffffff"); }
    else if (e.n === "crown") add("word", 2.4, "CAPITAL TAKEN");
    else if (e.n === "drop") add("back", 0.9, "", "#ffffff");
    else if (e.n === "pick" && e.kind) { add("burst", 0.5); add("word", 1.4, WORDS[e.kind]); }
    else if (e.n === "charge") { add("boom", 0.35); if (ours) add("word", 1.3, `CHARGE ×${CHARGE_HITS}`); }
    else if (e.n === "block") { add("back", 0.5, "", "#ffffff"); if (ours) add("word", 1.4, "THE WALL HOLDS"); }
    else if (e.n === "cut") { add("pop", 0.4); if (ours) add("word", 0.9, "CUT"); }
    else if (e.n === "cutoff") { if (ours) add("word", 2.4, "CUT OFF", other?.color ?? TEXT); }
  }
  /** The name of a land as it is written: in one row or two, and how tall a letter is, in units of the map. */
  private label(l: Land) {
    const two = l.name.length > 9 && l.name.includes(" "), rows = two ? [l.name.slice(0, l.name.lastIndexOf(" ")), l.name.slice(l.name.lastIndexOf(" ") + 1)] : [l.name], long = Math.max(...rows.map(r => r.length));
    return { rows, size: Math.max(11 / this.s0, Math.min(l.r * 3.1 / long, l.r * 0.62, 30 / this.s0)) };
  }

  // ── The map itself, drawn once and again when a land changes hands ──
  private fit(w: number, h: number, lay: Layout) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5), W = this.world, key = `${w} ${h} ${dpr} ${lay.x} ${lay.y} ${lay.w} ${lay.h}`; if (key === this.key) return dpr;
    this.key = key; this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    const s0 = this.s0 = Math.min(lay.w / W.w, lay.h / W.h), cx = lay.x + lay.w / 2, cy = lay.y + lay.h / 2;
    // A little more than the screen shows from afar, so the picture can follow a general to the edge of the map.
    const R = this.region = { x0: W.w / 2 - cx / s0 - EDGE, y0: W.h / 2 - cy / s0 - EDGE, x1: W.w / 2 + (w - cx) / s0 + EDGE, y1: W.h / 2 + (h - cy) / s0 + EDGE };
    // Sharp enough for the closest view, but never more than about seven million dots: the TV is an old laptop.
    const bs = this.bs = Math.min(s0 * CLOSE * dpr, Math.sqrt(7e6 / ((R.x1 - R.x0) * (R.y1 - R.y0))));
    this.base.width = Math.ceil((this.region.x1 - this.region.x0) * bs); this.base.height = Math.ceil((this.region.y1 - this.region.y0) * bs);
    this.under = W.lands.map(l => { const t = this.label(l); return t.rows.length * t.size * 0.52 + 0.8; });
    this.font = getComputedStyle(this.canvas).fontFamily || "sans-serif"; this.owners.fill(-9); this.paint(null); return dpr;
  }
  private units(c: CanvasRenderingContext2D) { c.setTransform(this.bs, 0, 0, this.bs, -this.region.x0 * this.bs, -this.region.y0 * this.bs); }
  private line(c: CanvasRenderingContext2D, pts: Float32Array) { c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); }
  /** Paints the whole map, or only the lands in `only` with their borders and names. */
  private paint(only: number[] | null) {
    const c = this.bx, W = this.world, px = 1 / this.bs;
    this.units(c); c.lineJoin = "round"; c.lineCap = "round";
    if (!only) {
      c.fillStyle = SEA_FILL; c.fillRect(this.region.x0, this.region.y0, this.region.x1 - this.region.x0, this.region.y1 - this.region.y0);
      c.fillStyle = OTHER_FILL; c.beginPath(); for (const land of W.other) for (const r of land) { this.line(c, r); c.closePath(); } c.fill("evenodd");
    }
    const lands = only ?? W.lands.map(l => l.id);
    for (const l of lands) {
      const o = this.owners[l]; c.fillStyle = o >= 0 ? landColor(this.colors[o]) : FREE; c.fill(this.paths[l], "evenodd"); c.strokeStyle = c.fillStyle; c.lineWidth = px; c.stroke(this.paths[l]);
      // A land that is cut off from its capital is struck through: it sends no soldiers.
      if (!this.off[l]) continue; const [x0, y0, x1, y1] = this.boxes[l], tall = y1 - y0;
      c.save(); c.clip(this.paths[l], "evenodd"); c.beginPath(); for (let t = 0; t < x1 - x0 + tall; t += 0.62) { c.moveTo(x0 + t, y0); c.lineTo(x0 + t - tall, y1); } c.strokeStyle = INK; c.globalAlpha = 0.5; c.lineWidth = 0.17; c.stroke(); c.restore(); c.globalAlpha = 1;
    }
    // Coasts light, borders dark. A border between two lands of one nation is thin, so the nation reads as one piece.
    const touched = (v: number) => !only || only.includes(v);
    for (const pass of [0, 1, 2]) {
      c.beginPath(); let any = false;
      for (const l of W.lines) {
        if (!touched(l.a) && !touched(l.b)) continue;
        const coast = l.a === SEA || l.b === SEA, land = l.a >= 0 || l.b >= 0, same = l.a >= 0 && l.b >= 0 && this.owners[l.a] === this.owners[l.b] && this.owners[l.a] >= 0;
        const kind = coast ? (land ? 2 : -1) : !land ? -1 : same ? 0 : 1; if (kind !== pass) continue;
        this.line(c, l.pts); any = true;
      }
      if (!any) continue;
      c.strokeStyle = pass === 2 ? COAST : BORDER; c.globalAlpha = pass === 0 ? 0.45 : 1; c.lineWidth = (pass === 1 ? 3 : pass === 2 ? 1.6 : 1.5) * px * Math.max(1, this.bs / 30); c.stroke(); c.globalAlpha = 1;
    }
    if (!only) { c.beginPath(); for (const l of W.lines) if ((l.a === SEA || l.b === SEA) && l.a < 0 && l.b < 0) this.line(c, l.pts); c.strokeStyle = "#2a3640"; c.lineWidth = px; c.stroke(); }
    // The short ways across the sea that join two lands, as dotted lines.
    if (!only) { c.beginPath(); for (const k of W.lanes) { c.moveTo(k.x0, k.y0); c.lineTo(k.x1, k.y1); } c.setLineDash([0.16, 0.3]); c.strokeStyle = COAST; c.lineWidth = 0.13; c.stroke(); c.setLineDash([]); }
    // The names, as big as each land has room for.
    c.setTransform(1, 0, 0, 1, 0, 0); c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
    const named = only ? W.lands.filter(l => only.includes(l.id) || l.next.some(n => only.includes(n))).map(l => l.id) : lands;
    for (const i of named) {
      const l = W.lands[i], o = this.owners[i], t = this.label(l), rows = t.rows, size = t.size * this.bs;
      c.font = `800 ${size.toFixed(1)}px ${this.font}`; c.lineWidth = size * 0.22; c.strokeStyle = o >= 0 ? landColor(this.colors[o]) : FREE; c.fillStyle = TEXT; c.globalAlpha = o >= 0 ? 0.95 : 0.7;
      rows.forEach((text, k) => { const x = (l.x - this.region.x0) * this.bs, y = (l.y - this.region.y0) * this.bs + (k - (rows.length - 1) / 2) * size * 1.02; c.strokeText(text, x, y); c.fillText(text, x, y); });
      c.globalAlpha = 1;
    }
  }
  private sync(g: DotsEngine) {
    const colors = g.nations.map(n => n.color); let all = colors.length !== this.colors.length || colors.some((c, i) => c !== this.colors[i]); this.colors = colors;
    const changed: number[] = []; for (let l = 0; l < this.owners.length; l++) {
      const off = g.owner[l] >= 0 && !g.joined[l] ? 1 : 0, was = this.off[l]; this.off[l] = off;
      if (this.owners[l] !== g.owner[l]) { if (this.owners[l] === -9) all = true; this.owners[l] = g.owner[l]; changed.push(l); } else if (off !== was) changed.push(l);
    }
    if (all) this.paint(null); else if (changed.length) this.paint(changed);
  }

  // ── One picture ──
  render(g: DotsEngine, time: number, dt: number, w: number, h: number, lay: Layout, em: number) {
    if (w < 2 || h < 2) return; const dpr = this.fit(w, h, lay), c = this.ctx, W = this.world, N = g.nations, war = g.phase === "playing" || g.phase === "countdown";
    this.sync(g);
    // The picture moves in on the people's generals when they are close to each other, and back out when they spread.
    const cx = lay.x + lay.w / 2, cy = lay.y + lay.h / 2, s0 = this.s0, people = war ? N.filter(n => !n.cpu) : [];
    let tx = W.w / 2, ty = W.h / 2, tz = 1;
    if (people.length && g.phase === "playing") {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const n of people) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
      const room = 11; tz = Math.max(1, Math.min(CLOSE, lay.w / ((x1 - x0 + room * 2) * s0), lay.h / ((y1 - y0 + room * 2) * s0))); tx = (x0 + x1) / 2; ty = (y0 + y1) / 2;
    }
    const ease = 1 - Math.exp(-dt * 1.4), cam = this.cam; cam.z += (tz - cam.z) * ease; cam.x += (tx - cam.x) * ease; cam.y += (ty - cam.y) * ease;
    const R = this.region, k = s0 * cam.z;
    cam.x = Math.max(R.x0 + cx / k, Math.min(R.x1 - (w - cx) / k, cam.x)); cam.y = Math.max(R.y0 + cy / k, Math.min(R.y1 - (h - cy) / k, cam.y));
    const left = cam.x - cx / k, top = cam.y - cy / k;
    c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingQuality = "low";
    c.drawImage(this.base, (left - R.x0) * this.bs, (top - R.y0) * this.bs, w / k * this.bs, h / k * this.bs, 0, 0, this.canvas.width, this.canvas.height);
    const units = () => c.setTransform(k * dpr, 0, 0, k * dpr, -left * k * dpr, -top * k * dpr), sx = (x: number) => (x - left) * k, sy = (y: number) => (y - top) * k;
    units(); c.lineJoin = "round"; c.lineCap = "round";

    // A land that is being taken fills up with the taker's colour.
    for (let l = 0; l < g.take.length; l++) if (g.take[l] > 0 && g.by[l] >= 0 && N[g.by[l]]) { c.globalAlpha = 0.2 + g.take[l] * 0.6; c.fillStyle = landColor(N[g.by[l]].color); c.fill(this.paths[l], "evenodd"); c.globalAlpha = 1; c.strokeStyle = N[g.by[l]].color; c.lineWidth = 0.16; c.stroke(this.paths[l]); }
    for (const s of this.sparks) if (s.kind === "take" && s.land >= 0) { c.globalAlpha = 0.55 * (1 - s.t / s.len); c.fillStyle = "#ffffff"; c.fill(this.paths[s.land], "evenodd"); c.globalAlpha = 1; }

    // Every soldier is a speck. They stand in rows and columns behind their flag, and the block turns to face where it walks.
    const r = Math.max(DOT, LEAST / k), round = r * k * dpr >= 2.2, L = W.lands;
    const speck = (x: number, y: number, q: number) => { if (round) { c.moveTo(x + q, y); c.arc(x, y, q, 0, 6.2832); } else c.rect(x - q, y - q, q * 2, q * 2); };
    const circle = (x: number, y: number, q: number) => { c.moveTo(x + q, y); c.arc(x, y, q, 0, 6.2832); };
    /** Guards stand in a square above the name of their land. */
    const guardAt = (l: number, j: number): [number, number] => { const land = L[l], cols = Math.ceil(Math.sqrt(g.guards[l])); return [land.x + (j % cols - (cols - 1) / 2) * SPACE, land.y - CAMP - Math.floor(j / cols) * SPACE]; };
    const pale = (color: string) => { let v = this.light.get(color); if (!v) this.light.set(color, v = mix(color, "#ffffff", 0.55)); return v; };
    // Every army on the map: the generals', and the parts they sent ahead.
    const bodies: { b: Body; i: number; g: Nation | null; a: Army; up: boolean }[] = [];
    const army = (b: Body) => { let a = this.armies.get(b); if (!a) this.armies.set(b, a = { x: new Float32Array(MOST_DOTS), y: new Float32Array(MOST_DOTS), n: 0, quiet: 0 }); return a; };
    N.forEach((n, i) => bodies.push({ b: n, i, g: n, a: army(n), up: n.down <= 0 })); for (const q of g.squads) bodies.push({ b: q, i: q.n, g: null, a: army(q), up: true });
    const flashes: number[] = [], arrows: number[] = [], walls: number[] = [];
    for (const u of bodies) {
      const { b, a } = u, n = N[u.i], want = u.up ? Math.min(MOST_DOTS, b.soldiers) : 0, foe = u.up && b.hot > 0;
      // A soldier who falls is the one nearest to the enemy; one from the back runs up into his place.
      while (a.n > want) {
        let at = a.n - 1; if (foe) { let least = 1e9; for (let j = 0; j < a.n; j++) { const d = (a.x[j] - b.fx) ** 2 + (a.y[j] - b.fy) ** 2; if (d < least) { least = d; at = j; } } }
        if (a.quiet <= 0 && this.sparks.length < 220) this.sparks.push({ kind: "pop", x: a.x[at], y: a.y[at], t: 0, len: 0.3, color: n.color, land: -1, text: "" });
        a.n--; a.x[at] = a.x[a.n]; a.y[at] = a.y[a.n];
      }
      while (a.n < want) { a.x[a.n] = b.x; a.y[a.n] = b.y; a.n++; }
      a.quiet = Math.max(0, a.quiet - 1); if (!a.n) continue;
      const fx = Math.cos(b.face), fy = Math.sin(b.face), front = SPACE * Math.sqrt(a.n / WIDE) / 2, marching = !foe && (u.g ? u.g.m > 0.1 : true), pull = Math.min(1, dt * 9);
      // A shield wall: ring after ring round the flag, with no front and no back.
      if (u.g?.wall) {
        for (let j = 0; j < a.n; j++) { const s = RINGS[j]; a.x[j] += (b.x + s[0] - a.x[j]) * pull; a.y[j] += (b.y + s[1] - a.y[j]) * pull; }
        walls.push(u.i, b.x, b.y, SPACE * (Math.sqrt(a.n / Math.PI) + 1.6));
        if (foe) { const dx = b.fx - b.x, dy = b.fy - b.y, d = Math.hypot(dx, dy) || 1, at = Math.min(d * 0.5, SPACE * Math.sqrt(a.n / Math.PI) + 0.3); for (let q = 0; q < 3; q++) flashes.push(b.x + dx / d * at + (Math.random() - 0.5) * 0.8, b.y + dy / d * at + (Math.random() - 0.5) * 0.8); }
        continue;
      }
      for (let j = 0; j < a.n; j++) {
        const s = SLOTS[j]; let ahead = s[1];
        // On the march the rows step in turn; in a fight the front rows push into the enemy and fall back, again and again.
        if (marching) ahead += Math.sin(time * 13 + s[1] * 9) * 0.03;
        else if (foe) { const push = (s[1] - front + SPACE * 3.5) / (SPACE * 3.5); if (push > 0) ahead += push * 0.42 * (0.5 + 0.5 * Math.sin(time * 15 + j * 2.1)); }
        const tx = b.x - fy * s[0] + fx * ahead, ty = b.y + fx * s[0] + fy * ahead;
        a.x[j] += (tx - a.x[j]) * pull; a.y[j] += (ty - a.y[j]) * pull;
      }
      // An arrow before the front row shows which way the army faces: its back is the other side.
      arrows.push(u.i, b.x, b.y, fx, fy, front + 0.5, Math.min(1.5, 0.4 + front * 0.7), b.back > 0 ? 1 : 0, u.g && u.g.run >= CHARGE_AFTER ? 1 : 0);
      // Sparks fly where two armies meet, on the side where the enemy is.
      if (foe) { const dx = b.fx - b.x, dy = b.fy - b.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, at = Math.min(d * 0.5, reach(b.soldiers) * 0.8 + 0.3), many = b.back > 0 || (u.g && u.g.impact > 0) ? 6 : 3; for (let q = 0; q < many; q++) { const side = (Math.random() - 0.5) * SPACE * Math.sqrt(a.n * WIDE); flashes.push(b.x + ux * at - uy * side + (Math.random() - 0.5) * 0.3, b.y + uy * at + ux * side + (Math.random() - 0.5) * 0.3); } }
    }
    let count = 0;
    N.forEach((n, i) => {
      c.fillStyle = n.color;
      for (const u of bodies) if (u.i === i && u.a.n) { c.globalAlpha = u.g && n.safe > 0 && Math.floor(time * 8) % 2 ? 0.45 : 1; c.beginPath(); for (let j = 0; j < u.a.n; j++) speck(u.a.x[j], u.a.y[j], r); c.fill(); count += u.a.n; }
      c.globalAlpha = 1; c.beginPath();
      for (const q of g.recruits) if (q.n === i) { speck(q.x, q.y, r); count++; }
      for (let l = 0; l < g.guards.length; l++) if (g.owner[l] === i) for (let j = 0; j < g.guards[l]; j++) { const [x, y] = guardAt(l, j); speck(x, y, r); count++; }
      c.fill();
    });
    for (let q = 0; q < arrows.length; q += 9) {
      const [i, x, y, fx, fy, ahead, wide, hit, rush] = arrows.slice(q, q + 9), deep = wide * 0.5, at = (f: number, s: number): [number, number] => [x + fx * f - fy * s, y + fy * f + fx * s];
      c.strokeStyle = hit && Math.floor(time * 10) % 2 ? "#ffffff" : pale(N[i].color); c.lineWidth = Math.max(0.1, 1.8 / k); c.beginPath(); c.moveTo(...at(ahead - deep, -wide)); c.lineTo(...at(ahead, 0)); c.lineTo(...at(ahead - deep, wide)); c.stroke();
      // A charge: two more arrows in white before the first, and lines that trail behind the army.
      if (!rush) continue; c.strokeStyle = "#ffffff"; c.lineWidth = Math.max(0.13, 2.4 / k); c.beginPath();
      for (const f of [0.55, 1.1]) { c.moveTo(...at(ahead + f - deep, -wide)); c.lineTo(...at(ahead + f, 0)); c.lineTo(...at(ahead + f - deep, wide)); }
      for (const side of [-1, 0, 1]) { const from = ahead + 0.3 + (side ? 0 : 0.5) + (time * 6 + side) % 1 * 0.5; c.moveTo(...at(-from, side * wide * 0.8)); c.lineTo(...at(-from - 1.3, side * wide * 0.8)); }
      c.stroke();
    }
    // A shield wall has a ring round it in its nation's colour, and a white one inside.
    for (let q = 0; q < walls.length; q += 4) {
      const [i, x, y, far] = walls.slice(q, q + 4);
      c.strokeStyle = INK; c.lineWidth = Math.max(0.3, 4.4 / k); c.beginPath(); circle(x, y, far); c.stroke();
      c.strokeStyle = pale(N[i].color); c.lineWidth = Math.max(0.17, 2.4 / k); c.beginPath(); circle(x, y, far); c.stroke();
    }
    // A thin frame round the guards of a land: a camp, not an army on the move.
    c.strokeStyle = "#ffffff"; c.globalAlpha = 0.55; c.lineWidth = Math.max(0.045, 1 / k); c.beginPath();
    for (let l = 0; l < g.guards.length; l++) { const n = g.guards[l]; if (n <= 0) continue; const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), land = L[l], pad = SPACE * 0.75; c.rect(land.x - (cols - 1) * SPACE / 2 - pad, land.y - CAMP - (rows - 1) * SPACE - pad, (cols - 1) * SPACE + pad * 2, (rows - 1) * SPACE + pad * 2); }
    c.stroke(); c.globalAlpha = 1;
    if (flashes.length) { c.fillStyle = "#ffffff"; c.beginPath(); for (let q = 0; q < flashes.length; q += 2) speck(flashes[q], flashes[q + 1], r * 1.25); c.fill(); }
    this.drawn = count;

    // A fort, a farm or a port has its sign under the name of the land: a tower, an ear of corn or an anchor, on its owner's colour.
    const capital = new Uint8Array(L.length); if (war) N.forEach((n, i) => { if (n.home >= 0 && g.owner[n.home] === i) capital[n.home] = 1; });
    for (let l = 0; l < L.length; l++) {
      const what = g.kind[l]; if (!what) continue; const o = g.owner[l], x = L[l].x - (capital[l] ? 0.95 : 0), y = L[l].y + (this.under[l] ?? 1.2) + 0.1, q = 0.9;
      c.fillStyle = o >= 0 && N[o] ? pale(N[o].color) : TEXT; c.strokeStyle = INK; c.lineWidth = 0.14; c.beginPath(); circle(x, y, q); c.fill(); c.stroke();
      c.fillStyle = INK; c.lineWidth = 0.15; c.beginPath();
      if (what === FORT) { c.rect(x - 0.42, y - 0.12, 0.84, 0.58); for (const dx of [-0.42, -0.11, 0.2]) c.rect(x + dx, y - 0.46, 0.22, 0.36); c.fill(); c.fillStyle = o >= 0 && N[o] ? pale(N[o].color) : TEXT; c.fillRect(x - 0.1, y + 0.14, 0.2, 0.32); }
      else if (what === FARM) { c.moveTo(x, y + 0.52); c.lineTo(x, y - 0.5); for (const dy of [-0.2, 0.04, 0.28]) { c.moveTo(x - 0.32, y + dy - 0.22); c.lineTo(x, y + dy + 0.06); c.lineTo(x + 0.32, y + dy - 0.22); } c.stroke(); }
      else { c.moveTo(x, y - 0.26); c.lineTo(x, y + 0.5); c.moveTo(x - 0.26, y - 0.08); c.lineTo(x + 0.26, y - 0.08); c.moveTo(x + 0.42, y + 0.08); c.arc(x, y + 0.08, 0.42, 0, Math.PI); c.moveTo(x + 0.13, y - 0.39); c.arc(x, y - 0.39, 0.13, 0, 6.2832); c.stroke(); }
    }
    // Every capital has a star in its nation's colour, under the name of the land. It beats while somebody is taking it.
    N.forEach((n, i) => {
      const l = n.home; if (l < 0 || g.owner[l] !== i || !war) return; const hit = g.by[l] >= 0 && g.by[l] !== i, q = 0.78 * (hit ? 1.2 + 0.25 * Math.sin(time * 12) : 1), x = L[l].x + (g.kind[l] ? 0.95 : 0), y = L[l].y + (this.under[l] ?? 1.2);
      c.beginPath(); for (let j = 0; j < 10; j++) { const t = -Math.PI / 2 + j * Math.PI / 5, d = j % 2 ? q * 0.45 : q; c[j ? "lineTo" : "moveTo"](x + Math.cos(t) * d, y + Math.sin(t) * d); } c.closePath();
      c.fillStyle = hit && Math.floor(time * 6) % 2 ? "#ffffff" : pale(n.color); c.strokeStyle = INK; c.lineWidth = 0.16; c.fill(); c.stroke();
    });
    // What fell on the map: a white box in a ring that beats, so it is seen from the sofa.
    for (const d of g.drops) {
      if (d.left < 5 && Math.floor(time * 6) % 2) continue; const beat = 0.5 + 0.5 * Math.sin(time * 5 + d.id);
      c.strokeStyle = "#ffffff"; c.lineWidth = 0.12; c.globalAlpha = 0.9 - beat * 0.5; c.beginPath(); circle(d.x, d.y, 0.95 + beat * 0.5); c.stroke(); c.globalAlpha = 1;
      c.fillStyle = "#ffffff"; c.strokeStyle = INK; c.lineWidth = 0.14; c.beginPath(); c.rect(d.x - 0.42, d.y - 0.42, 0.84, 0.84); c.fill(); c.stroke(); c.beginPath(); c.moveTo(d.x - 0.42, d.y); c.lineTo(d.x + 0.42, d.y); c.moveTo(d.x, d.y - 0.42); c.lineTo(d.x, d.y + 0.42); c.stroke();
    }

    // What just happened: a soldier falls, an army breaks, a general comes back, a cannon fires.
    let alive = 0;
    for (const s of this.sparks) {
      s.t += dt; if (s.t >= s.len) continue; this.sparks[alive++] = s; const p = s.t / s.len;
      if (s.kind === "pop") { c.globalAlpha = 1 - p; c.fillStyle = "#ffffff"; c.beginPath(); speck(s.x, s.y, r * (1.2 + p)); c.fill(); }
      else if (s.kind === "burst") { c.globalAlpha = 1 - p; c.strokeStyle = s.color; c.lineWidth = 0.5 * (1 - p) + 0.08; c.beginPath(); circle(s.x, s.y, 0.6 + p * 4.5); c.stroke(); c.strokeStyle = "#ffffff"; c.lineWidth = 0.12; c.beginPath(); circle(s.x, s.y, 0.3 + p * 3.2); c.stroke(); }
      else if (s.kind === "back") { c.globalAlpha = p; c.strokeStyle = s.color; c.lineWidth = 0.2; c.beginPath(); circle(s.x, s.y, 0.6 + (1 - p) * 3.5); c.stroke(); }
      else if (s.kind === "boom") { c.globalAlpha = (1 - p) * 0.85; c.fillStyle = "#ffffff"; c.beginPath(); circle(s.x, s.y, 0.5 + p * 2.6); c.fill(); }
      c.globalAlpha = 1;
    }
    this.sparks.length = alive;

    // The generals: a flag each, and his name with how many soldiers he has. While he takes a land a bar under the name fills up.
    const lead = g.phase === "playing" ? g.king : -1;
    const flag = (x: number, y: number, tall: number, color: string, wave: number) => {
      c.fillStyle = "#ffffff"; c.strokeStyle = INK; c.lineWidth = 0.1; c.beginPath(); circle(x, y, tall * 0.105); c.fill(); c.stroke();
      c.strokeStyle = INK; c.lineWidth = tall * 0.14; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - tall); c.stroke(); c.strokeStyle = "#ffffff"; c.lineWidth = tall * 0.066; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - tall); c.stroke();
      c.fillStyle = color; c.strokeStyle = INK; c.lineWidth = 0.12; c.beginPath(); c.moveTo(x, y - tall * 1.02); c.lineTo(x + tall * 0.64, y - tall * 0.83 + wave); c.lineTo(x, y - tall * 0.6); c.closePath(); c.fill(); c.stroke();
    };
    N.forEach((n, i) => { if (n.down > 0) return; c.globalAlpha = n.safe > 0 && Math.floor(time * 8) % 2 === 1 ? 0.45 : 1; flag(n.x, n.y, 2.1, n.color, Math.sin(time * 6 + i) * 0.08); c.globalAlpha = 1; });
    for (const q of g.squads) flag(q.x, q.y, 1.25, N[q.n].color, Math.sin(time * 6 + q.id) * 0.05);

    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.textAlign = "center"; c.textBaseline = "middle";
    const big = g.phase === "countdown";
    const pill = (text: string, x: number, y: number, size: number, fill: string, ink: string) => {
      c.font = `800 ${size.toFixed(1)}px ${this.font}`; const wide = c.measureText(text).width + size * 1.1, tall = size * 1.45; x = Math.max(wide / 2 + 4, Math.min(w - wide / 2 - 4, x)); y = Math.max(lay.y - em + tall / 2 + 4, Math.min(h - tall / 2 - 4, y));
      c.fillStyle = fill; c.strokeStyle = INK; c.lineWidth = Math.max(2, size * 0.16); c.beginPath(); c.roundRect(x - wide / 2, y - tall / 2, wide, tall, tall / 2); c.fill(); c.stroke(); c.fillStyle = ink; c.fillText(text, x, y + size * 0.04);
    };
    // A part that was sent ahead shows only how many it is; what fell shows what it is.
    if (war) for (const q of g.squads) pill(String(q.soldiers), sx(q.x), sy(q.y - 1.5) - em * 0.6, em * 0.8, N[q.n].color, INK);
    if (war) for (const d of g.drops) if (!(d.left < 5 && Math.floor(time * 6) % 2)) pill(WORDS[d.kind], sx(d.x), sy(d.y - 0.9) - em * 0.9, em * 1.05, "#ffffff", INK);
    // What a special land is, in a word under its sign.
    if (war) { c.font = `800 ${(em * 0.85).toFixed(1)}px ${this.font}`; c.lineWidth = em * 0.22; c.strokeStyle = INK; c.fillStyle = TEXT; for (let l = 0; l < L.length; l++) { const what = g.kind[l]; if (!what) continue; const x = sx(L[l].x - (capital[l] ? 0.95 : 0)), y = sy(L[l].y + (this.under[l] ?? 1.2) + 1.1) + em * 0.6, text = KINDS[what].toUpperCase(); c.strokeText(text, x, y); c.fillText(text, x, y); } }
    // A land that is cut off says so, under everything else it shows.
    if (war) { c.font = `800 ${(em * 0.85).toFixed(1)}px ${this.font}`; c.lineWidth = em * 0.22; c.strokeStyle = INK; c.fillStyle = TEXT; for (let l = 0; l < L.length; l++) { if (!this.off[l]) continue; const x = sx(L[l].x), y = sy(L[l].y + (this.under[l] ?? 1.2) + (g.kind[l] ? 1.1 : -0.5)) + em * (g.kind[l] ? 1.6 : 0.6); c.strokeText("CUT OFF", x, y); c.fillText("CUT OFF", x, y); } }
    N.forEach((n, i) => {
      if (n.down > 0 || !war) return; const size = em * (big && !n.cpu ? 1.5 : n.cpu ? 0.92 : 1.1), text = big ? n.name : `${n.name}  ${n.soldiers}`;
      c.font = `800 ${size.toFixed(1)}px ${this.font}`; const wide = c.measureText(text).width + size * 1.1, tall = size * 1.45;
      // A general out of the picture keeps his name at the edge, on the side where he is.
      const x = Math.max(wide / 2 + 4, Math.min(w - wide / 2 - 4, sx(n.x))), y = Math.max(lay.y - em + tall / 2 + 4, Math.min(h - tall / 2 - 4, sy(n.y - 2.2 - reach(n.soldiers) * 0.25) - tall / 2 - (big && !n.cpu ? Math.abs(Math.sin(time * 5)) * size * 0.5 : 0)));
      c.fillStyle = n.color; c.strokeStyle = INK; c.lineWidth = Math.max(2, size * 0.16); c.beginPath(); c.roundRect(x - wide / 2, y - tall / 2, wide, tall, tall / 2); c.fill(); c.stroke();
      c.fillStyle = INK; c.fillText(text, x, y + size * 0.04);
      // Whoever has the most lands wears a crown on his name, big enough to be found from the sofa.
      if (i === lead) { const u = size * 2.3, x0 = x - u / 2, y0 = y - tall / 2 - size * 0.14; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0, y0 - u * 0.56); c.lineTo(x0 + u * 0.27, y0 - u * 0.3); c.lineTo(x0 + u * 0.5, y0 - u * 0.7); c.lineTo(x0 + u * 0.73, y0 - u * 0.3); c.lineTo(x0 + u, y0 - u * 0.56); c.lineTo(x0 + u, y0); c.closePath(); c.fillStyle = "#FFD23A"; c.strokeStyle = INK; c.lineWidth = Math.max(2, size * 0.16); c.fill(); c.stroke(); }
      // Under the name: what he picked up, and how far he is with the land he is taking.
      let below = y + tall / 2 + size * 0.22; const has = [n.run >= CHARGE_AFTER ? "CHARGE" : "", n.wall ? "WALL" : "", n.fast > 0 ? `SPEED ${Math.ceil(n.fast)}` : "", n.cannon ? "CANNON" : ""].filter(Boolean).join("  ");
      if (has && !big) { const s2 = size * 0.72; pill(has, x, below + s2 * 0.72, s2, INK, "#ffffff"); below += s2 * 1.45 + size * 0.2; }
      const land = W.at(n.x, n.y), taking = land >= 0 && g.by[land] === i ? g.take[land] : 0;
      if (taking > 0 && !big) { const bw = Math.max(wide, size * 5), bh = size * 0.42; c.fillStyle = INK; c.beginPath(); c.roundRect(x - bw / 2, below, bw, bh, bh / 2); c.fill(); c.fillStyle = "#ffffff"; c.beginPath(); c.roundRect(x - bw / 2 + 2, below + 2, Math.max(bh - 4, (bw - 4) * taking), bh - 4, (bh - 4) / 2); c.fill(); }
    });
    // Words that rise from where it happened and fade.
    for (const s of this.sparks) if (s.kind === "word") {
      const p = s.t / s.len, size = em * (s.len > 2 ? 2.1 : 1.45) * (p < 0.12 ? 0.6 + p / 0.12 * 0.4 : 1); c.font = `900 ${size.toFixed(1)}px ${this.font}`; c.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1;
      const wide = c.measureText(s.text).width, x = Math.max(wide / 2 + 8, Math.min(w - wide / 2 - 8, sx(s.x))), y = Math.max(lay.y + size, Math.min(h - size, sy(s.y - 1.2) - p * em * 2.2));
      c.lineWidth = size * 0.26; c.strokeStyle = INK; c.strokeText(s.text, x, y); c.fillStyle = s.color; c.fillText(s.text, x, y); c.globalAlpha = 1;
    }
  }
}
