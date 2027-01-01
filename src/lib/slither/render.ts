import type { Point, SnakeState } from "../../types/socket";
import { fitted, widthOf, write } from "../../look/canvas.ts";
import { face, GROUNDS, INK, PAPER } from "../../look/grounds.ts";
import { BLAST_LIFE, MINE, RULES, type Crate, type Mine, type Orb, type SlitherEngine } from "./engine";
import { aim, below, BODY, EDGE, far, field, follow, FRAME, INSET, list, named, TILE, type Cam, type Field } from "./look.ts";
import { GRASS, GRASS_TONE, land, lawn, put, scales, skin, SPRITES, type Burn, type Skin } from "./textures.ts";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** From a head to its name, and the height of the crown between them. */
const AWAY = 30, CROWN = 38;
/** The dark line around a body, and how many of its last pieces grow thinner into the tail. */
const RIM = 1.7, TAIL = 9;
/** What is beyond the edge of the map, and the frame of the window onto it. */
const EARTH = "#2b2117", WOOD = "#1d160e";
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Measuring letters is slow, so what fits is measured once a second (the font may arrive late). */
const fits = new Map<string, { text: string; size: number }>(); let measured = -1;
const signs = new Map<string, { text: string; half: number }>();
function text(ctx: Ctx, name: string, x: number, y: number, size: number, room: number, align: CanvasTextAlign = "left") {
  const key = `${size} ${room} ${name}`; let fit = fits.get(key);
  if (!fit) fits.set(key, fit = fitted(name, room, size, (t, s) => widthOf(ctx, t, s)));
  write(ctx, fit.text, x, y, fit.size, { align });
}
/** Words on the grass: light, with a dark edge, so they can be read on every patch of it. `y` is the bottom of the letters. */
function sign(ctx: Ctx, words: string, x: number, y: number, size: number) {
  ctx.font = face(size); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.17; ctx.strokeStyle = "rgba(10,20,8,.85)"; ctx.strokeText(words, x, y);
  ctx.fillStyle = PAPER; ctx.fillText(words, x, y);
}

export function renderSlither(ctx: Ctx, game: SlitherEngine, W: number, H: number, time: number) {
  const u = Math.min(W / 1920, H / 1080), w = W / u, h = H / u;
  if (Math.floor(time) !== measured) { measured = Math.floor(time); fits.clear(); signs.clear(); }
  ctx.save();
  ctx.scale(u, u);
  ctx.fillStyle = GROUNDS.snake; ctx.fillRect(0, 0, w, h);
  if (game.phase !== "finished") { // The results have the screen to themselves (components/slither-results.tsx).
    const f = field(w, h);
    side(ctx, game); scene(ctx, game, f, picture(game, f, time), time);
    const news = game.phase === "playing" ? game.feed[0] : undefined;
    if (news) text(ctx, news.text, f.x - FRAME, f.y + f.h + FRAME + 66, 48, f.w + 2 * FRAME);
  }
  ctx.restore();
}

/** What the screen remembers from frame to frame: where the picture is, and where the grass is burnt. */
interface Picture { cam: Cam; at: number; round: number; burns: Burn[]; known: WeakSet<object> }
const pictures = new WeakMap<SlitherEngine, Picture>();
/** The picture follows the players who are on the map. A new round starts where they are, without a journey there. */
function picture(game: SlitherEngine, f: Field, time: number): Picture {
  const players = [...game.snakes.values()], living = players.filter(s => !s.isDead);
  const to = aim(f, game, (living.length ? living : players).map(s => s.segments[0])), was = pictures.get(game), same = was && was.round === game.round;
  const now: Picture = { cam: same ? follow(was.cam, to, clamp(time - was.at, 0, 0.1)) : to, at: time, round: game.round, burns: same ? was.burns.filter(b => time - b.at < 14) : [], known: same ? was.known : new WeakSet() };
  for (const b of game.blasts) if (!now.known.has(b)) { now.known.add(b); now.burns.push({ x: b.x, y: b.y, at: time }); }
  pictures.set(game, now);
  game.look = { x: now.cam.x - f.w / 2 / now.cam.k, w: f.w / now.cam.k };
  return now;
}

