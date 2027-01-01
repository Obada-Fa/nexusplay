"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { getSocket } from "@/lib/socket";
import type { Player } from "@/types/socket";
import { CREW, CrewEngine, KEYBOARD, type Award, type CrewEvent, type Phase } from "@/lib/crew/engine";
import { LEVELS } from "@/lib/crew/levels";
import { Jokes } from "@/lib/crew/jokes";
import { makeStage } from "@/lib/crew/stage";
import { COMMON, CREW_SOUNDS, CrewTune } from "@/lib/crew/sounds";
import { Pace } from "@/lib/kart/pace";
import { Synth } from "@/lib/sound/effects";
import { sound } from "@/lib/sound/console";
import { Finish, type Side } from "@/lib/evening";
import { CLAY_CREW } from "@/lib/places";
import s from "./crew.module.css";

const DONE = "nexus:crew:done", KEYS: Record<string, "left" | "right" | "jump" | "grab"> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "jump", " ": "jump", ArrowDown: "grab", Shift: "grab" };
interface Hud { phase: Phase; index: number; left: number; time: number; best: number | null; awards: Award[]; cleared: number[]; people: { id: string; name: string; color: string }[]; streak: number; away: string[]; joke: string }
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
/** Rooms done on this TV, also on another evening. */
const known = () => { try { const list: unknown = JSON.parse(localStorage.getItem(DONE) ?? "[]"); return Array.isArray(list) ? list.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < LEVELS.length) : []; } catch { return []; } };

