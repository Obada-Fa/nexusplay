import { INK } from "../../look/grounds.ts";

// The land as a picture: flat earth, a stripe on top of it, and a dark outline around every edge. The outline lies
// inside the land, so the picture ends exactly where the land does. It is painted once, twice as fine as the engine's
// pixels and in tiles; a hole only paints its own edge.

export type Shape =
  | { kind: "disc" | "dot"; x: number; y: number; r: number; fill: string } // a dot has no outline: eyes and the like
  | { kind: "box" | "tri"; x: number; y: number; w: number; h: number; fill: string };

/** Lengths in the engine's units: the outline, how deep the stripe goes, and the line under it. */
export const EDGE = 2.4, STRIPE = 12, UNDER = 1.8;
const FINE = 2, TILE = 640, MARGIN = 1, REACH = 16, TAU = Math.PI * 2;

/** How far each pixel is from the nearest one that `is`: exact up to `reach`, and never more. `flat`: going up counts three times, so that what grows on the ground does not climb the walls. */
export function distances(is: Uint8Array, W: number, H: number, reach: number, flat = false): Float32Array {
  const down = new Uint8Array(W * H).fill(reach), out = new Float32Array(W * H).fill(reach), most = reach * reach, row = new Int32Array(W);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) if (is[i]) down[i] = 0; else if (y && down[i - W] < reach) down[i] = down[i - W] + 1;
  const up = flat ? 3 : 1;
  for (let i = W * (H - 1) - 1; i >= 0; i--) if (down[i + W] + up < down[i]) down[i] = down[i + W] + up;
  for (let y = 0; y < H; y++) {
    const from = y * W; let any = false;
    for (let x = 0; x < W; x++) {
      const d = down[from + x]; if (d >= reach) continue;
      if (!any) { any = true; row.fill(most); }
      const dd = d * d;
      // Between two that are as near only the pixel itself can gain anything.
      if (x && x < W - 1 && down[from + x - 1] <= d && down[from + x + 1] <= d) { if (dd < row[x]) row[x] = dd; continue; }
      for (let k = Math.max(0, x - reach), r = Math.min(W - 1, x + reach); k <= r; k++) { const v = (k - x) * (k - x) + dd; if (v < row[k]) row[k] = v; }
    }
    if (any) for (let x = 0; x < W; x++) if (row[x] < most) out[from + x] = Math.sqrt(row[x]);
  }
  return out;
}
/** Takes the steps out of a slope, only between these two values. */
function smooth(f: Float32Array, W: number, H: number, least: number, most: number) {
  const at: number[] = [];
  for (let y = 1; y < H - 1; y++) for (let i = y * W + 1, end = i + W - 2; i < end; i++) if (f[i] > least && f[i] < most) at.push(i);
  const next = new Float32Array(at.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < at.length; k++) { const i = at[k]; next[k] = (f[i - W - 1] + f[i - W] + f[i - W + 1] + f[i - 1] + f[i] + f[i + 1] + f[i + W - 1] + f[i + W] + f[i + W + 1]) / 9; }
    for (let k = 0; k < at.length; k++) f[at[k]] = next[k];
  }
}
const parts = (css: string) => css[0] === "#" ? [1, 3, 5].map(i => parseInt(css.slice(i, i + 2), 16)) : css.match(/\d+/g)!.map(Number);

export class Land {
  private tiles: { x: number; y: number; c: HTMLCanvasElement; g: CanvasRenderingContext2D }[] = [];

