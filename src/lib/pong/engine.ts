import type { Player, PaddleDir, PongStatus } from "@/types/socket";
import type { OnSound } from "@/lib/sound/effects";

/** World units: the court is always 600 high and as wide as the screen's shape, so speed and paddle size look the same on every screen. */
export const PONG = { height: 600, paddleW: 14, paddleH: 90, margin: 30, ball: 8, paddleSpeed: 5, ballSpeed: 4, maxVx: 8, maxVy: 6, win: 5, serveSteps: 45, rematchSteps: 60 };
/**
 * Teams (3 or more players): each partner guards one half of the side. Whoever plays alone guards all of it with a
 * longer, quicker paddle; the sizes come from simulated games that ended about even.
 * The ball is faster than one against one, because half a side is easier to guard.
 */
export const TEAMS = { paddleH: 56, soloH: 70, soloSpeed: 7, awaySpeed: 3, ballSpeed: 6, maxVx: 15, maxVy: 10, speedUp: 1.1, firstServe: 150, queueWin: 3, nextSteps: 420 };
export type Side = "left" | "right";
export type Paddle = { id: string | null; name: string; color: string; y: number; dir: PaddleDir; away: boolean; games: number };
type Team = { paddles: Paddle[]; score: number };
const SIDES = ["left", "right"] as const;
const other = (side: Side): Side => side === "left" ? "right" : "left";
const paddle = (p: Player | null): Paddle => ({ id: p?.id ?? null, name: p?.name ?? "AI", color: p?.color ?? "#ffffff", y: 0, dir: "stop", away: false, games: 0 });

/** One step() is 1/60 s. */
export class PongEngine {
  width = 1067;
  phase: "serve" | "playing" | "over" = "serve";
  left: Team = { paddles: [paddle(null)], score: 0 };
  right: Team = { paddles: [paddle(null)], score: 0 };
  /** Players without a paddle, next one first. */
  queue: Paddle[] = [];
  ball = { x: 0, y: 0, vx: 0, vy: 0 };
  timer = 0;
  target = PONG.win;
  winner: Side | null = null;
  winnerName = "";
  /** Fades from 1 after a hit or a point, for the renderer. */
  flash: Record<Side, number> = { left: 0, right: 0 };
  /** Who plays alone when there are three; moves on after every game. */
  private alone = 2;
  private random: () => number;
  onSound?: OnSound;
  constructor(random: () => number = Math.random) { this.random = random; this.reset(); }

  // ── Court ─────────────────────────────────────────────────────────────────
  get teams() { return this.left.paddles.length + this.right.paddles.length > 2; }
  /** The part of the side a paddle may move in: [top, bottom, length, speed]. */
  zone(side: Side, i: number): [number, number, number, number] {
    const H = PONG.height;
    if (!this.teams) return [0, H, PONG.paddleH, PONG.paddleSpeed];
    if (this[side].paddles.length === 1) return [0, H, TEAMS.soloH, TEAMS.soloSpeed];
    return [i * H / 2, (i + 1) * H / 2, TEAMS.paddleH, PONG.paddleSpeed];
  }
  private centre() {
    for (const side of SIDES) this[side].paddles.forEach((p, i) => { const [top, bottom, len] = this.zone(side, i); p.y = (top + bottom - len) / 2; p.dir = "stop"; });
  }
  /** Same players, new game. */
  reset() {
    this.left.score = this.right.score = 0; this.winner = null; this.winnerName = "";
    this.target = this.queue.length ? TEAMS.queueWin : PONG.win;
    this.centre(); this.serve();
    if (this.teams) this.timer = TEAMS.firstServe;
  }
  private serve() {
    this.phase = "serve"; this.timer = PONG.serveSteps;
    this.ball = { x: this.width / 2, y: PONG.height / 2, vx: (this.teams ? TEAMS.ballSpeed : PONG.ballSpeed) * (this.random() > 0.5 ? 1 : -1), vy: (this.random() - 0.5) * (this.teams ? 5 : 3) };
  }
  resize(width: number) {
    this.ball.x *= width / this.width;
    this.width = width;
  }

  // ── Players ───────────────────────────────────────────────────────────────
  private humans() { return [...this.left.paddles, ...this.right.paddles].filter(p => p.id); }
  private find(id: string) { return this.humans().find(p => p.id === id) ?? this.queue.find(p => p.id === id); }
  sideOf(id: string): Side | null { return SIDES.find(s => this[s].paddles.some(p => p.id === id)) ?? null; }
  names(side: Side) { return this[side].paddles.map(p => p.name).join(" & "); }

