import type { Point, SnakeState } from "../../types/socket";
import { fitted, widthOf } from "../../look/canvas.ts";
import { face, PAPER } from "../../look/grounds.ts";
import { BLAST_LIFE, FLARE_LIFE, girth, GUNS, RULES, type Beam, type Blast, type Bullet, type Crate, type Flare, type Mine, type Orb, type SlitherEngine, type Spark } from "./engine";
import { aim, below, BODY, chips, far, field, follow, INSET, LINE, named, type Cam, type Field } from "./look.ts";
import { berryTone, DUST, dust, glass, GROUND, hide, mix, MOST, MOUTH, put, skin, SPRITES, wrap } from "./textures.ts";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** From a head to its name, in thicknesses of the snake, and the height of the crown between them. */
const AWAY = 26, CROWN = 38;
/** How many of the last pieces grow thinner into the tail. */
const TAIL = 13;
/** A head is drawn this much larger than the neck behind it, and so a little larger than what it hits with: a near miss is a miss. */
const HEAD = 1.16;
/** Food is drawn this much larger than it is painted. */
const TASTY = 1.3;
const WALL = "#ff2a1f";
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Measuring letters is slow, so what fits is measured once a second (the font may arrive late). */
let measured = -1;
const signs = new Map<string, { text: string; half: number }>();
/** Words on the map: light, with a dark edge, so they can be read on everything that glows there. `y` is the bottom of the letters. */
function sign(ctx: Ctx, words: string, x: number, y: number, size: number, align: CanvasTextAlign = "center", tone = PAPER) {
  ctx.font = face(size); ctx.textAlign = align; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.17; ctx.strokeStyle = "rgba(0,0,0,.85)"; ctx.strokeText(words, x, y);
  ctx.fillStyle = tone; ctx.fillText(words, x, y);
}
/** A name or news, cut to `room`, and half its width. */
function label(ctx: Ctx, words: string, room: number) {
  const key = `${room} ${words}`; let known = signs.get(key);
  if (!known) { const { text } = fitted(words, room, 48, (t, z) => widthOf(ctx, t, z)); signs.set(key, known = { text, half: widthOf(ctx, text, 48) / 2 + 14 }); }
  return known;
}

export function renderSlither(ctx: Ctx, game: SlitherEngine, W: number, H: number, time: number) {
  const u = Math.min(W / 1920, H / 1080), w = W / u, h = H / u;
  if (Math.floor(time) !== measured) { measured = Math.floor(time); signs.clear(); }
  ctx.save();
  ctx.scale(u, u);
  ctx.fillStyle = GROUND; ctx.fillRect(0, 0, w, h);
  if (game.phase !== "finished") { // The results have the screen to themselves (components/slither-results.tsx).
    const f = field(w, h);
    scene(ctx, game, f, picture(game, f, time), time); line(ctx, game, w);
    const news = game.phase === "playing" ? game.feed[0] : undefined;
    if (news) sign(ctx, label(ctx, news.text, w - 720).text, w / 2, h - 44, 48);
  }
  ctx.restore();
}

