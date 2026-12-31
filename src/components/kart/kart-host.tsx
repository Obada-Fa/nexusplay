"use client";

import { useEffect, useRef, type RefObject } from "react";
import { getSocket } from "@/lib/socket";
import type { Player } from "@/types/socket";
import { KART, KartEngine, KARTS, KEYBOARD } from "@/lib/kart/engine";
import { makeArt } from "@/lib/kart/render";
import { Pace } from "@/lib/kart/pace";
import { KART_SOUNDS, RaceTune } from "@/lib/kart/sounds";
import { Synth } from "@/lib/sound/effects";
import { sound } from "@/lib/sound/console";
import { Finish, type Side } from "@/lib/evening";
import { KART_RACE } from "@/lib/places";
import { MAPS } from "@/lib/kart/track";
import s from "./kart.module.css";

/** Sewing takes a moment, so it is done once for as long as this page is open. */
let art: ReturnType<typeof makeArt> | null = null;
/** The console's own sounds for what every game has; the rest is the race's. */
const COMMON = { tick: "tick", go: "go", round: "round", match: "win" } as const;
const KEYS: Record<string, "left" | "right" | "brake"> = { ArrowLeft: "left", ArrowRight: "right", ArrowDown: "brake", " ": "brake" }, USE = ["ArrowUp", "Shift"];

