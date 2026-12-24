import type { DashObstacle } from "@/types/socket";
import { ordinal, tags } from "@/lib/format";
import { DASH, RACE, type DashCube, type DashEngine } from "./engine";

const FONT = "Inter, system-ui, sans-serif";
type Ctx = CanvasRenderingContext2D;

export function renderDash(ctx: Ctx, g: DashEngine, W: number, H: number) {
  const k = H / DASH.height, w = g.width, h = DASH.height;
  ctx.save();
  ctx.fillStyle = "#0a0a14"; ctx.fillRect(0, 0, W, H);
  ctx.scale(k, k);
  ctx.strokeStyle = "rgba(255,255,255,0.04)"; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x < w; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = 0; y < h; y += 40) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
  if (g.phase === "solo") solo(ctx, g, w, h); else race(ctx, g, w, h);
  ctx.restore();
}

function text(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, weight = 800, max?: number) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.fillText(s, x, y, max);
}

function cube(ctx: Ctx, c: DashCube, tag: string, x: number, ground: number, size: number = DASH.cube, y = c.y) {
  ctx.save();
  ctx.translate(x, ground + y - size / 2);
  // Half a turn per jump, flat again on landing.
  if (!c.grounded) ctx.rotate(Math.min(1, (c.vy - DASH.jump) / (-2 * DASH.jump)) * Math.PI);
  ctx.fillStyle = c.color; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(-size / 2, -size / 2, size, size, 6); ctx.fill(); ctx.stroke();
  if (tag) {
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    text(ctx, tag, 0, 1.5, size * (tag.length > 1 ? 0.5 : 0.68), "#0a0a14", 900);
    ctx.textBaseline = "alphabetic";
  }
  ctx.restore();
}
function sparks(ctx: Ctx, g: DashEngine, offset: (lane: number) => [number, number]) {
  for (const p of g.particles) {
    const [dx, dy] = offset(p.lane);
    ctx.globalAlpha = p.life; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x + dx, p.y + dy, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ── One player: the high-score run ───────────────────────────────────────────
function solo(ctx: Ctx, g: DashEngine, w: number, h: number) {
  const ground = DASH.ground, me = g.cubes[0];
  ctx.fillStyle = `hsl(${g.hue}, 70%, 15%)`; ctx.fillRect(0, ground, w, h - ground);
  ctx.strokeStyle = `hsl(${g.hue}, 80%, 40%)`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, ground); ctx.lineTo(w, ground); ctx.stroke();
  ctx.fillStyle = `hsl(${(g.hue + 30) % 360}, 70%, 35%)`; ctx.strokeStyle = `hsl(${(g.hue + 30) % 360}, 80%, 55%)`;
  for (const o of g.obstacles) { front(ctx, o, o.x, ground); ctx.fill(); ctx.stroke(); }
  sparks(ctx, g, () => [0, 0]);
  if (g.running) cube(ctx, me, tags([me.name])[0], DASH.cubeX, ground);

  const dim = "rgba(255,255,255,0.7)";
  ctx.textAlign = "center";
  text(ctx, "Tap your phone to jump. Two or more players race each other.", w / 2, 566, 16, dim, 600);
  if (g.running) {
    text(ctx, String(Math.floor(g.score)), w / 2, 100, 72, "rgba(255,255,255,0.75)", 900);
    if (g.best) text(ctx, `Best ${g.best}`, w / 2, 130, 20, dim, 700);
    if (g.cubes.length > 1) text(ctx, "The race starts after this run", w / 2, 164, 22, "#ffd23f", 800);
    return;
  }
  ctx.fillStyle = "rgba(6,6,14,0.7)"; ctx.fillRect(0, 0, w, h);
  text(ctx, g.idle ? "Solo run" : "CRASHED!", w / 2, h / 2 - 40, 64, g.idle ? "#ffffff" : "#ef4444", 900);
  if (!g.idle) text(ctx, `Score ${Math.floor(g.score)}`, w / 2, h / 2 + 14, 38, "#ffffff");
  text(ctx, g.newBest ? "New best!" : `Best ${g.best}`, w / 2, h / 2 + 50, 22, g.newBest ? "#ffd23f" : dim, 700);
  text(ctx, g.idle ? "Tap your phone to run" : "Tap your phone to run again", w / 2, h / 2 + 94, 20, dim, 600);
}

// ── Race: one course drawn across parallel tracks, so nobody's cube covers another ──
/** Every lane shifts right by at least a cube, so each cube has its own column on the screen. */
function lanes(n: number) {
  const dx = Math.max(34, Math.min(56, 200 / Math.max(1, n - 1))), dy = Math.max(25, Math.min(40, 150 / Math.max(1, n - 1)));
  return { n, dx, dy, x: 128, near: 512, at: (lane: number): [number, number] => [128 + lane * dx, 512 - DASH.ground - lane * dy], cube: (lane: number) => 128 + DASH.cubeX + (lane + 0.5) * dx };
}
function front(ctx: Ctx, o: DashObstacle, x: number, ground: number) {
  ctx.beginPath();
  if (o.type === "spike") { ctx.moveTo(x, ground); ctx.lineTo(x + o.width / 2, ground - o.height); ctx.lineTo(x + o.width, ground); ctx.closePath(); }
  else ctx.roundRect(x, ground - o.height, o.width, o.height, 4);
}
function quad(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, dx: number, dy: number) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x2 + dx, y2 - dy); ctx.lineTo(x1 + dx, y1 - dy); ctx.closePath(); ctx.fill();
}