/** What the screen remembers from frame to frame: where the picture is, how much it shakes, and what hangs in the air or glows on the ground for a while. */
interface Picture { cam: Cam; at: number; round: number; shake: number; burns: (Point & { at: number })[]; puffs: (Point & { at: number; size: number; vx: number; vy: number })[]; small: number; trails: Map<SnakeState, (Point & { at: number })[]>; known: WeakSet<object> }
const pictures = new WeakMap<SlitherEngine, Picture>();
/** How long a trail of light, smoke and embers last. */
const TRAIL = 0.5, SMOKE = 0.9, EMBERS = 5;
/** The picture follows the players who are on the map. A new round starts where they are, without a journey there. */
function picture(game: SlitherEngine, f: Field, time: number): Picture {
  const players = [...game.snakes.values()], living = players.filter(s => !s.isDead);
  const to = aim(f, game, (living.length ? living : players).map(s => s.segments[0]));
  let now = pictures.get(game);
  if (!now || now.round !== game.round) pictures.set(game, now = { cam: to, at: time, round: game.round, shake: 0, small: 1, burns: [], puffs: [], trails: new Map(), known: new WeakSet() });
  const dt = clamp(time - now.at, 0, 0.1), p = now;
  p.cam = follow(p.cam, to, dt); p.at = time; p.shake *= Math.exp(-dt * 7);
  const near = (q: Point) => Math.abs(q.x - p.cam.x) < f.w / 2 / p.cam.k && Math.abs(q.y - p.cam.y) < f.h / 2 / p.cam.k;
  const puff = (x: number, y: number, size: number, speed = 0) => { const a = Math.random() * TAU; if (p.puffs.length < 160) p.puffs.push({ x, y, at: time, size, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed }); };
  for (const b of game.blasts) if (!p.known.has(b)) {
    p.known.add(b); p.burns.push({ x: b.x, y: b.y, at: time });
    for (let n = 0; n < 9; n++) puff(b.x + (Math.random() - 0.5) * b.reach, b.y + (Math.random() - 0.5) * b.reach, 0.8 + Math.random() * 0.7, 26);
    if (near(b)) p.shake = Math.min(15, p.shake + b.reach / 7);
  }
  for (const s of game.flares) if (!p.known.has(s)) { p.known.add(s); if (s.big && near(s)) p.shake = Math.min(15, p.shake + 8); }
  if (dt > 0) for (const b of game.bullets) if (b.gun === "rocket") puff(b.x - b.vx * 0.05, b.y - b.vy * 0.05, 0.28, 6);
  p.burns = p.burns.filter(b => time - b.at < EMBERS); p.puffs = p.puffs.filter(b => time - b.at < SMOKE);
  // Whoever boosts leaves light behind.
  for (const s of game.all()) {
    let trail = p.trails.get(s);
    if (!s.isDead && boosts(s) && game.phase === "playing") { if (!trail) p.trails.set(s, trail = []); const end = s.segments[s.segments.length - 1]; trail.push({ x: end.x, y: end.y, at: time }); }
    if (trail) { while (trail.length && time - trail[0].at > TRAIL) trail.shift(); if (!trail.length || s.isDead) p.trails.delete(s); }
  }
  game.look = { x: p.cam.x - f.w / 2 / p.cam.k, w: f.w / p.cam.k };
  return p;
}
const boosts = (s: SnakeState) => s.isBoosting && (s.wheels > 0 || s.targetLength > RULES.initialLength + 1);

/** The line along the top: time, and everybody's colour and points. Who is who can be seen on the map. */
function line(ctx: Ctx, game: SlitherEngine, w: number) {
  // The map goes on under it, but darker, so that no glowing thing stands in a number.
  const shade = ctx.createLinearGradient(0, 0, 0, 170); shade.addColorStop(0, "rgba(0,0,0,.62)"); shade.addColorStop(0.55, "rgba(0,0,0,.4)"); shade.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = shade; ctx.fillRect(0, 0, w, 170);
  const left = Math.ceil(game.remaining), all = game.rankings(), hurry = game.phase === "playing" && left <= 10;
  sign(ctx, `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`, LINE.edge, LINE.base, LINE.time, "left", hurry ? "#ff6a5c" : PAPER);
  const wide = Math.max(0, ...all.map(s => widthOf(ctx, String(s.bank), LINE.points)));
  chips(all.length, wide, w).forEach(({ x, y }, i) => {
    const s = all[i], r = LINE.dot;
    ctx.globalAlpha = s.isDead ? 0.45 : 1;
    ctx.beginPath(); ctx.arc(x + r, y - 17, r + 3, 0, TAU); ctx.fillStyle = "rgba(0,0,0,.85)"; ctx.fill(); disc(ctx, x + r, y - 17, r, s.player.color);
    sign(ctx, String(s.bank), x + 2 * r + 12, y, LINE.points, "left"); ctx.globalAlpha = 1;
  });
}

/** What of the map is on the screen, in the map's units. */
interface View { x0: number; y0: number; x1: number; y1: number; k: number; fat: number }
const seen = (v: View, p: Point, by: number) => p.x > v.x0 - by && p.x < v.x1 + by && p.y > v.y0 - by && p.y < v.y1 + by;

