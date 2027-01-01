"use client";

import { useEffect, useRef, useState, useCallback, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { FORCE_HOST_PARAM, isController } from "@/lib/device";
import { JoinCard } from "@/components/join-card";
import { RhythmHost } from "@/components/rhythm-host";
import { SlitherResults, type SlitherRow } from "@/components/slither-results";
import { TowerHost } from "@/components/tower-host";
import { useTower, WHY } from "@/lib/tower/use-tower";
import { FpsReadout } from "@/components/fps-readout";
import { sound, type SoundState } from "@/lib/sound/console";
import { START as START_LEVEL, type VolumeAction } from "@/lib/sound/level";
import { rulesOf, RulesSeen } from "@/lib/rules";
import { groundOf, PAPER, TAB } from "@/look/grounds";
import { BAR, TvBar } from "@/look/tv-bar";
import { TvCorner } from "@/look/tv-corner";
import { TvInvite } from "@/look/tv-invite";
import { CornerQr } from "@/look/tv-parts";
import { TvMoved, TvPause } from "@/look/tv-pause";
import { TvRules } from "@/look/tv-rules";
import { TvHome } from "@/look/tv-home";
import look from "@/look/tv.module.css";
import { turn as around } from "@/look/shelf";
import type { Happening } from "@/look/status";
import { DASH_ZONE, POLAR_BASH, PONG_ARENA, SLITHER, WORM_BLITZ } from "@/lib/places";
import { Finish, type Board, type Side } from "@/lib/evening";
import { NightFlow, type NightStep } from "@/lib/night-flow";
import type { Mode } from "@/lib/night";
import type { NightView } from "@/look/tv-night";
import type { SessionState, RemoteCommand, Player } from "@/types/socket";
import { useJoinLink } from "@/lib/join-link";
import { GAMES } from "@/lib/games";
import { keepAwake } from "@/lib/awake";
import { getSocket, destroySocket } from "@/lib/socket";
import { hostRoom, newHostRoom, saveHostRoom, type HostRoom } from "@/lib/seat";
import type { SnakeState } from "@/types/socket";

import { createSnake, GUNS, ITEMS, SlitherEngine, type Item } from "@/lib/slither/engine";
import { renderSlither } from "@/lib/slither/render";
import { PongEngine } from "@/lib/pong/engine";
import { courtWidth, renderPong } from "@/lib/pong/render";
import { phoneStatus } from "@/lib/pong/phone";
import { nextLook, savedLook, saveLook, STANDARD, type PongLook } from "@/lib/pong/look";
import { DashEngine } from "@/lib/dash/engine";
import { courseWidth, renderDash } from "@/lib/dash/render";
import { PolarEngine } from "@/lib/polar/engine";
import { renderPolar } from "@/lib/polar/render";
import { preloadBearSprites } from "@/lib/polar/bear-sprite";
import { polarSnapshot, PolarTv, type PolarHud } from "@/components/polar-tv";
import { WormsEngine, RULES as WORMS_RULES, type Key as WormsKey, type WormsSnapshot } from "@/lib/worms/engine";
import { WormsTv } from "@/components/worms-tv";
import { WormsRenderer } from "@/lib/worms/render";
import { WormsAudio } from "@/lib/worms/audio";
import { WEAPONS } from "@/lib/worms/weapons";
import { DotsHost } from "@/components/dots/dots-host";
import { GhostHost } from "@/components/ghost/ghost-host";
import { CrewHost } from "@/components/crew/crew-host";
import { KartHost } from "@/components/kart/kart-host";
import { RouletteHost } from "@/components/roulette-host";
import { ROULETTE_NAME } from "@/lib/roulette/constants";
import type { TvState } from "@/lib/roulette/types";
import { BlocksHost, forgetBest } from "@/components/blocks/blocks-host";

// Host keyboard → WormBlitz keyboard team.
const WORMS_KEYMAP: Record<string, WormsKey> = {
  ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", " ": "fire", Enter: "jump", Backspace: "backflip",
};

const SILENT: SoundState = { ...START_LEVEL, blocked: false };
const noSound = () => SILENT;

const NO_SCORE: Board = { rows: [], games: 0, hidden: false, last: "", mode: null }, EVENING = "nexus:evening";
const eveningText = () => { try { return localStorage.getItem(EVENING); } catch { return null; } };

const hudScale = () => Math.max(1, Math.min(3.5, window.innerHeight / 720, window.innerWidth / 1240));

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
  const [snakeHud, setSnakeHud] = useState<{ phase: string; again: number; rows: SlitherRow[] }>({ phase: "waiting", again: 0, rows: [] });
  const lastTimeRef = useRef<number>(0);

  const pongRef = useRef<PongEngine | null>(null);
  const [pongLook, setPongLook] = useState<PongLook>(STANDARD), pongLookRef = useRef<PongLook>(STANDARD);
  const showPongLook = useCallback((look: PongLook) => { pongLookRef.current = look; setPongLook(look); }, []);
  const turnPongLook = useCallback(() => { const look = nextLook(pongLookRef.current); saveLook(look); showPongLook(look); sound.play("move"); }, [showPongLook]);
  useEffect(() => { const frame = requestAnimationFrame(() => showPongLook(savedLook())); return () => cancelAnimationFrame(frame); }, [showPongLook]);
  const dashRef = useRef<DashEngine | null>(null);
  const dashBestRef = useRef(0);
  const [away, setAway] = useState<Player[]>([]);
  const awayRef = useRef(new Set<string>());
  // PongArena, DashZone and ArrowJam say here when they show results or a menu; the other games have it in their HUD.
  const [resting, setResting] = useState(false);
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
  // In a Token Night the bets on the next game are here as well; the page draws what `showNight` gives it.
  const nightRef = useRef(new NightFlow()), finishRef = useRef(new Finish());
  const [score, setScore] = useState<Board>(NO_SCORE);
  const [night, setNight] = useState<NightView | null>(null);
  const showNight = useCallback(() => {
    const flow = nightRef.current, at = performance.now();
    const who = [...playersRef.current.values()].map(({ id, name, color }) => ({ id, name, color, here: !awayRef.current.has(id) }));
    setNight({ ...flow.view(who.map(w => w.id), at), at, index: flow.index, playing: flow.playing(), who });
  }, []);
  const showScore = useCallback(() => {
    const { evening } = nightRef.current;
    try { localStorage.setItem(EVENING, evening.toString()); } catch { /* private window: until the page closes */ }
    setScore(evening.board()); showNight();
  }, [showNight]);
  const settle = useCallback((places: Side[] | null) => {
    if (!places) return;
    const flow = nightRef.current, name = GAMES.find(g => g.id === activeGameRef.current)?.name ?? "";
    if (flow.evening.mode !== "tokens") flow.evening.report(name, places);
    else if (!flow.settle(name, places, performance.now())) return;
    showScore();
  }, [showScore]);
  // Roulette with tokens: every state is saved, so a stopped game or a reload loses nothing.
  const tableRef = useRef<TvState | null>(null);
  /** Whoever isn't at the table yet sits down. Also asked when somebody joins: the table hears of them a moment earlier than this page knows who they are. */
  const seatLate = useCallback(() => {
    const state = tableRef.current; if (!state || state.phase === "finished") return;
    for (const late of nightRef.current.evening.latecomers(state.gameId, state.players)) getSocket().emit("roulette_seat", { gameId: state.gameId, ...late });
  }, []);
  const watchTable = useCallback((state: TvState) => {
    const step = nightRef.current.table(state, performance.now());
    tableRef.current = state; seatLate();
    if (step === "lobby") executeRef.current("lobby"); else if (step) showScore();
  }, [showScore, seatLate]);
  const { tower, now: towerNow } = useTower(activeGame === null && card === null);
  const present = () => [...playersRef.current.keys()].filter(id => !awayRef.current.has(id));
  const begin = useCallback((idx: number) => { activeGameRef.current = GAMES[idx].id; setActiveGame(GAMES[idx].id); }, []);
  const startGame = useCallback((idx: number) => {
    const socket = getSocket();
    if (!socket.connected || activeGameRef.current || cardRef.current) return; // Not connected: phones can't play along, and the server wouldn't know.
    if (GAMES[idx].id === "tower" && towerNow.current.state !== "ready") { nightRef.current.clear(); showNight(); sound.play("back"); return; } // Its tile says why.
    // In a Token Night everybody plays roulette with their own tokens. If nobody has any left, the house gives chips as usual.
    const flow = nightRef.current, roulette = GAMES[idx].id === "roulette" && flow.evening.mode === "tokens", chips = roulette ? flow.evening.sit(playersRef.current.keys()) : null;
    const { order } = flow, at = (id: string) => (order.indexOf(id) + 1) || order.length + 1;
    if (order.length) { // Games with fewer seats than people give them to the first ones.
      playersRef.current = new Map([...playersRef.current].sort(([a], [b]) => at(a) - at(b)));
      snakesRef.current = new Map([...snakesRef.current].sort(([a], [b]) => at(a) - at(b)));
    }
    const rules = rulesSeen.current.needed(rulesOf(GAMES[idx].id, roulette), present());
    sound.play("pick");
    socket.emit("game_started", { gameIndex: idx, gameName: GAMES[idx].name, rules, ...(chips && { chips }) });
    if (chips) showScore();
    if (rules) { cardRef.current = { index: idx, at: performance.now() }; setCard(idx); } else begin(idx);
  }, [begin, towerNow, showNight, showScore]);
  const launchGame = useCallback((idx: number) => {
    const flow = nightRef.current;
    if (!getSocket().connected || activeGameRef.current || cardRef.current || flow.phase) return;
    // How the evening is played comes first; an evening that is over asks again.
    if (playersRef.current.size && (flow.evening.expire() || flow.evening.mode === null)) { showScore(); return; }
    if (GAMES[idx].id === "roulette" && flow.evening.mode === "tokens" && !present().length) { sound.play("back"); return; } // Nobody to play with tokens.
    if ((GAMES[idx].id !== "tower" || towerNow.current.state === "ready")
      && flow.open(idx, GAMES[idx].id, [...playersRef.current.values()], awayRef.current, performance.now())) { sound.play("pick"); showNight(); return; }
    startGame(idx);
  }, [startGame, towerNow, showNight, showScore]);
  const nightStep = useCallback((step: NightStep) => {
    if (step === "start") startGame(nightRef.current.index); else if (step === "lobby") executeRef.current("lobby");
    if (step) showNight();
  }, [startGame, showNight]);
  const nightSkip = useCallback(() => nightStep(nightRef.current.skip(performance.now())), [nightStep]);
  const chooseMode = useCallback((mode: Mode) => {
    const flow = nightRef.current;
    if (activeGameRef.current || cardRef.current || flow.evening.mode === mode) return;
    flow.clear(); flow.evening.choose(mode); sound.play("pick"); showScore();
  }, [showScore]);
  const endCard = useCallback((skipped: boolean) => {
    const shown = cardRef.current;
    // The press that chose the game doesn't take its rules away as well.
    if (!shown || (skipped && performance.now() - shown.at < 700)) return;
    cardRef.current = null; setCard(null);
    rulesSeen.current.shown(rulesOf(GAMES[shown.index].id, nightRef.current.evening.mode === "tokens"), present());
    getSocket().emit("rules_done", {});
    begin(shown.index);
  }, [begin]);
  const restartRoulette = useCallback(() => executeRef.current("restart"), []);
  const slitherAgain = useCallback(() => {
    if (!slitherRef.current?.rematch()) return;
    getSocket().emit("game_started", { gameIndex: 0, gameName: "SlitherPlay" });
  }, []);

  // ─── Sound: one volume for everything, told to the server for the main remote's phone ──
  useEffect(() => sound.open(), []);
  useEffect(() => {
    if (status === "ready") getSocket().emit("host_sound", { volume: audio.volume, muted: audio.muted, blocked: audio.blocked });
  }, [audio, status]);
  useEffect(() => { if (status === "ready") getSocket().emit("host_pong_look", { look: pongLook }); }, [pongLook, status]);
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
  // Token Night: its clock, and what the phones may know. How the evening is played is asked once somebody is here.
  const home = activeGame === null && card === null, choosing = home && playerCount > 0 && score.mode === null, nightPhase = night?.phase ?? "";
  useEffect(() => {
    if (!nightPhase) return;
    const timer = setInterval(() => nightStep(nightRef.current.tick(performance.now())), 100);
    return () => clearInterval(timer);
  }, [nightPhase, nightStep]);
  useEffect(() => {
    if (status !== "ready" || !night) return;
    const { mode, phase, round, pays, msLeft, people, at, index } = night;
    getSocket().emit("host_night", { mode, phase: choosing ? "choose" : phase, round, pays, people, game: GAMES[index].name, msLeft: Math.max(0, Math.round(msLeft - (performance.now() - at))) });
  }, [night, choosing, status]);
  // A result is a result: this TV's own keyboard doesn't start a rematch either.
  useEffect(() => {
    if (nightPhase !== "over") return;
    const stop = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopImmediatePropagation(); } };
    window.addEventListener("keydown", stop, true);
    return () => window.removeEventListener("keydown", stop, true);
  }, [nightPhase]);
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
    let { reclaim } = room, interrupted = "", restore = false;

    socket.connect();

    socket.on("connect", () => {
      socket.emit("host_create_room", { roomCode: room.roomCode, hostKey: room.hostKey, reclaim, interrupted });
    });

    socket.on("room_created", ({ galleryIndex: index }) => {
      reclaim = false; interrupted = ""; restore = true;
      saveHostRoom(room);
      nightRef.current.evening.load(eveningText()); setScore(nightRef.current.evening.board()); showNight(); // Another tab may have gone on with it.
      setGalleryIndex(index);
      setStatus("ready"); setLink("ok");
    });
    socket.on("host_moved", () => setLink("moved"));

    socket.on("connect_error", () => {
      setStatus("error");
    });

    socket.on("player_joined", ({ player }) => {
      if (!playersRef.current.has(player.id)) sound.play("join");
      playersRef.current.set(player.id, player); awayRef.current.delete(player.id);
      nightRef.current.evening.arrive(player); nightRef.current.arrive(player.id, player.name); showScore(); seatLate();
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
      nightRef.current.evening.leave(playerId); nightRef.current.leave(playerId); showScore();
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
      if (snake) snake.isBoosting = snake.trigger = false;
      awayRef.current.add(playerId); nightRef.current.drop(playerId); showNight();
      pongRef.current?.setAway(playerId, true);
      dashRef.current?.setAway(playerId, true);
      polarRef.current?.setAway(playerId, true);
      wormsRef.current?.setAway(playerId, true);
      for (const key of ["left", "right", "up", "down", "fire", "jump", "backflip"] as WormsKey[]) wormsRef.current?.pressPlayer(playerId, key, false);
    });
    socket.on("player_back", ({ playerId }) => {
      setAway(list => list.filter(p => p.id !== playerId)); awayRef.current.delete(playerId); nightRef.current.arrive(playerId); showNight();
      pongRef.current?.setAway(playerId, false);
      dashRef.current?.setAway(playerId, false);
      polarRef.current?.setAway(playerId, false);
      wormsRef.current?.setAway(playerId, false);
    });

    // ── Gallery navigation ────────────────────────────────────────────────
    socket.on("gallery_navigate", ({ direction }) => {
      if (activeGameRef.current || nightRef.current.phase || nightRef.current.evening.mode === null) return;
      setGalleryIndex(at => around(at, direction === "left" ? -1 : 1, GAMES.length));
    });

    socket.on("gallery_select", () => {
      launchGame(galleryIndexRef.current);
    });
    socket.on("rules_skip", () => endCard(true));
    socket.on("sound_turn", ({ action }) => turnSound(action));
    socket.on("evening_turn", ({ action }) => {
      if (action === "end") { if (!activeGameRef.current && !cardRef.current && nightRef.current.finish(performance.now())) { sound.play("win"); showNight(); } return; }
      if (action === "new") { nightRef.current.clear(); nightRef.current.evening.reset(); forgetBest(); } else nightRef.current.evening.hidden = action === "hide";
      showScore();
    });
    socket.on("night_choose", ({ mode }) => chooseMode(mode));
    socket.on("night_skip", nightSkip);
    socket.on("player_night_bet", ({ playerId, ...bet }) => { if (nightRef.current.bet(playerId, bet)) { sound.play("move"); showNight(); } });

    socket.on("session_state", (state) => {
      // Roulette runs on the server, so it goes on after this page was reloaded. Never "game_started" here: that starts over.
      if (restore) {
        restore = false; const flow = nightRef.current;
        if (state.gameName === ROULETTE_NAME && !activeGameRef.current && !cardRef.current) { flow.index = GAMES.findIndex(g => g.id === "roulette"); activeGameRef.current = "roulette"; setActiveGame("roulette"); }
        // The server lost the game, for example because it was restarted: everybody gets back what they had last.
        else if (state.gameName !== ROULETTE_NAME && flow.evening.table) { flow.evening.rise(ROULETTE_NAME, false); showScore(); }
      }
      pausedRef.current = state.paused; controllerRef.current = state.controllerId;
      if (state.paused) {
        pongRef.current?.release();
        for (const snake of snakesRef.current.values()) snake.isBoosting = snake.trigger = false;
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

    socket.on("player_slither_fire", ({ playerId, down }) => {
      if (activeGameRef.current !== "snake") return;
      if (down === undefined) slitherRef.current?.fire(playerId); else slitherRef.current?.hold(playerId, down);
    });
    socket.on("player_slither_buy", ({ playerId, item }) => {
      if (activeGameRef.current === "snake" && ITEMS.includes(item as Item)) slitherRef.current?.buy(playerId, item as Item);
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
      else if (lead && action.what === "length") g.cycleLength();
      else if (lead && action.what === "worms") g.cycleWorms(action.dir);
      else if (lead && action.what === "time") g.cycleTime(action.dir);
      else if (lead && action.what === "cpus") g.setCpus(g.cpus + action.dir);
    });

    socket.on("player_pong_move", ({ playerId, direction }) => {
      pongRef.current?.move(playerId, direction);
    });

    socket.on("player_pong_look", turnPongLook);

    socket.on("player_dash_jump", ({ playerId }) => dashRef.current?.tap(playerId));

    socket.on("disconnect", () => {
      // The input of every phone is cut off, so the match can't go on; the server keeps the room and the seats.
      interrupted = GAMES.find(g => g.id === activeGameRef.current)?.name ?? interrupted;
      setLink(now => now === "moved" ? now : "lost");
      setStatus("connecting"); setActiveGame(null); cardRef.current = null; setCard(null);
      snakesRef.current.clear(); playersRef.current.clear(); awayRef.current.clear(); setPlayerCount(0); setAway([]); pausedRef.current = false; setSession(null);
      nightRef.current.clear(); setNight(null);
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
      socket.off("night_choose");
      socket.off("night_skip");
      socket.off("player_night_bet");
      socket.off("session_state");
      socket.off("remote_execute");
      socket.off("player_steer");
      socket.off("player_boost_start");
      socket.off("player_boost_end");
      socket.off("player_respawn_request");
      socket.off("player_pong_move");
      socket.off("player_pong_look");
      socket.off("player_polar_action");
      socket.off("player_worms_input");
      socket.off("player_dash_jump");
      socket.off("room_closed");
      socket.off("host_moved");
      destroySocket();
    };
  }, [room, slitherAgain, isLead, launchGame, endCard, turnSound, showScore, showNight, chooseMode, nightSkip, seatLate, turnPongLook]);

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
      const ranking = game.rankings(), { phase } = game, again = Math.ceil(game.pause);
      // Only the results are a page; everything else is on the canvas.
      setSnakeHud(old => phase !== "finished" && old.phase === phase ? old : { phase, again, rows: phase === "finished" ? ranking.map(s => ({ id: s.player.id, name: s.player.name, color: s.player.color, score: s.bank, kills: s.kills })) : [] });
      ranking.forEach((s, i) => getSocket().emit("slither_status", {
        playerId: s.player.id, phase: game.phase, remaining: Math.ceil(game.remaining), score: s.bank,
        length: s.score, kills: s.kills, dead: s.isDead, cooldown: Math.max(0, Math.ceil(s.respawnAt - game.time)),
        boost: Math.max(0, Math.min(100, (s.targetLength - 26) / 60 * 100)),
        place: i + 1, players: ranking.length, again: Math.ceil(game.pause),
        gun: GUNS[s.gun].name, keeps: game.keeps(s, "gun"), shots: s.shots, mines: s.mines, spare: s.isDead || game.phase !== "playing" ? 0 : game.spare(s),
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
    if (process.env.NODE_ENV !== "production") Object.assign(window, { slitherGame: game });
    lastTimeRef.current = 0; accumulatorRef.current = 0;
    animFrameRef.current = requestAnimationFrame(gameLoop);
    const visibility = () => {
      lastTimeRef.current = 0; accumulatorRef.current = 0;
      for (const s of snakesRef.current.values()) s.isBoosting = s.trigger = false;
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
    if (process.env.NODE_ENV !== "production") Object.assign(window, { pongGame: pong, dashGame: dash });
    pong?.start();
    if (dash) dash.best = dashBestRef.current;
    pongRef.current = pong; dashRef.current = dash;
    let last = 0, acc = 0, sentAt = 0;
    const frame = (ts: number) => {
      animFrameRef.current = requestAnimationFrame(frame);
      const canvas = canvasRef.current, ctx = canvas?.getContext("2d");
      if (pausedRef.current || !canvas || !ctx || canvas.height < 100) { last = 0; acc = 0; return; }
      const width = courtWidth(canvas.width, canvas.height);
      if (pong && Math.abs(pong.width - width) > 1) pong.resize(width);
      if (dash) dash.width = courseWidth(canvas.width, canvas.height);
      acc += last ? Math.min((ts - last) / 1000, 0.1) : 0;
      last = ts;
      while (acc >= 1 / 60) { pong?.step(); dash?.step(); acc -= 1 / 60; }
      settle(pong ? finishRef.current.once(PONG_ARENA, pong) : finishRef.current.once(DASH_ZONE, dash!));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (pong) renderPong(ctx, pong, canvas.width, canvas.height, pongLookRef.current);
      if (dash) { renderDash(ctx, dash, canvas.width, canvas.height); dashBestRef.current = dash.best; }
      if (ts - sentAt > 100) {
        sentAt = ts;
        setResting(pong ? pong.phase === "over" : dash!.phase === "matchover" || dash!.canRetry);
        const sock = getSocket();
        for (const id of playersRef.current.keys()) {
          if (pong) sock.emit("pong_status", phoneStatus(pong, id));
          if (dash) sock.emit("dash_status", dash.status(id));
        }
      }
    };
    animFrameRef.current = requestAnimationFrame(frame);
    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current || e.repeat) return;
      if (pong && e.key.toLowerCase() === "l" && !e.ctrlKey && !e.metaKey && !e.altKey) turnPongLook();
      if (e.key !== "Enter" && e.key !== " ") return;
      pong?.rematch();
      if (dash?.phase === "solo") dash.tap(); else dash?.rematch();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener("keydown", onKey);
      pongRef.current = null; dashRef.current = null;
    };
  }, [activeGame, gameEpoch, settle, turnPongLook]);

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
        renderPolar(ctx, game, canvas.width / dpr, canvas.height / dpr, ts / 1000);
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
        else if (k === "l" || k === "L") game.cycleLength();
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

  const handleGalleryBack = () => command("menu");
  const closeInvite = useCallback(() => { getSocket().emit("invite_show", { roomCode, open: false }); }, [roomCode]);

  useEffect(() => {
    executeRef.current = action => {
      const flow = nightRef.current;
      // Roulette with tokens starts again with what everybody has left, so nobody can undo a loss with it.
      const again = action === "restart" && !flow.phase && !cardRef.current && activeGameRef.current === "roulette" && flow.evening.mode === "tokens";
      if (action === "lobby" || flow.phase === "over" || again) {
        flow.lobby(performance.now()); if (again) flow.clear();
        showScore();
        pausedRef.current = false;
        setActiveGame(null); activeGameRef.current = null; cardRef.current = null; setCard(null);
        getSocket().emit("game_ended", { roomCode });
        if (again) launchGame(GAMES.findIndex(g => g.id === "roulette"));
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
  }, [roomCode, endCard, showScore, launchGame]);

  useEffect(() => {
    if (status === "ready") getSocket().emit("host_gallery", { galleryIndex });
  }, [galleryIndex, status]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (session?.invite) { if (["Escape", "Enter", " "].includes(e.key)) { e.preventDefault(); if (!e.repeat) closeInvite(); } return; }
      if (!activeGame && card === null) return;
      const action = e.key === "Escape" ? (session?.paused ? (session.confirm ? "cancel" : "resume") : "menu")
        : session?.paused && !session.confirm ? ({ ArrowUp: "up", ArrowDown: "down", Enter: "select" } as const)[e.key as "ArrowUp"] : undefined;
      const turn = session?.paused && !session.confirm ? ({ ArrowLeft: "down", ArrowRight: "up" } as const)[e.key as "ArrowLeft"] : undefined;
      if (turn) { e.preventDefault(); turnSound(turn); }
      if (action) { e.preventDefault(); getSocket().emit("remote_command", { roomCode, action }); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [activeGame, card, session, roomCode, turnSound, closeInvite]);

  const breather = activeGame === "snake" ? ["waiting", "finished"].includes(snakeHud.phase)
    : activeGame === "polarbash" ? polarHud !== null && ["lobby", "matchover"].includes(polarHud.phase)
    : activeGame === "worms" ? wormsHud !== null && ["lobby", "gameover"].includes(wormsHud.phase)
    : resting;
  // A full house needs no invitation, unless someone lost their connection and wants back in.
  const inviting = link === "ok" && (card !== null || (activeGame !== null && (session?.paused || breather))) && (playerCount < 8 || away.length > 0);

  const invite = Boolean(session?.invite) && link === "ok", join = useJoinLink(roomCode, inviting || home || invite);
  const now: Happening = { server: link === "lost" ? "lost" : link === "first" && status === "error" ? "never" : "ok", soundOff: audio.blocked && !audio.muted, lost: away.map(p => p.name), interrupted: home ? session?.interrupted ?? "" : "" };

  // PackDrift fills the screen and has the room code on its cloth: the bar comes only when it has something to say.
  const bare = (activeGame === "kart" || activeGame === "crew") && now.server === "ok" && !now.soundOff && !now.lost.length && !session?.paused;
  const ground = groundOf(activeGame ?? (card === null ? null : GAMES[card].id));

  return (
    <main className="h-screen bg-[#06060e] text-white flex flex-col font-sans overflow-hidden" style={ground ? { ["--np-ground" as string]: ground, ...(ground === TAB && { ["--np-tab" as string]: PAPER }) } : undefined}>
      {session?.paused && <TvPause state={session} game={GAMES.find(g => g.name === session.gameName)} command={command} bar={ground ? 0 : BAR * hudZoom} />}
      {inviting && join.link && <JoinCard join={join} link={join.link} help={paused} roomCode={roomCode} zoom={hudZoom} />}
      {invite && <TvInvite link={join.link} roomCode={roomCode} onClose={closeInvite} />}
      {link === "moved" && <TvMoved roomCode={roomCode} onBack={() => { setLink("lost"); getSocket().connect(); }} />}
      {showFps && activeGame && <FpsReadout key={`${activeGame}-${gameEpoch}`} paused={Boolean(session?.paused)} zoom={hudZoom} />}
      <TvHome shown={home} keys={link !== "moved" && !invite} games={GAMES} index={galleryIndex} reason={GAMES[galleryIndex].id === "tower" ? WHY[tower.state] : undefined} holder={session?.controllerName ?? ""} players={playerCount}
        board={score} night={choosing ? "choose" : night} onMode={chooseMode} onSkip={nightSkip} roomCode={roomCode} join={join} now={now} sound={audio} turned={turned > 0} fps={showFps} choose={setGalleryIndex} play={() => launchGame(galleryIndex)} turn={turnSound} toggleFps={() => setShowFps(on => !on)} />
      {!home && ground && link !== "moved" && <TvCorner roomCode={roomCode} link={join.link} now={now} sound={audio} turned={turned > 0 && !paused} paused={paused} low={activeGame === "worms" && !paused && !breather} narrow={activeGame === "pong" && pongLook === "box" && !paused} dark={(activeGame === "snake" || (activeGame === "pong" && pongLook === "original")) && !paused} turn={turnSound} onMenu={handleGalleryBack} />}
      {!home && !ground && !bare && <TvBar roomCode={roomCode} link={join.link} players={playerCount} now={now} sound={audio} turned={turned > 0} turn={turnSound} zoom={hudZoom} />}
      {bare && <CornerQr link={join.link} roomCode={roomCode} className={activeGame === "crew" ? look.nook : look.sewn} />}

      {/* ── Game active: full canvas ──────────────────────────────────── */}
      {activeGame ? (
        <div className="flex-1 relative bg-black" inert={Boolean(session?.paused)}>
          {/* CRT frame */}
          {!ground && activeGame !== "blocks" && activeGame !== "kart" && activeGame !== "crew" && activeGame !== "roulette" && <div className="absolute inset-4 z-10 pointer-events-none rounded-2xl ring-1 ring-white/[0.06] shadow-[inset_0_0_100px_rgba(0,0,0,0.4)]" />}

          {activeGame === "rhythm" ? <RhythmHost players={playersRef} away={awayRef} session={session} epoch={gameEpoch} onRest={setResting} onFinish={settle} /> : activeGame === "tower" ? <TowerHost port={tower.port} players={playersRef} away={awayRef} paused={paused} epoch={gameEpoch} roomCode={roomCode} zoom={hudZoom} aside={inviting && breather} onRest={setResting} onFinish={settle} /> : activeGame === "dots" ? <DotsHost key={gameEpoch} roomCode={roomCode} players={playersRef} paused={pausedRef} away={awayRef} zoom={hudZoom} isLead={isLead} onRest={setResting} onFinish={settle} /> : activeGame === "kart" ? <KartHost key={gameEpoch} roomCode={roomCode} players={playersRef} away={awayRef} paused={pausedRef} onMenu={handleGalleryBack} onRest={setResting} onFinish={settle} /> : activeGame === "crew" ? <CrewHost key={gameEpoch} roomCode={roomCode} players={playersRef} away={awayRef} paused={pausedRef} lead={controllerRef} onMenu={handleGalleryBack} onRest={setResting} onFinish={settle} /> : activeGame === "roulette" ? <RouletteHost roomCode={roomCode} onRest={setResting} onFinish={settle} onTokens={watchTable} onAgain={restartRoulette} /> : activeGame === "blocks" ? <BlocksHost key={gameEpoch} players={playersRef} away={awayRef} paused={pausedRef} onRest={setResting} onFinish={settle} /> : activeGame === "ghost" ? <GhostHost key={gameEpoch} roomCode={roomCode} players={playersRef} away={awayRef} paused={pausedRef} lead={controllerRef} zoom={hudZoom} onRest={setResting} onFinish={settle} /> : <div className={ground ? "absolute inset-0" : "absolute inset-0 p-4"}>
            <canvas
              ref={canvasRef}
              id="game-arena"
              className={ground ? "w-full h-full" : "w-full h-full rounded-2xl"}
              style={{ background: activeGame === "snake" ? "#000" : ground ?? "#0a0a14" }}
            />
            {activeGame === "snake" && snakeHud.phase === "finished" && <SlitherResults rows={snakeHud.rows} again={snakeHud.again} onAgain={slitherAgain} />}
            {activeGame === "worms" && wormsHud && <WormsTv h={wormsHud} roomCode={roomCode} game={wormsRef} />}
            {activeGame === "polarbash" && polarHud && <PolarTv h={polarHud} roomCode={roomCode} game={polarRef} />}
          </div>}

          {/* Game HUD overlay */}
          <div className="tv-hud" style={{ zoom: hudZoom }}>
          {!ground && activeGame !== "kart" && activeGame !== "crew" && <div className={`absolute left-6 z-30 ${activeGame === "roulette" && !resting ? "top-[46%]" : "bottom-4"}`}>
            <div className="pointer-events-auto">
              <button
                onClick={handleGalleryBack}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 text-white/70 hover:text-white hover:border-white/30 hover:bg-black/80 transition-all text-xs font-bold uppercase tracking-wider"
              >
                ☰ Menu
              </button>
            </div>
          </div>}
          </div>
        </div>
      ) : card !== null && (
        <TvRules game={GAMES[card]} rules={rulesOf(GAMES[card].id, score.mode === "tokens")} players={playerCount} held={paused} bar={!ground} onDone={endCard} />
      )}
    </main>
  );
}