function race(ctx: Ctx, g: DashEngine, w: number, h: number) {
  const n = g.cubes.length, L = lanes(n), hue = g.hue, tone = (hue + 30) % 360, over = g.phase === "matchover", tag = tags(g.cubes.map(c => c.name));
  const floorTop = L.near - n * L.dy;
  // Floor, one strip per lane in a hint of the player's colour.
  ctx.fillStyle = `hsl(${hue}, 45%, 11%)`; ctx.fillRect(0, floorTop, w, h - floorTop);
  g.cubes.forEach((c, i) => {
    const y = L.near - (i + 1) * L.dy;
    ctx.globalAlpha = c.running ? 0.16 : 0.05; ctx.fillStyle = c.color; ctx.fillRect(0, y, w, L.dy - 1);
    if (c.running) { // A trail of light leads from the name to the cube.
      const end = L.cube(i), trail = ctx.createLinearGradient(0, 0, end, 0);
      trail.addColorStop(0, `${c.color}00`); trail.addColorStop(1, c.color);
      ctx.globalAlpha = 0.6; ctx.fillStyle = trail; ctx.fillRect(0, y, end, L.dy - 1);
    }
    ctx.globalAlpha = 1;
  });
  ctx.strokeStyle = `hsl(${hue}, 80%, 45%)`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, floorTop); ctx.lineTo(w, floorTop); ctx.moveTo(0, L.near); ctx.lineTo(w, L.near); ctx.stroke();

  // Far lane first, so a nearer obstacle covers what is behind it.
  for (let i = n - 1; i >= 0; i--) {
    const c = g.cubes[i], [ox, oy] = L.at(i), base = DASH.ground + oy, mid = base - L.dy / 2, cx = L.cube(i);
    for (const o of g.obstacles) {
      const x = o.x + ox;
      if (x > w + 60 || x + o.width + L.dx < -20) continue;
      if (o.type === "spike") {
        ctx.fillStyle = `hsl(${tone}, 65%, 26%)`; quad(ctx, x + o.width / 2, base - o.height, x + o.width, base, L.dx, L.dy);
        ctx.fillStyle = `hsl(${tone}, 75%, 48%)`; quad(ctx, x, base, x + o.width / 2, base - o.height, L.dx, L.dy);
      } else {
        ctx.fillStyle = `hsl(${tone}, 65%, 24%)`; quad(ctx, x + o.width, base - o.height, x + o.width, base, L.dx, L.dy);
        ctx.fillStyle = `hsl(${tone}, 75%, 50%)`; quad(ctx, x, base - o.height, x + o.width, base - o.height, L.dx, L.dy);
      }
      if (i === 0) { ctx.fillStyle = `hsl(${tone}, 70%, 36%)`; front(ctx, o, x, base); ctx.fill(); }
    }
    if (c.running) {
      ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.beginPath(); ctx.ellipse(cx, mid, DASH.cube / 2 * (1 + c.y / 300), 4, 0, 0, Math.PI * 2); ctx.fill();
      cube(ctx, c, tag[i], cx, mid);
    }
  }
  sparks(ctx, g, lane => { const [x, y] = L.at(Math.max(0, Math.min(n - 1, lane))); return [x + L.dx / 2, y - L.dy / 2]; });

  if (over) { banner(ctx, g, w, h); return; }

  // Names never cover a cube: right of their own cube until the course arrives, then at the left edge of the lane.
  const find = g.phase === "countdown" && (g.timer > 40 || g.present < 2);
  ctx.lineJoin = "round";
  g.cubes.forEach((c, i) => {
    const mid = L.near - (i + 0.5) * L.dy, beside = find && c.running, size = beside ? 22 : 18;
    const label = c.running ? c.name : c.away ? `${c.name} · away` : !c.entered ? `${c.name} · next round` : `${c.name} · ${g.phase === "roundover" && !g.roundWinners.length && c.place === 1 ? "tie" : ordinal(c.place)}`;
    const x = beside ? L.cube(i) + 26 : 14, max = beside ? 300 : c.running ? L.cube(Math.max(0, i - 1)) - 38 : 330;
    ctx.textAlign = "left"; ctx.font = `800 ${size}px ${FONT}`; ctx.strokeStyle = "rgba(6,6,14,0.85)"; ctx.lineWidth = 4;
    ctx.globalAlpha = c.running ? 1 : 0.6;
    ctx.strokeText(label, x, mid + size * 0.36, max); ctx.fillStyle = c.running ? "#ffffff" : c.color; ctx.fillText(label, x, mid + size * 0.36, max); ctx.globalAlpha = 1;
  });

  // The bench: whoever is out keeps hopping there.
  const out = g.cubes.filter(c => !c.running && !c.away);
  if (out.length) {
    ctx.textAlign = "left"; text(ctx, "OUT", 24, 577, 14, "rgba(255,255,255,0.6)", 800);
    out.forEach((c, i) => cube(ctx, { ...c, grounded: true }, tag[g.cubes.indexOf(c)], 80 + i * 36, 584, 22, c.bench));
  }
  scoreboard(ctx, g, w);
  banner(ctx, g, w, h);
}

