/** The colours of Dot World: a map at night, with flat bright colours for the nations. No glow, no blur. */
export const INK = "#0d0e12", PAPER = "#14161b", CARD = "#23262d", TEXT = "#f4eedd";
/** The sea, land that nobody can take, land that nobody owns yet, a coast and a border. */
export const SEA_FILL = "#101a22", OTHER_FILL = "#19232b", FREE = "#3a3d42", COAST = "#5d6b76", BORDER = "#0d0e12";
export const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
export const mix = (a: string, b: string, k: number) => { const p = rgb(a), q = rgb(b); return "#" + p.map((v, i) => Math.round((v + (q[i] - v) * k) * 255).toString(16).padStart(2, "0")).join(""); };
/** A nation's land is its colour turned down, so that its soldiers, in the full colour, stand out on it. */
export const landColor = (c: string) => mix(c, PAPER, 0.42);
