import { fitted, pips, widthOf, write } from "../../look/canvas.ts";
import { face, GROUNDS, HOT, INK, OFF, PAPER, TAB } from "../../look/grounds.ts";
import type { Label } from "../worms/look.ts";
import { drawBearModel, type BearPose } from "./bear";
import { HALF, RULES, type Bear, type Fx, type PolarEngine } from "./engine";
import { CHAMPION, COUNT, EDGE, floe, ICE, news, PITCH, RISE, roomFor, seat, SEATS, SIDE, SINK, swimmers, THICK, THIN } from "./look.ts";

type Ctx = CanvasRenderingContext2D;
/** From the engine's place on the ice to the picture. */
type Spot = (x: number, y: number, up?: number) => readonly [number, number];
const TAU = Math.PI * 2, LINE = 10, N = RULES.tiles, T = RULES.tile;

/** Measuring letters is slow, so what fits is measured once a second (the font may arrive late). */
const fits = new Map<string, { text: string; size: number; wide: number }>(); let measured = -1;
function fit(ctx: Ctx, text: string, size: number, room = 1e4) {
  const key = `${size} ${room} ${text}`; let f = fits.get(key);
  if (!f) { const cut = fitted(text, room, size, (t, s) => widthOf(ctx, t, s)); fits.set(key, f = { ...cut, wide: widthOf(ctx, cut.text, cut.size) }); }
  return f;
}
/** Dark letters with a pale rim, so they can be read over bears and over the edge of the ice. */
function halo(ctx: Ctx, text: string, x: number, y: number, size: number) {
  ctx.font = face(size); ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 12; ctx.strokeStyle = ICE; ctx.strokeText(text, x, y); ctx.fillStyle = INK; ctx.fillText(text, x, y);
}
function inked(ctx: Ctx, fill: string, line = LINE) { ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = line; ctx.strokeStyle = INK; ctx.stroke(); }

export function renderPolar(ctx: Ctx, g: PolarEngine, W: number, H: number, t: number) {
  const u = Math.min(W / 1920, H / 1080), w = W / u, h = H / u;
  if (Math.floor(t) !== measured) { measured = Math.floor(t); fits.clear(); }
  ctx.save();
  ctx.scale(u, u);
  ctx.fillStyle = GROUNDS.polarbash; ctx.fillRect(0, 0, w, h);
  if (g.phase === "lobby") seats(ctx, g, h, t); // Names and settings around them: components/polar-tv.tsx.
  else if (g.phase === "matchover") champion(ctx, g, h, t);
  else { sea(ctx, g, w, h, t); signs(ctx, g, w, h); }
  ctx.restore();
}

function pose(g: PolarEngine, b: Bear, t: number): BearPose {
  return {
    face: b.face, speed: Math.hypot(b.vx, b.vy), gait: b.walk * 1.4,
    dash: Math.min(1, (b.dashT / RULES.dashTime) * 1.5), stun: Math.min(1, b.stun / RULES.hitStun),
    fall: b.alive ? 0 : b.fallT, celebrate: g.phase === "roundover" && g.roundWinner === b.slot && b.alive, power: b.power > 0, color: b.color, slot: b.slot, t,
  };
}
const still = { face: Math.PI / 2, speed: 0, gait: 0, dash: 0, stun: 0, fall: 0, celebrate: false, power: false };

/** Before a match every bear stands on its box. Whoever is ready jumps for joy. */
function seats(ctx: Ctx, g: PolarEngine, h: number, t: number) {
  for (const b of g.bears) drawBearModel(ctx, seat(b.slot), h / 2 - 540 + SEATS.floor, SEATS.k, { ...still, celebrate: b.ready, color: b.color, slot: b.slot, t });
}
function champion(ctx: Ctx, g: PolarEngine, h: number, t: number) {
  const b = g.champion === null ? null : g.bears[g.champion]; if (!b) return;
  const y = h / 2 - 540 + CHAMPION.floor;
  ctx.beginPath(); ctx.ellipse(CHAMPION.x, y, 170, 170 * PITCH * 0.6, 0, 0, TAU); inked(ctx, b.color);
  drawBearModel(ctx, CHAMPION.x, y, CHAMPION.k, { ...still, celebrate: true, color: b.color, slot: b.slot, t });
}

