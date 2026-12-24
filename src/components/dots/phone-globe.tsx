"use client";

import { useEffect, useRef, type RefObject } from "react";
import { BASE_REACH, readMap, type DotsStatus } from "@/lib/dots/engine";
import { BURNT, FIGURES, FREE, GOLD_DOT, INK, mix, pale, SEA_FILL } from "@/lib/dots/figures";
import { GOLD, STEP_RAD, World } from "@/lib/dots/world";

let world: World | null = null, gold: number[] = [];
const KINDS = [FIGURES.base, FIGURES.city, FIGURES.mine];
export type Want = "mine" | "other" | "any";

/** The Earth in your hand: drag to turn it, two fingers to zoom, tap to point at a dot. Draws only when something changed. */
export function PhoneGlobe({ status, want, onTap }: { status: RefObject<DotsStatus | null>; want: Want; onTap: (land: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), tap = useRef(onTap), wish = useRef(want);
  useEffect(() => { tap.current = onTap; wish.current = want; }, [onTap, want]);
  useEffect(() => {
    const c = ref.current, x = c?.getContext("2d"); if (!c || !x) return;
    if (!world) { const w = world = new World(); gold = GOLD.map(([lon, lat]) => w.nearestLand(lon, lat)); }
    const w = world, sx = new Float32Array(w.land.length), sy = new Float32Array(w.land.length), sz = new Float32Array(w.land.length);
    let lon = 0.2, lat = 0.4, zoom = 1, raf = 0, dirty = true, seen: DotsStatus | null = null, text = "", owner = new Int8Array(w.land.length).fill(-1), houses: number[][] = [], phase = "", me = -2, ring = { land: -1, t: 0 };
    const fingers = new Map<number, { x: number; y: number }>(); let moved = 0, down = 0, multi = false;
    const R = () => Math.min(c.clientWidth, c.clientHeight) * 0.47 * zoom;
    const face = (land: number) => { const p = w.vec(w.land[land]); lon = Math.atan2(p[0], p[2]); lat = Math.asin(p[1]); };

    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr); if (!W || !H) return; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const r = R() * dpr, cx = W / 2, cy = H / 2, a = Math.cos(lon), b = Math.sin(lon), d = Math.cos(lat), e = Math.sin(lat), st = seen;
      const spot = (dot: number) => { const p = w.pos, k = dot * 3, X = a * p[k] - b * p[k + 2], z = b * p[k] + a * p[k + 2]; return [cx + X * r, cy - (d * p[k + 1] - e * z) * r, e * p[k + 1] + d * z] as const; };
      x.clearRect(0, 0, W, H); x.beginPath(); x.arc(cx, cy, r * 1.03, 0, 7); x.fillStyle = SEA_FILL; x.fill(); x.strokeStyle = INK; x.lineWidth = 3 * dpr; x.stroke();
      const paths = new Map<string, Path2D>(), size = r * STEP_RAD * 0.43;
      for (let l = 0; l < w.land.length; l++) {
        const [X, Y, z] = spot(w.land[l]); sx[l] = X; sy[l] = Y; sz[l] = z; if (z < 0.05 || X < -20 || Y < -20 || X > W + 20 || Y > H + 20) continue;
        const o = owner[l], n = o >= 0 ? st?.nations[o] : null, tint = o === -2 ? BURNT : !n ? FREE : w.ways[l].some(k => owner[k] !== o) || (w.shore[l].length && pale(n.color)) ? mix(n.color, INK, 0.38) : n.color;
        let p = paths.get(tint); if (!p) paths.set(tint, p = new Path2D()); const q = size * (0.5 + 0.5 * Math.sqrt(z)); p.moveTo(X + q, Y); p.arc(X, Y, q, 0, 7);
      }
      for (const [tint, p] of paths) { x.fillStyle = tint; x.fill(p); }
      const figure = (dot: number, dots: typeof FIGURES.base, color: string, scale: number) => { const [X, Y, z] = spot(dot); if (z < 0.1) return; const u = Math.max(1.5 * dpr, r * 0.0075) * scale; for (const edge of [true, false]) for (const [i, j, k, paint] of dots) { x.fillStyle = edge ? INK : paint || color; x.beginPath(); x.arc(X + i * u, Y - j * u, (k + (edge ? 0.8 : 0)) * u / 2, 0, 7); x.fill(); } };
      for (const g of gold) if (!houses.some(h => h[0] === g) && owner[g] !== -2) figure(w.land[g], FIGURES.gold, GOLD_DOT, 0.9);
      if (st?.phase === "pick") st.nations.forEach((n, i) => figure(w.land[n.start], FIGURES.soldier[0], n.color, i === st.me ? 2 : 1.3));
      // How far each base holds the land.
      for (const [at, kind, o] of houses) if (kind === 0 && st?.nations[o]) { const [X, Y, z] = spot(w.land[at]); if (z < 0.2) continue; x.beginPath(); x.arc(X, Y, r * STEP_RAD * BASE_REACH, 0, 7); x.setLineDash([6 * dpr, 5 * dpr]); x.strokeStyle = mix(st.nations[o].color, INK, 0.5); x.lineWidth = 2 * dpr; x.stroke(); x.setLineDash([]); }
      for (const [at, kind, o] of houses) if (st?.nations[o]) figure(w.land[at], KINDS[kind], st.nations[o].color, 1);
      for (const [dot, o] of st?.moving ?? []) if (st?.nations[o]) figure(dot, w.landOf[dot] < 0 ? FIGURES.ship : FIGURES.soldier[0], st.nations[o].color, 1);
      if (ring.land >= 0) { const k = (performance.now() - ring.t) / 500; if (k < 1) { const [X, Y] = spot(w.land[ring.land]); x.beginPath(); x.arc(X, Y, (10 + 22 * k) * dpr, 0, 7); x.strokeStyle = INK; x.lineWidth = 4 * dpr * (1 - k) + 1; x.stroke(); dirty = true; } else ring.land = -1; }
    };
    /** Takes over what the TV sent last. */
    const read = () => {
      const s = status.current;
      if (s && s !== seen) {
        seen = s; dirty = true;
        if (s.map !== undefined && s.map !== text) { text = s.map; owner = readMap(text, w.land.length); } if (s.houses) houses = s.houses;
        // Turn to your own place when it starts, and when you get a land.
        if ((s.phase !== phase || s.me !== me) && s.nations[s.me]) { face(s.nations[s.me].start); zoom = s.phase === "playing" ? 2.6 : 1.15; } phase = s.phase; me = s.me;
      }
    };
    const frame = () => { raf = requestAnimationFrame(frame); read(); if (dirty) { dirty = false; draw(); } };
    frame();

    const at = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const start = (e: PointerEvent) => { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } if (!fingers.size) { moved = 0; multi = false; down = performance.now(); } else multi = true; fingers.set(e.pointerId, at(e)); };
    const move = (e: PointerEvent) => {
      const old = fingers.get(e.pointerId); if (!old) return; const now = at(e), others = [...fingers].filter(([id]) => id !== e.pointerId).map(([, p]) => p), share = 1 / fingers.size;
      if (others[0]) { const was = Math.hypot(old.x - others[0].x, old.y - others[0].y), is = Math.hypot(now.x - others[0].x, now.y - others[0].y); zoom = Math.max(0.9, Math.min(7, zoom * is / Math.max(20, was))); }
      moved += Math.hypot(now.x - old.x, now.y - old.y); fingers.set(e.pointerId, now); if (moved < 9 && !multi) return;
      lon -= (now.x - old.x) / R() * share / Math.max(0.35, Math.cos(lat)); lat = Math.max(-1.35, Math.min(1.35, lat + (now.y - old.y) / R() * share)); dirty = true;
    };
    const end = (e: PointerEvent) => {
      const p = fingers.get(e.pointerId); if (!p) return; fingers.delete(e.pointerId); if (e.type !== "pointerup" || multi || moved >= 9 || performance.now() - down > 700) return;
      const dpr = c.width / c.clientWidth, X = p.x * dpr, Y = p.y * dpr; read(); draw(); const mine = seen?.me ?? -1;
      // A finger is bigger than a dot: take the nearest one that makes sense for this order.
      let best = -1, near = 34 * dpr, any = -1, anyNear = Math.max(34 * dpr, R() * dpr * STEP_RAD * 1.5);
      for (let l = 0; l < w.land.length; l++) if (sz[l] > 0.08) { const k = Math.hypot(sx[l] - X, sy[l] - Y); if (k < anyNear) { anyNear = k; any = l; } if (k < near && (wish.current === "any" || (owner[l] === mine) === (wish.current === "mine"))) { near = k; best = l; } }
      const land = best >= 0 ? best : any; if (land < 0) return; ring = { land, t: performance.now() }; dirty = true; tap.current(land);
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom = Math.max(0.9, Math.min(7, zoom * Math.exp(-e.deltaY * 0.0012))); dirty = true; };
    const size = new ResizeObserver(() => { dirty = true; }); size.observe(c);
    c.addEventListener("pointerdown", start); c.addEventListener("pointermove", move); c.addEventListener("pointerup", end); c.addEventListener("pointercancel", end); c.addEventListener("wheel", wheel, { passive: false });
    return () => { cancelAnimationFrame(raf); size.disconnect(); c.removeEventListener("pointerdown", start); c.removeEventListener("pointermove", move); c.removeEventListener("pointerup", end); c.removeEventListener("pointercancel", end); c.removeEventListener("wheel", wheel); };
  }, [status]);
  return <canvas ref={ref} aria-label="Map of the Earth. Drag to turn it, tap to give an order." />;
}
