// Snake with square blocks: everyone on one board, one step at a time. No browser here (tests/blocks.test.mjs).

export type Dir = "up" | "down" | "left" | "right";
export interface Cell { x: number; y: number }

// Board and speed are those of the classic game.
export const BLOCKS = { cols: 24, rows: 16, startMs: 155, minMs: 85, stepMs: 3, queue: 2, start: 3, wins: 3, rounds: 7, roundMs: 90_000, countdownMs: 3000, breakMs: 3000, againMs: 2000, most: 8 };
export const KEYBOARD = "keyboard";

const MOVE: Record<Dir, Cell> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
export const BACK: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };

export interface Person { id: string; name: string; color: string }
export interface Seat extends Person {
  away: boolean; wins: number;
  /** Took part in a round of this match. */
  played: boolean;
  /** Counted up for the phone, which vibrates when they grow. */
  eats: number; crashes: number;
}
export interface Snake {
  id: string; dir: Dir; queue: Dir[];
  /** Head first. */
  body: Cell[];
  eaten: number; alive: boolean;
}
export type Phase = "waiting" | "ready" | "playing" | "roundover" | "matchover";
export type Sfx = "tick" | "go" | "eat" | "crash" | "round" | "win" | "draw";

export class BlocksEngine {
  readonly cols = BLOCKS.cols; readonly rows = BLOCKS.rows;
  seats: Seat[] = [];
  snakes: Snake[] = [];
  food: Cell[] = [];
  phase: Phase = "waiting";
  round = 0;
  /** This round is played by one snake: until it crashes, for the best score. */
  solo = false;
  /** Winners of the last round, and of the match once it is over. */
  winners: string[] = [];
  champions: string[] = [];
  best: number;
  newBest = false;
  /** ms left of the countdown or break; in a round, ms played. */
  timer = 0;
  /** Changes whenever something to look at does. */
  version = 0;
  sfx: Sfx[] = [];
  private acc = 0;
  private random: () => number;

  constructor(random: () => number = Math.random, best = 0) { this.random = random; this.best = best; }

  seat(id: string) { return this.seats.find(s => s.id === id); }
  snake(id: string) { return this.snakes.find(s => s.id === id); }
  get alive() { return this.snakes.filter(s => s.alive); }

  addPlayer(p: Person) {
    const known = this.seat(p.id);
    if (known) { Object.assign(known, { name: p.name, color: p.color, away: false }); this.version++; return; }
    // The TV's keyboard steers only as long as no phone is there.
    if (p.id !== KEYBOARD && this.seat(KEYBOARD)) { this.removePlayer(KEYBOARD); this.phase = "waiting"; this.snakes = []; }
    if (this.seats.length >= BLOCKS.most) return;
    this.seats.push({ id: p.id, name: p.name, color: p.color, away: false, wins: 0, played: false, eats: 0, crashes: 0 });
    this.version++;
    // Still counting down: nothing has begun, so they are in.
    if (this.phase === "waiting") this.startMatch();
    else if (this.phase === "ready") { if (this.round === 1) this.startMatch(); else this.startRound(this.round); }
  }
  removePlayer(id: string) {
    this.seats = this.seats.filter(s => s.id !== id);
    this.snakes = this.snakes.filter(s => s.id !== id);
    this.winners = this.winners.filter(w => w !== id); this.champions = this.champions.filter(w => w !== id);
    if (!this.seats.length) { this.phase = "waiting"; this.snakes = []; this.food = []; this.round = 0; }
    this.version++;
    // Left during the countdown: lay the round out again, or end a match nobody can go on with.
    if (this.phase === "ready") {
      if (this.round === 1) this.startMatch();
      else if (this.seats.filter(s => !s.away).length < 2) this.finish();
      else this.startRound(this.round);
    } else this.settle();
  }
  setAway(id: string, away: boolean) {
    const seat = this.seat(id); if (!seat) return;
    seat.away = away;
    if (away) { const snake = this.snake(id); if (snake) snake.queue = []; }
    else if (this.phase === "waiting") this.startMatch();
    this.version++;
  }