function sea(ctx: Ctx, g: PolarEngine, w: number, h: number, t: number) {
  const f = floe(w, h), { k } = f, shake = g.shake * 9;
  const cx = f.x + (Math.random() - 0.5) * shake, cy = f.y + (Math.random() - 0.5) * shake;
  const at: Spot = (x, y, up = 0) => [cx + x * k, cy + y * k * PITCH - (up - (g.tiltX * x + g.tiltY * y) * 0.045) * k];
  const sinking = g.bears.filter(b => !b.alive && b.fallT < SINK), back = (b: Bear) => b.y < -HALF + 10;
  const fall = (b: Bear) => { const [x, y] = at(b.x, b.y); drawBearModel(ctx, x, y, k, pose(g, b, t)); };
  // Whoever falls off the far side is behind the ice.
  for (const b of sinking) if (back(b)) fall(b);
  ice(ctx, g, at, k);
  onIce(ctx, g, f);
  const up = g.bears.filter(b => b.alive);
  for (const b of up) disc(ctx, b, at, k, t);
  for (const p of g.fish) if (p.life > 2 || Math.floor(t * 8) % 2) fish(ctx, ...at(p.x, p.y), k, Math.sin(p.bob * 0.7) * 0.25);
  if (g.beam.on && g.phase === "playing") sun(ctx, ...at(g.beam.x, g.beam.y), k, g.beam.a);
  for (const p of g.fx) if (p.kind === "ring") {
    const [x, y] = at(p.x, p.y), grown = 1 - p.life / p.max, r = (16 + grown * 60) * k;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * PITCH, 0, 0, TAU); ctx.lineWidth = 12 * (1 - grown); ctx.strokeStyle = PAPER; ctx.stroke();
  }
  for (const b of [...up, ...sinking.filter(b => !back(b))].sort((a, b) => a.y - b.y)) {
    if (!b.alive) { fall(b); continue; }
    const [x, y] = at(b.x, b.y); drawBearModel(ctx, x, y, k, pose(g, b, t));
    if (b.stun > 0.05) stars(ctx, x, y - 62 * k, k, t);
  }
  bits(ctx, g.fx, at, k);
  for (const [slot, p] of swimmers(g.bears, w, h)) { const b = g.bears[slot]; if (b.fallT > SINK) swimmer(ctx, b, p.x, p.y, k, t); }
  names(ctx, g, up, at, k);
}

/**
 * The ice is exactly the squares that carry a bear: one shape with its outline inside, and its side wherever there is
 * water in front. Squares about to break are darker, and their cracks grow.
 */
