"use client";

import { useCallback, useEffect, useState } from "react";
import { getSocket } from "@/lib/socket";
import { ordinal } from "@/lib/format";
import type { DashStatus, Player } from "@/types/socket";
import styles from "./paint-phone.module.css";

const list = (names: string[]) => names.join(" & ");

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
  if (status?.phase === "matchover") return <div className={`${styles.page} ${styles.wins}`} {...paint}>
    <h2>{status.won ? "You win!" : status.champions.length ? `${list(status.champions)} ${status.champions.length > 1 ? "win" : "wins"}!` : "Nobody wins"}</h2>
    <p>After {status.round} round{status.round === 1 ? "" : "s"}</p>
    <ol className={styles.line} aria-label="Rounds won">{status.table.map((p, i) => <li key={i} data-row><i style={{ background: p.color }} /><span>{p.name}</span>{p.wins}</li>)}</ol>
    <button className={styles.again} disabled={!status.canRematch} onClick={() => getSocket().emit("respawn_request", { roomCode })}>Rematch</button>
  </div>;

  let title = "Score", big = String(status?.score ?? 0), note = status?.newBest ? "New best!" : `Best ${status?.best ?? 0}`, button = "Tap", hint = "to jump";
  if (solo) {
    if (status?.waiting) { title = "Next race"; big = "Wait"; note = "The race starts when this run ends"; hint = "on the bench"; button = "Hop"; }
    else if (status?.idle) { title = "Solo run"; button = "Run"; hint = "to start"; }
    else if (crashed) { title = "Crashed!"; button = "Retry"; hint = "to run again"; }
  } else {
    const wins = `${status.wins} of ${status.target} wins`;
    note = wins;
    if (status.waiting) { title = status.tiebreak ? "Tiebreak" : "Next round"; big = "Wait"; note = status.tiebreak ? "Only the leaders run this one" : "You run in the next round"; button = "Hop"; hint = "on the bench"; }
    else if (status.phase === "countdown") { title = status.tiebreak ? "Tiebreak!" : `Round ${status.round}`; big = status.countdown ? String(status.countdown) : "Wait"; note = status.countdown ? "Tap to find your cube" : "A player is reconnecting"; }
    else if (status.running) { title = status.phase === "roundover" ? "Round won!" : "Still running"; big = status.phase === "roundover" ? "1st" : `${status.left} of ${status.entered}`; }
    else {
      const deadHeat = status.phase === "roundover" && !status.roundWinners.length && status.won;
      title = deadHeat ? "Dead heat" : status.won ? "Tied for 1st" : "You're out";
      big = deadHeat ? "Tie" : ordinal(status.place); button = "Hop"; hint = "on the bench";
      note = status.phase === "roundover" ? (status.roundWinners.length ? `${list(status.roundWinners)} ${status.roundWinners.length > 1 ? "score" : "scores"}, you have ${status.wins}` : "All down together, nobody scores") : `${status.left} still running, ${wins}`;
    }
  }
  const out = button === "Hop";
  return <div className={`${styles.pad} ${styles.jump}`} {...paint} onPointerDown={jump} onContextMenu={e => e.preventDefault()}>
    <div className={styles.info}>
      <p className={styles.name}>{player.name}</p>
      <p className={styles.title}>{title}</p>
      <p className={styles.score}>{big}</p>
      <p>{note}</p>
    </div>
    <div className={styles.press} data-held={flashing} data-out={out}><span><b>{button}</b>{hint}</span></div>
  </div>;
}
