"use client";

import { useCallback, useEffect, useState } from "react";
import { getSocket } from "@/lib/socket";
import type { DashStatus, Player } from "@/types/socket";
import styles from "./paint-phone.module.css";

// Only a controller: score, rounds and places are on the TV.
// `data-paint`: the bar above gets the player's colour as well (look/phone.module.css).
export function DashController({ player, roomCode, status }: { player: Player; roomCode: string; status: DashStatus | null }) {
  const [flashing, setFlashing] = useState(false);
  const jump = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    getSocket().emit("dash_jump", { roomCode });
    setFlashing(true);
    setTimeout(() => setFlashing(false), 80);
  }, [roomCode]);

  const solo = !status || status.phase === "solo";
  const crashed = !!status && !status.running && !status.waiting && !status.idle && (solo || status.place > (status.won ? 1 : 0));
  useEffect(() => { if (crashed) navigator.vibrate?.([60, 40, 90]); }, [crashed]);

  const paint = { "data-paint": true, style: { background: player.color } };
  if (status?.phase === "matchover") return <div className={styles.page} {...paint}>
    <h2>Match over</h2>
    <button className={styles.again} disabled={!status.canRematch} onClick={() => getSocket().emit("respawn_request", { roomCode })}>Rematch</button>
  </div>;

  // Out, or waiting for the next run: the cube hops on the bench.
  const out = !!status && (status.waiting || (!solo && status.phase !== "countdown" && !status.running));
  const word = out ? "Hop" : solo && status?.idle ? "Run" : solo && crashed ? "Retry" : "Jump";
  return <div className={`${styles.pad} ${styles.jump}`} {...paint} onPointerDown={jump} onContextMenu={e => e.preventDefault()}>
    <div className={styles.press} data-held={flashing} data-out={out}><b>{word}</b></div>
  </div>;
}