function ice(ctx: Ctx, g: PolarEngine, at: Spot, k: number) {
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N && g.tiles[y * N + x].alive;
  const point = (x: number, y: number) => at(x * T - HALF, y * T - HALF), go = (p: readonly [number, number], first: boolean) => first ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]);
  // Next to each other they are drawn as one, so that there are no seams.
  const runs = (is: (x: number, y: number) => boolean, each: (y: number, from: number, to: number) => void) => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (is(x, y)) { const from = x; while (x < N && is(x, y)) x++; each(y, from, x); }
  };
  ctx.lineJoin = ctx.lineCap = "round"; ctx.lineWidth = LINE; ctx.strokeStyle = INK;
  const deep = THICK * k, half = LINE / 2;
  ctx.beginPath();
  runs((x, y) => on(x, y) && !on(x, y + 1), (y, from, to) => {
    const [ax, ay] = point(from, y + 1), [bx, by] = point(to, y + 1);
    ctx.moveTo(ax + half, ay - half); ctx.lineTo(ax + half, ay + deep - half); ctx.lineTo(bx - half, by + deep - half); ctx.lineTo(bx - half, by - half); ctx.closePath();
  });
  ctx.fillStyle = SIDE; ctx.fill(); ctx.stroke();

  const top = new Path2D();
  runs(on, (y, from, to) => { [point(from, y), point(to, y), point(to, y + 1), point(from, y + 1)].forEach(([a, b], i) => i ? top.lineTo(a, b) : top.moveTo(a, b)); top.closePath(); });
  ctx.fillStyle = ICE; ctx.fill(top);
  ctx.save(); ctx.clip(top);
  const thin = g.tiles.flatMap((tile, i) => tile.alive && tile.crack > 0 ? [i] : []);
  if (thin.length) {
    ctx.beginPath(); for (const i of thin) { const x = i % N, y = Math.floor(i / N); [point(x, y), point(x + 1, y), point(x + 1, y + 1), point(x, y + 1)].forEach((p, j) => go(p, !j)); ctx.closePath(); }
    ctx.fillStyle = THIN; ctx.fill();
    ctx.beginPath();
    for (const i of thin) {
      const x = i % N + 0.5, y = Math.floor(i / N) + 0.5, grown = 0.45 + 0.55 * Math.min(1, 1.1 - g.tiles[i].crack);
      for (let j = 0; j < 4; j++) { const a = j * TAU / 4 + 0.5 + i * 1.3, r = 0.5 * grown; go(point(x, y), true); go(point(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55), false); go(point(x + Math.cos(a + 0.35) * r, y + Math.sin(a + 0.35) * r), false); }
    }
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
  }
  // Twice as wide, but only the half that lies on the ice can be seen.
  ctx.beginPath();
  for (const [dx, dy] of [[0, -1], [0, 1]]) runs((x, y) => on(x, y) && !on(x + dx, y + dy), (y, from, to) => { const e = y + (dy > 0 ? 1 : 0); go(point(from, e), true); go(point(to, e), false); });
  for (const dx of [-1, 1]) for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if (on(x, y) && !on(x + dx, y)) { const from = y, e = x + (dx > 0 ? 1 : 0); while (y < N && on(x, y) && !on(x + dx, y)) y++; go(point(e, from), true); go(point(e, y), false); }
  ctx.lineWidth = LINE * 2; ctx.strokeStyle = INK; ctx.stroke();
  ctx.restore();
}

/** What everybody has to know at the start of a round, written on the ice under the bears. */
function onIce(ctx: Ctx, g: PolarEngine, f: { x: number; y: number }) {
  if (g.phase === "intro") { write(ctx, `Round ${g.round}`, f.x, f.y - 6, 120, { align: "center" }); write(ctx, g.stageInfo.name, f.x, f.y + 76, 60, { align: "center" }); }
  if (g.phase === "countdown") write(ctx, String(Math.max(1, Math.ceil(g.timer))), f.x, f.y + 190, 540, { align: "center", color: COUNT });
  if (g.phase === "playing" && g.clock > RULES.roundTime - 1) write(ctx, "Push!", f.x, f.y + 85, 260, { align: "center", color: COUNT });
}

/** A bear pushes, and is pushed, exactly as far around as its disc; it falls when the middle of the disc leaves the ice. */
function disc(ctx: Ctx, b: Bear, at: Spot, k: number, t: number) {
  const [x, y] = at(b.x, b.y), r = RULES.radius * k, line = 8;
  ctx.beginPath(); ctx.ellipse(x, y, r - line / 2, r * PITCH - line / 2, 0, 0, TAU); inked(ctx, b.color, line);
  if (b.power > 0) { const far = r + 13; ctx.beginPath(); ctx.ellipse(x, y, far, far * PITCH, 0, 0, TAU); ctx.setLineDash([22, 14]); ctx.lineDashOffset = -t * 60; ctx.lineCap = "butt"; ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke(); ctx.setLineDash([]); }
}

