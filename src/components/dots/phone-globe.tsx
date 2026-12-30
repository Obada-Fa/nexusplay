"use client";

import { useEffect, useRef, type RefObject } from "react";
import { readMap, type DotsStatus } from "@/lib/dots/engine";
import { BORDER, INK, LIGHT, mix, pale, PAPER, RES_COLOR, RES_DOTS, SEA_EDGE, SEA_FILL, SOLDIER, TEXT, TONES, WAR } from "@/lib/dots/figures";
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
/** One small soldier as a ready picture, looking right or left. */
function soldier(color: string, u: number, right: boolean) {
  const step = Math.max(1, Math.round(u * 4)) / 4, key = `mini${color}${step}${right}`; let c = sprites.get(key); if (c) return c;
  c = document.createElement("canvas"); c.width = Math.ceil(step * 5.4); c.height = Math.ceil(step * 6.9); const x = c.getContext("2d")!, k = right ? step : -step, X = c.width / 2 - k * 0.3, Y = c.height - step * 1.2;
  for (const edge of [true, false]) for (const [dx, dy, size, tint] of SOLDIER[0]) { x.fillStyle = edge ? INK : tint === "own" ? color : tint || mix(color, "#ffffff", 0.3); x.beginPath(); x.arc(X + dx * k, Y - dy * step, (size + (edge ? 0.85 : 0)) * step / 2, 0, 7); x.fill(); }
  sprites.set(key, c); return c;
}

