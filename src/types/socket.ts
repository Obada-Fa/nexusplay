// src/types/socket.ts — Shared event & data types for NexusPlay
import type { PongLook } from "../lib/pong/look";
import type { RouletteClientEvents, RouletteServerEvents } from "../lib/roulette/types";

export interface Player {
  id: string;
  name: string;
  color: string;
  joinedAt: number;
}

/** `playerKey` lives on the phone and `tabKey` in the tab: together they give a returning phone its seat back. */
export interface JoinRequest { roomCode: string; playerName: string; playerKey?: string; tabKey?: string; resume?: boolean }

export type RemoteCommand = "menu" | "resume" | "restart" | "lobby" | "look" | "up" | "down" | "select" | "confirm" | "cancel";
/** Token Night. `choose`: how this evening is played. The others: see night-flow.ts. */
export type NightPhase = "" | "choose" | "bets" | "reveal" | "over" | "payout" | "final";
export interface NightBet { /** null: no bet */ on: string | null; own: number; done: boolean }
/** What the last game changed for somebody. `place`: 0 is didn't play. */
export interface NightChange { earned: number; place: number; bet: { name: string; own: number; net: number; outcome: "won" | "lost" | "back" } | null; /** At the roulette table: what they had before and after. */ chips: { in: number; out: number } | null }
interface NightShared { /** null: not chosen yet */ mode: "points" | "tokens" | null; phase: NightPhase; round: number; game: string; msLeft: number; pays: number }
interface NightMine { balance: number; /** In the evening so far; 0 is none. */ place: number; /** Whom they may back. */ may: string[]; bet: NightBet | null; change: NightChange | null }
/** From the shared screen to the server, about everybody. */
export interface NightState extends NightShared { people: (NightMine & { id: string })[] }
/** What one phone gets. */
export interface NightStatus extends NightShared, NightMine {}

export interface SessionState {
  controllerId: string | null;
  controllerName: string;
  gameName: string;
  galleryIndex: number;
  paused: boolean;
  menuIndex: number;
  confirm: "restart" | "lobby" | null;
  revision: number;
  /** The shared screen is gone for a moment; the room and seats are held. */
  hostAway: boolean;
  /** Name of the game that stopped because the shared screen dropped, until the next game starts. */
  interrupted: string;
  /** The rules card is on the shared screen; the game starts when it goes. */
  rules: boolean;
  /** Volume of the shared screen. `blocked`: its browser waits for a first key or click there. */
  sound: { volume: number; muted: boolean; blocked: boolean };
  /** How the shared screen draws PongArena's court (lib/pong/look.ts). */
  pongLook: PongLook;
  /** Score of the evening on the shared screen: games that gave points, and whether it is shown. */
  evening: { games: number; hidden: boolean };
  /** The QR code fills the shared screen, because the main remote asked for it. */
  invite: boolean;
  players: { id: string; name: string; color: string; here: boolean }[];
}

// ─── Client → Server events ───────────────────────────────────────────────────
export interface SlitherStatus {
  playerId: string; phase: string; remaining: number; score: number; length: number; kills: number; dead: boolean; cooldown: number; boost: number;
  place: number; players: number;
  /** Seconds until the results may be replaced by a new round. */
  again: number;
  /** What the fire button has, and how many pieces of the body the shop may take. `gun`: the one it holds, by name. `keeps`: a better one than the shop's. */
  gun: string; shots: number; mines: number; spare: number; keeps: boolean;
}

/** Why a song from a phone didn't make it, as a code. "" is: it did. */
export type SongOffer = { ok: true; id: string; ticket: string } | { ok: false; why: string };
export interface SongState { state: "offered" | "sending" | "waiting" | "done" | "join"; why?: string; text?: string }
export interface SongReady { id: string; key: string; from: string; name: string; size: number; modified: number }