/** As long as it can be reached: 16 of the engine's units around its middle. */
function fish(ctx: Ctx, x: number, y: number, k: number, turn: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.scale(k, k); ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(-15, 0); ctx.quadraticCurveTo(-4, -13, 7, -2); ctx.lineTo(14.5, -8); ctx.lineTo(14.5, 8); ctx.lineTo(7, 2); ctx.quadraticCurveTo(-4, 13, -15, 0); ctx.closePath(); inked(ctx, HOT, 3);
  ctx.beginPath(); ctx.arc(-8, -2, 1.8, 0, TAU); ctx.fillStyle = INK; ctx.fill();
  ctx.restore();
}
/** What melts the ice: it lies on the square it breaks next. */
function sun(ctx: Ctx, x: number, y: number, k: number, turn: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k * PITCH); ctx.lineJoin = "round";
  ctx.beginPath(); for (let i = 0; i < 20; i++) { const a = turn * 0.5 + i * TAU / 20, r = i % 2 ? 21 : 29; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); inked(ctx, HOT, 4.5);
  ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fillStyle = TAB; ctx.fill();
  ctx.restore();
}
function stars(ctx: Ctx, x: number, y: number, k: number, t: number) {
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = t * 6 + i * TAU / 3, sx = x + Math.cos(a) * 24 * k, sy = y + Math.sin(a) * 7 * k;
    for (let j = 0; j < 10; j++) { const r = (j % 2 ? 3.4 : 7.5) * k, b = j * TAU / 10 - TAU / 4; if (j) ctx.lineTo(sx + Math.cos(b) * r, sy + Math.sin(b) * r); else ctx.moveTo(sx + Math.cos(b) * r, sy + Math.sin(b) * r); } ctx.closePath();
  }
  ctx.lineJoin = "round"; ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = TAB; ctx.fill();
}
/** Snow thrown up, splinters, drops and sparks. The snow that falls all the time isn't drawn. */
function bits(ctx: Ctx, all: Fx[], at: Spot, k: number) {
  for (const [kind, fill] of [["snow", COUNT], ["chip", ICE], ["splash", PAPER], ["spark", TAB]] as const) {
    ctx.beginPath(); let any = false;
    for (const p of all) if (p.kind === kind && p.max < 5) { const [x, y] = at(p.x, p.y, p.z), r = p.size * k * 1.2 * Math.min(1, p.life / p.max * 1.6); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); any = true; }
    if (!any) continue;
    if (kind === "spark") { ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke(); }
    ctx.fillStyle = fill; ctx.fill();
  }
}

/** Comes up beside the ice and stays there, as deep in the water as `y`. */
function swimmer(ctx: Ctx, b: Bear, x: number, y: number, k: number, t: number) {
  const out = Math.min(1, (b.fallT - SINK) / (RISE - SINK)), bob = Math.sin(t * 2 + b.slot * 2) * 4;
  drawBearModel(ctx, x, y + bob, k * 1.15, { ...still, face: x < 900 ? 0.6 : Math.PI - 0.6, fall: 0.9 - out * 0.56, color: b.color, slot: b.slot, t: t * 0.2 });
  ctx.lineWidth = 8; ctx.lineCap = "round"; ctx.strokeStyle = INK; ctx.beginPath();
  for (const [left, right, down] of [[-105, 105, 8], [-60, 75, 40]]) for (let dx = left; dx <= right; dx += 7) { const wy = y + down + Math.sin(dx / 16 + t * 2) * 8; if (dx === left) ctx.moveTo(x + dx, wy); else ctx.lineTo(x + dx, wy); }
  ctx.stroke();
  const name = fit(ctx, b.name, 48, 400); write(ctx, name.text, x, y - 100, name.size, { align: "center" });
}

