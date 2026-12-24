import { DASH, type DashEngine } from "./engine";

export function renderDash(ctx: CanvasRenderingContext2D, g: DashEngine, W: number, H: number) {
  const k = H / DASH.height, w = g.width, h = DASH.height, ground = DASH.ground;
  ctx.save();
  ctx.fillStyle = "#0a0a14"; ctx.fillRect(0, 0, W, H);
  ctx.scale(k, k);
  ctx.strokeStyle = "rgba(255,255,255,0.04)"; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x < w; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = 0; y < h; y += 40) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();

  ctx.fillStyle = `hsl(${g.hue}, 70%, 15%)`; ctx.fillRect(0, ground, w, h - ground);
  ctx.strokeStyle = `hsl(${g.hue}, 80%, 40%)`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, ground); ctx.lineTo(w, ground); ctx.stroke();

  ctx.fillStyle = `hsl(${(g.hue + 30) % 360}, 70%, 35%)`; ctx.strokeStyle = `hsl(${(g.hue + 30) % 360}, 80%, 55%)`;
  for (const o of g.obstacles) {
    ctx.beginPath();
    if (o.type === "spike") { ctx.moveTo(o.x, ground); ctx.lineTo(o.x + o.width / 2, ground - o.height); ctx.lineTo(o.x + o.width, ground); ctx.closePath(); }
    else ctx.roundRect(o.x, ground - o.height, o.width, o.height, 4);
    ctx.fill(); ctx.stroke();
  }
  for (const p of g.particles) { ctx.globalAlpha = p.life; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;

  if (g.running) {
    const c = DASH.cube;
    ctx.save();
    ctx.translate(DASH.cubeX, ground + g.y - c / 2);
    // Half a turn per jump, flat again on landing.
    if (!g.grounded) ctx.rotate(Math.min(1, (g.vy - DASH.jump) / (-2 * DASH.jump)) * Math.PI);
    const grad = ctx.createLinearGradient(-c / 2, -c / 2, c / 2, c / 2);
    grad.addColorStop(0, "#f87171"); grad.addColorStop(0.5, "#ef4444"); grad.addColorStop(1, "#b91c1c");
    ctx.fillStyle = grad; ctx.strokeStyle = g.jumper; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-c / 2, -c / 2, c, c, 6); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  ctx.textAlign = "center";
  if (g.running) {
    ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.font = "900 72px Inter, system-ui, sans-serif";
    ctx.fillText(String(Math.floor(g.score)), w / 2, 100);
    if (g.best) { ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.font = "700 20px Inter, system-ui, sans-serif"; ctx.fillText(`Best ${g.best}`, w / 2, 130); }
  } else {
    ctx.fillStyle = "rgba(6,6,14,0.7)"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ef4444"; ctx.font = "900 64px Inter, system-ui, sans-serif"; ctx.fillText("CRASHED!", w / 2, h / 2 - 40);
    ctx.fillStyle = "#ffffff"; ctx.font = "800 38px Inter, system-ui, sans-serif"; ctx.fillText(`Score ${Math.floor(g.score)}`, w / 2, h / 2 + 14);
    ctx.fillStyle = g.newBest ? "#ffd23f" : "rgba(255,255,255,0.7)"; ctx.font = "700 22px Inter, system-ui, sans-serif";
    ctx.fillText(g.newBest ? "New best!" : `Best ${g.best}`, w / 2, h / 2 + 50);
    ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.font = "600 20px Inter, system-ui, sans-serif"; ctx.fillText("Tap your phone to run again", w / 2, h / 2 + 94);
  }
  ctx.restore();
}
