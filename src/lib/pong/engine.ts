import type { Player, PaddleDir, PongStatus } from "@/types/socket";

/** World units: the court is always 600 high and as wide as the screen's shape, so speed and paddle size look the same on every screen. */
export const PONG = { height: 600, paddleW: 14, paddleH: 90, margin: 30, ball: 8, paddleSpeed: 5, ballSpeed: 4, maxVx: 8, maxVy: 6, win: 5, serveSteps: 45, rematchSteps: 60 };
export type Side = "left" | "right";
type Seat = { id: string | null; name: string; color: string; y: number; score: number; dir: PaddleDir };
const cpu = (): Seat => ({ id: null, name: "AI", color: "#ffffff", y: PONG.height / 2 - PONG.paddleH / 2, score: 0, dir: "stop" });

/** One step() is 1/60 s. */
export class PongEngine {
  width = 1067;
  phase: "serve" | "playing" | "over" = "serve";
  left = cpu();
  right = cpu();
  ball = { x: 0, y: 0, vx: 0, vy: 0 };
  timer = 0;
  winner: Side | null = null;
  /** Fades from 1 after a hit or a point, for the renderer. */
  flash: Record<Side, number> = { left: 0, right: 0 };
  private random: () => number;
  constructor(random: () => number = Math.random) { this.random = random; this.reset(); }

  reset() {
    for (const s of [this.left, this.right]) { s.score = 0; s.dir = "stop"; s.y = PONG.height / 2 - PONG.paddleH / 2; }
    this.winner = null;
    this.serve();
  }
  private serve() {
    this.phase = "serve"; this.timer = PONG.serveSteps;
    this.ball = { x: this.width / 2, y: PONG.height / 2, vx: PONG.ballSpeed * (this.random() > 0.5 ? 1 : -1), vy: (this.random() - 0.5) * 3 };
  }
  resize(width: number) {
    this.ball.x *= width / this.width;
    this.width = width;
  }

  sideOf(id: string): Side | null { return this.left.id === id ? "left" : this.right.id === id ? "right" : null; }
  addPlayer(p: Player): Side | null {
    const taken = this.sideOf(p.id);
    if (taken) return taken;
    const side: Side | null = !this.left.id ? "left" : !this.right.id ? "right" : null;
    if (side) Object.assign(this[side], { id: p.id, name: p.name, color: p.color, dir: "stop" });
    return side;
  }
  removePlayer(id: string) {
    const side = this.sideOf(id);
    if (side) Object.assign(this[side], { id: null, name: "AI", color: "#ffffff", dir: "stop" });
  }
  move(id: string, dir: PaddleDir) { const side = this.sideOf(id); if (side) this[side].dir = dir; }
  release() { this.left.dir = "stop"; this.right.dir = "stop"; }
  get canRematch() { return this.phase === "over" && this.timer <= 0; }
  rematch(id?: string) { if (this.canRematch && (id === undefined || this.sideOf(id))) this.reset(); }

  step() {
    for (const side of ["left", "right"] as const) this.flash[side] = Math.max(0, this.flash[side] - 0.05);
    if (this.timer > 0) this.timer--;
    if (this.phase === "over") return;
    for (const s of [this.left, this.right]) {
      const gap = this.ball.y - PONG.paddleH / 2 - s.y;
      const dy = s.id ? (s.dir === "up" ? -PONG.paddleSpeed : s.dir === "down" ? PONG.paddleSpeed : 0) : Math.max(-PONG.paddleSpeed, Math.min(PONG.paddleSpeed, gap));
      s.y = Math.max(0, Math.min(PONG.height - PONG.paddleH, s.y + dy));
    }
    if (this.phase === "serve") { if (this.timer <= 0) this.phase = "playing"; return; }

    const b = this.ball, r = PONG.ball;
    b.x += b.vx; b.y += b.vy;
    if (b.y - r <= 0) { b.y = r; b.vy = Math.abs(b.vy); }
    if (b.y + r >= PONG.height) { b.y = PONG.height - r; b.vy = -Math.abs(b.vy); }
    const lx = PONG.margin, rx = this.width - PONG.margin - PONG.paddleW;
    const over = (s: Seat) => b.y >= s.y && b.y <= s.y + PONG.paddleH;
    if (b.vx < 0 && b.x - r <= lx + PONG.paddleW && b.x + r >= lx && over(this.left)) { b.x = lx + PONG.paddleW + r; this.bounce("left"); }
    else if (b.vx > 0 && b.x + r >= rx && b.x - r <= rx + PONG.paddleW && over(this.right)) { b.x = rx - r; this.bounce("right"); }
    if (b.x < -50) this.point("right");
    else if (b.x > this.width + 50) this.point("left");
  }
  private bounce(side: Side) {
    const b = this.ball;
    b.vx = Math.max(-PONG.maxVx, Math.min(PONG.maxVx, -b.vx * 1.05));
    b.vy = Math.max(-PONG.maxVy, Math.min(PONG.maxVy, b.vy + ((b.y - this[side].y) / PONG.paddleH - 0.5) * 2));
    this.flash[side] = 1;
  }
  private point(side: Side) {
    this[side].score++;
    if (this[side].score >= PONG.win) { this.phase = "over"; this.winner = side; this.timer = PONG.rematchSteps; }
    else this.serve();
  }

  status(playerId: string): PongStatus {
    const side = this.sideOf(playerId), other = side === "left" ? this.right : this.left;
    return {
      playerId, phase: this.phase, side, score: side ? this[side].score : 0, rival: other.name, rivalScore: other.score,
      won: side !== null && this.winner === side, winner: this.winner ? this[this.winner].name : null, canRematch: this.canRematch,
      playing: `${this.left.name} vs ${this.right.name}`,
    };
  }
}