  startMatch() {
    for (const s of this.seats) { s.wins = 0; s.played = false; }
    this.champions = [];
    this.startRound(1);
  }
  private startRound(round: number) {
    const here = this.seats.filter(s => !s.away);
    this.winners = []; this.newBest = false; this.acc = 0; this.version++;
    if (!here.length) { this.phase = "waiting"; this.snakes = []; this.food = []; this.round = 0; return; }
    this.round = round; this.solo = here.length === 1; this.phase = "ready"; this.timer = BLOCKS.countdownMs;
    this.snakes = here.map((seat, i) => {
      // Rows spread over the board, every second snake from the right, so nobody starts face to face.
      const right = !this.solo && i % 2 === 1, y = this.solo ? this.rows >> 1 : Math.floor((i + 0.5) * this.rows / here.length);
      const x = this.solo ? this.cols >> 1 : right ? this.cols - 1 - 4 : 4, back = right ? 1 : -1;
      seat.played = true;
      return { id: seat.id, dir: right ? "left" : "right", queue: [], eaten: 0, alive: true, body: Array.from({ length: BLOCKS.start }, (_, k) => ({ x: x + back * k, y })) } satisfies Snake;
    });
    this.food = [];
    this.feed();
    this.sfx.push("tick");
  }

  /** A turn from a phone or the keyboard. Two are remembered; nobody turns back into themselves. */
  steer(id: string, dir: Dir) {
    if (this.phase !== "ready" && this.phase !== "playing") return false;
    const snake = this.snake(id);
    if (!snake?.alive || !Object.hasOwn(MOVE, dir)) return false;
    const last = snake.queue.at(-1) ?? snake.dir;
    if (dir === last || dir === BACK[last] || snake.queue.length >= BLOCKS.queue) return false;
    snake.queue.push(dir);
    return true;
  }
  /** Play again, once the result has been there for a moment. */
  again() {
    if (this.phase !== "matchover" || this.timer > 0) return false;
    this.startMatch();
    return true;
  }

  stepMs() {
    const eaten = Math.max(0, ...this.alive.map(s => s.eaten));
    return Math.max(BLOCKS.minMs, BLOCKS.startMs - eaten * BLOCKS.stepMs);
  }

  /** Time goes on by `ms` (never more than a quarter second at once: a sleeping tab doesn't run the game). */
  advance(ms: number) {
    ms = Math.max(0, Math.min(250, ms));
    if (this.phase === "ready") {
      const second = Math.ceil(this.timer / 1000);
      this.timer -= ms;
      if (this.timer <= 0) { this.phase = "playing"; this.timer = 0; this.sfx.push("go"); this.version++; }
      else if (Math.ceil(this.timer / 1000) !== second) { this.sfx.push("tick"); this.version++; }
    } else if (this.phase === "playing") {
      this.acc += ms;
      while (this.phase === "playing" && this.acc >= this.stepMs()) { const took = this.stepMs(); this.acc -= took; this.step(took); }
    } else if (this.phase === "roundover") {
      this.timer -= ms;
      if (this.timer <= 0) {
        // Whoever is left alone has nobody to win against: the match ends as it stands.
        if (this.seats.filter(s => !s.away).length < 2) this.finish();
        else this.startRound(this.round + 1);
      }
    } else if (this.phase === "matchover" && this.timer > 0) {
      this.timer = Math.max(0, this.timer - ms);
      if (!this.timer) this.version++;
    }
  }

  /** Everyone moves one cell at the same moment. */
  step(ms = this.stepMs()) {
    if (this.phase !== "playing") return;
    this.timer += ms;
    const moves = this.alive.map(snake => {
      snake.dir = snake.queue.shift() ?? snake.dir;
      const head = { x: snake.body[0].x + MOVE[snake.dir].x, y: snake.body[0].y + MOVE[snake.dir].y };
      return { snake, head, meal: this.food.findIndex(f => same(f, head)) };
    });
    // A tail that moves on this step is free to move into.
    const taken = new Set(moves.flatMap(({ snake, meal }) => (meal < 0 ? snake.body.slice(0, -1) : snake.body).map(key)));
    const out = moves.filter(({ head }, i) => head.x < 0 || head.y < 0 || head.x >= this.cols || head.y >= this.rows || taken.has(key(head)) || moves.some((m, j) => j !== i && same(m.head, head)));
    const eatenFood: number[] = [];
    for (const m of moves) {
      if (out.includes(m)) continue;
      m.snake.body.unshift(m.head);
      if (m.meal < 0) m.snake.body.pop();
      else { m.snake.eaten++; eatenFood.push(m.meal); this.seat(m.snake.id)!.eats++; this.sfx.push("eat"); }
    }
    // What is left of a snake that is out disappears.
    for (const { snake } of out) { snake.alive = false; snake.body = []; this.seat(snake.id)!.crashes++; this.sfx.push("crash"); }
    this.food = this.food.filter((_, i) => !eatenFood.includes(i));
    this.feed();
    this.version++;
    this.judge();
  }

