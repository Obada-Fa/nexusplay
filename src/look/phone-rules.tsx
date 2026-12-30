"use client";

import { useEffect, useState } from "react";
import type { GameInfo } from "@/types/socket";
import { GameSymbol } from "./game-symbol";
import { Hands } from "./hands";
import { PhoneDock } from "./phone-parts";
import styles from "./phone.module.css";

/** Before a game, while the rules are on the TV: your controls, large, and nothing to press by accident. `holder`: who can start now, if this phone can't. */
export function PhoneRules({ game, holder, onStart }: { game: GameInfo; holder: string | null; onStart: () => void }) {
  // The tap that chose the game was in the same place: a double tap may not skip the rules.
  const [armed, setArmed] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setArmed(true), 700); return () => clearTimeout(timer); }, []);
  return <div className={`np-unit ${styles.look} ${styles.unit} ${styles.page} ${styles.rules}`}>
    <PhoneDock small label={game.name}><span style={{ width: "64%", color: "var(--np-paper)", ["--cut" as string]: "var(--np-ink)" }}><GameSymbol id={game.id} name={game.name} /></span></PhoneDock>
    <Hands game={game} className={styles.picture} words={styles.hands} />
    <div className={styles.side}>
      <p>The rules are on the TV.</p>
      {holder ? <p>{holder} can start now.</p> : <button className={`${styles.button} ${styles.main}`} disabled={!armed} onClick={onStart}>Start now</button>}
    </div>
  </div>;
}
