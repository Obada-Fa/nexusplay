"use client";

import type { Mode } from "@/lib/night";
import type { NightState } from "@/types/socket";
import { fitText } from "./fit";
import { MODES, Token } from "./token";
import { u } from "./tv-parts";
import { useTextWidth } from "./use-text-width";
import styles from "./tv.module.css";

/** `at`: when `msLeft` was true, on this page's own clock. `index`: the chosen game. `playing`: who has a seat; null is everybody. */
export type NightView = NightState & { at: number; index: number; playing: string[] | null };

/** The first question of an evening. The main remote answers it; so can this TV's own remote and mouse. */
export function TvChoose({ holder, onMode }: { holder: string; onMode: (mode: Mode) => void }) {
  const title = "How do you play tonight?", { size } = fitText(title, 1740, 180, 150, useTextWidth());
  return <>
    <h1 className={styles.title} style={{ fontSize: u(size) }}>{title}</h1>
    <div className={styles.modes}>{MODES.map(({ mode, name, about }) => <button key={mode} data-stop={mode} onClick={() => onMode(mode)}>
      <b>{mode === "tokens" && <Token />}{name}</b><span>{about}</span>
    </button>)}</div>
    <p className={styles.picks}>{holder ? `${holder} picks on the phone.` : "Pick with the arrows and Enter."} You can change it later, under Scores.</p>
  </>;
}
