"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { getSocket } from "@/lib/socket";
import type { Player } from "@/types/socket";
import { BlocksEngine, BLOCKS, KEYBOARD } from "@/lib/blocks/engine";
import { dirOf, KEYS } from "@/lib/blocks/input";
import { renderBlocks } from "@/lib/blocks/render";
import { sound } from "@/lib/sound/console";
import { Finish, type Side } from "@/lib/evening";
import { BLOCKS_SNAKE } from "@/lib/places";
import { Swatch } from "./swatch";
import s from "./blocks.module.css";

/** The best score of somebody playing alone, this evening: it outlives a restart and a return to the menu. */
let best = 0;
export const forgetBest = () => { best = 0; };

function snapshot(g: BlocksEngine) {
  return {
    phase: g.phase, solo: g.solo, round: g.round, best: g.best, newBest: g.newBest,
    count: g.phase === "ready" ? Math.ceil(g.timer / 1000) : 0,
    left: g.phase === "playing" && !g.solo ? Math.max(0, Math.ceil((BLOCKS.roundMs - g.timer) / 1000)) : null,
    keyboard: Boolean(g.seat(KEYBOARD)), score: g.snakes[0]?.eaten ?? 0, winners: g.winners, champions: g.champions,
    players: g.seats.map(p => {
      const snake = g.snake(p.id);
      return { id: p.id, name: p.name, color: p.color, away: p.away, wins: p.wins, length: snake?.body.length ?? 0, state: !snake ? "next" as const : snake.alive ? "in" as const : "out" as const };
    }),
  };
}
type Snapshot = ReturnType<typeof snapshot>;
const names = (hud: Snapshot, ids: string[]) => ids.map(id => hud.players.find(p => p.id === id)?.name ?? "").join(" and ");

