import { ACESFilmicToneMapping, AmbientLight, CanvasTexture, Color, DirectionalLight, DynamicDrawUsage, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PointLight, Scene, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, WebGLRenderer } from "three";
import { chance, Clay, clayLight, lighter } from "./clay.js";

// The picture of Clay Crew: a room of clay, seen from the front and a little from above. It only looks at the engine.
const WHITE = "#efe7d8", GREY = "#8b8fa0", DARK = "#1b2136", GOLD = "#f5b82e", CREAM = "#e9dcc0", RED = "#d8553f", TEAL = "#4aa3a0", OCHRE = "#e0a04a", WINE = "#5d2b3d";
const DEEP = 2.6, TALL = 1.3 / 2.72;
/** The station is painted anew every few rooms. */
const PAINT = [
  { night: "#262b52", side: "#4f8f97", floor: CREAM, mark: RED, planet: "#d9734e", spot: "#bb5a3d", ring: "#f0c27a" },
  { night: "#3a2a4f", side: "#c0674f", floor: "#f0dcb4", mark: TEAL, planet: "#7fb7a6", spot: "#5f9a8b", ring: "#efd9a7" },
  { night: "#1f3a44", side: "#d9a441", floor: "#f2e6cb", mark: "#3f6fa8", planet: "#c98aa5", spot: "#a96a86", ring: "#f1dfc0" },
  { night: "#40283a", side: "#6f86b8", floor: "#f0e0c6", mark: RED, planet: "#e6b552", spot: "#c8963a", ring: "#e9dcc0" },
  { night: "#22344f", side: "#8a9a58", floor: "#f1e3c3", mark: "#c8553f", planet: "#b78fd0", spot: "#9670b2", ring: "#f0c27a" },
];
const mid = r => r.x + r.w / 2, ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export function makeStage(canvas, { still = false } = {}) {
  const gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  gl.shadowMap.enabled = true; gl.shadowMap.type = PCFShadowMap; gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.06; gl.outputColorSpace = SRGBColorSpace;
  const scene = new Scene(), cam = new PerspectiveCamera(24, 16 / 9, 5, 130), light = clayLight();
  const clay = new MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0, normalMap: light }); clay.normalScale.set(0.85, 0.85);
  const glass = new MeshStandardMaterial({ color: DARK, roughness: 0.22, metalness: 0.1 }), lamp = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: "#ff9c3d", emissiveIntensity: 0.55, normalMap: light }), eyes = new MeshBasicMaterial({ vertexColors: true });
  const sky = new HemisphereLight("#cfd8ff", "#8a6a55", 1.25), sun = new DirectionalLight("#ffe2b8", 3.3), rim = new DirectionalLight("#7fa8ff", 0.9), torch = new PointLight("#ffd9a0", 0, 13, 1.1), base = new AmbientLight("#8090c0", 0);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3; scene.add(sky, sun, sun.target, rim, rim.target, torch, base);

  let room = new Group(), built = -1, moving = [], view = { x: 10, y: 4, h: 14 }, clock = 0, shake = 0, whole = 0; scene.add(room);
  const actors = new Map(), faces = new Map(), bits = [], words = new Map();
  const put = (c, to = room, material = clay, cast = true) => { const m = new Mesh(c.done(), material); m.castShadow = cast; m.receiveShadow = true; to.add(m); return m; };
  const beads = new InstancedMesh(new SphereGeometry(0.11, 8, 6), new MeshStandardMaterial({ roughness: 0.8 }), 260); beads.instanceMatrix.setUsage(DynamicDrawUsage); beads.castShadow = true; beads.frustumCulled = false; scene.add(beads);
  const crumbs = new InstancedMesh(new SphereGeometry(0.1, 7, 5), new MeshStandardMaterial({ roughness: 0.8 }), 160); crumbs.instanceMatrix.setUsage(DynamicDrawUsage); crumbs.frustumCulled = false; scene.add(crumbs);
  const twine = [new Color("#fff1cf"), new Color("#e9945a")], M = new Matrix4(), C = new Color();
  for (let i = 0; i < 260; i++) beads.setColorAt(i, twine[(i >> 1) % 2]); for (let i = 0; i < 160; i++) crumbs.setColorAt(i, twine[0]); beads.count = crumbs.count = 0;

  /** A small sign with a word on it: a name, a number, a "Z". */
  function sign(text, { color = "#fffbef", back = "", size = 0.5 } = {}) {
    const key = `${text}|${color}|${back}`; let t = words.get(key);
    if (!t) {
      const c = document.createElement("canvas"), x = c.getContext("2d"), font = '800 64px "Ubuntu Sans derivative Nexus Play", "Ubuntu Sans", system-ui, sans-serif'; x.font = font; c.width = Math.ceil(x.measureText(text).width) + 44; c.height = 88; x.font = font; x.textBaseline = "middle"; x.textAlign = "center"; x.lineJoin = "round";
      if (back) { x.fillStyle = back; x.beginPath(); x.roundRect(2, 2, c.width - 4, 84, 30); x.fill(); } else { x.strokeStyle = "#1b2136"; x.lineWidth = 15; x.strokeText(text, c.width / 2, 47); }
      x.fillStyle = color; x.fillText(text, c.width / 2, 47); t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; words.set(key, t);
    }
    const s = new Sprite(new SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false })); s.scale.set(size * t.image.width / 88, size, 1); s.renderOrder = 5; return s;
  }

  // ── An astronaut ────────────────────────────────────────────────────────────────────────────────────────────────
  function shapes(color) {
    let f = faces.get(color); if (f) return f; const suit = new Clay(3), head = new Clay(4), arm = new Clay(5), leg = new Clay(6), eye = new Clay(7), pupil = new Clay(8), brow = new Clay(9), smile = new Clay(10), oh = new Clay(11);
    suit.box(1.1, 1.05, 0.5, 0.2, GREY, 0, 1.1, -0.55, { every: 1 }).ball(0.62, WHITE, 0, 1, 0, { scale: [1, 1.02, 0.86] }).ring(0.56, 0.12, color, 0, 0.78, 0, { turn: [Math.PI / 2, 0, 0], scale: [1.02, 0.9, 1] });
    head.ball(0.82, WHITE, 0, 0, 0, { scale: [1.04, 0.96, 0.96], fine: true }).ring(0.6, 0.13, color, 0, 0, 0.58, { scale: [1.08, 0.9, 1], fine: true }).ball(0.14, color, 0.5, 0.88, 0).roll([0.42, 0.62, 0], [0.5, 0.86, 0], 0.045, GREY);
    arm.roll([0, 0, 0], [0, -0.55, 0], 0.18, WHITE).ball(0.23, color, 0, -0.68, 0); leg.roll([0, 0, 0], [0, -0.3, 0], 0.24, WHITE).ball(0.3, color, 0, -0.42, 0.1, { scale: [1, 0.72, 1.25] });
    for (const s of [-1, 1]) { eye.ball(0.2, "#fff8ea", s * 0.24, 0, 0, { scale: [1, 1.15, 0.5], lump: 0 }); pupil.ball(0.095, "#0c0d14", s * 0.24, 0, 0, { scale: [1, 1, 0.4], lump: 0 }); brow.roll([s * 0.38, 0.1, 0], [s * 0.12, -0.02, 0], 0.055, color); }
    smile.ring(0.14, 0.04, "#ff8d86", 0, 0.05, 0, { arc: Math.PI, turn: [0, 0, Math.PI] }); oh.ball(0.11, "#ff8d86", 0, -0.04, 0, { scale: [1, 1.25, 0.5] });
    f = { suit: suit.done(), head: head.done(), arm: arm.done(), leg: leg.done(), eye: eye.done(), pupil: pupil.done(), brow: brow.done(), smile: smile.done(), oh: oh.done(), glass: new SphereGeometry(0.64, 20, 14) }; faces.set(color, f); return f;
  }
  function astronaut(color, name) {
    const f = shapes(color), root = new Group(), body = new Group(), head = new Group(), mesh = (g, to, m = clay, cast = true) => { const o = new Mesh(g, m); o.castShadow = cast; o.receiveShadow = cast; to.add(o); return o; };
    root.add(body); mesh(f.suit, body); head.position.y = 1.98; body.add(head); mesh(f.head, head); const visor = mesh(f.glass, head, glass, false); visor.position.z = 0.46; visor.scale.set(1.06, 0.88, 0.72);
    const look = new Group(); look.position.set(0, 0.07, 0.88); head.add(look); const eye = mesh(f.eye, look, eyes, false), pupil = mesh(f.pupil, look, eyes, false), brow = mesh(f.brow, look, clay, false), smile = mesh(f.smile, look, clay, false), oh = mesh(f.oh, look, clay, false); pupil.position.z = 0.09; brow.position.y = 0.27; smile.position.y = -0.27; oh.position.y = -0.3;
    const limb = (g, x, y) => { const p = new Group(); p.position.set(x, y, 0); mesh(g, p); body.add(p); return p; }, arms = [limb(f.arm, -0.52, 1.3), limb(f.arm, 0.52, 1.3)], legs = [limb(f.leg, -0.32, 0.62), limb(f.leg, 0.32, 0.62)];
    const label = name ? sign(name, { size: 0.5 }) : null; if (label) scene.add(label); scene.add(root);
    return { root, body, head, look, eye, pupil, brow, smile, oh, arms, legs, label, walk: 0, turn: 0.5, tilt: 0, blink: 2 + Math.random() * 3, squash: 0, size: 1, mood: "" };
  }

  // ── The room ────────────────────────────────────────────────────────────────────────────────────────────────────
  function build(g) {
    scene.remove(room); room.traverse(o => { if (o.geometry) o.geometry.dispose(); }); room = new Group(); scene.add(room); moving = []; bits.length = 0;
    const L = g.level, paint = PAINT[g.index % PAINT.length], [left, right] = L.view, wide = right - left, luck = chance(g.index + 3), far = new Clay(21), hull = new Clay(22), glow = new Clay(23), card = new Clay(24);
    // Behind it all: a night of clay with a planet and pressed-on stars
    card.box(wide + 62, 62, 1, 0.3, paint.night, left + wide / 2, 4, -18, { every: 2.2, lump: 0.35, freq: 0.3 }); put(card, room, clay, false);
    const float = L.mode === "float", px = left + wide * (float ? 0.95 : 0.5 + luck() * 0.3), py = 8.4, pr = 3.6 + luck(); far.ball(pr, paint.planet, px, py, -12, { fine: true, lump: 0.06, freq: 0.8 }); far.ring(pr * 1.45, 0.3, paint.ring, px, py, -12, { fine: true, turn: [-1.25, -0.3, 0], lump: 0.09, freq: 0.7 });
    for (let i = 0; i < 6; i++) { const a = luck() * 1.5 - 0.75, b = luck() * 1.5 - 0.75, c = Math.sqrt(Math.max(0.1, 1 - a * a - b * b)), l = Math.hypot(a, b, c); far.ball(pr * (0.1 + luck() * 0.14), paint.spot, px + a / l * pr * 0.97, py + b / l * pr * 0.97, -12 + c / l * pr * 0.97, { scale: [1, 1, 0.35], turn: [-b, a, 0] }); }
    for (let i = 0; i < (float ? 0 : 2); i++) { const r = 0.7 + luck() * 0.9; far.ball(r, [OCHRE, TEAL, "#c98aa5"][Math.floor(luck() * 3)], left + wide * (i ? 0.92 : 0.12 + luck() * 0.2), 6 + luck() * 6, -13); }
    for (let i = 0; i < wide * 1.7; i++) { const x = left - 14 + luck() * (wide + 28), y = -9 + luck() * 27; if (Math.hypot(x - px, y - py) > pr * 1.7) far.add(new SphereGeometry(0.07 + luck() * 0.13, 7, 5), i % 4 ? "#fff1cf" : GOLD, { at: [x, y, -17.1], lump: 0 }); }
    put(far, room, clay, false).receiveShadow = false;
    // The station
    for (const s of L.solids) {
      if (s.h > 20 && s.w <= 1) { if (L.mode === "float" || s.y > -5) continue; for (const [y, c] of [[s.y + 8, paint.side], [s.y + 15.5, paint.mark]]) hull.box(1.3, 7.3, DEEP + 0.4, 0.3, c, mid(s), y + 1, -0.3); continue; }
      const top = s.y + s.h, deck = s.h >= 1 && s.w > 1.3, x = mid(s), z = -0.35;
      if (!deck) { hull.box(s.w, s.h, DEEP, Math.min(0.2, s.h / 3), paint.floor, x, s.y + s.h / 2, z); if (s.w > 2) for (let i = 0.6; i < s.w - 0.3; i += 1.1) hull.ball(0.07, paint.mark, s.x + i, s.y + s.h / 2, z + DEEP / 2, { scale: [1, 1, 0.6] }); continue; }
      hull.box(s.w - 0.06, s.h - 0.16, DEEP, 0.18, paint.side, x, s.y + s.h / 2 - 0.1, z); hull.box(s.w + 0.02, 0.34, DEEP + 0.2, 0.15, paint.floor, x, top - 0.17, z);
      for (let i = 0.55; i < s.w - 0.3; i += 0.95) hull.ball(0.07, paint.mark, s.x + i, top - 0.18, z + DEEP / 2 + 0.1, { scale: [1, 1, 0.6] });
      const face = z + DEEP / 2, room2 = Math.min(s.h, 8); if (s.w < 1.9) continue;
      for (let i = 1.5; i < s.w - 0.9; i += 2.5 + luck() * 0.9) {
        const y = top - 1.75 - luck() * 0.5, kind = luck(), r = 0.55 + luck() * 0.3; if (room2 < 2.6) { hull.box(1, 0.3, 0.12, 0.06, paint.mark, s.x + i, top - 0.75, face); continue; }
        if (kind < 0.5 && s.w > 2.4) { glow.ball(r, "#ffcf7d", s.x + i, y, face, { scale: [1, 1, 0.1] }); hull.ring(r, 0.11, "#c9cee2", s.x + i, y, face + 0.05); }
        else { const c = [paint.mark, OCHRE, CREAM][Math.floor(luck() * 3)], w = 1 + luck() * 0.7; hull.box(w, 0.5, 0.16, 0.07, c, s.x + i, y, face, { lump: 0.02 }); for (const q of [-1, 1]) hull.ball(0.05, WHITE, s.x + i + q * (w / 2 - 0.14), y, face + 0.1); }
        if (room2 > 4) hull.box(1.5 + luck(), 0.42, 0.14, 0.07, [paint.mark, OCHRE, CREAM][Math.floor(luck() * 3)], s.x + i, top - 3.3 - luck() * 0.6, face, { lump: 0.02 });
      }
    }
    for (const s of L.spikes ?? []) for (let i = 0.16; i < s.w; i += 0.32) for (const z of [-0.6, 0.1, 0.7]) hull.cone(0.17, 0.02, s.h + 0.12, RED, s.x + i, s.y + s.h / 2, z);
    put(hull); if (glow.parts.length) put(glow, room, lamp, false);

    for (const p of g.pads) {
      const group = new Group(), foot = new Clay(31), cap = new Clay(32), c = p.act === "swap" ? GOLD : p.zone ? GOLD : RED; group.position.set(mid(p), p.y, 0.1); room.add(group);
      if (p.zone) { for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) foot.roll([x * p.w / 2, p.h / 2 + y * p.h / 2 - y * 0.7, -1.2], [x * p.w / 2, p.h / 2 + y * p.h / 2, -1.2], 0.11, WHITE).roll([x * p.w / 2, p.h / 2 + y * p.h / 2, -1.2], [x * p.w / 2 - x * 0.7, p.h / 2 + y * p.h / 2, -1.2], 0.11, WHITE); cap.ball(0.62, c, 0, 0, 0, { scale: [1, 1, 0.3] }); const m = put(cap, group); m.position.set(0, p.h / 2, -1.25); put(foot, group); moving.push({ kind: "zone", of: p, m }); continue; }
      foot.box(p.w, 0.16, 1.3, 0.07, "#c9cee2", 0, 0.08, 0, { lump: 0.02 }); cap.ball(0.5, c, 0, 0, 0, { scale: [1.15, 0.55, 1.05] }); put(foot, group); const m = put(cap, group); m.position.y = 0.14; moving.push({ kind: "pad", of: p, m });
    }
    for (const m of g.movers) {
      const c = new Clay(40), o = new Group(), b = m.kind === "gate"; room.add(o);
      if (b) { const big = m.w > 2; c.box(m.w, m.h, DEEP - 0.3, 0.18, big ? paint.side : OCHRE, 0, 0, 0); for (let y = -m.h / 2 + 0.7; y < m.h / 2 - 0.3; y += big ? 1.6 : 1.1) c.box(m.w + 0.06, big ? 0.3 : 0.42, DEEP - 0.22, 0.1, big ? OCHRE : RED, 0, y, 0, { lump: 0.02 }); }
      else { c.box(m.w, m.h, DEEP - 0.4, 0.1, m.kind === "bridge" ? OCHRE : paint.mark, 0, 0, 0, { lump: 0.02 }); for (let x = -m.w / 2 + 0.45; x < m.w / 2; x += 0.9) c.box(0.12, m.h + 0.05, DEEP - 0.35, 0.04, m.kind === "bridge" ? "#a56a34" : CREAM, x, 0, 0, { lump: 0.01 }); }
      put(c, o); moving.push({ kind: "mover", of: m, m: o });
    }
    for (const k of g.crates) {
      const c = new Clay(50), o = new Group(), h = k.w / 2; c.box(k.w - 0.1, k.h - 0.1, 1.9, 0.14, "#b9783f", 0, 0, 0); for (const s of [-1, 1]) { c.box(k.w, 0.28, 2.02, 0.1, OCHRE, 0, s * (h - 0.16), 0, { lump: 0.02 }); c.box(0.28, k.h, 2, 0.1, OCHRE, s * (h - 0.16), 0, 0, { lump: 0.02 }); }
      c.ball(0.62, CREAM, 0, 0, 0.98, { scale: [1, 1, 0.14] }); put(c, o); room.add(o); const text = sign(String(k.need), { color: "#5d2b3d", back: "#e9dcc0", size: 0.78 }); text.material.depthTest = true; text.position.z = 1.35; o.add(text); moving.push({ kind: "crate", of: k, m: o, text, now: "" });
    }
    { const c = new Clay(60), o = new Group(); c.ring(0.5, 0.19, GOLD, 0, 0.35, 0).roll([0, -0.15, 0], [0, -1.3, 0], 0.16, GOLD).roll([0, -1.2, 0], [0.45, -1.2, 0], 0.14, GOLD).roll([0, -0.8, 0], [0.35, -0.8, 0], 0.13, GOLD); put(c, o); o.scale.setScalar(0.5); room.add(o); moving.push({ kind: "key", m: o }); }
    { const d = g.door, o = new Group(), frame = new Clay(61), hatch = new Clay(62), hole = new Clay(63); o.position.set(mid(d), d.y + d.h / 2, -1); room.add(o); frame.box(d.w + 0.35, d.h + 0.1, 0.7, 0.3, "#c9cee2", 0, 0.05, -0.2).ring(0.92, 0.17, RED, 0, 0, 0.2, { fine: true }); hole.ball(0.88, "#2a1a2c", 0, 0, 0.12, { scale: [1, 1, 0.1], lump: 0 }); hatch.ball(0.86, TEAL, 0, 0, 0, { scale: [1, 1, 0.22] }).box(1.15, 0.19, 0.2, 0.08, WHITE, 0, 0, 0.18, { lump: 0.01 }).box(0.19, 1.15, 0.2, 0.08, WHITE, 0, 0, 0.18, { lump: 0.01 }).ball(0.2, GOLD, 0, 0, 0.3); put(frame, o); put(hole, o); const m = put(hatch, o); m.position.z = 0.24; moving.push({ kind: "door", m }); }
    (L.flags ?? []).forEach((f, i) => { const pole = new Clay(70), cloth = new Clay(71), o = new Group(); o.position.set(f[0], f[1], -1.1); room.add(o); pole.roll([0, 0, 0], [0, 2.1, 0], 0.07, "#c9cee2").ball(0.14, GOLD, 0, 2.2, 0).ball(0.3, GREY, 0, 0.05, 0, { scale: [1.2, 0.5, 1] }); cloth.box(1, 0.6, 0.1, 0.05, paint.mark, 0.5, 0, 0, { lump: 0.07, freq: 2.4 }); put(pole, o); const m = put(cloth, o); m.position.y = 0.5; moving.push({ kind: "flag", m, i }); });
    if (g.alien) {
      const a = g.alien, o = new Group(), b = new Clay(80), G = "#8cc152", D = "#6fa23c", stalks = []; o.position.set(mid(a), a.y, -3.1); room.add(o);
      b.ball(1.75, G, 0, 1.15, 0, { scale: [1.25, 0.86, 0.9], fine: true, lump: 0.12, freq: 0.8 }); for (const s of [-1, 1]) b.ball(0.45, G, s * 1.3, 0.22, 1.2, { scale: [1.2, 0.55, 1] }); for (const [x, y, q] of [[-0.9, 1.6, 0.3], [1.3, 1.5, 0.25], [0.5, 2.1, 0.2], [-1.5, 0.9, 0.22]]) b.ball(q, D, x, y, 1.3 - Math.abs(x) * 0.25, { scale: [1, 1, 0.4] });
      b.ball(0.5, WINE, 0, 0.85, 1.44, { scale: [1.5, 0.55, 0.35] }).box(0.24, 0.26, 0.15, 0.06, "#fff8ea", -0.3, 1.02, 1.6, { lump: 0.01 }).box(0.24, 0.26, 0.15, 0.06, "#fff8ea", 0.25, 1.02, 1.6, { lump: 0.01 }); const body = put(b, o);
      for (const s of [-1, 0, 1]) { const p = new Group(), t = new Clay(81), e = new Clay(82), q = new Clay(83), l = new Clay(84); p.position.set(s * 0.95, 2.2 - Math.abs(s) * 0.3, 0.1); t.roll([0, 0, 0], [s * 0.4, 1.05, 0], 0.11, G); e.ball(0.34, "#fff8ea", 0, 0, 0); q.ball(0.14, "#15151c", 0, 0, 0, { scale: [1, 1, 0.5] }); l.ball(0.38, D, 0, 0, 0); put(t, p); const ball = new Group(); ball.position.set(s * 0.43, 1.2, 0); p.add(ball); put(e, ball); const pupil = put(q, ball), lid = put(l, ball); pupil.position.z = 0.32; o.add(p); stalks.push({ p, ball, pupil, lid }); }
      const z = sign("Z", { size: 0.9 }), zz = sign("z", { size: 0.6 }), mark = sign("!", { size: 1.5, color: "#ffdb2e" }), ask = sign("?", { size: 1.5 }); o.add(z, zz, mark, ask); moving.push({ kind: "alien", of: a, m: o, body, stalks, z, zz, mark, ask });
    }
    if (g.cannon) {
      const o = new Group(), b = new Clay(90), t = new Clay(91), barrel = new Group(); o.position.set(g.cannon.x, g.cannon.y, 0); room.add(o); for (const z of [-0.85, 0.85]) b.ring(0.62, 0.18, "#a56a34", 0, 0.68, z).ball(0.24, GOLD, 0, 0.68, z); b.box(1.6, 0.4, 1.3, 0.15, paint.mark, -0.1, 0.45, 0); put(b, o);
      barrel.position.y = 0.95; t.add(new SphereGeometry(0.72, 18, 12), "#3d456b", { at: [-0.3, 0, 0], lump: 0.03 }); t.cone(0.7, 0.62, 1.9, "#3d456b", 0.6, 0, 0, { turn: [0, 0, -Math.PI / 2] }).ring(0.64, 0.14, GOLD, 1.5, 0, 0, { turn: [0, Math.PI / 2, 0] }).ring(0.72, 0.1, RED, 0.3, 0, 0, { turn: [0, Math.PI / 2, 0] }); put(t, barrel); o.add(barrel); moving.push({ kind: "cannon", m: barrel });
    }
    sky.intensity = L.dark ? 0.06 : 1.25; sun.intensity = L.dark ? 0.1 : 3.3; rim.intensity = L.dark ? 0.06 : 0.9; lamp.emissiveIntensity = L.dark ? 0.08 : 0.55; torch.intensity = L.dark ? 34 : 0; base.intensity = L.dark ? 0.1 : 0; scene.background = new Color(paint.night).multiplyScalar(L.dark ? 0.05 : 0.6);
    for (const a of actors.values()) drop(a); actors.clear(); built = g.built; whole = 1; const f = frameOf(g); view = { ...f };
  }
  function drop(a) { scene.remove(a.root); if (a.label) scene.remove(a.label); if (a.arrow) scene.remove(a.arrow); }

  // ── The camera: everybody is in the picture ─────────────────────────────────────────────────────────────────────
  function frameOf(g) {
    const [left, right, low, high] = g.level.view, here = g.actors.filter(a => a.state !== "inside" && a.state !== "gone" && a !== g.fell), all = here.length ? here : g.actors, full = Math.max(high - low, (right - left) * 9 / 16);
    if (!all.length || g.phase === "ready" || g.phase === "lobby") return { x: (left + right) / 2, y: full > high - low + 4 ? low + full / 2 - 1.5 : (low + high) / 2, h: full };
    const x1 = Math.min(...all.map(a => a.x)), x2 = Math.max(...all.map(a => a.x + a.w)), y1 = Math.min(...all.map(a => a.y)), y2 = Math.max(...all.map(a => a.y + a.h)), ahead = 3;
    if (g.level.mode === "float") return { x: (left + right) / 2, y: (low + high) / 2, h: Math.max(high - low + 1, (right - left) * 9 / 16) };
    const h = Math.min(full, Math.max(10.4, (x2 - x1 + 9) * 9 / 16, y2 - y1 + 6.5)), w = h * 16 / 9;
    let x = (x1 + x2) / 2 + ahead * 0.6, y = Math.max((y1 + y2) / 2 + 1.4, y1 + h * 0.18); x = w >= right - left ? (left + right) / 2 : Math.max(left + w / 2, Math.min(right - w / 2, x)); y = Math.max(y, low + h / 2); return { x, y, h };
  }

  // ── Every picture ───────────────────────────────────────────────────────────────────────────────────────────────
  function pose(p, a, g, dt) {
    const asleep = g.alien?.mood === "awake", air = a.on === null && !a.held, run = Math.abs(a.vx) > 0.5 && !air && !a.held, k = TALL * p.size, float = g.level.mode === "float";
    p.size = ease(p.size, a.size, 12, dt); p.walk += Math.abs(a.vx) * dt * 3.1 / a.size; p.turn = ease(p.turn, a.face * 0.62, 11, dt); p.squash = Math.max(a.squash, p.squash - dt * 5);
    const q = p.squash * 0.28 + (a.oof > 0 ? 0.13 : 0), up = air ? Math.max(-0.12, Math.min(0.14, a.vy * 0.011)) : 0; p.root.scale.set(k * (1 + q * 0.6 - up * 0.5), k * (1 - q + up), k * (1 + q * 0.4));
    p.root.position.set(mid(a), a.y, 0.15 + (a.held ? 0.1 : 0)); let tilt = 0, arm = [0.25, 0.25], swing = [0, 0], leg = [0, 0], lift = 0;
    if (run) { const s = Math.sin(p.walk); leg = [s * 0.85, -s * 0.85]; swing = [-s * 0.7, s * 0.7]; lift = Math.abs(Math.cos(p.walk)) * 0.1; tilt = -a.face * 0.07; }
    else if (!air) lift = still ? 0 : Math.sin(clock * 2.3 + a.x) * 0.02;
    if (a.pushing && a.in.x) { arm = [1.45, 1.45]; swing = [-1.4, -1.4]; tilt = -a.in.x * 0.22; }
    if (air) { const f = Math.sin(clock * 22) * 0.25; arm = a.vy > 0 ? [2.5, 2.5] : [1.9 + f, 1.9 - f]; leg = [0.35, -0.35]; }
    if (a.carry) arm = [2.95, 2.95]; if (a.held) { const f = Math.sin(clock * 17) * 0.5; arm = [1.9 + f, 1.9 - f]; leg = [f, -f]; }
    if (a.shot || a.state === "flung") { tilt = p.tilt - 11 * dt; arm = [2.6, 2.6]; } else if (float) { tilt = Math.atan2(Math.sin(a.angle - Math.PI / 2), Math.cos(a.angle - Math.PI / 2)) * 0.5; arm = [1.1, 1.1]; }
    if (a.in.grab && g.level.rope && !air) { const f = Math.sin(clock * 13) * 0.5; arm = [1.4, 1.4]; swing = [-1.2 + f, -1.2 - f]; tilt = a.face * 0.2; }
    p.tilt = a.shot || a.state === "flung" ? tilt : ease(p.tilt, tilt, 14, dt); p.root.rotation.z = p.tilt; if (a.shot || a.state === "flung" || float) { const c = a.h * 0.5; p.root.position.x += Math.sin(p.tilt) * c; p.root.position.y += (1 - Math.cos(p.tilt)) * c; }
    p.body.rotation.y = p.turn; p.body.position.y = lift;
    p.arms.forEach((m, i) => { const s = i ? 1 : -1; m.rotation.z = ease(m.rotation.z, s * arm[i], 18, dt); m.rotation.x = ease(m.rotation.x, swing[i], 18, dt); }); p.legs.forEach((m, i) => { m.rotation.x = ease(m.rotation.x, leg[i], 20, dt); });
    p.blink -= dt; if (p.blink < 0) p.blink = 2 + Math.random() * 3.5; const shut = p.blink < 0.12 && !still, scared = (air && a.vy < -5) || a.held || a.shot || a.state === "flung" || a.state === "loaded" || asleep || g.fell === a, cross = a.pushing || a.carry !== null || a.oof > 0;
    p.eye.scale.set(scared ? 1.15 : 1, shut ? 0.12 : scared ? 1.25 : 1, 1); p.pupil.visible = !shut; p.pupil.position.x = ease(p.pupil.position.x, Math.max(-0.07, Math.min(0.07, a.vx * 0.02)), 10, dt); p.pupil.position.y = ease(p.pupil.position.y, air ? Math.sign(a.vy) * 0.07 : 0, 10, dt); p.brow.visible = cross && !scared; p.oh.visible = scared; p.smile.visible = !scared; p.smile.rotation.z = cross ? Math.PI : 0; p.smile.position.y = cross ? -0.2 : -0.27;
  }
  function paint(g, dt, events = []) {
    if (built !== g.built) build(g); clock += dt;
    // Who is there
    const shown = new Set(); for (const a of g.actors) { let p = actors.get(a.id); const who = g.person(a.id); if (!p) { p = astronaut(a.color, who?.name); actors.set(a.id, p); } shown.add(a.id); const inside = a.state === "inside" || a.state === "gone"; p.root.visible = !inside; pose(p, a, g, dt);
      if (a.state === "loaded") { const c = g.cannon; p.root.position.set(c.x + Math.cos(c.angle) * 1.15, c.y + 0.95 + Math.sin(c.angle) * 1.15 - 0.55, 0); p.root.rotation.z = c.angle - Math.PI / 2; }
      if (p.label) { p.label.visible = !inside && g.phase !== "lobby"; p.label.position.set(p.root.position.x, a.y + a.h + 0.48 + (a.carry ? 0 : 0), 2); const s = Math.max(0.42, view.h * 0.034); p.label.scale.set(s * p.label.material.map.image.width / 88, s, 1); p.label.material.opacity = g.actors.some(o => o !== a && o.y > a.y + 0.5 && o.y < a.y + a.h + 0.6 && Math.abs(mid(o) - mid(a)) < 0.8) ? 0 : 1; }
      if (g.level.mode === "float") { if (!p.arrow) { const c = new Clay(95); c.cone(0.2, 0.02, 0.5, a.color, 0, 0, 0); p.arrow = put(c, scene, clay, false); } p.arrow.visible = !inside; p.arrow.position.set(mid(a) + Math.cos(a.angle) * 1.25, a.y + a.h / 2 + Math.sin(a.angle) * 1.25, 0.5); p.arrow.rotation.z = a.angle - Math.PI / 2; } }
    for (const [id, p] of actors) if (!shown.has(id)) { drop(p); actors.delete(id); }
    for (const t of moving) {
      const o = t.of;
      if (t.kind === "pad") t.m.position.y = ease(t.m.position.y, o.down ? 0.02 : 0.16, 20, dt);
      else if (t.kind === "zone") { const s = ease(t.m.scale.x, o.down ? 1.5 : 1 + Math.sin(clock * 3) * 0.05, 9, dt); t.m.scale.setScalar(s); t.m.rotation.z += dt * (o.down ? 3 : 0.4); }
      else if (t.kind === "mover") t.m.position.set(o.x + o.w / 2, o.y + o.h / 2, -0.4);
      else if (t.kind === "crate") { const word = o.pushers && o.pushers < o.need ? `${o.pushers} / ${o.need}` : String(o.need); t.m.position.set(mid(o), o.y + o.h / 2, -0.1); if (word !== t.now) { t.now = word; const s = sign(word, { color: "#5d2b3d", back: "#e9dcc0", size: 0.78 }); t.text.material.map = s.material.map; t.text.scale.copy(s.scale); t.text.material.needsUpdate = true; } }
      else if (t.kind === "key") { const k = g.key; t.m.visible = !k.used; t.m.position.set(mid(k), k.y + k.h * 0.62 + (k.by || still ? 0 : Math.sin(clock * 2.4) * 0.1), 0.5); t.m.rotation.y = k.by ? 0.3 : Math.sin(clock * 1.4) * 0.6; t.m.rotation.z = -0.3; }
      else if (t.kind === "door") { const open = g.door.open; t.m.position.x = ease(t.m.position.x, open ? 1.75 : 0, 5, dt); t.m.rotation.z = -t.m.position.x * 1.2; t.m.position.z = open ? 0.5 : 0.24; }
      else if (t.kind === "flag") { const on = g.flag >= t.i; t.m.position.y = ease(t.m.position.y, on ? 1.75 : 0.5, 6, dt); t.m.rotation.y = Math.sin(clock * 3 + t.i) * 0.16; }
      else if (t.kind === "cannon") { const c = g.cannon; t.m.rotation.z = c.angle; const back = Math.max(0, c.recoil - 0.4) * 0.7; t.m.position.set(-Math.cos(c.angle) * back, 0.95 - Math.sin(c.angle) * back, 0); t.m.scale.setScalar(1 + back * 0.25); }
      else if (t.kind === "alien") {
        const breath = Math.sin(clock * 1.7) * 0.03, wake = o.mood === "awake", stir = o.mood === "stirring"; t.body.scale.set(1 - breath, 1 + breath + (wake ? 0.08 : 0), 1); t.m.rotation.z = stir && !still ? Math.sin(clock * 34) * 0.025 : 0;
        const prey = g.actors.filter(a => a.state === "free").sort((a, b) => Math.abs(mid(a) - mid(o)) - Math.abs(mid(b) - mid(o)))[0];
        t.stalks.forEach((s, i) => { const open = wake ? 1 : stir && i === 0 ? 0.45 : 0; s.lid.scale.setScalar(ease(s.lid.scale.x, open > 0.9 ? 0.01 : 1, 16, dt)); s.lid.position.y = ease(s.lid.position.y, open * 0.5, 16, dt); s.lid.visible = s.lid.scale.x > 0.1; s.p.rotation.z = Math.sin(clock * (wake ? 5 : 1.2) + i) * 0.08; s.p.position.y = ease(s.p.position.y, (i === 1 ? 2.2 : 1.9) + (wake ? 0.25 : 0) + breath, 9, dt); if (prey) { const d = mid(prey) - mid(o); s.ball.rotation.y = ease(s.ball.rotation.y, wake ? Math.max(-1, Math.min(1, d * 0.2)) : 0, 8, dt); } });
        const f = clock * 0.5 % 1, h = (clock * 0.5 + 0.5) % 1; t.z.visible = t.zz.visible = o.mood === "asleep"; t.z.position.set(1.6 + f * 0.9, 3.4 + f * 1.5, 1); t.z.material.opacity = 1 - f; t.zz.position.set(1.4 + h * 0.9, 3.2 + h * 1.5, 1); t.zz.material.opacity = 1 - h; t.mark.visible = wake; t.ask.visible = stir; t.mark.position.set(0, 4.7, 1); t.ask.position.set(0, 4.5, 1);
      }
    }
    // The line: clay beads that sag between two friends
    let n = 0; for (const l of g.links) { if ([l.a, l.b].some(a => a.state === "inside" || a.state === "gone")) continue; const ax = mid(l.a), ay = l.a.y + l.a.h * 0.42, bx = mid(l.b), by = l.b.y + l.b.h * 0.42, d = Math.hypot(ax - bx, ay - by), sag = Math.min(1.5, Math.sqrt(Math.max(0, l.len * l.len - d * d)) * 0.42), long = Math.max(d, 0.6) + sag * 0.9, parts = Math.min(36, Math.ceil(long / 0.17)), floor = Math.min(l.a.y, l.b.y) + 0.1; for (let i = 0; i <= parts && n < 260; i++) { const t = i / parts, y = ay + (by - ay) * t - Math.sin(t * Math.PI) * sag; M.makeTranslation(ax + (bx - ax) * t, l.a.on && l.b.on ? Math.max(floor, y) : y, 0.55); beads.setMatrixAt(n++, M); } }
    beads.count = n; beads.instanceMatrix.needsUpdate = true;
    for (const e of events) {
      const spray = (count, colors, speed, up = 2) => { for (let i = 0; i < count && bits.length < 160; i++) { const a = Math.random() * 6.3, s = speed * (0.4 + Math.random()); bits.push({ x: e.x ?? view.x, y: e.y ?? view.y, z: 0.6, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7 + up, vz: (Math.random() - 0.3) * 2, t: 0.6 + Math.random() * 0.6, r: 0.5 + Math.random(), c: colors[Math.floor(Math.random() * colors.length)] }); } };
      if (e.kind === "land" || e.kind === "crate") spray(e.kind === "crate" ? 14 : 5, [CREAM, WHITE], 1.6, 0.8); else if (e.kind === "cannon") { spray(34, [CREAM, GREY, WHITE], 6, 2); shake = 0.5; } else if (e.kind === "puff") spray(5, [WHITE, CREAM], 2, 0); else if (e.kind === "door" || e.kind === "flag" || e.kind === "key") spray(16, [GOLD, CREAM, RED], 4, 3); else if (e.kind === "caught") { spray(16, ["#8cc152", CREAM], 4, 3); shake = 0.35; } else if (e.kind === "swap") spray(20, [GOLD, TEAL, RED], 5, 3);
      else if (e.kind === "clear") for (let i = 0; i < 110; i++) bits.push({ x: view.x + (Math.random() - 0.5) * view.h * 1.5, y: view.y + view.h * (0.4 + Math.random() * 0.5), z: 2 + Math.random() * 2, vx: 0, vy: -1 - Math.random() * 2, vz: 0, t: 2.6 + Math.random() * 1.5, r: 0.8 + Math.random(), c: [RED, GOLD, TEAL, CREAM, "#9a6bd1", "#3f7fd6"][i % 6], slow: true });
    }
    let c = 0; for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t -= dt; if (b.t <= 0) { bits.splice(i, 1); continue; } b.vy -= (b.slow ? 2.5 : 13) * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (c < 160) { const s = b.r * Math.min(1, b.t * 3); M.makeScale(s, s, s).setPosition(b.x, b.y, b.z); crumbs.setMatrixAt(c, M); crumbs.setColorAt(c++, C.set(b.c)); } } crumbs.count = c; crumbs.instanceMatrix.needsUpdate = true; crumbs.instanceColor.needsUpdate = true;
    // Where to look
    const to = frameOf(g); whole = Math.max(0, whole - dt); const quick = g.phase === "play" ? 2.6 : 1.8; view.x = ease(view.x, to.x, quick, dt); view.y = ease(view.y, to.y, quick, dt); view.h = ease(view.h, to.h, 1.9, dt);
    shake = Math.max(0, shake - dt); const away = view.h / 2 / Math.tan(12 * Math.PI / 180), sx = still ? 0 : Math.sin(clock * 71) * shake * 0.3, sy = still ? 0 : Math.cos(clock * 57) * shake * 0.3; cam.position.set(view.x + sx, view.y + away * 0.075 + sy, away + 0.6); cam.lookAt(view.x + sx, view.y + sy, 0);
    const half = Math.max(9, view.h); sun.target.position.set(view.x, view.y - 1, 0); sun.position.set(view.x - 9, view.y + 14, 15); rim.target.position.copy(sun.target.position); rim.position.set(view.x + 14, view.y + 6, -6); const s = sun.shadow.camera; if (Math.abs(s.right - half) > 0.4) { s.left = -half; s.right = half; s.top = half * 0.72; s.bottom = -half * 0.72; s.near = 1; s.far = 48; s.updateProjectionMatrix(); }
    if (g.lamp) { const a = g.lamp; torch.position.set(mid(a) + a.face * 0.6, a.y + a.h + 0.5, 2.1); torch.intensity = g.phase === "ready" ? 55 : 30 + (still ? 0 : Math.sin(clock * 9) * 1.2); torch.distance = g.phase === "ready" ? 40 : 13; } else torch.intensity = 0;
    gl.render(scene, cam);
  }
  return {
    paint, gl, scene, cam, view: () => view, look: v => { view = { ...view, ...v }; },
    size(w, h, sharp = 1) { gl.setPixelRatio(1); gl.setSize(Math.round(w * sharp), Math.round(h * sharp), false); cam.aspect = w / h; cam.updateProjectionMatrix(); const fine = sharp > 0.9 ? 2048 : 1024; if (sun.shadow.mapSize.x !== fine) { sun.shadow.mapSize.set(fine, fine); sun.shadow.map?.dispose(); sun.shadow.map = null; } },
    /** Where somebody is in the picture, 0 to 1. */ at(x, y) { const p = new Vector3(x, y, 0).project(cam); return [(p.x + 1) / 2, (1 - p.y) / 2]; },
    info: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles }),
    close() { for (const t of words.values()) t.dispose(); gl.dispose(); },
  };
}
export { lighter };
