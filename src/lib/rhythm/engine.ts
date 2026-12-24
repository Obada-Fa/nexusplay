import { isDir, type Chart, type Dir, type Level, type Note } from "./types.ts";

export const RULES = { perfect: 45, great: 90, good: 135, easyScale: 1.3, wait: 150, countdown: 3000, unnoticed: 14000, accuracyPoints: 85000, streakPoints: 15000 };
export type Verdict = "PERFECT" | "GREAT" | "GOOD" | "MISS" | "WRONG WAY";
type State = "PERFECT" | "GREAT" | "GOOD" | "MISS" | "SKIP" | null;
const WORTH = { PERFECT: 1, GREAT: 0.7, GOOD: 0.4 };
export type Phase = "waiting" | "playing" | "finished";
export interface RhythmPlayer { id: string; name: string; color: string }

/** One player's arrows and score. Works in song milliseconds as the player hears them. */
export class Track {
  notes: (Note & { state: State })[];
  level: Level;
  combo = 0; best = 0; away = false;
  counts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0, SKIP: 0 };
  last: { verdict: Verdict; dir: Dir; error: number | null; at: number } | null = null;
  private next = 0;
  private lastSwipe = -Infinity;
  constructor(chart: Chart) { this.level = chart.level; this.notes = chart.notes.map(n => ({ ...n, state: null })); }
  /** Easy is more forgiving: a beginner's timing is wider. */
  get scale() { return this.level === 0 ? RULES.easyScale : 1; }
  swipe(dir: Dir, t: number) {
    this.lastSwipe = Math.max(this.lastSwipe, t);
    const reach = RULES.good * this.scale, near: (Note & { state: State })[] = [];
    for (let i = this.next; i < this.notes.length && this.notes[i].t <= t + reach; i++) if (!this.notes[i].state && this.notes[i].t >= t - reach) near.push(this.notes[i]);
    if (!near.length) return null; // between arrows: no reward and no penalty
    near.sort((a, b) => Math.abs(t - a.t) - Math.abs(t - b.t));
    const hit = near.find(n => n.dir === dir);
    if (!hit) { this.fail(near[0], "WRONG WAY", t); return this.last; } // uses the arrow up, so waving all ways doesn't pay
    const error = t - hit.t, off = Math.abs(error) / this.scale, verdict = off <= RULES.perfect ? "PERFECT" : off <= RULES.great ? "GREAT" : "GOOD";
    hit.state = verdict; this.counts[verdict]++; this.combo++; this.best = Math.max(this.best, this.combo);
    return this.last = { verdict, dir, error, at: t };
  }
  private fail(n: Note & { state: State }, verdict: Verdict, at: number) { n.state = "MISS"; this.counts.MISS++; this.combo = 0; this.last = { verdict, dir: n.dir, error: null, at }; }
  /** Settles arrows nobody can hit any more. It waits a little, because a swipe may still be under way on slow Wi-Fi. */
  advance(t: number) {
    for (; this.next < this.notes.length; this.next++) {
      const n = this.notes[this.next];
      if (!n.state) { if (t <= n.t + RULES.good * this.scale + RULES.wait) break; if (this.away) this.skip(n); else this.fail(n, "MISS", t); }
    }
  }
  private skip(n: Note & { state: State }) { n.state = "SKIP"; this.counts.SKIP++; }
  setAway(away: boolean, t: number) {
    if (away && !this.away) {
      this.combo = 0;
      // The server needs about ten seconds to notice a dead phone. What passed since its last swipe wasn't the player's fault.
      const since = Math.max(this.lastSwipe, t - RULES.unnoticed);
      for (const n of this.notes) { if (n.t > t) break; if (n.t > since && n.state === "MISS") { this.counts.MISS--; this.skip(n); } }
    }
    else if (this.away) for (const n of this.notes) { if (n.t > t + 1000) break; if (!n.state) this.skip(n); } // a second to get going again
    this.away = away;
  }
  /** 0–1 over the arrows so far, without the ones that passed while the phone was gone. */
  get accuracy() { const c = this.counts, n = c.PERFECT + c.GREAT + c.GOOD + c.MISS; return n ? (c.PERFECT + c.GREAT * WORTH.GREAT + c.GOOD * WORTH.GOOD) / n : 0; }
  /** Flawless is 100,000 on every level, so a beginner on Easy can beat a good player on Hard. */
  get score() {
    const c = this.counts, n = this.notes.length || 1;
    return Math.round(RULES.accuracyPoints * (c.PERFECT + c.GREAT * WORTH.GREAT + c.GOOD * WORTH.GOOD) / n + RULES.streakPoints * this.best / n);
  }
}