function pips(ctx: Ctx, wins: number, x: number, y: number, color: string, r = 5) {
  for (let i = 0; i < Math.max(RACE.wins, wins); i++) {
    ctx.beginPath(); ctx.arc(x + i * r * 2.8, y, r, 0, Math.PI * 2);
    ctx.fillStyle = i < wins ? color : "rgba(255,255,255,0.16)"; ctx.fill();
  }
}
function scoreboard(ctx: Ctx, g: DashEngine, w: number) {
  const n = g.cubes.length, cols = n > 4 ? Math.ceil(n / 2) : n, cw = Math.min(190, (w - 330) / cols), left = w / 2 - cw * cols / 2;
  g.cubes.forEach((c, i) => {
    const x = left + (i % cols) * cw, y = 24 + Math.floor(i / cols) * 40;
    ctx.globalAlpha = c.away ? 0.4 : 1;
    ctx.fillStyle = "rgba(255,255,255,0.06)"; ctx.beginPath(); ctx.roundRect(x + 4, y, cw - 8, 34, 8); ctx.fill();
    ctx.fillStyle = c.color; ctx.fillRect(x + 4, y + 6, 4, 22);
    ctx.textAlign = "left"; text(ctx, c.name, x + 16, y + 23, 16, "#ffffff", 800, cw - 74);
    pips(ctx, c.wins, x + cw - 46, y + 17, c.color);
    ctx.globalAlpha = 1;
  });
  ctx.textAlign = "center";
  text(ctx, g.tiebreak ? "Tiebreak" : `Round ${g.round} · first to ${RACE.wins}`, w / 2, 24 + Math.ceil(n / cols) * 40 + 18, 16, "rgba(255,255,255,0.7)", 700);
}

