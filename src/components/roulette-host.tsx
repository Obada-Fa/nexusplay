"use client";

import { useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";
import { sound } from "@/lib/sound/console";
import { Pace } from "@/lib/kart/pace";
import { TIMES } from "@/lib/roulette/constants";
import { RED, SPOTS, spot } from "@/lib/roulette/table";
import type { BetId, TvState } from "@/lib/roulette/types";
import type { Side } from "@/lib/evening";
import s from "./roulette-host.module.css";

type Bets = { color: string; chips: number; bets: { bet: BetId; amount: number }[] }[];
interface Stage {
  quality(width: number, height: number, effects: boolean): void; number(n: number): void; update(t: number, bets: boolean, time: number): void;
  /** True when it drew: a picture in which nothing moves is not drawn again. */
  render(): boolean; dispose(): void; table(players: Bets, gold: number[], winning: BetId[], winners: string[]): void;
  /** The chip splash when somebody wins. Off: nothing of it exists. */
  extras(on: boolean): void;
}
/** 720p is enough for the 3D picture; the words above it stay sharp. A slow computer first loses the glow, then sharpness. */
const LOOKS: Record<string, [number, number, boolean]> = { "1": [1280, 720, true], "0.75": [1280, 720, false], "0.55": [960, 540, false] };
/** When the ball is heard, in seconds of the spin: the metal diamond, then every hop. */
const CLACKS = [5.6, 6.5, 7.2, 7.7, 8.07];
/** "Extra effects" is remembered on this computer. A browser can't tell whether there is power to spare, so a person says so. */
const EXTRA = "nexus-roulette-effects";
const remembered = () => { try { return localStorage.getItem(EXTRA) === "on"; } catch { return false; } };
/** What a round brought: above 0 is a win. */
const net = (p: { won: number; staked: number }) => p.won - p.staked;
const signed = (n: number) => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0";
const kind = (n: number) => n === 0 ? s.green : RED.has(n) ? s.red : s.black;

/** SpinRoyale on the shared screen. The server runs the game (docs/ROULETTE.md); this shows what it says, and plans the ball so that it lies still in time. */
export function RouletteHost({ roomCode, onRest, onFinish, onTokens, onAgain }: { roomCode: string; onRest: (resting: boolean) => void; onFinish: (places: Side[]) => void; /** Every state of a game with the tokens of a Token Night. */ onTokens: (state: TvState) => void; onAgain: () => void }) {
  const holder = useRef<HTMLDivElement>(null), latest = useRef<{ state: TvState; at: number } | null>(null), clock = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<TvState | null>(null);
  const [extra, setExtra] = useState(remembered), wish = useRef(extra);
  /** The game in which the picture got too slow for the extra effects, and whether there is a 3D table at all. */
  const [slow, setSlow] = useState(""), [deep, setDeep] = useState(true);

  useEffect(() => {
    const sock = getSocket(), given = new Set<string>(); let was = "", timer: ReturnType<typeof setTimeout> | undefined;
    const got = (next: { role: string }) => {
      if (next.role !== "tv") return;
      const st = next as TvState, now = `${st.gameId}:${st.round}:${st.phase}`;
      latest.current = { state: st, at: performance.now() }; setState(st); onRest(st.phase === "finished");
      if (was && was !== now) sound.play(({ bets: "go", closed: "tick", spin: "serve", result: st.players.some(p => net(p) > 0) ? "win" : "back", finished: "win" } as const)[st.phase]);
      was = now;
      if (st.tokens) onTokens(st);
      if (st.final?.report) { if (!given.has(st.gameId)) { given.add(st.gameId); onFinish(st.final.places); } sock.emit("roulette_scored", { gameId: st.gameId }); }
    };
    // Asked for once here and after every lost connection: the state may have been sent before this screen listened.
    const sync = () => { clearTimeout(timer); timer = setTimeout(() => sock.emit("roulette_sync", { roomCode }), 300); };
    sock.on("roulette_state", got); sock.on("room_created", sync); sock.emit("roulette_sync", { roomCode });
    return () => { clearTimeout(timer); sock.off("roulette_state", got); sock.off("room_created", sync); };
  }, [roomCode, onRest, onFinish, onTokens]);

  useEffect(() => {
    const box = holder.current!; let stage: Stage | null = null, raf = 0, gone = false, last = 0, drawn: TvState | null = null, planned = "", heard = 99, splash = false, tired = "";
    let pace = new Pace(); const look = () => stage?.quality(...LOOKS[String(pace.sharp)]);
    const canvas = (deep: boolean) => { const c = document.createElement("canvas"); c.dataset.flat = String(!deep); box.replaceChildren(c); return c; };
    const flat = async () => { const { createFlat } = await import("@/lib/roulette/stage/flat"); if (gone) return; stage?.dispose(); drawn = null; planned = ""; stage = createFlat(canvas(false)) as Stage; setDeep(false); };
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
      const st = now.state;
      if (last && pace.frame(ts - last)) { look(); if (pace.sharp < 1) { tired = st.gameId; setSlow(tired); } }
      // Too slow is too slow for the whole game. Whenever the effects start, the speed is watched from the start again.
      if (splash !== (wish.current && tired !== st.gameId)) { stage.extras(splash = !splash); if (splash) { pace = new Pace(); look(); } }
      const left = Math.max(0, st.paused ? st.msLeft : st.msLeft - (performance.now() - now.at)) / 1000, bets = st.phase === "bets";
      const t = bets ? Math.min(20, 14 + (st.msTotal / 1000 - left)) : st.phase === "closed" ? -left : st.phase === "spin" ? TIMES.spin / 1000 - left : st.phase === "result" ? (TIMES.spin + st.msTotal) / 1000 - left : 14;
      if (st !== drawn) {
        drawn = st; const key = `${st.gameId}:${st.round}`;
        if (st.number !== null && planned !== key) { planned = key; stage.number(st.number); }
        // Once the ball lies still only what won is left on the table.
        const n = st.phase === "result" ? st.number : null, who = st.players.filter(p => !p.gone || p.bets.length);
        stage.table(who.map(p => ({ color: p.color, chips: p.chips, bets: st.phase === "finished" ? [] : n === null ? p.bets : p.bets.filter(b => spot(b.bet).numbers.includes(n)) })), st.phase === "finished" ? [] : st.gold,
          n === null ? [] : [...SPOTS].filter(([, f]) => f.w > 0 && f.numbers.includes(n)).map(([bet]) => bet), n === null ? [] : st.players.filter(p => net(p) > 0).map(p => p.color));
      }
      if (st.phase === "spin") { for (const c of CLACKS) if (heard < c && t >= c) sound.play("wall"); heard = t; } else heard = 99;
      const text = String(Math.ceil(left)); if (clock.current && clock.current.textContent !== text) clock.current.textContent = text;
      stage.update(t, bets, ts / 1000); last = stage.render() ? ts : 0; // only pictures that were drawn say how fast this computer is
    };
    void open(); raf = requestAnimationFrame(frame);
    return () => { gone = true; cancelAnimationFrame(raf); stage?.dispose(); };
  }, []);

  const choose = (on: boolean) => { wish.current = on; setExtra(on); try { localStorage.setItem(EXTRA, on ? "on" : "off"); } catch { /* private window: until the page closes */ } };
  const flip = useRef(choose); useEffect(() => { flip.current = choose; });
  const switching = deep && state?.phase === "bets";
  useEffect(() => {
    if (!switching) return;
    const key = (e: KeyboardEvent) => { if (e.key.toLowerCase() === "e" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) flip.current(!wish.current); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [switching]);

  // After a game with tokens the evening goes on by itself: the page shows who won what.
  const over = state?.phase === "finished", tokens = Boolean(state?.tokens);
  useEffect(() => {
    if (!over || tokens) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Enter" && !e.repeat && !(e.target instanceof HTMLButtonElement)) onAgain(); };
    const again = () => onAgain(), sock = getSocket();
    window.addEventListener("keydown", key); sock.on("player_respawn_request", again);
    return () => { window.removeEventListener("keydown", key); sock.off("player_respawn_request", again); };
  }, [over, tokens, onAgain]);

  const here = state?.players.filter(p => !p.gone).slice(0, 8) ?? [], order = [...(state?.players ?? [])].filter(p => p.place !== null).sort((a, b) => a.place! - b.place!).slice(0, 8);
  const played = here.filter(p => p.staked > 0), winners = played.filter(p => net(p) > 0).sort((a, b) => net(b) - net(a));
  return <div className={s.tv}><div ref={holder} className={s.stage} aria-hidden /><div className={s.picture}>
    {state && !over && <>
      <div className={s.top}>
        <p>{state.chaos === "lastspin" ? "Last spin: bet at least half" : state.chaos === "golden" ? <>Golden numbers {state.gold.map(n => <b key={n} className={`${s.chip} ${s.gold}`}>{n}</b>)}</> : `Round ${state.round} of ${state.rounds}`}{state.phase === "bets" && <span>{state.paused === "empty" ? "Waiting for a phone" : "Bet on your phone"}</span>}</p>
        {state.history.length > 0 && state.phase === "bets" && <p>Last {state.history.map((n, i) => <b key={i} className={`${s.chip} ${kind(n)}`}>{n}</b>)}</p>}
      </div>
      {state.phase === "bets" && <div className={s.clock}><span ref={clock} /></div>}
      {state.phase === "closed" && <p className={s.call}>No more bets</p>}
      {switching && <button className={s.extra} aria-pressed={extra} onClick={e => { choose(!extra); e.currentTarget.blur(); }}>Extra effects <b>{!extra ? "Off" : slow === state.gameId ? "Too slow here" : "On"}</b><kbd>E</kbd></button>}
      {state.phase === "result" && (winners.length > 0
        ? <ol className={s.winners} data-many={winners.length > 4 ? "many" : winners.length} role="status">{winners.map(p => <li key={p.id} style={{ ["--c" as string]: p.color }}><span>{p.name}</span><strong>{signed(net(p))}</strong></li>)}</ol>
        : <p className={s.nobody} role="status">{played.length ? "Nobody wins this time" : "No bets this time"}</p>)}
      {state.phase === "result" && state.number !== null && <p className={`${s.number} ${kind(state.number)}`}>{state.number}</p>}
      <ul className={s.players}>{here.map(p => <li key={p.id} style={{ ["--c" as string]: p.color }} data-away={!p.here || !p.playing} data-end={state.phase !== "result" || !p.playing ? undefined : net(p) > 0 ? "won" : net(p) < 0 ? "lost" : "even"}>
        <span>{p.name}</span>
        <strong>{!p.playing ? tokens ? "" : "Next round" : state.phase === "result" ? signed(net(p)) : p.chips}</strong>
        <small>{tokens && !p.playing ? "Viewer" : state.phase === "bets" && p.done ? "Done" : p.loan > 0 ? `IOU ${p.loan}` : p.staked && state.phase !== "result" ? `Bet ${p.staked}` : ""}</small>
      </li>)}</ul>
    </>}
    {state && over && <div className={s.end}>
      <h2>{tokens ? order.some(p => p.total > 0) ? "That was the last spin" : "The house wins!" : <>{order.filter(p => p.place === 1).map(p => p.name).join(" and ") || "Nobody"} {order.filter(p => p.place === 1).length > 1 ? "win" : "wins"}!</>}</h2>
      <ol>{order.map(p => <li key={p.id} style={{ ["--c" as string]: p.color }}><b>{p.place}</b><span>{p.name}</span><strong>{p.total}</strong></li>)}</ol>
      {!tokens && <button onClick={onAgain}>Play again</button>}
    </div>}
  </div></div>;
}
