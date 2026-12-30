// The same table without 3D, for a browser that has none: the wheel from above on the left, the bets on the right.
import { ORDER, POCKET, TRACK, colorOf, plan } from "./spin.js";
import { field } from "./scene.js";

const CLOTH = { red: "#b3162b", black: "#15151c", green: "#0a8a4b" }, X = 470, Y = 500, R = 92, CELL = 88, LX = 860, LY = 250;
export function createFlat(canvas) {
  const g = canvas.getContext("2d"); canvas.width = 1920; canvas.height = 1080;
  let spin = plan(0), players = [], gold = [];
  const disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(X, Y, r, 0, 7); g.fill(); };
  const text = (t, x, y, size) => { g.fillStyle = "#fff"; g.font = `800 ${size}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, x, y); };
  const box = (cx, cz, w, h, c, t, size) => { const x = LX + cx * CELL * .8, y = LY + cz * CELL; g.fillStyle = c; g.fillRect(x, y, w * CELL * .8, h * CELL); g.strokeStyle = "#e9c46a"; g.lineWidth = 3; g.strokeRect(x, y, w * CELL * .8, h * CELL); text(t, x + w * CELL * .4, y + h * CELL / 2, size); };
  let state = [0, true], stale = true;
  return {
    quality() {}, dispose() {},
    number(n) { spin = plan(n); stale = true; },
    table(who, golden) { players = who; gold = golden; stale = true; },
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
      box(0, 0, 1, 3, gold.includes(0) ? "#c8921a" : CLOTH.green, 0, 40);
      for (let n = 1; n <= 36; n++) { const [cx, cz] = field(`n${n}`); box(cx - .5, cz - .5, 1, 1, gold.includes(n) ? "#c8921a" : CLOTH[colorOf(n)], n, 36); }
      ["1–12", "13–24", "25–36"].forEach((l, i) => box(1 + i * 4, 3, 4, 1, "#0c5c44", l, 40));
      [["Low", "#0c5c44"], ["Red", CLOTH.red], ["Black", CLOTH.black], ["High", "#0c5c44"]].forEach(([l, c], i) => box(1 + i * 3, 4, 3, 1, c, l, 40));
      const seen = new Map();
      for (const p of players) for (const { bet } of p.bets) { const [cx, cz] = field(bet), k = seen.get(bet) ?? 0; seen.set(bet, k + 1); g.fillStyle = p.color; g.strokeStyle = "#fff"; g.lineWidth = 4; g.beginPath(); g.arc(LX + cx * CELL * .8 + (k % 4 - 1) * 22, LY + cz * CELL + 20 + Math.floor(k / 4) * 16, 15, 0, 7); g.fill(); g.stroke(); }
      return true;
    },
  };
}
