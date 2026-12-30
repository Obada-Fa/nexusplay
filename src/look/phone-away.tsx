"use client";

import { PhoneDock } from "./phone-parts";
import styles from "./phone.module.css";

/** The shared screen dropped. The server holds the room, so there is nothing to do but wait (or leave). */
export function PhoneAway({ name, interrupted }: { name: string; interrupted: string }) {
  return <div className={`np-unit ${styles.page}`} role="status">
    <PhoneDock label={name} tone="off"><svg viewBox="0 0 200 200" width="66%" fill="none" stroke="currentColor" strokeWidth="18" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d="M22 40h156v104H22zM66 178h68" /></svg></PhoneDock>
    <div className={styles.side}>
      <h2>Waiting for the TV…</h2>
      <p>Your seat is kept. Keep this page open, no need to scan again.</p>
      {interrupted && <p>{interrupted} can&apos;t continue. You&apos;ll be back in the menu together.</p>}
    </div>
  </div>;
}