/** Runs the race on the TV. Everything is drawn on one canvas, the names and the room code as well. */
export function KartHost({ players, away, paused, roomCode, onMenu, onRest, onFinish }: {
  players: RefObject<Map<string, Player>>; away: RefObject<Set<string>>; paused: RefObject<boolean>; roomCode: string;
  onMenu: () => void; onRest: (resting: boolean) => void; onFinish: (places: Side[]) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d", { alpha: false }); if (!ctx) return;
    const pictures = art ??= makeArt(window.matchMedia("(prefers-reduced-motion: reduce)").matches), game = new KartEngine(), finish = new Finish(), pace = new Pace(), tune = new RaceTune(), sock = getSocket();
    for (const p of players.current.values()) game.addPlayer(p);
    for (const id of away.current) game.setAway(id, true);
    pictures.use(ctx); pictures.fresh();
    if (process.env.NODE_ENV !== "production") Object.assign(window, { kartGame: game });
    let synth: Synth | null = null, voice: AudioContext | null = null;
    const hear = (kind: keyof typeof KART_SOUNDS | keyof typeof COMMON) => {
      if (kind in COMMON) { sound.play(COMMON[kind as keyof typeof COMMON]); return; }
      const way = sound.way; if (!way || !sound.fits(`kart-${kind}`, kind !== "bump" && kind !== "land")) return;
      if (!synth || voice !== way.ctx) { synth = new Synth(way.ctx, way.out); voice = way.ctx; }
      synth.at = way.ctx.currentTime; KART_SOUNDS[kind as keyof typeof KART_SOUNDS](synth);
    };
    let raf = 0, last = 0, acc = 0, told = 0, resting: boolean | null = null, stopped = false, steered = false, phase = "", warned = -2000, resume = 0, count = 0;
    const sent = new Map<string, string>(), down = new Set<string>(), inDanger = new Set<string>();

    /** A soft knock when somebody gets into danger, at most once in two seconds. */
    const warn = (id: string, danger: boolean, ts: number) => {
      if (!danger) { inDanger.delete(id); return; }
      if (inDanger.has(id)) return;
      inDanger.add(id); if (ts - warned >= 2000) { warned = ts; hear("danger"); }
    };

    const tell = (ts: number) => {
      // Said again now and then, for a phone that has just come back.
      const all = ts - told > 1000; if (all) told = ts;
      for (const id of players.current.keys()) {
        if (away.current.has(id)) { sent.delete(id); continue; }
        const status = game.status(id), line = JSON.stringify(status);
        warn(id, status.danger, ts);
        if (all || sent.get(id) !== line) { sent.set(id, line); sock.emit("kart_status", status); }
      }
    };
    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      // While everybody votes and picks, the karts and then the voted map are sewn a little in every picture; the race waits for the rest.
      const asking = game.phase === "map" || game.phase === "pick"; if (game.phase !== "map") pictures.map(game.map.id);
      const sewn = pictures.work(asking ? 9 : 20); if (sewn < 1 && !asking) { pictures.waiting(sewn); last = ts; return; }
      if (paused.current) { stopped = true; last = 0; tune.stop(); return; }
      // A new match: the pictures of the last one's pairs are let go.
      if (game.phase !== phase) { phase = game.phase; if (phase === "map") pictures.tidy?.(game.people); }
      // A thumb may have come up during the pause; phones say again what they hold.
      if (stopped) { stopped = false; down.clear(); game.release(); resume = game.phase === "go" ? ts + 1800 : 0; }
      // The chosen pairs are sewn before the race. While anything is, a slow picture says nothing about the screen.
      const whole = sewn === 1 && pictures.ready(game.people, asking || game.phase === "ready" ? 10 : 2);
      if (last && whole && pace.frame(ts - last)) { ctx.canvas.width = Math.round(1920 * pace.sharp); ctx.canvas.height = Math.round(1080 * pace.sharp); pictures.use(ctx); }
      const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0; last = ts;
      // Nobody is thrown back into the race: 3, 2, 1, and on it goes.
      const left = Math.max(0, Math.ceil((resume - ts) / 600)); if (left !== count) { count = left; hear(left ? "tick" : "go"); }
      if (!left) acc += dt;
      while (acc >= 1 / 60 - 1e-4) { game.step(); acc -= 1 / 60; }
      const events = game.events; game.events = [];
      for (const e of events) hear(e.kind);
      if (game.phase === "waiting" || game.phase === "over") tune.stop(); else tune.play(sound.way, game.phase === "go" ? 1 - (game.lead - KART.hurry[2]) / (KART.lead - KART.hurry[2]) : 0);
      pictures.live(game, events, dt); pictures.paint(game, { code: roomCode, count, hint: game.phase === "waiting" || (!steered && !asking && Boolean(game.seat(KEYBOARD))) });
      const over = finish.once(KART_RACE, game); if (over) onFinish(over);
      const rest = game.phase === "over" || game.phase === "waiting"; if (rest !== resting) onRest(resting = rest);
      tell(ts);
      if (game.seat(KEYBOARD)) warn(KEYBOARD, game.status(KEYBOARD).danger, ts);
    };
    raf = requestAnimationFrame(frame);

    const joined = ({ player }: { player: Player }) => game.addPlayer(player);
    const left = ({ playerId }: { playerId: string }) => { sent.delete(playerId); game.removePlayer(playerId); };
    const gone = ({ playerId }: { playerId: string }) => game.setAway(playerId, true), back = ({ playerId }: { playerId: string }) => game.setAway(playerId, false);
    const steer = ({ playerId, steer: way, brake }: { playerId: string; steer: number; brake: boolean }) => { if (!paused.current && playerId !== KEYBOARD) game.input(playerId, way, brake); };
    const act = ({ playerId, action, what }: { playerId: string; action: string; what?: string }) => {
      if (paused.current || playerId === KEYBOARD) return;
      if (action === "use") game.use(playerId); else if (action === "ready") game.ready(playerId); else if (action === "choose" && what) game.choose(playerId, what); else if (action === "map" && what) game.vote(playerId, what);
    };
    const again = () => { if (!paused.current) game.again(); };
    const key = (e: KeyboardEvent) => {
      if (paused.current || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Enter") { if (!e.repeat && e.type === "keydown") { if (game.phase === "map" || game.phase === "pick") game.ready(KEYBOARD); else game.again(); } return; }
      if (USE.includes(e.key) && !players.current.size) { if (!e.repeat && e.type === "keydown") game.use(KEYBOARD); return; }
      const what = KEYS[e.key]; if (!what || players.current.size) return;
      e.preventDefault(); if (e.repeat) return;
      if (e.type === "keydown") { down.add(what); steered = Boolean(game.seat(KEYBOARD)); } else down.delete(what);
      if (!game.seat(KEYBOARD)) game.addPlayer({ id: KEYBOARD, name: "You", color: "#F1F5F9" });
      const me = game.seat(KEYBOARD)!;
      if (game.phase === "map") { if (e.type === "keydown" && what !== "brake") game.vote(KEYBOARD, MAPS[((me.vote ? MAPS.indexOf(me.vote) : what === "left" ? 0 : -1) + (what === "left" ? MAPS.length - 1 : 1)) % MAPS.length], false); return; }
      if (game.phase === "pick") { if (e.type === "keydown" && (what === "left" || what === "right")) game.choose(KEYBOARD, KARTS[(KARTS.indexOf(me.kart) + (what === "left" ? KARTS.length - 1 : 1)) % KARTS.length]); return; }
      const left = down.has("left"), right = down.has("right"); // both arrows: back up, as on the phone
      game.input(KEYBOARD, Number(right) - Number(left), (left && right) || down.has("brake"));
    };
    sock.on("player_joined", joined); sock.on("player_left", left); sock.on("player_away", gone); sock.on("player_back", back); sock.on("player_kart_input", steer); sock.on("player_kart_action", act); sock.on("player_respawn_request", again);
    window.addEventListener("keydown", key); window.addEventListener("keyup", key);
    return () => {
      cancelAnimationFrame(raf); window.removeEventListener("keydown", key); window.removeEventListener("keyup", key);
      sock.off("player_joined", joined); sock.off("player_left", left); sock.off("player_away", gone); sock.off("player_back", back); sock.off("player_kart_input", steer); sock.off("player_kart_action", act); sock.off("player_respawn_request", again);
    };
  }, [players, away, paused, roomCode, onRest, onFinish]);

  return <div className={s.tv}><div className={s.picture}>
    <canvas ref={canvas} width={1920} height={1080} aria-label="Kart race. The names and rounds won are below." />
    <button className={s.code} onClick={e => { e.currentTarget.blur(); onMenu(); }} aria-label={`Room ${roomCode}. Open the menu`} />
  </div></div>;
}
