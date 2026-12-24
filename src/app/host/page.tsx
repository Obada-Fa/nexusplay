"use client";

import { useEffect, useRef, useState, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FORCE_HOST_PARAM, isController } from "@/lib/device";
import { SessionMenu } from "@/components/session-menu";
import { JoinCard, JoinHelp } from "@/components/join-card";
import { GameIcon } from "@/components/game-icons";
import { RhythmHost } from "@/components/rhythm-host";
import { TowerHost } from "@/components/tower-host";
import { useTower, WHY } from "@/lib/tower/use-tower";
import { FpsReadout } from "@/components/fps-readout";
import { RulesCard } from "@/components/rules-card";
import { Speaker, TvVolume, VolumeBars } from "@/components/volume";
import { sound, type SoundState } from "@/lib/sound/console";
import { START as START_LEVEL, type VolumeAction } from "@/lib/sound/level";
import { RulesSeen } from "@/lib/rules";
import { EveningBoard } from "@/components/evening-board";
import { DASH_ZONE, POLAR_BASH, PONG_ARENA, SLITHER, WORM_BLITZ } from "@/lib/places";
import { Evening, Finish, type Board, type Side } from "@/lib/evening";
import type { SessionState, RemoteCommand, Player } from "@/types/socket";
import { useJoinLink } from "@/lib/join-link";
import { copyText } from "@/lib/copy";
import { GAMES } from "@/lib/games";
import { KIT } from "@/lib/kit/flag";
import { keepAwake } from "@/lib/awake";
import { getSocket, destroySocket } from "@/lib/socket";
import { hostRoom, newHostRoom, saveHostRoom, type HostRoom } from "@/lib/seat";
import type { SnakeState } from "@/types/socket";

import { createSnake, SlitherEngine } from "@/lib/slither/engine";
import { renderSlither } from "@/lib/slither/render";
import { PongEngine, PONG } from "@/lib/pong/engine";
import { renderPong } from "@/lib/pong/render";
import { DashEngine, DASH } from "@/lib/dash/engine";
import { renderDash } from "@/lib/dash/render";
import { PolarEngine, STAGES, CLASSES, RULES as POLAR_RULES } from "@/lib/polar/engine";
import { renderPolar } from "@/lib/polar/render";
import { preloadBearSprites } from "@/lib/polar/bear-sprite";
import { WormsEngine, RULES as WORMS_RULES, type Key as WormsKey, type WormsSnapshot } from "@/lib/worms/engine";
import { WormsRenderer } from "@/lib/worms/render";
import { WormsAudio } from "@/lib/worms/audio";
import { THEMES as WORMS_THEMES } from "@/lib/worms/terrain";
import { WEAPONS, WEAPON } from "@/lib/worms/weapons";
import { DotsHost } from "@/components/dots/dots-host";
import { GhostHost } from "@/components/ghost/ghost-host";

// Home-screen extras: real gameplay captures live in public/games.
const GAME_META: Record<string, { preview: string; tagline: string; players: string; tags: string[] }> = {
  snake: { preview: "/games/snake.webp", tagline: "Eat. Grow. Cut them off.", players: "1–8", tags: ["Arena", "Real-time"] },
  dash: { preview: "/games/dash.webp", tagline: "One course. Last cube running wins.", players: "1–8", tags: ["Race", "One button"] },
  pong: { preview: "/games/pong.webp", tagline: "The original duel, now in teams.", players: "1–8", tags: ["Versus", "Teams"] },
  polarbash: { preview: "/games/polarbash.webp", tagline: "Last bear on the ice wins.", players: "1–4 + CPU", tags: ["Party", "Knockout"] },
  rhythm: { preview: "/games/rhythm.webp", tagline: "Hit the arrows to the music.", players: "1–8", tags: ["Rhythm", "Your own songs"] },
  tower: { preview: "/games/tower.webp", tagline: "Swipe, fire, bring the tower down.", players: "1–8", tags: ["Turn-based", "Teams"] },
  worms: { preview: "/games/worms.webp", tagline: "Aim. Fire. Blow up the map.", players: "2–4 teams", tags: ["Turn-based", "Artillery"] },
  ghost: { preview: "/games/ghost.webp", tagline: "You can't see it. It can see you.", players: "1–8 + CPU", tags: ["Party", "Hide and hunt"] },
  dots: { preview: "/games/dots.webp", tagline: "Take the Earth, dot by dot.", players: "1–8 + CPU", tags: ["Strategy", "War"] },
};

// Host keyboard → WormBlitz keyboard team.
const WORMS_KEYMAP: Record<string, WormsKey> = {
  ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", " ": "fire", Enter: "jump", Backspace: "backflip",
};

const SILENT: SoundState = { ...START_LEVEL, blocked: false };
const noSound = () => SILENT;

const NO_SCORE: Board = { rows: [], games: 0, hidden: false, last: "" }, EVENING = "nexus:evening";
const eveningText = () => { try { return localStorage.getItem(EVENING); } catch { return null; } };

const hudScale = () => Math.max(1, Math.min(3.5, window.innerHeight / 720, window.innerWidth / 1240));

type PolarHud = {
  phase: string; stage: number; round: number; clock: number; timer: number; suddenDeath: boolean;
  bears: { slot: number; name: string; color: string; cls: string; wins: number; stamina: number; alive: boolean; cpu: boolean; ready: boolean; power: boolean; knocks: number }[];
  roundWinner: number | null; champion: number | null; feed: { text: string; color: string }[]; canRematch: boolean; humans: number; waiting: string[];
};

