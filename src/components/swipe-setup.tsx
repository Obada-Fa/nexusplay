"use client";

import { useState } from "react";
import { Chevron, SwipeArea } from "@/components/swipe-area";
import { setupStep } from "@/lib/swipe-menu";
import styles from "./swipe-area.module.css";

export interface SetupRow { id: string; label: string; value: string; note?: string; change: (dir: 1 | -1) => void }

/** A game's set-up screen on the main remote. `head` and READY (`children`) stay where they are, the rows are swiped. */
export function SwipeSetup({ name, head, rows, children }: { name: string; head: React.ReactNode; rows: SetupRow[]; children: React.ReactNode }) {
  const [row, setRow] = useState(0), on = rows[row] ?? rows[0];
  return <div className={`${styles.screen} ${styles.split}`}>
    <div className={styles.side}><div className={styles.head}>{head}</div><div className={styles.foot}>{children}</div></div>
    <SwipeArea screen={name} dirs={["up", "down", "left", "right"]} names={{ up: "Setting above", down: "Setting below", left: "Previous choice", right: "Next choice", ok: "Next setting" }}
      label={`${name} set-up. Swipe up or down to pick a setting, left or right to change it.`}
      press={key => { const step = setupStep(row, rows.length, key); setRow(step.row); if (step.change) on.change(step.change); }}>
      <ul className={styles.list}>{rows.map((r, i) => <li key={r.id} data-on={i === row} aria-current={i === row || undefined}>
        <small>{r.label}</small><span className={styles.value}><Chevron dir="left" size={18} />{r.value}<Chevron dir="right" size={18} /></span>
      </li>)}</ul>
      {on.note && <p className={styles.note}>{on.note}</p>}
      <p className={styles.how} aria-hidden>Swipe to choose<span>Up, down: setting. Left, right: change it</span></p>
    </SwipeArea>
  </div>;
}
