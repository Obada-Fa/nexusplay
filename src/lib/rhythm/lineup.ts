/** Who plays and who waits. More people than places: after each song `SWAP` of the lowest places go to the back of the line. */
export const PLACES = 4, SWAP = 1;
export class Lineup {
  seats: string[] = [];
  line: string[] = [];
  private away = new Set<string>();
  add(id: string) { if (!this.has(id)) this.line.push(id); }
  has(id: string) { return this.seats.includes(id) || this.line.includes(id); }
  remove(id: string) { this.seats = this.seats.filter(x => x !== id); this.line = this.line.filter(x => x !== id); this.away.delete(id); }
  setAway(id: string, away: boolean) { if (away) this.away.add(id); else this.away.delete(id); }
  isAway(id: string) { return this.away.has(id); }
  /** Free places go to the first in line whose phone is there. */
  fill() {
    while (this.seats.length < PLACES) {
      const next = this.line.find(id => !this.away.has(id));
      if (!next) break;
      this.line = this.line.filter(id => id !== next); this.seats.push(next);
    }
  }
  /** ranking: best first. Somebody whose phone is gone makes room first. */
  rotate(ranking: string[]) {
    this.fill();
    const waiting = this.line.filter(id => !this.away.has(id)).length;
    const order = ranking.filter(id => this.seats.includes(id)).sort((a, b) => Number(this.away.has(a)) - Number(this.away.has(b)));
    const out = order.slice(1).slice(-Math.min(waiting, Math.max(SWAP, order.filter(id => this.away.has(id)).length)) || order.length);
    this.seats = this.seats.filter(id => !out.includes(id)); this.fill(); this.line.push(...out);
    return out;
  }
  /** 0: plays. 1: first in line. People without a phone at the moment don't count. */
  place(id: string) { return this.line.includes(id) ? this.line.filter(x => x === id || !this.away.has(x)).indexOf(id) + 1 : 0; }
}