/** Runs the station on the TV: the room in clay, and over it only what has to be read. */
export function CrewHost({ players, away, paused, lead, roomCode, onMenu, onRest, onFinish }: {
  players: RefObject<Map<string, Player>>; away: RefObject<Set<string>>; paused: RefObject<boolean>; lead: RefObject<string | null>; roomCode: string;
  onMenu: () => void; onRest: (resting: boolean) => void; onFinish: (places: Side[]) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), [hud, setHud] = useState<Hud | null>(null), [broken, setBroken] = useState(false);

  useEffect(() => {
    const el = canvas.current, frameBox = box.current; if (!el || !frameBox) return;
    let stage: ReturnType<typeof makeStage>; try { stage = makeStage(el); } catch { const t = setTimeout(() => setBroken(true)); return () => clearTimeout(t); }
    const game = new CrewEngine(), finish = new Finish(), pace = new Pace(), tune = new CrewTune(), jokes = new Jokes(), sock = getSocket();
    for (const n of known()) game.cleared.add(n);
    game.index = Math.max(0, LEVELS.findIndex((_, i) => !game.cleared.has(i)));
    for (const p of players.current.values()) game.add(p); for (const id of away.current) game.away(id, true);
    if (process.env.NODE_ENV !== "production") Object.assign(window, { crewGame: game, crewStage: stage });
    let synth: Synth | null = null, voice: AudioContext | null = null;
    const hear = (e: CrewEvent) => {
      if (e.kind in COMMON) { sound.play(COMMON[e.kind as keyof typeof COMMON]); return; }
      const way = sound.way; if (!way || !sound.fits(`crew-${e.kind}`, !["jump", "land", "puff", "press", "release", "cluck", "pie"].includes(e.kind))) return;
      if (!synth || voice !== way.ctx) { synth = new Synth(way.ctx, way.out); voice = way.ctx; }
      synth.at = way.ctx.currentTime; CREW_SOUNDS[e.kind as keyof typeof CREW_SOUNDS](synth);
    };
    const hearTalk = () => { if (synth && sound.way && sound.fits("crew-talk", true)) { synth.at = sound.way.ctx.currentTime + 0.12; CREW_SOUNDS.talk(synth); } };
    const fit = () => stage.size(Math.max(1, frameBox.clientWidth), Math.max(1, frameBox.clientHeight), pace.sharp), sizes = new ResizeObserver(fit); sizes.observe(frameBox); fit();
    let raf = 0, last = 0, acc = 0, told = 0, resting: boolean | null = null, stopped = false, seen = "", joke = "", done = game.cleared.size; const sent = new Map<string, string>(), held = new Set<string>();

    const tell = (ts: number) => {
      // Said again now and then, for a phone that has just come back.
      const all = ts - told > 1000; if (all) told = ts;
      for (const id of players.current.keys()) { if (away.current.has(id)) { sent.delete(id); continue; } const status = game.status(id), line = JSON.stringify(status); if (all || sent.get(id) !== line) { sent.set(id, line); sock.emit("crew_status", status); } }
    };
    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      if (paused.current) { stopped = true; last = 0; tune.stop(); return; }
      if (stopped) { stopped = false; held.clear(); game.release(); } // a thumb may have come up meanwhile; phones say again what they hold
      if (last && game.phase === "play" && pace.frame(ts - last)) fit();
      const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0; last = ts; acc += dt;
      while (acc >= CREW.step - 1e-4) { game.step(); acc -= CREW.step; }
      const events = game.events; game.events = []; for (const e of events) hear(e);
      if (game.phase === "play" || game.phase === "reset" || game.phase === "ready") tune.play(sound.way, game.alien?.mood === "awake" || game.alien?.mood === "stirring", Boolean(game.level.dark)); else tune.stop();
      for (const e of events) { if (e.kind === "fall") joke = jokes.fell(e.who ? game.person(e.who)?.name : undefined); else if (e.kind === "clear") joke = jokes.done(); }
      const line = game.level.mode === "together" ? null : jokes.hear(events, dt, game.actors.filter(a => a.state !== "inside" && a.state !== "gone").map(a => a.id)); if (line) { stage.say(line.who, line.text); hearTalk(); }
      stage.paint(game, dt, events);
      if (game.cleared.size !== done) { done = game.cleared.size; try { localStorage.setItem(DONE, JSON.stringify([...game.cleared])); } catch { /* storage is blocked */ } }
      const over = finish.once(CLAY_CREW, game); if (over) onFinish(over);
      const rest = game.phase === "lobby" || game.phase === "over"; if (rest !== resting) onRest(resting = rest);
      tell(ts);
      const next: Hud = { phase: game.phase, index: game.index, left: Math.max(0, Math.ceil(game.timer)), time: game.phase === "done" || game.phase === "play" ? Math.floor(game.time) : 0, best: game.best.get(game.index) ?? null, awards: game.awards, cleared: [...game.cleared], people: game.here.map(({ id, name, color }) => ({ id, name, color })), streak: game.streak, away: game.people.filter(p => p.away).map(p => p.name), joke }, text = JSON.stringify(next);
      if (text !== seen) { seen = text; setHud(next); }
    };
    raf = requestAnimationFrame(frame);

    const joined = ({ player }: { player: Player }) => { if (game.people.length >= CREW.seats) game.remove(KEYBOARD); game.add(player); };
    const left = ({ playerId }: { playerId: string }) => { sent.delete(playerId); game.remove(playerId); };
    const gone = ({ playerId }: { playerId: string }) => game.away(playerId, true), back = ({ playerId }: { playerId: string }) => game.away(playerId, false);
    const input = ({ playerId, x, jump, grab }: { playerId: string; x: number; jump: boolean; grab: boolean }) => { if (!paused.current && playerId !== KEYBOARD) game.input(playerId, x, jump, grab); };
    const act = ({ playerId, action, room }: { playerId: string; action: string; room?: number }) => {
      if (paused.current || playerId === KEYBOARD) return; if (lead.current && lead.current !== playerId) return; // whoever has the main remote chooses
      if (action === "room" && room !== undefined && (game.phase === "lobby" || game.phase === "over")) { if (game.phase === "over") game.next(); game.start(room); }
      else if (action === "next") game.next(); else if (action === "again") game.again(); else if (action === "rooms" && game.phase !== "over") game.lobby();
    };
    const key = (e: KeyboardEvent) => {
      if (paused.current || e.ctrlKey || e.metaKey || e.altKey) return; const what = KEYS[e.key], down = e.type === "keydown";
      if (e.key === "Enter") { if (!down || e.repeat) return; if (game.phase === "lobby") game.start(game.index); else game.next(); return; }
      if (!what) return; e.preventDefault(); if (e.repeat) return;
      if (game.phase === "lobby" && down && (what === "left" || what === "right")) { game.index = (game.index + (what === "left" ? LEVELS.length - 1 : 1)) % LEVELS.length; return; }
      // One phone is too few: whoever sits at the keyboard is the second astronaut.
      if (!game.person(KEYBOARD)) { if (!down || game.here.length > 1) return; game.add({ id: KEYBOARD, name: "Keyboard", color: "#F1F5F9" }); }
      if (down) held.add(what); else held.delete(what);
      game.input(KEYBOARD, Number(held.has("right")) - Number(held.has("left")), held.has("jump"), held.has("grab"));
    };
    sock.on("player_joined", joined); sock.on("player_left", left); sock.on("player_away", gone); sock.on("player_back", back); sock.on("player_crew_input", input); sock.on("player_crew_action", act);
    window.addEventListener("keydown", key); window.addEventListener("keyup", key);
    return () => {
      cancelAnimationFrame(raf); sizes.disconnect(); window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); stage.close();
      sock.off("player_joined", joined); sock.off("player_left", left); sock.off("player_away", gone); sock.off("player_back", back); sock.off("player_crew_input", input); sock.off("player_crew_action", act);
    };
  }, [players, away, paused, lead, onRest, onFinish]);

  const room = hud ? LEVELS[hud.index] : null, few = hud !== null && hud.people.length < 2;
  return <div ref={box} className={s.tv}>
    <canvas ref={canvas} aria-label="The room you are in" />
    <button className={s.code} onClick={e => { e.currentTarget.blur(); onMenu(); }} aria-label={`Room ${roomCode}. Open the menu`}><b>{roomCode}</b></button>
    {broken && <div className={s.card}><h2>This screen can&apos;t draw 3D</h2><p>Open Nexus Play in another browser to play Clay Crew.</p></div>}
    {hud && room && (hud.phase === "play" || hud.phase === "reset") && <div className={s.top}><b>{hud.index + 1}</b><span>{room.title}</span><i>{clock(hud.time)}</i></div>}
    {hud && room && hud.phase === "play" && hud.time < 9 && <p className={s.hint}>{room.hint}</p>}
    {hud && room && hud.phase === "ready" && <div className={s.ready}><small>Room {hud.index + 1}</small><h2>{room.title}</h2><p>{room.hint}</p><strong>{hud.left}</strong></div>}
    {hud?.phase === "reset" && <p className={s.fell}>{hud.joke || "Back to the flag!"}</p>}
    {hud && hud.phase === "done" && <div className={s.card}>
      <h2>{hud.joke || "Everybody is through!"}</h2><p>{clock(hud.time)}{hud.best !== null && hud.time <= hud.best && hud.time > 0 ? ", your best time" : hud.best !== null ? `, best ${clock(hud.best)}` : ""}</p><Awards list={hud.awards} />
      <small>{hud.streak >= CREW.chapter || hud.index === LEVELS.length - 1 ? "Well done" : `Next: ${LEVELS[hud.index + 1].title}`} in {hud.left}</small>
    </div>}
    {hud && hud.phase === "over" && <div className={s.card}><h2>{hud.cleared.length === LEVELS.length ? "You escaped the station!" : `${hud.streak} ${hud.streak === 1 ? "room" : "rooms"} done together!`}</h2><Awards list={hud.awards} /><small>Tap Go on on the phone with the main remote.</small></div>}
    {hud && hud.phase === "lobby" && <div className={s.lobby}>
      <h1>Clay Crew</h1><p>{few ? "You need at least two astronauts. Scan the code!" : "Choose a room on the phone. Everybody has to get through."}</p>
      <h3><b>{hud.index + 1}</b><span>{LEVELS[hud.index].title}<small>{LEVELS[hud.index].hint}</small></span></h3>
      <ol>{LEVELS.map((l, i) => <li key={l.title} aria-label={l.title} data-now={i === hud.index} data-done={hud.cleared.includes(i)}>{i + 1}{hud.cleared.includes(i) && <svg viewBox="0 0 24 24" aria-label="done"><path d="M4 13l5 5L20 6" /></svg>}</li>)}</ol>
      <ul>{hud.people.map(p => <li key={p.id}><i style={{ background: p.color }} /><bdi>{p.name}</bdi></li>)}</ul>
    </div>}
  </div>;
}
const Awards = ({ list }: { list: Award[] }) => list.length ? <ul className={s.awards}>{list.map(a => <li key={a.id}><i style={{ background: a.color }} /><span><bdi>{a.name}</bdi> {a.text}</span></li>)}</ul> : null;
