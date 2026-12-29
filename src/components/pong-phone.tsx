"use client";

import { useCallback, useEffect, useState } from "react";
import { getSocket } from "@/lib/socket";
import type { Player, PongStatus } from "@/types/socket";
import styles from "./paint-phone.module.css";

const gamesText = (n: number) => n <= 1 ? "You play in the next game" : `You play in ${n} games`;

// `data-paint`: the bar above gets the player's colour as well (look/phone.module.css).
export function PaddleController({ player, roomCode, status }: { player: Player; roomCode: string; status: PongStatus | null }) {
  const paint = { "data-paint": true, style: { background: player.color } }, line = status?.line ?? [];
  if (status && !status.side) return <div className={styles.page} {...paint}>
    {status.next === "in" ? <><h2 className={styles.wide}>You&apos;re up!</h2><p className={styles.huge}>{status.nextIn}</p><p>Get your thumbs ready.</p></>
      : <><h2 className={styles.wide}>{gamesText(status.gamesToGo)}</h2>
        {line.length > 0 && <ol className={styles.line} aria-label="Waiting">{line.map((name, i) => <li key={i} aria-current={i === status.queue - 1 || undefined}>{i + 1}. {name}</li>)}</ol>}</>}
    <p>{status.winner ? `${status.winner} won this game.` : `${status.playing}, first to ${status.target}`}</p>
  </div>;
  if (status?.phase === "over") return <div className={styles.page} {...paint}>
    <h2 className={styles.wide}>{status.won ? (status.partner ? `You and ${status.partner} win!` : "You win!") : `${status.winner} ${status.winner?.includes(" & ") ? "win" : "wins"}!`}</h2>
    <p className={styles.huge}>{status.score} – {status.rivalScore}</p>
    {status.next ? <><p>{status.next === "stay" ? "You stay on court." : "You go to the back of the queue."}<br />Next game in {status.nextIn}</p><p>Waiting: {line.join(", ")}</p></>
      : <><button className={styles.again} disabled={!status.canRematch} onClick={() => getSocket().emit("respawn_request", { roomCode })}>Rematch</button>
        {status.turns && <p>Somebody else plays alone next.</p>}</>}
  </div>;

  const half = status?.spot ? `, ${status.spot} half` : "";
  return <div className={styles.pad} {...paint}>
    <div className={styles.info}>
      <p className={styles.name}>{player.name}</p>
      {status ? <>
        <p className={styles.score}>{status.score} – {status.rivalScore}</p>
        <p>First to {status.target}{line.length > 0 && `, ${line.length} waiting`}</p>
        <p>{status.side === "left" ? "Left" : "Right"}{half}{status.partner && `, with ${status.partner}`}</p>
        <p>{status.solo ? "Alone: longer, quicker paddle" : `Against ${status.rival}`}</p>
      </> : <p>Waiting for the TV…</p>}
    </div>
    <PaddleButtons roomCode={roomCode} />
  </div>;
}

/** In the bar of the main remote: the TV shows at once what it does. */
export function LookButton({ roomCode, disabled }: { roomCode: string; disabled: boolean }) {
  return <button aria-label="Change the look of the court" disabled={disabled} onClick={() => getSocket().emit("pong_look", { roomCode })}><span className={styles.look}>Look</span></button>;
}

/** Its own component, so a button that was held when a game ended isn't stuck in the next one. */
function PaddleButtons({ roomCode }: { roomCode: string }) {
  const [held, setHeld] = useState<"up" | "down" | null>(null);
  const move = useCallback((direction: "up" | "down" | "stop") => {
    getSocket().emit("pong_move", { roomCode, direction });
    setHeld(direction === "stop" ? null : direction);
  }, [roomCode]);
  const start = (direction: "up" | "down") => (e: React.PointerEvent<HTMLButtonElement>) => { e.currentTarget.setPointerCapture?.(e.pointerId); move(direction); };
  const stop = (e: React.PointerEvent<HTMLButtonElement>) => { try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch { /* already released */ } move("stop"); };
  useEffect(() => {
    const release = () => move("stop");
    window.addEventListener("blur", release);
    return () => window.removeEventListener("blur", release);
  }, [move]);
  return <>{([["up", "M50 14 L94 86 H6 Z"], ["down", "M50 86 L94 14 H6 Z"]] as const).map(([dir, shape]) =>
    <button key={dir} aria-label={dir === "up" ? "Up" : "Down"} data-held={held === dir} className={`${styles.press} ${styles[dir] ?? ""}`}
      onPointerDown={start(dir)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={e => e.preventDefault()}>
      <svg viewBox="0 0 100 100" aria-hidden><path d={shape} /></svg>
    </button>)}</>;
}
