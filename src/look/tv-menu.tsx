"use client";

import type { GameInfo } from "@/types/socket";
import { Dock } from "./dock";
import { fitText } from "./fit";
import { GameSymbol } from "./game-symbol";
import { ahead } from "./shelf";
import { u } from "./tv-parts";
import { useTextWidth } from "./use-text-width";
import styles from "./tv.module.css";

/** Middle of the disc, the first of the others, and the space from one to the next. */
const X = 850, Y = 520, R = 190, FIRST = 1190, STEP = 240, SEEN = 5;

/** The games, with the chosen one on the disc and whoever has the main remote on the tab. `reason`: why the chosen one can't be played now. */
export function TvMenu({ games, index, holder, reason, onChoose, onPlay }: { games: GameInfo[]; index: number; holder: string; reason?: string; onChoose: (index: number) => void; onPlay: () => void }) {
  const width = useTextWidth(), chosen = games[index], title = fitText(chosen.name, 1740, 180, 160, width);
  return <>
    <h1 className={styles.title} style={{ fontSize: u(title.size) }} aria-live="polite">{chosen.name}</h1>
    <div className={styles.dock} style={{ top: u(Y - R - 10) }}><Dock x={X} r={R} tab={270} text={100} label={holder || "Play"} tone={reason ? "off" : "hot"} /></div>
    <ul className={styles.games} style={{ top: u(Y) }}>{games.map((game, i) => {
      // The one just passed waits, unseen, on the disc: going back it is there at once, and going on it moves to the end of the row.
      const place = ahead(i, index, games.length), passed = place === games.length - 1, here = place === 0;
      return <li key={game.id}><button className={styles.game} tabIndex={-1} aria-label={here ? `Play ${game.name}` : game.name} aria-current={here || undefined} data-hidden={place > SEEN || passed}
        style={{ ["--at" as string]: here || passed ? X : FIRST + (place - 1) * STEP, ["--scale" as string]: here || passed ? 1 : 0.62, color: here ? reason ? "var(--np-ink)" : "var(--np-paper)" : undefined, ["--cut" as string]: here ? reason ? "var(--np-off)" : "var(--np-ink)" : undefined }}
        onClick={e => { e.currentTarget.blur(); if (here) onPlay(); else onChoose(i); }}><GameSymbol id={game.id} name={game.name} holes={!here} /></button></li>;
    })}</ul>
    {reason && <p className={styles.why} role="status" style={{ top: u(Y + R + 40) }}>{reason}</p>}
  </>;
}