/** Names over the bears of people, as long as they don't cover somebody else; the row below always has them all. How much strength is left stands under every bear. */
function names(ctx: Ctx, g: PolarEngine, up: Bear[], at: Spot, k: number) {
  const wide = 58 * k, tall = 22;
  for (const b of up) {
    const [x, y] = at(b.x, b.y), left = x - wide / 2, top = y + RULES.radius * PITCH * k + 6;
    ctx.fillStyle = INK; ctx.fillRect(left - 5, top - 5, wide + 10, tall + 10); ctx.fillStyle = PAPER; ctx.fillRect(left, top, wide, tall);
    // Pale as long as it isn't enough to ram.
    ctx.fillStyle = b.stamina >= RULES.dashCost ? b.color : OFF; ctx.fillRect(left, top, wide * b.stamina / 100, tall); ctx.fillStyle = INK; if (b.stamina < 99) ctx.fillRect(left + wide * b.stamina / 100, top, 5, tall);
  }
  const people = up.filter(b => b.playerId).sort((a, b) => b.y - a.y || a.slot - b.slot), now = shown(g);
  const texts = people.map(b => fit(ctx, b.name, 48, 400)), body = (b: Bear): Label => { const [x, y] = at(b.x, b.y); return { x, y: y - 24 * k, w: 56 * k, h: 62 * k }; };
  const marks = people.map((b, i): Label => { const [x, y] = at(b.x, b.y), high = pose(g, b, 0).celebrate ? 102 : 66; return { x, y: Math.max(34, y - high * (b.power > 0 ? 1.12 : 1) * k - 28), w: texts[i].wide + 12, h: 50 }; });
  const seen = roomFor(marks, people.map(b => up.filter(o => o !== b).map(body)));
  marks.forEach((l, i) => {
    const slot = people[i].slot, open = g.phase !== "playing" || seen[i] !== null, was = now.get(slot) ?? 1, is = Math.max(0, Math.min(1, was + (open ? 0.12 : -0.12)));
    now.set(slot, is); if (is <= 0) return;
    ctx.globalAlpha = is; halo(ctx, texts[i].text, l.x, (seen[i] ?? l).y + 17, texts[i].size); ctx.globalAlpha = 1;
  });
}
/** How much of each name can be seen: they come and go softly. */
const visible = new WeakMap<PolarEngine, Map<number, number>>();
const shown = (g: PolarEngine) => { let m = visible.get(g); if (!m) visible.set(g, m = new Map()); return m; };

/** The time, the news, and everybody's name with the rounds they won. */
function signs(ctx: Ctx, g: PolarEngine, w: number, h: number) {
  const left = Math.ceil(g.clock);
  if (g.suddenDeath && g.phase === "playing") { ctx.fillStyle = INK; ctx.fillRect(-10, 50, 360, 116); ctx.fillStyle = HOT; ctx.fillRect(-10, 60, 350, 96); write(ctx, "Melting!", EDGE - 4, 128, 64, { color: PAPER }); }
  else write(ctx, `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`, EDGE - 6, 170, 130);

  // Beside each other, or with long names in two lines, so that every name can be read once in full.
  const room = (w - 2 * EDGE) / g.bears.length, r = 16, dot = 25, beside = room - 24 - 2 * dot - 16 - 20 - 135, two = g.bears.some(b => fit(ctx, b.name, 60, beside).text !== b.name);
  const size = Math.min(...g.bears.map(b => fit(ctx, b.name, two ? 48 : 60, two ? room - 30 : beside).size)); // all as large as the longest
  g.bears.forEach((b, i) => {
    const x = EDGE + i * room, y = h - 42, name = fit(ctx, b.name, size, two ? room - 30 : beside), after = x + (two ? 104 : 2 * dot + 16), line = two ? h - 36 : y - 19;
    // Next to the rounds a circle of its own would count as one more.
    ctx.beginPath(); if (two) ctx.rect(x + 4, line - 17, 78, 34); else ctx.arc(x + dot, line, dot - 4, 0, TAU); ctx.lineJoin = "miter"; inked(ctx, b.color, 8);
    write(ctx, name.text, two ? x : after, two ? h - 78 : y, name.size); pips(ctx, b.wins, RULES.winsNeeded, two ? after : after + name.wide + 20, line, r);
  });

  if (g.phase === "roundover") {
    const b = g.roundWinner === null ? null : g.bears[g.roundWinner], f = floe(w, h), text = fit(ctx, b ? `${b.name} wins the round!` : "Nobody is left!", 96, 980), box = { w: text.wide + 90, h: 150 };
    const y = f.y + (b && b.y < 0 ? 150 : -150); // not over the bear that won
    ctx.fillStyle = INK; ctx.fillRect(f.x - box.w / 2, y - box.h / 2, box.w, box.h); ctx.fillStyle = b?.color ?? PAPER; ctx.fillRect(f.x - box.w / 2 + LINE, y - box.h / 2 + LINE, box.w - 2 * LINE, box.h - 2 * LINE);
    write(ctx, text.text, f.x, y + text.size * 0.35, text.size, { align: "center" });
  }
  const last = g.phase === "playing" ? g.feed[0] : undefined;
  if (last) { const text = fit(ctx, news(last.text), 48, w - 2 * EDGE); write(ctx, text.text, w / 2, h - 138, text.size, { align: "center" }); }
}
