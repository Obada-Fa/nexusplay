"use client";

import { useEffect, useRef, useState } from "react";
import { RULES, RULES_SECONDS } from "@/lib/rules";
import type { GameInfo } from "@/types/socket";
import { Dock } from "./dock";
import { GameSymbol } from "./game-symbol";
import { Hands } from "./hands";
import { u } from "./tv-parts";
import styles from "./tv.module.css";

/** Before a game. `rules`: which of RULES (`rulesOf`). Leaves by itself; `held` stops the clock while the menu is open. `bar`: there is one above it. The bottom right corner stays free for the QR code. */
export function TvRules({ game, rules, players, held, bar, onDone }: { game: GameInfo; rules: string; players: number; held: boolean; bar: boolean; onDone: (skipped: boolean) => void }) {
  const [left, setLeft] = useState(RULES_SECONDS), heldRef = useRef(held), done = useRef(onDone);
  useEffect(() => { heldRef.current = held; done.current = onDone; }, [held, onDone]);
  useEffect(() => {
    let last = performance.now(), rest = RULES_SECONDS * 1000;
    const timer = setInterval(() => {
      const now = performance.now();
      if (!heldRef.current) rest -= Math.min(1000, now - last); // a sleeping TV doesn't eat the time
      last = now; setLeft(Math.max(0, Math.ceil(rest / 1000)));
      if (rest <= 0) { clearInterval(timer); done.current(false); }
    }, 100);
    const key = (e: KeyboardEvent) => { if (!heldRef.current && !e.repeat && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); done.current(true); } };
    window.addEventListener("keydown", key);
    return () => { clearInterval(timer); window.removeEventListener("keydown", key); };
  }, []);
  return <section className={`np-unit ${styles.home} ${bar ? styles.under : ""}`} aria-label={`How to play ${game.name}`} onClick={() => { if (!held) onDone(true); }}>
    <div className={styles.view}>
      <div className={styles.dock} style={{ top: u(50) }}><Dock x={850} r={190} tab={270} text={120} label={game.name}><span className={styles.symbol}><GameSymbol id={game.id} name={game.name} /></span></Dock></div>
      <ul className={styles.lines}>{RULES[rules].lines(players).map(line => <li key={line}>{line}</li>)}</ul>
      <Hands game={game} className={styles.phone} words={styles.hands} />
      <p className={styles.starts}>Starts in <b>{left}</b></p>
    </div>
  </section>;
}
