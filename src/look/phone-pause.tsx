"use client";

import { useState } from "react";
import { SwipeArea } from "@/components/swipe-area";
import { Speaker, VolumeBars } from "@/components/volume";
import type { VolumeAction } from "@/lib/sound/level";
import { pauseStep, type Choice } from "@/lib/swipe-menu";
import type { GameInfo, RemoteCommand, SessionState } from "@/types/socket";
import { GameSymbol } from "./game-symbol";
import { ENDS, entriesOf, question } from "./pause";
import { BLOCKED } from "./phone-bar";
import { PhoneDock } from "./phone-parts";
import styles from "./phone.module.css";

/** The game stands still. The main remote swipes through the menu that is on the TV; the others see who has it. */
export function PhonePause({ state, game, main, command, turn, onInvite }: { state: SessionState; game?: GameInfo; main: boolean; onInvite: () => void; command: (action: RemoteCommand) => void; turn: (action: VolumeAction) => void }) {
  return <div className={`np-unit ${styles.look} ${styles.unit} ${styles.pause}`} role="dialog" aria-modal="true" aria-label="Game paused">
    {/* A fresh one for every question, so it always starts on "Cancel". */}
    {main ? <Menu key={state.confirm ?? "menu"} state={state} game={game} command={command} turn={turn} onInvite={onInvite} />
      : <div className={styles.page}><Paused game={game} /><div className={styles.side}><h2>{state.controllerName || "The TV"} has the remote.</h2></div></div>}
  </div>;
}
const Paused = ({ game }: { game?: GameInfo }) => <PhoneDock small label="Paused">{game && <span style={{ width: "64%", color: "var(--np-paper)", ["--cut" as string]: "var(--np-ink)" }}><GameSymbol id={game.id} name={game.name} /></span>}</PhoneDock>;

function Menu({ state, game, command, turn, onInvite }: { onInvite: () => void; state: SessionState; game?: GameInfo; command: (action: RemoteCommand) => void; turn: (action: VolumeAction) => void }) {
  const [choice, setChoice] = useState<Choice>("cancel"), asked = question(state.confirm), { sound } = state;
  const entry = (text: string, on: boolean) => <li key={text} data-on={on} aria-current={on || undefined}>{text}</li>;
  return <>
    <SwipeArea focus screen={`pause:${state.confirm}`} dirs={["up", "down", "left", "right"]}
      names={asked ? { up: "Cancel", down: asked.yes, ok: "OK" } : { up: "Entry above", down: "Entry below", left: "Quieter", right: "Louder", ok: "OK" }}
      label={asked ? `${asked.title} Swipe or use the arrow keys to choose, tap or press Enter for OK.` : "Game menu. Swipe up or down to choose, left or right for the volume, tap for OK."}
      press={key => { const step = pauseStep(asked !== null, choice, key); if (step.command) command(step.command); if (step.turn) turn(step.turn); if (step.choice) setChoice(step.choice); }}>
      <div className={`${styles.page} ${styles.menu}`}>
        <Paused game={game} />
        <div className={styles.side}>
          {asked && <><h2>{asked.title}</h2><p>{ENDS}</p></>}
          <ul className={styles.choices}>{asked ? [entry("Cancel", choice === "cancel"), entry(asked.yes, choice === "confirm")] : entriesOf(state).map(([, text], i) => entry(text, state.menuIndex === i))}</ul>
          <p aria-hidden>{asked ? "Swipe up or down, then tap." : sound.blocked ? BLOCKED : <>Swipe up or down, then tap.<br />Left or right: volume.</>}</p>
        </div>
      </div>
    </SwipeArea>
    {!asked && <div className={styles.foot}>
      <span><Speaker off={sound.muted || sound.blocked} /><VolumeBars {...sound} className={styles.bars} /></span>
      <button className={styles.button} onClick={() => turn("mute")}>{sound.muted ? "Sound on" : "Mute"}</button>
      <button className={`${styles.button} ${styles.wide}`} onClick={onInvite}>Show the QR code</button>
    </div>}
  </>;
}
