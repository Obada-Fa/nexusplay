import type { DashObstacle } from "@/types/socket";
import { box, fitted, pips, widthOf, write } from "../../look/canvas.ts";
import { GROUNDS, HOT, INK, OFF, PAPER } from "../../look/grounds.ts";
import { ordinal } from "../format.ts";
import { DASH, RACE, type DashCube, type DashEngine } from "./engine.ts";

type Ctx = CanvasRenderingContext2D;
// Lengths here are units of a 1920 x 1080 picture; the engine's are SCALE of them each, about as large as they always were.
export const SCALE = 1.62;
const EDGE = 90, LINE = 8, SIZE = DASH.cube * SCALE;

const unit = (W: number, H: number) => Math.min(W / 1920, H / 1080);
/** How much of the course a screen of this shape shows, for the engine. */
export const courseWidth = (W: number, H: number) => W / unit(W, H) / SCALE;

/**
 * One lane for each player. Every lane is shifted to the right by at least a cube, so that a cube that jumps across
 * the lanes above it never covers another one. `cube` is its middle, in the engine's units from the left.
 */
export function lanes(n: number, H = 1080) {
  const tall = Math.min(136, Math.floor((H - 310) / n)), first = n > 4 ? 247 : 260, step = n > 6 ? DASH.cube : 38, bottom = H - 70;
  return { tall, bottom, top: bottom - n * tall, cube: (lane: number) => first + lane * step, base: (lane: number) => bottom - lane * tall, /** From the edge to the first cube. */ name: first * SCALE - SIZE / 2 - 12 - 60 };
}

export function renderDash(ctx: Ctx, g: DashEngine, W: number, H: number) {
  const k = unit(W, H), w = W / k, h = H / k;
  ctx.save();
  ctx.scale(k, k);
  ctx.fillStyle = GROUNDS.dash; ctx.fillRect(0, 0, w, h);
  if (g.phase === "solo") solo(ctx, g, w, h); else race(ctx, g, w, h);
  ctx.restore();
}

/** The cube with the face of the menu's symbol. `x`, `y`: the middle of its lower edge. */
function cube(ctx: Ctx, c: DashCube, x: number, y: number, size = SIZE, fill = c.color) {
  ctx.save();
  ctx.translate(x, y - size / 2);
  // Once round per jump, so it lands on its feet.
  if (!c.grounded) ctx.rotate(Math.min(1, (c.vy - DASH.jump) / (-2 * DASH.jump)) * Math.PI * 2);
  box(ctx, -size / 2, -size / 2, size, size, fill, 7);
  ctx.fillStyle = INK; for (const eye of [-0.06, 0.14]) ctx.fillRect(eye * size, -0.24 * size, 0.11 * size, 0.32 * size);
  ctx.restore();
}
/** Exactly the shape that `touches` checks, standing on `y`: the outline lies inside it. */
function obstacle(ctx: Ctx, o: DashObstacle, x: number, y: number) {
  const w = o.width * SCALE, h = o.height * SCALE;
  ctx.beginPath();
  if (o.type === "spike") { ctx.moveTo(x, y); ctx.lineTo(x + w / 2, y - h); ctx.lineTo(x + w, y); ctx.closePath(); } else ctx.rect(x, y - h, w, h);
  ctx.save(); ctx.clip(); ctx.fillStyle = HOT; ctx.fill(); ctx.lineWidth = 14; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore();
}
/** The course from a cube's left edge on: what is behind it has gone. `at`: the cube's middle, `y`: the ground. */
function course(ctx: Ctx, g: DashEngine, at: number, y: number, w: number) {
  ctx.save(); ctx.beginPath(); ctx.rect(at - SIZE / 2, 0, w, y); ctx.clip();
  for (const o of g.obstacles) { const x = at + (o.x - DASH.cubeX) * SCALE; if (x < w && x + o.width * SCALE > at - SIZE / 2) obstacle(ctx, o, x, y); }
  ctx.restore();
}
function sparks(ctx: Ctx, g: DashEngine, place: (lane: number) => [number, number]) {
  for (const p of g.particles) {
    const [x, y] = place(p.lane), size = p.size * 3 * SCALE * p.life;
    ctx.fillStyle = p.color; ctx.fillRect(x + (p.x - DASH.cubeX) * SCALE - size / 2, y + (p.y - DASH.ground) * SCALE - size / 2, size, size);
  }
}
const rule = (ctx: Ctx, y: number, w: number) => { ctx.fillStyle = INK; ctx.fillRect(0, y - LINE / 2, w, LINE); };

// ── One player: the high-score run ───────────────────────────────────────────
function solo(ctx: Ctx, g: DashEngine, w: number, h: number) {
  const me = g.cubes[0], base = h - 230, top = base - 300, ground = base - LINE / 2, at = 110 * SCALE;
  ctx.fillStyle = PAPER; ctx.fillRect(0, top, w, base - top);
  ctx.fillStyle = g.running ? me.color : OFF; ctx.fillRect(0, top, g.running ? at - SIZE / 2 + 2 : w, base - top);
  rule(ctx, top, w); rule(ctx, base, w);
  if (g.running) course(ctx, g, at, ground, w);
  sparks(ctx, g, () => [at, ground]);
  if (g.running) cube(ctx, me, at, ground + me.y * SCALE);
  const score = String(Math.floor(g.score)), best = g.newBest ? "New best!" : `Best ${g.best}`;
  if (g.running) {
    const wide = write(ctx, score, EDGE, 300, 240);
    if (g.best) write(ctx, best, EDGE + wide + 60, 300, 72);
  } else {
    write(ctx, g.idle ? "Solo run" : "Crashed!", EDGE, 240, 150);
    write(ctx, g.idle ? best : `Score ${score}. ${best}`, EDGE, 350, 72);
  }
  write(ctx, g.running ? g.cubes.length > 1 ? "The race starts after this run" : "Tap your phone to jump" : g.idle ? "Tap your phone to run" : "Tap your phone to run again", EDGE, h - 110, 56);
}

