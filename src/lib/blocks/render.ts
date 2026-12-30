// How Snake looks: flat square blocks on a dark board. Each player colour has its own mark, so that
// eight snakes can be told apart without telling the colours apart.
import type { BlocksEngine, Cell, Dir } from "./engine.ts";

/** In the order of the server's player colours, each drawn in 100 x 100 (filled with the even-odd rule). */
const COLORS = ["#ff5a5f", "#3b9dff", "#ffe14d", "#2ed573", "#b66dff", "#ff9416", "#f1f5f9", "#ff6fd0"];
const MARKS = [
  "",
  "M34 34H66V66H34Z",
  "M0 38H100V62H0Z",
  "M22 0H40V100H22Z M60 0H78V100H60Z",
  "M20 20H80V80H20Z M38 38H62V62H38Z",
  "M0 72L72 0H100V28L28 100H0Z",
  "M39 14H61V39H86V61H61V86H39V61H14V39H39Z",
  "M14 14H38V38H14Z M62 14H86V38H62Z M14 62H38V86H14Z M62 62H86V86H62Z",
];
export const markOf = (color: string) => MARKS[Math.max(0, COLORS.indexOf(color.toLowerCase()))];
export const INK = "#12291b", PAPER = "#fffbef", FOOD = "#f04a22", GRID = "#1c3a28";
const FONT = '"Ubuntu Sans derivative Nexus Play", "Ubuntu Sans", system-ui, sans-serif';

function block(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, mark: string) {
  const gap = Math.max(1, Math.round(size * 0.05)), side = size - 2 * gap;
  ctx.fillStyle = color;
  ctx.fillRect(x + gap, y + gap, side, side);
  if (!mark) return;
  ctx.save();
  ctx.translate(x + gap, y + gap); ctx.scale(side / 100, side / 100);
  ctx.fillStyle = INK; ctx.fill(new Path2D(mark), "evenodd");
  ctx.restore();
}
/** The head fills its whole cell and looks where it goes. */
function head(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, dir: Dir) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, size, size);
  const ahead = dir === "right" || dir === "down" ? 0.68 : 0.32, across = dir === "left" || dir === "right";
  for (const side of [0.27, 0.73]) {
    const [ex, ey] = across ? [ahead, side] : [side, ahead], r = size * 0.19;
    ctx.fillStyle = PAPER; ctx.fillRect(x + ex * size - r, y + ey * size - r, 2 * r, 2 * r);
    ctx.fillStyle = INK; ctx.fillRect(x + ex * size - r / 2, y + ey * size - r / 2, r, r);
  }
}

/** `cell`: size of one square in canvas pixels. `text`: size of the names at the start, 0 for none. */
export function renderBlocks(ctx: CanvasRenderingContext2D, game: BlocksEngine, cell: number, text: number) {
  const w = game.cols * cell, h = game.rows * cell, at = (c: Cell) => [c.x * cell, c.y * cell] as const;
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = GRID;
  for (let x = 1; x < game.cols; x++) ctx.fillRect(x * cell - 1, 0, 2, h);
  for (let y = 1; y < game.rows; y++) ctx.fillRect(0, y * cell - 1, w, 2);
  for (const f of game.food) {
    const [x, y] = at(f);
    ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, cell * 0.34, 0, 7);
    ctx.fillStyle = FOOD; ctx.fill();
    ctx.lineWidth = cell * 0.1; ctx.strokeStyle = PAPER; ctx.stroke();
  }
  for (const snake of game.snakes) {
    if (!snake.alive) continue;
    const color = game.seat(snake.id)!.color, mark = markOf(color);
    for (let i = snake.body.length - 1; i > 0; i--) block(ctx, ...at(snake.body[i]), cell, color, mark);
    head(ctx, ...at(snake.body[0]), cell, color, snake.dir);
  }
  if (game.phase !== "ready" || !text) return;
  ctx.font = `800 ${text}px ${FONT}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
  for (const snake of game.snakes) {
    const seat = game.seat(snake.id)!, [x, y] = at(snake.body[0]), pad = text * 0.25, width = ctx.measureText(seat.name).width + 2 * pad, tall = Math.min(cell * 1.8, text * 1.3);
    // In front of the head, where there is room.
    const left = Math.max(0, Math.min(w - width, snake.dir === "left" ? x - width - cell / 2 : x + cell * 1.5)), top = Math.max(0, Math.min(h - tall, y + cell / 2 - tall / 2));
    ctx.fillStyle = PAPER; ctx.fillRect(left, top, width, tall);
    ctx.lineWidth = Math.max(3, cell * 0.12); ctx.strokeStyle = seat.color; ctx.strokeRect(left, top, width, tall);
    ctx.fillStyle = INK; ctx.fillText(seat.name, left + pad, top + tall / 2 + text * 0.04);
  }
}
