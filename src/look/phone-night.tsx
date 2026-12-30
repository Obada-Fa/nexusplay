"use client";

import { useState } from "react";
import { SwipeArea } from "@/components/swipe-area";
import { getSocket } from "@/lib/socket";
import { PhoneDock } from "./phone-parts";
import { MODES, Token } from "./token";
import styles from "./phone.module.css";

const Sign = ({ label }: { label: string }) => <PhoneDock small label={label}><Token className={styles.token} /></PhoneDock>;

/** How the evening is played. With the remote: swipe and tap, like every menu. `holder`: who else has it. */
export function PhoneChoose({ roomCode, holder }: { roomCode: string; holder: string | null }) {
  const [at, setAt] = useState(0);
  if (holder) return <div className={`np-unit ${styles.look} ${styles.unit} ${styles.page}`}><Sign label="Tonight" />
    <div className={styles.side} aria-live="polite"><h2>You&apos;re in!</h2><p>{holder} picks how you play tonight.</p></div></div>;
  return <SwipeArea screen="night" dirs={["up", "down", "left", "right"]} names={{ up: MODES[0].name, down: MODES[1].name, ok: "OK" }}
    label="How do you play tonight? Swipe or use the arrow keys to choose, tap or press Enter for OK."
    press={key => { if (key === "ok") getSocket().emit("night_choose", { roomCode, mode: MODES[at].mode }); else setAt(key === "up" || key === "left" ? 0 : 1); }}>
    <div className={`np-unit ${styles.look} ${styles.unit} ${styles.page}`}><Sign label="Tonight" />
      <div className={styles.side}>
        <h2>How do you play tonight?</h2>
        <ul className={styles.choices}>{MODES.map(({ mode, name }, i) => <li key={mode} data-on={at === i} aria-current={at === i || undefined}>{name}</li>)}</ul>
        <p className={styles.about}>{MODES[at].about}</p>
        <p aria-hidden>Swipe up or down, then tap.</p>
      </div>
    </div>
  </SwipeArea>;
}