/** Time, names and points. */
function side(ctx: Ctx, game: SlitherEngine) {
  const left = Math.ceil(game.remaining), all = game.rankings(), { row, size, width } = list(all.length);
  write(ctx, `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`, EDGE - 6, 170, 130);
  all.forEach((s, i) => {
    const y = 290 + i * row, score = String(s.bank), wide = widthOf(ctx, score, size), r = size * 0.35;
    ctx.beginPath(); ctx.arc(EDGE + r, y - size * 0.35, r - 3, 0, TAU); ctx.fillStyle = s.player.color; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
    text(ctx, s.player.name, EDGE + 2 * r + 14, y, size, Math.floor(width - 2 * r - 14 - wide - 18));
    write(ctx, score, EDGE + width, y, size, { align: "right" });
  });
}

/** What of the map is in the window, in the map's units. */
interface View { x0: number; y0: number; x1: number; y1: number; k: number; fat: number }
const seen = (v: View, p: Point, by: number) => p.x > v.x0 - by && p.x < v.x1 + by && p.y > v.y0 - by && p.y < v.y1 + by;

function scene(ctx: Ctx, game: SlitherEngine, f: Field, pic: Picture, time: number) {
  const k = pic.cam.k, vw = f.w / k, vh = f.h / k;
  // From far away small things are drawn a little larger than they are, so they can still be found. Snakes never: they hit where they are drawn.
  const v: View = { x0: pic.cam.x - vw / 2, y0: pic.cam.y - vh / 2, x1: pic.cam.x + vw / 2, y1: pic.cam.y + vh / 2, k, fat: Math.max(1, 0.55 / k) };
  const alive = game.all().filter(s => !s.isDead), players = alive.filter(s => !s.bot), shown = alive.filter(s => inView(v, s));
  const at = (p: Point) => ({ x: (p.x - v.x0) * k, y: (p.y - v.y0) * k });
  const onMap = (draw: () => void) => { ctx.save(); ctx.scale(k, k); ctx.translate(-v.x0, -v.y0); draw(); ctx.restore(); };
  ctx.fillStyle = WOOD; ctx.fillRect(f.x - FRAME, f.y - FRAME, f.w + 2 * FRAME, f.h + 2 * FRAME);
  ctx.save();
  ctx.translate(f.x, f.y); ctx.beginPath(); ctx.rect(0, 0, f.w, f.h); ctx.clip();
  ctx.fillStyle = EARTH; ctx.fillRect(0, 0, f.w, f.h);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  onMap(() => ground(ctx, game, v, pic.burns, time));
  if (!game.snakes.size) sign(ctx, "Scan the code to join", f.w / 2, f.h / 2, 72);
  if (game.phase === "countdown") { ctx.font = face(620); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = "rgba(255,255,255,.2)"; ctx.fillText(String(Math.ceil(game.countdown)), f.w / 2, f.h / 2 + 220); }
  onMap(() => {
    (k < 0.45 ? dots : food)(ctx, game.food.filter(o => seen(v, o, 30)), v.fat);
    for (const c of game.crates) if (seen(v, c, 60)) crate(ctx, c, game.time, time, v.fat);
    for (const m of game.mines) if (seen(v, m, 40)) mine(ctx, m, game.time >= m.armed, time, v.fat);
    // Every shadow before any body: a snake's shadow falls on the grass, never on another snake.
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = 2 * BODY - 1; ctx.strokeStyle = "rgba(0,0,0,.3)";
    for (const s of shown) { const p = s.segments; ctx.beginPath(); ctx.moveTo(p[0].x + 2.6, p[0].y + 4.2); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i].x + 2.6, p[i].y + 4.2); ctx.stroke(); }
  });
  const best = game.rankings()[0], leader = best?.bank > 0 ? best : null;
  const places = players.map(s => name(ctx, s, at(s.segments[0]), f, named(game.snakes.size, s), s === leader ? CROWN : 0));
  onMap(() => {
    for (const s of shown) snake(ctx, s, time, k);
    for (const b of game.bullets) {
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(b.x - b.vx * 0.07, b.y - b.vy * 0.07); ctx.lineTo(b.x, b.y); ctx.lineWidth = 7 * v.fat; ctx.strokeStyle = "rgba(255,196,90,.3)"; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b.x - b.vx * 0.035, b.y - b.vy * 0.035); ctx.lineTo(b.x, b.y); ctx.lineWidth = 3 * v.fat; ctx.strokeStyle = "rgba(255,240,200,.95)"; ctx.stroke();
      disc(ctx, b.x, b.y, 2.8 * v.fat, "#fff6d8");
    }
    for (const b of game.blasts) blast(ctx, b, 1 - b.life / BLAST_LIFE);
    for (const p of game.particles) { ctx.globalAlpha = clamp(p.life / 0.5, 0, 1); disc(ctx, p.x, p.y, 2.2 * v.fat, DUST[p.color] ?? skin(p.color).base); }
    ctx.globalAlpha = 1;
  });
  // Far away a player's head is a few pixels: a ring in their colour says which one is theirs.
  const ring = clamp((0.62 - k) / 0.12, 0, 1);
  players.forEach((s, i) => {
    const p = at(s.segments[0]), under = places[i];
    if (ring > 0) {
      ctx.globalAlpha = ring; ctx.beginPath(); ctx.arc(p.x, p.y, 23, 0, TAU);
      ctx.lineWidth = 9; ctx.strokeStyle = "rgba(8,14,6,.8)"; ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = s.player.color; ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (s === leader) crown(ctx, p.x, p.y + (under ? AWAY + 32 : -AWAY));
    // What a box or the shop just gave: on the side of the head where the name isn't.
    const left = s.gotUntil - game.time;
    if (left > 0) {
      const rise = (1.6 - left) * 14, above = p.y - AWAY - 4 - rise, beneath = p.y + AWAY + 40 + rise;
      sign(ctx, s.got, clamp(p.x, 90, f.w - 90), (under && above > 50) || beneath > f.h - 12 ? above : beneath, 44);
    }
  });
  minimap(ctx, game, f, v, alive);
  ctx.restore();
}
/** What flies when something is eaten, opened or hit: crumbs, splinters of wood and sparks, and not the engine's bright colours. Anything else is a snake's own colour. */
const DUST: Record<string, string> = { "#f04a22": "#ff9a3c", "#ffdb2e": "#c89a58", "#66f5c1": "#efe8d0", "#a78bfa": "#efe8d0", "#ffbd69": "#efe8d0", "#69caff": "#efe8d0", "#ff7ca9": "#efe8d0", "#ffe39a": "#b9a58e", "#fff": "#efe8d0" };
/** Whether any of a snake is in the window. */
function inView(v: View, s: SnakeState) {
  for (let i = 0; i < s.segments.length; i += 8) if (seen(v, s.segments[i], 40)) return true;
  return seen(v, s.segments[s.segments.length - 1], 40);
}

