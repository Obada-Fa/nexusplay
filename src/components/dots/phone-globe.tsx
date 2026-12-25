"use client";

import { useEffect, useRef, type RefObject } from "react";
import { readMap, type DotsStatus } from "@/lib/dots/engine";
import { BORDER, INK, mix, pale, RES_COLOR, RES_DOTS, SEA_FILL, TONES } from "@/lib/dots/figures";
import { drawModel, shape, type ModelName } from "@/lib/dots/models";
import { STEP_RAD, World } from "@/lib/dots/world";

let world: World | null = null;
/** The Earth every phone works with; made once, when it is first needed. */
export const phoneWorld = () => world ??= new World();
const KINDS: ModelName[] = ["hq", "refinery", "barracks", "tower", "factory"];
const sprites = new Map<string, HTMLCanvasElement>();
/** A dot model as a ready picture: drawing it dot by dot every time would be slow on a phone. */
function sprite(name: ModelName, color: string, u: number, yaw: number, grow: number) {
  const step = Math.max(1, Math.round(u * 4)) / 4, key = `${name}${color}${step}${yaw}${grow}`; let c = sprites.get(key); if (c) return c;
  const s = shape(name, "s", yaw); c = document.createElement("canvas"); c.width = Math.ceil((s.wide + 2) * step); c.height = Math.ceil((s.high + 2.4) * step);
  drawModel(c.getContext("2d")!, s, c.width / 2, c.height - step * 1.5, step, color, grow, 0.55); if (sprites.size > 300) sprites.clear(); sprites.set(key, c); return c;
}

