import type { Column } from "./show.ts";
import { DIRS, LEVELS, type Dir } from "./types.ts";

// The TV picture, in 1920×1080 units; the canvas scales them to any screen.
export const DIR_COLOR: Record<Dir, string> = { left: "#ff5fa2", down: "#3fb6ff", up: "#5fe07a", right: "#ffb02e" };
export const VERDICT_COLOR: Record<string, string> = { PERFECT: "#ffe66d", GREAT: "#5fe07a", GOOD: "#3fb6ff", MISS: "#ff7b7b", "WRONG WAY": "#ff7b7b" };
const TURN = { up: 0, right: 1, down: 2, left: 3 }, TOP = 250, LINE = 820, FONT = "system-ui, sans-serif";
/** ms from the top to the line. */
const FALL = 1700;
export interface View { title: string; t: number; heard: number; beats: number[]; length: number; columns: Column[]; countdown: number }

const sprites = new Map<string, HTMLCanvasElement>();
function arrow(dir: Dir, size: number, ghost: boolean) {
  const key = `${dir}${size}${ghost}`, known = sprites.get(key); if (known) return known;
  const c = document.createElement("canvas"), S = size * 2, g = (c.width = c.height = S, c.getContext("2d")!), p = S * 0.05, col = DIR_COLOR[dir];
  g.beginPath(); g.roundRect(p, p, S - 2 * p, S - 2 * p, S * 0.22);
  if (ghost) { g.fillStyle = "#ffffff12"; g.fill(); g.lineWidth = S * 0.045; g.strokeStyle = "#ffffff70"; g.stroke(); }
  else { const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, "#fff"); gr.addColorStop(0.18, col); gr.addColorStop(1, col); g.fillStyle = gr; g.fill(); }
  g.translate(S / 2, S / 2); g.rotate(TURN[dir] * Math.PI / 2); g.beginPath();
  for (const [x, y] of [[0, -0.31], [0.29, 0], [0.12, 0], [0.12, 0.29], [-0.12, 0.29], [-0.12, 0], [-0.29, 0]]) g.lineTo(x * S, y * S);
  g.closePath(); g.lineJoin = "round"; g.lineWidth = S * 0.05; g.fillStyle = g.strokeStyle = ghost ? "#ffffff70" : "#10142a"; g.fill(); g.stroke();
  sprites.set(key, c); return c;
}
function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", width = 9999, outline = false) {
  g.font = `900 ${size}px ${FONT}`; g.textAlign = align;
  const w = g.measureText(s).width; if (w > width) g.font = `900 ${Math.max(16, Math.floor(size * width / w))}px ${FONT}`;
  if (outline) { g.lineJoin = "round"; g.lineWidth = 12; g.strokeStyle = "#0b0e1f"; g.strokeText(s, x, y, width); }
  g.fillStyle = color; g.fillText(s, x, y, width);
}
function short(g: CanvasRenderingContext2D, s: string, size: number, width: number) {
  g.font = `900 ${size}px ${FONT}`; if (g.measureText(s).width <= width) return s;
  let n = s.length; while (n > 1 && g.measureText(`${s.slice(0, n)}…`).width > width) n--;
  return `${s.slice(0, n).trimEnd()}…`;
}
export function draw(canvas: HTMLCanvasElement, v: View) {
  const g = canvas.getContext("2d"); if (!g) return;
  const k = Math.min(canvas.width / 1920, canvas.height / 1080);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = "#0b0e1f"; g.fillRect(0, 0, canvas.width, canvas.height);
  const n = v.columns.length; if (!n) return;
  g.setTransform(k, 0, 0, k, (canvas.width - 1920 * k) / 2, (canvas.height - 1080 * k) / 2); g.textBaseline = "alphabetic";
  const W = 1920 / n, next = v.beats.findIndex(b => b > v.t), here = next < 0 ? v.beats.length : next, from = v.beats[here - 1] ?? v.t - 1, pulse = 1 - Math.min(1, (v.t - from) / Math.max(1, (v.beats[here] ?? from + 500) - from));
  if (v.length) {
    text(g, short(g, v.title, 34, 560), 330, 58, 34, "#fff", "left");
    g.fillStyle = "#ffffff1c"; g.beginPath(); g.roundRect(940, 40, 600, 12, 6); g.fill(); g.fillStyle = "#ffe66d"; g.beginPath(); g.roundRect(940, 40, Math.max(12, 600 * Math.min(1, Math.max(0, v.t / v.length))), 12, 6); g.fill();
  }
  v.columns.forEach((p, i) => {
    const laneW = n > 3 ? 104 : n > 2 ? 124 : 136, size = Math.min(laneW - 10, 124), hw = laneW * 4, cx = W * i + W / 2, x0 = cx - hw / 2, tr = p.track, small = n > 2, y = (t: number) => LINE - (t - v.t) / FALL * (LINE - TOP);
    g.fillStyle = p.color + "14"; g.fillRect(W * i + 6, 84, W - 12, 990); g.fillStyle = p.color; g.fillRect(W * i + 6, 84, W - 12, 8);
    if (p.id) {
      text(g, p.name, W * i + (small ? 28 : 40), 142, 40, p.color, "left", W - 210); text(g, LEVELS[p.level].toUpperCase(), W * i + W - (small ? 28 : 40), 140, 26, "#ffffffc0", "right");
      text(g, tr.score.toLocaleString("en-US"), cx, 222, 72, "#fff");
    } else if (p.name) text(g, p.name, cx, 190, 60, "#fff");
    g.save(); g.beginPath(); g.rect(x0 - 8, TOP, hw + 16, 1080 - TOP - 78); g.clip();
    g.fillStyle = "#050713c0"; g.fillRect(x0, TOP, hw, 800); g.fillStyle = "#ffffff14"; for (let l = 1; l < 4; l++) g.fillRect(x0 + l * laneW - 1, TOP, 2, 800);
    for (let b = Math.max(0, here - 1); b < v.beats.length && v.beats[b] < v.t + FALL; b++) { g.fillStyle = b % 4 ? "#ffffff12" : "#ffffff30"; g.fillRect(x0, y(v.beats[b]) - 1, hw, 3); }
    g.fillStyle = `rgba(255,255,255,${0.35 + 0.5 * pulse * pulse})`; g.fillRect(x0, LINE - 3, hw, 6);
    DIRS.forEach((d, l) => g.drawImage(arrow(d, size, true), x0 + l * laneW + (laneW - size) / 2, LINE - size / 2, size, size));
    const lane = (d: Dir) => x0 + (DIRS.indexOf(d) + 0.5) * laneW;
    for (const q of tr.notes) {
      if (q.t > v.t + FALL) break;
      if (q.t < v.t - 500 || (q.state && q.state !== "MISS" && q.state !== "SKIP")) continue;
      g.globalAlpha = q.state ? 0.18 : v.t - q.t > 135 ? 0.4 : 1; g.drawImage(arrow(q.dir, size, false), lane(q.dir) - size / 2, y(q.t) - size / 2, size, size); g.globalAlpha = 1;
    }
    const L = tr.last, age = L ? v.heard - L.at : 1e9;
    if (L && age > -50 && age < 260 && L.error !== null) { const s = size * (1 + age / 380); g.globalAlpha = Math.max(0, Math.min(1, 1 - age / 260)); g.lineWidth = 10; g.strokeStyle = VERDICT_COLOR[L.verdict]; g.beginPath(); g.roundRect(lane(L.dir) - s / 2, LINE - s / 2, s, s, s * 0.22); g.stroke(); g.globalAlpha = 1; }
    g.restore();
    if (L && age > -400 && age < 650) {
      text(g, L.verdict, cx, 952, small ? 50 : 60, VERDICT_COLOR[L.verdict], "center", W - 40, true);
      if (L.error !== null && L.verdict !== "PERFECT") text(g, L.error < 0 ? "early" : "late", cx, 990, 32, "#fff", "center", W, true);
    }
    if (!p.id) return;
    if (tr.combo > 1) text(g, `${tr.combo} in a row`, x0, 1050, 38, "#fff", "left", hw - 130);
    text(g, `${Math.round(tr.accuracy * 100)}%`, x0 + hw, 1050, 38, "#ffe66d", "right");
    if (p.away || p.gone) { g.fillStyle = "#0b0e1fd8"; g.fillRect(W * i + 6, 420, W - 12, 200); text(g, p.gone ? "LEFT THE GAME" : "PHONE GONE", cx, 515, small ? 46 : 60, "#fff", "center", W - 60); if (!p.gone) text(g, "Waiting. No misses meanwhile", cx, 566, 30, "#ffffffd0", "center", W - 60); }
  });
  if (v.countdown) { g.beginPath(); g.fillStyle = "#0b0e1fe0"; g.arc(960, 530, 170, 0, 7); g.fill(); text(g, String(v.countdown), 960, 612, 230, "#ffe66d"); }
}
