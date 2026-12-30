"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { getSocket } from "@/lib/socket";
import type { DotsInput, DotsStatus, Player } from "@/types/socket";
import { GUARDS } from "@/lib/dots/engine";
import s from "./dots.module.css";

const time = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
const place = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** How far the thumb goes from where it came down for full speed, in pixels. */
const REACH = 58;
/** Holding the button this long (milliseconds) sends half the army ahead; letting go sooner leaves guards. */
const HOLD_MS = 380;

/** The stick: put a thumb down anywhere and drag. The knob shows where the thumb started and where it is now. */
function Pad({ onMove, children }: { onMove: (a: number | null, m: number) => void; children?: React.ReactNode }) {
  const pad = useRef<HTMLDivElement>(null), ring = useRef<HTMLElement>(null), knob = useRef<HTMLElement>(null), finger = useRef<number | null>(null), from = useRef({ x: 0, y: 0 }), sent = useRef(0), send = useRef(onMove);
  useEffect(() => { send.current = onMove; }, [onMove]);
  useEffect(() => () => { send.current(null, 0); }, []);
  const at = (e: React.PointerEvent, force = false) => {
    const r = pad.current!.getBoundingClientRect(), x = e.clientX - from.current.x, y = e.clientY - from.current.y, d = Math.hypot(x, y), k = d > REACH ? REACH / d : 1;
    ring.current!.style.transform = `translate(${from.current.x - r.left}px, ${from.current.y - r.top}px)`; knob.current!.style.transform = `translate(${from.current.x - r.left + x * k}px, ${from.current.y - r.top + y * k}px)`;
    const now = performance.now(); if (!force && now - sent.current < 40) return; sent.current = now;
    send.current(d < REACH * 0.18 ? null : Math.atan2(y, x), Math.min(1, d / REACH));
  };
  const end = (e: React.PointerEvent) => { if (finger.current !== e.pointerId) return; finger.current = null; pad.current!.classList.remove(s.held); send.current(null, 0); };
  return (
    <div ref={pad} role="application" aria-label="Walk: drag anywhere" className={s.pad}
      onPointerDown={e => { if (finger.current !== null) return; finger.current = e.pointerId; from.current = { x: e.clientX, y: e.clientY }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } pad.current!.classList.add(s.held); at(e, true); }}
      onPointerMove={e => { if (finger.current === e.pointerId) at(e); }} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <i ref={ring} className={s.ring} /><i ref={knob} className={s.knob} />{children}
    </div>
  );
}

