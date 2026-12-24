// Plain JavaScript: server.js uses this too, and must run on a Node that can't read TypeScript.
/** @param {number[]} xs */
const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1] ?? 0;
export const LIMITS = { future: 5, minAge: 60, maxAge: 250, slack: 30, minSwipes: 16, badShare: 0.12 };

/** Checks one phone's claimed swipe times (server clock). The phone is not trusted: impossible times move to the nearest possible one, and a phone that keeps sending them is judged by arrival. */
export class PhoneTrust {
  /** @type {number[]} */ rtts = [];
  bad = 0;
  total = 0;
  /** Round trip measured by the server, at moments it picks itself. @param {number} ms */
  addRtt(ms) { if (ms >= 0) { this.rtts.push(ms); if (this.rtts.length > 30) this.rtts.shift(); } }
  get allowedAge() {
    const s = [...this.rtts].sort((a, b) => a - b);
    return s.length < 5 ? LIMITS.maxAge : Math.min(LIMITS.maxAge, Math.max(LIMITS.minAge, s[Math.floor(s.length * 0.95)] + LIMITS.slack));
  }
  get distrusted() { return this.total >= LIMITS.minSwipes && this.bad / this.total > LIMITS.badShare; }
  /** null: a phone that hasn't synced its clock yet. That's honest, so it is judged by arrival and not held against it. @param {unknown} claimed @param {number} arrived */
  check(claimed, arrived) {
    const usual = median(this.rtts) / 2;
    if (claimed === null) return arrived - usual;
    this.total++;
    if (typeof claimed !== "number" || !Number.isFinite(claimed)) { this.bad++; return arrived - usual; }
    if (claimed > arrived + LIMITS.future || claimed < arrived - this.allowedAge) this.bad++;
    return this.distrusted ? arrived - usual : Math.min(arrived, Math.max(arrived - this.allowedAge, claimed));
  }
}

/** Lets short bursts through and then a steady number per second: nobody swipes 15 times a second. */
export class Bucket {
  /** @param {number} burst @param {number} perSecond */
  constructor(burst, perSecond) { this.burst = burst; this.rate = perSecond / 1000; this.left = burst; this.at = 0; }
  /** @param {number} now */
  take(now) {
    this.left = Math.min(this.burst, this.left + Math.max(0, now - this.at) * this.rate); this.at = now;
    if (this.left < 1) return false;
    this.left--; return true;
  }
}