/** The Earth in your hand: drag to turn it, two fingers to zoom, tap a land, or drag one of your armies to where it should go. Draws only when something changed. */
export function PhoneGlobe({ status, chosen, onTap, onArmy, onOrder }: {
  status: RefObject<DotsStatus | null>; /** The number of the army that is picked, or -1. */ chosen: number;
  onTap: (land: number) => void; onArmy: (id: number) => void; onOrder: (id: number, land: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null), calls = useRef({ onTap, onArmy, onOrder }), pick = useRef(chosen);
  useEffect(() => { calls.current = { onTap, onArmy, onOrder }; pick.current = chosen; }, [onTap, onArmy, onOrder, chosen]);
  useEffect(() => {
    const c = ref.current, x = c?.getContext("2d"); if (!c || !x) return;
    const w = phoneWorld(), sx = new Float32Array(w.land.length), sy = new Float32Array(w.land.length), sz = new Float32Array(w.land.length), holder = new Int8Array(w.countries.length).fill(-1), roots = w.countries.map(k => Math.sqrt(k.dots.length));
    const spots = w.countries.map(k => [...k.dots].sort((a, b) => w.farLand(a, k.mid) - w.farLand(b, k.mid)));
    let lon = 0.2, lat = 0.4, zoom = 1, raf = 0, dirty = true, seen: DotsStatus | null = null, text = "", owner = new Int8Array(w.land.length).fill(-1), houses: number[][] = [], phase = "", me = -2, ring = { land: -1, t: 0 }, was = -1;
    /** Where my armies are on the screen, to pick one up with a finger; and the army a finger is dragging right now. */
    let mine: { id: number; x: number; y: number; r: number }[] = [], drag: { id: number; x: number; y: number } | null = null;
    /** Where every name is written: a tap on a name means that land. */
    let written: { c: number; x: number; y: number; w: number; h: number }[] = [];
    const fingers = new Map<number, { x: number; y: number }>(); let moved = 0, down = 0, multi = false;
    const R = () => Math.min(c.clientWidth, c.clientHeight) * 0.47 * zoom;
    const face = (land: number) => { const p = w.vec(w.land[land]); lon = Math.atan2(p[0], p[2]); lat = Math.asin(p[1]); };

    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr); if (!W || !H) return; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const r = R() * dpr, cx = W / 2, cy = H / 2, a = Math.cos(lon), b = Math.sin(lon), d = Math.cos(lat), e = Math.sin(lat), st = seen, sp = r * STEP_RAD;
      const spot = (dot: number) => { const p = w.pos, k = dot * 3, X = a * p[k] - b * p[k + 2], z = b * p[k] + a * p[k + 2]; return [cx + X * r, cy - (d * p[k + 1] - e * z) * r, e * p[k + 1] + d * z] as const; };
      x.clearRect(0, 0, W, H); x.beginPath(); x.arc(cx, cy, r * 1.03, 0, 7); x.fillStyle = SEA_FILL; x.fill(); x.strokeStyle = SEA_EDGE; x.lineWidth = 3 * dpr; x.stroke();
      const paths = new Map<string, Path2D>(), size = sp * 0.43, add = (tint: string, X: number, Y: number, q: number) => { let p = paths.get(tint); if (!p) paths.set(tint, p = new Path2D()); p.moveTo(X + q, Y); p.arc(X, Y, q, 0, 7); };
      for (let l = 0; l < w.land.length; l++) {
        const [X, Y, z] = spot(w.land[l]); sx[l] = X; sy[l] = Y; sz[l] = z; if (z < 0.05 || X < -20 || Y < -20 || X > W + 20 || Y > H + 20) continue;
        const o = owner[l], n = o >= 0 ? st?.nations[o] : null, tint = !n ? TONES[w.countries[w.country[l]].tone] : w.ways[l].some(k => owner[k] !== o) || (w.shore[l].length && pale(n.color)) ? mix(n.color, INK, 0.38) : n.color;
        add(tint, X, Y, size * (0.5 + 0.5 * Math.sqrt(z)));
      }
      for (const [tint, p] of paths) { x.fillStyle = tint; x.fill(p); }
      // The lights of the towns, and the borders: a small dot between two lands, bright where two nations meet.
      const lights = new Path2D(), thin = new Path2D(), thick = new Path2D(), inside = (X: number, Y: number) => X > -9 && Y > -9 && X < W + 9 && Y < H + 9;
      for (const l of w.lights) if (sz[l] > 0.08 && inside(sx[l], sy[l])) { const q = sp * 0.13; lights.moveTo(sx[l] + q, sy[l]); lights.arc(sx[l], sy[l], q, 0, 7); }
      for (let i = 0; i < w.borders.length; i += 2) { const p = w.borders[i], q = w.borders[i + 1]; if (sz[p] < 0.08 || sz[q] < 0.08) continue; const X = (sx[p] + sx[q]) / 2, Y = (sy[p] + sy[q]) / 2; if (!inside(X, Y)) continue; const war = owner[p] !== owner[q] && owner[p] >= 0 && owner[q] >= 0, k = sp * (war ? 0.2 : 0.12), path = war ? thick : thin; path.moveTo(X + k, Y); path.arc(X, Y, k, 0, 7); }
      x.fillStyle = LIGHT; x.fill(lights); x.fillStyle = BORDER; x.fill(thin); x.fillStyle = WAR; x.fill(thick);
      const mid = (country: number) => spot(w.land[w.countries[country].mid]);
      // Where the building in your hand does the most good.
      for (const k of st?.good ?? []) { const [X, Y, z] = mid(k); if (z < 0.15) continue; x.beginPath(); x.arc(X, Y, Math.max(22 * dpr, Math.min(46 * dpr, sp * roots[k] * 0.5)), 0, 7); x.lineWidth = 4 * dpr; x.strokeStyle = "#7ccf6b"; x.setLineDash([9 * dpr, 6 * dpr]); x.stroke(); x.setLineDash([]); }
      // Names, with what the land gives. A name that would be too small to read is left out: zoom in to see it.
      x.textAlign = "center"; x.textBaseline = "top"; x.lineJoin = "round"; written = [];
      for (let i = 0; i < w.countries.length; i++) {
        const [X, Y, z] = mid(i); if (z < 0.3 || X < 0 || Y < 0 || X > W || Y > H) continue; const px = Math.min(19 * dpr, sp * roots[i] * 0.21 * (0.5 + 0.5 * z)); if (px < 9.5 * dpr) continue;
        const name = w.countries[i].name, lines = name.length > 11 && name.includes(" ") ? [name.slice(0, name.lastIndexOf(" ")), name.slice(name.lastIndexOf(" ") + 1)] : [name], n = holder[i] >= 0 ? st?.nations[holder[i]] : null, top = Y + sp * 1.1;
        x.font = `800 ${px}px system-ui, sans-serif`; x.lineWidth = px * 0.32; x.strokeStyle = n ? mix(n.color, "#ffffff", 0.5) : PAPER;
        lines.forEach((t, k) => { x.strokeText(t, X, top + k * px * 1.05); x.fillStyle = n ? INK : TEXT; x.fillText(t, X, top + k * px * 1.05); });
        written.push({ c: i, x: X, y: top, w: Math.max(...lines.map(t => x.measureText(t).width)) / 2 + px * 0.3, h: lines.length * px * 1.05 + px * 1.4 });
        const g = w.countries[i].gives, u = px * 0.5, gy = top + lines.length * px * 1.05 + u * 1.5;
        for (const edge of [true, false]) { x.fillStyle = edge ? (g === 3 ? "#fffaf0" : INK) : RES_COLOR[g]; x.beginPath(); for (const [dx, dy, k] of RES_DOTS[g]) { const q = (k + (edge ? 0.2 : 0)) * u; x.moveTo(X + dx * u + q, gy + dy * u); x.arc(X + dx * u, gy + dy * u, q, 0, 7); } x.fill(); }
      }
      const u = Math.max(1.8 * dpr, sp * 0.3), stamp = (img: HTMLCanvasElement, X: number, Y: number, low = u * 1.5) => x.drawImage(img, Math.round(X - img.width / 2), Math.round(Y - img.height + low));
      if (st?.phase === "pick") st.nations.forEach((n, i) => { const [X, Y, z] = mid(n.start); if (z > 0.1) stamp(sprite("hq", n.color, u * (i === st.me ? 1.5 : 1), -0.5, 1), X, Y); });
      const taken = new Set<number>();
      for (const [land, kind, o, up] of houses) { const n = st?.nations[o]; if (!n) continue; taken.add(land); for (const k of w.ways[land]) taken.add(k); const [X, Y, z] = spot(w.land[land]); if (z > 0.1) stamp(sprite(KINDS[kind], n.color, u, -0.5, up ? 1 : 0.45), X, Y); }
      // Armies: every soldier and tank, each on a dot of the land. An army on its way walks in rows between the two lands.
      const badge = (X: number, Y: number, label: string, tint: string, own: boolean) => { const f = Math.max(10.5 * dpr, sp * 0.62); x.font = `900 ${f}px system-ui, sans-serif`; const wide = x.measureText(label).width + f * 0.7; x.beginPath(); x.roundRect(X - wide / 2, Y - f * 0.65, wide, f * 1.3, f * 0.65); x.fillStyle = tint; x.fill(); x.lineWidth = Math.max(1.5, f * (own ? 0.2 : 0.12)); x.strokeStyle = own ? "#ffffff" : INK; x.stroke(); x.fillStyle = INK; x.textBaseline = "middle"; x.fillText(label, X, Y + f * 0.05); x.textBaseline = "top"; };
      const mu = Math.max(1.6 * dpr, sp * 0.235); mine = [];
      for (const [id, o, country, soldiers, tanks, to, t, hot, goal, sea] of st?.armies ?? []) {
        const n = st?.nations[o]; if (!n) continue; const own = o === st?.me, picked = id === pick.current, right = id % 2 === 0; let ax = 0, ay = 0, reach = 0, shown = false;
        if (to >= 0) {
          const [X1, Y1, z1] = mid(country), [X2, Y2, z2] = mid(to); if (z1 < 0.1 && z2 < 0.1) continue; const X = X1 + (X2 - X1) * t / 100, Y = Y1 + (Y2 - Y1) * t / 100, east = X2 >= X1;
          if (sea) { stamp(sprite("ship", n.color, u * 1.1, east ? 0.45 : 2.69, 1), X, Y); badge(X + sp * 1.6, Y - sp * 1.6, String(soldiers + tanks), n.color, own); if (goal >= 0) { const [GX, GY, gz] = mid(goal); if (gz > 0.1) { x.beginPath(); x.moveTo(X, Y); x.lineTo(GX, GY); x.setLineDash([sp * 0.25, sp * 0.7]); x.lineCap = "round"; x.lineWidth = sp * 0.2; x.strokeStyle = n.color; x.stroke(); x.setLineDash([]); x.lineCap = "butt"; } } if (own) { mine.push({ id, x: X, y: Y - sp * 0.5, r: sp * 1.4 }); if (picked) { x.beginPath(); x.arc(X, Y - sp * 0.5, sp * 2.1, 0, 7); x.lineWidth = 5 * dpr; x.strokeStyle = INK; x.stroke(); x.lineWidth = 3 * dpr; x.strokeStyle = "#ffffff"; x.stroke(); } } continue; }
          const many = Math.min(soldiers, 40), cols = Math.max(1, Math.min(8, Math.ceil(Math.sqrt(many * 1.8)))), rows = Math.ceil(many / cols), man = soldier(n.color, mu, east);
          for (let i = Math.min(tanks, 6) - 1; i >= 0; i--) stamp(sprite("tank", n.color, u * 0.6, east ? 0.45 : 2.69, 1), X + (i - (Math.min(tanks, 6) - 1) / 2) * sp * 1.25, Y - rows * sp * 0.6 - sp * 0.3, u * 0.9);
          for (let i = 0; i < many; i++) { const row = Math.floor(i / cols); stamp(man, X + (i % cols - (cols - 1) / 2) * sp * 0.72 + (row % 2) * sp * 0.25, Y - (rows - 1 - row) * sp * 0.6, mu * 1.2); }
          ax = X; ay = Y - rows * sp * 0.3; reach = Math.max(cols * sp * 0.45, sp * 1.2); shown = true; badge(X + reach + sp * 0.5, Y - rows * sp * 0.6 - sp * 0.8, String(soldiers + tanks), n.color, own);
        } else {
          const list = spots[country], man = soldier(n.color, mu, right), tank = sprite("tank", n.color, u * 0.6, right ? 0.45 : 2.69, 1); let at = 0, count = 0, sumX = 0, sumY = 0, first: readonly [number, number, number] | null = null;
          const place = () => { while (at < list.length && taken.has(list[at])) at++; if (at >= list.length) return null; taken.add(list[at]); const l = list[at++]; return sz[l] > 0.1 ? [sx[l], sy[l], sz[l]] as const : null; };
          const shake = hot ? Math.sin(id * 7 + performance.now() / 40) * mu * 0.4 : 0; if (hot) dirty = true;
          for (let i = Math.min(tanks, 30); i > 0; i--) { const p = place(); if (!p) continue; first ??= p; stamp(tank, p[0] + shake, p[1], u * 0.9); sumX += p[0]; sumY += p[1]; count++; }
          for (let i = Math.min(soldiers, 120); i > 0; i--) { const p = place(); if (!p) continue; first ??= p; stamp(man, p[0] + shake, p[1], mu * 1.2); sumX += p[0]; sumY += p[1]; count++; }
          if (!first || !count) continue; ax = sumX / count; ay = sumY / count - sp * 0.5; reach = Math.max(sp * 1.3, Math.sqrt(count) * sp * 0.62); shown = true; badge(first[0], first[1] + sp * 0.75, String(soldiers + tanks), n.color, own);
        }
        if (!shown) continue;
        // Where it is going: a dotted line to the land at the end of its way.
        if (goal >= 0) { const [GX, GY, gz] = mid(goal); if (gz > 0.1) { x.beginPath(); x.moveTo(ax, ay); x.lineTo(GX, GY); x.setLineDash([sp * 0.25, sp * 0.7]); x.lineCap = "round"; x.lineWidth = sp * 0.34; x.strokeStyle = INK; x.stroke(); x.lineWidth = sp * 0.2; x.strokeStyle = n.color; x.stroke(); x.setLineDash([]); x.lineCap = "butt"; } }
        if (own) { mine.push({ id, x: ax, y: ay, r: reach }); if (picked) { x.beginPath(); x.arc(ax, ay, reach + sp * 0.7, 0, 7); x.lineWidth = 5 * dpr; x.strokeStyle = INK; x.stroke(); x.lineWidth = 3 * dpr; x.strokeStyle = "#ffffff"; x.stroke(); } }
      }
      // An army being dragged: an arrow from it to the finger.
      if (drag) { const from = mine.find(k => k.id === drag!.id); if (from) { const X = drag.x * dpr, Y = drag.y * dpr, turn = Math.atan2(Y - from.y, X - from.x), head = 13 * dpr; x.lineCap = "round"; for (const [wide, tint] of [[9 * dpr, INK], [5 * dpr, "#ffffff"]] as const) { x.beginPath(); x.moveTo(from.x, from.y); x.lineTo(X, Y); x.moveTo(X - Math.cos(turn - 0.5) * head, Y - Math.sin(turn - 0.5) * head); x.lineTo(X, Y); x.lineTo(X - Math.cos(turn + 0.5) * head, Y - Math.sin(turn + 0.5) * head); x.lineWidth = wide; x.strokeStyle = tint; x.stroke(); } x.lineCap = "butt"; } }
      if (ring.land >= 0) { const k = (performance.now() - ring.t) / 500; if (k < 1) { const [X, Y] = spot(w.land[ring.land]); x.beginPath(); x.arc(X, Y, (10 + 22 * k) * dpr, 0, 7); x.strokeStyle = "#ffffff"; x.lineWidth = 4 * dpr * (1 - k) + 1; x.stroke(); dirty = true; } else ring.land = -1; }
    };
    /** Takes over what the TV sent last. */
    const read = () => {
      const s = status.current; if (pick.current !== was) { was = pick.current; dirty = true; }
      if (s && s !== seen) {
        seen = s; dirty = true;
        if (s.map !== undefined && s.map !== text) { text = s.map; owner = readMap(text, w.land.length); const N = Math.max(1, s.nations.length), tally = new Int16Array(w.countries.length * N); for (let l = 0; l < owner.length; l++) if (owner[l] >= 0 && owner[l] < N) tally[w.country[l] * N + owner[l]]++; w.countries.forEach((k, i) => { holder[i] = -1; for (let o = 0; o < N; o++) if (tally[i * N + o] * 2 > k.dots.length) holder[i] = o; }); }
        if (s.houses) houses = s.houses;
        // Turn to your own place when it starts, and when you get a land.
        if ((s.phase !== phase || s.me !== me) && s.nations[s.me]) { face(w.countries[s.nations[s.me].start].mid); zoom = s.phase === "playing" ? 4.2 : 1.15; } phase = s.phase; me = s.me;
      }
    };
    const frame = () => { raf = requestAnimationFrame(frame); read(); if (dirty) { dirty = false; draw(); } };
    frame();

    const at = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    /** The land dot nearest to a place on the screen: a finger is bigger than a dot. */
    const under = (p: { x: number; y: number }) => { const dpr = c.width / c.clientWidth, X = p.x * dpr, Y = p.y * dpr; const name = written.find(k => Math.abs(X - k.x) < k.w && Y > k.y - 2 * dpr && Y < k.y + k.h); if (name) return w.countries[name.c].mid; let land = -1, near = Math.max(34 * dpr, R() * dpr * STEP_RAD * 1.5); for (let l = 0; l < w.land.length; l++) if (sz[l] > 0.08) { const k = Math.hypot(sx[l] - X, sy[l] - Y); if (k < near) { near = k; land = l; } } return land; };
    const start = (e: PointerEvent) => {
      e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } const p = at(e);
      if (!fingers.size) {
        moved = 0; multi = false; down = performance.now(); const dpr = c.width / c.clientWidth;
        // A finger that comes down on one of your armies picks it up; anywhere else it turns the Earth.
        const hit = seen?.phase === "playing" ? mine.map(k => ({ k, far: Math.hypot(k.x - p.x * dpr, k.y - p.y * dpr) })).filter(h => h.far < Math.max(26 * dpr, Math.min(h.k.r, 46 * dpr) + 8 * dpr)).sort((a, b) => a.far - b.far)[0] : undefined;
        drag = hit ? { id: hit.k.id, x: p.x, y: p.y } : null;
      } else { multi = true; drag = null; }
      fingers.set(e.pointerId, p);
    };
    const move = (e: PointerEvent) => {
      const old = fingers.get(e.pointerId); if (!old) return; const now = at(e), others = [...fingers].filter(([id]) => id !== e.pointerId).map(([, p]) => p), share = 1 / fingers.size;
      if (others[0]) { const was = Math.hypot(old.x - others[0].x, old.y - others[0].y), is = Math.hypot(now.x - others[0].x, now.y - others[0].y); zoom = Math.max(0.9, Math.min(9, zoom * is / Math.max(20, was))); }
      moved += Math.hypot(now.x - old.x, now.y - old.y); fingers.set(e.pointerId, now);
      if (drag && !multi) { drag.x = now.x; drag.y = now.y; dirty = true; return; }
      if (moved < 9 && !multi) return;
      lon -= (now.x - old.x) / R() * share / Math.max(0.35, Math.cos(lat)); lat = Math.max(-1.35, Math.min(1.35, lat + (now.y - old.y) / R() * share)); dirty = true;
    };
    const end = (e: PointerEvent) => {
      const p = fingers.get(e.pointerId); if (!p) return; fingers.delete(e.pointerId); const held = drag; drag = null; dirty = true;
      if (e.type !== "pointerup" || multi) return;
      if (held) { if (moved < 12) { calls.current.onArmy(held.id); return; } read(); draw(); const land = under(p); if (land >= 0) { ring = { land, t: performance.now() }; calls.current.onOrder(held.id, land); } return; }
      if (moved >= 9 || performance.now() - down > 700) return;
      read(); draw(); const land = under(p); if (land < 0) return; ring = { land, t: performance.now() }; calls.current.onTap(land);
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom = Math.max(0.9, Math.min(9, zoom * Math.exp(-e.deltaY * 0.0012))); dirty = true; };
    const size = new ResizeObserver(() => { dirty = true; }); size.observe(c);
    c.addEventListener("pointerdown", start); c.addEventListener("pointermove", move); c.addEventListener("pointerup", end); c.addEventListener("pointercancel", end); c.addEventListener("wheel", wheel, { passive: false });
    return () => { cancelAnimationFrame(raf); size.disconnect(); c.removeEventListener("pointerdown", start); c.removeEventListener("pointermove", move); c.removeEventListener("pointerup", end); c.removeEventListener("pointercancel", end); c.removeEventListener("wheel", wheel); };
  }, [status]);
  return <canvas ref={ref} aria-label="Map of the Earth. Drag to turn it. Tap a land to send the army you picked, or drag an army to where it should go." />;
}
