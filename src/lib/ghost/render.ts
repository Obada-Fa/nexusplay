import { GhostEngine, RULES, type Actor, type House, type Sfx } from "./engine";

// The mansion is one Blender render split into layers (colour, moonlight, surface direction + height). This file lights
// it live: every flashlight, candle and lamp casts shadows from the same wall grid the rules use.
const ART = ["house-color", "house-moon", "house-data", "cast-color", "cast-data"] as const;
const MAX_LIGHTS = 24, RAYS = 512, FX_SIZE = 10, MAX_FX = 1400;
const CELL = { w: 1.9 * 1.22, h: 1.9 * 1.25 * 1.22, foot: 0.82, sheetsX: 4, sheetsY: 3 };

const VS = `#version 300 es
in vec2 p; uniform vec4 uRect; out vec2 uv; out vec2 q;
void main(){ q=p; uv=uRect.xy+p*uRect.zw; gl_Position=vec4(uv.x*2.-1.,1.-uv.y*2.,0.,1.); }`;

const COMMON = `#version 300 es
precision highp float; precision highp int;
uniform vec4 uCam; uniform vec4 uView; uniform float uTime, uFlash, uDawn;
uniform sampler2D uData; uniform highp sampler2D uShadow;
uniform int uN; uniform vec4 uL[${MAX_LIGHTS}], uC[${MAX_LIGHTS}], uD[${MAX_LIGHTS}];
// uCam: centre x/y, sin/cos of the elevation. uView: width/height in tiles.
float screenY(vec2 uv){ return (uv.y-.5)*uView.y; }
vec3 place(vec2 uv,float z){ return vec3((uv.x-.5)*uView.x+uCam.x, uCam.y+(screenY(uv)+z*uCam.w)/uCam.z, z); }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float seen(int i,vec2 d,float dist){
  int row=int(uD[i].w); if(row<0) return 1.;
  float a=atan(d.y,d.x)/6.2831853*${RAYS}.; int k=int(floor(a)); float v=0.;
  for(int j=-1;j<=2;j++){ float s=texelFetch(uShadow,ivec2((k+j+${RAYS * 2})%${RAYS},row),0).r; v+=smoothstep(s+.3,s+.14,dist); }
  return v*.25;
}
float reach(int i,vec2 d,float dist){
  float r=uL[i].w; if(dist>=r) return 0.;
  float k=1.-dist/r, att=k*k*(1.+1.6*k);
  if(uD[i].z>-1.5){ vec2 n=d/max(dist,.001); float c=dot(n,uD[i].xy); att=min(k*2.4,1.)*(.55+.6*k)*smoothstep(uD[i].z-.012,uD[i].z+.075,c)*smoothstep(.12,.5,dist)*(1.+.5*smoothstep(.985,1.,c)); }
  return att;
}
vec3 shade(vec3 pos,vec3 nrm){
  vec3 sum=vec3(0.);
  for(int i=0;i<uN;i++){
    vec2 d=pos.xy-uL[i].xy; float dist=length(d), a=reach(i,d,dist); if(a<=.001) continue;
    vec3 to=normalize(vec3(-d,max(uL[i].z+.55-pos.z,.25)));
    sum+=uC[i].rgb*a*(.42+.72*max(dot(nrm,to),0.))*seen(i,d,dist);
  }
  return sum;
}
vec3 normalOf(vec3 t){ vec2 n=t.xy*2.-1.; return vec3(n,sqrt(max(0.,1.-dot(n,n)))); }
vec3 lin(vec3 c){ return c*c*(.8+.2*c); }
vec3 show(vec3 c){ c=c/(1.+c*.28); return pow(max(c,0.),vec3(1./2.2)); }`;