export interface ClientToServerEvents extends RouletteClientEvents {
  // Music from a phone to the TV (src/lib/songs/relay.js). The file itself goes over HTTP.
  song_offer: (payload: { roomCode: string; name: string; size: number; modified: number }, ack: (answer: SongOffer) => void) => void;
  song_status: (payload: { id: string }, ack: (state: SongState) => void) => void;
  song_cancel: (payload: { id: string }) => void;
  song_taking: (payload: { open: boolean }) => void;
  song_taken: (payload: { id: string }) => void;
  song_result: (payload: { id: string; why: "" | "there" | "full" | "no"; text: string }) => void;
  remote_command: (payload: { roomCode: string; action: RemoteCommand }) => void;
  sound_turn: (payload: { roomCode: string; action: "up" | "down" | "mute" }) => void;
  host_sound: (payload: { volume: number; muted: boolean; blocked: boolean }) => void;
  host_pong_look: (payload: { look: PongLook }) => void;
  /** `end`: Token Night has a winner now. */
  evening_turn: (payload: { roomCode: string; action: "new" | "hide" | "show" | "end" }) => void;
  /** Main remote or the shared screen: the QR code large on the shared screen, between games or while one is paused. */
  invite_show: (payload: { roomCode: string; open: boolean }) => void;
  host_evening: (payload: { games: number; hidden: boolean }) => void;
  /** Main remote: how the evening is played, and go on without waiting. */
  night_choose: (payload: { roomCode: string; mode: "points" | "tokens" }) => void;
  night_skip: (payload: { roomCode: string }) => void;
  night_bet: (payload: { roomCode: string; round: number } & NightBet) => void;
  host_night: (payload: NightState) => void;
  /** Main remote: start now. `rules_done`: the shared screen took the card away. */
  rules_skip: (payload: { roomCode: string }) => void;
  rules_done: (payload: Record<string, never>) => void;
  remote_give: (payload: { roomCode: string; playerId: string }) => void;
  host_gallery: (payload: { galleryIndex: number }) => void;
  ghost_status: (payload: GhostStatus) => void;
  ghost_input: (payload: { roomCode: string; action: GhostAction }) => void;
  blocks_status: (payload: BlocksStatus) => void;
  kart_status: (payload: KartStatus) => void;
  crew_status: (payload: CrewStatus) => void;
  dots_status: (payload: DotsStatus) => void;
  dots_input: (payload: { roomCode: string; action: DotsInput }) => void;
  worms_status: (payload: WormsStatus) => void;
  worms_input: (payload: { roomCode: string; action: WormsAction }) => void;
  slither_status: (payload: SlitherStatus) => void;
  /** SlitherPlay: the fire button, and the shop that is paid with the snake's own length. */
  slither_fire: (payload: { roomCode: string; down: boolean }) => void;
  slither_buy: (payload: { roomCode: string; item: string }) => void;
  polar_status: (payload: PolarStatus) => void;
  pong_status: (payload: PongStatus) => void;
  dash_status: (payload: DashStatus) => void;
  polar_action: (payload: { roomCode: string; action: PolarAction }) => void;
  rhythm_status: (payload: RhythmStatus) => void;
  /** Answers with the server's own clock in ms. */
  rhythm_ping: (payload: Record<string, never>, ack: (serverMs: number) => void) => void;
  /** t: when the swipe was made, on the server's clock; null while the phone hasn't synced yet. */
  rhythm_swipe: (payload: { roomCode: string; dir: Dir; t: number | null }) => void;
  rhythm_action: (payload: { roomCode: string; action: RhythmAction }) => void;
  /** Tower Tumble: a phone needs its status, and a ticket if it has a place. */
  tower_ask: (payload: { roomCode: string }) => void;
  /** Main remote, in Tower Tumble's lobby: start without waiting. The TV page hears it under the same name. */
  tower_start: (payload: { roomCode: string }) => void;
  tower_ticket: (payload: { playerId: string; ticket: string }) => void;
  tower_status: (payload: TowerStatus) => void;
  host_create_room: (payload: { roomCode: string; hostKey?: string; reclaim?: boolean; interrupted?: string }) => void;
  player_join: (payload: JoinRequest) => void;
  player_leave: (payload: Record<string, never>) => void;
  
  // Gallery navigation (phone → server → host)
  gallery_navigate: (payload: { roomCode: string; direction: "left" | "right" }) => void;
  gallery_select: (payload: { roomCode: string }) => void;
  gallery_back: (payload: { roomCode: string }) => void;
  
  // New continuous steering event (angle in radians)
  steer: (payload: { roomCode: string; angle: number | null }) => void;
  
  // Boosting events
  boost_start: (payload: { roomCode: string }) => void;
  boost_end: (payload: { roomCode: string }) => void;
  
  // Let player tell host they want to respawn if dead
  respawn_request: (payload: { roomCode: string }) => void;
  
  // Host -> Server: Tell a specific player they died
  player_died: (payload: { playerId: string; score: number }) => void;
  
