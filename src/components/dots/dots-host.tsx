"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { getSocket } from "@/lib/socket";
import { Finish, type Side } from "@/lib/evening";
import { DOT_WORLD } from "@/lib/places";
import type { DotsInput, Player } from "@/types/socket";
import { DotsAudio } from "@/lib/dots/audio";
import { BOUNTY, CHARGE_HITS, DotsEngine, FLANK } from "@/lib/dots/engine";
import { TEXT } from "@/lib/dots/figures";
import { DotsRenderer, type Layout } from "@/lib/dots/render";
import { World } from "@/lib/dots/world";
import s from "./dots.module.css";

type Snapshot = ReturnType<DotsEngine["snapshot"]>;
const color = (c: string) => ({ "--c": c } as CSSProperties);
const time = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
const Crown = () => <svg viewBox="0 0 20 16" className={s.crown} aria-hidden="true"><path d="M1 15V3l5 5 4-7 4 7 5-5v12z" /></svg>;
/** The small pictures beside the rules: a flag with its army, a land filling up, an army caught from behind, a capital's star, a box that fell, half an army marching off, a fort's sign, the crown,
 * an army that charges, a shield wall, a line of new soldiers that is cut, a land that is cut off. */
const HOW = [
  <svg key="a" viewBox="0 0 48 48"><path d="M22 34V8l16 6-16 6" fill="#f2542d" stroke="#0d0e12" strokeWidth="2.5" strokeLinejoin="round" />{[[12, 36], [20, 40], [30, 40], [38, 36], [16, 30], [34, 30], [25, 33]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="3.6" fill="#f2542d" stroke="#0d0e12" strokeWidth="1.6" />)}</svg>,
  <svg key="b" viewBox="0 0 48 48"><path d="M8 16l14-8 16 6 4 14-10 12-18-2-8-12z" fill="#3a3d42" stroke="#f4eedd" strokeWidth="2" strokeLinejoin="round" /><circle cx="24" cy="25" r="9" fill="none" stroke="#0d0e12" strokeWidth="6" /><path d="M24 16a9 9 0 1 1-9 9" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" /></svg>,
  <svg key="c" viewBox="0 0 48 48">{[[30, 16], [38, 16], [30, 24], [38, 24], [30, 32], [38, 32]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="3.4" fill="#3b9dff" stroke="#0d0e12" strokeWidth="1.6" />)}<path d="M40 9l5 15-5 15" fill="none" stroke="#9cc9ff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />{[[8, 19], [8, 29], [15, 24]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="3.4" fill="#f2542d" stroke="#0d0e12" strokeWidth="1.6" />)}<path d="M18 24h7m-3-4l4 4-4 4" fill="none" stroke="#f4eedd" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  <svg key="d" viewBox="0 0 48 48"><path d="M7 15l15-8 17 6 4 15-11 13-19-2-7-13z" fill="#3a3d42" stroke="#f4eedd" strokeWidth="2" strokeLinejoin="round" /><path d="M24 12l3.5 8.2 8.9.8-6.8 5.8 2.1 8.7L24 30.9l-7.7 4.6 2.1-8.7-6.8-5.8 8.9-.8z" fill="#ffe14d" stroke="#0d0e12" strokeWidth="2" strokeLinejoin="round" /></svg>,
  <svg key="e" viewBox="0 0 48 48"><circle cx="24" cy="26" r="17" fill="none" stroke="#f4eedd" strokeWidth="2" strokeDasharray="4 5" /><path d="M14 16h20v20H14zM14 26h20M24 16v20" fill="#fff" stroke="#0d0e12" strokeWidth="2.5" strokeLinejoin="round" /></svg>,
  <svg key="f" viewBox="0 0 48 48">{[[8, 18], [8, 30], [16, 24]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="3.6" fill="#f2542d" stroke="#0d0e12" strokeWidth="1.6" />)}{[[32, 18], [32, 30], [40, 24]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="3.6" fill="#f2542d" stroke="#0d0e12" strokeWidth="1.6" />)}<path d="M20 24h8" stroke="#f4eedd" strokeWidth="2.5" strokeDasharray="2 4" strokeLinecap="round" /></svg>,
  <svg key="g" viewBox="0 0 48 48"><circle cx="24" cy="24" r="19" fill="#f4eedd" stroke="#0d0e12" strokeWidth="2.5" /><path d="M14 36V21h-2v-9h6v5h3v-5h6v5h3v-5h6v9h-2v15h-7v-8h-6v8z" fill="#0d0e12" /></svg>,
  <svg key="h" viewBox="0 0 48 48"><path d="M6 38V12l11 11 7-15 7 15 11-11v26z" fill="#ffd23a" stroke="#0d0e12" strokeWidth="2.5" strokeLinejoin="round" /></svg>,
  <svg key="i" viewBox="0 0 48 48"><path d="M2 14h9M2 24h6M2 34h9" stroke="#f4eedd" strokeWidth="2.5" strokeLinecap="round" />{[[16, 16], [16, 24], [16, 32], [24, 20], [24, 28]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="3.4" fill="#f2542d" stroke="#0d0e12" strokeWidth="1.6" />)}<path d="M30 12l8 12-8 12M38 12l8 12-8 12" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  <svg key="j" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20" fill="none" stroke="#9cc9ff" strokeWidth="3" />{[[24, 24], [24, 12], [34.4, 18], [34.4, 30], [24, 36], [13.6, 30], [13.6, 18]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="3.6" fill="#3b9dff" stroke="#0d0e12" strokeWidth="1.6" />)}</svg>,
  <svg key="k" viewBox="0 0 48 48">{[[5, 24], [13, 24], [35, 24], [43, 24]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.8" fill="#3b9dff" stroke="#0d0e12" strokeWidth="1.4" />)}{[[20, 16], [28, 16], [20, 24], [28, 24], [20, 32], [28, 32]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="3.4" fill="#f2542d" stroke="#0d0e12" strokeWidth="1.6" />)}</svg>,
  <svg key="l" viewBox="0 0 48 48"><path d="M7 15l15-8 17 6 4 15-11 13-19-2-7-13z" fill="#3a3d42" stroke="#f4eedd" strokeWidth="2" strokeLinejoin="round" /><path d="M14 13L8 26M24 9L13 36M34 12L22 40M41 21L33 39" stroke="#0d0e12" strokeWidth="3" strokeLinecap="round" /></svg>,
];

/** Runs Dot World on the TV: the map with everybody's army on it. The phones only send a stick and a button. */
export function DotsHost({ roomCode, players, paused, away, zoom, isLead, onRest, onFinish }: {
  roomCode: string; players: RefObject<Map<string, Player>>; paused: RefObject<boolean>; away: RefObject<Set<string>>; zoom: number;
  /** Whether this player sets up the game: the main remote, if it is one of `seated`. */
  isLead: (id: string, seated: string[]) => boolean; onRest: (resting: boolean) => void; onFinish: (places: Side[] | null) => void;
}) {
  const stage = useRef<HTMLDivElement>(null), side = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null), speed = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const box = stage.current; if (!box) return;
    const world = new World(0), game = new DotsEngine(world), audio = new DotsAudio(), finish = new Finish(), sock = getSocket(), canvas = document.createElement("canvas");
    for (const p of players.current.values()) game.addPlayer(p);
    box.append(canvas);
    let view: DotsRenderer | null = null, raf = 0, last = 0, acc = 0, hudAt = 0;
    try { view = new DotsRenderer(canvas, world); } catch (e) { queueMicrotask(() => setError(e instanceof Error ? e.message : String(e))); }
    if (process.env.NODE_ENV !== "production") Object.assign(window, { dotsGame: game, dotsView: view });

    // With &fps=1 in the address the TV shows how long a picture takes, for checking on a slow laptop.
    const meter = new URLSearchParams(window.location.search).has("fps") ? { frames: 0, work: 0, since: 0 } : null;
    let size = { w: 1, h: 1 }, layout: Layout = { x: 0, y: 0, w: 1, h: 1 }, em = 14;
    const measure = () => {
      // In a match the map has the whole screen under the bar; before and after, the panel on the right has its part.
      const all = box.getBoundingClientRect(), right = side.current?.getBoundingClientRect(), top = bar.current?.getBoundingClientRect().height ?? 0, free = right && right.width > 0 ? right.left - all.left : all.width;
      size = { w: all.width, h: all.height }; em = parseFloat(getComputedStyle(box).fontSize) || 14;
      layout = { x: em, y: top + em, w: Math.max(50, free - em * 2), h: Math.max(50, all.height - top - em * 2) };
    };

    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      if (paused.current) { last = 0; acc = 0; audio.rest(); return; }
      // A slow TV draws fewer pictures, but the match keeps its pace: up to a quarter of a second is caught up per picture.
      const dt = last ? Math.min((ts - last) / 1000, 0.25) : 0; acc += dt; last = ts;
      while (acc >= 1 / 60) { game.step(1 / 60); acc -= 1 / 60; }
      for (const e of game.happened.splice(0)) { audio.play(e, game); view?.event(e, game); }
      audio.music(game, dt);
      if (ts - hudAt > 120) {
        hudAt = ts; measure(); setHud(game.snapshot()); onRest(game.phase === "lobby" || game.phase === "matchover"); onFinish(finish.once(DOT_WORLD, game));
        for (const id of players.current.keys()) if (!away.current.has(id)) sock.emit("dots_status", { ...game.status(id), playerId: id, lead: isLead(id, game.humans.map(h => h.id)) });
      }
      const before = performance.now();
      view?.render(game, ts / 1000, dt, size.w, size.h, layout, em);
      if (meter && view) { meter.frames++; meter.work += performance.now() - before; if (ts - meter.since > 1000) { if (speed.current) speed.current.textContent = `${((ts - meter.since) / Math.max(1, meter.frames)).toFixed(1)} ms a picture, ${(meter.work / Math.max(1, meter.frames)).toFixed(1)} ms of it drawing, ${view.drawn} soldiers`; meter.frames = 0; meter.work = 0; meter.since = ts; } }
    };
    raf = requestAnimationFrame(frame);

    const joined = ({ player }: { player: Player }) => { game.addPlayer(player); };
    const left = ({ playerId }: { playerId: string }) => game.removePlayer(playerId);
    const input = ({ playerId, action }: { playerId: string; action: DotsInput }) => {
      if (paused.current || (action.kind === "lobby" && !isLead(playerId, game.humans.map(h => h.id)))) return;
      game.input(playerId, action);
    };
    const key = (e: KeyboardEvent) => {
      if (paused.current || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase();
      if (k === "enter") { if ((game.phase === "lobby" || (game.phase === "matchover" && game.timer <= 0)) && game.humans.length) game.start(); }
      else if (k === "c") game.setCpus(game.cpus >= 7 ? 0 : game.cpus + 1);
      else if (k === "l") game.setLength(game.length + 1);
    };
    sock.on("player_joined", joined); sock.on("player_left", left); sock.on("player_dots_input", input); window.addEventListener("keydown", key);
    return () => { cancelAnimationFrame(raf); audio.rest(); sock.off("player_joined", joined); sock.off("player_left", left); sock.off("player_dots_input", input); window.removeEventListener("keydown", key); view?.dispose(); canvas.remove(); };
  }, [players, paused, away, isLead, onRest, onFinish]);

  const phase = hud?.phase ?? "lobby", war = phase === "playing" || phase === "countdown", win = hud?.winner, taken = hud?.nations.reduce((k, n) => k + n.lands, 0) ?? 0;
  return (
    <div className={s.tv} style={{ "--s": `${14 * zoom}px` } as CSSProperties}>
      <div ref={stage} className={s.stage} />
      {/* Who leads, always: every nation's lands in one bar, the most first. The mark shows how many win at once. */}
      <div ref={bar} className={s.race} style={war ? undefined : { display: "none" }}>
        {hud?.nations.map(n => <div key={n.id} style={{ ...color(n.color), flexGrow: Math.max(0.6, n.lands) }}><span>{n.king && <Crown />}<em>{n.name}</em></span><b>{n.lands}</b></div>)}
        {hud && <div className={s.rest} style={{ flexGrow: Math.max(0, hud.total - taken) }}><span>free</span></div>}
      </div>
      {war && hud && <>
        <div className={s.clockCard}><b className={`${s.clock} ${hud.clock <= 30 ? s.late : ""}`}>{time(hud.clock)}</b><span><b>{hud.need}</b> of {hud.total} lands win</span><em>Join <b>{roomCode}</b></em></div>
        <div className={s.news}>{hud.news.map((k, i) => <p key={`${i}${k.text}`} style={color(k.color || TEXT)}><i />{k.text}</p>)}</div>
        {phase === "countdown" && <div className={s.count}><b key={hud.timer}>{hud.timer}</b><span>Find your flag</span></div>}
      </>}
      <div ref={side} className={s.side} style={war ? { display: "none" } : undefined}>
        <header><h1>Dot World</h1>{phase === "lobby" && <b className={s.goal}>Most lands wins</b>}</header>
        {phase === "lobby" && hud && <>
          <ul className={s.how}>
            <li>{HOW[0]}<span><b>Stick:</b> walk. <b>Stand in a land</b> to take it.</span></li>
            <li>{HOW[2]}<span>Armies fight one for one. <b>From behind</b> ×{FLANK}.</span></li>
            <li>{HOW[8]}<span><b>Charge:</b> a long straight run, then blows ×{CHARGE_HITS}.</span></li>
            <li>{HOW[9]}<span><b>Shield wall:</b> stand still. No behind, no charge.</span></li>
            <li>{HOW[11]}<span>Lands <b>cut off</b> from your capital send nothing.</span></li>
            <li>{HOW[10]}<span>Block an enemy&apos;s <b>line</b> of new soldiers.</span></li>
            <li>{HOW[3]}<span>Take a <b>capital</b>: half of their lands are yours.</span></li>
            <li>{HOW[6]}<span><b>Fort:</b> guards ×2. <b>Farm:</b> soldiers ×2. <b>Port:</b> sail fast.</span></li>
            <li>{HOW[7]}<span>Beat the <b>crown</b>: +{BOUNTY}. Grab what <b>falls</b>.</span></li>
            <li>{HOW[5]}<span><b>Tap:</b> leave guards. <b>Hold:</b> send half ahead.</span></li>
          </ul>
          <div className={s.set}><span>Map<b>{hud.map}</b></span><span>Computers<b>{hud.cpus}</b></span><span>Match<b>{hud.minutes} min</b></span></div>
          <p className={s.hint}>Everybody taps Ready on their phone.</p>
          <div className={`${s.people} ${s.beside}`}>{hud.humans.length ? hud.humans.map(h => <span key={h.id} style={color(h.color)}><i />{h.name}<b>{h.ready ? "Ready" : ""}</b></span>) : <p>Scan the code to join.</p>}</div>
        </>}
        {phase === "matchover" && hud && win && <>
          <div className={s.winner} style={color(win.color)}><i /><h2>{win.name} wins</h2><p>{hud.how}</p></div>
          <p className={s.hint}>Tap Play again on a phone for the next match.</p>
          <div className={`${s.ranks} ${s.beside}`}>{hud.nations.map(n => <div key={n.id} style={color(n.color)}><i /><span>{n.name}</span><b>{n.lands}</b><em><u style={{ width: `${Math.min(100, n.lands / hud.need * 100)}%` }} /></em></div>)}</div>
        </>}
      </div>
      <div ref={speed} className={s.speed} />
      {error && <div className={s.oops}>{error}</div>}
    </div>
  );
}