const HOUSE_FS = `${COMMON}
in vec2 uv; out vec4 o; uniform sampler2D uColor,uMoon;
void main(){
  vec3 data=texture(uData,uv).rgb; vec3 pos=place(uv,data.b*2.); vec3 nrm=normalOf(data);
  vec3 al=lin(texture(uColor,uv).rgb), moon=lin(texture(uMoon,uv).rgb);
  float ml=dot(moon,vec3(.3,.6,.1)); moon=mix(moon,ml*vec3(.42,.66,1.25),.6);
  vec3 c=moon*(1.05+.06*sin(uTime*.7))+al*vec3(.04,.052,.1);
  c+=moon*uFlash*5.+al*uFlash*vec3(.5,.62,.95);
  c+=al*shade(pos,nrm)*2.1;
  c=mix(c,al*vec3(.62,.5,.46)+moon*.8,uDawn*.75);
  // Dust in the beams, as if looking through the air at torch height
  vec3 air=place(uv,.7); float dust=.55+.6*noise(air.xy*2.6+vec2(uTime*.25,-uTime*.16))*noise(air.xy*6.-uTime*.2);
  for(int i=0;i<uN;i++){ if(uD[i].z<-1.5) continue; vec2 d=air.xy-uL[i].xy; float dist=length(d),a=reach(i,d,dist); if(a>.001) c+=uC[i].rgb*a*seen(i,d,dist)*.05*dust; }
  vec2 v=(uv-.5)*vec2(1.,.95); c*=1.-dot(v,v)*.75;
  o=vec4(show(c)+(hash(uv*991.+fract(uTime))-.5)*.018,1.);
}`;

const SPRITE_FS = `${COMMON}
in vec2 uv,q; out vec4 o; uniform sampler2D uCast,uCastData; uniform vec4 uCellR; uniform vec4 uTint; uniform vec4 uAt; uniform float uAlpha; uniform vec3 uHeat;
// uAt: x, y, mode (0 person, 1 ghost, 2 spirit, 3 thing), foot
void main(){
  float z=max(0.,(uAt.w-q.y)*${(1.9 * 1.25 * 1.22).toFixed(3)}/.766);
  float hz=texture(uData,uv).b*2.; if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) discard;
  if(uAt.z!=2. && hz>.14 && place(uv,hz).y>uAt.y+.2) discard;
  vec2 p=q; if(uAt.z>0.5&&uAt.z<2.5) p.x+=sin(q.y*9.-uTime*4.)*.012*smoothstep(.3,.9,q.y);
  vec2 t=uCellR.xy+clamp(p,.004,.996)*uCellR.zw; vec4 c=texture(uCast,t); if(c.a<.02) discard; vec3 d=texture(uCastData,t).rgb;
  vec3 al=lin(c.rgb); al=mix(al,al*lin(uTint.rgb)*1.25+uTint.rgb*.01,d.b);
  vec3 nrm=normalOf(d), pos=vec3(uAt.x+(q.x-.5)*.5,uAt.y+nrm.y*.1,min(z,1.6));
  vec3 li=shade(pos,nrm)*2.1+vec3(.03,.04,.08)+uFlash*vec3(.9,1.,1.35)+uDawn*vec3(.62,.52,.48); float a=c.a*uAlpha;
  vec3 r=al*li;
  float rim=pow(1.-max(nrm.z*.6+nrm.y*.6,0.),2.);
  if(uAt.z==1.){ r=al*(min(li,vec3(1.5))*.34+vec3(.24,.36,.54))+rim*vec3(.25,.6,1.)*.8; float e=noise(q*13.+vec2(0,uTime*4.)); r=mix(r,vec3(2.2,.8,.2),uHeat.x*smoothstep(.52,.72,e+rim*.25)); a*=.9-.55*smoothstep(.66,.86,q.y); }
  else if(uAt.z==2.){ float g=dot(al,vec3(.4,.5,.2)); r=(g*1.6+.12+rim*.5)*mix(vec3(.4,.75,1.),lin(uTint.rgb),.35); a*=.5*(1.-smoothstep(.62,.84,q.y)); }
  else if(uAt.z==0.) r+=al*lin(uTint.rgb)*.05+rim*lin(uTint.rgb)*.1;
  else r+=al*.35;
  o=vec4(show(r)*a,a);
}`;

