"use client";

import { useState } from "react";
import { RULE, type Board } from "@/lib/evening";
import { getSocket } from "@/lib/socket";
import styles from "./evening-board.module.css";

/** Ranking of the evening on the shared screen. "menu": beside the games, with the rule. "game": next to a result, with what it gave. "wide": the same in two columns. */
export function EveningBoard({ board, look, zoom = 1 }: { board: Board; look: "menu" | "game" | "wide"; zoom?: number }) {
  if (board.hidden || !board.rows.length) return null;
  return <section className={`${styles.board} ${styles[look]}`} style={{ zoom }} aria-label="Score of the evening">
    <h3>This evening <span>{board.games} {board.games === 1 ? "game" : "games"}</span></h3>
    <ol>{board.rows.map(r => <li key={r.id} data-here={r.here} data-first={r.place === 1}>
      <em>{r.place}</em><i style={{ background: r.color }} /><b>{r.name}</b>{look !== "menu" && r.gained > 0 && <small>+{r.gained}</small>}<strong>{r.points}</strong>
    </li>)}</ol>
    {look === "menu" && <p>{RULE}</p>}
  </section>;
}

/** On the main remote, in the menu. */
export function EveningButton({ roomCode, evening }: { roomCode: string; evening: { games: number; hidden: boolean } }) {
  const [open, setOpen] = useState<"" | "panel" | "sure">("");
  const send = (action: "new" | "hide" | "show") => { getSocket().emit("evening_turn", { roomCode, action }); setOpen(""); };
  return <>
    <button className={styles.open} onClick={() => setOpen("panel")}>Score</button>
    {open && <div className="session-overlay" role="dialog" aria-modal="true" aria-label="Score of the evening" onClick={() => setOpen("")}>
      <div className="session-panel" onClick={e => e.stopPropagation()}>
        {open === "sure" ? <>
          <h2 className="text-2xl font-bold">Start a new evening?</h2>
          <p>Everybody&apos;s points go back to 0. This can&apos;t be undone.</p>
          <button autoFocus onClick={() => setOpen("")}>Cancel</button>
          <button onClick={() => send("new")}>Yes, back to 0</button>
        </> : <>
          <h2 className="text-2xl font-bold">Score of the evening</h2>
          <p>{evening.games ? `${evening.games} ${evening.games === 1 ? "game" : "games"} so far${evening.hidden ? ", hidden on the TV" : ""}. ` : "No points yet. "}{RULE}</p>
          <button onClick={() => send(evening.hidden ? "show" : "hide")}>{evening.hidden ? "Show it on the TV" : "Hide it on the TV"}</button>
          <button disabled={!evening.games} onClick={() => setOpen("sure")}>Start a new evening</button>
          <button autoFocus onClick={() => setOpen("")}>Done</button>
        </>}
      </div>
    </div>}
  </>;
}