function scene(ctx: Ctx, game: SlitherEngine, f: Field, pic: Picture, time: number) {
  const k = pic.cam.k, vw = f.w / k, vh = f.h / k, sx = Math.sin(time * 71) * pic.shake / k, sy = Math.sin(time * 83 + 1) * pic.shake / k;
  // From far away small things are drawn a little larger than they are, so they can still be found. Snakes never: they hit where they are drawn.
  const v: View = { x0: pic.cam.x - vw / 2 + sx, y0: pic.cam.y - vh / 2 + sy, x1: pic.cam.x + vw / 2 + sx, y1: pic.cam.y + vh / 2 + sy, k, fat: Math.max(1, 0.72 / k) };
  const alive = game.all().filter(s => !s.isDead), players = alive.filter(s => !s.bot), shown = alive.filter(s => inView(v, s));
  const at = (p: Point) => ({ x: (p.x - v.x0) * k, y: (p.y - v.y0) * k });
  const onMap = (draw: () => void) => { ctx.save(); ctx.scale(k, k); ctx.translate(-v.x0, -v.y0); draw(); ctx.restore(); };
  /** Light adds up, as light does. */
  const light = (draw: () => void) => { ctx.globalCompositeOperation = "lighter"; draw(); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; };
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  onMap(() => {
    ground(ctx, game, v, time);
    light(() => {
      for (const b of pic.burns) { const t = (time - b.at) / EMBERS; ctx.globalAlpha = (1 - t) ** 1.5 * (0.8 + 0.2 * Math.sin(time * 9 + b.x)); put(ctx, SPRITES.embers(), b.x, b.y); }
      // Every snake throws a little of its colour on the ground.
      for (const s of shown) { const glow = SPRITES.glow(skin(s.player.color).glow), g = girth(s); ctx.globalAlpha = 0.2; put(ctx, glow, s.segments[0].x, s.segments[0].y, 1.5 * g); ctx.globalAlpha = 0.1; for (let i = 12; i < s.segments.length; i += 12) put(ctx, glow, s.segments[i].x, s.segments[i].y, 1.05 * g); }
      for (const [s, trail] of pic.trails) streak(ctx, trail, skin(s.player.color).glow, BODY * girth(s), time);
    });
  });
  if (!game.snakes.size) sign(ctx, "Scan the code to join", f.w / 2, f.h / 2, 72);
  if (game.phase === "countdown") { ctx.font = face(620); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = "rgba(255,255,255,.14)"; ctx.fillText(String(Math.ceil(game.countdown)), f.w / 2, f.h / 2 + 220); }
  onMap(() => {
    light(() => (k < 0.55 ? dots : food)(ctx, game.food.filter(o => seen(v, o, 30)), v.fat, time));
    for (const c of game.crates) if (seen(v, c, 90)) crate(ctx, c, game.time, time, v.fat);
    for (const m of game.mines) if (seen(v, m, 60)) mine(ctx, m, game.time >= m.armed, time, v.fat);
  });
  const best = game.rankings()[0], leader = best?.bank > 0 ? best : null;
  const places = players.map(s => name(ctx, s, at(s.segments[0]), f, named(game.snakes.size, s), s === leader ? CROWN : 0, k));
  onMap(() => {
    // Who is on wheels is on top of the others, and throws a shadow on them.
    for (const top of [false, true]) for (const s of shown) if (s.riding === top) snake(ctx, s, game.time, time, k, v);
    for (const b of pic.puffs) { const t = (time - b.at) / SMOKE; ctx.globalAlpha = (1 - t) * 0.55; put(ctx, SPRITES.smoke(), b.x + b.vx * t, b.y + b.vy * t, b.size * (0.6 + 1.1 * t)); }
    ctx.globalAlpha = 1;
    light(() => {
      for (const b of game.beams) beam(ctx, b, v.fat);
      for (const b of game.bullets) if (b.gun !== "rocket") tracer(ctx, b, v.fat);
      for (const p of game.particles) spark(ctx, p, v.fat);
    });
    for (const b of game.bullets) if (b.gun === "rocket") rocket(ctx, b, time, v.fat);
    light(() => { for (const b of game.blasts) blast(ctx, b, 1 - b.life / BLAST_LIFE); for (const s of game.flares) flare(ctx, s, 1 - s.life / FLARE_LIFE); });
  });
  // Far away a player's head is a few pixels: a ring in their colour says which one is theirs.
  const ring = clamp((0.72 - k) / 0.12, 0, 1);
  players.forEach((s, i) => {
    const p = at(s.segments[0]), under = places[i], away = Math.max(30, AWAY * k * girth(s));
    if (ring > 0) {
      ctx.globalAlpha = ring; ctx.beginPath(); ctx.arc(p.x, p.y, 23, 0, TAU);
      ctx.lineWidth = 9; ctx.strokeStyle = "rgba(0,0,0,.8)"; ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = s.player.color; ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (s === leader) crown(ctx, p.x, p.y + (under ? away + 32 : -away));
    // What a box or the shop just gave: on the side of the head where the name isn't.
    const left = s.gotUntil - game.time;
    if (left > 0) {
      const rise = (1.6 - left) * 14, above = p.y - away - 4 - rise, beneath = p.y + away + 40 + rise;
      sign(ctx, s.got, clamp(p.x, 110, f.w - 110), (under && above > 150) || beneath > f.h - 12 ? above : beneath, 48, "center", "#ffd98a");
    }
  });
  minimap(ctx, game, f, v, alive, pic);
}
/** What flies when something is eaten, opened or hit. Anything else is a snake's own colour. */
const SPARKS: Record<string, string> = { "#f04a22": "#ffa43c", "#ffdb2e": "#ffc24a", "#ffe39a": "#ffd83d", "#fff": "#ffffff" };
const sparkTone = (color: string) => SPARKS[color] ?? berryTone(color);
/** Whether any of a snake is on the screen. */
function inView(v: View, s: SnakeState) {
  for (let i = 0; i < s.segments.length; i += 8) if (seen(v, s.segments[i], 50)) return true;
  return seen(v, s.segments[s.segments.length - 1], 50);
}

/** Black, with a little dust so that one can see oneself move, and around it a wall of red light that nobody survives. */
function ground(ctx: Ctx, game: SlitherEngine, v: View, time: number) {
  const W = game.width, H = game.height;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  // From far away the dust would be too fine to see: there a coarser one takes its place.
  const close = clamp((v.k - 0.5) / 0.35, 0, 1);
  for (const [size, strong] of [[DUST, close], [DUST * 2.6, 1 - close]]) {
    if (strong <= 0) continue;
    ctx.globalAlpha = strong;
    for (let tx = Math.max(0, Math.floor(v.x0 / size)); tx * size < Math.min(W, v.x1); tx++) for (let ty = Math.max(0, Math.floor(v.y0 / size)); ty * size < Math.min(H, v.y1); ty++) ctx.drawImage(dust(), tx * size, ty * size, size, size);
  }
  ctx.globalAlpha = 1; ctx.restore();
  const unit = Math.max(1, 0.8 / v.k), breath = 0.85 + 0.15 * Math.sin(time * 2.4);
  // The light falls inwards onto the ground, and the wall itself stands just outside of where heads end.
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const reach = 70 * unit, fall = (x0: number, y0: number, x1: number, y1: number, x: number, y: number, w: number, h: number) => { if (x > v.x1 || y > v.y1 || x + w < v.x0 || y + h < v.y0) return; const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, glass(WALL, 0.34 * breath)); g.addColorStop(0.3, glass(WALL, 0.11 * breath)); g.addColorStop(1, glass(WALL, 0)); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); };
  fall(0, 0, reach, 0, 0, 0, reach, H); fall(W, 0, W - reach, 0, W - reach, 0, reach, H); fall(0, 0, 0, reach, 0, 0, W, reach); fall(0, H, 0, H - reach, 0, H - reach, W, reach);
  ctx.lineJoin = "round";
  for (const [wide, tone] of [[26, glass(WALL, 0.16 * breath)], [13, glass(WALL, 0.35 * breath)], [6, WALL], [2, "#ffd9d2"]] as const) { const line = wide * unit, out = 3 * unit; ctx.lineWidth = line; ctx.strokeStyle = tone; ctx.strokeRect(INSET - out, INSET - out, W - 2 * INSET + 2 * out, H - 2 * INSET + 2 * out); }
  ctx.restore();
}

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
/** Berries with a light in them; a firefly for the large bite; and what is left of a snake, still glowing in its colour. They breathe, each in its own time. */
function food(ctx: Ctx, all: Orb[], fat: number, time: number) {
  for (const o of all) {
    const breath = 1 + 0.09 * Math.sin(time * 2.6 + o.phase * 5);
    if (o.value >= 5) { ctx.save(); ctx.translate(o.x + Math.sin(time * 1.7 + o.phase) * 2.5, o.y + Math.cos(time * 2.1 + o.phase) * 2.5); ctx.rotate(o.phase + 0.3 * Math.sin(time + o.phase)); put(ctx, SPRITES.firefly(Math.floor(time * 14 + o.phase * 3) % 2 === 0), 0, 0, fat * 1.15); ctx.restore(); }
    else put(ctx, o.value >= 2 ? SPRITES.piece(o.color) : SPRITES.bite(o.color), o.x, o.y, fat * breath * TASTY);
  }
}
/** The same food from far away, where a picture of a berry would be three pixels: a speck of light, quick to draw two thousand of. */
function dots(ctx: Ctx, all: Orb[], fat: number) {
  for (const o of all) put(ctx, SPRITES.dot(o.value >= 5 ? "#ffd83d" : o.value >= 2 ? skin(o.color).glow : berryTone(o.color)), o.x, o.y, (o.value >= 5 ? 1.6 : o.value >= 2 ? 1.5 : 1) * fat);
}