/** The Earth in your hand: drag to turn it, two fingers to zoom, tap to point at a land. Draws only when something changed. */
export function PhoneGlobe({ status, chosen, onTap }: { status: RefObject<DotsStatus | null>; /** The country whose army is picked, or -1. */ chosen: number; onTap: (land: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), tap = useRef(onTap), pick = useRef(chosen);
  useEffect(() => { tap.current = onTap; pick.current = chosen; }, [onTap, chosen]);
  useEffect(() => {
    const c = ref.current, x = c?.getContext("2d"); if (!c || !x) return;
    const w = phoneWorld(), sx = new Float32Array(w.land.length), sy = new Float32Array(w.land.length), sz = new Float32Array(w.land.length), holder = new Int8Array(w.countries.length).fill(-1), roots = w.countries.map(k => Math.sqrt(k.dots.length));
    let lon = 0.2, lat = 0.4, zoom = 1, raf = 0, dirty = true, seen: DotsStatus | null = null, text = "", owner = new Int8Array(w.land.length).fill(-1), houses: number[][] = [], phase = "", me = -2, ring = { land: -1, t: 0 }, was = -1;
    const fingers = new Map<number, { x: number; y: number }>(); let moved = 0, down = 0, multi = false;
    const R = () => Math.min(c.clientWidth, c.clientHeight) * 0.47 * zoom;
    const face = (land: number) => { const p = w.vec(w.land[land]); lon = Math.atan2(p[0], p[2]); lat = Math.asin(p[1]); };

    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr); if (!W || !H) return; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const r = R() * dpr, cx = W / 2, cy = H / 2, a = Math.cos(lon), b = Math.sin(lon), d = Math.cos(lat), e = Math.sin(lat), st = seen, sp = r * STEP_RAD;
      const at = (p: ArrayLike<number>, k: number) => { const X = a * p[k] - b * p[k + 2], z = b * p[k] + a * p[k + 2]; return [cx + X * r, cy - (d * p[k + 1] - e * z) * r, e * p[k + 1] + d * z] as const; }, spot = (dot: number) => at(w.pos, dot * 3);
      x.clearRect(0, 0, W, H); x.beginPath(); x.arc(cx, cy, r * 1.03, 0, 7); x.fillStyle = SEA_FILL; x.fill(); x.strokeStyle = INK; x.lineWidth = 3 * dpr; x.stroke();
      const paths = new Map<string, Path2D>(), size = sp * 0.43, add = (tint: string, X: number, Y: number, q: number) => { let p = paths.get(tint); if (!p) paths.set(tint, p = new Path2D()); p.moveTo(X + q, Y); p.arc(X, Y, q, 0, 7); };
      for (let l = 0; l < w.land.length; l++) {
        const [X, Y, z] = spot(w.land[l]); sx[l] = X; sy[l] = Y; sz[l] = z; if (z < 0.05 || X < -20 || Y < -20 || X > W + 20 || Y > H + 20) continue;
        const o = owner[l], n = o >= 0 ? st?.nations[o] : null, tint = !n ? TONES[w.countries[w.country[l]].tone] : w.ways[l].some(k => owner[k] !== o) || (w.shore[l].length && pale(n.color)) ? mix(n.color, INK, 0.38) : n.color;
        add(tint, X, Y, size * (0.5 + 0.5 * Math.sqrt(z)));
      }
      for (const [tint, p] of paths) { x.fillStyle = tint; x.fill(p); }
      // Borders: a small dark dot between two lands, bigger where two nations meet.
      const thin = new Path2D(), thick = new Path2D();
      for (let i = 0; i < w.borders.length; i += 2) { const p = w.borders[i], q = w.borders[i + 1]; if (sz[p] < 0.08 || sz[q] < 0.08) continue; const X = (sx[p] + sx[q]) / 2, Y = (sy[p] + sy[q]) / 2; if (X < -9 || Y < -9 || X > W + 9 || Y > H + 9) continue; const war = owner[p] !== owner[q] && owner[p] >= 0 && owner[q] >= 0, k = sp * (war ? 0.2 : 0.14), path = war ? thick : thin; path.moveTo(X + k, Y); path.arc(X, Y, k, 0, 7); }
      x.fillStyle = BORDER; x.fill(thin); x.fillStyle = INK; x.fill(thick);
      const mid = (country: number) => spot(w.land[w.countries[country].mid]), ringAt = (country: number, tint: string, dash: boolean) => { const [X, Y, z] = mid(country); if (z < 0.15) return; x.beginPath(); x.arc(X, Y, Math.max(22 * dpr, Math.min(46 * dpr, sp * roots[country] * 0.5)), 0, 7); x.lineWidth = 4 * dpr; x.strokeStyle = tint; if (dash) x.setLineDash([9 * dpr, 6 * dpr]); x.stroke(); x.setLineDash([]); };
      // Where the building in your hand does the most good, and the army you picked.
      for (const k of st?.good ?? []) ringAt(k, INK, true);
      if (pick.current >= 0) ringAt(pick.current, INK, false);
      // Names, with what the land gives. A name that would be too small to read is left out: zoom in to see it.
      x.textAlign = "center"; x.textBaseline = "top"; x.lineJoin = "round";
      for (let i = 0; i < w.countries.length; i++) {
        const [X, Y, z] = mid(i); if (z < 0.3 || X < 0 || Y < 0 || X > W || Y > H) continue; const px = Math.min(19 * dpr, sp * roots[i] * 0.21 * (0.5 + 0.5 * z)); if (px < 9.5 * dpr) continue;
        const name = w.countries[i].name, lines = name.length > 11 && name.includes(" ") ? [name.slice(0, name.lastIndexOf(" ")), name.slice(name.lastIndexOf(" ") + 1)] : [name], n = holder[i] >= 0 ? st?.nations[holder[i]] : null, top = Y + sp * 1.1;
        x.font = `800 ${px}px system-ui, sans-serif`; x.lineWidth = px * 0.32; x.strokeStyle = n ? mix(n.color, "#ffffff", 0.5) : "#fff4d9";
        lines.forEach((t, k) => { x.strokeText(t, X, top + k * px * 1.05); x.fillStyle = INK; x.fillText(t, X, top + k * px * 1.05); });
        const g = w.countries[i].gives, u = px * 0.5, gy = top + lines.length * px * 1.05 + u * 1.5;
        for (const edge of [true, false]) { x.fillStyle = edge ? (g === 3 ? "#fffaf0" : INK) : RES_COLOR[g]; x.beginPath(); for (const [dx, dy, k] of RES_DOTS[g]) { const q = (k + (edge ? 0.2 : 0)) * u; x.moveTo(X + dx * u + q, gy + dy * u); x.arc(X + dx * u, gy + dy * u, q, 0, 7); } x.fill(); }
      }
      const u = Math.max(1.8 * dpr, sp * 0.3), stamp = (img: HTMLCanvasElement, X: number, Y: number) => x.drawImage(img, Math.round(X - img.width / 2), Math.round(Y - img.height + u * 1.5));
      if (st?.phase === "pick") st.nations.forEach((n, i) => { const [X, Y, z] = mid(n.start); if (z > 0.1) stamp(sprite("hq", n.color, u * (i === st.me ? 1.5 : 1), -0.5, 1), X, Y); });
      for (const [land, kind, o, up] of houses) { const n = st?.nations[o]; if (!n) continue; const [X, Y, z] = spot(w.land[land]); if (z > 0.1) stamp(sprite(KINDS[kind], n.color, u, -0.5, up ? 1 : 0.45), X, Y); }
      // Armies: soldiers and tanks, and how many. An army on its way is drawn where it is between the two lands.
      const place = new Map<number, number>(), badge = (X: number, Y: number, text: string, tint: string) => { const f = Math.max(10 * dpr, u * 2.6); x.font = `900 ${f}px system-ui, sans-serif`; const wide = x.measureText(text).width + f * 0.7; x.beginPath(); x.roundRect(X - wide / 2, Y - f * 0.65, wide, f * 1.3, f * 0.65); x.fillStyle = tint; x.fill(); x.lineWidth = Math.max(1.5, f * 0.14); x.strokeStyle = INK; x.stroke(); x.fillStyle = INK; x.textBaseline = "middle"; x.fillText(text, X, Y + f * 0.05); x.textBaseline = "top"; };
      for (const [id, o, country, soldiers, tanks, to, t, hot] of st?.armies ?? []) {
        const n = st?.nations[o]; if (!n) continue; let [X, Y, z] = mid(country); const k = to >= 0 ? 0 : place.get(country) ?? 0; if (to < 0) place.set(country, k + 1);
        if (to >= 0) { const [X2, Y2, z2] = mid(to); if (z < 0.1 && z2 < 0.1) continue; const right = X2 >= X; X += (X2 - X) * t / 100; Y += (Y2 - Y) * t / 100; z = Math.max(z, z2); if (soldiers) stamp(sprite("soldier", n.color, u * 0.8, right ? 0.45 : 2.69, 1), X, Y); if (tanks) stamp(sprite("tank", n.color, u, right ? 0.45 : 2.69, 1), X + u * 6, Y); badge(X, Y - u * 8, String(soldiers + tanks), n.color); continue; }
        if (z < 0.1) continue; const side = k % 2 ? -1 : 1; let px = X + side * (sp * 2.2 + Math.floor(k / 2) * sp * 2.6); const shake = hot ? Math.sin(id * 7 + performance.now() / 40) * u * 0.4 : 0; if (hot) dirty = true;
        if (soldiers) { stamp(sprite("soldier", n.color, u * 0.8, side > 0 ? 0.45 : 2.69, 1), px + shake, Y); badge(px, Y - u * 8.3, String(soldiers), n.color); px += side * sp * 2; }
        if (tanks) { stamp(sprite("tank", n.color, u, side > 0 ? 0.45 : 2.69, 1), px + shake, Y); badge(px, Y - u * 6.6, String(tanks), n.color); }
      }
      if (ring.land >= 0) { const k = (performance.now() - ring.t) / 500; if (k < 1) { const [X, Y] = spot(w.land[ring.land]); x.beginPath(); x.arc(X, Y, (10 + 22 * k) * dpr, 0, 7); x.strokeStyle = INK; x.lineWidth = 4 * dpr * (1 - k) + 1; x.stroke(); dirty = true; } else ring.land = -1; }
    };
    /** Takes over what the TV sent last. */
    const read = () => {
      const s = status.current; if (pick.current !== was) { was = pick.current; dirty = true; }
      if (s && s !== seen) {
        seen = s; dirty = true;
        if (s.map !== undefined && s.map !== text) { text = s.map; owner = readMap(text, w.land.length); const N = Math.max(1, s.nations.length), tally = new Int16Array(w.countries.length * N); for (let l = 0; l < owner.length; l++) if (owner[l] >= 0 && owner[l] < N) tally[w.country[l] * N + owner[l]]++; w.countries.forEach((k, i) => { holder[i] = -1; for (let o = 0; o < N; o++) if (tally[i * N + o] * 2 > k.dots.length) holder[i] = o; }); }
        if (s.houses) houses = s.houses;
        // Turn to your own place when it starts, and when you get a land.
        if ((s.phase !== phase || s.me !== me) && s.nations[s.me]) { face(w.countries[s.nations[s.me].start].mid); zoom = s.phase === "playing" ? 3.2 : 1.15; } phase = s.phase; me = s.me;
      }
    };
    const frame = () => { raf = requestAnimationFrame(frame); read(); if (dirty) { dirty = false; draw(); } };
    frame();

    const at = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const start = (e: PointerEvent) => { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } if (!fingers.size) { moved = 0; multi = false; down = performance.now(); } else multi = true; fingers.set(e.pointerId, at(e)); };
    const move = (e: PointerEvent) => {
      const old = fingers.get(e.pointerId); if (!old) return; const now = at(e), others = [...fingers].filter(([id]) => id !== e.pointerId).map(([, p]) => p), share = 1 / fingers.size;
      if (others[0]) { const was = Math.hypot(old.x - others[0].x, old.y - others[0].y), is = Math.hypot(now.x - others[0].x, now.y - others[0].y); zoom = Math.max(0.9, Math.min(8, zoom * is / Math.max(20, was))); }
      moved += Math.hypot(now.x - old.x, now.y - old.y); fingers.set(e.pointerId, now); if (moved < 9 && !multi) return;
      lon -= (now.x - old.x) / R() * share / Math.max(0.35, Math.cos(lat)); lat = Math.max(-1.35, Math.min(1.35, lat + (now.y - old.y) / R() * share)); dirty = true;
    };
    const end = (e: PointerEvent) => {
      const p = fingers.get(e.pointerId); if (!p) return; fingers.delete(e.pointerId); if (e.type !== "pointerup" || multi || moved >= 9 || performance.now() - down > 700) return;
      const dpr = c.width / c.clientWidth, X = p.x * dpr, Y = p.y * dpr; read(); draw();
      // A finger is bigger than a dot: take the nearest one.
      let land = -1, near = Math.max(34 * dpr, R() * dpr * STEP_RAD * 1.5);
      for (let l = 0; l < w.land.length; l++) if (sz[l] > 0.08) { const k = Math.hypot(sx[l] - X, sy[l] - Y); if (k < near) { near = k; land = l; } }
      if (land < 0) return; ring = { land, t: performance.now() }; dirty = true; tap.current(land);
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom = Math.max(0.9, Math.min(8, zoom * Math.exp(-e.deltaY * 0.0012))); dirty = true; };
    const size = new ResizeObserver(() => { dirty = true; }); size.observe(c);
    c.addEventListener("pointerdown", start); c.addEventListener("pointermove", move); c.addEventListener("pointerup", end); c.addEventListener("pointercancel", end); c.addEventListener("wheel", wheel, { passive: false });
    return () => { cancelAnimationFrame(raf); size.disconnect(); c.removeEventListener("pointerdown", start); c.removeEventListener("pointermove", move); c.removeEventListener("pointerup", end); c.removeEventListener("pointercancel", end); c.removeEventListener("wheel", wheel); };
  }, [status]);
  return <canvas ref={ref} aria-label="Map of the Earth. Drag to turn it, tap a land to give an order." />;
}
