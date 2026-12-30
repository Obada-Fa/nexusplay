// Shapes made in code. Every vertex carries its own share of shade ("ao"): that is the painted-in light, free at run time.
import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from "three";

export class Shape {
  p = []; n = []; uv = []; ao = []; i = [];
  #m = null;
  /** Everything added after this is moved by the matrix. */
  move(matrix) { this.#m = matrix; return this; }
  vertex(x, y, z, nx, ny, nz, u, v, ao) {
    const a = new Vector3(x, y, z), b = new Vector3(nx, ny, nz).normalize();
    if (this.#m) { a.applyMatrix4(this.#m); b.transformDirection(this.#m); }
    this.p.push(a.x, a.y, a.z); this.n.push(b.x, b.y, b.z); this.uv.push(u, v); this.ao.push(ao);
    return this.p.length / 3 - 1;
  }
  /** The corner order is chosen so the front looks along the normals. */
  tri(a, b, c) {
    const P = i => new Vector3(...this.p.slice(i * 3, i * 3 + 3)), N = new Vector3(...this.n.slice(a * 3, a * 3 + 3)).add(new Vector3(...this.n.slice(c * 3, c * 3 + 3))), o = P(a);
    const face = P(b).sub(o).cross(P(c).sub(o));
    if (face.lengthSq() < 1e-14) return;
    if (face.dot(N) >= 0) this.i.push(a, b, c); else this.i.push(a, c, b);
  }
  /** One flat corner-to-corner face that looks up. */
  facet(...corners) {
    const at = corners.map(c => { const v = new Vector3(...c); return this.#m ? v.applyMatrix4(this.#m) : v; }), n = at[1].clone().sub(at[0]).cross(at[2].clone().sub(at[0])).normalize();
    if (n.y < 0) n.negate();
    const keep = this.#m; this.#m = null; this.tri(...at.map(v => this.vertex(v.x, v.y, v.z, n.x, n.y, n.z, 0, 0, .9))); this.#m = keep;
  }
  grid(rows, cols, make) {
    const id = [];
    for (let a = 0; a < rows; a++) for (let b = 0; b < cols; b++) id.push(make(a, b));
    for (let a = 0; a + 1 < rows; a++) for (let b = 0; b + 1 < cols; b++) {
      const q = a * cols + b;
      this.tri(id[q], id[q + 1], id[q + cols + 1]); this.tri(id[q], id[q + cols + 1], id[q + cols]);
    }
    return this;
  }
  /**
   * Turns or pulls profiles along a path. path(b) gives {x, z, nx, nz, u} for 0..1.
   * Every profile is a smooth strip of points [out, up, shade = 1, v]; between profiles the edge stays sharp. List points from the inside to the outside.
   */
  sweep(path, steps, ...profiles) {
    for (const line of profiles) {
      const tangent = line.map((_, k) => { const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)]; return [b[0] - a[0], b[1] - a[1]]; });
      this.grid(line.length, steps + 1, (k, s) => {
        const at = path(s / steps), [out, up, ao = 1, v = k / Math.max(1, line.length - 1)] = line[k], [dr, dy] = tangent[k];
        return this.vertex(at.x + at.nx * out, up, at.z + at.nz * out, at.nx * -dy, dr, at.nz * -dy, at.u, v, ao);
      });
    }
    return this;
  }
  lathe(steps, ...profiles) { return this.sweep(circle, steps, ...profiles); }
  box(w, h, d, ao = () => 1) {
    for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) this.grid(2, 2, (a, b) => {
      const q = [0, 0, 0], n = [0, 0, 0]; q[ax] = s / 2; n[ax] = s; q[(ax + 1) % 3] = a - .5; q[(ax + 2) % 3] = b - .5;
      return this.vertex(q[0] * w, q[1] * h, q[2] * d, ...n, a, b, ao(q[1] * h));
    });
    return this;
  }
  ball(r, steps = 24) {
    const line = Array.from({ length: steps / 2 + 1 }, (_, k) => { const a = Math.PI * k / (steps / 2); return [Math.sin(a) * r, Math.cos(a) * r]; });
    return this.lathe(steps, line);
  }
  geometry() {
    const g = new BufferGeometry(), set = (name, list, size) => g.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
    set("position", this.p, 3); set("normal", this.n, 3); set("uv", this.uv, 2); set("ao", this.ao, 1);
    g.setIndex(this.i.length && this.p.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(this.i), 1) : new BufferAttribute(new Uint16Array(this.i), 1));
    return g;
  }
}
export function circle(t) { const a = t * Math.PI * 2; return { x: 0, z: 0, nx: Math.cos(a), nz: Math.sin(a), u: t }; }
/** A rectangle with round corners, half sizes w and d around (cx, cz); profiles start at its edge. */
export function rounded(cx, cz, w, d, r) {
  const parts = [], arc = Math.PI / 2 * r, W = 2 * (w - r), D = 2 * (d - r), all = 2 * W + 2 * D + 4 * arc;
  const corner = (x, z, from) => k => { const a = from + k * Math.PI / 2, nx = Math.cos(a), nz = Math.sin(a); return { x: x + nx * r, z: z + nz * r, nx, nz }; };
  const side = (x, z, dx, dz, nx, nz) => k => ({ x: x + dx * k, z: z + dz * k, nx, nz });
  parts.push([D, side(cx + w, cz - d + r, 0, D, 1, 0)], [arc, corner(cx + w - r, cz + d - r, 0)], [W, side(cx + w - r, cz + d, -W, 0, 0, 1)], [arc, corner(cx - w + r, cz + d - r, Math.PI / 2)],
    [D, side(cx - w, cz + d - r, 0, -D, -1, 0)], [arc, corner(cx - w + r, cz - d + r, Math.PI)], [W, side(cx - w + r, cz - d, W, 0, 0, -1)], [arc, corner(cx + w - r, cz - d + r, Math.PI * 1.5)]);
  return t => { let at = t * all; for (const [length, f] of parts) { if (at <= length + 1e-9) return { ...f(Math.min(1, at / length)), u: t * all }; at -= length; } return { ...parts[7][1](1), u: all }; };
}
export const place = (x, y, z, ry = 0, rx = 0, rz = 0) => new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationY(ry)).multiply(new Matrix4().makeRotationX(rx)).multiply(new Matrix4().makeRotationZ(rz));