/** A steel box with light in its seams. It breathes, so it is found from far, and grows out of nothing when it is new. */
function crate(ctx: Ctx, c: Crate, now: number, time: number, fat: number) {
  const size = fat * Math.min(1, 0.2 + (now - c.born) / 0.35), breath = Math.sin(time * 3 + c.x);
  ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.24 + 0.14 * breath; put(ctx, SPRITES.glow("#ffb02e"), c.x, c.y, 1.5 * size); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  put(ctx, SPRITES.crate(), c.x, c.y, size);
}
/** A steel mine with spikes. Its light is the owner's colour, and blinks red once it is sharp. */
function mine(ctx: Ctx, m: Mine, sharp: boolean, time: number, fat: number) {
  const on = sharp && Math.sin(time * 9 + m.x) > 0, tone = on ? "#ff3020" : m.by.player.color;
  ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = on ? 0.6 : 0.28; put(ctx, SPRITES.glow(tone), m.x, m.y, 0.9 * fat); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  put(ctx, SPRITES.bomb(), m.x, m.y, fat); disc(ctx, m.x, m.y, 2.8 * fat, tone);
}

/** Light that a boosting snake leaves behind, thinner and weaker the older it is. */
function streak(ctx: Ctx, trail: (Point & { at: number })[], tone: string, half: number, time: number) {
  ctx.lineCap = "butt"; ctx.strokeStyle = tone;
  for (let i = 1; i < trail.length; i++) {
    const t = 1 - (time - trail[i].at) / TRAIL, a = trail[i - 1], b = trail[i];
    if (t <= 0 || Math.hypot(a.x - b.x, a.y - b.y) > 60) continue;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.globalAlpha = 0.26 * t; ctx.lineWidth = half * 2 * t; ctx.stroke(); ctx.globalAlpha = 0.5 * t; ctx.lineWidth = half * 0.6 * t; ctx.stroke();
  }
}
/** A shot of the blaster or a pellet of the shotgun: a short line of light. */
function tracer(ctx: Ctx, b: Bullet, fat: number) {
  const pellet = b.gun === "shotgun", tone = pellet ? "#ff8a1f" : "#27c8ff", back = pellet ? 0.03 : 0.05, wide = pellet ? 0.75 : 1;
  ctx.lineCap = "round";
  for (const [line, color, alpha, len] of [[11, tone, 0.28, 1], [5.5, tone, 0.8, 0.8], [2.4, "#ffffff", 1, 0.55]] as const) {
    ctx.globalAlpha = alpha; ctx.lineWidth = line * wide * fat; ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(b.x - b.vx * back * len, b.y - b.vy * back * len); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.globalAlpha = 0.5; put(ctx, SPRITES.glow(tone), b.x, b.y, (pellet ? 0.3 : 0.5) * fat);
}
/** The laser: white in the middle, red around it, there at once and gone in a moment. */
function beam(ctx: Ctx, b: Beam, fat: number) {
  const t = b.life / GUNS.laser.life, tone = "#ff2456";
  ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x2, b.y2);
  for (const [wide, color, alpha] of [[40, tone, 0.14], [20, tone, 0.32], [9, tone, 0.9], [3.6, "#ffffff", 1]] as const) { ctx.globalAlpha = alpha * t; ctx.lineWidth = wide * fat * (0.35 + 0.65 * t); ctx.strokeStyle = color; ctx.stroke(); }
  ctx.globalAlpha = t; put(ctx, SPRITES.glow(tone), b.x, b.y, 1.1); put(ctx, SPRITES.glow(tone), b.x2, b.y2, 0.8);
}
function rocket(ctx: Ctx, b: Bullet, time: number, fat: number) {
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vy, b.vx)); ctx.scale(fat, fat);
  const flame = 15 + 5 * Math.sin(time * 70);
  ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.7; put(ctx, SPRITES.glow("#ff7a1c"), -14, 0, 0.9); ctx.globalAlpha = 1;
  for (const [len, half, tone] of [[1, 3.6, "#ff6a12"], [0.62, 2.3, "#ffd24a"], [0.32, 1.3, "#ffffff"]] as const) { ctx.fillStyle = tone; ctx.beginPath(); ctx.moveTo(-10, -half); ctx.quadraticCurveTo(-12 - flame * len * 0.5, -half, -11 - flame * len, 0); ctx.quadraticCurveTo(-12 - flame * len * 0.5, half, -10, half); ctx.fill(); }
  ctx.globalCompositeOperation = "source-over"; put(ctx, SPRITES.missile(), 0, 0); ctx.restore();
}
/** A spark flies and draws a line behind it. */
function spark(ctx: Ctx, p: Spark, fat: number) {
  const t = clamp(p.life / 0.6, 0, 1); ctx.globalAlpha = t; ctx.lineCap = "round"; ctx.lineWidth = (1 + 1.8 * t) * fat; ctx.strokeStyle = sparkTone(p.color);
  ctx.beginPath(); ctx.moveTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06); ctx.lineTo(p.x, p.y + 0.01); ctx.stroke();
}
/** `t`: 0 as it goes off, 1 when it is over. A flash, a ball of fire that grows and cools, and a ring that runs ahead of it. */
function blast(ctx: Ctx, b: Blast, t: number) {
  const grow = 1 - (1 - t) ** 3, r = b.reach * (0.4 + 0.75 * grow), a = (1 - t) ** 1.3;
  ctx.globalAlpha = a * 0.8; put(ctx, SPRITES.glow("#ff7a1c"), b.x, b.y, b.reach / 50 * 2.6);
  const fire = ctx.createRadialGradient(b.x, b.y, r * 0.5 * t, b.x, b.y, r);
  fire.addColorStop(0, t < 0.35 ? "#ffffff" : "#ffb43c"); fire.addColorStop(0.35, "#ffc04a"); fire.addColorStop(0.7, "#e8480f"); fire.addColorStop(1, "rgba(120,20,0,0)");
  ctx.globalAlpha = a; ctx.fillStyle = fire; ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TAU); ctx.fill();
  ctx.lineWidth = 9 * (1 - t) + 0.5; ctx.strokeStyle = "#ffd9a0"; ctx.globalAlpha = a * 0.8; ctx.beginPath(); ctx.arc(b.x, b.y, b.reach * (0.3 + 1.25 * grow), 0, TAU); ctx.stroke();
}
/** Where a snake ended: a flash in its colour and two rings. */
function flare(ctx: Ctx, s: Flare, t: number) {
  const grow = 1 - (1 - t) ** 3, tone = skin(s.color).glow, size = s.big ? 1 : 0.6;
  ctx.globalAlpha = (1 - t) ** 2; put(ctx, SPRITES.glow("#ffffff"), s.x, s.y, 2.4 * size * (1 - t * 0.5)); put(ctx, SPRITES.glow(tone), s.x, s.y, 4.6 * size);
  ctx.strokeStyle = tone; for (const [reach, wide] of [[120, 10], [74, 5]]) { ctx.globalAlpha = (1 - t) * 0.9; ctx.lineWidth = wide * (1 - t) + 0.4; ctx.beginPath(); ctx.arc(s.x, s.y, (12 + reach * grow) * size, 0, TAU); ctx.stroke(); }
}