const FX_VS = `#version 300 es
in vec2 p; in vec4 a; in vec4 c; in vec2 e; uniform vec4 uCam; uniform vec4 uView; out vec2 q; out vec4 col; flat out vec2 kind;
// a: x, y, z, size · c: colour, strength · e: kind, extra
void main(){ q=p*2.-1.; col=c; kind=e; vec2 s=vec2(a.w); if(e.x==1.) s*=vec2(1.,uCam.z); if(e.x==3.) s=vec2(e.y>0.5?1.:.35,.75); if(e.x==4.) s=vec2(a.w,a.w*1.5);
  vec2 at=vec2((a.x-uCam.x+q.x*s.x)/uView.x+.5, ((a.y-uCam.y)*uCam.z-a.z*uCam.w+q.y*s.y)/uView.y+.5); gl_Position=vec4(at.x*2.-1.,1.-at.y*2.,0.,1.); }`;
const FX_FS = `#version 300 es
precision highp float; in vec2 q; in vec4 col; flat in vec2 kind; out vec4 o; uniform float uTime;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
void main(){ float r=length(q),k=0.;
  if(kind.x==0.){ k=max(0.,1.-r); k*=k; }                                        // glow
  else if(kind.x==1.){ k=smoothstep(1.,.92,r)*smoothstep(.7,.8,r); if(kind.y>0.&&atan(q.x,-q.y)/6.2832+.5>kind.y) k*=.18; } // ring on the floor, filled to y
  else if(kind.x==2.){ float n=noise(q*7.)*.6+noise(q*17.)*.4; k=smoothstep(.0,.5,(1.-r)*n*1.9)*(.6+.4*hash(floor(q*22.))); } // frost
  else if(kind.x==3.){ float n=noise(vec2(q.x*5.,q.y*2.+uTime*1.6)); k=(.35+.75*n)*smoothstep(1.,.82,abs(q.x))*smoothstep(1.,.75,abs(q.y)); } // sealed door
  else if(kind.x==4.){ vec2 f=q; f.x*=1.+max(0.,-f.y)*1.4; f.x+=sin(uTime*11.+kind.y*9.)*.12*max(0.,-f.y); k=smoothstep(1.,.1,length(f*vec2(1.7,1.))); } // flame
  o=vec4(col.rgb*k*col.a,0.); }`;

type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; max: number; size: number; c: number[] }
const hex = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

export class GhostRenderer {
  ready = false; error = "";
  private gl: WebGL2RenderingContext; private tex: Record<string, WebGLTexture> = {}; private house: House;
  private houseP!: Prog; private spriteP!: Prog; private fxP!: Prog; private tagP!: Prog;
  private quad: WebGLVertexArrayObject; private fxVao: WebGLVertexArrayObject; private fxBuf: WebGLBuffer; private fx = new Float32Array(MAX_FX * FX_SIZE); private fxN = 0;
  private shadow = new Float32Array(RAYS * MAX_LIGHTS); private shadowTex: WebGLTexture;
  private L = new Float32Array(MAX_LIGHTS * 4); private C = new Float32Array(MAX_LIGHTS * 4); private D = new Float32Array(MAX_LIGHTS * 4); private n = 0;
  private bits: Bit[] = []; private shake = 0; private tags = new Map<string, { t: WebGLTexture; w: number; h: number }>();
  private solid: Uint8Array = new Uint8Array(0); private dead = false; private last = 0; scale = 1; private pace = { t: 0, n: 0, before: 0, hold: 0 }; private dawn = 0;
  private cam: [number, number, number, number]; private view: [number, number];

