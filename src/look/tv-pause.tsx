"use client";

import { useEffect, useRef } from "react";
import type { GameInfo, RemoteCommand, SessionState } from "@/types/socket";
import { Dock } from "./dock";
import { GameSymbol } from "./game-symbol";
import { ENDS, entriesOf, question } from "./pause";
import { u } from "./tv-parts";
import styles from "./tv.module.css";

/** Over the game that stands still. `bar`: the height of the bar above it in px, 0 for a game without one. The volume is in the bar, or in the corner. */
export function TvPause({ state, game, command, bar }: { state: SessionState; game?: GameInfo; command: (action: RemoteCommand) => void; bar: number }) {
  // The focus goes along with the choice, or two buttons look chosen. On a question it starts on "Cancel", and the arrows
  // go between the two, so a remote without Tab can say yes; Enter presses the button that has the focus.
  const list = useRef<HTMLDivElement>(null), asked = question(state.confirm), asking = asked !== null;
  useEffect(() => { list.current?.querySelectorAll("button")[asking ? 0 : state.menuIndex]?.focus(); }, [asking, state.menuIndex]);
  useEffect(() => {
    if (!asking) return;
    const key = (e: KeyboardEvent) => {
      if (!e.key.startsWith("Arrow") || e.repeat) return;
      e.preventDefault();
      const [cancel, yes] = list.current?.querySelectorAll("button") ?? [];
      (document.activeElement === cancel ? yes : cancel)?.focus();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [asking]);
  return <div className={`np-unit ${styles.home} ${bar ? styles.under : ""} ${styles.over}`} style={{ ["--bar" as string]: `${bar}px` }} role="dialog" aria-modal="true" aria-label="Game paused">
    <div className={styles.view}>
      <h2 className={styles.title} style={{ fontSize: u(110) }}>{asked?.title ?? state.gameName}</h2>
      <div className={styles.dock} style={{ top: u(240) }}><Dock x={850} r={190} tab={270} text={150} label="Paused">{game && <span className={styles.symbol}><GameSymbol id={game.id} name={game.name} /></span>}</Dock></div>
      <div className={styles.entries} ref={list}>
        {asked ? <><button onClick={() => command("cancel")}>Cancel</button><button onClick={() => command("confirm")}>{asked.yes}</button></>
          : entriesOf(state).map(([action, text]) => <button key={action} onClick={() => command(action)}>{text}</button>)}
      </div>
      {asked && <p className={styles.why} style={{ top: u(690) }}>{ENDS}</p>}
    </div>
  </div>;
}

/** The same room was opened in another window of this browser. */
export function TvMoved({ roomCode, onBack }: { roomCode: string; onBack: () => void }) {
  return <div className={`${styles.home} ${styles.over}`} role="dialog" aria-modal="true" aria-label="Room open in another window">
    <div className={styles.panel}>
      <h2>Room {roomCode} is open in another window</h2>
      <p>Only one screen can show it. The players stay seated.</p>
      <div className={styles.row}><button className={styles.button} autoFocus onClick={onBack}>Use this screen instead</button></div>
    </div>
  </div>;
}
