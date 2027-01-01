import { box, widthOf, write } from "../../look/canvas.ts";
import { face, GROUNDS, HOT, INK, OFF, PAPER } from "../../look/grounds.ts";
import { PONG, type Paddle, type PongEngine, type Side } from "./engine.ts";
import type { PongLook } from "./look.ts";

type Ctx = CanvasRenderingContext2D;
const SIDES = ["left", "right"] as const;
/** Outlines, in units of a 1920 x 1080 picture like all lengths here; the engine's lengths are `k` of them each. */
const WALL = 14, LINE = 10;

const unit = (W: number, H: number) => Math.min(W / 1920, H / 1080);
/**
 * How wide the court is for the engine on a screen of this shape. It is the shape the court had when there was a bar above
 * it, so the ball needs as long from paddle to paddle as it always did.
 */
export function courtWidth(W: number, H: number) { const k = unit(W, H); return (W / k - 32) / (H / k - 111) * PONG.height; }

/** Where the court is on a screen of `w` x `h` units: its walls are the edges of this rectangle. */
export interface Court { x: number; y: number; w: number; h: number; k: number }
export function boxCourt(w: number, h: number, width: number): Court {
  const top = 186, k = Math.min((h - top - 56) / PONG.height, (w - 180) / width);
  return { x: (w - width * k) / 2, y: top, w: width * k, h: PONG.height * k, k };
}
/** Giant letters: the whole width of the screen, between a line under the room code and one at the bottom. */
export function wideCourt(w: number, h: number, width: number): Court {
  const top = 84 + LINE, k = Math.min((h - top - LINE) / PONG.height, w / width);
  return { x: (w - width * k) / 2, y: h - LINE - PONG.height * k, w: width * k, h: PONG.height * k, k };
}
/**
 * A paddle on the court. Its front, its top and its bottom are where it hits; it is only thicker than in the engine
 * towards the edge, behind its front.
 */
export function paddleBox(g: PongEngine, side: Side, i: number, k: number, thick: number) {
  const front = side === "left" ? PONG.margin + PONG.paddleW : g.width - PONG.margin - PONG.paddleW;
  return { x: side === "left" ? front * k - thick : front * k, y: g[side].paddles[i].y * k, w: thick, h: g.zone(side, i)[2] * k };
}
/** Seconds until the first serve of a game; 0 when nobody has to be told. */
export const countdown = (g: PongEngine) => g.phase === "serve" && g.left.score + g.right.score === 0 ? Math.ceil(g.timer / 60) : 0;
/** What stands on the court after a game, and who plays next. */
export function verdict(g: PongEngine): [string, string] {
  const free = 4 - (g.left.paddles.length + g.right.paddles.length) || 2, next = g.queue.slice(0, free).map(p => p.name);
  return [`${g.winnerName} ${g.winner && g[g.winner].paddles.length > 1 ? "win" : "wins"}!`,
    next.length ? `Next in ${Math.max(1, Math.ceil(g.timer / 60))}: ${next.join(" & ")}` : "Tap Rematch on your phone"];
}

export function renderPong(ctx: Ctx, g: PongEngine, W: number, H: number, look: PongLook) {
  const u = unit(W, H), w = W / u, h = H / u;
  ctx.save();
  ctx.scale(u, u);
  ctx.fillStyle = look === "original" ? NIGHT : GROUNDS.pong; ctx.fillRect(0, 0, w, h);
  if (look === "original") renderOriginal(ctx, g, w, h, u); else if (look === "letters") renderLetters(ctx, g, w, h); else renderBox(ctx, g, w, h);
  ctx.restore();
}

