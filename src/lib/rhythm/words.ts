import { fitText, LEAST } from "../../look/fit.ts";
import type { Mine } from "./library.ts";

/** What ArrowJam's screens between songs say, and how it fits. Sizes are units of a 1920 x 1080 picture (look/look.css). */
type Width = (text: string) => number;

/** The line about a song, apart: how long it is, and everything else. */
export function aboutSong(note: string): { time: string; lines: string[] } {
  const parts = note.split(" · "), time = parts.find(p => /^\d+:\d\d$/.test(p)) ?? "";
  return { time, lines: parts.filter(p => p && p !== time).map(p => p[0].toUpperCase() + p.slice(1)) };
}

/** A title for the tab. Even the longest stays at a size a TV may have: three lines, and then cut off with "…". */
export function tabTitle(title: string, room: number, tall: number, most: number, width: Width): string[] {
  const fit = fitText(title, room, tall, most, width);
  if (fit.size >= LEAST) return fit.lines;
  let rest = [...new Intl.Segmenter().segment(title)].map(s => s.segment); const lines: string[] = [], fits = (text: string) => width(text) * LEAST <= room;
  while (rest.length && lines.length < 3) {
    const last = lines.length === 2; let n = rest.length;
    while (n > 1 && !fits(rest.slice(0, n).join("").trimEnd() + (last && n < rest.length ? "…" : ""))) n--;
    // Between words, unless that leaves the line nearly empty.
    const gap = rest.slice(0, n + 1).lastIndexOf(" "); if (!last && n < rest.length && gap > n / 2) n = gap;
    lines.push(rest.slice(0, n).join("").trim() + (last && n < rest.length ? "…" : "")); rest = rest.slice(n);
    while (rest[0] === " ") rest.shift();
  }
  return lines;
}

/** Names side by side in `room`: only the longest get less than they need, so a short name is never cut. Returns the most one may have. */
export function mostPerName(widths: number[], room: number): number {
  const all = [...widths].sort((a, b) => a - b); let left = room;
  for (let i = 0; i < all.length; i++) { const share = left / (all.length - i); if (all[i] > share) return Math.floor(share); left -= all[i]; }
  return Infinity;
}

/** People's own songs, and whether they stay. "": nobody added any. `short`: only what will be lost. */
export function keeping(mine: Mine, short = false): string {
  const { count, loose } = mine, gone = `${loose === count ? count > 1 ? "All of them" : "It" : `${loose} of them`} will be gone when this page closes.`;
  if (!count) return "";
  if (short) return loose ? `${loose === 1 ? "1 song" : `${loose} songs`} will be gone when this page closes` : "";
  const songs = `Your music: ${count} ${count > 1 ? "songs" : "song"}`;
  return loose ? `${songs}. ${gone} ${mine.why}.`.replace("?.", "?") : `${songs}, ${mine.space} in this browser.${mine.promised ? "" : " Keep your own copies: a private window or a full disk can clear these."}`;
}
