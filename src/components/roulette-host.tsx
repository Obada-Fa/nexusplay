"use client";

import { useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";
import { sound } from "@/lib/sound/console";
import { Pace } from "@/lib/kart/pace";
import { TIMES } from "@/lib/roulette/constants";
import { RED } from "@/lib/roulette/engine";
import type { TvState } from "@/lib/roulette/types";
import type { Side } from "@/lib/evening";
import s from "./roulette-host.module.css";

type Bets = { color: string; chips: number; bets: { bet: string; amount: number }[] }[];
interface Stage {
  quality(width: number, height: number, effects: boolean): void; number(n: number): void; update(t: number, bets: boolean, time: number): void;
  /** True when it drew: a picture in which nothing moves is not drawn again. */
  render(): boolean; dispose(): void; table(players: Bets, gold: number[]): void;
}
/** 720p is enough for the 3D picture; the words above it stay sharp. A slow computer first loses the glow, then sharpness. */
const LOOKS: Record<string, [number, number, boolean]> = { "1": [1280, 720, true], "0.75": [1280, 720, false], "0.55": [960, 540, false] };
/** When the ball is heard, in seconds of the spin: the metal diamond, then every hop. */
const CLACKS = [5.6, 6.5, 7.2, 7.7, 8.07];
const kind = (n: number) => n === 0 ? s.green : RED.has(n) ? s.red : s.black;

/** SpinRoyale on the shared screen. The server runs the game (docs/ROULETTE.md); this shows what it says, and plans the ball so that it lies still in time. */
export function RouletteHost({ roomCode, onRest, onFinish, onAgain }: { roomCode: string; onRest: (resting: boolean) => void; onFinish: (places: Side[]) => void; onAgain: () => void }) {
  const holder = useRef<HTMLDivElement>(null), latest = useRef<{ state: TvState; at: number } | null>(null), clock = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<TvState | null>(null);

  useEffect(() => {
    const sock = getSocket(), given = new Set<string>(); let was = "", timer: ReturnType<typeof setTimeout> | undefined;
    const got = (next: { role: string }) => {
      if (next.role !== "tv") return;
      const st = next as TvState, now = `${st.gameId}:${st.round}:${st.phase}`;
      latest.current = { state: st, at: performance.now() }; setState(st); onRest(st.phase === "finished");
      if (was && was !== now) sound.play(({ bets: "go", closed: "tick", spin: "serve", result: st.players.some(p => p.won > 0) ? "win" : "back", finished: "win" } as const)[st.phase]);
      was = now;
      if (st.final?.report) { if (!given.has(st.gameId)) { given.add(st.gameId); onFinish(st.final.places); } sock.emit("roulette_scored", { gameId: st.gameId }); }
    };
    // Asked for once here and after every lost connection: the state may have been sent before this screen listened.
    const sync = () => { clearTimeout(timer); timer = setTimeout(() => sock.emit("roulette_sync", { roomCode }), 300); };
    sock.on("roulette_state", got); sock.on("room_created", sync); sock.emit("roulette_sync", { roomCode });
    return () => { clearTimeout(timer); sock.off("roulette_state", got); sock.off("room_created", sync); };
  }, [roomCode, onRest, onFinish]);

  useEffect(() => {
    const box = holder.current!; let stage: Stage | null = null, raf = 0, gone = false, last = 0, drawn: TvState | null = null, planned = "", heard = 99;
    const pace = new Pace(), look = () => stage?.quality(...LOOKS[String(pace.sharp)]);
    const canvas = (deep: boolean) => { const c = document.createElement("canvas"); c.dataset.flat = String(!deep); box.replaceChildren(c); return c; };
    const flat = async () => { const { createFlat } = await import("@/lib/roulette/stage/flat"); if (gone) return; stage?.dispose(); drawn = null; planned = ""; stage = createFlat(canvas(false)) as Stage; };
    const open = async () => {
      try {
        const { createStage } = await import("@/lib/roulette/stage/scene"); if (gone) return;
        const c = canvas(true); stage = createStage(c) as Stage; look();
        // The driver gave up: go on without 3D instead of a black screen.
        c.addEventListener("webglcontextlost", () => { if (!gone) void flat(); });
      } catch { if (!gone) await flat(); }
    };
    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame); const now = latest.current; if (!stage || !now) { last = 0; return; }
      if (last && pace.frame(ts - last)) look();
      const st = now.state, left = Math.max(0, st.paused ? st.msLeft : st.msLeft - (performance.now() - now.at)) / 1000, bets = st.phase === "bets";
      const t = bets ? Math.min(20, 14 + (st.msTotal / 1000 - left)) : st.phase === "closed" ? -left : st.phase === "spin" ? TIMES.spin / 1000 - left : st.phase === "result" ? (TIMES.spin + st.msTotal) / 1000 - left : 14;
      if (st !== drawn) {
        drawn = st; const key = `${st.gameId}:${st.round}`, paid = st.phase === "result" || st.phase === "finished";
        if (st.number !== null && planned !== key) { planned = key; stage.number(st.number); }
        stage.table(st.players.filter(p => !p.gone || p.bets.length).map(p => ({ color: p.color, chips: p.chips, bets: paid && !(p.won > 0) ? [] : st.phase === "finished" ? [] : p.bets })), st.phase === "finished" ? [] : st.gold);
      }
      if (st.phase === "spin") { for (const c of CLACKS) if (heard < c && t >= c) sound.play("wall"); heard = t; } else heard = 99;
      const text = String(Math.ceil(left)); if (clock.current && clock.current.textContent !== text) clock.current.textContent = text;
      stage.update(t, bets, ts / 1000); last = stage.render() ? ts : 0; // only pictures that were drawn say how fast this computer is
    };
    void open(); raf = requestAnimationFrame(frame);
    return () => { gone = true; cancelAnimationFrame(raf); stage?.dispose(); };
  }, []);

  const over = state?.phase === "finished";
  useEffect(() => {
    if (!over) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Enter" && !e.repeat && !(e.target instanceof HTMLButtonElement)) onAgain(); };
    const again = () => onAgain(), sock = getSocket();
    window.addEventListener("keydown", key); sock.on("player_respawn_request", again);
    return () => { window.removeEventListener("keydown", key); sock.off("player_respawn_request", again); };
  }, [over, onAgain]);

  const here = state?.players.filter(p => !p.gone).slice(0, 8) ?? [], order = [...(state?.players ?? [])].filter(p => p.place !== null).sort((a, b) => a.place! - b.place!).slice(0, 8);
  return <div className={s.tv}><div ref={holder} className={s.stage} aria-hidden /><div className={s.picture}>
    {state && !over && <>
      <div className={s.top}>
        <p>{state.chaos === "lastspin" ? "Last spin: bet at least half" : state.chaos === "golden" ? <>Golden numbers {state.gold.map(n => <b key={n} className={`${s.chip} ${s.gold}`}>{n}</b>)}</> : `Round ${state.round} of ${state.rounds}`}{state.phase === "bets" && <span>{state.paused === "empty" ? "Waiting for a phone" : "Bet on your phone"}</span>}</p>
        {state.history.length > 0 && state.phase === "bets" && <p>Last {state.history.map((n, i) => <b key={i} className={`${s.chip} ${kind(n)}`}>{n}</b>)}</p>}
      </div>
      {state.phase === "bets" && <div className={s.clock}><span ref={clock} /></div>}
      {state.phase === "closed" && <p className={s.call}>No more bets</p>}
      {state.phase === "result" && state.number !== null && <p className={`${s.number} ${kind(state.number)}`}>{state.number}</p>}
      <ul className={s.players}>{here.map(p => <li key={p.id} style={{ ["--c" as string]: p.color }} data-away={!p.here || !p.playing}>
        <span>{p.name}</span>
        <strong>{!p.playing ? "Next round" : state.phase === "result" ? (p.won === p.staked ? "0" : p.won > p.staked ? `+${p.won - p.staked}` : `−${p.staked - p.won}`) : p.chips}</strong>
        <small>{state.phase === "bets" && p.done ? "Done" : p.loan > 0 ? `IOU ${p.loan}` : p.staked && state.phase !== "result" ? `Bet ${p.staked}` : ""}</small>
      </li>)}</ul>
    </>}
    {state && over && <div className={s.end}>
      <h2>{order.filter(p => p.place === 1).map(p => p.name).join(" and ") || "Nobody"} {order.filter(p => p.place === 1).length > 1 ? "win" : "wins"}!</h2>
      <ol>{order.map(p => <li key={p.id} style={{ ["--c" as string]: p.color }}><b>{p.place}</b><span>{p.name}</span><strong>{p.total}</strong></li>)}</ol>
      <button onClick={onAgain}>Play again</button>
    </div>}
  </div></div>;
}