export class RhythmEngine {
  phase: Phase = "waiting";
  time = -RULES.countdown;
  length = 0;
  players = new Map<string, RhythmPlayer & { level: Level; shift: number }>();
  tracks = new Map<string, Track>();
  private charts: Record<Level, Chart> | null = null;

  /** At most four play; null means full. shift: this player's own rest from the TV set-up. */
  addPlayer(p: RhythmPlayer, level: Level = 0, shift = 0) {
    const known = this.players.get(p.id);
    if (known) { this.setAway(p.id, false); return known; }
    if (this.players.size >= 4) return null;
    const player = { ...p, level, shift }; this.players.set(p.id, player);
    if (this.phase === "playing" && this.charts) { const t = new Track(this.charts[level]); t.setAway(true, this.time); t.setAway(false, this.time); this.tracks.set(p.id, t); }
    return player;
  }
  removePlayer(id: string) { this.players.delete(id); this.tracks.delete(id); }
  setLevel(id: string, level: Level) { const p = this.players.get(id); if (p && this.phase !== "playing") p.level = level; }
  setAway(id: string, away: boolean) { this.tracks.get(id)?.setAway(away, this.time); }
  start(charts: Record<Level, Chart>, length: number) {
    this.charts = charts; this.length = length; this.time = -RULES.countdown; this.phase = "playing";
    this.tracks = new Map([...this.players.values()].map(p => [p.id, new Track(charts[p.level])]));
  }
  rematch() { if (this.charts && this.phase === "finished") this.start(this.charts, this.length); }
  /** t: song time of the swipe itself, not of its arrival. */
  swipe(id: string, dir: unknown, t: number) {
    const p = this.players.get(id), track = this.tracks.get(id);
    return this.phase === "playing" && p && track && isDir(dir) && Number.isFinite(t) ? track.swipe(dir, t - p.shift) : null;
  }
  /** Every frame with the song clock. While paused the clock stands still, so nothing happens here either. */
  advance(t: number) {
    if (this.phase !== "playing") return;
    this.time = t;
    for (const track of this.tracks.values()) track.advance(t);
    if (t > this.length + 500) { for (const track of this.tracks.values()) track.advance(Infinity); this.phase = "finished"; }
  }
  /** Same score: the harder level, then the longer streak goes first. Still the same: a shared place. */
  ranking() {
    const rows = [...this.tracks].flatMap(([id, t]) => { const p = this.players.get(id); return p ? [{ id, name: p.name, color: p.color, level: t.level, score: t.score, accuracy: t.accuracy, best: t.best, counts: t.counts, place: 1 }] : []; });
    const order = (a: (typeof rows)[0], b: (typeof rows)[0]) => b.score - a.score || b.level - a.level || b.best - a.best;
    rows.sort(order).forEach((r, i) => { r.place = i && order(rows[i - 1], r) === 0 ? rows[i - 1].place : i + 1; });
    return rows;
  }
  /** For the score of the evening. */
  places() { return this.ranking().map(r => ({ ids: [r.id], place: r.place })); }
  /** What a phone shows. It never gets the arrows themselves: they are on the TV, and a changed page could play them. */
  status(id: string) {
    const t = this.tracks.get(id), p = this.players.get(id);
    return { playerId: id, phase: this.phase, playing: Boolean(t), level: p?.level ?? 0, score: t?.score ?? 0, combo: t?.combo ?? 0, last: t?.last?.verdict ?? null, place: this.ranking().find(r => r.id === id)?.place ?? 0, players: this.tracks.size };
  }
}
