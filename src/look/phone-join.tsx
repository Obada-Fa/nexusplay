"use client";

import Link from "next/link";
import { useRef, type KeyboardEvent } from "react";
import { Mark } from "./dock";
import { PhoneDock } from "./phone-parts";
import styles from "./phone.module.css";

/** Name and room code. `busy`: what the button says while it waits. `note`: about the connection, when there is something to say. */
export function PhoneJoin({ name, code, busy, blocked, error, note, onName, onCode, onJoin, unreachable }: {
  name: string; code: string; busy: string; blocked: boolean; error: string; note: string;
  onName: (name: string) => void; onCode: (code: string) => void; onJoin: () => void; /** Shown instead of the form. */ unreachable?: React.ReactNode;
}) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]), digits = Array.from({ length: 4 }, (_, i) => code[i] ?? "");
  const change = (i: number, value: string) => {
    if (!/^\d?$/.test(value)) return;
    onCode(digits.map((digit, n) => n === i ? value : digit).join(""));
    if (value && i < 3) boxes.current[i + 1]?.focus();
  };
  const key = (e: KeyboardEvent, i?: number) => {
    if (e.key === "Enter") onJoin();
    else if (e.key === "Backspace" && i && !digits[i]) boxes.current[i - 1]?.focus();
  };
  return <main className={`np-unit ${styles.look} ${styles.unit} ${styles.join}`} data-np="phone">
    <div className={styles.head}><span className={styles.logo}><Mark />Nexus Play</span><Link className={styles.link} href="/host">Use as host</Link></div>
    <div className={styles.hello}><PhoneDock small label={["Nexus", "Play"]}><svg viewBox="0 0 200 200" width="74%" fill="var(--np-paper)" aria-hidden><g transform="rotate(12 100 100)"><rect x="58" y="20" width="84" height="160" rx="16" /><path d="M72 42h56v98h-56z" fill="var(--np-ink)" /><circle cx="100" cy="160" r="8" fill="var(--np-ink)" /></g></svg></PhoneDock></div>
    {unreachable ? <div className={styles.form}>{unreachable}</div> : <div className={styles.form}>
      <label>Your name<input type="text" maxLength={16} placeholder="Player" autoComplete="nickname" enterKeyHint="go" value={name} onChange={e => onName(e.target.value)} onKeyDown={key} /></label>
      <fieldset><legend>Code on the TV</legend><div className={styles.digits}>{digits.map((digit, i) => <input key={i} ref={el => { boxes.current[i] = el; }} type="text" inputMode="numeric" pattern="\d" maxLength={1} aria-label={`Digit ${i + 1}`}
        value={digit} onChange={e => change(i, e.target.value)} onKeyDown={e => key(e, i)} onFocus={e => e.target.select()} />)}</div></fieldset>
      {error ? <p className={styles.error} role="alert">{error}</p> : note && <p role="status">{note}</p>}
      <button className={`${styles.button} ${styles.main}`} disabled={blocked || Boolean(busy) || code.length !== 4} onClick={onJoin}>{busy || "Join"}</button>
    </div>}
  </main>;
}