  constructor(private canvas: HTMLCanvasElement, house: House, base = "/games/ghost/") {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("This browser can't draw Ghost House (WebGL 2 is missing).");
    this.gl = gl; this.house = house; const c = house.camera, e = c.elevation * Math.PI / 180;
    this.cam = [c.cx, c.cy, Math.sin(e), Math.cos(e)]; this.view = [c.viewW, c.viewW / c.aspect];
    this.houseP = this.program(VS, HOUSE_FS); this.spriteP = this.program(VS, SPRITE_FS); this.fxP = this.program(FX_VS, FX_FS);
    this.tagP = this.program(VS, `#version 300 es
precision highp float; in vec2 uv,q; out vec4 o; uniform sampler2D uTag; uniform float uAlpha; void main(){ o=texture(uTag,q)*uAlpha; }`);
    const buf = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.quad = gl.createVertexArray()!; gl.bindVertexArray(this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.fxVao = gl.createVertexArray()!; gl.bindVertexArray(this.fxVao); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.fxBuf = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf); gl.bufferData(gl.ARRAY_BUFFER, this.fx.byteLength, gl.DYNAMIC_DRAW);
    for (const [i, size, off] of [[1, 4, 0], [2, 4, 4], [3, 2, 8]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, FX_SIZE * 4, off * 4); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    this.shadowTex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, RAYS, MAX_LIGHTS); this.params(gl.NEAREST);
    void this.load(base);
  }
  private params(f: number) { const gl = this.gl; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
  private async load(base: string) {
    try {
      const pics = await Promise.all(ART.map(async n => { const r = await fetch(`${base}${n}.webp`); if (!r.ok) throw new Error(`${n} is missing`); return createImageBitmap(await r.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" }); }));
      if (this.dead) return; const gl = this.gl;
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      pics.forEach((pic, i) => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic); this.params(gl.LINEAR); this.tex[ART[i]] = t; pic.close(); });
      this.ready = true;
    } catch (e) { this.error = `Couldn't load the mansion: ${e instanceof Error ? e.message : e}`; }
  }
  private program(vs: string, fs: string): Prog {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? "shader"); gl.attachShader(p, s); }
    ["p", "a", "c", "e"].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    const u: Prog["u"] = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i)!.name.replace("[0]", ""); u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  dispose() { this.dead = true; for (const t of [...Object.values(this.tex), this.shadowTex, ...[...this.tags.values()].map(v => v.t)]) this.gl.deleteTexture(t); this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }

  // ─── Lights ────────────────────────────────────────────────────────────────
  private light(x: number, y: number, z: number, range: number, c: number[], power: number, cone?: { face: number; half: number }, casts = true) {
    if (this.n >= MAX_LIGHTS) return; const i = this.n++, o = i * 4;
    this.L.set([x, y, z, range], o); this.C.set([c[0] * power, c[1] * power, c[2] * power, 1], o);
    this.D.set(cone ? [Math.cos(cone.face), Math.sin(cone.face), Math.cos(cone.half), casts ? i : -1] : [0, 0, -2, casts ? i : -1], o);
    if (!casts) return;
    for (let r = 0; r < RAYS; r++) {
      const a = r / RAYS * Math.PI * 2;
      let off = cone ? Math.abs(a - ((cone.face % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) : 0; if (off > Math.PI) off = Math.PI * 2 - off;
      this.shadow[i * RAYS + r] = off > (cone?.half ?? 0) + 0.15 && cone ? 0 : this.ray(x, y, Math.cos(a), Math.sin(a), range);
    }
  }
  /** Distance to the first wall or tall piece of furniture. */
  private ray(x: number, y: number, dx: number, dy: number, max: number) {
    const w = this.house.w; let tx = Math.floor(x), ty = Math.floor(y); const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, ix = Math.abs(1 / (dx || 1e-9)), iy = Math.abs(1 / (dy || 1e-9));
    let nx = (dx > 0 ? tx + 1 - x : x - tx) * ix, ny = (dy > 0 ? ty + 1 - y : y - ty) * iy, d = 0;
    while (d < max) { if (nx < ny) { d = nx; nx += ix; tx += sx; } else { d = ny; ny += iy; ty += sy; } const s = this.solid[ty * w + tx]; if (s === undefined || s === 1 || s === 3) return d; }
    return max + 1;
  }
  private put(kind: number, x: number, y: number, z: number, size: number, c: number[], power: number, extra = 0) { if (this.fxN < MAX_FX) this.fx.set([x, y, z, size, c[0], c[1], c[2], power, kind, extra], this.fxN++ * FX_SIZE); }

  /** One-off effects for something that just happened. */
  event(e: Sfx, g: GhostEngine) {
    const ghost = g.ghost, burst = (n: number, x: number, y: number, c: number[], v: number, up: number, size: number, life: number) => { for (let i = 0; i < n && this.bits.length < 260; i++) { const a = Math.random() * 6.28, s = v * (0.3 + Math.random()); this.bits.push({ x, y, z: 0.4 + Math.random() * 0.6, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: up * Math.random(), t: 0, max: life * (0.6 + Math.random() * 0.6), size: size * (0.6 + Math.random() * 0.8), c }); } };
    if (!ghost) return;
    if (e.n === "burn") burst(5, ghost.x, ghost.y, [1, 0.5, 0.15], 0.8, 1.6, 0.09, 0.7);
    else if (e.n === "scream" || e.n === "scare") { const h = [...g.actors].filter(a => a.caughtT > 0 && a.caughtT < 0.1 || a.scareT > 0.9)[0] ?? ghost; burst(e.n === "scream" ? 34 : 16, h.x, h.y, hex(h.color), 2.2, 2, 0.13, 0.9); this.shake = e.n === "scream" ? 0.5 : 0.25; }
    else if (e.n === "banished") { burst(70, ghost.x, ghost.y, [0.6, 0.85, 1], 2.6, 3.4, 0.16, 1.6); this.shake = 0.6; }
    else if (e.n === "thunder") this.shake = 0.22;
  }
  private tag(a: Actor) {
    const key = `${a.name}|${a.color}`, hit = this.tags.get(key); if (hit) return hit;
    const gl = this.gl, c = document.createElement("canvas"), x = c.getContext("2d")!, font = "800 30px system-ui, sans-serif"; x.font = font; c.width = Math.ceil(x.measureText(a.name).width) + 26; c.height = 44;
    x.font = font; x.textBaseline = "middle"; x.fillStyle = "rgba(6,6,14,.62)"; x.beginPath(); x.roundRect(0, 0, c.width, c.height, 14); x.fill(); x.fillStyle = a.color; x.fillText(a.name, 13, 23);
    const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); this.params(gl.LINEAR);
    const v = { t, w: c.width, h: c.height }; this.tags.set(key, v); return v;
  }

  // ─── Frame ─────────────────────────────────────────────────────────────────
  render(g: GhostEngine, now: number) {
    const gl = this.gl, raw = this.last ? now - this.last : 0, dt = Math.min(0.05, raw || 0.016); this.last = now; if (!this.ready || gl.isContextLost()) return;
    this.solid = g.solid;
    // Too slow for this PC? Draw fewer pixels rather than fewer frames.
    this.adapt(raw);
    const cssW = this.canvas.clientWidth, cssH = this.canvas.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(1, 1920 / (cssW * dpr)) * dpr * this.scale;
    const W = Math.max(2, Math.round(cssW * k)), H = Math.max(2, Math.round(cssH * k)); if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    const fit = Math.min(W / this.view[0], H / this.view[1]), vw = Math.round(this.view[0] * fit), vh = Math.round(this.view[1] * fit); this.shake = Math.max(0, this.shake - dt * 1.2);
    const sh = this.shake * this.shake * fit * 0.35, ox = Math.round((W - vw) / 2 + Math.sin(now * 61) * sh), oy = Math.round((H - vh) / 2 + Math.cos(now * 53) * sh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.clearColor(0.012, 0.016, 0.03, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.viewport(ox, oy, vw, vh);

    const replay = g.phase === "roundover", calm = g.phase === "lobby" || g.phase === "matchover"; this.dawn += ((replay ? 1 : 0) - this.dawn) * Math.min(1, dt * 1.6);
    const people = calm ? [] : g.actors; this.n = 0; this.fxN = 0;
    for (const a of people) if (a.light) { const c = hex(a.color), low = a.battery < 20 ? (Math.sin(now * 31) * Math.sin(now * 17) > -0.2 ? 1 : 0.35) : 1; this.light(a.x + Math.cos(a.face) * 0.3, a.y + Math.sin(a.face) * 0.3, 0.7, RULES.beamRange, [1 * 0.8 + c[0] * 0.25, 0.93 * 0.8 + c[1] * 0.25, 0.76 * 0.8 + c[2] * 0.25], 1.5 * low, { face: a.face, half: RULES.beamHalf + 0.05 }); }
    for (const l of g.lamps) { const r = g.house.rooms[l.room], f = l.t > 2.2 ? (Math.sin(now * 70) > 0 ? 1 : 0.3) : Math.min(1, l.t * 1.4); this.light(r.x + r.w / 2, r.y + r.h / 2, 2, Math.max(r.w, r.h) * 0.85, [0.75, 0.9, 1], 1.5 * f); }
    g.candles.forEach((c, i) => { const on = c.out > 0 ? Math.max(0, 1 - c.out * 2) : 1; if (on <= 0) return; const f = on * (0.86 + 0.1 * Math.sin(now * 9 + i * 7) + 0.06 * Math.sin(now * 23 + i)); this.light(c.x, c.y + 0.05, c.z + 0.2, 2.7, [1, 0.56, 0.2], 0.62 * f); this.put(4, c.x, c.y, c.z + 0.3, 0.075, [1, 0.62, 0.2], 1.3 * f, i); this.put(0, c.x, c.y, c.z + 0.25, 0.55, [1, 0.5, 0.15], 0.22 * f); });
    for (const a of people) if (a.role === "hunter" && !a.caughtT && this.n < MAX_LIGHTS) this.light(a.x, a.y, 0.9, 1.5, hex(a.color).map(v => 0.6 + v * 0.4), 0.42, undefined, false);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RAYS, MAX_LIGHTS, gl.RED, gl.FLOAT, this.shadow);

    const flash = g.flash > 0 ? Math.max(0, Math.sin(g.flash * 19) * 0.35 + 0.65) * Math.min(1, g.flash * 5) : 0;
    const common = (p: Prog) => { gl.useProgram(p.p); gl.uniform4f(p.u.uCam, ...this.cam); gl.uniform4f(p.u.uView, this.view[0], this.view[1], 0, 0); gl.uniform1f(p.u.uTime, now % 1000); gl.uniform1f(p.u.uFlash, flash); gl.uniform1f(p.u.uDawn, this.dawn); gl.uniform1i(p.u.uN, this.n); gl.uniform4fv(p.u.uL, this.L); gl.uniform4fv(p.u.uC, this.C); gl.uniform4fv(p.u.uD, this.D); gl.uniform1i(p.u.uShadow, 5); gl.uniform1i(p.u.uData, 2); };
    const bind = (unit: number, name: string) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, this.tex[name]); };
    bind(0, "house-color"); bind(1, "house-moon"); bind(2, "house-data"); bind(3, "cast-color"); bind(4, "cast-data");
    gl.bindVertexArray(this.quad); common(this.houseP); gl.uniform1i(this.houseP.u.uColor, 0); gl.uniform1i(this.houseP.u.uMoon, 1); gl.uniform4f(this.houseP.u.uRect, 0, 0, 1, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // Marks on the floor go under the figures
    for (const a of people) if (a.role === "hunter" && !a.caughtT) this.put(1, a.x, a.y, 0.02, 0.52, hex(a.color), a.safeT > 0 ? 0.35 + 0.35 * Math.sin(now * 16) : 0.62, Math.max(0.001, a.battery / 100));
    for (const d of g.doors) if (d.seal > 0) this.put(3, d.x + d.w / 2, d.y + d.h / 2, 0.55, 1, [0.25, 0.65, 1], Math.min(1, d.seal) * 0.75, d.w > 1 ? 1 : 0);
    for (const f of g.frost) this.put(2, f.x, f.y + 0.35, 0.6, 1.15, [0.55, 0.85, 1], Math.min(1, f.t * 0.6) * 0.8);
    if (g.phase === "playing") for (const c of g.cells) this.put(0, c.x, c.y, 0.3, 0.85, [1, 0.6, 0.15], 0.35 + 0.12 * Math.sin(now * 4 + c.x));
    let walker: { x: number; y: number; face: number } | null = null;
    if (replay && g.trail.length > 1) {
      const upto = Math.min(1, (RULES.replayTime - g.timer) / (RULES.replayTime - 2)) * (g.trail.length - 1), step = Math.max(1, Math.floor(upto / 900));
      for (let i = 0; i <= upto; i += step) { const p = g.trail[i], fade = 0.25 + 0.75 * Math.max(0, 1 - (upto - i) / 90); if (!p.e) this.put(0, p.x, p.y, 0.25, 0.32, [0.35, 0.75, 1], fade * 0.75); }
      for (let i = 0; i <= upto; i++) { const p = g.trail[i]; if (p.e) { const c = p.e === 1 ? [1, 0.25, 0.2] : [0.7, 0.95, 1]; this.put(0, p.x, p.y, 0.3, 0.8, c, 0.7); this.put(1, p.x, p.y, 0.02, 0.6, c, 0.9); } }
      const i = Math.floor(upto), p = g.trail[i], n = g.trail[Math.min(i + 1, g.trail.length - 1)], b = g.trail[Math.max(0, i - 3)], f = upto - i; walker = { x: p.x + (n.x - p.x) * f, y: p.y + (n.y - p.y) * f, face: Math.atan2(n.y - b.y, n.x - b.x) };
    }
    this.flushFx(now);

    const draw = (sheet: number, col: number, row: number, x: number, y: number, z: number, mode: number, tint: string, alpha: number, heat = 0, size = 1) => {
      const p = this.spriteP, w = CELL.w * size / this.view[0], h = CELL.h * size / this.view[1], sx = (x - this.cam[0]) / this.view[0] + 0.5, sy = ((y - this.cam[1]) * this.cam[2] - z * this.cam[3]) / this.view[1] + 0.5;
      gl.uniform4f(p.u.uRect, sx - w / 2, sy - h * CELL.foot, w, h); gl.uniform4f(p.u.uCellR, ((sheet % 4) * 8 + col) / 32, (Math.floor(sheet / 4) * 8 + row) / 24, 1 / 32, 1 / 24);
      const c = hex(tint); gl.uniform4f(p.u.uTint, c[0], c[1], c[2], 1); gl.uniform4f(p.u.uAt, x, y, mode, CELL.foot); gl.uniform1f(p.u.uAlpha, alpha); gl.uniform3f(p.u.uHeat, heat, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const dir = (f: number) => ((Math.round(f / (Math.PI / 4)) % 8) + 8) % 8;
    const list: { y: number; go: () => void }[] = [];
    if (g.phase === "playing") for (const c of g.cells) list.push({ y: c.y, go: () => draw(9, Math.floor(now * 6 + c.x) % 8, 0, c.x, c.y, 0.1 + 0.07 * Math.sin(now * 3 + c.x), 3, "#ffffff", 1, 0, 0.95) });
    for (const a of people) {
      if (a.role === "ghost") {
        const pos = walker ?? a, vis = replay ? 0.9 : g.phase === "intro" ? Math.min(1, g.timer / 1.5) * (0.6 + 0.3 * Math.sin(now * 7)) : g.shown;
        if (g.ending === "banished" && replay && !walker) continue;
        if (vis > 0.02) list.push({ y: pos.y, go: () => draw(8, g.lungeT > 0 ? 6 : g.lit > 0.4 && !replay ? 7 : Math.floor(now * 7) % 6, dir(pos.face), pos.x, pos.y, 0.12 + 0.07 * Math.sin(now * 3), 1, "#ffffff", vis, replay ? 0 : g.lit) });
      } else if (a.role === "spirit") list.push({ y: a.y, go: () => draw(a.look, 0, dir(a.face), a.x, a.y, 0.35 + 0.1 * Math.sin(now * 2.6 + a.look), 2, a.color, Math.min(1, a.caughtT - 0.8), 0, 0.85) });
      else {
        const moving = Math.hypot(a.vx, a.vy) > 0.4, f = a.caughtT > 0 || a.scareT > 0 || replay && g.ending === "caught" ? 7 : moving ? 1 + Math.floor(a.walk * 4.2) % 6 : 0;
        list.push({ y: a.y, go: () => draw(a.look, f, dir(a.face), a.x + (a.scareT > 0 ? Math.sin(now * 60) * 0.04 : 0), a.y, a.caughtT > 0 ? a.caughtT * 0.5 : 0, 0, a.color, a.caughtT > 0 ? Math.max(0, 1 - a.caughtT / 1.5) : 1) });
      }
    }
    gl.bindVertexArray(this.quad); common(this.spriteP); gl.uniform1i(this.spriteP.u.uCast, 3); gl.uniform1i(this.spriteP.u.uCastData, 4);
    list.sort((a, b) => a.y - b.y).forEach(i => i.go());

    for (const b of this.bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vx *= 1 - dt * 2; b.vy *= 1 - dt * 2; this.put(0, b.x, b.y, b.z, b.size * 2, b.c, Math.max(0, 1 - b.t / b.max)); }
    this.bits = this.bits.filter(b => b.t < b.max);
    if (g.phase === "playing" && g.lit > 0.1 && g.ghost) this.put(0, g.ghost.x, g.ghost.y, 0.8, 1.5, [1, 0.6, 0.3], g.lit * 0.25);
    this.flushFx(now);

    // Names, always readable
    gl.bindVertexArray(this.quad); gl.useProgram(this.tagP.p); gl.uniform1i(this.tagP.u.uTag, 6); gl.activeTexture(gl.TEXTURE6);
    for (const a of people) {
      const isGhost = a.role === "ghost"; if (isGhost && !(replay && walker)) continue; if (a.caughtT > 0 && a.role === "hunter") continue;
      const t = this.tag(a); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, t.t); const p = isGhost ? walker! : a, h = 0.62, w = h * t.w / t.h;
      gl.uniform4f(this.tagP.u.uRect, (p.x - this.cam[0] - w / 2) / this.view[0] + 0.5, ((p.y - this.cam[1]) * this.cam[2] - (a.role === "spirit" ? 3.6 : 4.1) * this.cam[3] - h / 2) / this.view[1] + 0.5, w / this.view[0], h / this.view[1]);
      gl.uniform1f(this.tagP.u.uAlpha, a.role === "spirit" ? 0.45 : 0.92); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindVertexArray(null);
  }
  /** Lowers the sharpness step by step while that really makes it faster, and takes the step back when it doesn't. */
  private adapt(dt: number) {
    const p = this.pace; if (dt <= 0 || dt > 0.5) { p.t = p.n = 0; return; }
    p.t += dt; p.n++; p.hold -= dt; if (p.t < 1.5) return;
    const avg = p.t / p.n; p.t = p.n = 0;
    if (p.before) { const helped = avg < p.before * 0.9; p.before = 0; if (!helped) { this.scale = Math.min(1, this.scale / 0.8); p.hold = 40; return; } }
    if (avg > 0.022 && this.scale > 0.45 && p.hold <= 0) { p.before = avg; this.scale *= 0.8; }
  }
  private flushFx(now: number) {
    if (!this.fxN) return; const gl = this.gl, p = this.fxP; gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.fx, 0, this.fxN * FX_SIZE);
    gl.useProgram(p.p); gl.uniform4f(p.u.uCam, ...this.cam); gl.uniform4f(p.u.uView, this.view[0], this.view[1], 0, 0); gl.uniform1f(p.u.uTime, now % 1000); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.fxN); this.fxN = 0;
  }
}
