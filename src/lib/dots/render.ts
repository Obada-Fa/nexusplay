import type { DotsEngine, Happening } from "./engine";
import { BURNT, FIGURES, FREE, GOLD_DOT, ICE_DOT, INK, mix, pale, rgb, SEA_DOT, SEA_FILL, type Dot } from "./figures";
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

interface Walker { p: Vec; to: number; pace: number; step: number }
interface Boom { p: Vec; t: number; big: boolean; seeds: number[] }
export interface Layout { x: number; y: number; r: number; map: { x: number; y: number; w: number; h: number } | null }
const MOST = 9000, unit = 0.0112;
const lerp = (a: Vec, b: Vec, k: number): Vec => { const x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, z = a[2] + (b[2] - a[2]) * k, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

/** The Earth on the TV. One draw call for the ground and one for everything that stands on it. */
export class DotsRenderer {
  private gl: WebGLRenderingContext; private ground: WebGLProgram; private figures: WebGLProgram; private disc: WebGLProgram;
  private posBuf: WebGLBuffer; private colBuf: WebGLBuffer; private figBuf: WebGLBuffer; private quad: WebGLBuffer;
  private paint: Uint8Array; private fig = new Float32Array(MOST * 10); private n = 0;
  private pops = new Map<number, number>(); private walkers = new Map<number, Walker[]>(); private booms: Boom[] = [];
  private lon = 0.2; private lat = 0.3; private aim: Vec | null = null; private aimFor = 0; private look = 0; private shake = 0; private tones = new Map<string, [number[], number[]]>();
  private canvas: HTMLCanvasElement; private world: World; private colors = new Map<string, [number, number, number]>();

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.canvas = canvas; this.world = world;
    const gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true }); if (!gl) throw new Error("This screen can't draw the Earth (no WebGL)."); this.gl = gl;
    const program = (v: string, f: string) => { const p = gl.createProgram()!; for (const [t, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const sh = gl.createShader(t)!; gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader"); gl.attachShader(p, sh); } gl.linkProgram(p); return p; };
    this.ground = program(VERT, FRAG); this.figures = program(FIG, FRAG); this.disc = program(DISC_V, DISC_F);
    const buffer = (data: BufferSource | number, use: number) => { const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); if (typeof data === "number") gl.bufferData(gl.ARRAY_BUFFER, data, use); else gl.bufferData(gl.ARRAY_BUFFER, data, use); return b; };
    this.paint = new Uint8Array(world.count * 4); this.posBuf = buffer(world.pos as Float32Array<ArrayBuffer>, gl.STATIC_DRAW); this.colBuf = buffer(this.paint.byteLength, gl.DYNAMIC_DRAW); this.figBuf = buffer(this.fig.byteLength, gl.DYNAMIC_DRAW); this.quad = buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    for (let i = 0; i < world.count; i++) this.dot(i, world.kind[i] === SEA ? SEA_DOT : world.kind[i] === ICE ? ICE_DOT : FREE, world.kind[i] === SEA ? 0.22 : world.kind[i] === ICE ? 0.45 : 0.5);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  dispose() { this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
  private rgb(c: string) { let v = this.colors.get(c); if (!v) this.colors.set(c, v = rgb(c)); return v; }
  private dot(i: number, c: string, size: number) { const [r, g, b] = this.rgb(c), k = i * 4; this.paint[k] = r * 255; this.paint[k + 1] = g * 255; this.paint[k + 2] = b * 255; this.paint[k + 3] = Math.min(255, size * 255); }

  event(e: Happening) {
    if (e.n === "take") this.pops.set(e.at!, 0);
    else if (e.n === "boom" || e.n === "bigboom" || e.n === "stopped") { this.booms.push({ p: this.world.vec(e.at!), t: 0, big: e.n === "bigboom", seeds: Array.from({ length: e.n === "bigboom" ? 90 : 26 }, () => Math.random()) }); if (e.n === "bigboom") { this.shake = 1; this.watch(this.world.vec(e.at!), 4, 3); } }
    else if (e.n === "landing") this.watch(this.world.vec(e.at!), 4, 1);
    else if (e.n === "fallen" && e.at !== undefined) this.watch(this.world.vec(e.at), 3, 2);
  }
  /** Turns the Earth so this place is in front. A higher rank wins over what it is looking at now. */
  watch(p: Vec, seconds: number, rank: number) { if (this.aimFor > 0 && rank < this.look) return; this.aim = p; this.aimFor = seconds; this.look = rank; }

  private camera(g: DotsEngine, dt: number) {
    this.aimFor -= dt; const atom = g.shots.find(s => s.what === "atom"); if (atom) this.watch(this.world.vec(this.world.land[atom.b]), 1, 3);
    if (this.aimFor <= 0) {
      this.look = 0; this.aim = null;
      // Rather a fight between nations, and rather one with a person in it.
      const hot = g.phase === "playing" ? g.attacks.filter(a => a.to >= 0 && a.front.length && a.troops > 15) : [], score = (a: typeof hot[0]) => a.troops * (g.nations[a.from].cpu ? 1 : 3) * (g.nations[a.to].cpu ? 1 : 3) * (0.5 + Math.random());
      const best = hot.sort((a, b) => score(b) - score(a))[0]; if (best) this.watch(this.world.vec(this.world.land[best.front[0]]), 6, 0); else this.aimFor = 1;
    }
    if (this.aim) { const lon = Math.atan2(this.aim[0], this.aim[2]), lat = Math.max(-0.75, Math.min(0.85, Math.asin(this.aim[1]))), k = 1 - Math.exp(-dt * 1.6); let d = (lon - this.lon) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; this.lon += Math.max(-1.6 * dt, Math.min(1.6 * dt, d * k)); this.lat += (lat - this.lat) * k; }
    else { this.lon += dt * (g.phase === "playing" ? 0.1 : 0.16); this.lat += (0.3 - this.lat) * Math.min(1, dt * 0.5); }
  }
  /** Where a place is on the TV, or null when it is on the far side. */
  spot(p: Vec, l: Layout) { const [cx, sx, cy, sy] = this.turn(), x = cx * p[0] - sx * p[2], z = sx * p[0] + cx * p[2], y = cy * p[1] - sy * z, d = sy * p[1] + cy * z; return d < 0.25 ? null : { x: l.x + x * l.r, y: l.y - y * l.r, d }; }
  private turn() { return [Math.cos(this.lon), Math.sin(this.lon), Math.cos(this.lat), Math.sin(this.lat)] as const; }

  private put(p: Vec, high: number, x: number, y: number, size: number, c: string) {
    if (this.n >= MOST) return; const o = this.n++ * 10, f = this.fig, [r, g, b] = this.rgb(c), h = 1 + high;
    f[o] = p[0] * h; f[o + 1] = p[1] * h; f[o + 2] = p[2] * h; f[o + 3] = x; f[o + 4] = y; f[o + 5] = size; f[o + 6] = r; f[o + 7] = g; f[o + 8] = b; f[o + 9] = 1;
  }
  /** A figure with a dark edge: first all its dots a bit bigger and dark, then in colour. */
  private figure(p: Vec, dots: Dot[], color: string, scale = 1, high = 0, turn = 0, up = 0) {
    const c = Math.cos(turn), s = Math.sin(turn), u = unit * scale;
    for (const edge of [true, false]) for (const [x, y, size, paint] of dots) this.put(p, high, (x * c - y * s) * u, (x * s + y * c) * u + up, (size + (edge ? 0.75 : 0)) * u, edge ? INK : paint || color);
  }

  private things(g: DotsEngine, time: number, dt: number) {
    const w = this.world, at = (land: number) => w.vec(w.land[land]); this.n = 0;
    for (const l of g.gold) if (!g.houses.some(h => h.at === l) && g.burnt[l] <= 0) this.figure(at(l), FIGURES.gold, GOLD_DOT, 0.7);
    if (g.phase === "pick") for (const n of g.nations) { const jump = Math.abs(Math.sin(time * 3 + n.start)) * 0.012; this.figure(at(n.start), FIGURES.soldier[0], n.color, 1.7, 0, 0, jump); }
    for (const h of g.houses) { this.figure(at(h.at), FIGURES[h.what], g.nations[h.owner].color, 0.95); if (h.what === "base") this.put(at(h.at), 0, 0, unit * 4.9, unit * 1.1, h.wait > 0 ? "#8a8578" : "#f2542d"); }
    // Soldiers walk from behind the front to the dots that are next.
    for (const id of this.walkers.keys()) if (!g.attacks.some(a => a.id === id)) this.walkers.delete(id);
    for (const a of g.attacks) {
      if (!a.front.length) continue; let list = this.walkers.get(a.id); if (!list) this.walkers.set(a.id, list = []); const want = Math.max(2, Math.min(12, Math.round(Math.sqrt(a.troops) * 0.8)));
      while (list.length > want) list.pop();
      if (list.length < want) { const to = a.front[Math.floor(Math.random() * a.front.length)]; let from = to; for (let i = 0; i < 4; i++) { const back = w.ways[from].filter(b => g.owner[b] === a.from); if (!back.length) break; from = back[Math.floor(Math.random() * back.length)]; } list.push({ p: at(from), to, pace: 0.07 + Math.random() * 0.04, step: Math.random() }); }
      for (const k of list) {
        const to = at(k.to), d = Math.hypot(to[0] - k.p[0], to[1] - k.p[1], to[2] - k.p[2]); k.step += dt * 4;
        if (d < 0.01 || g.owner[k.to] === a.from) k.to = a.front[Math.floor(Math.random() * a.front.length)];
        if (d > 0.004) k.p = lerp(k.p, to, Math.min(1, k.pace * dt * Math.max(1, d * 18) / d));
        this.figure(k.p, FIGURES.soldier[Math.floor(k.step) % 2], g.nations[a.from].color, 1);
      }
    }
    for (const s of g.ships) { const i = Math.min(s.path.length - 1, Math.floor(s.at)), p = lerp(w.vec(s.path[i]), w.vec(s.path[Math.min(s.path.length - 1, i + 1)]), s.at % 1); for (let k = 1; k < 5; k++) if (i - k >= 0) this.put(w.vec(s.path[i - k]), 0, 0, 0, unit * (1.6 - k * 0.25), "#ffffff"); this.figure(p, FIGURES.ship, g.nations[s.from].color, 1 + Math.min(0.5, s.troops / 400), 0, Math.sin(time * 3 + s.id) * 0.08); }
    for (const s of g.shots) {
      const a = at(s.a), b = at(s.b), far = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), arc = (t: number) => Math.sin(t * Math.PI) * (0.05 + far * 0.12), where = (t: number): [Vec, number, number] => [lerp(a, b, t), arc(t), arc(t) * 0.7];
      for (let k = 14; k > 0; k--) { const t = s.t - k * 0.018; if (t > 0) { const [p, h, up] = where(t); this.put(p, h, 0, up, unit * (2.6 - k * 0.14) * (s.what === "atom" ? 1.5 : 1), k < 5 ? "#ff9416" : "#a9a294"); } }
      const [p, h, up] = where(s.t), [q, h2, up2] = where(Math.min(1, s.t + 0.02)), [cx, sx, cy, sy] = this.turn(), on = (v: Vec, hh: number, u: number) => { const m = 1 + hh, x = cx * v[0] - sx * v[2], z = sx * v[0] + cx * v[2]; return [x * m, (cy * v[1] - sy * z) * m + u]; }, A = on(p, h, up), B = on(q, h2, up2);
      this.figure(p, FIGURES[s.what], g.nations[s.from].color, 1.2, h, Math.atan2(B[1] - A[1], B[0] - A[0]) - Math.PI / 2, up);
    }
    for (const b of this.booms) {
      b.t += dt; const k = b.t / (b.big ? 3 : 0.8);
      b.seeds.forEach((s, i) => {
        const a = i * 2.4, r = Math.sqrt(s);
        if (!b.big) this.put(b.p, 0, Math.cos(a) * r * 0.05 * Math.sqrt(k), Math.sin(a) * r * 0.05 * Math.sqrt(k) + 0.01, unit * 3 * (1 - k), i % 3 ? "#ff9416" : "#f2542d");
        else { // a mushroom of dots: first the ring, then the stem, then the cap
          const rise = Math.min(1, k * 3), fade = Math.max(0, 1 - Math.max(0, k - 0.6) * 2.5), cap = i % 3, tint = ["#f2542d", "#ff9416", "#ffd166", "#57535f"][Math.floor(s * 97) % (k > 0.35 ? 4 : 3)];
          const [x, y] = cap === 0 ? [Math.cos(a) * 0.15 * Math.min(1, k * 2.4), Math.sin(a) * 0.05 * Math.min(1, k * 2.4)] : cap === 1 ? [(s - 0.5) * 0.045, s * 7 % 1 * 0.16 * rise] : [Math.cos(a) * r * 0.1 * rise, 0.17 * rise + Math.sin(a) * r * 0.05 + k * 0.03];
          this.put(b.p, 0, x, y, unit * (cap ? 4.2 : 2.6) * fade * (0.7 + s * 0.6), tint);
        }
      });
    }
    this.booms = this.booms.filter(b => b.t < (b.big ? 3 : 0.8));
  }

  private soil(g: DotsEngine, dt: number) {
    const w = this.world; for (const [d, t] of this.pops) { if (t > 0.35) this.pops.delete(d); else this.pops.set(d, t + dt); }
    const tone = (c: string) => { let t = this.tones.get(c); if (!t) this.tones.set(c, t = [[...rgb(c)].map(v => v * 255), [...rgb(mix(c, INK, 0.38))].map(v => v * 255)]); return t; }, free = rgb(FREE).map(v => v * 255), burnt = rgb(BURNT).map(v => v * 255);
    for (let l = 0; l < w.land.length; l++) {
      const o = g.owner[l], d = w.land[l], k = d * 4; let c = free, size = 0.5;
      if (g.burnt[l] > 0) { c = burnt; size = 0.5; } else if (o >= 0) { const [plain, edge] = tone(g.nations[o].color); c = plain; size = 0.56; if (w.shore[l].length && pale(g.nations[o].color)) c = edge; else for (const b of w.ways[l]) if (g.owner[b] !== o) { c = edge; break; } }
      const pop = this.pops.get(d); if (pop !== undefined) size *= 1 + Math.sin(Math.min(1, pop / 0.35) * Math.PI) * 0.45;
      this.paint[k] = c[0]; this.paint[k + 1] = c[1]; this.paint[k + 2] = c[2]; this.paint[k + 3] = Math.min(255, size * 255);
    }
  }

  render(g: DotsEngine, time: number, dt: number, l: Layout) {
    const gl = this.gl, c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, 1920 / Math.max(1, c.clientWidth) > 1 ? 2 : 1), W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    if (!W || !H) return;
    this.camera(g, dt); this.soil(g, dt); this.things(g, time, dt); this.shake = Math.max(0, this.shake - dt * 0.8);
    const jolt = this.shake * this.shake * 0.02, r = l.r * dpr, place = [(l.x + Math.sin(time * 71) * jolt * l.r) * dpr, (l.y + Math.cos(time * 83) * jolt * l.r) * dpr, r, r], turn = this.turn();
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const bind = (p: WebGLProgram, list: [string, WebGLBuffer, number, number, boolean, number, number][]) => { gl.useProgram(p); for (let i = 0; i < 3; i++) gl.disableVertexAttribArray(i); for (const [name, buf, size, type, norm, stride, off] of list) { const a = gl.getAttribLocation(p, name); if (a < 0) continue; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, size, type, norm, stride, off); } gl.uniform2f(gl.getUniformLocation(p, "view"), W, H); gl.uniform4f(gl.getUniformLocation(p, "place"), place[0], place[1], place[2], place[3]); gl.uniform4f(gl.getUniformLocation(p, "turn"), ...turn); };
    bind(this.disc, [["pos", this.quad, 2, gl.FLOAT, false, 0, 0]]); gl.uniform3f(gl.getUniformLocation(this.disc, "fill"), ...rgb(SEA_FILL)); gl.uniform3f(gl.getUniformLocation(this.disc, "line"), ...rgb(INK)); gl.uniform1f(gl.getUniformLocation(this.disc, "px"), 1 / r); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.colBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.paint);
    bind(this.ground, [["pos", this.posBuf, 3, gl.FLOAT, false, 0, 0], ["color", this.colBuf, 4, gl.UNSIGNED_BYTE, true, 0, 0]]); gl.uniform1f(gl.getUniformLocation(this.ground, "flat_"), 0); gl.uniform1f(gl.getUniformLocation(this.ground, "size"), r * STEP_RAD); gl.drawArrays(gl.POINTS, 0, this.world.count);
    if (l.map) { const m = l.map; gl.uniform1f(gl.getUniformLocation(this.ground, "flat_"), 1); gl.uniform4f(gl.getUniformLocation(this.ground, "place"), (m.x + m.w / 2) * dpr, (m.y + m.h / 2) * dpr, m.w / 2 * dpr, m.h / 2 * dpr); gl.uniform1f(gl.getUniformLocation(this.ground, "size"), Math.max(2, m.w * dpr / 257 * 1.35)); gl.drawArrays(gl.POINTS, 0, this.world.count); }
    if (this.n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.figBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.fig.subarray(0, this.n * 10)); bind(this.figures, [["pos", this.figBuf, 3, gl.FLOAT, false, 40, 0], ["off", this.figBuf, 3, gl.FLOAT, false, 40, 12], ["color", this.figBuf, 4, gl.FLOAT, false, 40, 24]]); gl.drawArrays(gl.POINTS, 0, this.n); }
  }
}
