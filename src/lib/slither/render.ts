import type { SnakeState } from "../../types/socket";
import { fitted, widthOf, write } from "../../look/canvas.ts";
import { GROUNDS, HOT, INK, PAPER, TAB } from "../../look/grounds.ts";
import { RULES, type Orb, type SlitherEngine } from "./engine";
import { below, BODY, COUNT, EDGE, field, FRAME, INSET, LAWN, list, named, type Field } from "./look.ts";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2, LINE = 3.4;
/** From a head to its name, and the height of the crown between them. */
const AWAY = 30, CROWN = 38;

/** Measuring letters is slow, so what fits is measured once a second (the font may arrive late). */
const fits = new Map<string, { text: string; size: number }>(); let measured = -1;
const signs = new Map<string, { text: string; half: number }>();
function text(ctx: Ctx, name: string, x: number, y: number, size: number, room: number, align: CanvasTextAlign = "left") {
  const key = `${size} ${room} ${name}`; let fit = fits.get(key);
  if (!fit) fits.set(key, fit = fitted(name, room, size, (t, s) => widthOf(ctx, t, s)));
  write(ctx, fit.text, x, y, fit.size, { align });
}

export function renderSlither(ctx: Ctx, game: SlitherEngine, W: number, H: number, time: number) {
  const u = Math.min(W / 1920, H / 1080), w = W / u, h = H / u;
  if (Math.floor(time) !== measured) { measured = Math.floor(time); fits.clear(); signs.clear(); }
  ctx.save();
  ctx.scale(u, u);
  ctx.fillStyle = GROUNDS.snake; ctx.fillRect(0, 0, w, h);
  if (game.phase !== "finished") { // The results have the screen to themselves (components/slither-results.tsx).
    const f = field(w, h, game);
    side(ctx, game); lawn(ctx, game, f, time);
    const news = game.phase === "playing" ? game.feed[0] : undefined;
    if (news) text(ctx, news.text, f.x - FRAME, f.y + f.h + FRAME + 66, 48, f.w + 2 * FRAME);
  }
  ctx.restore();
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

function lawn(ctx: Ctx, game: SlitherEngine, f: Field, time: number) {
  const { k } = f, alive = [...game.snakes.values()].filter(s => !s.isDead), inset = INSET * k;
  ctx.fillStyle = INK; ctx.fillRect(f.x - FRAME, f.y - FRAME, f.w + 2 * FRAME, f.h + 2 * FRAME);
  ctx.save();
  ctx.translate(f.x, f.y); ctx.beginPath(); ctx.rect(inset, inset, f.w - 2 * inset, f.h - 2 * inset); ctx.clip();
  ctx.fillStyle = LAWN; ctx.fillRect(0, 0, f.w, f.h);
  if (!game.snakes.size) write(ctx, "Scan the code to join", f.w / 2, f.h / 2, 72, { align: "center" });
  if (game.phase === "countdown") write(ctx, String(Math.ceil(game.countdown)), f.w / 2, f.h / 2 + 220, 620, { align: "center", color: COUNT });
  ctx.save(); ctx.scale(k, k); food(ctx, game.food); ctx.restore();
  const best = game.rankings()[0], leader = best?.bank > 0 ? best : null, places = alive.map(s => name(ctx, s, f, named(game.snakes.size, s), s === leader ? CROWN : 0));
  ctx.save(); ctx.scale(k, k);
  for (const s of alive) snake(ctx, s, time);
  for (const p of game.particles) disc(ctx, p.x, p.y, 3.5 * Math.max(0, p.life / 0.7), isPlayer(game, p.color) ? p.color : HOT);
  ctx.restore();
  alive.forEach((s, i) => { if (s === leader) crown(ctx, s.segments[0].x * k, s.segments[0].y * k + (places[i] ? AWAY + 32 : -AWAY)); });
  ctx.restore();
}
const isPlayer = (game: SlitherEngine, color: string) => { for (const s of game.snakes.values()) if (s.player.color === color) return true; return false; };

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
/** Many discs in one go. */
function discs(ctx: Ctx, all: Orb[], r: number, fill: string) {
  ctx.beginPath(); for (const o of all) { ctx.moveTo(o.x + r, o.y); ctx.arc(o.x, o.y, r, 0, TAU); }
  ctx.fillStyle = fill; ctx.fill();
}
/** Crumbs, apples, and what is left of a snake in its colour. */
function food(ctx: Ctx, all: Orb[]) {
  const crumbs: Orb[] = [], apples: Orb[] = [], left: Orb[] = [], colors = new Map<string, Orb[]>();
  for (const o of all) {
    if (o.value < 2) crumbs.push(o); else if (o.value >= 5) apples.push(o);
    else { left.push(o); const same = colors.get(o.color); if (same) same.push(o); else colors.set(o.color, [o]); }
  }
  discs(ctx, crumbs, 4.2, HOT);
  discs(ctx, left, 7, INK); for (const [color, some] of colors) discs(ctx, some, 4.2, color);
  ctx.beginPath(); for (const { x, y } of apples) { ctx.moveTo(x, y - 9); ctx.quadraticCurveTo(x + 1, y - 17, x + 8, y - 18); }
  ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.strokeStyle = INK; ctx.stroke();
  discs(ctx, apples, 11.5, INK); discs(ctx, apples, 8, HOT);
}

/** One plain line with an outline. It is drawn in pieces from the tail to the head, so that a snake that crosses itself can be told apart. Every piece begins under the one before: no gaps. */
function snake(ctx: Ctx, s: SnakeState, time: number) {
  const p = s.segments, last = p.length - 1, color = s.player.color, inside = BODY - LINE, piece = 14;
  const line = (from: number, to: number, wide: number, style: string) => {
    ctx.beginPath(); ctx.moveTo(p[from].x, p[from].y); for (let i = from + 1; i <= to; i++) ctx.lineTo(p[i].x, p[i].y);
    ctx.lineWidth = wide; ctx.strokeStyle = style; ctx.stroke();
  };
  ctx.lineCap = "butt"; ctx.lineJoin = "round";
  disc(ctx, p[last].x, p[last].y, BODY, INK); disc(ctx, p[last].x, p[last].y, inside, color);
  for (let to = last; to > 0; to -= piece) {
    const from = Math.max(0, to - piece);
    line(from, Math.min(last, to + 1), BODY * 2, INK); line(from, Math.min(last, to + 2), inside * 2, color);
  }
  if (s.isBoosting && s.targetLength > RULES.initialLength + 1) { ctx.setLineDash([9, 9]); line(0, last, 3, INK); ctx.setLineDash([]); }
  const head = p[0];
  ctx.save(); ctx.translate(head.x, head.y); ctx.rotate(s.angle);
  disc(ctx, 0, 0, BODY, INK); disc(ctx, 0, 0, inside, color);
  for (const y of [-4.2, 4.2]) { disc(ctx, 2.2, y, 4.1, PAPER); disc(ctx, 3.9, y, 2.1, INK); }
  ctx.restore();
  if (s.shield > 0) {
    ctx.setLineDash([9, 7]); ctx.lineDashOffset = -time * 12; ctx.lineWidth = 3; ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.arc(head.x, head.y, 21, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }
}

const sides = new WeakMap<SnakeState, boolean>();
/** The name above or below the head, and which of the two. The snakes are drawn over it: a name never hides one. */
function name(ctx: Ctx, s: SnakeState, f: Field, shown: boolean, crowned: number): boolean {
  const x = s.segments[0].x * f.k, y = s.segments[0].y * f.k, under = below(sides.get(s) ?? false, s.angle, y, 130, f.h);
  sides.set(s, under);
  if (!shown) return under;
  let sign = signs.get(s.player.name);
  if (!sign) { const { text } = fitted(s.player.name, 320, 48, (t, z) => widthOf(ctx, t, z)); signs.set(s.player.name, sign = { text, half: widthOf(ctx, text, 48) / 2 + 14 }); }
  write(ctx, sign.text, Math.max(sign.half, Math.min(f.w - sign.half, x)), under ? y + AWAY + crowned + 36 : y - AWAY - crowned, 48, { align: "center" });
  return under;
}
/** `y`: its lower edge. */
function crown(ctx: Ctx, x: number, y: number) {
  ctx.beginPath(); [[-22, 0], [-22, -27], [-10, -14], [0, -32], [10, -14], [22, -27], [22, 0]].forEach(([dx, dy]) => ctx.lineTo(x + dx, y + dy)); ctx.closePath();
  ctx.lineJoin = "round"; ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.fillStyle = TAB; ctx.fill(); ctx.stroke();
}
