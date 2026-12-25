import { RISE, type Army, type DotsEngine, type Happening } from "./engine";
import { BORDER, FREE, ICE_DOT, INK, LIGHT, mix, pale, rgb, SEA_DOT, SEA_EDGE, SEA_FILL, SOLDIER, TONES, WAR } from "./figures";
import { colours, MODEL_OF, shape, type ModelName, type ModelSize } from "./models";
import { ICE, SEA, STEP_RAD, type Vec, type World } from "./world";

const VERT = `precision highp float;
attribute vec3 pos; attribute vec4 color; uniform vec4 turn; uniform vec4 place; uniform vec2 view; uniform float size; uniform float flat_; varying vec3 c;
void main(){ c=color.rgb;
  if(flat_>0.5){ float lon=atan(pos.x,pos.z), lat=asin(clamp(pos.y,-1.,1.)); vec2 p=place.xy+vec2(lon/3.14159265*place.z,-lat/1.5707963*place.w); gl_Position=vec4(p/view*2.-1.,0.,1.); gl_Position.y=-gl_Position.y; gl_PointSize=size; if(color.a<.46) gl_Position=vec4(2.); return; }
  float x=turn.x*pos.x-turn.y*pos.z, z=turn.y*pos.x+turn.x*pos.z, y=turn.z*pos.y-turn.w*z; z=turn.w*pos.y+turn.z*z;
  if(z<.04){ gl_Position=vec4(2.); gl_PointSize=0.; return; }
  vec2 p=place.xy+vec2(x,-y)*place.z; gl_Position=vec4(p/view*2.-1.,0.,1.); gl_Position.y=-gl_Position.y; gl_PointSize=size*color.a*1.6*(.45+.55*sqrt(z)); }`;
const FIG = `precision highp float;
attribute vec3 pos; attribute vec3 off; attribute vec4 color; uniform vec4 turn; uniform vec4 place; uniform vec2 view; varying vec3 c;
void main(){ c=color.rgb;
  float x=turn.x*pos.x-turn.y*pos.z, z=turn.y*pos.x+turn.x*pos.z, y=turn.z*pos.y-turn.w*z; z=turn.w*pos.y+turn.z*z;
  if(z<.1&&x*x+y*y<1.02){ gl_Position=vec4(2.); gl_PointSize=0.; return; }
  vec2 p=place.xy+(vec2(x,-y)+vec2(off.x,-off.y))*place.z; gl_Position=vec4(p/view*2.-1.,0.,1.); gl_Position.y=-gl_Position.y; gl_PointSize=off.z*place.z; }`;
const FRAG = `precision mediump float; varying vec3 c; void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor=vec4(c,1.); }`;
const DISC_V = `attribute vec2 pos; uniform vec4 place; uniform vec2 view; varying vec2 q; void main(){ q=pos*1.06; vec2 p=place.xy+q*place.z; gl_Position=vec4(p/view*2.-1.,0.,1.); gl_Position.y=-gl_Position.y; }`;
const DISC_F = `precision mediump float; varying vec2 q; uniform vec3 fill; uniform vec3 line; uniform float px; void main(){ float d=length(q); float a=1.-smoothstep(1.03-px,1.03+px,d); vec3 col=mix(fill*(1.-.07*smoothstep(.55,1.,d)),line,smoothstep(1.012-px,1.012+px,d)); gl_FragColor=vec4(col*a,a); }`;

