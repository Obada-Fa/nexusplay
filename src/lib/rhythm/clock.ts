import { median } from "./types.ts";

/** Offset (reference clock − own clock) from pings. Delay can only be added, so the fastest recent round trip is the most honest: its error is at most rtt/2. */
export class ClockSync {
  private samples: { rtt: number; offset: number; at: number }[] = [];
  add(sent: number, remote: number, received: number) {
    const rtt = received - sent;
    if (!(rtt >= 0) || !Number.isFinite(remote)) return;
    this.samples.push({ rtt, offset: remote - (sent + received) / 2, at: received });
    if (this.samples.length > 40) this.samples.shift();
  }
  /** After the phone slept or changed network the old samples say nothing. */
  clear() { this.samples = []; }
  private get best() {
    const now = this.samples.at(-1)?.at ?? 0;
    // Clocks drift up to about 0.05 ms a second, so an old sample slowly loses its lead.
    const cost = (s: { rtt: number; at: number }) => s.rtt / 2 + (now - s.at) * 0.00005;
    return this.samples.reduce<(typeof this.samples)[0] | null>((a, b) => (!a || cost(b) < cost(a) ? b : a), null);
  }
  get offset() { return this.best?.offset ?? 0; }
  get rtt() { return this.best?.rtt ?? Infinity; }
  get ready() { return this.samples.length >= 5; }
}

/** Page time → position in the song, from the audio clock. One reading wobbles, the median of about a second doesn't. */
export class SongClock {
  private diffs: number[] = [];
  private startedAt = 0;
  /** Feed every frame with getOutputTimestamp(), both in ms. */
  read(contextMs: number, pageMs: number) { this.diffs.push(contextMs - pageMs); if (this.diffs.length > 61) this.diffs.shift(); }
  /** Enough readings to trust. */
  get ready() { return this.diffs.length >= 8; }
  /** contextMs at which the first sample of the song plays. After a pause: the new start minus the part already played. */
  start(contextMs: number) { this.startedAt = contextMs; }
  /** Forget old readings after the audio stood still. */
  reset() { this.diffs = []; }
  /** tvDelay: how much later people hear it than the computer sends it. */
  at(pageMs: number, tvDelay = 0) { return pageMs + median(this.diffs) - this.startedAt - tvDelay; }
}

const spread = (xs: number[]) => { const m = median(xs); return median(xs.map(x => Math.abs(x - m))); };
/** Everybody swipes to the same beats: what they share is the TV's delay, what is left is the person and the phone. Null: too few steady swipes, change nothing. */
export function calibrate(errors: Record<string, number[]>): { tv: number; players: Record<string, number> } | null {
  const good = Object.entries(errors).filter(([, e]) => e.length >= 5 && spread(e) < 45);
  if (!good.length) return null;
  const tv = Math.max(-50, Math.min(350, Math.round(median(good.map(([, e]) => median(e))))));
  return { tv, players: Object.fromEntries(good.map(([id, e]) => [id, Math.max(-40, Math.min(40, Math.round(median(e) - tv)))])) };
}