/** The standard look: a cream board with the scores above it. */
function renderBox(ctx: Ctx, g: PongEngine, w: number, h: number) {
  const c = boxCourt(w, h, g.width);
  box(ctx, c.x - WALL, c.y - WALL, c.w + 2 * WALL, c.h + 2 * WALL, PAPER, WALL);
  write(ctx, String(g.left.score), w / 2 - 90, 140, 160, { align: "right" });
  write(ctx, String(g.right.score), w / 2 + 90, 140, 160);
  ctx.save();
  ctx.translate(c.x, c.y); ctx.beginPath(); ctx.rect(0, 0, c.w, c.h); ctx.clip();
  if (g.phase === "over" && g.winner) result(ctx, g, c);
  else {
    const count = countdown(g);
    middle(ctx, c, count ? c.h / 2 + 60 : 28);
    if (count) write(ctx, String(count), c.w / 2, c.h / 2 - 70, 300, { align: "center" });
    halves(ctx, g, c); names(ctx, g, c, 48, 60, c.w / 2 - 228); paddles(ctx, g, c, 48); ball(ctx, g, c);
  }
  ctx.restore();
}

/** The middle line from `from` down. It begins and ends with a whole dash. */
function middle(ctx: Ctx, c: Court, from: number) {
  const long = c.h - 28 - from, n = Math.round((long + 28) / 60);
  ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.lineCap = "round"; ctx.setLineDash([32, (long - 32 * n) / (n - 1)]);
  ctx.beginPath(); ctx.moveTo(c.w / 2, from); ctx.lineTo(c.w / 2, from + long); ctx.stroke(); ctx.setLineDash([]);
}
/** Partners: a short line where one half ends and the other begins. */
function halves(ctx: Ctx, g: PongEngine, c: Court) {
  ctx.fillStyle = INK;
  for (const side of SIDES) if (g[side].paddles.length === 2) ctx.fillRect(side === "left" ? 0 : c.w - 56, c.h / 2 - 4, 56, 8);
}
/** The ball lies against this paddle, where its name would be. */
const serves = (g: PongEngine, side: Side, i: number) => g.serving?.side === side && g.serving.i === i;
/** Beside the paddles, on the side of the court. */
function names(ctx: Ctx, g: PongEngine, c: Court, thick: number, size: number, room: number) {
  for (const side of SIDES) g[side].paddles.forEach((p, i) => {
    const b = paddleBox(g, side, i, c.k, thick), left = side === "left", off = 26 + (serves(g, side, i) ? 2 * PONG.ball * c.k + LINE : 0);
    write(ctx, p.name, left ? b.x + b.w + off : b.x - off, b.y + b.h / 2 + size * 0.35, size, { align: left ? "left" : "right", room });
  });
}
/** The one that has just hit the ball turns white for a moment. */
function hit(g: PongEngine, side: Side, p: Paddle, i: number) {
  const far = (q: Paddle, j: number) => Math.abs(q.y + g.zone(side, j)[2] / 2 - g.ball.y);
  return g.flash[side] > 0.6 && g[side].paddles.every((q, j) => j === i || far(q, j) >= far(p, i));
}
function paddles(ctx: Ctx, g: PongEngine, c: Court, thick: number) {
  for (const side of SIDES) g[side].paddles.forEach((p, i) => { const b = paddleBox(g, side, i, c.k, thick); box(ctx, b.x, b.y, b.w, b.h, p.away ? OFF : hit(g, side, p, i) ? PAPER : p.color, LINE); });
}
/** The red-orange part is exactly what hits; its outline lies around it and meets the outlines of the paddles and walls. */
function ball(ctx: Ctx, g: PongEngine, c: Court) {
  const x = g.ball.x * c.k, y = g.ball.y * c.k, r = PONG.ball * c.k;
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, r + LINE, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = HOT; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
/** The winners' half of the court in their colours. */
function winners(ctx: Ctx, g: PongEngine, c: Court) {
  const won = g[g.winner!].paddles, x = g.winner === "left" ? -c.x : c.w / 2; // up to the edge of the screen; the box cuts it off
  won.forEach((p, i) => { ctx.fillStyle = p.color; ctx.fillRect(x, i * c.h / won.length, c.w / 2 + c.x, c.h / won.length); });
}
function result(ctx: Ctx, g: PongEngine, c: Court) {
  const [title, hint] = verdict(g);
  winners(ctx, g, c);
  write(ctx, title, c.w / 2, c.h / 2 - 50, 170, { align: "center", room: c.w - 120 });
  write(ctx, hint, c.w / 2, c.h / 2 + 84, 60, { align: "center", room: c.w - 120 });
}

// ── Giant letters ────────────────────────────────────────────────────────────
const THICK = 64;
/** From the middle line to a figure: without the line, 1 and 2 would read as 12. */
const GAP = 64;
/** The room a score has on its half: from the paddle, and the longest name beside one, to the middle. */
export const scoreRoom = (c: Court, name: number) => c.w / 2 - GAP - (PONG.margin + PONG.paddleW) * c.k - (name ? name + 26 : 0) - 44;

/** The score is the court. Names stand on the paddles if all of them fit there, or else beside them, and the letters make room. */
function renderLetters(ctx: Ctx, g: PongEngine, w: number, h: number) {
  const c = wideCourt(w, h, g.width), over = g.phase === "over" && g.winner !== null, count = countdown(g);
  ctx.save(); ctx.translate(c.x, c.y);
  if (over) winners(ctx, g, c);
  const all = SIDES.flatMap(side => g[side].paddles.map((p, i) => ({ name: p.name, len: g.zone(side, i)[2] * c.k })));
  const on = all.every(p => widthOf(ctx, p.name, 48) <= p.len - 2 * LINE - 12), beside = on || over ? 0 : Math.max(...all.map(p => Math.min(NAME, widthOf(ctx, p.name, 48))));
  if (count) giant(ctx, [String(count)], [c.w / 2], c.h / 2, c.w / 2, c.h * 0.8);
  else {
    const room = over ? c.w / 2 - 200 : scoreRoom(c, beside), at = c.w / 2 - GAP - room / 2;
    giant(ctx, [String(g.left.score), String(g.right.score)], [at, c.w - at], over ? c.h * 0.32 : c.h / 2, room, over ? c.h * 0.46 : c.h * 0.84);
  }
  if (over) {
    const [title, hint] = verdict(g);
    write(ctx, title, c.w / 2, c.h * 0.74, 150, { align: "center", room: 1220 }); write(ctx, hint, c.w / 2, c.h * 0.74 + 100, 60, { align: "center", room: 1220 });
  } else {
    if (!count) middle(ctx, c, 28);
    halves(ctx, g, c); if (!on) names(ctx, g, c, THICK, 48, NAME);
    paddles(ctx, g, c, THICK); if (on) onPaddles(ctx, g, c);
    ball(ctx, g, c);
  }
  ctx.restore();
  ctx.fillStyle = INK; ctx.fillRect(0, c.y - LINE, w, LINE); ctx.fillRect(0, c.y + c.h, w, LINE);
}
/** The longest a name may be beside a paddle; sixteen letters fit. */
const NAME = 470;
/** Figures of the same size, each in the middle of its place `x`, as large as `room` and `tall` allow. */
function giant(ctx: Ctx, texts: string[], x: number[], y: number, room: number, tall: number) {
  ctx.font = face(100); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  const at = texts.map(t => ctx.measureText(t)), size = Math.min(...at.map(m => Math.min(room / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight), tall / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent))));
  ctx.font = face(100 * size); ctx.lineJoin = "round"; ctx.lineWidth = 2 * LINE; ctx.strokeStyle = INK; ctx.fillStyle = PAPER;
  texts.forEach((t, i) => {
    const m = at[i], left = x[i] + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2 * size, base = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 * size;
    ctx.strokeText(t, left, base); ctx.fillText(t, left, base);
  });
}
function onPaddles(ctx: Ctx, g: PongEngine, c: Court) {
  for (const side of SIDES) g[side].paddles.forEach((p, i) => {
    const b = paddleBox(g, side, i, c.k, THICK);
    ctx.save(); ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.rotate(-Math.PI / 2); write(ctx, p.name, 0, 17, 48, { align: "center" }); ctx.restore();
  });
}

