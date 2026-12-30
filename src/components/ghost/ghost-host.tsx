"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { getSocket } from "@/lib/socket";
import type { GhostAction, Player } from "@/types/socket";
import { GhostEngine, type House } from "@/lib/ghost/engine";
import { GhostRenderer } from "@/lib/ghost/render";
import { GhostAudio } from "@/lib/ghost/audio";
import { sound } from "@/lib/sound/console";
import { Finish, type Side } from "@/lib/evening";
import { GHOST_HOUSE } from "@/lib/places";
import houseData from "@/lib/ghost/house.json";
import s from "./ghost.module.css";

const house = houseData as House;
type Snapshot = ReturnType<GhostEngine["snapshot"]>;
const color = (c: string) => ({ "--c": c } as CSSProperties);
const time = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;

/** Runs the whole game on the TV. Only the picture everyone may see is drawn here; secrets go to single phones. */
export function GhostHost({ roomCode, players, away, paused, lead, zoom, onRest, onFinish }: {
  roomCode: string; players: RefObject<Map<string, Player>>; away: RefObject<Set<string>>; paused: RefObject<boolean>; lead: RefObject<string | null>; zoom: number;
  onRest: (resting: boolean) => void; onFinish: (places: Side[]) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const box = stage.current; if (!box) return;
    const game = new GhostEngine(house), audio = new GhostAudio(sound), finish = new Finish(), sock = getSocket(), canvas = document.createElement("canvas");
    for (const p of players.current.values()) game.addPlayer(p);
    for (const id of away.current) game.setAway(id, true);
    const isLead = (id: string) => id === (game.find(lead.current ?? "") ? lead.current : game.humans[0]?.id);
    let resting: boolean | null = null, held = false;
    box.append(canvas);
    let view: GhostRenderer | null = null, raf = 0, last = 0, acc = 0, hudAt = 0, ghostAt = 0;
    try { view = new GhostRenderer(canvas, house); } catch (e) { queueMicrotask(() => setError(e instanceof Error ? e.message : String(e))); }
    if (process.env.NODE_ENV !== "production") Object.assign(window, { ghostGame: game, ghostView: view });

    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      audio.wake(); if (held !== paused.current) audio.hush(held = paused.current);
      if (paused.current) { if (last) game.release(); last = 0; acc = 0; return; }
      acc += last ? Math.min((ts - last) / 1000, 0.1) : 0; last = ts;
      while (acc >= 1 / 60) { game.step(1 / 60); acc -= 1 / 60; }
      const over = finish.once(GHOST_HOUSE, game); if (over) onFinish(over);
      const rest = game.phase === "lobby" || game.phase === "matchover"; if (rest !== resting) onRest(resting = rest);
      for (const e of game.sfx.splice(0)) { audio.play(e, house.w); view?.event(e, game); }
      view?.render(game, ts / 1000);
      // The ghost steers by its phone, so that one is updated much more often.
      if (ts - ghostAt > 33) { ghostAt = ts; const g = game.ghost; if (g && !g.cpu && game.phase === "playing") sock.volatile.emit("ghost_status", game.status(g.id, isLead(g.id))); }
      if (ts - hudAt > 100) { hudAt = ts; setHud(game.snapshot()); if (view?.error) setError(view.error);
        // Everybody in the room, so whoever has no place in the house is told so too.
        for (const id of players.current.keys()) if (!away.current.has(id)) sock.emit("ghost_status", game.status(id, isLead(id))); }
    };
    raf = requestAnimationFrame(frame);

    const joined = ({ player }: { player: Player }) => { game.addPlayer(player); };
    const left = ({ playerId }: { playerId: string }) => game.removePlayer(playerId);
    const input = ({ playerId, action }: { playerId: string; action: GhostAction }) => { if (!paused.current) game.input(playerId, action, isLead(playerId)); };
    const gone = ({ playerId }: { playerId: string }) => game.setAway(playerId, true), back = ({ playerId }: { playerId: string }) => game.setAway(playerId, false);
    const key = (e: KeyboardEvent) => {
      if (paused.current || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase();
      if (k === "enter") { if (game.phase === "lobby") game.startMatch(); else if (game.phase === "matchover" && game.timer <= 0) game.toLobby(); }
      else if (k === "c") game.setCpus(game.cpus >= 4 ? 0 : game.cpus + 1);
      else if (k === "l") game.setShort(!game.short);
    };
    sock.on("player_joined", joined); sock.on("player_left", left); sock.on("player_ghost_input", input); sock.on("player_away", gone); sock.on("player_back", back);
    window.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(raf); sock.off("player_joined", joined); sock.off("player_left", left); sock.off("player_ghost_input", input); sock.off("player_away", gone); sock.off("player_back", back);
      window.removeEventListener("keydown", key); audio.close(); view?.dispose(); canvas.remove();
    };
  }, [players, away, paused, lead, onRest, onFinish]);

  const people = hud?.players.filter(p => p.role !== "ghost") ?? [], playing = hud?.phase === "playing";
  return (
    <div className={s.tv} style={{ "--s": `${14 * zoom}px` } as CSSProperties}>
      <div ref={stage} className={s.stage} />
      {hud && hud.phase !== "lobby" && hud.phase !== "matchover" && <>
        <div className={s.top}>
          <span className={s.pill}>Round {hud.round} of {hud.rounds}</span>
          {playing && <div className={s.mid}>
            <div className={s.power}><span>Ghost&apos;s strength</span><div className={s.bar}><i className={hud.lit ? s.burning : ""} style={{ width: `${hud.hp * 100}%` }} /></div></div>
            <span className={`${s.clock} ${hud.clock <= 15 ? s.late : ""}`}>{time(hud.clock)}</span>
            <span className={s.pill} style={{ color: hud.ghost?.color }}>{hud.ghost?.name} is the ghost</span>
          </div>}
          <span className={s.pill}>Join<b>{roomCode}</b></span>
        </div>
        <div className={s.chips}>{people.map(p => (
          <div key={p.id} className={`${s.chip} ${p.role === "spirit" || p.caught ? s.out : ""}`} style={color(p.color)}>
            <strong>{p.name}<span>{p.score}</span></strong>
            {p.role === "spirit" || p.caught ? <small>Spirit</small> : <><small>{p.lives === 1 && hud.players.length <= 4 ? "Battery, last chance" : "Battery"}</small><div className={s.bar}><i style={{ width: `${p.battery}%` }} /></div></>}
          </div>))}
        </div>
        {playing && <div className={s.feed}>{hud.feed.map((f, i) => <div key={`${f.text}${i}`} style={{ color: f.color }}>{f.text}</div>)}</div>}
      </>}
      {hud?.phase === "intro" && <div className={s.big}><h1 style={{ color: hud.ghost?.color }}>{hud.ghost?.name} is the ghost</h1><h2>Everyone else: find it with your flashlight. Starting in {hud.timer}</h2></div>}
      {hud?.phase === "roundover" && <div className={s.replay}>
        <h1>{hud.ending === "banished" ? "The ghost is gone!" : hud.ending === "caught" ? `${hud.ghost?.name} got everyone!` : "Sunrise! The hunters made it"}</h1>
        <p>The blue trail shows where {hud.ghost?.name} really was</p>
      </div>}
      {hud?.phase === "lobby" && <div className={s.panel}><div className={s.card}>
        <h1>Ghost House</h1><p>One of you is a ghost that nobody can see on the TV.</p>
        <div className={s.cols}>
          <div className={s.rules}>
            <div><b>Hunters:</b> move with your left thumb and shine your flashlight with your right. Light burns the ghost, but your battery runs out fast.</div>
            <div><b>The ghost:</b> only your own phone shows where you are. Sneak up behind people and grab them.</div>
            <div><b>Feel your phone:</b> it beats like a heart when the ghost is close.</div>
            <div><b>Caught?</b> You come back as a spirit that can shut doors and light up rooms.</div>
          </div>
          <div className={s.seats}>
            {hud.players.map(p => <div key={p.id} className={`${s.seat} ${p.ready ? s.on : ""}`} style={color(p.color)}>{p.name}<small>{p.ready ? "Ready" : "Not ready"}</small></div>)}
            {!hud.players.length && <div className={s.seat} style={color("#8fd3ff")}>Nobody yet<small>Join with {roomCode}</small></div>}
          </div>
        </div>
        <div className={s.opts}><span>Computer players: {hud.cpus}{hud.players.length + hud.cpus < 3 ? " (more are added so there are 3 in the house)" : ""}</span><span>{hud.short ? "Short game: 3 rounds at most" : "Everyone gets a turn as the ghost"}</span></div>
      </div></div>}
      {hud?.phase === "matchover" && <div className={s.panel}><div className={s.card}>
        <h1 style={{ color: hud.ranking[0]?.color }}>{hud.winner}!</h1>
        <div className={s.rank}>{hud.ranking.map((p, i) => <div key={`${p.name}${i}`} className={s.seat} style={color(p.color)}><span>{p.place}. {p.name}</span><span>{p.score}</span></div>)}</div>
        <div className={s.opts}><span>Tap Play again on your phone</span></div>
      </div></div>}
      {error && <div className={s.oops}>{error}</div>}
    </div>
  );
}
