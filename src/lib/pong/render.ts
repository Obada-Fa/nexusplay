import { PONG, type PongEngine } from "./engine";

export function renderPong(ctx: CanvasRenderingContext2D, g: PongEngine, W: number, H: number) {
  const k = H / PONG.height, w = g.width, h = PONG.height;
  ctx.save();
  ctx.fillStyle = "#0d0d1a"; ctx.fillRect(0, 0, W, H);
  ctx.scale(k, k);

  ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 2; ctx.setLineDash([10, 10]);
  ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke(); ctx.setLineDash([]);

  ctx.textBaseline = "alphabetic";
  for (const side of ["left", "right"] as const) {
    const s = g[side], dir = side === "left" ? -1 : 1;
    ctx.textAlign = side === "left" ? "right" : "left";
    ctx.fillStyle = `rgba(255,255,255,${0.55 + 0.45 * g.flash[side]})`;
    ctx.font = "900 72px Inter, system-ui, sans-serif";
    ctx.fillText(String(s.score), w / 2 + dir * 40, 84);
    ctx.fillStyle = s.color; ctx.font = "800 22px Inter, system-ui, sans-serif";
    ctx.fillText(s.name, w / 2 + dir * 120, 72);

    const x = side === "left" ? PONG.margin : w - PONG.margin - PONG.paddleW;
    ctx.shadowColor = s.color; ctx.shadowBlur = (6 + 24 * g.flash[side]) * k;
    ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.roundRect(x, s.y, PONG.paddleW, PONG.paddleH, 6); ctx.fill();
    ctx.shadowBlur = 0;
  }

  if (g.phase !== "over") {
    ctx.shadowColor = "#8b5cf6"; ctx.shadowBlur = 20 * k; ctx.fillStyle = "#c084fc";
    ctx.beginPath(); ctx.arc(g.ball.x, g.ball.y, PONG.ball, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  } else if (g.winner) {
    ctx.fillStyle = "rgba(6,6,14,0.72)"; ctx.fillRect(0, 0, w, h);
    ctx.textAlign = "center";
    ctx.fillStyle = g[g.winner].color; ctx.font = "900 64px Inter, system-ui, sans-serif";
    ctx.fillText(`${g[g.winner].name} wins!`, w / 2, h / 2 - 10);
    ctx.fillStyle = "#ffffff"; ctx.font = "800 34px Inter, system-ui, sans-serif";
    ctx.fillText(`${g.left.score} – ${g.right.score}`, w / 2, h / 2 + 40);
    ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.font = "600 20px Inter, system-ui, sans-serif";
    ctx.fillText("Tap REMATCH on your phone or press ENTER", w / 2, h / 2 + 86);
  }
  ctx.restore();
}
