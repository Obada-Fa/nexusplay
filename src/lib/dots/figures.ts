/** The colours of Dot World: the Earth at night, with the lights of its towns. The models themselves are in models.ts. */
export const INK = "#0d0e12", PAPER = "#14161b", CARD = "#23262d", TEXT = "#f4eedd";
export const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
export const mix = (a: string, b: string, k: number) => { const p = rgb(a), q = rgb(b); return "#" + p.map((v, i) => Math.round((v + (q[i] - v) * k) * 255).toString(16).padStart(2, "0")).join(""); };
/** White land gets a dark coast as well, or it would melt into the sea. */
export const pale = (c: string) => rgb(c).every(v => v > 0.85);
export const SEA_FILL = "#121b22", SEA_DOT = "#1d2b34", SEA_EDGE = "#34454f", FREE = "#3b3a35", ICE_DOT = "#7f8a93";
/** Free land has a few shades, so that every land stands out from its neighbours; a border is a row of small dark dots. */
export const TONES = ["#3b3a35", "#46443c", "#32312d", "#4f4c43", "#403d34"], BORDER = "#8f8a78", WAR = "#fff6dc";
/** A town's light: one small warm dot on a land dot. */
export const LIGHT = "#ffdc8a";
/** A soldier small enough to draw a hundred of: x, y, size and colour, in two steps so he walks. "" is a light shade of the nation's colour, so he stands out on his own land; "own" is the colour itself. */
export type Dot = [x: number, y: number, size: number, color: string];
export const SOLDIER: Dot[][] = [
  [[0, 3.4, 1.25, "#f3c9a0"], [0, 4.05, 1.05, "own"], [0, 2.2, 1.35, ""], [0, 1.2, 1.35, ""], [-0.7, 0.1, 0.85, "#77737f"], [0.7, 0.1, 0.85, "#77737f"], [1.2, 2, 0.75, "#c9c4b6"]],
  [[0, 3.6, 1.25, "#f3c9a0"], [0, 4.25, 1.05, "own"], [0, 2.4, 1.35, ""], [0, 1.4, 1.35, ""], [-0.2, 0.2, 0.85, "#77737f"], [0.3, 0.5, 0.85, "#77737f"], [1.2, 2.3, 0.75, "#c9c4b6"]],
];
/** The colours of gold, food, steel and oil, and where the dots of each little picture sit: x, y and size. */
export const RES_COLOR = ["#ffbf1f", "#62c048", "#9fbbd0", "#2b2a33"];
export const RES_DOTS: [number, number, number][][] = [[[-0.55, 0.35, 0.5], [0.55, 0.35, 0.5], [0, -0.45, 0.5]], [[0, 0.5, 0.36], [-0.5, -0.2, 0.46], [0.5, -0.2, 0.46], [0, -0.7, 0.3]], [[-0.48, -0.48, 0.44], [0.48, -0.48, 0.44], [-0.48, 0.48, 0.44], [0.48, 0.48, 0.44]], [[0, 0.1, 0.78], [0, -0.62, 0.36]]];