function banner(ctx: Ctx, g: DashEngine, w: number, h: number) {
  ctx.textAlign = "center";
  const y = 210;
  const big = (s: string, color: string, sub = "") => {
    ctx.lineWidth = 10; ctx.strokeStyle = "rgba(6,6,14,0.8)"; ctx.lineJoin = "round";
    ctx.font = `900 60px ${FONT}`; ctx.strokeText(s, w / 2, y, w - 80); text(ctx, s, w / 2, y, 60, color, 900, w - 80);
    if (!sub) return;
    ctx.lineWidth = 6; ctx.font = `800 24px ${FONT}`; ctx.strokeText(sub, w / 2, y + 38, w - 80); text(ctx, sub, w / 2, y + 38, 24, "#ffffff", 800, w - 80);
  };
  if (g.phase === "countdown") {
    if (g.present < 2) { big("Waiting…", "#ffffff", `for ${g.cubes.filter(c => c.away).map(c => c.name).join(", ")} to come back`); return; }
    const racers = g.cubes.filter(c => c.entered).map(c => c.name);
    big(String(Math.ceil(g.timer / 60)), "#ffffff", g.tiebreak ? `Tiebreak: ${racers.join(" vs ")}` : "Tap to find your cube. Last one running wins!");
  } else if (g.phase === "run") {
    if (g.elapsed < 45) big("GO!", "#7dffb0");
  } else if (g.phase === "roundover") {
    const names = g.roundWinners;
    if (!names.length) big("Dead heat!", "#ffffff", "All down together, nobody scores");
    else big(names.length > 1 ? `${names.join(" & ")} tie!` : `${names[0]} wins the round!`, g.winnerColor, names.length > 1 ? "A point each" : "");
  } else if (g.phase === "matchover") {
    ctx.fillStyle = "rgba(6,6,14,0.82)"; ctx.fillRect(0, 0, w, h);
    const names = g.champions, table = [...g.cubes].sort((a, b) => b.wins - a.wins);
    text(ctx, !names.length ? "Nobody wins!" : `${names.join(" & ")} ${names.length > 1 ? "win" : "wins"}!`, w / 2, 130, 64, g.winnerColor, 900, w - 80);
    text(ctx, `${g.round} round${g.round === 1 ? "" : "s"} of DashZone`, w / 2, 164, 20, "rgba(255,255,255,0.7)", 600);
    table.forEach((c, i) => {
      const ty = 206 + i * 38;
      ctx.fillStyle = `rgba(255,255,255,${i % 2 ? 0.04 : 0.08})`; ctx.beginPath(); ctx.roundRect(w / 2 - 220, ty - 24, 440, 34, 8); ctx.fill();
      ctx.textAlign = "right"; text(ctx, String(1 + table.filter(o => o.wins > c.wins).length), w / 2 - 186, ty, 18, "rgba(255,255,255,0.7)", 800);
      ctx.textAlign = "left"; text(ctx, c.name, w / 2 - 168, ty, 20, c.color, 800, 230);
      pips(ctx, c.wins, w / 2 + 130, ty - 7, c.color, 7);
    });
    ctx.textAlign = "center"; text(ctx, "Tap REMATCH on your phone or press ENTER", w / 2, 560, 20, "rgba(255,255,255,0.75)", 600);
  }
}