export function DotsPhone({ player, roomCode }: { player: Player; roomCode: string }) {
  const [st, setSt] = useState<DotsStatus | null>(null), heard = useRef({ say: -1, down: 0 }), press = useRef<number | null>(null), [holding, setHolding] = useState(false);
  useEffect(() => {
    const sock = getSocket(), got = (d: DotsStatus) => {
      setSt(d); const me = d.me; if (!me) return;
      // The phone answers in the hand: a long buzz when your army is beaten, a short one when a land of yours is taken.
      if (me.down > 0 && heard.current.down === 0) navigator.vibrate?.([120, 60, 120]); else if (me.sayId !== heard.current.say && heard.current.say >= 0 && /your capital/.test(me.say)) navigator.vibrate?.([80, 50, 80, 50, 80]); else if (me.sayId !== heard.current.say && heard.current.say >= 0 && /from you|hit you from behind|you sent ahead|charged into|stands in your line|of your lands/.test(me.say)) navigator.vibrate?.(60);
      heard.current = { say: me.sayId, down: me.down };
    };
    sock.on("dots_status", got); return () => { sock.off("dots_status", got); };
  }, []);
  const act = useCallback((action: DotsInput) => { getSocket().emit("dots_input", { roomCode, action }); }, [roomCode]);
  const move = useCallback((a: number | null, m: number) => act({ kind: "move", a, m }), [act]);
  // The button: a tap leaves guards, holding it sends half the army ahead.
  const let_go = useCallback((tap: boolean) => { if (press.current === null) return; window.clearTimeout(press.current); press.current = null; setHolding(false); if (tap) { navigator.vibrate?.(20); act({ kind: "guard" }); } }, [act]);
  const hold = useCallback(() => { if (press.current !== null) return; setHolding(true); press.current = window.setTimeout(() => { press.current = null; setHolding(false); navigator.vibrate?.([30, 40, 60]); act({ kind: "send" }); }, HOLD_MS); }, [act]);
  useEffect(() => () => { if (press.current !== null) window.clearTimeout(press.current); }, []);
  // On a computer the arrow keys or W A S D walk, the space bar leaves guards and E sends half ahead, for trying the game without a phone.
  useEffect(() => {
    const down = new Set<string>(), DIR: Record<string, [number, number]> = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0], arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] };
    const go = () => { let x = 0, y = 0; for (const k of down) { x += DIR[k][0]; y += DIR[k][1]; } move(x || y ? Math.atan2(y, x) : null, 1); };
    const push = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (k === " " && !e.repeat) { act({ kind: "guard" }); e.preventDefault(); } else if ((k === "e" || k === "shift") && !e.repeat) act({ kind: "send" }); else if (DIR[k] && !down.has(k)) { down.add(k); go(); e.preventDefault(); } };
    const lift = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (down.delete(k)) go(); };
    window.addEventListener("keydown", push); window.addEventListener("keyup", lift); return () => { window.removeEventListener("keydown", push); window.removeEventListener("keyup", lift); };
  }, [act, move]);

  const me = st?.me ?? null, style = { "--c": me?.color ?? player.color } as CSSProperties;
  if (!st || st.phase === "lobby") return (
    <div className={`${s.phone} ${s.calm}`} style={style}>
      <i className={s.flag} />
      <h2>{player.name}</h2>
      <p>The map is on the TV. Your phone is the stick: drag to walk your army, stand in a land to take it.</p>
      {st && <>
        {st.lead && <div className={s.steps}>{([["cpus", "Computers", String(st.cpus)], ["length", "Match", `${st.minutes} min`]] as const).map(([what, name, value]) => <div key={what}><span>{name}</span><button aria-label={`${name}: less`} onClick={() => act({ kind: "lobby", what, dir: -1 })}>−</button><b>{value}</b><button aria-label={`${name}: more`} onClick={() => act({ kind: "lobby", what, dir: 1 })}>+</button></div>)}</div>}
        <button className={`${s.go} ${st.ready ? s.done : ""}`} onClick={() => { navigator.vibrate?.(20); act({ kind: "ready" }); }}>{st.ready ? "Ready. Waiting for the others" : "Ready"}</button>
      </>}
    </div>
  );
  if (st.phase === "matchover") return (
    <div className={`${s.phone} ${s.calm}`} style={style}>
      <i className={s.flag} />
      <h2>{!me ? "The match is over" : st.won ? "You win!" : `You came ${place(st.place)}`}</h2>
      <p>{me ? `You hold ${count(me.lands, "land")}.` : ""}{!st.won && st.winner ? ` ${st.winner} wins.` : ""}</p>
      <button className={s.go} disabled={st.timer > 0} onClick={() => { navigator.vibrate?.(20); act({ kind: "ready" }); }}>{st.timer > 0 ? `Play again in ${st.timer}` : "Play again"}</button>
    </div>
  );
  if (!me) return <div className={`${s.phone} ${s.calm}`} style={style}><i className={s.flag} /><h2>{player.name}</h2><p>A match is running. You play in the next one.</p></div>;

  const start = st.phase === "countdown", can = me.own && me.down === 0 && !start;
  const tip = start ? "Find your flag on the TV." : me.down > 0 ? "" : me.taking > 0 ? `Taking ${me.where}: stay here.` : me.say || (me.fighting ? "Fighting!" : "Drag anywhere to walk.");
  const has = [me.charge ? "Charging" : "", me.wall ? "Shield wall" : "", me.king ? "Crown" : "", me.fast > 0 ? `Speed ${me.fast}` : "", me.cannon ? "Cannon" : "", me.port ? "Fast at sea" : "", me.cut > 0 ? `${count(me.cut, "land")} cut off` : ""].filter(Boolean);
  return (
    <div className={`${s.phone} ${s.war}`} style={style}>
      <div className={s.stats}>
        <div><b>{me.soldiers}</b><small>soldiers</small></div>
        <div><b>{me.lands}</b><small>of {st.need} lands</small></div>
        <div><b>{place(st.place)}</b><small>{start ? `starts in ${st.timer}` : time(st.clock)}</small></div>
      </div>
      <Pad onMove={move}>
        <span className={s.where}>{me.down > 0 ? "" : me.where}{me.capital ? " ★" : ""}{me.kind && me.down === 0 ? ` · ${me.kind[0].toUpperCase()}${me.kind.slice(1)}` : ""}{me.off && me.down === 0 ? " · Cut off" : ""}{me.guards > 0 && me.own ? ` · ${count(me.guards, "guard")}` : ""}{has.length > 0 && me.down === 0 && <em>{has.join(" · ")}</em>}</span>
        <p key={tip}>{tip}</p>
        {me.down > 0 && <div className={s.back}><b>{me.down}</b><span>Your army was beaten. You are back in a moment.</span></div>}
      </Pad>
      <button className={`${s.guard} ${holding ? s.holding : ""}`} style={{ "--hold": `${HOLD_MS}ms` } as CSSProperties} aria-label="Tap: leave guards. Hold: send half your army ahead."
        onPointerDown={e => { e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } hold(); }} onPointerUp={() => let_go(true)} onPointerCancel={() => let_go(false)} onContextMenu={e => e.preventDefault()}>
        <i />
        <b className={can ? "" : s.dim}>Tap: leave {GUARDS} guards</b>
        <b className={me.half && !start && me.down === 0 ? "" : s.dim}>Hold: send half ahead</b>
      </button>
    </div>
  );
}