/** Something that lasts a moment: a building bursting, dust where one was placed, a ring around a land just won, a shot. */
interface Spark { kind: "burst" | "dust" | "ring" | "shot" | "clash"; p: Vec; q?: Vec; t: number; len: number; color: string; name?: ModelName; seed: number }
/** Where the Earth stands on the TV: its middle, its size before zooming, how wide the part of the screen is that it may use, and where the flat map goes. */
export interface Layout { x: number; y: number; r: number; w: number; map: { x: number; y: number; w: number; h: number } | null }
/** A number that stands next to an army on the TV; the page writes these as text. */
export interface Badge { x: number; y: number; text: string; color: string }
/** How much bigger the Earth is while a match runs: big enough to read buildings and names from the sofa. */
export const ZOOM = 2.6;
/** How big buildings stand on the Earth: big enough to tell a barracks from a tower from the sofa. */
const HOUSE = 1.5, MINI = 0.006, TANK = 0.72;
const MOST = 48000, UNIT: Record<ModelSize, number> = { s: 0.0064, m: 0.0041, l: 0.0027 };
const lerp = (a: Vec, b: Vec, k: number): Vec => { const x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, z = a[2] + (b[2] - a[2]) * k, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const noise = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

/** The Earth on the TV. One draw call for the ground and one for everything that stands on it. */
export class DotsRenderer {
  private gl: WebGLRenderingContext; private ground: WebGLProgram; private figures: WebGLProgram; private disc: WebGLProgram;
  private posBuf: WebGLBuffer; private colBuf: WebGLBuffer; private figBuf: WebGLBuffer; private quad: WebGLBuffer;
  private paint: Uint8Array; private fig = new Float32Array(MOST * 10); private n = 0; private dots: number;
  private pops = new Map<number, number>(); private sparks: Spark[] = []; private near = new Map<number, number[]>(); private pale = new Map<string, string>(); private focus = new Map<number, Vec>();
  private lon = 0.2; private lat = 0.3; private aim: Vec | null = null; private aimFor = 0; private look = 0; private shake = 0; private tour = 0; private zoom = 1;
  private tones = new Map<string, [number[], number[]]>(); private view = { x: 0, y: 0, r: 1, w: 1, h: 1 };
  private canvas: HTMLCanvasElement; private world: World; private colors = new Map<string, [number, number, number]>();
  /** How many dots the last picture had on top of the ground, for measuring. */
  drawn = 0; badges: Badge[] = [];
  /** How sharp the picture is. A TV that can't keep up gets a coarser one, which is much less to fill. */
  sharp = 1; private pace = 0.016; private steady = 0;

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.canvas = canvas; this.world = world;
    const gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true }); if (!gl) throw new Error("This screen can't draw the Earth (no WebGL)."); this.gl = gl;
    const program = (v: string, f: string) => { const p = gl.createProgram()!; for (const [t, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const sh = gl.createShader(t)!; gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader"); gl.attachShader(p, sh); } gl.linkProgram(p); return p; };
    this.ground = program(VERT, FRAG); this.figures = program(FIG, FRAG); this.disc = program(DISC_V, DISC_F);
    const buffer = (data: BufferSource | number, use: number) => { const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); if (typeof data === "number") gl.bufferData(gl.ARRAY_BUFFER, data, use); else gl.bufferData(gl.ARRAY_BUFFER, data, use); return b; };
    // After the dots of the Earth come the dots of the borders: one between every two land dots of different countries.
    // Last come the lights of the towns, each on its land dot.
    const lines = world.borders.length / 2, lights = world.lights.length, pos = new Float32Array((world.count + lines + lights) * 3); pos.set(world.pos); this.dots = world.count + lines + lights;
    for (let i = 0; i < lines; i++) pos.set(lerp(world.vec(world.land[world.borders[i * 2]]), world.vec(world.land[world.borders[i * 2 + 1]]), 0.5), (world.count + i) * 3);
    world.lights.forEach((l, i) => pos.set(world.vec(world.land[l]), (world.count + lines + i) * 3));
    this.paint = new Uint8Array(this.dots * 4); this.posBuf = buffer(pos, gl.STATIC_DRAW); this.colBuf = buffer(this.paint.byteLength, gl.DYNAMIC_DRAW); this.figBuf = buffer(this.fig.byteLength, gl.DYNAMIC_DRAW); this.quad = buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    for (let i = 0; i < world.count; i++) this.dot(i, world.kind[i] === SEA ? SEA_DOT : world.kind[i] === ICE ? ICE_DOT : FREE, world.kind[i] === SEA ? 0.22 : world.kind[i] === ICE ? 0.45 : 0.5);
    for (let i = 0; i < lights; i++) this.dot(world.count + lines + i, LIGHT, 0.15 + (i % 3) * 0.03);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  dispose() { this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
  private rgb(c: string) { let v = this.colors.get(c); if (!v) this.colors.set(c, v = rgb(c)); return v; }
  private dot(i: number, c: string, size: number) { const [r, g, b] = this.rgb(c), k = i * 4; this.paint[k] = r * 255; this.paint[k + 1] = g * 255; this.paint[k + 2] = b * 255; this.paint[k + 3] = Math.min(255, size * 255); }

  event(e: Happening, g: DotsEngine) {
    const w = this.world, at = e.at !== undefined ? w.vec(e.at) : null, n = e.who !== undefined ? g.nations[e.who] : undefined, person = n && !n.cpu, spark = (k: Omit<Spark, "t" | "seed">) => { if (this.sparks.length < 60) this.sparks.push({ ...k, t: 0, seed: Math.random() * 100 }); };
    // What a person did last is where the TV looks when it is that person's turn to be shown.
    if (person && e.n !== "take") { const to = (e.n === "march" || e.n === "sail" || e.n === "won" || e.n === "lost") && e.c !== undefined ? w.vec(w.land[w.countries[e.c].mid]) : at; if (to) this.focus.set(e.who!, to); }
    if (e.n === "take") this.pops.set(e.at!, 0);
    else if (e.n === "built" && at) { spark({ kind: "dust", p: at, len: 0.5, color: "#e7dcc0" }); if (person) this.watch(at, 3, 1); }
    else if (e.n === "burst" && at && n) { spark({ kind: "burst", p: at, len: 1, color: n.color, name: MODEL_OF[e.what as keyof typeof MODEL_OF] }); if (e.what === "hq") { this.shake = 0.6; this.watch(at, 4, 2); } }
    else if (e.n === "won" && at && n) { spark({ kind: "ring", p: at, len: 0.8, color: n.color }); if (person) this.watch(at, 2.5, 0); }
    else if (e.n === "shot" && at && e.c !== undefined) spark({ kind: "shot", p: at, q: w.vec(w.land[w.countries[e.c].mid]), len: 0.3, color: "#ffc933" });
    else if (e.n === "fight" && at) {
      spark({ kind: "clash", p: at, len: 0.4, color: e.what === "tank" ? "#ff9416" : "#ffc933" });
      // A fight with a person in it is what the TV shows; computers fighting each other only when nothing else is on.
      const people = g.nations.some(k => !k.cpu && !k.gone); if (g.armies.some(a => a.c === e.c && !a.moving && !g.nations[a.owner].cpu) || (e.c !== undefined && g.holder[e.c] >= 0 && !g.nations[g.holder[e.c]].cpu)) this.watch(at, 4, 1); else if (!people && this.aimFor < 0.5) this.watch(at, 3, 0);
    }
    else if ((e.n === "march" || e.n === "sail") && person && e.c !== undefined) this.watch(w.vec(w.land[w.countries[e.c].mid]), 5, 0);
    else if (e.n === "fallen" && at) this.watch(at, 3, 2);
  }
  /** Turns the Earth so this place is in front. A higher rank wins over what it is looking at now. */
  watch(p: Vec, seconds: number, rank: number) { if (this.aimFor > 0 && rank < this.look) return; if (this.aimFor > 0 && rank === this.look && this.aim && this.aim[0] * p[0] + this.aim[1] * p[1] + this.aim[2] * p[2] < 0.9) return; this.aim = p; this.aimFor = seconds; this.look = rank; }

  private camera(g: DotsEngine, dt: number) {
    this.aimFor -= dt; const zoom = g.phase === "playing" ? ZOOM : 1; this.zoom += (zoom - this.zoom) * Math.min(1, dt * 1.4);
    if (this.aimFor <= 0) {
      this.look = 0; this.aim = null;
      // Nothing special going on: look at one nation after another, people first.
      if (g.phase === "playing") { const alive = g.nations.filter(n => !n.gone), people = alive.filter(n => !n.cpu), list = people.length ? people : alive; if (list.length) { const n = list[this.tour++ % list.length]; this.watch(this.focus.get(g.nations.indexOf(n)) ?? this.world.vec(this.world.land[g.home(n)]), 7, 0); } }
      else this.aimFor = 1;
    }
    if (this.aim) { const lon = Math.atan2(this.aim[0], this.aim[2]), lat = Math.max(-0.75, Math.min(0.85, Math.asin(this.aim[1]))), k = 1 - Math.exp(-dt * 1.1); let d = (lon - this.lon) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; this.lon += Math.max(-1.2 * dt, Math.min(1.2 * dt, d * k)); this.lat += (lat - this.lat) * k; }
    else { this.lon += dt * 0.16; this.lat += (0.3 - this.lat) * Math.min(1, dt * 0.5); }
  }
  /** Where a place is on the TV, or null when it is on the far side. */
  spot(p: Vec, l: Layout) { const [cx, sx, cy, sy] = this.turn(), x = cx * p[0] - sx * p[2], z = sx * p[0] + cx * p[2], y = cy * p[1] - sy * z, d = sy * p[1] + cy * z, r = l.r * this.zoom; return d < 0.25 ? null : { x: l.x + x * r, y: l.y - y * r, d, r }; }
  private turn() { return [Math.cos(this.lon), Math.sin(this.lon), Math.cos(this.lat), Math.sin(this.lat)] as const; }
  /** Whether something standing here can be seen at all: on this side of the Earth and on the screen. */
  private seen(p: Vec, room = 0.12) { const [cx, sx, cy, sy] = this.turn(), x = cx * p[0] - sx * p[2], z = sx * p[0] + cx * p[2], y = cy * p[1] - sy * z, v = this.view, m = room * v.r, X = v.x + x * v.r, Y = v.y - y * v.r; return sy * p[1] + cy * z > 0.12 && X > -m && X < v.w + m && Y > -m && Y < v.h + m; }

  private put(p: Vec, high: number, x: number, y: number, size: number, c: string) {
    if (this.n >= MOST) return; const o = this.n++ * 10, f = this.fig, [r, g, b] = this.rgb(c), h = 1 + high;
    f[o] = p[0] * h; f[o + 1] = p[1] * h; f[o + 2] = p[2] * h; f[o + 3] = x; f[o + 4] = y; f[o + 5] = size; f[o + 6] = r; f[o + 7] = g; f[o + 8] = b; f[o + 9] = 1;
  }
  /** A dot model standing on a place: first all its dots a bit bigger and dark, then in colour. `grow` below 1 shows it half built. */
  private model(p: Vec, name: ModelName, size: ModelSize, color: string, scale = 1, yaw = -0.5, grow = 1, dx = 0, dy = 0) {
    const s = shape(name, size, yaw), t = colours(s, color), u = UNIT[size] * scale, d = u * 1.28;
    for (let i = 0; i < s.n; i++) if (s.rank[i] <= grow) this.put(p, 0, dx + s.x[i] * u, dy + s.y[i] * u, d + u * 1.15, INK);
    for (let i = 0; i < s.n; i++) if (s.rank[i] <= grow) this.put(p, 0, dx + s.x[i] * u, dy + s.y[i] * u, d, t[s.tint[i] * 3 + s.shade[i]]);
  }
  /** One small soldier of six dots, with the same dark edge as everything else. */
  private mini(p: Vec, dx: number, dy: number, color: string, frame: number, right: boolean) {
    const d = SOLDIER[frame], u = MINI, k = right ? u : -u; let light = this.pale.get(color); if (!light) this.pale.set(color, light = mix(color, "#ffffff", 0.3));
    for (const [x, y, size] of d) this.put(p, 0, dx + x * k, dy + y * u, (size + 0.85) * u, INK);
    for (const [x, y, size, c] of d) this.put(p, 0, dx + x * k, dy + y * u, size * u, c === "own" ? color : c || light);
  }
  /** The dots of a country, the nearest to one of them first: where an army's soldiers stand, one after the other. */
  private spots(c: number, from: number) { const key = c * 8192 + from; let list = this.near.get(key); if (!list) { if (this.near.size > 600) this.near.clear(); const w = this.world; this.near.set(key, list = [...w.countries[c].dots].sort((a, b) => w.farLand(a, from) - w.farLand(b, from))); } return list; }
  private badge(p: Vec, dx: number, dy: number, text: string, color: string) { const [cx, sx, cy, sy] = this.turn(), x = cx * p[0] - sx * p[2], z = sx * p[0] + cx * p[2], y = cy * p[1] - sy * z, v = this.view; this.badges.push({ x: v.x + (x + dx) * v.r, y: v.y - (y + dy) * v.r, text, color }); }

  /** Where an army is: in the middle of its country, or on the way to the next one, over land or over the sea. */
  private where(a: Army): Vec {
    const w = this.world, mid = (c: number) => w.vec(w.land[w.countries[c].mid]); if (!a.path.length) return mid(a.c);
    if (!a.sea) return lerp(mid(a.c), mid(a.path[0]), a.t);
    const stops = [mid(a.c), ...a.sea.map(d => w.vec(d)), mid(a.path[0])], k = a.t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(k)); return lerp(stops[i], stops[i + 1], k - i);
  }

  private things(g: DotsEngine, time: number, dt: number) {
    const w = this.world; this.n = 0; this.badges.length = 0;
    if (g.phase === "pick") for (const n of g.nations) { const p = w.vec(w.land[w.countries[n.start].mid]); if (this.seen(p)) this.model(p, "hq", "m", n.color, HOUSE * 1.15, -0.5, 1, 0, Math.abs(Math.sin(time * 3 + n.start)) * 0.014); }
    for (const h of g.houses) { const p = w.vec(w.land[h.at]); if (!this.seen(p)) continue; this.model(p, MODEL_OF[h.what], "m", g.nations[h.owner].color, HOUSE, -0.5, Math.min(1, h.age / RISE)); if (h.queue.length && h.age >= RISE) for (let i = 0; i < 3; i++) this.put(p, 0, (i - 1) * 0.011, -0.014, 0.008, (Math.floor(time * 3) + i) % 3 ? "#fff4d9" : "#ffc933"); }
    // Where every army is going: a row of dots that walks along its way.
    const mid = (c: number) => w.vec(w.land[w.countries[c].mid]);
    for (const a of g.armies) {
      if (!a.path.length) continue; const n = g.nations[a.owner], stops = [a.moving ? this.where(a) : mid(a.c), ...a.path.map(mid)]; let left = 44;
      for (let i = 0; i + 1 < stops.length && left > 0; i++) { const from = stops[i], to = stops[i + 1], far = Math.acos(Math.min(1, from[0] * to[0] + from[1] * to[1] + from[2] * to[2])), steps = Math.max(2, Math.round(far / 0.021)); for (let k = 1; k < steps && left > 0; k++, left--) { const q = lerp(from, to, (k + (time * 1.4) % 1) / steps); if (!this.seen(q, 0)) continue; this.put(q, 0, 0, 0.004, 0.0105, INK); this.put(q, 0, 0, 0.004, 0.0062, n.color); } }
    }
    // Armies: every soldier and every tank is there to see. Standing, each has a dot of the land; marching, they walk in rows.
    const taken = new Set<number>(); for (const h of g.houses) { taken.add(h.at); for (const b of w.ways[h.at]) taken.add(b); }
    for (const a of g.armies) {
      const n = g.nations[a.owner]; if (!n) continue; const soldiers = Math.ceil(a.units[0]), tanks = Math.ceil(a.units[1]), all = String(soldiers + tanks), right = a.id % 2 === 0;
      if (a.moving) {
        const p = this.where(a); if (!this.seen(p, 0.3)) continue; const to = mid(a.path[0]), [cx, sx] = this.turn(), east = cx * to[0] - sx * to[2] >= cx * p[0] - sx * p[2], yaw = east ? 0.45 : Math.PI - 0.45;
        if (a.sea) { for (let i = 1; i < 5; i++) this.put(p, 0, (east ? -1 : 1) * i * 0.012, 0.004, 0.012 - i * 0.002, "#dfe9ee"); this.model(p, "ship", "s", n.color, 1.5, yaw, 1, 0, Math.sin(time * 3 + a.id) * 0.002); this.badge(p, 0.036, 0.042, all, n.color); continue; }
        const shown = Math.min(soldiers, 80), cols = Math.max(1, Math.min(10, Math.ceil(Math.sqrt(shown * 1.8)))), rows = Math.ceil(shown / cols), few = Math.min(tanks, 12);
        for (let i = 0; i < few; i++) this.model(p, "tank", "s", n.color, TANK, yaw, 1, (i % 6 - (Math.min(few, 6) - 1) / 2) * 0.03, rows * 0.013 + 0.008 + Math.floor(i / 6) * 0.018 + Math.abs(Math.sin(time * 7 + i)) * 0.0015);
        for (let i = 0; i < shown; i++) { const row = Math.floor(i / cols), col = i % cols; this.mini(p, (col - (cols - 1) / 2) * 0.016 + (row % 2) * 0.006, (rows - 1 - row) * 0.013 + Math.abs(Math.sin(time * 9 + i * 1.7)) * 0.003, n.color, Math.floor(time * 5 + i) % 2, east); }
        this.badge(p, cols * 0.008 + 0.02, rows * 0.013 + 0.022, all, n.color); continue;
      }
      if (!this.seen(mid(a.c), 0.6)) continue;
      // Whoever holds the land stands around its middle, whoever came in stands where he came in.
      const from = g.holder[a.c] === a.owner ? w.countries[a.c].mid : a.entered, spots = this.spots(a.c, from), yaw = right ? 0.45 : Math.PI - 0.45; let at = 0, first: Vec | null = null;
      const place = () => { while (at < spots.length && taken.has(spots[at])) at++; if (at >= spots.length) return null; taken.add(spots[at]); return w.vec(w.land[spots[at++]]); };
      for (let i = Math.min(tanks, 30); i > 0; i--) { const p = place(); if (!p) break; first ??= p; this.model(p, "tank", "s", n.color, TANK, yaw, 1, a.hot > 0 ? Math.sin(time * 40 + i) * 0.0012 : 0, 0); if (a.hot > 0 && noise(Math.floor(time * 8) + i * 3 + a.id) > 0.7) this.put(p, 0, right ? 0.02 : -0.02, 0.012, 0.012, "#ff9416"); }
      for (let i = Math.min(soldiers, 150); i > 0; i--) { const p = place(); if (!p) break; first ??= p; this.mini(p, 0, 0, n.color, a.hot > 0 ? Math.floor(time * 6 + i) % 2 : 0, right); if (a.hot > 0 && noise(Math.floor(time * 12) + i * 7 + a.id) > 0.8) this.put(p, 0, right ? 0.009 : -0.009, 0.011, 0.007, "#ffc933"); }
      if (first) this.badge(first, 0, -0.012, all, n.color);
    }
    for (const s of this.sparks) {
      s.t += dt; const k = Math.min(1, s.t / s.len); if (!this.seen(s.p, 0.3)) continue;
      if (s.kind === "burst" && s.name) { // every dot of the building flies its own way and falls
        const m = shape(s.name, "m"), t = colours(m, s.color), u = UNIT.m * HOUSE;
        for (let i = 0; i < m.n; i += 2) { const a = Math.atan2(m.y[i] - m.high / 2, m.x[i]) + (noise(i + s.seed) - 0.5), out = (0.5 + noise(i * 3 + s.seed)) * 0.07 * k, up = (0.03 + noise(i * 7 + s.seed) * 0.05) * k - 0.09 * k * k; this.put(s.p, 0, m.x[i] * u + Math.cos(a) * out, Math.max(0, m.y[i] * u + Math.sin(a) * out * 0.4 + up), u * 2.2 * (1 - k * 0.7), i % 5 === 0 ? "#ff9416" : t[m.tint[i] * 3 + m.shade[i]]); }
      } else if (s.kind === "dust") for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; this.put(s.p, 0, Math.cos(a) * (0.012 + 0.03 * k), Math.sin(a) * (0.004 + 0.01 * k) + 0.002, 0.012 * (1 - k), s.color); }
      else if (s.kind === "ring") for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; this.put(s.p, 0, Math.cos(a) * 0.07 * k, Math.sin(a) * 0.07 * k, 0.014 * (1 - k), i % 2 ? s.color : INK); }
      else if (s.kind === "shot" && s.q) for (let i = 0; i < 3; i++) { const t = Math.min(1, k * 1.2 + i * 0.08); this.put(lerp(s.p, s.q, t), 0, 0, 0.03 * (1 - t) + 0.012, 0.009 - i * 0.002, s.color); }
      else if (s.kind === "clash") for (let i = 0; i < 7; i++) { const a = noise(i + s.seed) * 6.283, d = (0.01 + noise(i * 5 + s.seed) * 0.035) * (0.4 + k); this.put(s.p, 0, Math.cos(a) * d, Math.sin(a) * d * 0.6 + 0.012, 0.011 * (1 - k), i % 2 ? s.color : "#fff4d9"); }
    }
    this.sparks = this.sparks.filter(s => s.t < s.len); this.drawn = this.n;
  }

  private soil(g: DotsEngine, dt: number) {
    const w = this.world, P = this.paint; for (const [d, t] of this.pops) { if (t > 0.35) this.pops.delete(d); else this.pops.set(d, t + dt); }
    const tone = (c: string) => { let t = this.tones.get(c); if (!t) this.tones.set(c, t = [[...rgb(c)].map(v => v * 255), [...rgb(mix(c, INK, 0.38))].map(v => v * 255)]); return t; }, free = TONES.map(c => rgb(c).map(v => v * 255));
    for (let l = 0; l < w.land.length; l++) {
      const o = g.owner[l], d = w.land[l], k = d * 4; let c = free[w.countries[w.country[l]].tone], size = 0.5;
      if (o >= 0) { const [plain, edge] = tone(g.nations[o].color); c = plain; size = 0.56; if (w.shore[l].length && pale(g.nations[o].color)) c = edge; else for (const b of w.ways[l]) if (g.owner[b] !== o) { c = edge; break; } }
      const pop = this.pops.get(d); if (pop !== undefined) size *= 1 + Math.sin(Math.min(1, pop / 0.35) * Math.PI) * 0.45;
      P[k] = c[0]; P[k + 1] = c[1]; P[k + 2] = c[2]; P[k + 3] = Math.min(255, size * 255);
    }
    // Borders: thin between two lands, thicker and darker where two nations meet.
    const thin = rgb(BORDER).map(v => v * 255), thick = rgb(WAR).map(v => v * 255);
    for (let i = 0, k = w.count * 4; i < w.borders.length; i += 2, k += 4) { const a = g.owner[w.borders[i]], b = g.owner[w.borders[i + 1]], war = a !== b && a >= 0 && b >= 0, c = war ? thick : thin; P[k] = c[0]; P[k + 1] = c[1]; P[k + 2] = c[2]; P[k + 3] = war ? 62 : 34; }
  }

  render(g: DotsEngine, time: number, dt: number, l: Layout) {
    if (dt > 0 && dt < 0.2) { this.pace += (dt - this.pace) * 0.04; this.steady += dt; if (this.pace > 0.045 && this.steady > 3 && this.sharp > 0.55) { this.sharp -= 0.15; this.steady = 0; this.pace = 0.03; } }
    const gl = this.gl, c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, 1920 / Math.max(1, c.clientWidth) > 1 ? 2 : 1) * this.sharp, W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    if (!W || !H) return;
    this.camera(g, dt); this.view = { x: l.x, y: l.y, r: l.r * this.zoom, w: l.w, h: c.clientHeight };
    this.soil(g, dt); this.things(g, time, dt); this.shake = Math.max(0, this.shake - dt * 0.8);
    const jolt = this.shake * this.shake * 0.02, r = l.r * this.zoom * dpr, place = [(l.x + Math.sin(time * 71) * jolt * l.r) * dpr, (l.y + Math.cos(time * 83) * jolt * l.r) * dpr, r, r], turn = this.turn();
    gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    // The zoomed Earth is bigger than the screen: it stops where the panel on the right begins.
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, Math.round(l.w * dpr), H);
    const bind = (p: WebGLProgram, list: [string, WebGLBuffer, number, number, boolean, number, number][]) => { gl.useProgram(p); for (let i = 0; i < 3; i++) gl.disableVertexAttribArray(i); for (const [name, buf, size, type, norm, stride, off] of list) { const a = gl.getAttribLocation(p, name); if (a < 0) continue; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, size, type, norm, stride, off); } gl.uniform2f(gl.getUniformLocation(p, "view"), W, H); gl.uniform4f(gl.getUniformLocation(p, "place"), place[0], place[1], place[2], place[3]); gl.uniform4f(gl.getUniformLocation(p, "turn"), ...turn); };
    bind(this.disc, [["pos", this.quad, 2, gl.FLOAT, false, 0, 0]]); gl.uniform3f(gl.getUniformLocation(this.disc, "fill"), ...rgb(SEA_FILL)); gl.uniform3f(gl.getUniformLocation(this.disc, "line"), ...rgb(SEA_EDGE)); gl.uniform1f(gl.getUniformLocation(this.disc, "px"), 1 / r); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.colBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.paint);
    bind(this.ground, [["pos", this.posBuf, 3, gl.FLOAT, false, 0, 0], ["color", this.colBuf, 4, gl.UNSIGNED_BYTE, true, 0, 0]]); gl.uniform1f(gl.getUniformLocation(this.ground, "flat_"), 0); gl.uniform1f(gl.getUniformLocation(this.ground, "size"), r * STEP_RAD); gl.drawArrays(gl.POINTS, 0, this.dots);
    if (this.n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.figBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.fig.subarray(0, this.n * 10)); bind(this.figures, [["pos", this.figBuf, 3, gl.FLOAT, false, 40, 0], ["off", this.figBuf, 3, gl.FLOAT, false, 40, 12], ["color", this.figBuf, 4, gl.FLOAT, false, 40, 24]]); gl.drawArrays(gl.POINTS, 0, this.n); }
    if (l.map) { const m = l.map, sea = rgb(SEA_FILL); bind(this.ground, [["pos", this.posBuf, 3, gl.FLOAT, false, 0, 0], ["color", this.colBuf, 4, gl.UNSIGNED_BYTE, true, 0, 0]]); gl.scissor(Math.round(m.x * dpr), H - Math.round((m.y + m.h) * dpr), Math.round(m.w * dpr), Math.round(m.h * dpr)); gl.clearColor(sea[0], sea[1], sea[2], 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST); gl.uniform1f(gl.getUniformLocation(this.ground, "flat_"), 1); gl.uniform4f(gl.getUniformLocation(this.ground, "place"), (m.x + m.w / 2) * dpr, (m.y + m.h / 2) * dpr, m.w / 2 * dpr, m.h / 2 * dpr); gl.uniform1f(gl.getUniformLocation(this.ground, "size"), Math.max(2, m.w * dpr / 257 * 1.35)); gl.drawArrays(gl.POINTS, 0, this.world.count); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, Math.round(l.w * dpr), H); }
    gl.disable(gl.SCISSOR_TEST);
  }
}
