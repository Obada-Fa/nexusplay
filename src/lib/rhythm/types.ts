export const DIRS = ["left", "down", "up", "right"] as const;
export type Dir = (typeof DIRS)[number];
export type Level = 0 | 1 | 2;
export const LEVELS = ["Easy", "Normal", "Hard"] as const;
/** t: milliseconds from the first sample of the song file. */
export interface Note { t: number; dir: Dir }
export interface Chart { format: 1; level: Level; notes: Note[] }
/** beats: every beat in ms, so a tempo that drifts needs no special case. */
export interface Grid { bpm: number; beats: number[]; steady: boolean }
export const isDir = (d: unknown): d is Dir => DIRS.includes(d as Dir);
/** Small repeatable random generator: same seed, same chart. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1] ?? 0; };
