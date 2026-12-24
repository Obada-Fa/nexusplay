/**
 * Who plays Tower Tumble and who waits: two sides, up to two people each. The same rule as in PongArena: winners
 * stay, as many losers make room as there are people waiting, longest at the table first.
 */
export interface Person { id: string; name: string }
export interface Seat extends Person { side: 0 | 1; spot: 0 | 1; games: number }
/** `lobby`: before a match; `results`: after one. The game says which. */
export type Phase = "lobby" | "match" | "results";
/** What one phone shows. `after`: on the results, when others wait. */
export interface TableStatus { seated: boolean; queue: number; soon: boolean; after: "stay" | "out" | null; playing: string; phase: Phase }
export const MOST = 4;

export class Table {
  seats: Seat[] = [];
  /** Next one first. */
  queue: Person[] = [];
  phase: Phase = "lobby";
  private winner: 0 | 1 | null = null;
  private away: ReadonlySet<string> = new Set();

  private side(n: 0 | 1) { return this.seats.filter(s => s.side === n); }
  private place(p: Person, side: 0 | 1, games = 0) {
    const spot = this.side(side).some(s => s.spot === 0) ? 1 : 0;
    this.seats.push({ id: p.id, name: p.name, side, spot, games });
  }
  /** People who could play now. Whoever is away keeps their place in the line. */
  private get ready() { return this.queue.filter(p => !this.away.has(p.id)); }
  private take(): Person {
    const p = this.ready[0];
    this.queue.splice(this.queue.indexOf(p), 1);
    return p;
  }
  private fill() {
    while (this.seats.length < MOST && this.ready.length) this.place(this.take(), this.side(1).length < this.side(0).length ? 1 : 0);
  }
  /** Partners without opponents play each other. */
  private pair() {
    for (const n of [0, 1] as const) if (this.side(n).length === 2 && !this.side(n ? 0 : 1).length) Object.assign(this.side(n)[1], { side: n ? 0 : 1, spot: 0 });
  }

  /** Everybody in the room, in the order they came. */
  sync(room: readonly Person[], away: ReadonlySet<string>) {
    this.away = away;
    const here = new Map(room.map(p => [p.id, p]));
    this.queue = this.queue.filter(p => here.has(p.id));
    for (const s of this.seats.filter(s => !here.has(s.id))) {
      this.seats.splice(this.seats.indexOf(s), 1);
      // Whoever is next takes over the place, also in the middle of a match. After one, `next` sees to it.
      if (this.ready.length && this.phase !== "results") { const p = this.take(); this.seats.push({ id: p.id, name: p.name, side: s.side, spot: s.spot, games: 0 }); }
    }
    for (const p of room) if (!this.seats.some(s => s.id === p.id) && !this.queue.some(q => q.id === p.id)) this.queue.push({ id: p.id, name: p.name });
    if (this.phase !== "lobby") return;
    this.fill(); this.pair();
  }

  /** A match ended. null: a draw. */
  finish(winner: 0 | 1 | null) {
    this.phase = "results"; this.winner = winner;
    for (const s of this.seats) s.games++;
  }

  /** Who makes room: only as many as there are people waiting. After a draw it can be anybody. */
  private leavers() {
    if (this.seats.length < MOST) return [];
    const lost = this.seats.filter(s => this.winner === null || s.side !== this.winner);
    return lost.sort((a, b) => Number(this.away.has(b.id)) - Number(this.away.has(a.id)) || b.games - a.games).slice(0, Math.min(2, this.ready.length));
  }

  /** The line-up for the next match. */
  next() {
    if (this.phase !== "results") return;
    // With three, the one who has just played alone: whoever comes after them in a fixed order is next.
    const solo = this.seats.length === 3 ? this.seats.find(s => this.side(s.side).length === 1)?.id : undefined;
    const out = this.leavers(), gone = out.map(({ id, name }) => ({ id, name }));
    for (const s of out) Object.assign(s, this.take(), { games: 0 });
    this.queue.push(...gone);
    this.phase = "lobby"; this.winner = null;
    this.fill(); this.pair();
    if (this.seats.length === 3) {
      // In a fixed order, so everybody has a turn alone.
      const order = [...this.seats].sort((a, b) => (a.id < b.id ? -1 : 1));
      const [one] = order.splice((order.findIndex(s => s.id === solo) + 1) % 3, 1);
      Object.assign(one, { side: 1, spot: 0 });
      order.forEach((s, i) => Object.assign(s, { side: 0, spot: i }));
    }
  }

  status(id: string): TableStatus {
    const queue = this.queue.findIndex(p => p.id === id) + 1, seated = this.seats.some(s => s.id === id), names = (n: 0 | 1) => this.side(n).map(s => s.name).join(" & ") || "the computer";
    return {
      seated, queue, phase: this.phase, playing: this.seats.length ? `${names(0)} vs ${names(1)}` : "",
      soon: queue > 0 && queue <= Math.max(2, MOST - this.seats.length),
      after: !seated || this.phase !== "results" || !this.ready.length ? null : this.leavers().some(s => s.id === id) ? "out" : "stay",
    };
  }
}