/** A number between 0 and 1 that is always the same for the same `n`. */
const chance = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** Real-looking grass with dry and shady places, burnt where something blew up, stones and leaves here and there, and a kerb of stone at the edge that nobody survives. */
function ground(ctx: Ctx, game: SlitherEngine, v: View, burns: Burn[], time: number) {
  const W = game.width, H = game.height;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  ctx.fillStyle = GRASS_TONE; ctx.fillRect(0, 0, W, H);
  // The square of grass in the size that is just enough for this view.
  const need = ctx.getTransform().a * GRASS, sizes = lawn(); let tile = sizes[0];
  for (const size of sizes) { if (size.width >= need) tile = size; else break; }
  const span = (lo: number, hi: number, most: number, step: number) => [Math.max(0, Math.floor(lo / step)), Math.min(Math.ceil(most / step), Math.ceil(hi / step))];
  const [gx0, gx1] = span(v.x0, v.x1, W, GRASS), [gy0, gy1] = span(v.y0, v.y1, H, GRASS);
  for (let tx = gx0; tx < gx1; tx++) for (let ty = gy0; ty < gy1; ty++) ctx.drawImage(tile, tx * GRASS, ty * GRASS, GRASS + 0.6, GRASS + 0.6);
  ctx.drawImage(land(W, H), 0, 0, W, H);
  for (const b of burns) { ctx.globalAlpha = clamp((14 - (time - b.at)) / 6, 0, 1); put(ctx, SPRITES.scorch(), b.x, b.y); }
  ctx.globalAlpha = 1;
  if (v.k >= 0.4) {
    const [tx0, tx1] = span(v.x0 - 40, v.x1 + 40, W, TILE), [ty0, ty1] = span(v.y0 - 40, v.y1 + 40, H, TILE);
    for (let tx = tx0; tx < tx1; tx++) for (let ty = ty0; ty < ty1; ty++) for (let n = 0; n < 2; n++) {
      const id = tx * 97 + ty * 13 + n * 7;
      if (chance(id + 0.3) > 0.7) continue;
      const x = (tx + 0.1 + 0.8 * chance(id)) * TILE, y = (ty + 0.1 + 0.8 * chance(id + 0.5)) * TILE;
      if (x < W - 40 && y < H - 40 && x > 40 && y > 40) put(ctx, SPRITES.litter(Math.floor(chance(id + 0.7) * 90)), x, y);
    }
  }
  ctx.restore();
  const line = Math.max(16, 14 / v.k), edge = (wide: number, out: number, tone: string) => { ctx.lineWidth = wide; ctx.strokeStyle = tone; ctx.strokeRect(INSET - out, INSET - out, W - 2 * INSET + 2 * out, H - 2 * INSET + 2 * out); };
  ctx.lineJoin = "miter";
  edge(line, line / 2, "#4a4238"); edge(line * 0.3, line * 0.15, "#a8a191"); edge(line * 0.12, line * 0.94, "#191410");
}

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
/** Berries, mushrooms and acorns; a mouse for the large bite; and what is left of a snake in its colour. */
function food(ctx: Ctx, all: Orb[], fat: number) {
  for (const o of all) {
    if (o.value >= 5) { ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.phase); put(ctx, SPRITES.mouse(), 0, 0, fat); ctx.restore(); }
    else put(ctx, o.value >= 2 ? SPRITES.piece(o.color) : SPRITES.bite(o.color), o.x, o.y, fat);
  }
}

