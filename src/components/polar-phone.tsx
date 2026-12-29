"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";
import { CLASSES, RULES, STAGES } from "@/lib/polar/engine";
import { latest, wrap, type Sent } from "@/lib/swipe-menu";
import type { Player, PolarAction, PolarStatus } from "@/types/socket";
import { Chevron } from "./swipe-area";
import { SwipeSetup } from "./swipe-setup";
import swipe from "./swipe-area.module.css";
import paint from "./paint-phone.module.css";
import styles from "./polar-phone.module.css";

const about: Record<string, string> = { allround: "Balanced push and speed", heavy: "Huge push, slow, hard to move", speedy: "Fast, quick stamina, light push", tricky: "Shrugs off hits fastest" };
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** `main`: this is the main remote. `data-paint`: the bar above gets the player's colour as well (look/phone.module.css). */
export function PolarPhone({ player, roomCode, status, main }: { player: Player; roomCode: string; status: PolarStatus | null; main: boolean }) {
  const picked = useRef<Sent | null>(null), colour = { "data-paint": true, style: { background: status?.color ?? player.color } };
  const act = (action: PolarAction) => getSocket().emit("polar_action", { roomCode, action }), ready = () => act({ kind: "ready" });

  if (!status) return <div className={paint.page} {...colour}><h2 className={paint.wide}>{player.name}</h2><p>Connecting to the ice</p></div>;
  if (!status.seated) return <div className={paint.page} {...colour}>
    <h2 className={paint.wide}>{status.soon ? "You play in the next match" : "You play in 2 matches"}</h2>
    <p className={styles.long}>All 4 bears are taken{status.phase === "lobby" ? "" : `, round ${status.round} is on`}. The winner stays, the others make room. You are number {status.queue} in line, and if someone leaves, the first in line gets their bear at once.</p>
  </div>;

  if (status.phase === "lobby") {
    if (main && status.lead) {
      const at = STAGES.findIndex(s => s.name === status.stage), mine = CLASSES.find(c => c.id === status.cls) ?? CLASSES[0];
      const pick = (dir: 1 | -1) => {
        if (status.ready) return;
        const ids: string[] = CLASSES.map(c => c.id), value = ids[wrap(ids.indexOf(latest(picked.current, status.cls, performance.now())), dir, ids.length)];
        picked.current = { value, at: performance.now() };
        act({ kind: "class", value });
      };
      return <SwipeSetup name="PolarBash" head={<><i style={{ background: status.color }} />{player.name}</>} rows={[
        { id: "stage", label: "Stage", value: status.stage, note: `Stage ${at + 1} of ${STAGES.length}`, change: dir => act({ kind: "stage", dir }) },
        { id: "bear", label: "Your bear", value: mine.name, note: status.ready ? "Cancel Ready to change your bear" : about[mine.id], change: pick },
      ]}><button className={swipe.ready} aria-pressed={status.ready} onClick={ready}>{status.ready ? "Ready (tap to cancel)" : "I'm ready"}</button></SwipeSetup>;
    }
    return <div className={`${paint.page} ${styles.setup}`} {...colour}>
      <h2>{player.name}</h2>
      {status.lead ? <div className={styles.stage}><button aria-label="Previous stage" onClick={() => act({ kind: "stage", dir: -1 })}><Chevron dir="left" /></button><b>{status.stage}</b><button aria-label="Next stage" onClick={() => act({ kind: "stage", dir: 1 })}><Chevron dir="right" /></button></div>
        : <p className={styles.where}>{status.stage}</p>}
      <div className={styles.kinds}>{CLASSES.map(c => <button key={c.id} aria-pressed={status.cls === c.id} disabled={status.ready} onClick={() => act({ kind: "class", value: c.id })}><b>{c.name}</b><span>{about[c.id]}</span></button>)}</div>
      <button className={`${paint.again} ${styles.ready}`} aria-pressed={status.ready} onClick={ready}>{status.ready ? "Ready (tap to cancel)" : "I'm ready"}</button>
    </div>;
  }

  if (status.phase === "matchover") return <div className={paint.page} {...colour}>
    <h2 className={paint.wide}>{status.isChampion ? "You win!" : `${status.champion} wins`}</h2>
    <p>You won {status.wins} {status.wins === 1 ? "round" : "rounds"}</p>
    <button className={paint.again} disabled={!status.canRematch} onClick={ready}>Next match</button>
  </div>;

  const strong = status.stamina >= RULES.dashCost;
  const [head, line] = status.phase === "intro" ? [`Round ${status.round}`, status.stage] : status.phase === "countdown" ? [String(status.countdown), "Look at the TV!"]
    : status.phase === "roundover" ? [status.roundWinner === player.name && status.alive ? "Your round!" : status.roundWinner ? `${status.roundWinner} wins the round` : "Nobody is left!", ""]
    : !status.alive ? ["You fell in!", "The next round starts soon"] : ["", ""];
  return <div className={`${paint.pad} ${styles.pad}`} {...colour}>
    <div className={styles.info}>
      <p className={paint.name}>{player.name}</p>
      <p className={styles.wins} role="img" aria-label={`${status.wins} of ${RULES.winsNeeded} rounds won`}>{Array.from({ length: RULES.winsNeeded }, (_, i) => <i key={i} data-won={i < status.wins} />)}</p>
      {head ? <><p className={styles.head} data-short={head.length < 4}>{head}</p>{line && <p>{line}</p>}</>
        : <><p className={styles.round}>{status.stage}, round {status.round}</p><p>{status.power ? "You ate a fish: ram now!" : status.clock > 0 ? `${clock(status.clock)} left` : "The ice is melting!"}</p></>}
      <div className={styles.meter} role="img" aria-label={`Strength ${status.stamina}%`}><i data-weak={!strong} style={{ width: `${status.stamina}%` }} /></div>
    </div>
    <Controls roomCode={roomCode} can={status.alive && strong && status.phase === "playing"} />
  </div>;
}