  private judge() {
    const alive = this.alive;
    if (this.solo) {
      const snake = this.snakes[0];
      if (snake && snake.alive && snake.body.length < this.cols * this.rows) return;
      this.finish();
      return;
    }
    if (alive.length > 1 && this.timer < BLOCKS.roundMs) return;
    // Time is up: the longest wins, equal lengths share it.
    const longest = Math.max(0, ...alive.map(s => s.body.length));
    this.winners = alive.filter(s => s.body.length === longest).map(s => s.id);
    for (const id of this.winners) this.seat(id)!.wins++;
    if (this.seats.some(s => s.wins >= BLOCKS.wins) || this.round >= BLOCKS.rounds) this.finish();
    else { this.phase = "roundover"; this.timer = BLOCKS.breakMs; this.sfx.push("round"); this.version++; }
  }
  private finish() {
    if (this.solo) {
      const score = this.snakes[0]?.eaten ?? 0;
      this.newBest = score > this.best; this.best = Math.max(this.best, score);
      this.champions = [];
    } else {
      const most = Math.max(0, ...this.seats.filter(s => s.played).map(s => s.wins));
      this.champions = most ? this.seats.filter(s => s.played && s.wins === most).map(s => s.id) : [];
    }
    this.phase = "matchover"; this.timer = BLOCKS.againMs; this.version++;
    this.sfx.push(this.champions.length === 1 || this.newBest ? "win" : "draw");
  }
  /** Somebody who left during a round may have left one snake. */
  settle() { if (this.phase === "playing") this.judge(); }

  /** One piece of food for every two snakes, on free cells. */
  private feed() {
    const want = Math.max(1, Math.ceil(this.alive.length / 2));
    if (this.food.length >= want) return;
    const taken = new Set([...this.snakes.flatMap(s => s.body), ...this.food].map(key));
    // At the start, not in a snake's own row: nothing lies in front of anyone, or under a name.
    const rows = new Set(this.phase === "ready" ? this.snakes.map(s => s.body[0]?.y) : []);
    const free: Cell[] = [];
    for (let y = 0; y < this.rows; y++) if (!rows.has(y)) for (let x = 0; x < this.cols; x++) if (!taken.has(key({ x, y }))) free.push({ x, y });
    while (this.food.length < want && free.length) this.food.push(free.splice(Math.floor(this.random() * free.length), 1)[0]);
  }

  /** Everyone who played this match, most wins first. Alone there is nobody to be placed against. */
  standings() { return this.seats.filter(s => s.played).sort((a, b) => b.wins - a.wins); }

  /** What one phone needs to know. */
  status(playerId: string) {
    const seat = this.seat(playerId), snake = this.snake(playerId);
    return {
      playerId, phase: this.phase, solo: this.solo, color: seat?.color ?? "",
      role: !snake ? "wait" as const : snake.alive ? "in" as const : "out" as const,
      eats: seat?.eats ?? 0, crashes: seat?.crashes ?? 0, score: snake?.eaten ?? 0, best: this.best, wins: seat?.wins ?? 0,
      won: (this.phase === "matchover" ? this.champions : this.winners).includes(playerId),
      again: this.phase === "matchover" && this.timer === 0,
    };
  }
}
export type BlocksPlayerStatus = ReturnType<BlocksEngine["status"]>;

const key = (c: Cell) => c.y * BLOCKS.cols + c.x;
const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