  /** Two players play each other, a third one waits for the next game, which is played in teams. */
  addPlayer(p: Player): Side | null {
    if (this.find(p.id)) return this.sideOf(p.id);
    const side = SIDES.find(s => this[s].paddles[0].id === null);
    if (!side) { this.queue.push(paddle(p)); return null; }
    this[side].paddles = [{ ...paddle(p), y: this[side].paddles[0].y }];
    return side;
  }
  /** Seats everybody who joined so far and starts from 0 – 0. */
  start() { this.arrange(); this.reset(); }
  removePlayer(id: string) {
    this.queue = this.queue.filter(p => p.id !== id);
    const side = this.sideOf(id);
    if (!side) return;
    const team = this[side], i = team.paddles.findIndex(p => p.id === id);
    const nextUp = this.queue.find(p => !p.away) ?? this.queue[0];
    if (nextUp) { // The next in line takes over the paddle.
      this.queue = this.queue.filter(p => p !== nextUp);
      team.paddles[i] = { ...nextUp, y: team.paddles[i].y, dir: "stop", games: 0 };
      return;
    }
    team.paddles.splice(i, 1);
    if (team.paddles.length) { this.fit(); return; }
    team.paddles = [paddle(null)];
    // Partners who are left without opponents play each other.
    if (this[other(side)].paddles.length === 2) { team.paddles = [this[other(side)].paddles.pop()!]; this.reset(); }
    else this.fit();
  }
  /** Keeps every paddle inside its zone when the teams change during a game. */
  private fit() { for (const side of SIDES) this[side].paddles.forEach((p, i) => { const [top, bottom, len] = this.zone(side, i); p.y = Math.max(top, Math.min(bottom - len, p.y)); }); }
  /** A dropped phone: one against one the paddle stands still, in a team the computer minds it, slowly. */
  setAway(id: string, away: boolean) { const p = this.find(id); if (p) { p.away = away; p.dir = "stop"; } }

  /** Losers who make room, longest on court first and only as many as there are people waiting. */
  private leavers() {
    if (!this.winner || this.humans().length < 4) return [];
    return [...this[other(this.winner)].paddles].sort((a, b) => Number(b.away) - Number(a.away) || b.games - a.games).slice(0, this.queue.length);
  }
  /** Teams for the next game. */
  private arrange() {
    const court = this.humans(), all = [...court, ...this.queue], n = all.length;
    if (n < 2) { this.queue = []; if (n) { this.left.paddles = all; this.right.paddles = [paddle(null)]; } return; }
    if (n === 2) { this.queue = []; if (court.length < 2 || !this.left.paddles[0].id || !this.right.paddles[0].id) { this.left.paddles = [all[0]]; this.right.paddles = [all[1]]; } return; }
    if (n === 3) {
      // In a fixed order, so everybody has a turn alone.
      this.alone = (this.alone + 1) % 3;
      const order = all.sort((a, b) => (a.id! < b.id! ? -1 : 1));
      this.right.paddles = [order[this.alone]]; this.left.paddles = order.filter((_, i) => i !== this.alone);
      this.queue = []; return;
    }
    if (court.length === 4 && this.queue.length && this.winner) {
      // Winners stay. As many losers leave as there are people to replace them, longest on court first.
      const lose = other(this.winner), ready = [...this.queue].sort((a, b) => Number(a.away) - Number(b.away)).slice(0, 2), out = this.leavers();
      this[lose].paddles = [...this[lose].paddles.filter(p => !out.includes(p)), ...ready];
      this.queue = [...this.queue.filter(p => !ready.includes(p)), ...out];
      for (const p of out) p.games = 0;
      return;
    }
    // Four or more for the first time: fill both sides, keep whoever already has a paddle where they are.
    this.left.paddles = this.left.paddles.filter(p => p.id); this.right.paddles = this.right.paddles.filter(p => p.id);
    while (this.left.paddles.length + this.right.paddles.length < 4) (this.right.paddles.length < this.left.paddles.length ? this.right : this.left).paddles.push(this.queue.shift()!);
  }
  move(id: string, dir: PaddleDir) { const p = this.humans().find(p => p.id === id); if (p) p.dir = dir; }
  release() { for (const p of this.humans()) p.dir = "stop"; }

  // ── Games ─────────────────────────────────────────────────────────────────
  get canRematch() { return this.phase === "over" && !this.queue.length && this.timer <= TEAMS.nextSteps - PONG.rematchSteps; }
  rematch(id?: string) { if (this.canRematch && (id === undefined || this.sideOf(id))) this.nextGame(); }
  private nextGame() { this.arrange(); this.reset(); }