  // Host -> Server: Game started (relayed to controllers)
  /** `chips`: roulette in a Token Night, what everybody has, by id. */
  game_started: (payload: { gameIndex: number; gameName: string; rules?: boolean; chips?: Record<string, number> }) => void;
  /** Somebody came to that table later. `from`: the seat they had under another number. */
  roulette_seat: (payload: { gameId: string; playerId: string; chips: number; from?: string }) => void;

  // Pong paddle movement (controller → host)
  crew_input: (payload: { roomCode: string; x: number; jump: boolean; grab: boolean }) => void;
  crew_action: (payload: { roomCode: string; action: CrewAction; room?: number }) => void;
  kart_input: (payload: { roomCode: string; steer: number; brake: boolean }) => void;
  kart_action: (payload: { roomCode: string; action: KartAction; what?: string }) => void;
  pong_move: (payload: { roomCode: string; direction: "up" | "down" | "stop" }) => void;
  /** Main remote, in PongArena: draw the court in the other look. */
  pong_look: (payload: { roomCode: string }) => void;

  // Host tells server the game ended (back to gallery)
  game_ended: (payload: { roomCode: string }) => void;

  // DashZone jump (controller → host)
  dash_jump: (payload: { roomCode: string }) => void;
}

// ─── Server → Client events ───────────────────────────────────────────────────
export interface ServerToClientEvents extends RouletteServerEvents {
  song_incoming: (payload: { id: string; from: string }) => void;
  song_ready: (payload: SongReady) => void;
  /** complete: it had already arrived whole. */
  song_gone: (payload: { id: string; complete: boolean }) => void;
  session_state: (payload: SessionState) => void;
  sound_turn: (payload: { action: "up" | "down" | "mute" }) => void;
  rules_skip: (payload: Record<string, never>) => void;
  evening_turn: (payload: { action: "new" | "hide" | "show" | "end" }) => void;
  night_choose: (payload: { mode: "points" | "tokens" }) => void;
  night_skip: (payload: Record<string, never>) => void;
  player_night_bet: (payload: { playerId: string; round: number } & NightBet) => void;
  night_state: (payload: NightStatus) => void;
  remote_execute: (payload: { action: "restart" | "lobby" }) => void;
  ghost_status: (payload: GhostStatus) => void;
  player_ghost_input: (payload: { playerId: string; action: GhostAction }) => void;
  blocks_status: (payload: BlocksStatus) => void;
  kart_status: (payload: KartStatus) => void;
  crew_status: (payload: CrewStatus) => void;
  dots_status: (payload: DotsStatus) => void;
  player_dots_input: (payload: { playerId: string; action: DotsInput }) => void;
  worms_status: (payload: WormsStatus) => void;
  player_worms_input: (payload: { playerId: string; action: WormsAction }) => void;
  slither_status: (payload: SlitherStatus) => void;
  polar_status: (payload: PolarStatus) => void;
  pong_status: (payload: PongStatus) => void;
  dash_status: (payload: DashStatus) => void;
  player_polar_action: (payload: { playerId: string; action: PolarAction }) => void;
  rhythm_status: (payload: RhythmStatus) => void;
  rhythm_probe: (payload: Record<string, never>, ack: () => void) => void;
  player_rhythm_swipe: (payload: { playerId: string; dir: Dir; t: number }) => void;
  player_rhythm_action: (payload: { playerId: string; action: RhythmAction }) => void;
  player_tower_ask: (payload: { playerId: string }) => void;
  tower_start: (payload: Record<string, never>) => void;
  tower_ticket: (payload: { ticket: string }) => void;
  tower_status: (payload: TowerStatus) => void;
  room_created: (payload: { roomCode: string; galleryIndex: number }) => void;
  // Another tab of the same screen took this room over.
  host_moved: (payload: Record<string, never>) => void;
  join_success: (payload: { player: Player; roomCode: string; gameName?: string }) => void;
  join_error: (payload: { message: string; resume?: boolean; gone?: boolean }) => void;
  /** tag: the same for the same phone, also after a server restart. */
  player_joined: (payload: { player: Player & { tag?: string }; totalPlayers: number }) => void;
  player_left: (payload: { playerId: string; totalPlayers: number }) => void;
  // A phone dropped but its seat is held, then it came back.
  player_away: (payload: { playerId: string }) => void;
  player_back: (payload: { playerId: string }) => void;
  room_closed: (payload: { message: string; inUse?: boolean }) => void;

