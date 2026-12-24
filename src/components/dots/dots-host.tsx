"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { getSocket } from "@/lib/socket";
import { Finish, type Side } from "@/lib/evening";
import { DOT_WORLD } from "@/lib/places";
import type { DotsInput, Player } from "@/types/socket";
import { DotsAudio } from "@/lib/dots/audio";
import { DotsEngine } from "@/lib/dots/engine";
import { FIGURES } from "@/lib/dots/figures";
import { DotsRenderer, type Layout } from "@/lib/dots/render";
import { World } from "@/lib/dots/world";
import { Figure } from "./figure";
import s from "./dots.module.css";

type Snapshot = ReturnType<DotsEngine["snapshot"]>;
const color = (c: string) => ({ "--c": c } as CSSProperties);
const time = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;

/** Runs Dot World on the TV: the Earth in front, everybody's orders come from the phones. */
export function DotsHost({ roomCode, players, paused, away, zoom, isLead, onRest, onFinish }: {
  roomCode: string; players: RefObject<Map<string, Player>>; paused: RefObject<boolean>; away: RefObject<Set<string>>; zoom: number;
  /** Whether this player sets up the game: the main remote, if it is one of `seated`. */
  isLead: (id: string, seated: string[]) => boolean; onRest: (resting: boolean) => void; onFinish: (places: Side[] | null) => void;
}) {
  const stage = useRef<HTMLDivElement>(null), side = useRef<HTMLDivElement>(null), map = useRef<HTMLDivElement>(null), names = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const box = stage.current; if (!box) return;
    const world = new World(), game = new DotsEngine(world), audio = new DotsAudio(), finish = new Finish(), sock = getSocket(), canvas = document.createElement("canvas");
    for (const p of players.current.values()) game.addPlayer(p);
    box.append(canvas);
    let view: DotsRenderer | null = null, raf = 0, last = 0, acc = 0, hudAt = 0, mapAt = 0, homesAt = 0, homes: number[] = [];
    try { view = new DotsRenderer(canvas, world); } catch (e) { queueMicrotask(() => setError(e instanceof Error ? e.message : String(e))); }
    if (process.env.NODE_ENV !== "production") Object.assign(window, { dotsGame: game, dotsView: view });

    let layout: Layout = { x: 0, y: 0, r: 1, map: null };
    const measure = () => {
      const all = box.getBoundingClientRect(), right = side.current?.getBoundingClientRect(), m = map.current?.getBoundingClientRect(), free = right ? right.left - all.left : all.width;
      layout = { x: free / 2, y: all.height / 2, r: Math.max(40, Math.min(all.height * 0.46, free * 0.47)), map: m && m.width > 0 ? { x: m.left - all.left, y: m.top - all.top, w: m.width, h: m.height } : null };
    };
    /** Names over the lands, straight to the page: they move every frame. */
    const label = (ts: number) => {
      const box = names.current; if (!box) return;
      if (ts - homesAt > 700) { homesAt = ts; homes = game.nations.map(n => n.gone ? -1 : game.phase === "pick" ? n.start : game.home(n)); }
      while (box.children.length < 8) box.append(document.createElement("span"));
      for (let i = 0; i < 8; i++) {
        const el = box.children[i] as HTMLElement, n = game.nations[i], at = n && homes[i] >= 0 && (game.phase === "pick" || n.land > 25) ? view!.spot(world.vec(world.land[homes[i]]), layout) : null;
        el.style.display = at ? "" : "none"; if (!at) continue;
        const text = game.phase === "pick" ? n.name : `${n.name} ${Math.floor(n.troops)}`; if (el.textContent !== text) el.textContent = text;
        el.style.setProperty("--c", n.color); el.style.opacity = String(Math.min(1, (at.d - 0.25) * 5)); el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, ${game.phase === "pick" ? "30%" : n.land < 120 ? "90%" : "-50%"})`;
      }
    };

    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      if (paused.current) { last = 0; acc = 0; return; }
      const dt = last ? Math.min((ts - last) / 1000, 0.1) : 0; acc += dt; last = ts;
      while (acc >= 1 / 60) { game.step(1 / 60); acc -= 1 / 60; }
      for (const e of game.happened.splice(0)) { audio.play(e); view?.event(e); }
      if (ts - hudAt > 150) {
        hudAt = ts; measure(); setHud(game.snapshot()); onRest(game.phase === "lobby" || game.phase === "matchover"); onFinish(finish.once(DOT_WORLD, game));
        // The map itself changes slowly for a hand on a phone, so it goes out half as often.
        const withMap = ts - mapAt > 290; if (withMap) mapAt = ts;
        for (const id of players.current.keys()) if (!away.current.has(id)) sock.emit("dots_status", { ...game.status(id, withMap), lead: isLead(id, game.humans.map(h => h.id)) });
      }
      if (view) { view.render(game, ts / 1000, dt, layout); label(ts); }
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
      if (k === "enter") { if (game.phase === "lobby" && game.humans.length) game.startPick(); else if (game.phase === "matchover" && game.timer <= 0) game.toLobby(); }
      else if (k === "c") game.setCpus(game.cpus >= 7 ? 0 : game.cpus + 1);
      else if (k === "l") game.setLength(game.length + 1);
    };
    sock.on("player_joined", joined); sock.on("player_left", left); sock.on("player_dots_input", input); window.addEventListener("keydown", key);
    return () => { cancelAnimationFrame(raf); sock.off("player_joined", joined); sock.off("player_left", left); sock.off("player_dots_input", input); window.removeEventListener("keydown", key); view?.dispose(); canvas.remove(); };
  }, [players, paused, away, isLead, onRest, onFinish]);

  const phase = hud?.phase ?? "lobby", win = hud?.winner;
  return (
    <div className={s.tv} style={{ "--s": `${14 * zoom}px` } as CSSProperties}>
      <div ref={stage} className={s.stage} />
      <div ref={names} className={s.names} />
      <div ref={side} className={s.side}>
        <header><h1>Dot World</h1>{phase !== "lobby" && <span className={s.join}>Join<b>{roomCode}</b></span>}</header>
        {phase === "lobby" && hud && <>
          <p className={s.lead}>Rule the Earth, dot by dot.</p>
          <ul className={s.how}>
            <li><Figure dots={FIGURES.soldier[0]} color="#f2542d" /><span><b>Soldiers</b> take the land next to yours, or sail across the sea.</span></li>
            <li><Figure dots={FIGURES.base} color="#f2542d" /><span><b>Bases</b> on your border hold enemies back and fire rockets.</span></li>
            <li><Figure dots={FIGURES.mine} color="#f2542d" /><span><b>Mines</b> earn gold. On a gold spot they earn three times as much.</span></li>
            <li><Figure dots={FIGURES.city} color="#f2542d" /><span><b>Cities</b> give you room for more soldiers.</span></li>
          </ul>
          <div className={s.set}><span>Computer players<b>{hud.cpus}</b></span><span>Match<b>{hud.minutes} min</b></span></div>
          <p className={s.hint}>Everybody taps Ready on their phone.</p>
          <div className={`${s.people} ${s.beside}`}>{hud.humans.length ? hud.humans.map(h => <span key={h.id} style={color(h.color)}><i />{h.name}<b>{h.ready ? "Ready" : ""}</b></span>) : <p>Scan the code to join.</p>}</div>
        </>}
        {phase === "pick" && hud && <>
          <div className={s.clock}>{hud.timer}</div>
          <p className={s.lead}>Choose where you start: turn the Earth on your phone and tap a place.</p>
          <div className={s.people}>{hud.nations.map(n => <span key={n.id} style={color(n.color)}><i />{n.name}<b>{n.ready ? "Ready" : n.place}</b></span>)}</div>
        </>}
        {phase === "playing" && hud && <>
          <div className={`${s.clock} ${hud.clock <= 30 ? s.late : ""}`}>{time(hud.clock)}</div>
          <div className={s.ranks}>{hud.nations.map(n => <div key={n.id} className={n.gone ? s.gone : ""} style={color(n.color)}><i /><span>{n.name}</span><b>{n.gone ? "Beaten" : `${n.share}%`}</b><em><u style={{ width: `${Math.min(100, n.share / 60 * 100)}%` }} /></em></div>)}</div>
          <p className={s.hint}>60% of all land wins at once.</p>
        </>}
        {phase === "matchover" && hud && win && <>
          <div className={s.winner} style={color(win.color)}><Figure dots={FIGURES.soldier[0]} color={win.color} /><h2>{win.name} wins</h2><p>{hud.how}</p></div>
          <p className={s.hint}>Tap Play again on a phone for the next match.</p>
          <div className={`${s.ranks} ${s.beside}`}>{hud.nations.map(n => <div key={n.id} className={n.gone ? s.gone : ""} style={color(n.color)}><i /><span>{n.name}</span><b>{n.gone ? "Beaten" : `${n.share}%`}</b><em><u style={{ width: `${Math.min(100, n.share / 60 * 100)}%` }} /></em></div>)}</div>
        </>}
        <div ref={map} className={s.map} style={phase === "lobby" || phase === "matchover" ? { display: "none" } : undefined} />
      </div>
      {error && <div className={s.oops}>{error}</div>}
    </div>
  );
}
