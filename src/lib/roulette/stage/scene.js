import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CubeCamera, Group, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NoToneMapping,
  PerspectiveCamera, PlaneGeometry, Points, Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3, WebGLCubeRenderTarget, WebGLRenderTarget, WebGLRenderer, LinearSRGBColorSpace, Quaternion, Euler, NormalBlending,
} from "three";
import { Shape, place, rounded } from "./build.js";
import { chipPicture, clothPicture, layoutPicture, random, ringPicture, woodPicture } from "./paint.js";
import { BALL, POCKET, plan } from "./spin.js";

// The table, the wheel and the light of SpinRoyale. Made for the speed test of 24 December 2026; the owner loves this look, so keep it.
const TABLE = { x: 5.6, z: 0, w: 12.4, d: 6.9, r: 4.4 }, CELL = .74, LAYOUT = { x: 5.75, z: -2.35 };
/** The most chips drawn at once. */
const MOST = 700, SEATS = 8;
/** Where a bet lies, in cells of the betting table, and how wide its field is. */
export function field(bet) {
  if (bet === "n0") return [.5, 1.5, 1];
  if (bet[0] === "n") { const n = Number(bet.slice(1)); return [1.5 + Math.floor((n - 1) / 3), 2.5 - (n - 1) % 3, 1]; }
  if (bet.startsWith("dozen")) return [3 + 4 * (Number(bet.slice(5)) - 1), 3.5, 4];
  return [{ low: 2.5, red: 5.5, black: 8.5, high: 11.5 }[bet], 4.5, 3];
}

/* ---------- shaders: one small lit material for everything solid ---------- */

