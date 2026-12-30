"use client";

import { useCallback, useRef } from "react";
import { getSocket } from "@/lib/socket";
import { CLASSES, STAGES } from "@/lib/polar/engine";
import { latest, wrap, type Sent } from "@/lib/swipe-menu";
import type { Player, PolarAction, PolarStatus } from "@/types/socket";
import { Halves } from "./halves";
import { Chevron } from "./swipe-area";
import { SwipeSetup } from "./swipe-setup";
import swipe from "./swipe-area.module.css";
import paint from "./paint-phone.module.css";
import styles from "./polar-phone.module.css";

const about: Record<string, string> = { allround: "Balanced push and speed", heavy: "Huge push, slow, hard to move", speedy: "Fast, quick stamina, light push", tricky: "Shrugs off hits fastest" };

/** While playing only a controller: rounds, time and strength are on the TV. `main`: this is the main remote. `data-paint`: the bar above gets the player's colour as well (look/phone.module.css). */
export function PolarPhone({ player, roomCode, status, main }: { player: Player; roomCode: string; status: PolarStatus | null; main: boolean }) {
  const picked = useRef<Sent | null>(null), colour = { "data-paint": true, style: { background: status?.color ?? player.color } };
  const act = (action: PolarAction) => getSocket().emit("polar_action", { roomCode, action }), ready = () => act({ kind: "ready" });

  if (!status) return <div className={paint.page} {...colour}><h2 className={paint.wide}>{player.name}</h2><p>Connecting to the ice</p></div>;
  if (!status.seated) return <div className={paint.page} {...colour}>
    <h2 className={paint.wide}>{status.soon ? "You play in the next match" : "You play in 2 matches"}</h2>
    <p className={styles.long}>All 4 bears are taken. The winner stays, the others make room. You are number {status.queue} in line, and if someone leaves, the first in line gets their bear at once.</p>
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
    <h2 className={paint.wide}>Match over</h2>
    <button className={paint.again} disabled={!status.canRematch} onClick={ready}>Next match</button>
  </div>;

  return <div className={`${paint.pad} ${styles.pad}`} {...colour}><Controls roomCode={roomCode} /></div>;
}

/** Walk anywhere on the left, ram anywhere on the right. */
function Controls({ roomCode }: { roomCode: string }) {
  const walk = useCallback((angle: number | null) => {
    // Standing still must arrive; of the many steps in between one may get lost.
    if (angle === null) getSocket().emit("steer", { roomCode, angle }); else getSocket().volatile.emit("steer", { roomCode, angle });
  }, [roomCode]);
  const ram = useCallback((down: boolean) => { if (down) { getSocket().emit("boost_start", { roomCode }); navigator.vibrate?.(25); } }, [roomCode]);
  return <Halves label="Ram" steer={walk} press={ram} />;
}
