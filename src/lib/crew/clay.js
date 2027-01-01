import { BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CylinderGeometry, Euler, Matrix4, Quaternion, RepeatWrapping, SphereGeometry, TorusGeometry, Vector3, Color } from "three";

// Everything in Clay Crew is one kind of clay: lumpy shapes, made here, whose colour is in their corners. Shapes that move
// together become one, so a whole room is a handful of things to draw, also for the old laptop behind the TV.

const hash = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
const soft = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
/** Smooth noise from -1 to 1. `wrap`: after how many steps x and y repeat. */
function noise(x, y, z, wrap = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = soft(x - i), b = soft(y - j), c = soft(z - k), w = n => wrap ? ((n % wrap) + wrap) % wrap : n;
  const q = (u, v, t) => hash(w(i + u), w(j + v), k + t);
  return 2 * mix(mix(mix(q(0, 0, 0), q(1, 0, 0), a), mix(q(0, 1, 0), q(1, 1, 0), a), b), mix(mix(q(0, 0, 1), q(1, 0, 1), a), mix(q(0, 1, 1), q(1, 1, 1), a), b), c) - 1;
}
/** Repeatable chance. */
export const chance = seed => { let n = 0; return () => hash(seed * 1.37, ++n * 0.731, 4.2); };

/** Thumb prints, dents and pores: how light falls on clay. One picture that repeats every `TILE` units. */
const TILE = 5;
export function clayLight(size = 512) {
  const h = new Float32Array(size * size), prints = Array.from({ length: 5 }, (_, i) => ({ x: hash(i, 1, 0) * size, y: hash(i, 2, 0) * size, r: size * (0.035 + hash(i, 3, 0) * 0.03), a: hash(i, 4, 0) * 6, s: 0.55 + hash(i, 5, 0) * 0.3 }));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size; let n = noise(u * 9, v * 9, 3, 9) * 1.5 + noise(u * 23, v * 23, 7, 23) * 0.55 + noise(u * 90, v * 90, 1, 90) * 0.13;
    for (const p of prints) {
      let dx = Math.abs(x - p.x), dy = Math.abs(y - p.y); if (dx > size / 2) dx = size - dx; if (dy > size / 2) dy = size - dy;
      const d = Math.hypot(dx * Math.cos(p.a) + dy * Math.sin(p.a), (dy * Math.cos(p.a) - dx * Math.sin(p.a)) * p.s) / p.r; if (d < 1) { const edge = soft(Math.min(1, (1 - d) * 3)); n += edge * (Math.sin(d * 21 + n) * 0.1 - 0.4); }
    }
    h[y * size + x] = n;
  }
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size }), ctx = canvas.getContext("2d"), img = ctx.createImageData(size, size), at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * 1.5, dy = (at(x, y + 1) - at(x, y - 1)) * -1.5, l = Math.hypot(dx, dy, 1), o = (y * size + x) * 4;
    img.data[o] = (dx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); const t = new CanvasTexture(canvas); t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 2; return t;
}

