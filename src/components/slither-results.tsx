import { ordinal } from "@/lib/format";
import { fitText, LEAST } from "@/look/fit";
import { u } from "@/look/tv-parts";
import { useTextWidth } from "@/look/use-text-width";
import styles from "./slither-results.module.css";

export interface SlitherRow { id: string; name: string; color: string; score: number; kills: number }

/** After a round of SlitherPlay, on the shared screen: everybody in their colour, the first on top. `again`: seconds until the next round may start. */
export function SlitherResults({ rows, again, onAgain }: { rows: SlitherRow[]; again: number; onAgain: () => void }) {
  const width = useTextWidth(), title = `${rows[0]?.name ?? "Nobody"} wins!`, fit = fitText(title, 1400, 140, 130, width);
  return <div className={styles.view}>
    <h2 style={{ fontSize: u(Math.max(LEAST, fit.size)) }}>{fit.lines.map(line => <span key={line}>{line}</span>)}</h2>
    <ol data-many={rows.length > 5}>{rows.map((r, i) => <li key={r.id} style={{ background: r.color }}>
      <em>{ordinal(i + 1)}</em><b>{r.name}</b><span>{r.kills > 0 && `cut off ${r.kills}`}</span><strong>{r.score}</strong></li>)}</ol>
    <div className={styles.next}>
      <button disabled={again > 0} onClick={onAgain}>{again ? `Play again in ${again}` : "Play again"}</button>
      <p>Here or on your phone</p>
    </div>
  </div>;
}