// ── Original ─────────────────────────────────────────────────────────────────
const NIGHT = "#0d0d1a", WHITE = (alpha: number) => `rgba(255,255,255,${alpha})`, FONT = "Inter, system-ui, sans-serif";

/** The court as PongArena first had it: dark, thin glowing paddles, a dashed line and the score at the top. Drawn in the engine's own lengths, so everything is exactly where it hits. */
function renderOriginal(ctx: Ctx, g: PongEngine, w: number, h: number, u: number) {
  const c = wideCourt(w, h, g.width), W = g.width, H = PONG.height, glow = c.k * u; // a shadow doesn't grow with the scale
  const text = (s: string, x: number, y: number, size: number, color: string, room?: number, weight = 800) => { ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.fillText(s, x, y, room); };
  ctx.fillStyle = WHITE(0.3); ctx.fillRect(0, c.y - 4, w, 4); ctx.fillRect(0, c.y + c.h, w, 4); // the walls
  ctx.save(); ctx.translate(c.x, c.y); ctx.scale(c.k, c.k); ctx.textBaseline = "alphabetic";
  if (g.phase === "over" && g.winner) {
    const [title, hint] = verdict(g); ctx.textAlign = "center";
    text(title, W / 2, H / 2 - 60, 84, g[g.winner].paddles[0].color, W - 80, 900);
    text(`${g.left.score} – ${g.right.score}`, W / 2, H / 2 + 20, 56, "#ffffff");
    text(hint, W / 2, H / 2 + 90, 32, WHITE(0.8), W - 80, 700);
    ctx.restore(); return;
  }
  const count = countdown(g);
  ctx.strokeStyle = WHITE(0.25); ctx.lineWidth = 3; ctx.setLineDash([10, 10]);
  ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke(); ctx.setLineDash([]);
  for (const side of SIDES) {
    const team = g[side], left = side === "left", dir = left ? -1 : 1, x = left ? PONG.margin : W - PONG.margin - PONG.paddleW;
    ctx.textAlign = left ? "right" : "left";
    text(String(team.score), W / 2 + dir * 40, 84, 84, WHITE(0.55 + 0.45 * g.flash[side]), undefined, 900);
    // One against one the names stand beside the score, in teams beside the paddles.
    if (!g.teams) text(team.paddles[0].name, W / 2 + dir * (70 + 52 * String(team.score).length), 78, 32, team.paddles[0].color, W / 2 - 230);
    team.paddles.forEach((p, i) => {
      const [top, bottom, len] = g.zone(side, i);
      if (team.paddles.length === 2) { ctx.globalAlpha = 0.09; ctx.fillStyle = p.color; ctx.fillRect(left ? 0 : W - 130, top, 130, bottom - top); }
      ctx.globalAlpha = p.away ? 0.5 : 1;
      ctx.shadowColor = ctx.fillStyle = p.color; ctx.shadowBlur = (6 + 24 * g.flash[side]) * glow;
      ctx.beginPath(); ctx.roundRect(x, p.y, PONG.paddleW, len, 6); ctx.fill();
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      if (!g.teams) return;
      const off = 12 + (serves(g, side, i) ? 2 * PONG.ball : 0);
      ctx.textAlign = left ? "left" : "right"; text(p.name, left ? x + PONG.paddleW + off : x - off, p.y + len / 2 + 11, 30, p.color, 270);
    });
    if (team.paddles.length === 2) {
      ctx.strokeStyle = WHITE(0.3); ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(left ? 0 : W - 130, H / 2); ctx.lineTo(left ? 130 : W, H / 2); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  if (count) { ctx.textAlign = "center"; text(String(count), W / 2, H / 2 - 50, 150, "#ffffff", undefined, 900); }
  ctx.shadowColor = "#8b5cf6"; ctx.shadowBlur = 20 * glow; ctx.fillStyle = "#c084fc";
  ctx.beginPath(); ctx.arc(g.ball.x, g.ball.y, PONG.ball, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
