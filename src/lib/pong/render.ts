import { PONG, type PongEngine } from "./engine";

const FONT = "Inter, system-ui, sans-serif";

export function renderPong(ctx: CanvasRenderingContext2D, g: PongEngine, W: number, H: number) {
  const k = H / PONG.height, w = g.width, h = PONG.height, teams = g.teams;
  const text = (s: string, x: number, y: number, size: number, color: string, weight = 800, max?: number) => { ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.fillText(s, x, y, max); };
  ctx.save();
  ctx.fillStyle = "#0d0d1a"; ctx.fillRect(0, 0, W, H);
  ctx.scale(k, k);

  ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 2; ctx.setLineDash([10, 10]);
  ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke(); ctx.setLineDash([]);

  ctx.textBaseline = "alphabetic";
  for (const side of ["left", "right"] as const) {
    const team = g[side], dir = side === "left" ? -1 : 1, x = side === "left" ? PONG.margin : w - PONG.margin - PONG.paddleW;
    ctx.textAlign = side === "left" ? "right" : "left";
    text(String(team.score), w / 2 + dir * 40, 84, 72, `rgba(255,255,255,${0.55 + 0.45 * g.flash[side]})`, 900);
    team.paddles.forEach((p, i) => {
      const [top, bottom, len] = g.zone(side, i);
      // One against one the names stand beside the score, in teams next to the paddles.
      if (!teams) text(p.name, w / 2 + dir * 120, 72, 22, p.color, 800, w / 2 - 290);
      if (team.paddles.length === 2) { // Each partner's half in a hint of their colour.
        ctx.globalAlpha = 0.09; ctx.fillStyle = p.color; ctx.fillRect(side === "left" ? 0 : w - 130, top, 130, bottom - top); ctx.globalAlpha = 1;
      }
      ctx.shadowColor = p.color; ctx.shadowBlur = (6 + 24 * g.flash[side]) * k;
      ctx.fillStyle = p.color; ctx.globalAlpha = p.away ? 0.5 : 1;
      ctx.beginPath(); ctx.roundRect(x, p.y, PONG.paddleW, len, 6); ctx.fill();
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      if (teams) {
        ctx.textAlign = side === "left" ? "left" : "right";
        text(p.name + (p.away ? " · away" : ""), side === "left" ? x + PONG.paddleW + 10 : x - 10, p.y + len / 2 + 6, g.phase === "serve" && g.timer > PONG.serveSteps ? 26 : 17, p.color, 800, 230);
      }
    });
    if (team.paddles.length === 2) {
      ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.beginPath();
      ctx.moveTo(side === "left" ? 0 : w - 130, h / 2); ctx.lineTo(side === "left" ? 130 : w, h / 2); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  ctx.textAlign = "center";
  if (g.phase !== "over") {
    ctx.shadowColor = "#8b5cf6"; ctx.shadowBlur = 20 * k; ctx.fillStyle = "#c084fc";
    ctx.beginPath(); ctx.arc(g.ball.x, g.ball.y, PONG.ball, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    if (teams && g.phase === "serve" && g.left.score + g.right.score === 0) {
      text(String(Math.ceil(g.timer / 60)), w / 2, 240, 80, "#ffffff", 900);
      if (g.left.paddles.length !== g.right.paddles.length) text("Two against one: a longer, quicker paddle for the one alone", w / 2, 380, 22, "rgba(255,255,255,0.85)", 700);
      else text("Partners guard the top and the bottom half", w / 2, 380, 22, "rgba(255,255,255,0.85)", 700);
    }
    if (teams || g.queue.length) text(`First to ${g.target}`, w / 2, 116, 16, "rgba(255,255,255,0.6)", 700);
  } else if (g.winner) {
    ctx.fillStyle = "rgba(6,6,14,0.8)"; ctx.fillRect(0, 0, w, h);
    text(`${g.winnerName} ${g.winnerName.includes(" & ") ? "win" : "wins"}!`, w / 2, h / 2 - 60, 64, g[g.winner].paddles[0].color, 900, w - 80);
    text(`${g.left.score} – ${g.right.score}`, w / 2, h / 2 - 8, 34, "#ffffff");
    if (g.queue.length) {
      const free = 4 - (g.left.paddles.length + g.right.paddles.length) || 2, next = g.queue.slice(0, free).map(p => p.name);
      text(`Next up: ${next.join(" & ")}`, w / 2, h / 2 + 50, 30, "#ffd23f", 800, w - 80);
      text(`Next game in ${Math.max(1, Math.ceil(g.timer / 60))}`, w / 2, h / 2 + 90, 22, "rgba(255,255,255,0.8)", 700);
    } else text(teams && g.left.paddles.length !== g.right.paddles.length ? "Tap REMATCH on your phone or press ENTER. Someone else plays alone next." : "Tap REMATCH on your phone or press ENTER", w / 2, h / 2 + 50, 20, "rgba(255,255,255,0.75)", 600);
  }
  if (g.queue.length) waiting(ctx, g, w, h);
  ctx.restore();
}

/** The queue, along the bottom between the two sides. */
function waiting(ctx: CanvasRenderingContext2D, g: PongEngine, w: number, h: number) {
  ctx.font = `700 18px ${FONT}`; ctx.textAlign = "left";
  const parts = g.queue.map((p, i) => ({ s: `${i + 1}  ${p.name}`, color: p.color, alpha: p.away ? 0.4 : 1 }));
  const title = "WAITING", widths = parts.map(p => ctx.measureText(p.s).width + 40), head = ctx.measureText(title).width + 20, all = head + widths.reduce((a, b) => a + b, 0);
  const scale = Math.min(1, (w - 300) / all);
  ctx.save(); ctx.translate(w / 2 - all * scale / 2, h - 22); ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(255,255,255,0.65)"; ctx.fillText(title, 0, 0);
  let x = head;
  parts.forEach((p, i) => {
    ctx.globalAlpha = p.alpha; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x + 8, -6, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.fillText(p.s, x + 20, 0); ctx.globalAlpha = 1; x += widths[i];
  });
  ctx.restore();
}
