/** The colours of Dot World and the small pictures of what a land gives. The models themselves are in models.ts. */
export const INK = "#2b2a33";
export const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
export const mix = (a: string, b: string, k: number) => { const p = rgb(a), q = rgb(b); return "#" + p.map((v, i) => Math.round((v + (q[i] - v) * k) * 255).toString(16).padStart(2, "0")).join(""); };
/** White land gets a dark coast as well, or it would melt into the sea. */
export const pale = (c: string) => rgb(c).every(v => v > 0.85);
export const SEA_FILL = "#d8eef0", SEA_DOT = "#b4dbe0", FREE = "#cbbf9f", ICE_DOT = "#ffffff";
/** Free land has a few shades, so that every land stands out from its neighbours; a border is a row of small dark dots. */
export const TONES = ["#cbbf9f", "#d8cdae", "#beb18f", "#e2d8bc", "#c9b78c"], BORDER = "#45413f";
/** The colours of gold, food, steel and oil, and where the dots of each little picture sit: x, y and size. */
export const RES_COLOR = ["#f0ab00", "#57b040", "#8fa9bd", "#2b2a33"];
export const RES_DOTS: [number, number, number][][] = [[[-0.55, 0.35, 0.5], [0.55, 0.35, 0.5], [0, -0.45, 0.5]], [[0, 0.5, 0.36], [-0.5, -0.2, 0.46], [0.5, -0.2, 0.46], [0, -0.7, 0.3]], [[-0.48, -0.48, 0.44], [0.48, -0.48, 0.44], [-0.48, 0.48, 0.44], [0.48, 0.48, 0.44]], [[0, 0.1, 0.78], [0, -0.62, 0.36]]];