  // Gallery events (server → host)
  gallery_navigate: (payload: { playerId: string; direction: "left" | "right" }) => void;
  gallery_select: (payload: { playerId: string }) => void;
  gallery_back: (payload: { playerId: string }) => void;

  // Gallery state broadcast (host → all controllers)
  gallery_update: (payload: { currentIndex: number; games: GameInfo[] }) => void;
  game_started: (payload: { gameIndex: number; gameName: string }) => void;

  // Real-time gameplay events relayed to the host
  player_steer: (payload: { playerId: string; angle: number | null }) => void;
  player_boost_start: (payload: { playerId: string }) => void;
  player_boost_end: (payload: { playerId: string }) => void;
  player_respawn_request: (payload: { playerId: string }) => void;
  player_slither_fire: (payload: { playerId: string; down?: boolean }) => void;
  player_slither_buy: (payload: { playerId: string; item: string }) => void;
  
  // Events sent FROM Host TO Controllers
  player_died: (payload: { score: number }) => void; // Tell phone they died

  // Pong paddle movement relayed (server → host)
  player_crew_input: (payload: { playerId: string; x: number; jump: boolean; grab: boolean }) => void;
  player_crew_action: (payload: { playerId: string; action: CrewAction; room?: number }) => void;
  player_kart_input: (payload: { playerId: string; steer: number; brake: boolean }) => void;
  player_kart_action: (payload: { playerId: string; action: KartAction; what?: string }) => void;
  player_pong_move: (payload: { playerId: string; direction: "up" | "down" | "stop" }) => void;
  player_pong_look: (payload: Record<string, never>) => void;

  // Game ended (server → all players)
  game_ended: () => void;

  // DashZone jump relayed (server → host)
  player_dash_jump: (payload: { playerId: string }) => void;
}

export interface GameInfo {
  id: string;
  name: string;
  icon: string;
  description: string;
  color: string;
}

// ─── Game State Types (Used by Host) ─────────────────────────────────────────

export interface Point {
  x: number;
  y: number;
}

export interface SnakeState {
  player: Player;
  segments: Point[]; // Head is segments[0]
  angle: number;     // Current movement direction (radians)
  targetAngle: number; // Angle being steered towards
  targetLength: number;
  isBoosting: boolean;
  score: number;
  isDead: boolean;
  shield: number;
  kills: number;
  bank: number;
  respawnAt: number;
  boostTrail: number;
  /** How fast it is turning, radians a second. */
  spin: number;
  /** What it carries: a gun and the shots in it, mines, and seconds of wheels and magnet. */
  gun: "blaster" | "shotgun" | "laser" | "rocket";
  shots: number;
  mines: number;
  wheels: number;
  magnet: number;
  /** The engine's time before which the fire button does nothing. */
  fireAt: number;
  /** When it last shot, for the kick and the flash; and whether the fire button is held. */
  firedAt: number;
  trigger: boolean;
  /** When it was last shot, for the flash; and whether it is on wheels, over the other snakes (a little longer, if they run out on top of one). */
  hurtAt: number;
  riding: boolean;
  /** What it just got from a box or the shop, written over its head until `gotUntil`. */
  got: string;
  gotUntil: number;
  /** A wild snake, steered by the computer: when it thinks next, and where it is wandering. */
  bot?: boolean;
  think?: number;
  wander?: number;
}

export interface FoodOrb {
  id: string;
  x: number;
  y: number;
  color: string;
  value: number;
}

export type PaddleDir = "up" | "down" | "stop";

export interface PongStatus {
  playerId: string; phase: "serve" | "playing" | "over"; side: "left" | "right" | null; score: number; rival: string; rivalScore: number;
  won: boolean; winner: string | null; canRematch: boolean; playing: string; target: number;
  /** Teams: the partner, which half is yours, and whether you play alone against two. */
  partner: string; spot: "top" | "bottom" | null; solo: boolean;
  /** Place in the queue (0 on court), how many wait, and how many games until your turn. */
  queue: number; waiting: number; gamesToGo: number;
  /** After a game: seconds until the next one starts by itself (0 if it waits for Rematch) and what you do in it. */
  nextIn: number; next: "stay" | "in" | "out" | null;
  /** Not on the TV: the names in the queue, next one first, and whether another one of three plays alone after this game. A TV with an older version doesn't send them. */
  line?: string[]; turns?: boolean;
}