/** Runs the whole game on the TV. The board is a canvas, drawn again only when something on it changes. */
export function BlocksHost({ players, away, paused, onRest, onFinish }: {
  players: RefObject<Map<string, Player>>; away: RefObject<Set<string>>; paused: RefObject<boolean>;
  onRest: (resting: boolean) => void; onFinish: (places: Side[]) => void;
}) {
  const stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState<Snapshot | null>(null);

  useEffect(() => {
    const box = stage.current, board = canvas.current, ctx = board?.getContext("2d"); if (!box || !board || !ctx) return;
    const game = new BlocksEngine(Math.random, best), finish = new Finish(), sock = getSocket();
    for (const p of players.current.values()) game.addPlayer(p);
    if (away.current.size) { for (const id of away.current) game.setAway(id, true); game.startMatch(); }
    game.sfx = ["tick"];
    let raf = 0, last = 0, seen = -1, cell = 0, text = 0, told = 0, resting: boolean | null = null;
    const sent = new Map<string, string>();

    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2), unit = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
      cell = Math.max(4, Math.floor(Math.min(box.clientWidth * dpr / game.cols, box.clientHeight * dpr / game.rows)));
      board.width = cell * game.cols; board.height = cell * game.rows;
      board.style.width = `${board.width / dpr}px`; board.style.height = `${board.height / dpr}px`;
      text = Math.ceil(50 * unit * dpr); seen = -1;
    };
    const sizes = new ResizeObserver(fit); sizes.observe(box); fit();
    // The names are drawn in the console's font; draw once more when it has arrived.
    void document.fonts.ready.then(() => { seen = -1; });

    const tell = (ts: number) => {
      // Said again now and then, for a phone that has just come back.
      const all = ts - told > 1000; if (all) told = ts;
      for (const id of players.current.keys()) {
        if (away.current.has(id)) { sent.delete(id); continue; }
        const status = game.status(id), line = JSON.stringify(status);
        if (all || sent.get(id) !== line) { sent.set(id, line); sock.emit("blocks_status", status); }
      }
    };
    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      if (paused.current) { last = 0; return; }
      game.advance(last ? ts - last : 0); last = ts;
      for (const name of game.sfx.splice(0)) sound.play(name);
      best = game.best;
      const over = finish.once(BLOCKS_SNAKE, game); if (over) onFinish(over);
      const rest = game.phase === "matchover" || game.phase === "waiting"; if (rest !== resting) onRest(resting = rest);
      tell(ts);
      if (game.version !== seen) { seen = game.version; renderBlocks(ctx, game, cell, text); setHud(snapshot(game)); }
    };
    raf = requestAnimationFrame(frame);

    const joined = ({ player }: { player: Player }) => game.addPlayer(player);
    const left = ({ playerId }: { playerId: string }) => { sent.delete(playerId); game.removePlayer(playerId); };
    const gone = ({ playerId }: { playerId: string }) => game.setAway(playerId, true), back = ({ playerId }: { playerId: string }) => game.setAway(playerId, false);
    // Phone input is untrusted: four directions, from somebody with a snake.
    const steer = ({ playerId, angle }: { playerId: string; angle: number | null }) => { const dir = dirOf(angle); if (dir && !paused.current && playerId !== KEYBOARD) game.steer(playerId, dir); };
    const again = () => { if (!paused.current) game.again(); };
    const key = (e: KeyboardEvent) => {
      if (paused.current || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Enter") { if (!e.repeat) game.again(); return; }
      const dir = KEYS[e.key]; if (!dir || players.current.size) return;
      e.preventDefault();
      if (!game.seat(KEYBOARD)) game.addPlayer({ id: KEYBOARD, name: "Keyboard", color: "#FFE14D" });
      game.steer(KEYBOARD, dir);
    };
    sock.on("player_joined", joined); sock.on("player_left", left); sock.on("player_away", gone); sock.on("player_back", back); sock.on("player_steer", steer); sock.on("player_respawn_request", again);
    window.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(raf); sizes.disconnect(); window.removeEventListener("keydown", key);
      sock.off("player_joined", joined); sock.off("player_left", left); sock.off("player_away", gone); sock.off("player_back", back); sock.off("player_steer", steer); sock.off("player_respawn_request", again);
    };
  }, [players, away, paused, onRest, onFinish]);

  const listed = hud && !hud.solo ? [...hud.players].sort((a, b) => b.wins - a.wins) : hud?.players ?? [];
  return (
    <div className={s.tv}>
      <div className={s.side}>
        <h1>Snake</h1>
        {hud && hud.phase !== "waiting" && <>
          <p>{hud.solo ? `Best tonight: ${Math.max(hud.best, hud.score)}` : `Round ${hud.round}, first to ${BLOCKS.wins}`}</p>
          <strong className={hud.left !== null && hud.left <= 10 ? s.late : ""}>
            {hud.count ? `Go in ${hud.count}` : hud.solo ? `Score ${hud.score}` : hud.left !== null ? `${Math.floor(hud.left / 60)}:${String(hud.left % 60).padStart(2, "0")}` : ""}
          </strong>
          <ul>{listed.map(p => (
            <li key={p.id} className={p.state === "in" && !p.away ? "" : s.dim}>
              <Swatch color={p.color} className={s.swatch} />
              <span>{p.name}</span>
              <small>{p.away ? "lost" : p.state === "out" && (hud.phase === "playing" || hud.phase === "roundover") ? "out" : p.state === "next" ? "next" : ""}</small>
              {!hud.solo && <b aria-label={`${p.wins} rounds won`}>{p.wins}</b>}
            </li>))}
          </ul>
        </>}
      </div>
      <div ref={stage} className={s.stage}>
        <div className={s.frame}>
          <canvas ref={canvas} aria-label="The board" />
          {hud?.phase === "waiting" && <div className={s.card}><h2>Swipe on your phone to steer</h2><p>Nobody with a phone? Press an arrow key on the TV.</p></div>}
          {hud?.phase === "roundover" && <div className={s.card}>
            <h2>{hud.winners.length === 0 ? "Nobody wins this round" : hud.winners.length === 1 ? `${names(hud, hud.winners)} wins the round` : `${names(hud, hud.winners)} share the round`}</h2>
            <p>Next round soon.</p>
          </div>}
          {hud?.phase === "matchover" && <div className={s.card}>
            {hud.solo ? <>
              <h2>{hud.newBest ? "New best!" : "Crashed!"}</h2>
              <p>Score {hud.score}. Best tonight {hud.best}.</p>
            </> : <>
              <h2>{hud.champions.length === 0 ? "A draw!" : hud.champions.length === 1 ? `${names(hud, hud.champions)} wins!` : `${names(hud, hud.champions)} share first place`}</h2>
              <p>{listed.slice(0, 8).map(p => `${p.name} ${p.wins}`).join("   ")}</p>
            </>}
            <p>{hud.keyboard ? "Press Enter to play again." : "Tap Play again on your phone."}</p>
          </div>}
        </div>
      </div>
    </div>
  );
}