const ROOM = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float glow(float d, float r) { return smoothstep(r, r * .35, d); }
  vec3 room(vec3 d) {
    float up = d.y, side = atan(d.z, d.x);
    vec3 c = mix(vec3(.010, .008, .022), vec3(.040, .022, .075), smoothstep(-.5, .5, up));
    // a round chandelier straight above, in ten lamps
    float ring = abs(acos(clamp(up, -1., 1.)) - .50);
    c += vec3(1., .74, .42) * 7. * glow(ring, .085) * smoothstep(.15, .5, cos(side * 10.) * .5 + .5);
    c += vec3(1., .80, .52) * 4. * glow(acos(clamp(up, -1., 1.)), .15);
    // two soft boxes and two neon tubes on the walls
    c += vec3(1., .86, .70) * 2.6 * glow(abs(side - 1.15), .34) * glow(abs(up - .52), .17);
    c += vec3(.55, .70, 1.) * 1.5 * glow(abs(side + 2.2), .42) * glow(abs(up - .48), .15);
    c += vec3(.62, .20, 1.) * 3.4 * glow(abs(up - .20), .035) * glow(abs(side + .9), 1.15);
    c += vec3(.05, .75, 1.) * 2.8 * glow(abs(up - .15), .030) * glow(abs(side - 2.6), .75);
    c += vec3(1., .18, .45) * 2.4 * glow(abs(up - .27), .030) * glow(abs(side - .2), .55);
    // small lights, far away
    vec2 q = vec2(side * 10.027, up * 10.), id = floor(q), f = fract(q) - .5;
    float h = hash(id);
    if (h > .60 && up > -.12 && up < .42) c += mix(vec3(1., .66, .28), mix(vec3(.6, .3, 1.), vec3(.1, .7, 1.), hash(id + 3.)), step(.55, hash(id + 7.))) * glow(length(f - (vec2(hash(id + 1.), hash(id + 2.)) - .5) * .4), .30) * (.35 + .8 * h);
    return c;
  }`;
const FILM = `
  vec3 film(vec3 x) { x = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); return pow(clamp(x, 0., 1.), vec3(1. / 2.2)); }
  float corner(vec2 q) { q = q - .5; return 1. - .85 * dot(q, q); }`;

const SOLID_VERTEX = `
  attribute float ao;
  varying vec3 vN, vW; varying vec2 vUv; varying float vAo;
  #ifdef CHIP
    attribute vec3 tint; varying vec3 vTint;
  #endif
  void main() {
    vec4 p = vec4(position, 1.); vec3 n = normal;
    #ifdef USE_INSTANCING
      p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
    #endif
    #ifdef CHIP
      vTint = tint;
    #endif
    vec4 w = modelMatrix * p;
    vN = mat3(modelMatrix) * n; vW = w.xyz; vUv = uv; vAo = ao;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const SOLID_FRAGMENT = `
  uniform samplerCube env; uniform vec3 base, shine; uniform float rough, metal, glowing; uniform vec2 size, repeat;
  #ifdef PICTURE
    uniform sampler2D picture;
  #endif
  varying vec3 vN, vW; varying vec2 vUv; varying float vAo;
  #ifdef CHIP
    varying vec3 vTint;
  #endif
  ${FILM}
  vec3 light(vec3 d, float blur) { vec3 c = textureLod(env, d, blur).rgb; return c * c * 8.; }
  void main() {
    vec3 N = normalize(vN), V = normalize(cameraPosition - vW), c = base;
    #ifdef PICTURE
      vec4 t = texture2D(picture, vUv * repeat);
      #ifdef CHIP
        c = mix(vec3(.86, .84, .80), vTint, t.r) * t.g * t.g;
      #else
        c *= t.rgb;
      #endif
    #endif
    float shade = vAo;
    #ifdef CLOTH
      // the wheel's soft shadow and the shade along the edge, painted by distance
      float far = length(vW.xz - vec2(.25, .35));
      shade *= mix(.10, 1., smoothstep(4.15, 6.3, far));
      vec2 e = vec2(${TABLE.w.toFixed(1)}, ${TABLE.d.toFixed(1)}) - abs(vW.xz - vec2(${TABLE.x.toFixed(1)}, ${TABLE.z.toFixed(1)}));
      shade *= mix(.35, 1., smoothstep(-.2, 1.5, min(e.x, e.y)));
    #endif
    // one warm lamp over the wheel and one over the bets
    vec3 L = normalize(vec3(1.5, 11., 3.) - vW * vec3(.35, 1., .35));
    float pool = .30 + 1.15 * smoothstep(6.8, .5, length(vW.xz)) + .72 * smoothstep(8.5, 1., length((vW.xz - vec2(11., .4)) * vec2(.95, 1.25)));
    vec3 lit = vec3(1., .88, .72) * 1.55 * max(dot(N, L), 0.) * pool + light(N, 7.5) * 1.3 + vec3(.020, .014, .035);
    float facing = 1. - max(dot(N, V), 0.), f2 = facing * facing, edge = f2 * f2 * facing;
    vec3 mirror = light(reflect(-V, N), rough * 8.);
    vec3 s = mix(shine, c, metal), k = s + (1. - s) * edge * (1. - rough);
    vec3 sum = c * (1. - metal) * lit * shade + mirror * k * (.25 + .75 * shade) * mix(1., .75 + .60 * pool, metal) + c * metal * lit * shade * .20 + c * glowing;
    gl_FragColor = vec4(film(sum * 1.05) * corner(gl_FragCoord.xy / size), 1.);
    #ifdef SHEER
      gl_FragColor.a = t.a;
    #endif
  }`;

export function createStage(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: "high-performance" });
  renderer.outputColorSpace = LinearSRGBColorSpace; renderer.toneMapping = NoToneMapping;   // the shaders above finish the colours themselves
  renderer.setPixelRatio(1); renderer.autoClear = true; renderer.setClearColor(0x05040c, 1); renderer.info.autoReset = false;
  const gl = renderer.getContext(), size = { value: new Vector2(1, 1) }, clock = { value: 0 }, win = { value: 0 };

  /* the room, once, as a small cube picture for all reflections */
  const cube = new WebGLCubeRenderTarget(512, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  {
    const s = new Scene(), sky = new Mesh(new SphereGeometry(10, 48, 32), new ShaderMaterial({ side: BackSide, vertexShader: "varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: `varying vec3 d; ${ROOM} void main() { gl_FragColor = vec4(sqrt(clamp(room(normalize(d)) / 8., 0., 1.)), 1.); }` }));
    s.add(sky); new CubeCamera(.1, 20, cube).update(renderer, s); sky.geometry.dispose(); sky.material.dispose();
  }
  const env = { value: cube.texture };
  const hex = (h, k = 1) => { const v = parseInt(h.slice(1), 16); return new Vector3(v >> 16, v >> 8 & 255, v & 255).divideScalar(255).set(...[16, 8, 0].map(s => ((v >> s & 255) / 255) ** 2.2 * k)); };
  function solid({ color = "#ffffff", shine = .04, rough = .3, metal = 0, glowing = 0, picture, repeat = [1, 1], ...defines }) {
    const on = Object.fromEntries(Object.entries(defines).filter(([k]) => k === k.toUpperCase()).map(k => [k[0], 1])); if (picture) on.PICTURE = 1;
    return new ShaderMaterial({
      defines: on, vertexShader: SOLID_VERTEX, fragmentShader: SOLID_FRAGMENT, transparent: !!on.SHEER, depthWrite: !on.SHEER, polygonOffset: !!on.SHEER, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { env, size, base: { value: hex(color) }, shine: { value: new Vector3(shine, shine, shine) }, rough: { value: rough }, metal: { value: metal }, glowing: { value: glowing }, repeat: { value: new Vector2(...repeat) }, picture: { value: picture ?? null } },
    });
  }
  const gold = solid({ color: "#ffbe55", metal: 1, rough: .24 }), softGold = solid({ color: "#f0ad48", metal: 1, rough: .38 });

  const scene = new Scene(), camera = new PerspectiveCamera(40, 16 / 9, .1, 120), wheel = new Group();
  const add = (shape, material, to = scene) => { const m = new Mesh(shape.geometry(), material); to.add(m); return m; };

  /* ---------- the bowl, standing still ---------- */
  const lacquer = woodPicture("#4a1509", "#c0602a", 11), mahogany = woodPicture("#5d2210", "#d98545", 12);
  add(new Shape().lathe(128, [[2.64, .33, .35], [2.80, .41, .75], [3.05, .525, .95], [3.30, .64, .85]]), solid({ picture: mahogany, repeat: [4, 1], rough: .22, shine: .05 }));
  add(new Shape().lathe(128, [[3.30, .64, .7], [3.36, .665, .75], [3.47, .69, .7], [3.58, .73, .6], [3.65, .82, .55], [3.68, .95, .8]]), solid({ picture: lacquer, repeat: [3, .4], rough: .10, shine: .07 }));
  add(new Shape().lathe(128, [[3.87, 1.01], [3.98, 1.075], [4.14, 1.09], [4.30, 1.04], [4.42, .92], [4.47, .74], [4.47, .30, .55], [4.44, .10, .25]]), solid({ picture: lacquer, repeat: [5, 1], rough: .06, shine: .07 }));
  const trim = new Shape().lathe(128, [[3.68, .95], [3.71, 1.01], [3.77, 1.035], [3.83, 1.03], [3.87, 1.01]], [[2.60, .325, .6], [2.62, .35], [2.655, .355], [2.67, .345]], [[4.44, .13, .5], [4.52, .14, .8], [4.60, .09, .8], [4.62, .0, .4]], [[3.285, .632], [3.30, .655], [3.33, .655], [3.345, .65]]);
  for (let i = 0; i < 8; i++) {
    // the metal diamonds that make the ball jump, lying on the slope
    trim.move(new Matrix4().makeRotationY(-(i + .5) * Math.PI / 4).multiply(place(2.98, .505, 0, 0, 0, .165)).multiply(new Matrix4().makeScale(i % 2 ? .23 : .075, .055, i % 2 ? .075 : .23)));
    for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2; trim.facet([Math.cos(a), 0, Math.sin(a)], [Math.cos(a + Math.PI / 2), 0, Math.sin(a + Math.PI / 2)], [0, 1, 0]); }
  }
  trim.move(null); add(trim, gold);

  /* ---------- the part that turns ---------- */
  scene.add(wheel);
  add(new Shape().lathe(148, [[2.06, .18, .9, .345], [2.60, .335, 1, 1]], [[1.53, .03, .30, .02], [1.75, .03, .62, .12], [1.98, .03, .36, .28]], [[1.98, .03, .36, .05], [2.06, .18, .8, .30]]), solid({ picture: ringPicture(), rough: .45, shine: .012, glowing: .10 }), wheel);
  add(new Shape().lathe(96, [[.50, .70, .45], [.75, .60, .8], [1.10, .45, 1], [1.45, .29, 1]], [[1.53, .22, .8], [1.53, .03, .3]]), solid({ picture: woodPicture("#4a1a0b", "#d98545", 13, { panels: 16 }), rough: .12, shine: .06 }), wheel);
  const metal = new Shape().lathe(96, [[1.45, .285], [1.47, .305], [1.51, .30], [1.53, .26], [1.53, .22]], [[2.045, .172, .8], [2.055, .195], [2.075, .195], [2.085, .187]]);
  metal.lathe(40, [[0, 1.86], [.075, 1.845], [.12, 1.78], [.12, 1.70], [.07, 1.63], [.05, 1.58, .7]], [[.05, 1.58, .7], [.13, 1.52], [.20, 1.42], [.20, 1.33], [.13, 1.24], [.085, 1.16, .7]], [[.085, 1.16, .7], [.16, 1.10], [.15, .98, .8], [.12, .90, .7], [.22, .82], [.40, .76], [.52, .715, .8], [.54, .67, .5]]);
  for (let i = 0; i < 4; i++) {
    const turn = new Matrix4().makeRotationY(i * Math.PI / 2);
    metal.move(turn.clone().multiply(place(.10, 1.37, 0, 0, 0, -Math.PI / 2 - .10))).lathe(14, [[.062, 0], [.045, .22], [.036, .52], [.05, .60]].reverse());
    metal.move(turn.clone().multiply(place(.77, 1.31, 0))).ball(.105, 18);
  }
  metal.move(null); add(metal, gold, wheel);
  const walls = new Shape();
  for (let i = 0; i < 37; i++) walls.move(place(0, 0, 0, -(i + .5) * POCKET).multiply(place(1.79, .105, 0))).box(.52, .15, .024, y => y > 0 ? 1 : .35);
  add(walls.move(null), softGold, wheel);

  const ball = add(new Shape().ball(BALL, 28), solid({ color: "#fffaf0", rough: .06, shine: .09, glowing: .22 }));

  /* ---------- the table ---------- */
  const path = rounded(TABLE.x, TABLE.z, TABLE.w, TABLE.d, TABLE.r);
  const cloth = new Mesh(new PlaneGeometry(2 * TABLE.w, 2 * TABLE.d).rotateX(-Math.PI / 2).translate(TABLE.x, 0, TABLE.z), solid({ color: "#0a5a41", picture: clothPicture(), repeat: [22, 12], rough: .95, shine: .01, CLOTH: 1 }));
  cloth.geometry.setAttribute("ao", new BufferAttribute(new Float32Array(4).fill(1), 1)); 
  scene.add(cloth);
  // The cloth is a plain rectangle; the round edge covers its corners from outside in the same dark tone as the room.
  add(new Shape().sweep(path, 180, [[-.10, .0, .35], [-.02, .17, .6], [.16, .36, .95], [.42, .44, 1], [.68, .36, 1], [.86, .14, .8], [.90, -.2, .5], [.84, -.7, .3]]), solid({ color: "#2a1210", rough: .38, shine: .05 }));
  add(new Shape().sweep(path, 180, [[-.20, .012], [-.17, .035], [-.13, .04], [-.09, .03]], [[.86, .02, .8], [.93, .0], [.95, -.08], [.90, -.14, .7]]), gold);
  const layout = new Mesh(new PlaneGeometry(14 * CELL, 5 * CELL).rotateX(-Math.PI / 2).translate(LAYOUT.x + 7 * CELL, .006, LAYOUT.z + 2.5 * CELL), solid({ picture: layoutPicture(), rough: .9, shine: .012, SHEER: 1, CLOTH: 1 }));
  layout.geometry.setAttribute("ao", new BufferAttribute(new Float32Array(4).fill(1), 1)); layout.renderOrder = 1; scene.add(layout);

  /* ---------- chips: one drawing order for all of them ---------- */
  const chipShape = new Shape().lathe(28, [[0, .10, 1], [.20, .10, 1], [.275, .10, 1]], [[.275, .10], [.295, .092], [.30, .08]], [[.30, .08], [.30, .02, .75]], [[.30, .02, .75], [.29, .0, .7]], [[.29, .0, .6], [.0, .0, .6]]);
  for (let i = 0; i < chipShape.p.length / 3; i++) {
    // top: seen from above; edge: around
    const x = chipShape.p[i * 3], z = chipShape.p[i * 3 + 2], top = Math.abs(chipShape.n[i * 3 + 1]) > .9;
    chipShape.uv[i * 2] = top ? .25 + x / .6 * .5 : .5 + chipShape.uv[i * 2] * .5; chipShape.uv[i * 2 + 1] = top ? .5 + z / .6 : (chipShape.p[i * 3 + 1]) * 10;
  }
  const chipLook = solid({ picture: chipPicture(), rough: .28, shine: .05, CHIP: 1 }), chipForm = chipShape.geometry();
  const r = random(2026), q = new Quaternion(), one = new Vector3(1, 1, 1);
  const tints = new Map(), tintOf = c => { if (!tints.has(c)) tints.set(c, hex(/^#[0-9a-f]{6}$/i.test(c) ? c : "#aab6cc")); return tints.get(c); };
  function chips(count) {
    const m = new InstancedMesh(chipForm.clone(), chipLook, count);
    m.geometry.setAttribute("tint", new InstancedBufferAttribute(new Float32Array(count * 3).fill(.6), 3)); m.frustumCulled = false; scene.add(m); return m;
  }
  const lying = chips(MOST); lying.count = 0;
  const FLY = 160, flying = chips(FLY); let paid = false;
  const flights = Array.from({ length: FLY }, () => ({ a: r() * 6.3, out: 1.2 + r() * 5.5, up: 5 + r() * 5.5, wait: r() * .7, sx: 4 + r() * 9, sz: 3 + r() * 8, x: r() * 6, side: r() }));

  /* soft shadows under stacks and ball: dark round spots */
  const spotLook = new ShaderMaterial({ transparent: true, depthWrite: false, blending: NormalBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: "varying vec2 v; void main() { v = uv - .5; vec4 p = vec4(position, 1.);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\ngl_Position = projectionMatrix * modelViewMatrix * p; }", fragmentShader: "varying vec2 v; void main() { float d = length(v) * 2.; gl_FragColor = vec4(0., 0., 0., .72 * smoothstep(1., .35, d)); }" });
  const flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), under = new InstancedMesh(flat, spotLook, 220); under.count = 0;
  under.frustumCulled = false; under.renderOrder = 2; scene.add(under);
  // Golden pockets: a light on their fields.
  const goldLook = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { time: clock }, vertexShader: "varying vec2 v; void main() { v = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "uniform float time; varying vec2 v; void main() { float e = max(abs(v.x), abs(v.y)) * 2.; gl_FragColor = vec4(vec3(1., .66, .16) * (.35 + .75 * smoothstep(.62, .95, e)) * (.8 + .2 * sin(time * 3.)), 1.); }" });
  const golden = [0, 1, 2].map(() => { const m = new Mesh(flat, goldLook); m.renderOrder = 1; m.visible = false; scene.add(m); return m; });
  const ballShade = new Mesh(flat, spotLook); ballShade.renderOrder = 2; scene.add(ballShade);

  /* ---------- the room behind ---------- */
  const back = new Mesh(new SphereGeometry(50, 32, 24), new ShaderMaterial({ side: BackSide, depthWrite: false, uniforms: { env, size }, vertexShader: "varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: `uniform samplerCube env; uniform vec2 size; varying vec3 d; ${FILM} void main() { vec3 c = textureLod(env, d, .6).rgb; gl_FragColor = vec4(film(c * c * 5.) * corner(gl_FragCoord.xy / size), 1.); }` }));
  back.renderOrder = -1; scene.add(back);

  /* ---------- light and sparkle ---------- */
  function sparks(count, vertexShader, uniforms = {}) {
    const g = new BufferGeometry(), seeds = new Float32Array(count * 4); for (let i = 0; i < seeds.length; i++) seeds[i] = r();
    g.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute("seed", new BufferAttribute(seeds, 4));
    const m = new Points(g, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time: clock, size, win, ...uniforms }, vertexShader, fragmentShader: "varying vec4 c; void main() { float d = length(gl_PointCoord - .5) * 2.; float k = max(0., 1. - d); gl_FragColor = vec4(c.rgb * (k * k * k * 1.6 + smoothstep(.22, .0, d)) * c.a, 1.); }" }));
    m.frustumCulled = false; m.renderOrder = 5; scene.add(m); return m;
  }
  const dust = sparks(700, `attribute vec4 seed; uniform float time; uniform vec2 size; varying vec4 c;
    void main() { vec3 p = vec3(seed.x * 24. - 7., mod(seed.y * 7. + time * (.05 + seed.w * .14), 7.) + .15, seed.z * 14. - 7.); p.x += sin(time * .4 + seed.w * 40.) * .4;
      float twinkle = pow(.5 + .5 * sin(time * (1.5 + seed.w * 3.) + seed.x * 90.), 4.); c = vec4(mix(vec3(1., .72, .34), vec3(.72, .52, 1.), step(.72, seed.w)), (.10 + .75 * twinkle) * smoothstep(7., 5., p.y));
      vec4 m = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = size.y * (.055 + .05 * seed.z) / max(1.2, -m.z); }`);
  const burst = sparks(1400, `attribute vec4 seed; uniform float win; uniform vec2 size; varying vec4 c;
    void main() { float t = win - seed.w * .55, a = seed.x * 6.283, v = 2.2 + seed.y * 5.2; vec3 p = vec3(cos(a) * v * (.25 + seed.z * .55), v * 1.35, sin(a) * v * (.25 + seed.z * .55)) * t; p.y += .6 - 4.6 * t * t;
      float life = clamp(1. - t / (1.1 + seed.z * .9), 0., 1.); c = vec4(mix(vec3(1., .60, .16), vec3(1., .92, .66), seed.z), t > 0. ? life * (.65 + .35 * sin(t * 40. + a * 9.)) * step(-.1, p.y) : 0.);
      vec4 m = viewMatrix * vec4(p, 1.); gl_Position = t > 0. && life > 0. ? projectionMatrix * m : vec4(2., 2., 2., 1.); gl_PointSize = size.y * (.075 + .075 * seed.y) / max(1.2, -m.z); }`);
  // Beams from the lamps and a pillar of light on the winning pocket.
  const beamLook = (tint, kind) => new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: BackSide, uniforms: { tint: { value: new Vector3(...tint) }, win }, vertexShader: "varying vec2 v; varying vec3 n, e; void main() { v = uv; vec4 m = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -m.xyz; gl_Position = projectionMatrix * m; }", fragmentShader: `uniform vec3 tint; uniform float win; varying vec2 v; varying vec3 n, e; void main() { float k = abs(dot(normalize(n), normalize(e))); ${kind} }` });
  const cone = (top, bottom, height) => { const g = new Shape().lathe(40, [[top, height], [bottom, 0]]).geometry(); return g; };
  const beams = new Group(); scene.add(beams);
  for (const [x, z, lean, tint] of [[0, 0, 0, [.20, .145, .08]], [10.5, .2, 0, [.17, .125, .07]], [-1, -3, .5, [.085, .03, .16]], [8, -4, -.45, [.02, .085, .14]]]) {
    const m = new Mesh(cone(.3, 3.4, 9.5), beamLook(tint, "gl_FragColor = vec4(tint * k * k * pow(1. - v.y, 1.5) * 1.1, 1.);")); m.position.set(x, .05, z); m.rotation.z = lean; m.renderOrder = 6; beams.add(m);
  }
  const pillar = new Mesh(cone(.20, .15, 3.2), beamLook([1, .78, .34], "gl_FragColor = vec4(tint * k * k * pow(v.y, 1.6) * 1.25 * clamp(win * 3., 0., 1.) * (.86 + .14 * sin(win * 14.)), 1.);")); pillar.renderOrder = 6; wheel.add(pillar);

  /* ---------- effects: smooth edges and glow ---------- */
  const screen = new Mesh(new PlaneGeometry(2, 2)), flatScene = new Scene(), flatCamera = new PerspectiveCamera(); screen.frustumCulled = false; flatScene.add(screen);
  const pass = (fragmentShader, uniforms) => new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: `varying vec2 v; ${fragmentShader}` });
  const bright = pass(`uniform sampler2D a; uniform vec2 px; void main() { vec3 c = (texture2D(a, v + px * vec2(-1., -1.)).rgb + texture2D(a, v + px * vec2(1., -1.)).rgb + texture2D(a, v + px * vec2(-1., 1.)).rgb + texture2D(a, v + px).rgb) * .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.72, 1., l), 1.); }`, { a: { value: null }, px: { value: new Vector2() } });
  const blur = pass(`uniform sampler2D a; uniform vec2 px; void main() { gl_FragColor = vec4(texture2D(a, v).rgb * .227 + (texture2D(a, v + px * 1.385).rgb + texture2D(a, v - px * 1.385).rgb) * .316 + (texture2D(a, v + px * 3.231).rgb + texture2D(a, v - px * 3.231).rgb) * .0703, 1.); }`, { a: { value: null }, px: { value: new Vector2() } });
  const join = pass(`uniform sampler2D a, b, c; void main() { vec3 x = texture2D(a, v).rgb, g = texture2D(b, v).rgb * .55 + texture2D(c, v).rgb * .75; x = 1. - (1. - x) * (1. - clamp(g, 0., 1.)); gl_FragColor = vec4(x, 1.); }`, { a: { value: null }, b: { value: null }, c: { value: null } });
  let targets = null, fx = false;
  const drop = () => { if (targets) Object.values(targets).forEach(t => t.dispose()); targets = null; };
  function quality(width, height, effects) {
    renderer.setSize(width, height, false); size.value.set(width, height); fx = effects; drop();
    camera.aspect = width / height; camera.updateProjectionMatrix();
    beams.visible = fx; dust.geometry.setDrawRange(0, fx ? 700 : 140); burst.geometry.setDrawRange(0, fx ? 1400 : 260); flying.count = fx ? FLY : 48;
    if (!fx) return;
    const make = (k, options = {}) => new WebGLRenderTarget(Math.max(1, Math.round(width / k)), Math.max(1, Math.round(height / k)), { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, ...options });
    targets = { full: make(1, { samples: 4, depthBuffer: true }), a: make(4), b: make(4), c: make(8), d: make(8) };
  }
  const draw = (material, target) => { screen.material = material; renderer.setRenderTarget(target); renderer.render(flatScene, flatCamera); };

  /* ---------- camera: one flowing shot per spin ---------- */
  const KEYS = [
    [0.0, 16.6, 5.0, 8.8, 9.2, .2, .4, 38], [1.7, 9.6, 3.6, 8.0, 5.6, .3, .1, 40], [3.2, 1.6, 2.5, 7.4, .2, .5, 0, 42], [4.8, -5.4, 2.5, 4.7, .1, .45, 0, 42],
    [6.3, -3.6, 3.9, 3.7, -.1, .25, -.4, 40], [7.6, -.5, 4.5, 2.2, 0, .1, -1.05, 34], [8.8, -.1, 4.5, .75, 0, .1, -1.62, 31], [9.7, 1.2, 4.6, 5.0, .2, .8, -.6, 42], [11.0, 6.0, 5.4, 10.4, 2.4, 1.1, 0, 44], [12, 7, 5.6, 10.8, 2.8, 1.1, 0, 44],
  ];
  function shot(t) {
    let k = 0; while (k < KEYS.length - 2 && KEYS[k + 1][0] <= t) k++;
    const b = KEYS[k], c = KEYS[k + 1], a = KEYS[Math.max(0, k - 1)], d = KEYS[Math.min(KEYS.length - 1, k + 2)], h = c[0] - b[0], x = (t - b[0]) / h, x2 = x * x, x3 = x2 * x;
    return b.map((_, i) => { const m0 = a === b ? 0 : (c[i] - a[i]) / (c[0] - a[0]) * h, m1 = d === c ? 0 : (d[i] - b[i]) / (d[0] - b[0]) * h; return (2 * x3 - 3 * x2 + 1) * b[i] + (x3 - 2 * x2 + x) * m0 + (3 * x2 - 2 * x3) * c[i] + (x3 - x2) * m1; });
  }

  /** The table from above, while people bet. */
  const BETS = [0, 11.0, 7.6, 7.0, 10.9, 0, .55, 40];
  let spin = plan(0), from = BETS, now = BETS, mode = "", since = 0;
  const m4 = new Matrix4(), pos = new Vector3(), euler = new Euler(), look = new Vector3(), none = new Matrix4().makeScale(0, 0, 0), size1 = new Vector3(1.25, 1.25, 1.25), small = new Vector3(.72, .72, .72);
  /** `t`: seconds of the spin, below 0 before it starts. `bets`: the camera stands over the table. `time` only ever grows. */
  function update(t, bets, time) {
    if (mode !== String(bets)) { mode = String(bets); from = now; since = time; }
    clock.value = time; win.value = bets ? 0 : Math.max(0, t - 9.0);
    wheel.rotation.y = -spin.wheel(t);                                         // angles grow clockwise, three.js turns the other way
    const b = spin.ball(t); ball.position.set(Math.cos(b.angle) * b.r, b.y, Math.sin(b.angle) * b.r); ball.rotation.set(t * 9, 0, t * 5);
    const lift = Math.min(1, Math.max(0, b.y - .15 - (b.r > 2 ? (b.r - 2) * .37 : 0)) * 1.6); ballShade.scale.setScalar(.34 + lift * .25); ballShade.position.set(ball.position.x, b.y - BALL + .012 - lift * .0, ball.position.z); ballShade.visible = lift < .3;
    const x0 = Math.min(1, (time - since) / 1.8), k0 = x0 * x0 * (3 - 2 * x0), to = bets ? BETS : shot(Math.min(11.9, Math.max(0, t)));
    now = k0 < 1 ? to.map((v, i) => from[i] + (v - from[i]) * k0) : to;
    const [, x, y, z, lx, ly, lz, fov] = now; camera.position.set(x, y, z); look.set(lx, ly, lz); camera.lookAt(look);
    if (Math.abs(camera.fov - fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    pillar.visible = burst.visible = win.value > 0; flying.visible = win.value > 0 && paid;
    if (flying.visible) {
      for (let i = 0; i < flying.count; i++) {
        const f = flights[i], s = win.value - f.wait;
        const h = .6 + f.up * s - 5.2 * s * s;
        if (s <= 0 || h < 0) { flying.setMatrixAt(i, none); continue; }
        const o = f.out * s; pos.set(Math.cos(f.a) * o + s * 1.5, h, Math.sin(f.a) * o); flying.setMatrixAt(i, m4.compose(pos, q.setFromEuler(euler.set(f.x + s * f.sx, 0, s * f.sz)), size1));
      }
      flying.instanceMatrix.needsUpdate = true;
    }
  }
  function render() {
    renderer.info.reset();
    if (!fx) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    const { full, a, b, c, d } = targets;
    renderer.setRenderTarget(full); renderer.render(scene, camera);
    bright.uniforms.a.value = full.texture; bright.uniforms.px.value.set(1 / full.width, 1 / full.height); draw(bright, a);
    const soften = (from, to, dx, dy) => { blur.uniforms.a.value = from.texture; blur.uniforms.px.value.set(dx / from.width, dy / from.height); draw(blur, to); };
    soften(a, b, 1, 0); soften(b, a, 0, 1); soften(a, d, 1.6, 0); soften(d, c, 0, 1.6); soften(c, d, 2.6, 0); soften(d, c, 0, 2.6);
    join.uniforms.a.value = full.texture; join.uniforms.b.value = a.texture; join.uniforms.c.value = c.texture; draw(join, null);
  }
  /** Every chip: [color, bets, chips in hand] for each player. A chip on the table stands for 5, in hand for 10. */
  function table(players, winners, gold) {
    const dummy = random(7), seen = new Map(), tint = lying.geometry.getAttribute("tint"); let n = 0, spots = 0;
    const stack = (x, z, count, color, size) => {
      const t = tintOf(color);
      if (spots < 220) { const w = (.82 + Math.min(count, 8) * .045) * size; under.setMatrixAt(spots++, m4.makeScale(w, 1, w).setPosition(x + .05, .012, z + .07)); }
      for (let i = 0; i < count && n < MOST; i++, n++) { lying.setMatrixAt(n, m4.compose(pos.set(x + (dummy() - .5) * .045, (i * .1 + .008) * size, z + (dummy() - .5) * .045), q.setFromEuler(euler.set(0, dummy() * 6.3, 0)), size === 1 ? one : small)); t.toArray(tint.array, n * 3); }
    };
    for (const p of players) for (const { bet, amount } of p.bets) {
      const [cx, cz, wide] = field(bet), k = seen.get(bet) ?? 0; seen.set(bet, k + 1);
      // Side by side, and in a second row when it gets full
      const row = wide === 1 ? 2 : wide * 2 - 1, step = wide === 1 ? .34 : .36, dx = (((k % row) + 1 >> 1) * (k % 2 ? 1 : -1)) * step + (wide === 1 ? .16 : 0), dz = wide === 1 ? (Math.floor(k / 2) % 4 - .5) * .30 : (Math.floor(k / row) % 3) * .30 - .10;
      stack(LAYOUT.x + cx * CELL + dx, LAYOUT.z + cz * CELL + dz, Math.min(12, Math.max(1, Math.ceil(amount / 5))), p.color, .72);
    }
    players.slice(0, SEATS).forEach((p, i) => { let left = Math.min(40, Math.ceil(p.chips / 10)); for (let k = 0; left > 0; k++) { const c = Math.min(10, left); left -= c; stack(6.2 + i * 1.32 + (k % 2) * .64, 3.35 + Math.floor(k / 2) * .64, c, p.color, 1); } });
    lying.count = n; under.count = spots; lying.instanceMatrix.needsUpdate = under.instanceMatrix.needsUpdate = tint.needsUpdate = true;
    golden.forEach((m, i) => { m.visible = i < gold.length; if (m.visible) { const [cx, cz] = field(`n${gold[i]}`); m.scale.set(CELL, 1, gold[i] ? CELL : CELL * 3); m.position.set(LAYOUT.x + cx * CELL, .009, LAYOUT.z + cz * CELL); } });
    paid = winners.length > 0; if (paid) { const f = flying.geometry.getAttribute("tint"); for (let i = 0; i < FLY; i++) tintOf(winners[i % winners.length]).toArray(f.array, i * 3); f.needsUpdate = true; }
  }
  return {
    gl, quality, render, table, update,
    /** The number is known before the ball starts; its whole way is planned from there. */
    number(n) { spin = plan(n); pillar.position.set(Math.cos(spinPocket()) * 1.8, .05, Math.sin(spinPocket()) * 1.8); },
    dispose() { drop(); renderer.dispose(); renderer.forceContextLoss(); },
  };
  function spinPocket() { return spin.ball(20).angle - spin.wheel(20); }
}