const v = new Vector3(), n = new Vector3(), tint = new Color(), white = new Color("#ffffff");
/** Collects lumps of clay and makes one shape of them. */
export class Clay {
  constructor(seed = 1) { this.seed = seed; this.parts = []; }
  /** `lump`: how uneven, in units; `freq`: how close the lumps are. */
  add(geometry, color, { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1], lump = 0.02, freq = 1.6 } = {}) {
    const g = geometry.index ? geometry : geometry.clone(), pos = g.attributes.position, nor = g.attributes.normal, count = pos.count, P = new Float32Array(count * 3), C = new Float32Array(count * 3), seed = this.seed + this.parts.length * 7.7;
    const m = new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...scale)); tint.set(color);
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m); n.fromBufferAttribute(nor, i).transformDirection(m);
      const d = noise(v.x * freq + seed, v.y * freq, v.z * freq) * lump, shade = 1 + noise(v.x * 0.8 + 5, v.y * 0.8 + seed, v.z * 0.8) * 0.085;
      P[i * 3] = v.x + n.x * d; P[i * 3 + 1] = v.y + n.y * d; P[i * 3 + 2] = v.z + n.z * d; C[i * 3] = tint.r * shade; C[i * 3 + 1] = tint.g * shade; C[i * 3 + 2] = tint.b * shade;
    }
    this.parts.push({ P, C, index: Array.from(g.index.array), same: g.userData.same ?? seams(P, count) }); geometry.dispose(); return this;
  }
  ball(r, color, x, y, z, o = {}) { const k = o.fine ? 2 : 1; return this.add(new SphereGeometry(r, 18 * k, 12 * k), color, { at: [x, y, z], lump: r * 0.05, freq: 1.2 / r, ...o }); }
  ring(r, thick, color, x, y, z, o = {}) { return this.add(new TorusGeometry(r, thick, 8, o.fine ? 48 : 26, o.arc ?? Math.PI * 2), color, { at: [x, y, z], lump: thick * 0.18, freq: 2, ...o }); }
  box(w, h, d, r, color, x, y, z, o = {}) { return this.add(rounded(w, h, d, r, o.every ?? 0.6), color, { at: [x, y, z], lump: 0.045, freq: 0.9, ...o }); }
  roll(a, b, r, color, o = {}) { const A = new Vector3(...a), B = new Vector3(...b), q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), B.clone().sub(A).normalize()), e = new Euler().setFromQuaternion(q); return this.add(new CapsuleGeometry(r, A.distanceTo(B), 4, 12), color, { at: A.add(B).multiplyScalar(0.5).toArray(), turn: [e.x, e.y, e.z], lump: r * 0.12, freq: 2.2, ...o }); }
  cone(r1, r2, h, color, x, y, z, o = {}) { return this.add(new CylinderGeometry(r2, r1, h, 14, 3), color, { at: [x, y, z], lump: r1 * 0.06, freq: 2, ...o }); }
  done() {
    let count = 0, size = 0; for (const p of this.parts) { count += p.P.length / 3; size += p.index.length; }
    const P = new Float32Array(count * 3), C = new Float32Array(count * 3), I = new Uint32Array(size), N = new Float32Array(count * 3), UV = new Float32Array(count * 2); let a = 0, b = 0;
    for (const p of this.parts) {
      P.set(p.P, a * 3); C.set(p.C, a * 3); const near = new Float32Array(p.P.length);
      for (let i = 0; i < p.index.length; i += 3) { const [x, y, z] = [p.index[i] * 3, p.index[i + 1] * 3, p.index[i + 2] * 3], q = p.P, ax = q[y] - q[x], ay = q[y + 1] - q[x + 1], az = q[y + 2] - q[x + 2], bx = q[z] - q[x], by = q[z + 1] - q[x + 1], bz = q[z + 2] - q[x + 2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; for (const k of [x, y, z]) { const s = p.same[k / 3] * 3; near[s] += nx; near[s + 1] += ny; near[s + 2] += nz; } I[b + i] = p.index[i] + a; I[b + i + 1] = p.index[i + 1] + a; I[b + i + 2] = p.index[i + 2] + a; }
      for (let i = 0; i < p.same.length; i++) { const s = p.same[i] * 3, l = Math.hypot(near[s], near[s + 1], near[s + 2]) || 1, o = (a + i) * 3; N[o] = near[s] / l; N[o + 1] = near[s + 1] / l; N[o + 2] = near[s + 2] / l; }
      a += p.P.length / 3; b += p.index.length;
    }
    // The picture of the light lies flat on the side a place looks to most.
    for (let i = 0; i < count; i++) { const o = i * 3, x = Math.abs(N[o]), y = Math.abs(N[o + 1]), z = Math.abs(N[o + 2]), flat = z >= x * 0.8 && z >= y * 0.8; UV[i * 2] = (flat || y > x ? P[o] : P[o + 2]) / TILE + this.seed * 0.13; UV[i * 2 + 1] = (flat || x >= y ? P[o + 1] : P[o + 2]) / TILE; }
    const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(P, 3)); g.setAttribute("normal", new BufferAttribute(N, 3)); g.setAttribute("color", new BufferAttribute(C, 3)); g.setAttribute("uv", new BufferAttribute(UV, 2)); g.setIndex(new BufferAttribute(I, 1)); g.computeBoundingSphere(); return g;
  }
}
/** Places that lie on each other are one, so the clay has no cut where a shape closes. */
function seams(P, count) { const at = new Map(), same = new Uint32Array(count); for (let i = 0; i < count; i++) { const key = `${Math.round(P[i * 3] * 400)},${Math.round(P[i * 3 + 1] * 400)},${Math.round(P[i * 3 + 2] * 400)}`, was = at.get(key); if (was === undefined) at.set(key, i); same[i] = was ?? i; } return same; }

/** A block with round edges, and enough corners on its sides to be lumpy. */
function rounded(w, h, d, r, every) {
  r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  const cuts = long => { const inner = long - 2 * r, parts = Math.max(1, Math.round(inner / every)), out = []; for (const t of [0, 0.3, 0.65]) out.push(-long / 2 + r * t); for (let i = 0; i <= parts; i++) out.push(-long / 2 + r + inner * i / parts); for (const t of [0.35, 0.7, 1]) out.push(long / 2 - r + r * t); return out; };
  const X = cuts(w), Y = cuts(h), Z = cuts(d), pos = [], nor = [], index = [], size = [w / 2 - r, h / 2 - r, d / 2 - r];
  const side = (U, V, place, flip) => { const start = pos.length / 3; for (const b of V) for (const a of U) { const p = place(a, b), q = p.map((c, i) => Math.max(-size[i], Math.min(size[i], c))), e = p.map((c, i) => c - q[i]), l = Math.hypot(...e) || 1; pos.push(...q.map((c, i) => c + e[i] / l * r)); nor.push(...e.map(c => c / l)); } for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < U.length - 1; i++) { const a = start + j * U.length + i, b = a + 1, c = a + U.length, f = c + 1; if (flip) index.push(a, c, b, b, c, f); else index.push(a, b, c, b, f, c); } };
  side(X, Y, (a, b) => [a, b, d / 2], false); side(X, Y, (a, b) => [a, b, -d / 2], true); side(X, Z, (a, b) => [a, h / 2, b], true); side(X, Z, (a, b) => [a, -h / 2, b], false); side(Z, Y, (a, b) => [w / 2, b, a], true); side(Z, Y, (a, b) => [-w / 2, b, a], false);
  const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); g.setIndex(index); return g;
}
export const lighter = (color, by) => `#${new Color(color).lerp(white, by).getHexString()}`;