  step() {
    for (const side of SIDES) this.flash[side] = Math.max(0, this.flash[side] - 0.05);
    if (this.timer > 0) this.timer--;
    if (this.phase === "over") {
      // Somebody is waiting for a turn, so the next game starts by itself.
      if (this.timer <= 0 && this.queue.length) this.nextGame();
      return;
    }
    for (const side of SIDES) this[side].paddles.forEach((p, i) => this.movePaddle(p, this.zone(side, i)));
    if (this.phase === "serve") { if (this.timer <= 0) { this.phase = "playing"; this.onSound?.(this.left.score + this.right.score ? "serve" : "go"); } return; }

    const b = this.ball, r = PONG.ball;
    b.x += b.vx; b.y += b.vy;
    if (b.y - r <= 0 || b.y + r >= PONG.height) this.onSound?.("wall", { pan: b.x / this.width * 2 - 1 });
    if (b.y - r <= 0) { b.y = r; b.vy = Math.abs(b.vy); }
    if (b.y + r >= PONG.height) { b.y = PONG.height - r; b.vy = -Math.abs(b.vy); }
    const lx = PONG.margin, rx = this.width - PONG.margin - PONG.paddleW;
    if (b.vx < 0 && b.x - r <= lx + PONG.paddleW && b.x + r >= lx && this.bounce("left")) b.x = lx + PONG.paddleW + r;
    else if (b.vx > 0 && b.x + r >= rx && b.x - r <= rx + PONG.paddleW && this.bounce("right")) b.x = rx - r;
    if (b.x < -50) this.point("right");
    else if (b.x > this.width + 50) this.point("left");
  }
  private movePaddle(p: Paddle, [top, bottom, len, speed]: [number, number, number, number]) {
    const cpu = !p.id || (p.away && this.teams), max = p.id ? TEAMS.awaySpeed : speed;
    const dy = cpu ? Math.max(-max, Math.min(max, this.ball.y - len / 2 - p.y)) : p.dir === "up" ? -speed : p.dir === "down" ? speed : 0;
    p.y = Math.max(top, Math.min(bottom - len, p.y + dy));
  }
  /** Sends the ball back if one of the side's paddles is there. */
  private bounce(side: Side) {
    const b = this.ball, rules = this.teams ? TEAMS : { ...PONG, speedUp: 1.05 };
    const i = this[side].paddles.findIndex((p, i) => b.y >= p.y && b.y <= p.y + this.zone(side, i)[2]);
    if (i < 0) return false;
    b.vx = Math.max(-rules.maxVx, Math.min(rules.maxVx, -b.vx * rules.speedUp));
    b.vy = Math.max(-rules.maxVy, Math.min(rules.maxVy, b.vy + ((b.y - this[side].paddles[i].y) / this.zone(side, i)[2] - 0.5) * 2 * (this.teams ? 1.6 : 1)));
    this.flash[side] = 1;
    this.onSound?.("hit", { pan: side === "left" ? -0.8 : 0.8, v: Math.abs(b.vx) / rules.maxVx });
    return true;
  }
  private point(side: Side) {
    this[side].score++;
    if (this[side].score < this.target) { this.onSound?.("point", { pan: side === "left" ? -0.5 : 0.5 }); this.serve(); return; }
    this.onSound?.("win");
    this.phase = "over"; this.winner = side; this.winnerName = this.names(side); this.timer = TEAMS.nextSteps;
    for (const p of this.humans()) p.games++;
  }

  status(playerId: string): PongStatus {
    const side = this.sideOf(playerId), foe = side ? other(side) : "right", team = side ? this[side].paddles : [], i = team.findIndex(p => p.id === playerId);
    const queue = this.queue.findIndex(p => p.id === playerId) + 1, over = this.phase === "over", turnover = this.queue.length > 0;
    const leaving = over && this.leavers().some(p => p.id === playerId), free = 4 - this.humans().length || 2;
    return {
      playerId, phase: this.phase, side, score: side ? this[side].score : 0, rival: this.names(foe), rivalScore: this[foe].score,
      won: side !== null && this.winner === side, winner: this.winner ? this.winnerName : null, canRematch: this.canRematch,
      playing: `${this.names("left")} vs ${this.names("right")}`, target: this.target,
      partner: team.find(p => p.id !== playerId)?.name ?? "", spot: team.length === 2 ? (i ? "bottom" : "top") : null, solo: this.teams && team.length === 1,
      queue, waiting: this.queue.length, gamesToGo: queue <= free ? Math.min(1, queue) : 1 + Math.ceil((queue - free) / 2),
      nextIn: over && turnover ? Math.max(1, Math.ceil(this.timer / 60)) : 0,
      next: !over || !turnover ? null : queue ? (queue <= free ? "in" : null) : leaving ? "out" : "stay",
    };
  }
}