/**
 * A snake as seen from above: its hide (textures.ts), piece by piece from the tail to the head, so that a snake that crosses itself can be told apart.
 * The body is exactly as thick as it hits; only the last pieces thin out into a tail. `now`: the engine's time.
 */
function snake(ctx: Ctx, s: SnakeState, now: number, time: number, k: number, v: View) {
  const p = s.segments, last = p.length - 1, look = skin(s.player.color), g = girth(s), half = BODY * g, thin = Math.min(TAIL, last), head = p[0], hides = hide(s.player.color);
  const path = () => { ctx.beginPath(); ctx.moveTo(head.x, head.y); for (let i = 1; i <= last; i++) ctx.lineTo(p[i].x, p[i].y); };
  // What ends soon blinks first.
  const still = (seconds: number) => seconds > 1.5 || (seconds > 0 && Math.sin(time * 20) > 0), fast = boosts(s);
  if (fast) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.34; for (let i = 0; i <= last; i += 4) if (seen(v, p[i], 60)) put(ctx, SPRITES.glow(look.glow), p[i].x, p[i].y, 0.78 * g); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; }
  if (s.riding && last > 0) { ctx.save(); ctx.translate(5 * g, 8 * g); path(); ctx.lineCap = ctx.lineJoin = "round"; ctx.lineWidth = half * 2.3; ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.stroke(); ctx.restore(); }
  if (still(s.riding ? Math.max(0.01, s.wheels) : 0)) wheels(ctx, p, last, time, g);
  const m = ctx.getTransform(), need = m.a * g, each = k < 0.5 ? 3 : k < 0.9 ? 2 : 1;
  for (let i = Math.floor(last / each) * each; i >= 0; i -= each) {
    if (!seen(v, p[i], 40)) continue;
    const a = p[Math.max(0, i - 1)], b = p[Math.min(last, i + Math.min(each, MOST))], d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < 0.01) continue; // A piece that has just grown still lies on the one before it.
    const cos = (b.x - a.x) / d * m.a, sin = (b.y - a.y) / d * m.a, t = Math.min(1, (last - i + 0.6) / thin);
    ctx.setTransform(cos, sin, -sin, cos, p[i].x * m.a + m.e, p[i].y * m.a + m.f);
    wrap(ctx, hides, i, each, half * (0.16 + 0.84 * Math.sin(t * Math.PI / 2)), need);
  }
  ctx.setTransform(m);
  // Boosting, light runs down the body.
  if (fast && last > 4) { path(); ctx.globalCompositeOperation = "lighter"; ctx.setLineDash([12 * g, 34 * g]); ctx.lineDashOffset = -time * 260; ctx.lineCap = "round"; ctx.strokeStyle = mix(look.glow, "#ffffff", 0.5); ctx.globalAlpha = 0.35; ctx.lineWidth = half * 0.9; ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; }
  // Shot: the whole snake lights up for a moment.
  const hurt = 1 - (now - s.hurtAt) / 0.16;
  if (hurt > 0 && hurt <= 1 && last > 0) { path(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = ctx.lineJoin = "round"; ctx.lineWidth = half * 1.7; ctx.strokeStyle = "#ffffff"; ctx.globalAlpha = 0.55 * hurt; ctx.stroke(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; }
  // Mines wait at the end of the tail, where they will be dropped.
  if (s.mines > 0) put(ctx, SPRITES.bomb(), p[last].x, p[last].y, 0.55 * g);
  ctx.save(); ctx.translate(head.x, head.y); ctx.rotate(s.angle); ctx.scale(g * HEAD, g * HEAD);
  // The tongue comes out now and then.
  const flick = (time * 0.9 + s.player.name.length * 0.23 + (s.player.color.charCodeAt(2) % 7) * 0.13) % 1;
  if (k >= 0.6 && flick < 0.22) {
    const out = Math.sin(flick / 0.22 * Math.PI) * 9;
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.quadraticCurveTo(13 + out * 0.6, Math.sin(time * 40) * 1.2, 13 + out, 0); ctx.lineTo(16.4 + out, -2.3); ctx.moveTo(13 + out, 0); ctx.lineTo(16.4 + out, 2.3);
    ctx.lineCap = "round"; ctx.lineWidth = 1.25; ctx.strokeStyle = "#ff3a5c"; ctx.stroke();
  }
  put(ctx, SPRITES.head(s.player.color), 0, 0);
  if (s.shots > 0 || now - s.firedAt < 0.25) gun(ctx, s, now);
  ctx.restore();
  // The magnet pulls: rings that close in on the head.
  if (still(s.magnet)) for (let n = 0; n < 3; n++) {
    const r = (62 - ((time * 44 + n * 16) % 48)) * g;
    ctx.beginPath(); ctx.arc(head.x, head.y, r, 0, TAU); ctx.lineWidth = 2.4; ctx.strokeStyle = `rgba(255,110,150,${clamp(1 - Math.abs(r / g - 36) / 27, 0, 1) * 0.75})`; ctx.stroke();
  }
  // The shield: a bubble of glass around the head.
  if (s.shield > 0) {
    const r = 25 * g, glassy = ctx.createRadialGradient(head.x, head.y, r * 0.5, head.x, head.y, r), strong = Math.min(1, s.shield / 0.5);
    glassy.addColorStop(0, "rgba(90,200,255,0)"); glassy.addColorStop(0.78, `rgba(90,200,255,${0.2 * strong})`); glassy.addColorStop(1, `rgba(200,240,255,${0.85 * strong})`);
    ctx.fillStyle = glassy; ctx.beginPath(); ctx.arc(head.x, head.y, r, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(head.x, head.y, r - 4, -2.5, -1.3); ctx.lineCap = "round"; ctx.lineWidth = 2.4; ctx.strokeStyle = `rgba(255,255,255,${0.8 * strong})`; ctx.stroke();
  }
}
/** The gun on the head: it jumps back with every shot, and fire comes out of it for a moment. The context stands on the head and looks where it looks. */
function gun(ctx: Ctx, s: SnakeState, now: number) {
  const since = now - s.firedAt, heavy = s.gun !== "blaster", kick = since >= 0 && since < 0.28 ? (1 - since / 0.28) ** 2 * (heavy ? 8 : 3.5) : 0, x = 8 - kick;
  ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.beginPath(); ctx.ellipse(x, 1.6, 15, 5.2, 0, 0, TAU); ctx.fill();
  put(ctx, SPRITES.gun(s.gun), x, 0);
  if (since < 0 || since > 0.09) return;
  const t = 1 - since / 0.09, mouth = x + MOUTH[s.gun], tone = s.gun === "laser" ? "#ff2456" : s.gun === "blaster" ? "#27c8ff" : "#ff8a1f", long = (heavy ? 26 : 16) * t;
  ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = t; put(ctx, SPRITES.glow(tone), mouth + 4, 0, heavy ? 1.3 : 0.8);
  for (const [len, color] of [[1, tone], [0.55, "#ffffff"]] as const) { ctx.fillStyle = color; ctx.beginPath(); for (const [a, d] of [[0, 1], [0.35, 0.4], [0.7, 0.62], [1.5, 0.22], [-1.5, 0.22], [-0.7, 0.62], [-0.35, 0.4]]) ctx.lineTo(mouth + Math.cos(a) * d * long * len, Math.sin(a) * d * long * len); ctx.closePath(); ctx.fill(); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}

/** Tyres at both sides of the body, seen from above, on an axle under it. Their tread runs while they turn. */
function wheels(ctx: Ctx, p: Point[], last: number, time: number, g: number) {
  for (let i = 5; i < last; i += Math.round(9 * g)) {
    const dx = p[i - 1].x - p[i + 1].x, dy = p[i - 1].y - p[i + 1].y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, out = (BODY + 4.4) * g;
    ctx.lineCap = "butt"; ctx.beginPath(); ctx.moveTo(p[i].x + uy * out, p[i].y - ux * out); ctx.lineTo(p[i].x - uy * out, p[i].y + ux * out); ctx.lineWidth = 3 * g; ctx.strokeStyle = "#7d8790"; ctx.stroke();
    for (const sideways of [-1, 1]) {
      const cx = p[i].x - uy * out * sideways, cy = p[i].y + ux * out * sideways, tyre = (wide: number, tone: string) => { ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(cx - ux * 3.6 * g, cy - uy * 3.6 * g); ctx.lineTo(cx + ux * 3.6 * g, cy + uy * 3.6 * g); ctx.lineWidth = wide * g; ctx.strokeStyle = tone; ctx.stroke(); };
      tyre(8, "#5b646d"); tyre(6.8, "#1d2126"); ctx.lineCap = "butt"; ctx.beginPath();
      for (let n = 0; n < 4; n++) { const along = (-5 + ((time * 26 + n * 2.8) % 11.2) * 0.9) * g, w = 2.8 * g; ctx.moveTo(cx + ux * along + uy * w, cy + uy * along - ux * w); ctx.lineTo(cx + ux * along - uy * w, cy + uy * along + ux * w); }
      ctx.lineWidth = 1.1 * g; ctx.strokeStyle = "#87919b"; ctx.stroke();
    }
  }
}

const sides = new WeakMap<SnakeState, boolean>();
/** The name above or below the head, and which of the two. `p`: the head on the screen. The snakes are drawn over it: a name never hides one. */
function name(ctx: Ctx, s: SnakeState, p: Point, f: Field, shown: boolean, crowned: number, k: number): boolean {
  const under = below(sides.get(s) ?? false, s.angle, p.y, 210, f.h), away = Math.max(30, AWAY * k * girth(s));
  sides.set(s, under);
  if (!shown) return under;
  const { text, half } = label(ctx, s.player.name, 320);
  sign(ctx, text, clamp(p.x, half, f.w - half), under ? p.y + away + crowned + 36 : p.y - away - crowned, 48);
  return under;
}
/** `y`: its lower edge. */
function crown(ctx: Ctx, x: number, y: number) {
  ctx.beginPath(); [[-22, 0], [-22, -27], [-10, -14], [0, -32], [10, -14], [22, -27], [22, 0]].forEach(([dx, dy]) => ctx.lineTo(x + dx, y + dy)); ctx.closePath();
  const gold = ctx.createLinearGradient(x, y - 32, x, y); gold.addColorStop(0, "#fff0a0"); gold.addColorStop(0.5, "#f3c233"); gold.addColorStop(1, "#b7791a");
  ctx.lineJoin = "round"; ctx.lineWidth = 5; ctx.strokeStyle = "#1a1204"; ctx.stroke(); ctx.fillStyle = gold; ctx.fill();
}

/** The whole map, small, in the corner: boxes, wild snakes as dots, players in their colour, and what the screen shows. Gone when the screen shows all of it anyway, and only a shadow while a player is under it: nobody may be lost there. */
function minimap(ctx: Ctx, game: SlitherEngine, f: Field, v: View, alive: SnakeState[], pic: Picture) {
  const w = 290, m = w / game.width, h = game.height * m, x = f.w - w - 40, y = f.h - h - 40;
  const under = alive.some(s => !s.bot && (s.segments[0].x - v.x0) * v.k > x - 70 && (s.segments[0].y - v.y0) * v.k > y - 70);
  pic.small += ((under ? 0.16 : 1) - pic.small) * 0.12;
  const show = clamp((v.k / far(f, game) - 1.12) / 0.25, 0, 1) * pic.small;
  if (show <= 0) return;
  ctx.save(); ctx.globalAlpha = show; ctx.translate(x, y);
  ctx.beginPath(); ctx.roundRect(0, 0, w, h, 8); ctx.fillStyle = "rgba(10,12,16,.78)"; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,60,45,.75)"; ctx.stroke(); ctx.clip();
  ctx.fillStyle = "#ffb02e"; for (const c of game.crates) ctx.fillRect(c.x * m - 3, c.y * m - 3, 6, 6);
  for (const s of alive) if (s.bot) disc(ctx, s.segments[0].x * m, s.segments[0].y * m, 2.8, "rgba(205,205,200,.75)");
  ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.strokeRect(v.x0 * m, v.y0 * m, (v.x1 - v.x0) * m, (v.y1 - v.y0) * m);
  for (const s of alive) if (!s.bot) { disc(ctx, s.segments[0].x * m, s.segments[0].y * m, 7.5, "#ffffff"); disc(ctx, s.segments[0].x * m, s.segments[0].y * m, 5.4, s.player.color); }
  ctx.restore();
}