/** The same food from far away, where a picture of a berry would be three pixels: a speck in its colour with a shadow. Plain squares: at that size nobody sees corners, and nothing is quicker to draw two thousand of. */
const FAR: Record<string, string> = { "#ff7ca9": "#d3202f", "#ffbd69": "#f07a16", "#a78bfa": "#6a76e0", "#69caff": "#ead9b4", "#66f5c1": "#b9772f" };
function dots(ctx: Ctx, all: Orb[], fat: number) {
  const size = (o: Orb) => (o.value >= 5 ? 6.6 : o.value >= 2 ? 5.2 : 3.8) * fat, sorts = new Map<string, Orb[]>();
  ctx.fillStyle = "rgba(0,0,0,.3)"; for (const o of all) { const r = size(o); ctx.fillRect(o.x - r + 1.6 * fat, o.y - r + 2.4 * fat, 2 * r, 2 * r); }
  for (const o of all) { const tone = o.value >= 5 ? "#a8947e" : o.value >= 2 ? skin(o.color).base : FAR[o.color] ?? "#d3202f", same = sorts.get(tone); if (same) same.push(o); else sorts.set(tone, [o]); }
  for (const [tone, some] of sorts) { ctx.fillStyle = tone; for (const o of some) { const r = size(o); ctx.fillRect(o.x - r, o.y - r, 2 * r, 2 * r); } }
}

/** A wooden box with a question mark, because nobody knows what is in it. A ring of light breathes around it, so it is found from far, and it grows out of the lawn when it is new. */
function crate(ctx: Ctx, c: Crate, now: number, time: number, fat: number) {
  const size = fat * Math.min(1, 0.2 + (now - c.born) / 0.35), breath = Math.sin(time * 3 + c.x);
  ctx.beginPath(); ctx.arc(c.x, c.y, 35 * size * (1 + 0.05 * breath), 0, TAU); ctx.lineWidth = 3.2 * fat; ctx.strokeStyle = `rgba(255,233,150,${0.3 + 0.18 * breath})`; ctx.stroke();
  put(ctx, SPRITES.crate(), c.x, c.y, size);
}
/** A steel mine with spikes. Its light is the owner's colour, and blinks red once it is sharp. */
function mine(ctx: Ctx, m: Mine, sharp: boolean, time: number, fat: number) {
  put(ctx, SPRITES.bomb(), m.x, m.y, fat * 0.92);
  const on = sharp && Math.sin(time * 11 + m.x) > 0;
  if (on) disc(ctx, m.x, m.y, 6.5 * fat, "rgba(255,60,40,.3)");
  disc(ctx, m.x, m.y, 2.5 * fat, on ? "#ff4a36" : m.by.player.color);
}
/** `t`: 0 as it goes off, 1 when it is over. A ball of fire that grows, cools and thins into smoke. */
function blast(ctx: Ctx, b: Point, t: number) {
  const r = MINE.blast * (0.35 + 0.75 * Math.min(1, t * 1.5)), a = 1 - t * t, fire = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
  fire.addColorStop(0, `rgba(255,252,225,${a})`); fire.addColorStop(0.3, `rgba(255,200,70,${a})`); fire.addColorStop(0.62, `rgba(232,96,24,${a * 0.85})`); fire.addColorStop(0.86, `rgba(60,44,36,${a * 0.5})`); fire.addColorStop(1, "rgba(40,30,25,0)");
  ctx.fillStyle = fire; ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TAU); ctx.fill();
}