export interface DashStatus {
  playerId: string; phase: "solo" | "countdown" | "run" | "roundover" | "matchover"; running: boolean;
  /** Solo run. */
  score: number; best: number; newBest: boolean; idle: boolean; canRetry: boolean;
  /** Race: place in this round, how many entered it and how many still run. */
  waiting: boolean; place: number; entered: number; left: number; wins: number; target: number; round: number; tiebreak: boolean; countdown: number;
  roundWinners: string[]; champions: string[]; won: boolean; canRematch: boolean; table: { name: string; color: string; wins: number }[];
}

export interface DashObstacle {
  x: number;
  type: "block" | "spike" | "tall";
  width: number;
  height: number;
}

export interface DashParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
  lane: number;
}

// ─── PolarBash (Crash Bash "Polar Push" replica) ────────────────────────────

export interface PolarStatus {
  playerId: string; phase: string; stage: string; round: number; clock: number;
  /** Without a bear: place in the queue, and whether the next match is yours. */
  seated: boolean; queue: number; soon: boolean; slot: number; color: string; cls: string;
  alive: boolean; stamina: number; power: boolean; wins: number; ready: boolean; countdown: number;
  roundWinner: string | null; champion: string | null; isChampion: boolean; canRematch: boolean; lead: boolean;
}

export type PolarAction = { kind: "ready" } | { kind: "class"; value: string } | { kind: "stage"; dir: 1 | -1 };

// ─── ArrowJam (swipe the arrows to the music) ───────────────────────────────

export type Dir = "left" | "down" | "up" | "right";
export type RhythmLevel = 0 | 1 | 2;
export type RhythmScreen = "songs" | "setup" | "loading" | "play" | "results" | "fix" | "remove";
export type RhythmKey = "up" | "down" | "left" | "right" | "ok";
/** "key" is the main remote; everybody sets their own level. "hello" brings back what this phone remembers. */
export type RhythmAction = { kind: "hello"; level: RhythmLevel; shift: number } | { kind: "level"; value: RhythmLevel } | { kind: "key"; key: RhythmKey };
export interface RhythmStatus {
  playerId: string; screen: RhythmScreen; level: RhythmLevel; shift: number;
  /** Playing this song. Otherwise `queue` is the place in line, 0 with a place in the next song. */
  playing: boolean; queue: number; lead: boolean;
  /** What the main remote has selected on the TV. */
  focus: string; hint: string; song: string;
  /** Whether swipes count right now, and the count-in. */
  live: boolean; countdown: number;
  /** The set-up beat is over; the main remote decides what comes next. */
  setUp: boolean;
  score: number; combo: number; verdict: string | null; beats: number;
  place: number; players: number; accuracy: number; best: number; out: boolean;
}

// ─── Tower Tumble (in a frame, with its own server) ─────────────────────────

export type TowerStatus = { playerId: string } & import("@/lib/tower/table").TableStatus;

// ─── WormBlitz (turn-based artillery) ───────────────────────────────────────

export type WormsStatus = import("@/lib/worms/engine").WormsStatusData;
export type WormsKey = "left" | "right" | "up" | "down" | "fire" | "jump" | "backflip";
export type WormsAction =
  | { kind: "key"; key: WormsKey; down: boolean }
  | { kind: "weapon"; id: string }
  | { kind: "fuse"; value: number }
  | { kind: "ready" }
  | { kind: "lobby"; what: "theme" | "length" | "worms" | "time" | "cpus"; dir: 1 | -1 };

// ─── Ghost House ────────────────────────────────────────────────────────────

export type GhostStatus = import("@/lib/ghost/engine").Status;
export type GhostAction = import("@/lib/ghost/engine").GhostInput;

// ─── Snake with square blocks ───────────────────────────────────────────────
export type BlocksStatus = import("@/lib/blocks/engine").BlocksPlayerStatus;

// ─── Clay Crew ──────────────────────────────────────────────────────────────
export type CrewAction = "room" | "next" | "again" | "rooms";
export type CrewStatus = import("@/lib/crew/engine").CrewStatus;

// ─── PackDrift ──────────────────────────────────────────────────────────────
export type KartAction = "use" | "choose" | "ready" | "map";
export type KartStatus = import("@/lib/kart/engine").KartStatus;

// ─── Dot World ──────────────────────────────────────────────────────────────
export type DotsStatus = import("@/lib/dots/engine").DotsStatus;
export type DotsInput = import("@/lib/dots/engine").DotsInput;
