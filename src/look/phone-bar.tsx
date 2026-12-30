"use client";

import { useState, type ReactNode } from "react";
import { Speaker, VolumeBars } from "@/components/volume";
import type { VolumeAction } from "@/lib/sound/level";
import type { Mode } from "@/lib/night";
import type { NightStatus, SessionState } from "@/types/socket";
import { Burger, Dot, Sheet } from "./phone-parts";
import { MODES, Token } from "./token";
import styles from "./phone.module.css";

type Person = { id: string; name: string; color: string };
type Open = "" | "menu" | "sound" | "pass" | "scores" | "new" | "mode";

/**
 * Above everything on a phone that has joined, with the panels that belong to it. `main`: this phone has the remote.
 * In a game it is dark and as high as ever; `children` is what the game itself puts there.
 */
export function PhoneBar({ me, roomCode, session, night, main, away, connected, others, turn, onMenu, onInvite, onGive, onEvening, onMode, onLeave, children }: {
  me: Person; roomCode: string; session: SessionState | null; night: NightStatus | null; main: boolean; away: boolean; connected: boolean; others: Person[];
  turn: (action: VolumeAction) => void; onMenu: () => void; onInvite: () => void; onGive: (id: string) => void; onEvening: (action: "new" | "hide" | "show" | "end") => void; onMode: (mode: Mode) => void; onLeave: () => void; children?: ReactNode;
}) {
  const inGame = !away && Boolean(session?.gameName);
  const [open, setOpen] = useState<Open>(""), [was, setWas] = useState(inGame);
  if (was !== inGame) { setWas(inGame); setOpen(""); } // a panel doesn't come back after a game
  const shown = main && connected && session ? open : "", close = () => setOpen("");
  const tokens = night?.mode === "tokens", what = tokens ? "tokens" : "points", other = MODES[tokens ? 0 : 1];
  return <>
    <header className={`${styles.look} ${styles.bar}`} data-game={inGame}>
      {main && session && <button aria-label="Sound of the TV" disabled={!connected} onClick={() => setOpen("sound")}><Speaker off={session.sound.muted || session.sound.blocked} /></button>}
      <span role="status">{!connected ? "Reconnecting…" : tokens && !away ? <b className={styles.balance}><Token />{night.balance} <span>{night.balance === 1 ? "token" : "tokens"}</span></b>
        : inGame && !main ? `${session?.controllerName || "The first player"} has the remote` : ""}</span>
      {children}
      {main ? <button aria-label="Menu" disabled={!connected} onClick={() => inGame ? onMenu() : setOpen("menu")}>{inGame && !tokens && "Menu"}<Burger /></button>
        : !inGame && <button onClick={onLeave}>Leave</button>}
    </header>
    {shown === "menu" && <Sheet title={`Room ${roomCode}`} onClose={close}>
      <p className={styles.who} style={{ justifyContent: "start" }}><Dot color={me.color} />{me.name}</p>
      <button className={styles.button} onClick={() => { onInvite(); close(); }}>Show the QR code</button>
      <button className={styles.button} onClick={() => setOpen("scores")}>Scores</button>
      {others.length > 0 && <button className={styles.button} onClick={() => setOpen("pass")}>Pass the remote</button>}
      <button className={styles.button} onClick={onLeave}>Leave</button>
      <button className={styles.button} autoFocus onClick={close}>Close</button>
    </Sheet>}
    {shown === "pass" && <Sheet title="Who gets the remote?" onClose={close}>
      {others.map(p => <button key={p.id} className={`${styles.button} ${styles.who}`} onClick={() => { onGive(p.id); close(); }}><Dot color={p.color} />{p.name}</button>)}
      <button className={styles.button} autoFocus onClick={close}>Keep it</button>
    </Sheet>}
    {shown === "sound" && session && <Sheet title="Sound" onClose={close}>
      {session.sound.blocked && <p>{BLOCKED}</p>}
      <div className={styles.louder}><button className={styles.button} aria-label="Quieter" onClick={() => turn("down")}>−</button><VolumeBars {...session.sound} className={styles.bars} /><button className={styles.button} aria-label="Louder" onClick={() => turn("up")}>+</button></div>
      <button className={styles.button} onClick={() => turn("mute")}>{session.sound.muted ? "Sound on" : "Mute"}</button>
      <button className={styles.button} autoFocus onClick={close}>Close</button>
    </Sheet>}
    {shown === "scores" && session && <Sheet title="Scores" onClose={close}>
      <p>{session.evening.games ? `${session.evening.games} ${session.evening.games === 1 ? "game" : "games"} this evening. ${session.evening.hidden ? `The ${what} are hidden on the TV.` : `The ${what} are on the TV.`}` : tokens ? "It is Token Night. No games yet." : "No points yet. They come after the first game."}</p>
      <button className={styles.button} onClick={() => { onEvening(session.evening.hidden ? "show" : "hide"); close(); }}>{session.evening.hidden ? "Show it on the TV" : "Hide it on the TV"}</button>
      {tokens && <button className={styles.button} disabled={!session.evening.games} onClick={() => { onEvening("end"); close(); }}>End the night: who won?</button>}
      {night?.mode && <button className={styles.button} onClick={() => setOpen("mode")}>Change to {other.name}</button>}
      <button className={styles.button} disabled={!session.evening.games} onClick={() => setOpen("new")}>Start a new evening</button>
      <button className={styles.button} autoFocus onClick={close}>Close</button>
    </Sheet>}
    {shown === "new" && <Sheet title="Start a new evening?" onClose={close}>
      <p>Everybody&apos;s {what} are gone, and you choose again how you play. This can&apos;t be undone.</p>
      <button className={styles.button} autoFocus onClick={close}>Cancel</button>
      <button className={styles.button} onClick={() => { onEvening("new"); close(); }}>Yes, start again</button>
    </Sheet>}
    {shown === "mode" && <Sheet title={`Change to ${other.name}?`} onClose={close}>
      <p>{other.about}</p><p>The score starts from the beginning: everybody&apos;s {what} are gone. This can&apos;t be undone.</p>
      <button className={styles.button} autoFocus onClick={close}>Cancel</button>
      <button className={styles.button} onClick={() => { onMode(other.mode); close(); }}>Yes, change</button>
    </Sheet>}
  </>;
}
export const BLOCKED = "Sound is off. Press a key or click on the TV.";