  constructor(mask: Uint8Array, W: number, H: number, top: string, soil: string) {
    const air = new Uint8Array(W * H), face = new Uint8Array(W * H);
    for (let i = 0; i < air.length; i++) { air[i] = mask[i] ^ 1; if (mask[i] && i >= W && !mask[i - W]) face[i] = 1; }
    // From the edge: more than 0 inside the land. From the ground you can stand on: the depth of the stripe.
    const edge = distances(air, W, H, 6), out = distances(mask, W, H, 4), depth = distances(face, W, H, REACH, true);
    for (let i = 0; i < edge.length; i++) edge[i] = mask[i] ? edge[i] - 0.5 : 0.5 - out[i];
    smooth(edge, W, H, -3, 5); smooth(depth, W, H, STRIPE - 4, REACH);

    const [ink, grass, earth] = [INK, top, soil].map(parts), pack = (r: number, g: number, b: number, a: number) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0, plain = pack(earth[0], earth[1], earth[2], 255);
    const part = (v: number) => v <= 0 ? 0 : v >= 1 ? 1 : v;
    for (let ty = 0; ty < H; ty += TILE) for (let tx = 0; tx < W; tx += TILE) {
      const c = document.createElement("canvas"), n = c.width = c.height = (TILE + 2 * MARGIN) * FINE, g = c.getContext("2d")!;
      const img = g.createImageData(n, n), px = new Uint32Array(img.data.buffer);
      // By squares between four of the engine's pixels: most of them are all sky or all earth.
      for (let sy = -1; sy <= n / FINE; sy++) for (let sx = -1; sx <= n / FINE; sx++) {
        const wx = tx - MARGIN + sx, wy = ty - MARGIN + sy, x = wx < 0 ? 0 : wx > W - 2 ? W - 2 : wx, y = wy < 0 ? 0 : wy > H - 2 ? H - 2 : wy, i = y * W + x, near = edge[i];
        if (near < -2) continue;
        const all = near > EDGE + 2 && depth[i] > STRIPE + UNDER + 1.5;
        for (let v = 0; v < FINE; v++) for (let h = 0; h < FINE; h++) {
          // The middle of a pixel of the engine lies half a pixel in.
          const qx = sx * FINE + h + FINE / 2, qy = sy * FINE + v + FINE / 2; if (qx < 0 || qy < 0 || qx >= n || qy >= n) continue;
          if (all) { px[qy * n + qx] = plain; continue; }
          const fx = wx < 0 ? 0 : wx > W - 2 ? 1 : (h + 0.5) / FINE, fy = wy < 0 ? 0 : wy > H - 2 ? 1 : (v + 0.5) / FINE;
          const e = (edge[i] * (1 - fx) + edge[i + 1] * fx) * (1 - fy) + (edge[i + W] * (1 - fx) + edge[i + W + 1] * fx) * fy, a = part(e * FINE + 0.5); if (!a) continue;
          const d = (depth[i] * (1 - fx) + depth[i + 1] * fx) * (1 - fy) + (depth[i + W] * (1 - fx) + depth[i + W + 1] * fx) * fy;
          const inside = part((e - EDGE) * FINE + 0.5), stripe = inside * part((STRIPE - d) * FINE + 0.5), below = inside * part((d - STRIPE - UNDER) * FINE + 0.5), line = 1 - stripe - below;
          px[qy * n + qx] = pack(ink[0] * line + grass[0] * stripe + earth[0] * below, ink[1] * line + grass[1] * stripe + earth[1] * below, ink[2] * line + grass[2] * stripe + earth[2] * below, a * 255);
        }
      }
      g.putImageData(img, 0, 0);
      g.setTransform(FINE, 0, 0, FINE, (MARGIN - tx) * FINE, (MARGIN - ty) * FINE);
      this.tiles.push({ x: tx, y: ty, c, g });
    }
  }

  private touching(x0: number, y0: number, x1: number, y1: number) { return this.tiles.filter(t => x1 > t.x - MARGIN && x0 < t.x + TILE + MARGIN && y1 > t.y - MARGIN && y0 < t.y + TILE + MARGIN); }

  /** Something that stands on the land: its shapes together have one outline. */
  thing(group: Shape[]) {
    const reach = 120, [first] = group;
    for (const { g } of this.touching(first.x - reach, first.y - reach, first.x + reach, first.y + reach)) for (const pass of [0, 1]) for (const s of group) {
      if (s.kind === "dot" && !pass) continue;
      const by = pass && s.kind !== "dot" ? EDGE : 0;
      g.fillStyle = pass ? s.fill : INK; g.beginPath();
      if ("r" in s) g.arc(s.x, s.y, Math.max(0.5, s.r - by), 0, TAU);
      else if (s.kind === "box") g.rect(s.x + by, s.y + by, Math.max(0.5, s.w - 2 * by), s.h - 2 * by);
      else { const k = by * 1.1; g.moveTo(s.x - s.w / 2 + k * 1.3, s.y - k); g.lineTo(s.x + s.w / 2 - k * 1.3, s.y - k); g.lineTo(s.x, s.y - s.h + k * 3.4); g.closePath(); }
      g.fill();
    }
  }
  /** A round hole: what is left around it gets the outline. */
  hole(x: number, y: number, r: number) {
    const far = r + EDGE;
    for (const { g } of this.touching(x - far, y - far, x + far, y + far)) {
      g.globalCompositeOperation = "source-atop"; g.fillStyle = INK; g.beginPath(); g.arc(x, y, far, 0, TAU); g.fill();
      g.globalCompositeOperation = "destination-out"; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.globalCompositeOperation = "source-over";
    }
  }
  /** Draws what lies between these edges, in the engine's units. */
  draw(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
    for (const t of this.touching(x0, y0, x1, y1)) ctx.drawImage(t.c, t.x - MARGIN, t.y - MARGIN, TILE + 2 * MARGIN, TILE + 2 * MARGIN);
  }
}