// ── Race: the same course on every lane ──────────────────────────────────────
/** What happens, large at the top left. */
export function headline(g: DashEngine): string {
  if (g.phase === "matchover") return g.champions.length ? `${g.champions.join(" & ")} ${g.champions.length > 1 ? "win" : "wins"}!` : "Nobody wins!";
  if (g.phase === "roundover") return !g.roundWinners.length ? "All down together!" : g.roundWinners.length > 1 ? `${g.roundWinners.join(" & ")} tie!` : `${g.roundWinners[0]} wins the round!`;
  if (g.phase === "countdown" && g.present < 2) return `Waiting for ${g.cubes.filter(c => c.away).map(c => c.name).join(", ")}`;
  return g.tiebreak ? "Tiebreak" : `Round ${g.round}`;
}

function race(ctx: Ctx, g: DashEngine, w: number, h: number) {
  const n = g.cubes.length, L = lanes(n, h), over = g.phase === "matchover", won = over ? g.champions : g.phase === "roundover" ? g.roundWinners : [];
  // At the end the first is on top.
  const list = over ? [...g.cubes].sort((a, b) => a.wins - b.wins) : g.cubes, inside = L.tall - LINE;
  const width = (t: string, s: number) => widthOf(ctx, t, s), size = L.tall > 110 ? 64 : 48, r = L.tall > 110 ? 14 : 9, circles = Math.max(RACE.wins, ...list.map(c => c.wins)) * r * 2.8;
  // The won rounds stand beside the names, or under them if there is no room.
  const beside = list.every(c => fitted(c.name, L.name - circles - 24, size, width).text === c.name) && L.tall > 110;
  list.forEach((c, i) => {
    const y = L.base(i) - L.tall, at = L.cube(i) * SCALE, on = over || c.running, mid = y + L.tall / 2;
    ctx.fillStyle = on ? PAPER : OFF; ctx.fillRect(0, y, w, L.tall);
    if (on) { ctx.fillStyle = c.color; ctx.fillRect(0, y, won.includes(c.name) ? w : at - SIZE / 2 + 2, L.tall); }
    if (beside) { const wide = write(ctx, c.name, 60, mid + size * 0.35, size, { room: L.name - circles - 24 }); pips(ctx, c.wins, RACE.wins, 60 + Math.max(wide + 24, 214), mid, r); }
    else { write(ctx, c.name, 60, y + inside * 0.62, size, { room: L.name }); pips(ctx, c.wins, RACE.wins, 60, y + inside * 0.86, r); }
  });
  for (let i = 0; i <= n; i++) rule(ctx, L.base(i), w);
  if (!over) for (let i = n - 1; i >= 0; i--) if (g.cubes[i].running) course(ctx, g, L.cube(i) * SCALE, L.base(i) - LINE / 2, w);
  if (!over) sparks(ctx, g, lane => { const i = Math.max(0, Math.min(n - 1, lane)); return [L.cube(i) * SCALE, L.base(i) - LINE / 2]; });
  // Cubes last: one that jumps is in front of the lanes it crosses.
  for (let i = n - 1; i >= 0; i--) {
    const c = list[i], at = L.cube(i) * SCALE, ground = L.base(i) - LINE / 2, says = at + SIZE / 2 + 40, y = L.base(i) - L.tall / 2 + size * 0.35;
    if (over) { cube(ctx, { ...c, grounded: true }, at, ground); write(ctx, ordinal(1 + list.filter(o => o.wins > c.wins).length), says, y, size); }
    else if (c.running) cube(ctx, c, at, ground + c.y * SCALE);
    else {
      // Whoever is out keeps hopping in their own lane; it changes nothing.
      cube(ctx, { ...c, grounded: true }, at, ground + c.bench * SCALE, SIZE, c.away ? OFF : c.color);
      write(ctx, c.away ? "Phone gone" : !c.entered ? "Next round" : g.phase === "roundover" && !g.roundWinners.length && c.place === 1 ? "Tie" : ordinal(c.place), says, y, size);
    }
  }
  const line = headline(g), tall = L.top > 400 ? 130 : 110, short = g.phase === "run" || (g.phase === "countdown" && g.present > 1);
  write(ctx, line, EDGE, 215, tall, { room: short ? 720 : w - 2 * EDGE });
  if (short && (g.phase === "countdown" || g.elapsed < 45)) write(ctx, g.phase === "run" ? "Go!" : String(Math.ceil(g.timer / 60)), w / 2, 215, 150, { align: "center" });
  const hint = over ? "Tap Rematch on your phone" : g.phase === "countdown" && g.present > 1 && g.round === 1 && L.top > 330 ? "Tap to find your cube" : g.phase === "roundover" && !g.roundWinners.length && L.top > 330 ? "Nobody scores" : "";
  if (hint) write(ctx, hint, EDGE, over ? h - 16 : 300, over ? 48 : 56);
}
