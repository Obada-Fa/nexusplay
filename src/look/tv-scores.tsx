"use client";

import { RULE, type Board, type Row } from "@/lib/evening";
import { Dock } from "./dock";
import { fitText, LEAST, LINE } from "./fit";
import { podium } from "./podium";
import { u } from "./tv-parts";
import { useTextWidth } from "./use-text-width";
import styles from "./tv.module.css";

const TOP = 100, R = 180, LIST = 508, PITCH = 101;

/** The evening so far: the first and their points on the dock, everybody else below with their place. */
export function TvScores({ board, final }: { board: Board; /** The night is over: whoever is first has won. */ final?: boolean }) {
  const { top, points, rest } = podium(board.rows), digits = String(points);
  return <section aria-label="Score of the evening">
    <div className={styles.dock} style={{ top: u(TOP) }}>
      <Dock x={1250} r={R} tab={270} text={150} label={top.length > 1 ? top : final && rest.length === board.rows.length ? `${board.rows.filter(r => r.place === 1).length} share the win` : top[0]}><span className={styles.points} style={{ fontSize: u(Math.min(200, 1.5 * R / (digits.length * 0.62))) }}>{digits}</span></Dock>
    </div>
    {final ? <p className={styles.pays}>{points === 1 ? "token" : "tokens"}<b>{top.length > 1 ? "You win!" : "Winner!"}</b></p> : board.mode === "tokens" && <p className={styles.kind}>{points === 1 ? "token" : "tokens"}</p>}
    {board.rows.length ? <ol className={styles.list} style={{ top: u(LIST) }}>{rest.map(row => <Person key={row.id} row={row} />)}</ol>
      : <p className={styles.rule} style={{ top: u(LIST + 60) }}>{RULE}</p>}
  </section>;
}
function Person({ row }: { row: Row }) {
  const name = fitText(row.name, 620, PITCH, 64, useTextWidth());
  return <li><em>{row.place}</em><span style={{ fontSize: u(Math.max(name.size, LEAST)), lineHeight: LINE }}>{name.lines.join("\n")}</span><b>{row.points}</b></li>;
}
