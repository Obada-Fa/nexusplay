/** Text that has to fit: as large as possible on one line, and on two before it gets small. */
export interface Fitted { lines: string[]; size: number }
/** The smallest letters on a TV, in its units (look.css). */
export const LEAST = 48;
/** `width`: how wide a text is at size 1. `tall`: room for two lines, one above the other. */
export function fitText(text: string, room: number, tall: number, most: number, width: (text: string) => number): Fitted {
  const one = Math.min(most, Math.floor(room / Math.max(width(text), 0.01)));
  const letters = [...new Intl.Segmenter().segment(text)].map(s => s.segment);
  if (one >= Math.max(LEAST, most * 0.6) || letters.length < 2) return { lines: [text], size: one };
  let best: Fitted = { lines: [text], size: one }, score = one;
  for (let i = 1; i < letters.length; i++) {
    const lines = [letters.slice(0, i).join("").trim(), letters.slice(i).join("").trim()];
    if (!lines[0] || !lines[1]) continue;
    const longest = Math.max(...lines.map(width)), size = Math.min(most, Math.floor(tall / 2 / LINE), Math.floor(room / longest));
    // Between words, or after a hyphen, even if that is a little smaller than in the middle of a word.
    const between = letters[i] === " " || letters[i - 1] === " " || letters[i - 1] === "-", worth = (between ? size * 1.5 : size) - longest / 100; // the same size: two lines about as long
    if (worth > score) { best = { lines, size }; score = worth; }
  }
  return best;
}
/** Lines that are already chosen, all in the same size. */
export function fitLines(lines: string[], room: number, tall: number, most: number, width: (text: string) => number): Fitted {
  return { lines, size: Math.min(most, Math.floor(tall / lines.length / LINE), Math.floor(room / Math.max(0.01, ...lines.map(width)))) };
}
/** Height of a line, as a part of the letter size. */
export const LINE = 1.05;
