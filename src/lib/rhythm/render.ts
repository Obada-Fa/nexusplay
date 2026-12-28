import { fitted, widthOf, write } from "../../look/canvas.ts";
import { GROUNDS, INK, OFF, PAPER, TAB } from "../../look/grounds.ts";
import type { Verdict } from "./engine.ts";
import type { Column } from "./show.ts";
import { DIRS, type Dir } from "./types.ts";

// The TV picture, in units of 1920×1080. It fills every screen: on another shape the stripes get wider or longer.
/** The menus on the phone mark a direction with these. While playing, every arrow is white. */
export const DIR_COLOR: Record<Dir, string> = { left: "#ff5fa2", down: "#3fb6ff", up: "#5fe07a", right: "#ffb02e" };
export const WORDS: Record<Verdict, string> = { PERFECT: "Perfect", GREAT: "Great", GOOD: "Good", MISS: "Miss", "WRONG WAY": "Wrong way" };
const TURN: Record<Dir, number> = { up: 0, right: 1, down: 2, left: 3 }, TOP = 96;
/** ms from the top to the line. */
const FALL = 1700;
/** A thick arrow, 100 units large, its middle at 0, 0, pointing up. */
const ARROW = [[0, -50], [52, 6], [25, 6], [25, 48], [-25, 48], [-25, 6], [-52, 6]];
export const ARROW_PATH = `M${ARROW.map(p => p.join(" ")).join("L")}Z`;
export interface View { title: string; t: number; heard: number; beats: number[]; length: number; columns: Column[]; countdown: number }

function arrow(g: CanvasRenderingContext2D, dir: Dir, x: number, y: number, size: number, fill: string | null, line: number) {
  g.save(); g.translate(x, y); g.rotate(TURN[dir] * Math.PI / 2); g.scale(size / 100, size / 100);
  g.beginPath(); for (const [px, py] of ARROW) g.lineTo(px, py); g.closePath();
  g.lineJoin = "round"; g.lineWidth = line * 100 / size; g.strokeStyle = INK;
  if (fill) { g.fillStyle = fill; g.fill(); }
  g.stroke(); g.restore();
}

/**
 * Where names and scores go. Side by side if every name has room beside the highest score there is, or else the names on
 * a line of their own above the scores: all stripes the same, and from the first arrow to the last.
 */
export function heads(names: string[], stripe: number, width: (text: string, size: number) => number) {
  const edge = 34, all = stripe - 2 * edge, beside = all - 30 - width("100,000", 64);
  const one = names.every(n => { const f = fitted(n, beside, 64, width); return f.text === n; });
  return { edge, one, name: one ? beside : all, nameY: TOP + 76, scoreY: TOP + (one ? 76 : 146), top: TOP + (one ? 100 : 168) };
}

export function draw(canvas: HTMLCanvasElement, v: View) {
  const g = canvas.getContext("2d"); if (!g) return;
  const k = Math.min(canvas.width / 1920, canvas.height / 1080), W = canvas.width / k, H = canvas.height / k, n = v.columns.length;
  g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.fillStyle = GROUNDS.rhythm; g.fillRect(0, 0, W, H);
  if (!n) return;
  const top = v.length ? TOP : 0, stripe = W / n, laneW = n > 3 ? 108 : 124, size = n > 3 ? 96 : 104, line = H - 230;
  const next = v.beats.findIndex(b => b > v.t), here = next < 0 ? v.beats.length : next, from = v.beats[here - 1] ?? v.t - 1, pulse = 1 - Math.min(1, (v.t - from) / Math.max(1, (v.beats[here] ?? from + 500) - from));
  const head = heads(v.columns.map(p => p.name), stripe, (t, s) => widthOf(g, t, s));
  v.columns.forEach((p, i) => {
    const left = stripe * i, cx = left + stripe / 2, x = (d: Dir) => cx + (DIRS.indexOf(d) - 1.5) * laneW, tr = p.track, off = p.away || p.gone;
    g.fillStyle = off ? OFF : p.color; g.fillRect(left, top, stripe + 1, H - top);
    if (p.id) {
      write(g, p.name, left + head.edge, head.nameY, 64, { room: head.name });
      write(g, tr.score.toLocaleString("en-US"), left + (head.one ? stripe - head.edge : head.edge), head.scoreY, 64, { align: head.one ? "right" : "left" });
    } else if (p.name) write(g, p.name, cx, 120, 72, { align: "center" });
    if (off) {
      write(g, p.gone ? "Left the game" : "Phone gone", cx, H / 2, 72, { align: "center", room: stripe - 60 });
      if (!p.gone) write(g, "Nothing is lost", cx, H / 2 + 70, 48, { align: "center", room: stripe - 60 });
      return;
    }
    const L = tr.last, age = L ? v.heard - L.at : 1e9, hit = L && L.error !== null && age > -50 && age < 260 ? L.dir : null;
    for (const d of DIRS) if (d !== hit) arrow(g, d, x(d), line, size - 4, null, 7 + 4 * pulse * pulse);
    // The arrows come out from under the name.
    g.save(); g.beginPath(); g.rect(left, head.top, stripe, H - head.top); g.clip();
    const y = (t: number) => line - (t - v.t) / FALL * (line - head.top);
    // The next one on top: on Hard they come so close that they overlap.
    const coming = tr.notes.filter(q => !q.state && q.t <= v.t + FALL && q.t > v.t - 500);
    for (const q of coming.reverse()) arrow(g, q.dir, x(q.dir), y(q.t), size, PAPER, 9);
    g.restore();
    if (hit) arrow(g, hit, x(hit), line, size * (1.16 - 0.16 * Math.min(1, Math.max(0, age) / 120)), INK, 7);
    const late = L && L.error !== null && L.verdict !== "PERFECT" ? L.error < 0 ? "early" : "late" : "", said = L !== null && age > -400 && age < 650;
    if (said) write(g, WORDS[L!.verdict], cx, H - 78, 80, { align: "center", room: stripe - 40 });
    const row = tr.combo > 1 ? `${tr.combo} in a row` : "", under = [said && late, row].filter(Boolean).join(", ");
    if (p.id && under) write(g, under[0].toUpperCase() + under.slice(1), cx, H - 24, 48, { align: "center", room: stripe - 40 });
  });
  g.fillStyle = INK; for (let i = 1; i < n; i++) g.fillRect(stripe * i - 5, top, 10, H - top);
  if (v.length) { // The song: its name, and the line that fills up while it runs.
    g.fillStyle = PAPER; g.fillRect(0, 0, W, TOP); g.fillStyle = TAB; g.fillRect(0, 0, W * Math.min(1, Math.max(0, v.t / v.length)), TOP);
    g.fillStyle = INK; g.fillRect(0, TOP - 5, W, 10);
    write(g, v.title, 50, 66, 56, { room: W - 420 });
  }
  if (v.countdown) {
    g.beginPath(); g.arc(W / 2, H / 2, 170, 0, 7); g.fillStyle = PAPER; g.fill(); g.lineWidth = 12; g.strokeStyle = INK; g.stroke();
    write(g, String(v.countdown), W / 2, H / 2 + 84, 240, { align: "center" });
  }
}