function polarSnapshot(g: PolarEngine): PolarHud {
  return {
    phase: g.phase, stage: g.stage, round: g.round, clock: Math.ceil(g.clock), timer: Math.ceil(g.timer), suddenDeath: g.suddenDeath,
    bears: g.bears.map(b => ({ slot: b.slot, name: b.name, color: b.color, cls: b.cls, wins: b.wins, stamina: Math.round(b.stamina), alive: b.alive, cpu: !b.playerId, ready: b.ready, power: b.power > 0, knocks: b.knocks })),
    roundWinner: g.roundWinner, champion: g.champion, feed: g.feed.map(f => ({ text: f.text, color: f.color })),
    canRematch: g.phase === "matchover" && g.timer <= 0, humans: g.humans().length, waiting: g.upNext.map(p => p.name),
  };
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function HostPage() {
  const router = useRouter();
  const [room, setRoom] = useState<HostRoom | null>(null);
  // `/host?fps=1`, F on the keyboard or ▲ in the menu: frame rate readout for checking another computer.
  const [showFps, setShowFps] = useState(false);
  const roomCode = room?.roomCode ?? "";
  // "lost" while the server is unreachable, "moved" when another tab took the room over.
  const [link, setLink] = useState<"first" | "ok" | "lost" | "moved">("first");
  useEffect(() => {
    // iPads slip past the proxy with a Mac user agent; bounce them before a room is created.
    const params = new URLSearchParams(window.location.search);
    if (params.get(FORCE_HOST_PARAM) !== "host" && isController(navigator.userAgent, navigator.maxTouchPoints)) {
      router.replace("/join");
      return;
    }
    const frame = requestAnimationFrame(() => { setRoom(hostRoom()); setShowFps(params.get("fps") === "1"); });
    return () => cancelAnimationFrame(frame);
  }, [router]);
  const [status, setStatus] = useState<"connecting" | "ready" | "error">("connecting");
  const [copied, setCopied] = useState<"" | "ok" | "failed">("");
  const [leaderboard, setLeaderboard] = useState<{ id: string; name: string; score: number; color: string }[]>([]);

  // Gallery state
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [playerCount, setPlayerCount] = useState(0);
  const galleryIndexRef = useRef(0);
  const [activeGame, setActiveGame] = useState<string | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const pausedRef = useRef(false);
  const [gameEpoch, setGameEpoch] = useState(0);
  const playersRef = useRef(new Map<string, Player>());
  const executeRef = useRef<(action: "restart" | "lobby") => void>(() => {});
  const command = (action: RemoteCommand) => getSocket().emit("remote_command", { roomCode, action });
  const activeGameRef = useRef<string | null>(null);
  // The rules card stands between choosing a game and playing it: until it goes, no game exists yet.
  const [card, setCard] = useState<number | null>(null);
  const cardRef = useRef<{ index: number; at: number } | null>(null);
  const rulesSeen = useRef(new RulesSeen());
  const audio = useSyncExternalStore(sound.subscribe, sound.snapshot, noSound);
  // The new level is shown large for a moment, whoever turned it.
  const [turned, setTurned] = useState(0);
  const turnSound = useCallback((action: VolumeAction) => { sound.turn(action); sound.play("volume"); setTurned(n => n + 1); }, []);
  // Whoever has the main remote also sets up the game; if they have no place in it, its first player does.
  const controllerRef = useRef<string | null>(null);
  const isLead = useCallback((id: string, seated: (string | null | undefined)[]) => id === (seated.includes(controllerRef.current) ? controllerRef.current : seated[0]), []);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number>(0);
  const snakeLoopRef = useRef<((timestamp: number) => void) | null>(null);
  
  const snakesRef = useRef<Map<string, SnakeState>>(new Map());
  const slitherRef = useRef<SlitherEngine | null>(null);
  const accumulatorRef = useRef(0);
  const hudTimeRef = useRef(0);
  const [snakeHud, setSnakeHud] = useState({ phase: "waiting", remaining: 180, countdown: 3, again: 0, feed: [] as string[] });
  const lastTimeRef = useRef<number>(0);

  const pongRef = useRef<PongEngine | null>(null);
  const dashRef = useRef<DashEngine | null>(null);
  const dashBestRef = useRef(0);
  const [away, setAway] = useState<Player[]>([]);
  const awayRef = useRef(new Set<string>());
  // PongArena, DashZone and ArrowJam say here when they show results or a menu; the other games have it in their HUD.
  const [resting, setResting] = useState(false);
  // Tower Tumble's lobby is a rest too, but only its results have a score next to them.
  const [towerOver, setTowerOver] = useState(false);
  const towerRest = useCallback((rest: boolean, over: boolean) => { setResting(rest); setTowerOver(over); }, []);
  const [hudZoom, setHudZoom] = useState(1);

  const polarRef = useRef<PolarEngine | null>(null);
  const [polarHud, setPolarHud] = useState<PolarHud | null>(null);
  const wormsRef = useRef<WormsEngine | null>(null);
  const wormsAudioRef = useRef<WormsAudio | null>(null);
  const [wormsHud, setWormsHud] = useState<WormsSnapshot | null>(null);

  // Sync ref with state
  useEffect(() => { galleryIndexRef.current = galleryIndex; }, [galleryIndex]);
  useEffect(() => { activeGameRef.current = activeGame; }, [activeGame]);
  // The score of the evening: kept in this browser, so it is still there after a reload.
  const eveningRef = useRef(new Evening()), finishRef = useRef(new Finish());
  const [score, setScore] = useState<Board>(NO_SCORE);
  const showScore = useCallback(() => {
    try { localStorage.setItem(EVENING, eveningRef.current.toString()); } catch { /* private window: until the page closes */ }
    setScore(eveningRef.current.board());
  }, []);
  const settle = useCallback((places: Side[] | null) => {
    if (!places) return;
    eveningRef.current.report(GAMES.find(g => g.id === activeGameRef.current)?.name ?? "", places); showScore();
  }, [showScore]);
  const { tower, now: towerNow } = useTower(!KIT && activeGame === null && card === null);
  const missing = (idx: number) => GAMES[idx].id === "tower" ? WHY[tower.state] : undefined;
  const present = () => [...playersRef.current.keys()].filter(id => !awayRef.current.has(id));
  const begin = useCallback((idx: number) => { activeGameRef.current = GAMES[idx].id; setActiveGame(GAMES[idx].id); }, []);
  const launchGame = useCallback((idx: number) => {
    const socket = getSocket();
    if (!socket.connected || activeGameRef.current || cardRef.current) return; // Not connected: phones can't play along, and the server wouldn't know.
    if (GAMES[idx].id === "tower" && towerNow.current.state !== "ready") { sound.play("back"); return; } // Its tile says why.
    const rules = rulesSeen.current.needed(GAMES[idx].id, present());
    sound.play("pick");
    socket.emit("game_started", { gameIndex: idx, gameName: GAMES[idx].name, rules });
    if (rules) { cardRef.current = { index: idx, at: performance.now() }; setCard(idx); } else begin(idx);
  }, [begin, towerNow]);
  const endCard = useCallback((skipped: boolean) => {
    const shown = cardRef.current;
    // The press that chose the game doesn't take its rules away as well.
    if (!shown || (skipped && performance.now() - shown.at < 700)) return;
    cardRef.current = null; setCard(null);
    rulesSeen.current.shown(GAMES[shown.index].id, present());
    getSocket().emit("rules_done", {});
    begin(shown.index);
  }, [begin]);
  const slitherAgain = useCallback(() => {
    if (!slitherRef.current?.rematch()) return;
    getSocket().emit("game_started", { gameIndex: 0, gameName: "SlitherPlay" });
  }, []);

  // ─── Sound: one volume for everything, told to the server for the main remote's phone ──
  useEffect(() => sound.open(), []);
  useEffect(() => {
    if (status === "ready") getSocket().emit("host_sound", { volume: audio.volume, muted: audio.muted, blocked: audio.blocked });
  }, [audio, status]);
  useEffect(() => {
    if (!turned) return;
    const timer = setTimeout(() => setTurned(0), 1800);
    return () => clearTimeout(timer);
  }, [turned]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const action = e.ctrlKey || e.metaKey || e.altKey ? undefined : ({ m: "mute", M: "mute", "+": "up", "=": "up", "-": "down", _: "down" } as const)[e.key as "m"];
      if (action && !(e.repeat && action === "mute")) turnSound(action);
      if (e.key.toLowerCase() === "f" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) setShowFps(on => !on);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [turnSound]);
  const { games, hidden } = score;
  useEffect(() => { if (status === "ready") getSocket().emit("host_evening", { games, hidden }); }, [games, hidden, status]);
  // Quiet clicks for the menus, whoever moves through them.
  const paused = Boolean(session?.paused), menuAt = `${session?.menuIndex}${session?.confirm}`;
  const heard = useRef({ galleryIndex: 0, paused: false, menuAt });
  useEffect(() => {
    const was = heard.current;
    if (was.paused !== paused) sound.play(paused ? "back" : "pick");
    else if (was.galleryIndex !== galleryIndex || (paused && was.menuAt !== menuAt)) sound.play("move");
    heard.current = { galleryIndex, paused, menuAt };
  }, [galleryIndex, paused, menuAt]);

  // ─── Socket setup ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!room) return;
    const socket = getSocket();
    let { reclaim } = room, interrupted = "";

    socket.connect();

    socket.on("connect", () => {
      socket.emit("host_create_room", { roomCode: room.roomCode, hostKey: room.hostKey, reclaim, interrupted });
    });

    socket.on("room_created", ({ galleryIndex: index }) => {
      reclaim = false; interrupted = "";
      saveHostRoom(room);
      eveningRef.current.load(eveningText()); setScore(eveningRef.current.board()); // Another tab may have gone on with it.
      setGalleryIndex(index);
      setStatus("ready"); setLink("ok");
    });
    socket.on("host_moved", () => setLink("moved"));

    socket.on("connect_error", () => {
      setStatus("error");
    });

    socket.on("player_joined", ({ player }) => {
      if (!playersRef.current.has(player.id)) sound.play("join");
      eveningRef.current.arrive(player); showScore();
      playersRef.current.set(player.id, player); awayRef.current.delete(player.id);
      const newSnake = createSnake(player);
      snakesRef.current.set(player.id, newSnake);
      slitherRef.current?.spawn(newSnake);
      setPlayerCount(snakesRef.current.size);

      pongRef.current?.addPlayer(player);
      dashRef.current?.addPlayer(player);
      polarRef.current?.addPlayer(player);
      wormsRef.current?.addPlayer(player);
    });

    socket.on("player_left", ({ playerId }) => {
      if (playersRef.current.delete(playerId)) sound.play("leave");
      eveningRef.current.leave(playerId); showScore();
      awayRef.current.delete(playerId);
      setAway(list => list.filter(p => p.id !== playerId));
      snakesRef.current.delete(playerId);
      setPlayerCount(snakesRef.current.size);
      pongRef.current?.removePlayer(playerId);
      dashRef.current?.removePlayer(playerId);
      polarRef.current?.removePlayer(playerId);
      const worms = wormsRef.current;
      if (worms?.teams[worms.current]?.playerId === playerId) { worms.charging = false; worms.power = 0; worms.jetOn = false; wormsAudioRef.current?.stopCharge(); }
      worms?.removePlayer(playerId);
    });

    // The seat is held while a phone reconnects: let go of its controls and say who is missing.
    socket.on("player_away", ({ playerId }) => {
      const player = playersRef.current.get(playerId);
      if (player) setAway(list => [...list.filter(p => p.id !== playerId), player]);
      const snake = snakesRef.current.get(playerId);
      if (snake) snake.isBoosting = false;
      awayRef.current.add(playerId);
      pongRef.current?.setAway(playerId, true);
      dashRef.current?.setAway(playerId, true);
      polarRef.current?.setAway(playerId, true);
      wormsRef.current?.setAway(playerId, true);
      for (const key of ["left", "right", "up", "down", "fire", "jump", "backflip"] as WormsKey[]) wormsRef.current?.pressPlayer(playerId, key, false);
    });
    socket.on("player_back", ({ playerId }) => {
      setAway(list => list.filter(p => p.id !== playerId)); awayRef.current.delete(playerId);
      pongRef.current?.setAway(playerId, false);
      dashRef.current?.setAway(playerId, false);
      polarRef.current?.setAway(playerId, false);
      wormsRef.current?.setAway(playerId, false);
    });

    // ── Gallery navigation ────────────────────────────────────────────────
    socket.on("gallery_navigate", ({ direction }) => {
      if (activeGameRef.current) return;
      setGalleryIndex((prev) => {
        const next = direction === "left"
          ? (prev - 1 + GAMES.length) % GAMES.length
          : (prev + 1) % GAMES.length;
        return next;
      });
    });

    socket.on("gallery_select", () => {
      launchGame(galleryIndexRef.current);
    });
    socket.on("rules_skip", () => endCard(true));
    socket.on("sound_turn", ({ action }) => turnSound(action));
    socket.on("evening_turn", ({ action }) => {
      if (action === "new") eveningRef.current.reset(); else eveningRef.current.hidden = action === "hide";
      showScore();
    });

    socket.on("session_state", (state) => {
      pausedRef.current = state.paused; controllerRef.current = state.controllerId;
      if (state.paused) {
        pongRef.current?.release();
        for (const snake of snakesRef.current.values()) snake.isBoosting = false;
        for (const id of playersRef.current.keys()) polarRef.current?.steer(id, null);
        const worms = wormsRef.current;
        if (worms) {
          for (const team of worms.teams) team.keys.clear();
          worms.charging = false; worms.power = 0; worms.jetOn = false;
          wormsAudioRef.current?.stopCharge();
        }
      }
      setSession(state);
    });
    socket.on("remote_execute", ({ action }) => executeRef.current(action));

    // ── Gameplay events ───────────────────────────────────────────────────
    socket.on("player_steer", ({ playerId, angle }) => {
      if (activeGameRef.current === "polarbash") {
        polarRef.current?.steer(playerId, angle);
        return;
      }
      const snake = snakesRef.current.get(playerId);
      if (snake && !snake.isDead) {
        if (angle !== null) {
          snake.targetAngle = angle;
        }
      }
    });

    socket.on("player_boost_start", ({ playerId }) => {
      if (activeGameRef.current === "polarbash") {
        polarRef.current?.dash(playerId);
        return;
      }
      const snake = snakesRef.current.get(playerId);
      if (snake && !snake.isDead) snake.isBoosting = true;
    });

    socket.on("player_boost_end", ({ playerId }) => {
      const snake = snakesRef.current.get(playerId);
      if (snake && !snake.isDead) snake.isBoosting = false;
    });

    socket.on("player_respawn_request", ({ playerId }) => {
      if (activeGameRef.current === "dash") dashRef.current?.rematch();
      else if (activeGameRef.current === "pong") pongRef.current?.rematch(playerId);
      else if (slitherRef.current?.phase === "finished") slitherAgain();
      else slitherRef.current?.respawn(playerId);
    });

    socket.on("player_polar_action", ({ playerId, action }) => {
      const game = polarRef.current;
      if (!game) return;
      if (action.kind === "ready") game.toggleReady(playerId);
      else if (action.kind === "class") game.setClass(playerId, action.value);
      else if (isLead(playerId, game.humans().map(b => b.playerId))) game.setStage(game.stage + action.dir);
    });

    socket.on("player_worms_input", ({ playerId, action }) => {
      const g = wormsRef.current;
      if (!g) return;
      const lead = isLead(playerId, g.seatedHumans().map(h => h.player.id));
      if (action.kind === "key") g.pressPlayer(playerId, action.key, action.down);
      else if (action.kind === "weapon") g.selectWeapon(playerId, action.id);
      else if (action.kind === "fuse") g.setFuse(playerId, action.value);
      else if (action.kind === "ready") g.toggleReady(playerId);
      else if (lead && action.what === "theme") g.setTheme(g.theme + action.dir);
      else if (lead && action.what === "worms") g.cycleWorms(action.dir);
      else if (lead && action.what === "time") g.cycleTime(action.dir);
      else if (lead && action.what === "cpus") g.setCpus(g.cpus + action.dir);
    });

    socket.on("player_pong_move", ({ playerId, direction }) => {
      pongRef.current?.move(playerId, direction);
    });

    socket.on("player_dash_jump", ({ playerId }) => dashRef.current?.tap(playerId));

    socket.on("disconnect", () => {
      // The input of every phone is cut off, so the match can't go on; the server keeps the room and the seats.
      interrupted = GAMES.find(g => g.id === activeGameRef.current)?.name ?? interrupted;
      setLink(now => now === "moved" ? now : "lost");
      setStatus("connecting"); setActiveGame(null); cardRef.current = null; setCard(null);
      snakesRef.current.clear(); playersRef.current.clear(); awayRef.current.clear(); setPlayerCount(0); setAway([]); pausedRef.current = false; setSession(null);
    });

    // This room can't be ours any more (someone else has the code, or nobody held it): open a fresh one.
    socket.on("room_closed", ({ inUse }) => setRoom(newHostRoom(!(reclaim && inUse))));

    return () => {
      socket.off("connect");
      socket.off("disconnect");
      socket.off("room_created");
      socket.off("connect_error");
      socket.off("player_joined");
      socket.off("player_left");
      socket.off("player_away");
      socket.off("player_back");
      socket.off("gallery_navigate");
      socket.off("gallery_select");
      socket.off("rules_skip");
      socket.off("sound_turn");
      socket.off("evening_turn");
      socket.off("session_state");
      socket.off("remote_execute");
      socket.off("player_steer");
      socket.off("player_boost_start");
      socket.off("player_boost_end");
      socket.off("player_respawn_request");
      socket.off("player_pong_move");
      socket.off("player_polar_action");
      socket.off("player_worms_input");
      socket.off("player_dash_jump");
      socket.off("room_closed");
      socket.off("host_moved");
      destroySocket();
    };
  }, [room, slitherAgain, isLead, launchGame, endCard, turnSound, showScore]);

  // Fixed 60 Hz simulation; capped catch-up avoids tab-resume jumps.
  const gameLoop = useCallback((timestamp: number) => {
    if (pausedRef.current) { lastTimeRef.current = 0; accumulatorRef.current = 0; animFrameRef.current = requestAnimationFrame(t => snakeLoopRef.current?.(t)); return; }
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const game = slitherRef.current;
    if (!canvas || !ctx || !game) return;
    const elapsed = lastTimeRef.current ? Math.min((timestamp - lastTimeRef.current) / 1000, 0.1) : 0;
    lastTimeRef.current = timestamp;
    accumulatorRef.current += elapsed;
    while (accumulatorRef.current >= 1 / 60) {
      game.step(1 / 60);
      accumulatorRef.current -= 1 / 60;
    }
    settle(finishRef.current.once(SLITHER, game));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderSlither(ctx, game, canvas.width / dpr, canvas.height / dpr, timestamp / 1000);
    if (timestamp - hudTimeRef.current > 100) {
      hudTimeRef.current = timestamp;
      setSnakeHud({ phase: game.phase, remaining: Math.ceil(game.remaining), countdown: Math.ceil(game.countdown), again: Math.ceil(game.pause), feed: game.feed.map(f => f.text) });
      const ranking = game.rankings();
      setLeaderboard(ranking.map(s => ({ id: s.player.id, name: s.player.name, score: s.bank, color: s.player.color })));
      ranking.forEach((s, i) => getSocket().emit("slither_status", {
        playerId: s.player.id, phase: game.phase, remaining: Math.ceil(game.remaining), score: s.bank,
        length: s.score, kills: s.kills, dead: s.isDead, cooldown: Math.max(0, Math.ceil(s.respawnAt - game.time)),
        boost: Math.max(0, Math.min(100, (s.targetLength - 26) / 60 * 100)),
        place: i + 1, players: ranking.length, again: Math.ceil(game.pause),
      }));
    }
    animFrameRef.current = requestAnimationFrame((t) => snakeLoopRef.current?.(t));
  }, [settle]);

  useEffect(() => {
    if (activeGame !== "snake") return;
    const game = new SlitherEngine(snakesRef.current);
    game.onDeath = s => getSocket().emit("player_died", { playerId: s.player.id, score: s.bank });
    game.onSound = sound.play;
    game.reset(); slitherRef.current = game;
    lastTimeRef.current = 0; accumulatorRef.current = 0;
    animFrameRef.current = requestAnimationFrame(gameLoop);
    const visibility = () => {
      lastTimeRef.current = 0; accumulatorRef.current = 0;
      for (const s of snakesRef.current.values()) s.isBoosting = false;
    };
    document.addEventListener("visibilitychange", visibility);
    return () => { cancelAnimationFrame(animFrameRef.current); document.removeEventListener("visibilitychange", visibility); slitherRef.current = null; };
  }, [activeGame, gameLoop, gameEpoch]);

  // ─── PongArena and DashZone: fixed 60 Hz sim, phone telemetry at 10 Hz ─────
  useEffect(() => {
    if (activeGame !== "pong" && activeGame !== "dash") return;
    const pong = activeGame === "pong" ? new PongEngine() : null, dash = activeGame === "dash" ? new DashEngine() : null;
    for (const player of playersRef.current.values()) { pong?.addPlayer(player); dash?.addPlayer(player); }
    for (const id of awayRef.current) { pong?.setAway(id, true); dash?.setAway(id, true); }
    if (pong) pong.onSound = sound.play;
    if (dash) dash.onSound = sound.play;
    pong?.start();
    if (dash) dash.best = dashBestRef.current;
    pongRef.current = pong; dashRef.current = dash;
    let last = 0, acc = 0, sentAt = 0;
    const frame = (ts: number) => {
      animFrameRef.current = requestAnimationFrame(frame);
      const canvas = canvasRef.current, ctx = canvas?.getContext("2d");
      if (pausedRef.current || !canvas || !ctx || canvas.height < 100) { last = 0; acc = 0; return; }
      const width = canvas.width / canvas.height * (pong ? PONG.height : DASH.height);
      if (pong && Math.abs(pong.width - width) > 1) pong.resize(width);
      if (dash) dash.width = width;
      acc += last ? Math.min((ts - last) / 1000, 0.1) : 0;
      last = ts;
      while (acc >= 1 / 60) { pong?.step(); dash?.step(); acc -= 1 / 60; }
      settle(pong ? finishRef.current.once(PONG_ARENA, pong) : finishRef.current.once(DASH_ZONE, dash!));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (pong) renderPong(ctx, pong, canvas.width, canvas.height);
      if (dash) { renderDash(ctx, dash, canvas.width, canvas.height); dashBestRef.current = dash.best; }
      if (ts - sentAt > 100) {
        sentAt = ts;
        setResting(pong ? pong.phase === "over" : dash!.phase === "matchover" || dash!.canRetry);
        const sock = getSocket();
        for (const id of playersRef.current.keys()) {
          if (pong) sock.emit("pong_status", pong.status(id));
          if (dash) sock.emit("dash_status", dash.status(id));
        }
      }
    };
    animFrameRef.current = requestAnimationFrame(frame);
    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current || e.repeat || (e.key !== "Enter" && e.key !== " ")) return;
      pong?.rematch();
      if (dash?.phase === "solo") dash.tap(); else dash?.rematch();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener("keydown", onKey);
      pongRef.current = null; dashRef.current = null;
    };
  }, [activeGame, gameEpoch, settle]);

  useEffect(() => { snakeLoopRef.current = gameLoop; }, [gameLoop]);

  // ─── PolarBash: fixed 60 Hz sim, HUD + phone telemetry at 10 Hz ────────────
  useEffect(() => {
    if (activeGame !== "polarbash") return;
    preloadBearSprites();
    const game = new PolarEngine();
    game.onSound = sound.play;
    for (const s of snakesRef.current.values()) game.addPlayer(s.player);
    polarRef.current = game;
    let last = 0, acc = 0, hudAt = 0;
    const frame = (ts: number) => {
      if (pausedRef.current) { last = 0; acc = 0; animFrameRef.current = requestAnimationFrame(frame); return; }
      const canvas = canvasRef.current, ctx = canvas?.getContext("2d");
      if (canvas && ctx && polarRef.current === game) {
        acc += last ? Math.min((ts - last) / 1000, 0.1) : 0;
        last = ts;
        while (acc >= 1 / 60) { game.step(1 / 60); acc -= 1 / 60; }
        settle(finishRef.current.once(POLAR_BASH, game));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderPolar(ctx, game, canvas.width / dpr, canvas.height / dpr, ts / 1000, hudScale());
        if (ts - hudAt > 100) {
          hudAt = ts;
          setPolarHud(polarSnapshot(game));
          const sock = getSocket();
          for (const p of snakesRef.current.values()) sock.emit("polar_status", { ...game.status(p.player.id), lead: isLead(p.player.id, game.humans().map(b => b.playerId)) });
        }
      }
      animFrameRef.current = requestAnimationFrame(frame);
    };
    animFrameRef.current = requestAnimationFrame(frame);
    const visibility = () => { last = 0; acc = 0; };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cancelAnimationFrame(animFrameRef.current);
      document.removeEventListener("visibilitychange", visibility);
      if (polarRef.current === game) polarRef.current = null;
      setPolarHud(null);
    };
  }, [activeGame, gameEpoch, isLead, settle]);

  useEffect(() => {
    if (activeGame !== "polarbash") return;
    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      const g = polarRef.current;
      if (!g) return;
      if (e.key === "ArrowLeft") g.setStage(g.stage - 1);
      else if (e.key === "ArrowRight") g.setStage(g.stage + 1);
      else if (e.key === "Enter" && g.phase === "lobby") g.startMatch();
      else if (e.key === "Enter" && g.phase === "matchover") g.toLobby();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeGame]);

  // ─── WormBlitz: fixed 60 Hz sim, synthesized audio, HUD + phones at 10 Hz ──
  useEffect(() => {
    if (activeGame !== "worms") return;
    const game = new WormsEngine();
    for (const s of snakesRef.current.values()) game.addPlayer(s.player);
    game.setKeyboard(game.humans.length === 0);
    wormsRef.current = game;
    const view = new WormsRenderer();
    const audio = new WormsAudio(sound);
    wormsAudioRef.current = audio;
    let last = 0, acc = 0, hudAt = 0, raf = 0;
    const frame = (ts: number) => {
      if (pausedRef.current) { last = 0; acc = 0; raf = requestAnimationFrame(frame); animFrameRef.current = raf; return; }
      const canvas = canvasRef.current, ctx = canvas?.getContext("2d");
      if (canvas && ctx && wormsRef.current === game) {
        acc += last ? Math.min((ts - last) / 1000, 0.1) : 0;
        last = ts;
        while (acc >= 1 / 60) { game.step(1 / 60); acc -= 1 / 60; }
        settle(finishRef.current.once(WORM_BLITZ, game));
        const dpr = Math.min(window.devicePixelRatio || 1, 2), vw = canvas.width / dpr, vh = canvas.height / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        view.render(ctx, game, vw, vh, ts / 1000);
        const halfView = vw / 2 / view.cam.z;
        for (const e of game.sfx.splice(0)) {
          if (e.n === "charge") { audio.startCharge(); continue; }
          audio.play(e.n, e.v ?? 1, e.x === undefined ? 0 : Math.max(-0.8, Math.min(0.8, (e.x - view.cam.x) / halfView)));
        }
        if (game.charging) audio.charge(game.power); else audio.stopCharge();
        if (ts - hudAt > 100) {
          hudAt = ts;
          setWormsHud(game.snapshot());
          const sock = getSocket();
          for (const h of game.humans) sock.emit("worms_status", { ...game.status(h.player.id), isHost: isLead(h.player.id, game.seatedHumans().map(s => s.player.id)) });
        }
      }
      raf = requestAnimationFrame(frame);
      animFrameRef.current = raf;
    };
    raf = requestAnimationFrame(frame);
    animFrameRef.current = raf;
    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      const down = e.type === "keydown", k = e.key;
      if (k in WORMS_KEYMAP || k === "Tab") e.preventDefault();
      if (game.phase === "lobby") {
        if (!down) return;
        if (k === "ArrowLeft") game.setTheme(game.theme - 1);
        else if (k === "ArrowRight") game.setTheme(game.theme + 1);
        else if (k === "ArrowUp") game.cycleWorms(1);
        else if (k === "ArrowDown") game.cycleWorms(-1);
        else if (k === "t" || k === "T") game.cycleTime(1);
        else if (k === "c" || k === "C") game.setCpus(game.cpus + 1 > WORMS_RULES.maxTeams ? 0 : game.cpus + 1);
        else if (k === "k" || k === "K") game.setKeyboard(!game.keyboard);
        else if (k === "Enter") game.startMatch();
        return;
      }
      if (game.phase === "gameover") { if (down && k === "Enter" && game.phaseT <= 0) game.toLobby(); return; }
      const key = WORMS_KEYMAP[k];
      if (key) { if (!e.repeat || !down) game.pressKeyboard(key, down); return; }
      if (!down) return;
      if (k >= "1" && k <= "5") game.setFuse(null, Number(k));
      else if (k === "q" || k === "Q" || k === "e" || k === "E" || k === "Tab") {
        const team = game.teams.find(t => t.kind === "keyboard");
        if (!team) return;
        const dir = k === "q" || k === "Q" || (k === "Tab" && e.shiftKey) ? -1 : 1;
        const usable = WEAPONS.filter(w => team.ammo[w.id] !== 0 && w.delay < game.round);
        const i = usable.findIndex(w => w.id === team.weapon);
        game.selectWeapon(null, usable[(i + dir + usable.length) % usable.length].id);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    const visibility = () => { last = 0; acc = 0; for (const t of game.teams) for (const key of [...t.keys]) game.press(t, key, false); };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      document.removeEventListener("visibilitychange", visibility);
      audio.close();
      if (wormsRef.current === game) wormsRef.current = null;
      wormsAudioRef.current = null;
      setWormsHud(null);
    };
  }, [activeGame, gameEpoch, isLead, settle]);

  // ─── Canvas resize ───────────────────────────────────────────────────────
  useEffect(() => {
    if (activeGame !== "snake" && activeGame !== "pong" && activeGame !== "dash" && activeGame !== "polarbash" && activeGame !== "worms") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = canvas.offsetWidth * dpr;
      canvas.height = canvas.offsetHeight * dpr;
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [activeGame]);

  // HUDs are laid out for a laptop window; grow them with the screen so a TV across the room stays readable.
  useEffect(() => {
    const fit = () => setHudZoom(hudScale());
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  // SlitherPlay results: ENTER on the shared screen starts the next round, like every other game.
  useEffect(() => {
    if (activeGame !== "snake") return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Enter" && !pausedRef.current && slitherRef.current?.phase === "finished") slitherAgain(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeGame, slitherAgain]);

  // Phones don't count as using this computer, so its screen would go dark in the middle of a party.
  useEffect(() => status === "ready" ? keepAwake() : undefined, [status]);

  // ─── Keyboard navigation for gallery ──────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeGame || cardRef.current) return; // Only navigate gallery when not in a game
      
      if (e.key === "ArrowLeft") {
        setGalleryIndex((prev) => (prev - 1 + GAMES.length) % GAMES.length);
      } else if (e.key === "ArrowRight") {
        setGalleryIndex((prev) => (prev + 1) % GAMES.length);
      } else if (e.key === "Enter") {
        launchGame(galleryIndexRef.current);
      } else if (e.key === "ArrowUp" && !e.repeat) setShowFps(on => !on);
    };
    
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeGame, launchGame]);

  const handleCopy = async () => {
    if (!join.link) return;
    setCopied(await copyText(join.link.url) ? "ok" : "failed");
    setTimeout(() => setCopied(""), 2000);
  };

  const handleGalleryBack = () => command("menu");

  useEffect(() => {
    executeRef.current = action => {
      if (action === "lobby") {
        pausedRef.current = false;
        setActiveGame(null); activeGameRef.current = null; cardRef.current = null; setCard(null);
        getSocket().emit("game_ended", { roomCode });
      } else if (cardRef.current) endCard(false);
      else {
        const idx = GAMES.findIndex(g => g.id === activeGameRef.current);
        if (idx < 0) return;
        // Keep room membership separate from game entities across fresh rounds.
        snakesRef.current = new Map([...playersRef.current].map(([id, player]) => [id, createSnake(player)]));
        setGameEpoch(epoch => epoch + 1);
        getSocket().emit("game_started", { gameIndex: idx, gameName: GAMES[idx].name });
      }
    };
  }, [roomCode, endCard]);

  useEffect(() => {
    if (status === "ready") getSocket().emit("host_gallery", { galleryIndex });
  }, [galleryIndex, status]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!activeGame && card === null) return;
      const action = e.key === "Escape" ? (session?.paused ? (session.confirm ? "cancel" : "resume") : "menu")
        : session?.paused && !session.confirm ? ({ ArrowUp: "up", ArrowDown: "down", Enter: "select" } as const)[e.key as "ArrowUp"] : undefined;
      if (action) { e.preventDefault(); getSocket().emit("remote_command", { roomCode, action }); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [activeGame, card, session, roomCode]);

  const breather = activeGame === "snake" ? ["waiting", "finished"].includes(snakeHud.phase)
    : activeGame === "polarbash" ? polarHud !== null && ["lobby", "matchover"].includes(polarHud.phase)
    : activeGame === "worms" ? wormsHud !== null && ["lobby", "gameover"].includes(wormsHud.phase)
    : resting;
  // The score stands next to results only, not in a lobby or a pause.
  const ended = activeGame === "snake" ? snakeHud.phase === "finished" : activeGame === "polarbash" ? polarHud?.phase === "matchover" : activeGame === "worms" ? wormsHud?.phase === "gameover" : activeGame === "tower" ? towerOver : resting;
  // A full house needs no invitation, unless someone lost their connection and wants back in.
  const inviting = link === "ok" && (card !== null || (activeGame !== null && (session?.paused || breather))) && (playerCount < 8 || away.length > 0);

  const join = useJoinLink(roomCode, inviting || (activeGame === null && card === null));

  return (
    <main className="h-screen bg-[#06060e] text-white flex flex-col font-sans overflow-hidden">
      {session && <SessionMenu state={session} enabled command={command} turn={turnSound} zoom={hudZoom} />}
      {inviting && join.link && <JoinCard join={join} link={join.link} help={paused} roomCode={roomCode} zoom={hudZoom} />}
      {link === "moved" && <div className="session-overlay" role="dialog" aria-modal="true" aria-label="Room open in another window">
        <div className="session-panel" style={{ zoom: hudZoom }}>
          <h2 className="text-2xl font-bold">Room {roomCode} is open in another window</h2>
          <p>Only one screen can show the room. The players stay seated.</p>
          <button autoFocus onClick={() => { setLink("lost"); getSocket().connect(); }}>Use this screen instead</button>
        </div>
      </div>}
      {showFps && activeGame && <FpsReadout key={`${activeGame}-${gameEpoch}`} paused={Boolean(session?.paused)} zoom={hudZoom} />}
      <div className="away-notice" role="status" style={{ zoom: hudZoom }}>
        {link === "lost" && <div><i style={{ background: "#ffb020" }} /><span>Lost the game server. Reconnecting… Room {roomCode} stays open for a while.</span></div>}
        {link === "ok" && !activeGame && session?.interrupted && <div><i style={{ background: "#7dffb0" }} /><span>This screen reconnected, so <b>{session.interrupted}</b> was stopped. Everyone kept their seat.</span></div>}
        {audio.blocked && !audio.muted && link !== "lost" && <div className="sound-blocked"><Speaker off size={22} /><span><b>Sound is off.</b> Press a key or click on this TV.</span></div>}
        {(turned > 0 || (audio.muted && activeGame === "rhythm")) && <div className="sound-turned"><Speaker off={audio.muted} size={26} />{audio.muted ? <b>Muted</b> : <VolumeBars {...audio} />}</div>}
        {away.length > 0 && <div>{away.map(p => <span key={p.id} className="away-name"><i style={{ background: p.color }} /><b>{p.name}</b></span>)} lost connection. {away.length > 1 ? "Seats" : "Seat"} held…</div>}
      </div>
      {/* ── Console status bar ─────────────────────────────────────────── */}
      <header style={{ zoom: hudZoom }} className="flex items-center justify-between px-6 py-3 border-b border-white/[0.06] bg-[#0a0a18] shrink-0">
        <div className="flex items-center gap-4">
          <span className="text-lg">🎮</span><Link className="text-xs text-white/60" href="/join">Use as controller</Link>
          <span className="text-sm font-bold tracking-wide bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent uppercase">
            NexusPlay
          </span>
          <span className="text-xs bg-violet-600/20 text-violet-300 px-2 py-0.5 rounded font-bold uppercase tracking-wider border border-violet-500/20">
            Host
          </span>
          <span className="text-sm text-white font-bold font-mono tracking-widest ml-4">
            ROOM {roomCode}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <TvVolume sound={audio} turn={turnSound} />
          <span className="text-xs text-white/70 font-mono">
            {playerCount} PLAYER{playerCount !== 1 ? "S" : ""}
          </span>
          <span
            className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
              status === "ready"
                ? "text-emerald-400"
                : status === "error"
                ? "text-red-400"
                : "text-amber-400"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full led-pulse ${
                status === "ready" ? "bg-emerald-400 text-emerald-400" :
                status === "error" ? "bg-red-400 text-red-400" : "bg-amber-400 text-amber-400"
              }`}
              style={{ color: status === "ready" ? "#34d399" : status === "error" ? "#f87171" : "#fbbf24" }}
            />
            {status === "ready" ? "ONLINE" : status === "error" ? "OFFLINE" : "SYNC"}
          </span>
        </div>
      </header>

      {/* ── Game active: full canvas ──────────────────────────────────── */}
      {activeGame ? (
        <div className="flex-1 relative bg-black" inert={Boolean(session?.paused)}>
          {/* CRT frame */}
          <div className="absolute inset-4 z-10 pointer-events-none rounded-2xl ring-1 ring-white/[0.06] shadow-[inset_0_0_100px_rgba(0,0,0,0.4)]" />

          {activeGame === "rhythm" ? <RhythmHost players={playersRef} away={awayRef} session={session} epoch={gameEpoch} roomCode={roomCode} zoom={hudZoom} onRest={setResting} onFinish={settle} score={score} /> : activeGame === "tower" ? <TowerHost port={tower.port} players={playersRef} away={awayRef} paused={paused} epoch={gameEpoch} roomCode={roomCode} zoom={hudZoom} onRest={towerRest} onFinish={settle} /> : activeGame === "dots" ? <DotsHost key={gameEpoch} roomCode={roomCode} players={playersRef} paused={pausedRef} away={awayRef} zoom={hudZoom} isLead={isLead} onRest={setResting} onFinish={settle} /> : activeGame === "ghost" ? <GhostHost key={gameEpoch} roomCode={roomCode} players={playersRef} away={awayRef} paused={pausedRef} lead={controllerRef} zoom={hudZoom} onRest={setResting} onFinish={settle} /> : <div className="absolute inset-0 p-4">
            <canvas
              ref={canvasRef}
              id="game-arena"
              className="w-full h-full rounded-2xl"
              style={{ background: "#0a0a14" }}
            />
          </div>}

          {/* Game HUD overlay */}
          <div className="tv-hud" style={{ zoom: hudZoom }}>
          <div className={activeGame === "snake" || activeGame === "polarbash" || activeGame === "worms" || activeGame === "tower" || activeGame === "ghost" || activeGame === "dots" ? "absolute bottom-4 left-6 z-30" : activeGame === "rhythm" ? "absolute top-5 left-6 z-30" : `absolute top-6 ${activeGame === "pong" ? "left-28 right-28" : "left-6 right-6"} flex items-start justify-between z-20 pointer-events-none`}>
            <div className="pointer-events-auto">
              <button
                onClick={handleGalleryBack}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 text-white/70 hover:text-white hover:border-white/30 hover:bg-black/80 transition-all text-xs font-bold uppercase tracking-wider"
              >
                ☰ Menu
              </button>
            </div>
            <div className={activeGame === "snake" || activeGame === "polarbash" || activeGame === "worms" || activeGame === "rhythm" || activeGame === "tower" || activeGame === "ghost" || activeGame === "dots" ? "hidden" : "flex flex-col items-end gap-2"}>
              <span className="text-xs font-bold uppercase tracking-widest text-white/70 bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/5">
                {GAMES.find(g => g.id === activeGame)?.name ?? activeGame}
              </span>

            </div>
          </div>

          {ended && activeGame !== "rhythm" && score.last === GAMES.find(g => g.id === activeGame)?.name && <EveningBoard board={score} look="game" />}
          {activeGame === "polarbash" && polarHud && (() => {
            const h = polarHud, stage = STAGES[h.stage];
            const winner = h.roundWinner !== null ? h.bears[h.roundWinner] : null;
            const champ = h.champion !== null ? h.bears[h.champion] : null;
            return (
              <>
                <div className="polar-top">
                  <div><span className="polar-eyebrow">NEXUS CLASSIC / POLAR PUSH</span><h1>{stage.name}</h1></div>
                  {h.phase !== "lobby" && <div className={`polar-clock ${h.suddenDeath ? "sudden" : ""}`}>
                    <span>{h.suddenDeath ? "SUDDEN DEATH" : `ROUND ${h.round}`}</span>
                    <strong>{h.suddenDeath ? "MELT!" : `${Math.floor(h.clock / 60)}:${String(h.clock % 60).padStart(2, "0")}`}</strong>
                  </div>}
                  <div className="polar-room"><span>JOIN</span><strong>{roomCode}</strong></div>
                </div>
                <div className="polar-feed">{h.feed.map((f, i) => <div key={`${f.text}-${i}`} style={{ borderColor: f.color }}>{f.text}</div>)}</div>
                <div className="polar-cards">
                  {h.bears.map(b => {
                    const c = CLASSES.find(k => k.id === b.cls)!;
                    return (
                      <div key={b.slot} className={`polar-card ${b.alive || h.phase === "lobby" ? "" : "out"}`} style={{ borderColor: b.color }}>
                        <div className="polar-card-head"><i style={{ background: b.color }} /><b>{b.name}</b><em>{b.cpu ? "CPU" : `P${b.slot + 1}`}</em></div>
                        <div className="polar-card-cls">{c.icon} {c.name}</div>
                        <div className="polar-trophies">{Array.from({ length: POLAR_RULES.winsNeeded }, (_, i) => <span key={i} className={i < b.wins ? "won" : ""}>🏆</span>)}</div>
                        {h.phase !== "lobby" && <div className="polar-stamina"><i style={{ width: `${b.stamina}%`, background: b.power ? "#ffd76a" : b.stamina >= POLAR_RULES.dashCost ? "#7fe3ff" : "#5b7a95" }} /></div>}
                        {!b.alive && h.phase !== "lobby" && <div className="polar-splash">SPLASH!</div>}
                      </div>
                    );
                  })}
                </div>
                {h.phase === "lobby" && <div className="polar-overlay">
                  <div className="polar-modal">
                    <span className="polar-eyebrow">PICK A STAGE · RIDE A BEAR · PUSH THEM IN</span>
                    <div className="polar-stages">
                      {STAGES.map((st, i) => <button key={st.id} className={i === h.stage ? "on" : ""} onClick={() => polarRef.current?.setStage(i)}><b>{st.name}</b><span>{st.blurb}</span></button>)}
                    </div>
                    <p>{h.humans ? `Pick your bear on your phone, then press READY.${h.humans < 4 ? ` ${4 - h.humans} CPU bear${h.humans === 3 ? " fills" : "s fill"} the rest.` : ""}` : `Join room ${roomCode} on your phone — or start with 4 CPU bears.`} First to {POLAR_RULES.winsNeeded} round wins takes the match.{h.waiting.length > 0 && ` Next match: ${h.waiting.join(", ")}.`}</p>
                    <button className="polar-go" onClick={() => polarRef.current?.startMatch()}>{h.humans && h.bears.filter(b => !b.cpu).every(b => b.ready) ? "Starting…" : "Start now ↵"}</button>
                  </div>
                </div>}
                {h.phase === "intro" && <div className="polar-banner"><span>ROUND {h.round}</span><strong>{stage.name}</strong></div>}
                {h.phase === "countdown" && <div className="polar-banner big" key={h.timer}><strong>{h.timer}</strong></div>}
                {h.phase === "playing" && h.clock > POLAR_RULES.roundTime - 1 && <div className="polar-banner big go"><strong>PUSH!</strong></div>}
                {h.phase === "roundover" && <div className="polar-banner"><span>ROUND {h.round}</span><strong style={{ color: winner?.color }}>{winner ? `${winner.name} wins!` : "Draw!"}</strong></div>}
                {h.phase === "matchover" && champ && <div className="polar-overlay">
                  <div className="polar-modal">
                    <span className="polar-eyebrow">KING OF THE ICE</span>
                    <h2 style={{ color: champ.color }}>{champ.name} wins!</h2>
                    <div className="polar-podium">
                      {[...h.bears].sort((a, b) => b.wins - a.wins || b.knocks - a.knocks).map(b => <div key={b.slot}><b style={{ color: b.color }}>{b.name}</b><span>{b.wins} 🏆 · {b.knocks} push{b.knocks === 1 ? "" : "es"}</span></div>)}
                    </div>
                    {h.waiting.length > 0 && <p>The winner stays. Next in: {h.waiting.join(", ")}.</p>}
                    <button className="polar-go" disabled={!h.canRematch} onClick={() => polarRef.current?.toLobby()}>Rematch ↵</button>
                  </div>
                </div>}
              </>
            );
          })()}

          {activeGame === "worms" && wormsHud && <WormsHudView h={wormsHud} roomCode={roomCode} game={wormsRef} />}

          {activeGame === "snake" && (
            <>
              <div className="slither-top">
                <div><span className="slither-eyebrow">NEXUS ORIGINAL / 01</span><h1>slither<span>play.</span></h1></div>
                <div className="slither-clock"><span>{snakeHud.phase === "finished" ? "ROUND COMPLETE" : "MOST POINTS WINS"}</span><strong>{Math.floor(snakeHud.remaining / 60)}:{String(snakeHud.remaining % 60).padStart(2, "0")}</strong></div>
                <div className="slither-room"><span>JOIN THE ARENA</span><strong>{roomCode}</strong></div>
              </div>
              <div className={`slither-scores ${ended ? "ended" : ""}`}>
                {leaderboard.map((entry, i) => <div key={entry.id} className="slither-score"><b style={{ color: entry.color }}>{String(i + 1).padStart(2, "0")}</b><i style={{ background: entry.color }} /><span>{entry.name}</span><strong>{entry.score}</strong></div>)}
              </div>
              <div className="slither-feed">{snakeHud.feed.map((text, i) => <div key={`${text}-${i}`}>{text}</div>)}</div>
              <div className="slither-help">EAT TO GROW <span>→</span> CUT OFF RIVALS <span>→</span> HOLD BOOST TO ESCAPE <span>·</span> +100 PER ELIMINATION</div>
              {(snakeHud.phase === "countdown" || snakeHud.phase === "waiting" || snakeHud.phase === "finished") && <div className="slither-overlay">
                <div className="slither-modal">
                  <span className="slither-eyebrow">{snakeHud.phase === "finished" ? "THE GARDEN HAS A CHAMPION" : "SMALL ARENA. BIG RIVALRIES."}</span>
                  <h2>{snakeHud.phase === "countdown" ? snakeHud.countdown : snakeHud.phase === "waiting" ? "Your crew. Your arena." : `${leaderboard[0]?.name ?? "Nobody"} wins!`}</h2>
                  <p>{snakeHud.phase === "finished" ? "Collected points survive every crash. Ready for a rematch?" : snakeHud.phase === "waiting" ? `Join room ${roomCode} on your phone. Best with 2–4 friends, room for 8.` : "Eat glowing orbs. Avoid the edge and other snakes. You can cross your own tail."}</p>
                  {snakeHud.phase === "finished" && <><div className="slither-podium">{leaderboard.slice(0, 3).map((p, i) => <div key={p.id}><b style={{ color: p.color }}>#{i + 1} {p.name}</b><strong>{p.score} pts</strong></div>)}</div><button disabled={snakeHud.again > 0} onClick={slitherAgain}>{snakeHud.again ? `Play another round in ${snakeHud.again}` : "Play another round ↵"}</button></>}
                </div>
              </div>}
            </>
          )}
          </div>
        </div>
      ) : card !== null ? (
        <RulesCard game={GAMES[card]} players={playerCount} lead={session?.controllerName ?? ""} held={paused} zoom={hudZoom} backdrop={GAME_META[GAMES[card].id].preview} onDone={endCard} />
      ) : (
        /* ── Gallery: console home screen ──────────────────────────────── */
        <div className="nx-home" style={{ ["--gc" as string]: GAMES[galleryIndex].color, zoom: Math.max(1, hudZoom * 0.8) }}>
          {showFps && <div className="fps-readout" role="status">Frame rate: shown during games · ▲ turns it off</div>}
          {/* Ambient backdrop: the selected game's own footage, blurred */}
          <div className="nx-backdrop" aria-hidden>
            {GAMES.map((game, idx) => <img key={game.id} src={GAME_META[game.id].preview} alt="" className={idx === galleryIndex ? "on" : ""} />)}
          </div>

          <div className={`nx-stage ${score.rows.length && !score.hidden ? "scored" : ""}`}>
          <section className="nx-hero" key={GAMES[galleryIndex].id}>
            <span className="nx-eyebrow">NEXUS ORIGINAL · {String(galleryIndex + 1).padStart(2, "0")} / {String(GAMES.length).padStart(2, "0")}</span>
            <h2>{GAMES[galleryIndex].name}</h2>
            <p className="nx-tagline">{GAME_META[GAMES[galleryIndex].id].tagline}</p>
            <p className="nx-desc">{GAMES[galleryIndex].description}</p>
            <div className="nx-chips">
              <span>👥 {GAME_META[GAMES[galleryIndex].id].players}</span>
              {GAME_META[GAMES[galleryIndex].id].tags.map(t => <span key={t}>{t}</span>)}
            </div>
            {missing(galleryIndex) ? <p className="nx-missing" role="status">{missing(galleryIndex)}</p> : <button className="nx-play" onClick={() => launchGame(galleryIndex)}><svg viewBox="0 0 12 12" width="14" height="14" aria-hidden><path d="M2 1.2v9.6L10.5 6z" fill="currentColor" /></svg>Play <kbd>ENTER</kbd></button>}
          </section>
          <figure className="nx-preview" onClick={() => launchGame(galleryIndex)}>
            {GAMES.map((game, idx) => <img key={game.id} src={GAME_META[game.id].preview} alt={idx === galleryIndex ? `${game.name} gameplay` : ""} className={idx === galleryIndex ? "on" : ""} />)}
            <figcaption><i />GAMEPLAY</figcaption>
          </figure>
          <EveningBoard board={score} look="menu" />
          </div>

          {/* Game shelf: hover or remote selection expands a card into a live screenshot */}
          <div className="nx-shelf">
            {GAMES.map((game, idx) => (
              <button
                key={game.id}
                className={`nx-card ${idx === galleryIndex ? "on" : ""} ${missing(idx) ? "missing" : ""}`}
                style={{ ["--gc" as string]: game.color }}
                onMouseEnter={() => setGalleryIndex(idx)}
                onFocus={() => setGalleryIndex(idx)}
                onClick={() => idx === galleryIndex ? launchGame(idx) : setGalleryIndex(idx)}
                aria-label={`${game.name}: ${missing(idx) ?? game.description}`}
              >
                <img className="nx-shot" src={GAME_META[game.id].preview} alt="" />
                <span className="nx-card-fade" />
                <GameIcon id={game.id} size={idx === galleryIndex ? 64 : 92} className="nx-icon" />
                <span className="nx-card-name">{game.name}</span>
              </button>
            ))}
          </div>

          <footer className="nx-dock">
            <div>
            {Boolean(session?.players.length) && <div className="nx-people">{session!.players.map(p => <span key={p.id} className={p.here ? "" : "away"}><i style={{ background: p.color }} />{p.name}</span>)}</div>}
            <div className="nx-hint">← → browse · ENTER play · {session?.controllerName ? <>main remote: <b>{session.controllerName}</b></> : "or use your phone as the remote"}</div>
            </div>
            <div className="nx-room">
              <div>
                <span>ROOM</span>
                <strong>{roomCode}</strong>
                <small>{join.link?.address}</small>
                <button onClick={handleCopy}>{copied === "ok" ? "✓ Copied" : copied ? "Didn't work" : "Copy link"}</button>
                <JoinHelp join={join} />
              </div>
              {join.link ? <img src={join.link.qr} alt={`QR ${roomCode}`} /> : <i />}
            </div>
          </footer>
        </div>
      )}
    </main>
  );
}

// ─── WormBlitz HUD ─────────────────────────────────────────────────────────
function WormsHudView({ h, roomCode, game }: { h: WormsSnapshot; roomCode: string; game: React.RefObject<WormsEngine | null> }) {
  const theme = WORMS_THEMES[h.theme];
  const team = h.teams[h.current];
  const g = () => game.current;
  if (h.phase === "lobby") {
    const seated = h.humans.filter(x => x.seated);
    return (
      <div className="worms-overlay">
        <div className="worms-modal">
          <span className="worms-eyebrow">NEXUS ORIGINAL · TURN-BASED ARTILLERY</span>
          <h2 className="worms-logo">Worm<span>Blitz</span></h2>
          <div className="worms-themes">
            {WORMS_THEMES.map((t, i) => (
              <button key={t.id} className={i === h.theme ? "on" : ""} onClick={() => g()?.setTheme(i)} style={{ background: `linear-gradient(180deg, ${t.sky[0]}, ${t.sky[2]} 70%, ${t.water[1]} 70%)` }}>
                <b>{t.name}</b><span>{t.blurb}</span>
              </button>
            ))}
          </div>
          <div className="worms-settings">
            <div><span>WORMS / TEAM</span><div><button onClick={() => g()?.cycleWorms(-1)}>‹</button><b>{h.wormsPer}</b><button onClick={() => g()?.cycleWorms(1)}>›</button></div></div>
            <div><span>TURN TIME</span><div><button onClick={() => g()?.cycleTime(-1)}>‹</button><b>{h.turnTime}s</b><button onClick={() => g()?.cycleTime(1)}>›</button></div></div>
            <div><span>CPU TEAMS</span><div><button onClick={() => g()?.setCpus(h.cpus - 1)}>‹</button><b>{h.cpus}</b><button onClick={() => g()?.setCpus(h.cpus + 1)}>›</button></div></div>
            <div><span>KEYBOARD TEAM</span><div><button className="wide" onClick={() => g()?.setKeyboard(!h.keyboard)}>{h.keyboard ? "ON" : "OFF"}</button></div></div>
          </div>
          <div className="worms-roster">
            {seated.map(p => <div key={p.id} style={{ borderColor: p.color }}><i style={{ background: p.color }} /><b>{p.name}</b><em className={p.ready ? "ok" : ""}>{p.ready ? "READY" : "picking…"}</em></div>)}
            {h.keyboard && <div style={{ borderColor: "#ffffff55" }}><i style={{ background: "#fff" }} /><b>Keyboard</b><em className="ok">HOST</em></div>}
            {Array.from({ length: h.cpus }, (_, i) => <div key={i} style={{ borderColor: "#ffffff22" }}><i style={{ background: "#888" }} /><b>CPU {i + 1}</b><em>BOT</em></div>)}
          </div>
          {h.next.length > 0 && <p>Next battle: {h.next.join(", ")}</p>}
          <p>{seated.length ? "Phones press READY to deploy." : `Join room ${roomCode} on your phone, or play on the keyboard.`} Keyboard: ←→ walk · ↑↓ aim · SPACE fire (hold) · ENTER jump · ⌫ backflip · Q/E weapon · 1–5 fuse</p>
          <button className="worms-go" disabled={h.teamCount < 2} onClick={() => g()?.startMatch()}>Deploy {h.teamCount} teams ↵</button>
        </div>
      </div>
    );
  }
  const wind = Math.round(h.wind * 100);
  const maxHp = Math.max(...h.teams.map(t => t.max));
  const weapon = WEAPON[h.weapon];
  const ammo = h.ammo[h.weapon];
  return (
    <>
      <div className="worms-top">
        <div><span className="worms-eyebrow">WORMBLITZ · ROUND {h.round}{h.suddenDeath ? " · SUDDEN DEATH" : ""}</span><h1>{theme.name}</h1></div>
        {team && <div className="worms-turn" style={{ ["--tc" as string]: team.color }}>
          <div className={`worms-timer ${h.timer <= 5 && !h.retreat ? "hot" : ""} ${h.retreat ? "retreat" : ""}`}><strong>{h.phase === "turn" || h.phase === "retreat" ? h.timer : "–"}</strong><span>{h.retreat ? "RUN!" : "SEC"}</span></div>
          <div className="worms-who"><b>{team.name}</b><span>{h.wormName}</span></div>
          <div className="worms-wind"><span>WIND</span><div className="worms-wind-bar"><i className={wind < 0 ? "l" : "r"} style={{ width: `${Math.abs(wind) / 2}%` }} /></div><em>{wind === 0 ? "calm" : `${Math.abs(wind)} ${wind < 0 ? "◀" : "▶"}`}</em></div>
        </div>}
        <div className="worms-room"><span>JOIN</span><strong>{roomCode}</strong></div>
      </div>
      <div className="worms-feed">{h.feed.map((f, i) => <div key={`${f.text}-${i}`} style={{ borderColor: f.color }}>{f.text}</div>)}</div>
      <div className="worms-teams">
        {h.teams.map(t => (
          <div key={t.idx} className={`${t.idx === h.current ? "on" : ""} ${t.alive ? "" : "out"}`}>
            <b style={{ color: t.color }}>{t.name}</b>
            <div className="worms-hpbar"><i style={{ width: `${(t.hp / maxHp) * 100}%`, background: t.color }} /></div>
            <em>{t.hp}</em>
          </div>
        ))}
      </div>
      {team && h.phase !== "gameover" && <div className="worms-arsenal" style={{ ["--tc" as string]: team.color }}>
        <div className="worms-current"><span className="icon">{weapon.icon}</span><div><b>{weapon.name}</b><span>{ammo < 0 ? "∞" : `×${ammo}`}{weapon.fuse ? ` · ${h.fuse}s fuse` : ""}{h.weapon === "shotgun" && h.shotsLeft ? " · 1 shot left" : ""}{h.jet > 0 ? ` · fuel ${h.jet.toFixed(1)}` : ""}</span></div></div>
        <div className="worms-tray">
          {WEAPONS.map(w => <i key={w.id} title={w.name} className={`${w.id === h.weapon ? "on" : ""} ${h.ammo[w.id] === 0 || w.delay >= h.round ? "off" : ""}`}>{w.icon}{h.ammo[w.id] > 0 && <sub>{h.ammo[w.id]}</sub>}{w.delay >= h.round && <sub>R{w.delay + 1}</sub>}</i>)}
        </div>
        {team.kind === "keyboard" && <p className="worms-hint">{h.targeting ? "Arrows move the cursor · SPACE to confirm" : weapon.hint}</p>}
      </div>}
      {h.banner && h.phase !== "gameover" && <div className="worms-banner" key={h.banner} style={{ color: h.bannerColor }}><strong>{h.banner}</strong></div>}
      {h.phase === "gameover" && <div className="worms-overlay">
        <div className="worms-modal">
          <span className="worms-eyebrow">BATTLE OVER</span>
          <h2 style={{ color: h.winner !== null ? h.teams[h.winner].color : "#fff" }}>{h.winner !== null ? `${h.teams[h.winner].name} ${h.teams[h.winner].kind === "cpu" ? "win" : "wins"}!` : "Mutual destruction!"}</h2>
          <div className="worms-podium">
            {[...h.teams].sort((a, b) => b.alive - a.alive || b.hp - a.hp || b.kills - a.kills).map(t => <div key={t.idx}><b style={{ color: t.color }}>{t.name}</b><span>{t.alive} alive · {t.kills} kill{t.kills === 1 ? "" : "s"} · {t.dealt} dmg</span></div>)}
          </div>
          {h.next.length > 0 && <p>The winner stays. Next in: {h.next.join(", ")}.</p>}
          <button className="worms-go" disabled={!h.canRematch} onClick={() => g()?.toLobby()}>Back to the war room ↵</button>
        </div>
      </div>}
    </>
  );
}