/**
 * A snake as seen from above: a round body with a dark edge, the marks of its kind along its back, scales, and light on top.
 * It is drawn in pieces from the tail to the head, so that a snake that crosses itself can be told apart. Every piece begins under the one before: no gaps.
 * The body is exactly as thick as it hits; only the last pieces thin out into a tail.
 */
function snake(ctx: Ctx, s: SnakeState, time: number, k: number) {
  const p = s.segments, last = p.length - 1, look = skin(s.player.color), inside = BODY - RIM, fine = k >= 0.45, piece = 30;
  const thin = Math.min(TAIL, last), body = last - thin;
  const line = (from: number, to: number, wide: number, style: string | CanvasPattern) => {
    ctx.beginPath(); ctx.moveTo(p[from].x, p[from].y); for (let i = from + 1; i <= to; i++) ctx.lineTo(p[i].x, p[i].y);
    ctx.lineWidth = wide; ctx.strokeStyle = style; ctx.stroke();
  };
  /** Both sides of the body are in shade, as a round thing's are: a dark line along each, over the marks. */
  const flanks = (from: number, to: number) => {
    ctx.beginPath();
    for (const sideways of [1, -1]) for (let i = from; i <= to; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(last, i + 1)], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1, x = p[i].x - dy / d * inside * 0.76 * sideways, y = p[i].y + dx / d * inside * 0.76 * sideways;
      if (i === from) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.lineWidth = inside * 0.5; ctx.strokeStyle = "rgba(0,0,0,.3)"; ctx.stroke();
  };
  // What ends soon blinks first.
  const still = (seconds: number) => seconds > 1.5 || (seconds > 0 && Math.sin(time * 20) > 0);
  if (still(s.wheels)) wheels(ctx, p, last, time);
  for (let i = last; i > body; i--) { const r = BODY * (0.3 + 0.7 * (last - i) / thin); disc(ctx, p[i].x, p[i].y, r, look.rim); disc(ctx, p[i].x, p[i].y, Math.max(0.6, r - RIM * 0.8), look.base); }
  ctx.lineCap = "butt"; ctx.lineJoin = "round";
  for (let to = body; to > 0; to -= piece) {
    const from = Math.max(0, to - piece), end = Math.min(body, to + 2);
    line(from, Math.min(body, to + 1), BODY * 2, look.rim); line(from, end, inside * 2, look.base);
    line(from, end, inside * 1.15, "rgba(255,255,255,.1)"); // The back is rounder, and so lighter, than the sides.
    marks(ctx, p, from, end, look, inside);
    if (!fine) continue;
    flanks(from, end);
    const hide = scales(ctx);
    if (hide) { ctx.globalAlpha = 0.5; line(from, end, inside * 2, hide); ctx.globalAlpha = 1; }
    ctx.save(); ctx.translate(-1.1, -1.7); line(from, end, 3.2, "rgba(255,255,255,.22)"); ctx.restore();
  }
  if (s.isBoosting && (s.wheels > 0 || s.targetLength > RULES.initialLength + 1) && body > 0) { ctx.setLineDash([2, 12]); ctx.lineDashOffset = time * 90; line(0, body, 2.2, "rgba(255,255,255,.75)"); ctx.setLineDash([]); ctx.lineDashOffset = 0; }
  // Mines wait at the end of the tail, where they will be dropped.
  if (s.mines > 0) put(ctx, SPRITES.bomb(), p[last].x, p[last].y, 0.5);
  const head = p[0];
  ctx.save(); ctx.translate(head.x, head.y); ctx.rotate(s.angle);
  // The tongue comes out now and then.
  const flick = (time * 0.9 + s.player.name.length * 0.23 + (s.player.color.charCodeAt(2) % 7) * 0.13) % 1;
  if (fine && flick < 0.22) {
    const out = Math.sin(flick / 0.22 * Math.PI) * 9;
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(12 + out, 0); ctx.lineTo(14.8 + out, -2.1); ctx.moveTo(12 + out, 0); ctx.lineTo(14.8 + out, 2.1);
    ctx.lineCap = "round"; ctx.lineWidth = 1.25; ctx.strokeStyle = "#c2203a"; ctx.stroke();
  }
  // The gun looks out in front for as long as there is a shot in it.
  if (s.shots > 0) {
    ctx.fillStyle = "#0e1012"; ctx.fillRect(1, -4.4, 27, 8.8); ctx.fillStyle = "#3b4147"; ctx.fillRect(1, -3.2, 26, 6.4);
    ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.fillRect(1, -2.8, 26, 1.2); ctx.fillStyle = "#0e1012"; ctx.fillRect(22, -5.2, 6, 10.4); ctx.fillStyle = "#50585f"; ctx.fillRect(23, -4.1, 4, 8.2);
  }
  // A head like a real one: wider than the neck behind the eyes, narrower at the snout. It is a little larger than what it hits with, so a near miss is a miss.
  const shape = (inset: number) => {
    ctx.beginPath(); ctx.moveTo(-9, -8.2 + inset); ctx.bezierCurveTo(-3, -12.6 + inset, 5.5, -10.8 + inset, 10.6 - inset * 0.6, -4.2 + inset * 0.5);
    ctx.quadraticCurveTo(13.4 - inset, 0, 10.6 - inset * 0.6, 4.2 - inset * 0.5); ctx.bezierCurveTo(5.5, 10.8 - inset, -3, 12.6 - inset, -9, 8.2 - inset); ctx.closePath();
  };
  ctx.fillStyle = look.rim; shape(0); ctx.fill(); ctx.fillStyle = look.base; shape(RIM); ctx.fill();
  ctx.fillStyle = look.dark; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.moveTo(-9, -4); ctx.quadraticCurveTo(1, -3.6, 5, 0); ctx.quadraticCurveTo(1, 3.6, -9, 4); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  if (fine) {
    const hide = scales(ctx);
    if (hide) { ctx.globalAlpha = 0.45; ctx.fillStyle = hide; shape(RIM); ctx.fill(); ctx.globalAlpha = 1; }
    // Shade at both sides and light on top, as on the body.
    ctx.save(); shape(RIM); ctx.clip(); ctx.lineWidth = 3.4; ctx.strokeStyle = "rgba(0,0,0,.3)"; shape(RIM * 0.4); ctx.stroke(); ctx.restore();
    ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.beginPath(); ctx.ellipse(1, -4.4, 6, 1.6, -0.12, 0, TAU); ctx.fill();
  }
  for (const y of [-7, 7]) {
    disc(ctx, 5, y, 3, "#14100a"); disc(ctx, 5, y, 2.3, "#f2b530");
    ctx.fillStyle = "#0a0805"; ctx.beginPath(); ctx.ellipse(5.2, y, 2.05, 0.72, 0, 0, TAU); ctx.fill();
    disc(ctx, 4.3, y - 0.85, 0.55, "rgba(255,255,255,.85)");
  }
  for (const y of [-1.9, 1.9]) disc(ctx, 10.4, y, 0.6, look.rim);
  ctx.restore();
  // The magnet pulls: rings that close in on the head.
  if (still(s.magnet)) for (let n = 0; n < 3; n++) {
    const r = 46 - ((time * 34 + n * 12) % 36);
    ctx.beginPath(); ctx.arc(head.x, head.y, r, 0, TAU); ctx.lineWidth = 2; ctx.strokeStyle = `rgba(255,120,90,${clamp((r - 10) / 36, 0, 1) * 0.6})`; ctx.stroke();
  }
  // The shield: a bubble of glass around the head.
  if (s.shield > 0) {
    const r = 24, glass = ctx.createRadialGradient(head.x, head.y, r * 0.5, head.x, head.y, r), strong = Math.min(1, s.shield / 0.5);
    glass.addColorStop(0, "rgba(170,225,255,0)"); glass.addColorStop(0.8, `rgba(170,225,255,${0.2 * strong})`); glass.addColorStop(1, `rgba(225,246,255,${0.8 * strong})`);
    ctx.fillStyle = glass; ctx.beginPath(); ctx.arc(head.x, head.y, r, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(head.x, head.y, r - 3.5, -2.5, -1.3); ctx.lineCap = "round"; ctx.lineWidth = 2.2; ctx.strokeStyle = `rgba(255,255,255,${0.75 * strong})`; ctx.stroke();
  }
}

/** The marks along a back, each kind of snake its own. They belong to the pieces of the body, so they travel with it. */
function marks(ctx: Ctx, p: Point[], from: number, to: number, look: Skin, inside: number) {
  const wide = inside * 2;
  /** Every `period` pieces, `len` pieces across the whole back, beginning at `start`. */
  const bands = (period: number, start: number, len: number, tone: string) => {
    ctx.beginPath(); let any = false;
    for (let b = Math.floor(from / period) * period + start - period; b < to; b += period) {
      const a = Math.max(from, b), z = Math.min(to, b + len);
      if (z <= a) continue;
      ctx.moveTo(p[a].x, p[a].y); for (let i = a + 1; i <= z; i++) ctx.lineTo(p[i].x, p[i].y); any = true;
    }
    if (any) { ctx.lineWidth = wide; ctx.strokeStyle = tone; ctx.stroke(); }
  };
  /** A shape every `period` pieces, turned the way the body goes there. `draw` gets the middle, and the way along (ux, uy). */
  const each = (period: number, tone: string, draw: (x: number, y: number, ux: number, uy: number, i: number) => void) => {
    ctx.beginPath();
    for (let i = Math.ceil(Math.max(1, from) / period) * period; i <= to && i < p.length - 1; i += period) {
      const dx = p[i - 1].x - p[i + 1].x, dy = p[i - 1].y - p[i + 1].y, d = Math.hypot(dx, dy) || 1;
      draw(p[i].x, p[i].y, dx / d, dy / d, i);
    }
    ctx.fillStyle = tone; ctx.fill();
  };
  const oval = (along: number, across: number) => (x: number, y: number, ux: number, uy: number) => { const turn = Math.atan2(uy, ux); ctx.moveTo(x + ux * along, y + uy * along); ctx.ellipse(x, y, along, across, turn, 0, TAU); };
  const diamond = (along: number, across: number) => (x: number, y: number, ux: number, uy: number) => { ctx.moveTo(x + ux * along, y + uy * along); ctx.lineTo(x - uy * across, y + ux * across); ctx.lineTo(x - ux * along, y - uy * along); ctx.lineTo(x + uy * across, y - ux * across); ctx.closePath(); };
  switch (look.marking) {
    case "rings": bands(14, 0, 6, look.dark); bands(14, 2, 2, look.pale); break; // Dark, pale, dark, then a stretch of its colour: a coral snake.
    case "bands": bands(10, 0, 3, look.dark); break;
    case "stripe": { // One dark line down the back, with a pale one in it.
      const all = (w: number, tone: string) => { ctx.beginPath(); ctx.moveTo(p[from].x, p[from].y); for (let i = from + 1; i <= to; i++) ctx.lineTo(p[i].x, p[i].y); ctx.lineWidth = w; ctx.strokeStyle = tone; ctx.stroke(); };
      all(wide * 0.44, look.dark); all(wide * 0.13, look.pale); break;
    }
    case "saddles": each(8, look.dark, oval(4.7, inside * 0.8)); each(8, look.pale, oval(3, inside * 0.5)); break; // Pale patches with a dark edge: a python.
    case "diamonds": each(9, look.dark, diamond(5.6, inside * 0.86)); each(9, look.pale, diamond(2.9, inside * 0.44)); break; // A rattlesnake's.
    case "speckles": each(2, look.dark, (x, y, ux, uy, i) => { const off = (chance(i) * 2 - 1) * inside * 0.72; ctx.moveTo(x - uy * off + 1.3, y + ux * off); ctx.arc(x - uy * off, y + ux * off, 1.3, 0, TAU); }); break;
  }
}

/** Tyres at both sides of the body, seen from above, on an axle under it. Their tread runs while they turn. */
function wheels(ctx: Ctx, p: Point[], last: number, time: number) {
  for (let i = 4; i < last; i += 9) {
    const dx = p[i - 1].x - p[i + 1].x, dy = p[i - 1].y - p[i + 1].y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, out = BODY + 4.2;
    ctx.lineCap = "butt"; ctx.beginPath(); ctx.moveTo(p[i].x + uy * out, p[i].y - ux * out); ctx.lineTo(p[i].x - uy * out, p[i].y + ux * out); ctx.lineWidth = 2.6; ctx.strokeStyle = "#2b2b2b"; ctx.stroke();
    for (const sideways of [-1, 1]) {
      const cx = p[i].x - uy * out * sideways, cy = p[i].y + ux * out * sideways;
      ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(cx - ux * 3.4, cy - uy * 3.4); ctx.lineTo(cx + ux * 3.4, cy + uy * 3.4); ctx.lineWidth = 7; ctx.strokeStyle = "#131313"; ctx.stroke();
      ctx.lineCap = "butt"; ctx.beginPath();
      for (let n = 0; n < 4; n++) { const along = -5 + ((time * 26 + n * 2.8) % 11.2) * 0.9; ctx.moveTo(cx + ux * along + uy * 2.9, cy + uy * along - ux * 2.9); ctx.lineTo(cx + ux * along - uy * 2.9, cy + uy * along + ux * 2.9); }
      ctx.lineWidth = 0.9; ctx.strokeStyle = "#4a4a4a"; ctx.stroke();
    }
  }
}

const sides = new WeakMap<SnakeState, boolean>();
/** The name above or below the head, and which of the two. `p`: the head in the window. The snakes are drawn over it: a name never hides one. */
function name(ctx: Ctx, s: SnakeState, p: Point, f: Field, shown: boolean, crowned: number): boolean {
  const under = below(sides.get(s) ?? false, s.angle, p.y, 130, f.h);
  sides.set(s, under);
  if (!shown) return under;
  let label = signs.get(s.player.name);
  if (!label) { const { text } = fitted(s.player.name, 320, 48, (t, z) => widthOf(ctx, t, z)); signs.set(s.player.name, label = { text, half: widthOf(ctx, text, 48) / 2 + 14 }); }
  sign(ctx, label.text, Math.max(label.half, Math.min(f.w - label.half, p.x)), under ? p.y + AWAY + crowned + 36 : p.y - AWAY - crowned, 48);
  return under;
}
/** `y`: its lower edge. */
function crown(ctx: Ctx, x: number, y: number) {
  ctx.beginPath(); [[-22, 0], [-22, -27], [-10, -14], [0, -32], [10, -14], [22, -27], [22, 0]].forEach(([dx, dy]) => ctx.lineTo(x + dx, y + dy)); ctx.closePath();
  const gold = ctx.createLinearGradient(x, y - 32, x, y); gold.addColorStop(0, "#fff0a0"); gold.addColorStop(0.5, "#f3c233"); gold.addColorStop(1, "#b7791a");
  ctx.lineJoin = "round"; ctx.lineWidth = 5; ctx.strokeStyle = "#2b1d06"; ctx.stroke(); ctx.fillStyle = gold; ctx.fill();
}

/** The whole map, small, in the corner: boxes, wild snakes as dots, players in their colour, and what the window shows. Gone when the window shows all of it anyway. */
function minimap(ctx: Ctx, game: SlitherEngine, f: Field, v: View, alive: SnakeState[]) {
  const show = clamp((v.k / far(f, game) - 1.12) / 0.25, 0, 1);
  if (show <= 0) return;
  const w = 290, m = w / game.width, h = game.height * m, x = f.w - w - 24, y = f.h - h - 24, line = 4;
  ctx.save(); ctx.globalAlpha = show; ctx.translate(x, y);
  ctx.fillStyle = "rgba(240,232,208,.9)"; ctx.fillRect(-line, -line, w + 2 * line, h + 2 * line); ctx.fillStyle = "rgba(16,26,12,.88)"; ctx.fillRect(0, 0, w, h);
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  ctx.fillStyle = "#e9b94e"; for (const c of game.crates) ctx.fillRect(c.x * m - 3, c.y * m - 3, 6, 6);
  for (const s of alive) if (s.bot) disc(ctx, s.segments[0].x * m, s.segments[0].y * m, 2.8, "rgba(214,204,178,.75)");
  ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.strokeRect(v.x0 * m, v.y0 * m, (v.x1 - v.x0) * m, (v.y1 - v.y0) * m);
  for (const s of alive) if (!s.bot) { disc(ctx, s.segments[0].x * m, s.segments[0].y * m, 7.5, "#ffffff"); disc(ctx, s.segments[0].x * m, s.segments[0].y * m, 5.4, s.player.color); }
  ctx.restore();
}
