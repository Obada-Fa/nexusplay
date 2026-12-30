// The same table without 3D, for a browser that has none: the wheel from above on the left, the bets on the right.
import { ORDER, POCKET, TRACK, colorOf, plan } from "./spin.js";
import { spot } from "../table.js";
import { FIELDS, piles } from "./chips.js";

const CLOTH = { red: "#b3162b", black: "#15151c", green: "#0a8a4b" }, X = 470, Y = 640, R = 78, CELL = 88, ROW = 76, LX = 860, LY = 440;
export function createFlat(canvas) {
  const g = canvas.getContext("2d"); canvas.width = 1920; canvas.height = 1080;
  let spin = plan(0), players = [], gold = [], won = [];
  const disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(X, Y, r, 0, 7); g.fill(); };
  const text = (t, x, y, size, c = "#fff") => { g.fillStyle = c; g.font = `800 ${size}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, x, y); };
  const box = (cx, cz, w, h, c, t, size, ink) => { const x = LX + cx * CELL * .8, y = LY + cz * ROW; g.fillStyle = c; g.fillRect(x, y, w * CELL * .8, h * ROW); g.strokeStyle = "#e9c46a"; g.lineWidth = 3; g.strokeRect(x, y, w * CELL * .8, h * ROW); text(t, x + w * CELL * .4, y + h * ROW / 2, size, ink); };
  let state = [0, true], stale = true;
  return {
    quality() {}, dispose() {}, extras() {},
    number(n) { spin = plan(n); stale = true; },
    table(who, golden, winning = []) { players = who; gold = golden; won = winning; stale = true; },
    update(t, bets) { stale ||= !bets && t !== state[0] || bets !== state[1]; state = [t, bets]; },
    /** Only when something has changed; the wheel stands still while people bet. */
    render() {
      if (!stale) return false;
      stale = false;
      const [t] = state; g.fillStyle = "#0a4a36"; g.fillRect(0, 0, 1920, 1080); disc(4.4 * R, "#4a1509"); disc(3.7 * R, "#7a3014"); disc(2.62 * R, "#e9c46a");
      const turn = spin.wheel(t);
      ORDER.forEach((n, i) => { const a = turn + i * POCKET; g.fillStyle = CLOTH[colorOf(n)]; g.beginPath(); g.moveTo(X, Y); g.arc(X, Y, 2.58 * R, a - POCKET / 2, a + POCKET / 2); g.fill(); g.save(); g.translate(X + Math.cos(a) * 2.33 * R, Y + Math.sin(a) * 2.33 * R); g.rotate(a + Math.PI / 2); text(n, 0, 0, 26); g.restore(); });
      disc(1.5 * R, "#5d2210"); disc(.4 * R, "#e9c46a");
      const b = spin.ball(t), r = Math.min(b.r, TRACK) * R; g.fillStyle = "#fffaf0"; g.beginPath(); g.arc(X + Math.cos(b.angle) * r, Y + Math.sin(b.angle) * r, 13, 0, 7); g.fill();
      for (const [bet, label, colour, size] of FIELDS) {
        const { x, y, w, h } = spot(bet), n = /^n\d+$/.test(bet) ? Number(bet.slice(1)) : -1;
        box(x - w / 2, y - h / 2, w, h, won.includes(bet) ? "#ffd75e" : gold.includes(n) ? "#c8921a" : colour ? CLOTH[colour] : "#0c5c44", label, size * .5, won.includes(bet) ? "#1c1204" : "#fff");
      }
      for (const { x, y, color, below } of piles(players)) { g.fillStyle = color; g.strokeStyle = "#fff"; g.lineWidth = 4; g.beginPath(); g.arc(LX + x * CELL * .8, LY + y * ROW - below * 4, 15, 0, 7); g.fill(); g.stroke(); }
      return true;
    },
  };
}
