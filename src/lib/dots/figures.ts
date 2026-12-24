/** Everything that stands on the Earth, made of dots: x to the right, y up, size, and "" for the nation's own colour. */
export type Dot = [x: number, y: number, size: number, color: string];
export const INK = "#2b2a33";
const grid = (rows: string[], paint: Record<string, string>, size = 1.15): Dot[] => rows.flatMap((row, j) => [...row].flatMap((c, i) => c === " " ? [] : [[i - (row.length - 1) / 2, rows.length - 1 - j, size, paint[c] ?? ""] as Dot]));
const P = { w: "#fffaf0", g: "#ffc933", r: "#f2542d", k: "#57535f", b: "#8b6b4a", s: "#b9b3a6" };
export const FIGURES = {
  base: grid(["# # #", "#####", "##w##", "##w##"], P),
  city: grid(["  #  ", " ##  ", " #w #", "##w##", "#w##w"], P),
  mine: grid(["  g  ", " ggg ", "##g##", "#####"], P),
  gold: grid([" g ", "ggg"], P, 1.1),
  /** Two steps, so soldiers walk. */
  soldier: [[[0, 3.4, 1.25, "#f3c9a0"], [0, 2.2, 1.35, ""], [0, 1.2, 1.35, ""], [-0.7, 0.1, 0.85, P.k], [0.7, 0.1, 0.85, P.k], [1.2, 2, 0.75, P.k]], [[0, 3.6, 1.25, "#f3c9a0"], [0, 2.4, 1.35, ""], [0, 1.4, 1.35, ""], [-0.2, 0.2, 0.85, P.k], [0.3, 0.5, 0.85, P.k], [1.2, 2.3, 0.75, P.k]]] as Dot[][],
  ship: grid(["  #   ", "  ##  ", "  w   ", "bbbbbb", " bbbb "], P),
  rocket: [[0, 0, 1.7, P.r], [0, -1, 1.5, P.w], [0, -2, 1.5, P.w]] as Dot[],
  atom: [[0, 0, 2.6, P.k], [0, -1.6, 2.6, P.g], [0, -3.2, 2.4, P.k]] as Dot[],
};
export const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
export const mix = (a: string, b: string, k: number) => { const p = rgb(a), q = rgb(b); return "#" + p.map((v, i) => Math.round((v + (q[i] - v) * k) * 255).toString(16).padStart(2, "0")).join(""); };
/** White land gets a dark coast as well, or it would melt into the sea. */
export const pale = (c: string) => rgb(c).every(v => v > 0.85);
export const SEA_FILL = "#d8eef0", SEA_DOT = "#b4dbe0", FREE = "#cbbf9f", ICE_DOT = "#ffffff", BURNT = "#4a4450", GOLD_DOT = "#f0ab00";
