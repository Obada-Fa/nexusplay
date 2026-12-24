"use client";

import { useEffect, useRef, useState } from "react";
import { GameIcon } from "@/components/game-icons";
import { ThumbPicture } from "@/components/thumb-picture";
import { RULES, RULES_SECONDS } from "@/lib/rules";
import type { GameInfo } from "@/types/socket";
import styles from "./rules-card.module.css";

const LOGO: Record<string, [string, string]> = { snake: ["slither", "play."], dash: ["Dash", "Zone"], pong: ["Pong", "Arena"], polarbash: ["Polar", "Bash"], worms: ["Worm", "Blitz"], rhythm: ["Arrow", "Jam"], tower: ["Tower", "Tumble"], ghost: ["Ghost ", "House"], dots: ["Dot ", "World"] };
function Logo({ game }: { game: string }) { const [a, b] = LOGO[game]; return <>{a}<span>{b}</span></>; }
function Hands({ game }: { game: string }) {
  const { left, middle, right } = RULES[game];
  return <figcaption className={styles.hands}>{[left, middle, right].map(text => text && <span key={text}>{text}</span>)}</figcaption>;
}

/** On the shared screen before a game. Leaves by itself; `held` stops the clock while the menu is open. The bottom right corner stays free for the QR code. */
export function RulesCard({ game, players, lead, held, zoom, backdrop, onDone }: { game: GameInfo; players: number; lead: string; held: boolean; zoom: number; backdrop: string; onDone: (skipped: boolean) => void }) {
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
  return <section className={`${styles.card} ${styles.look}`} data-game={game.id} style={{ ["--gc" as string]: game.color }} aria-label={`How to play ${game.name}`} onClick={() => { if (!held) onDone(true); }}>
    <div className={styles.backdrop} style={{ backgroundImage: `url(${backdrop})` }} />
    <div className={styles.inside} style={{ zoom }}>
      <header><GameIcon id={game.id} size={76} /><h1><Logo game={game.id} /></h1></header>
      <ol className={styles.lines}>{RULES[game.id].lines(players).map((line, i) => <li key={line}><b>{i + 1}</b><span>{line}</span></li>)}</ol>
      <figure className={styles.phone}><ThumbPicture game={game.id} /><Hands game={game.id} /></figure>
      <footer><div className={styles.time}><i key={game.id} data-held={held} style={{ animationDuration: `${RULES_SECONDS}s` }} /></div><p>Starts by itself in <b>{left}</b> · {lead ? <><b>{lead}</b> can start now</> : "ENTER starts now"}</p></footer>
    </div>
  </section>;
}

/** The same moment on every phone: your controls, big, and nothing to press by accident. */
export function RulesPhone({ game, lead, onStart }: { game: GameInfo; lead: string | null; onStart: () => void }) {
  // The Start button of the menu was in the same place: a double tap may not skip the card.
  const [armed, setArmed] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setArmed(true), 700); return () => clearTimeout(timer); }, []);
  return <div className={`${styles.mine} ${styles.look}`} data-game={game.id} style={{ ["--gc" as string]: game.color }}>
    <h1><Logo game={game.id} /></h1>
    <figure><ThumbPicture game={game.id} /><Hands game={game.id} /></figure>
    <div className={styles.below}>
      <p>The rules are on the TV. The game starts by itself.</p>
      {lead ? <p>{lead} can start it now.</p> : <button disabled={!armed} onClick={onStart}>Start now</button>}
    </div>
  </div>;
}