/** The stick on the left, the button on the right. */
function Controls({ roomCode, can }: { roomCode: string; can: boolean }) {
  const stickRef = useRef<HTMLDivElement>(null), knobRef = useRef<HTMLDivElement>(null), [pressed, setPressed] = useState(false);
  useEffect(() => {
    const release = () => getSocket().emit("steer", { roomCode, angle: null });
    window.addEventListener("blur", release);
    return () => { release(); window.removeEventListener("blur", release); };
  }, [roomCode]);
  const move = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!stickRef.current || !knobRef.current) return;
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if (e.buttons === 0) return;
    const r = stickRef.current.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy), max = r.width / 2 - 30, a = Math.atan2(dy, dx), k = Math.min(d, max);
    knobRef.current.style.transform = `translate(${Math.cos(a) * k}px, ${Math.sin(a) * k}px)`;
    getSocket().volatile.emit("steer", { roomCode, angle: d > 12 ? a : null });
  }, [roomCode]);
  const end = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (knobRef.current) knobRef.current.style.transform = "translate(0px, 0px)";
    getSocket().emit("steer", { roomCode, angle: null });
  }, [roomCode]);
  const ram = (e: React.PointerEvent) => {
    e.preventDefault();
    getSocket().emit("boost_start", { roomCode });
    setPressed(true);
    navigator.vibrate?.(25);
  };
  return <div className={styles.controls}>
    <div className={styles.stick} ref={stickRef} onPointerDown={move} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onContextMenu={e => e.preventDefault()}><div className={styles.knob} ref={knobRef} /></div>
    <button className={styles.ram} data-held={pressed} data-can={can} onPointerDown={ram} onPointerUp={() => setPressed(false)} onPointerCancel={() => setPressed(false)} onContextMenu={e => e.preventDefault()}>Ram</button>
  </div>;
}
