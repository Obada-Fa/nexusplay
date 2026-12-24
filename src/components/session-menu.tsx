"use client";
import { useEffect, useRef, useState } from "react";
import type { RemoteCommand, SessionState } from "@/types/socket";
import type { VolumeAction } from "@/lib/sound/level";
import { VolumeBars, VolumeRow } from "@/components/volume";
import { SwipeArea } from "@/components/swipe-area";
import { pauseStep, type Choice } from "@/lib/swipe-menu";
import styles from "./swipe-area.module.css";

const ITEMS = ["Resume", "Restart game", "Return to lobby"];
type Props = { turn: (action: VolumeAction) => void; zoom?: number; state: SessionState; enabled: boolean; command: (action: RemoteCommand) => void; swipe?: boolean };

/** `swipe`: the main remote's phone, which swipes through the menu. The TV and everybody else get the buttons. */
export function SessionMenu({ state, enabled, command, turn, zoom = 1, swipe = false }: Props) {
  // Arrows go between Cancel and Confirm, so a remote without Tab can say yes; Enter presses the button that has the focus.
  const cancel = useRef<HTMLButtonElement>(null), confirm = useRef<HTMLButtonElement>(null), asking = !swipe && enabled && state.paused && state.confirm !== null;
  useEffect(() => {
    if (!asking) return;
    const key = (e: KeyboardEvent) => {
      if (!e.key.startsWith("Arrow") || e.repeat) return;
      e.preventDefault();
      (document.activeElement === cancel.current ? confirm : cancel).current?.focus();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [asking]);
  // The focus goes along with the choice, or two buttons look chosen.
  const chosen = useRef<HTMLButtonElement>(null), choosing = !swipe && state.paused && enabled && state.confirm === null;
  useEffect(() => { if (choosing) chosen.current?.focus(); }, [choosing, state.menuIndex]);
  if (!state.paused) return null;
  // A fresh one for every question, so it always starts on "Cancel".
  if (swipe && enabled) return <SwipeMenu key={state.confirm ?? "menu"} state={state} command={command} turn={turn} />;
  return <div className="session-overlay" role="dialog" aria-modal="true" aria-label="Game paused">
    <div className="session-panel" style={{ zoom }}>
      <p className="text-xs uppercase tracking-widest text-violet-300">{state.gameName} · Paused</p>
      <h2 className="text-2xl font-bold">{state.confirm ? `${state.confirm === "restart" ? "Restart game" : "Return to lobby"}?` : "Game menu"}</h2>
      {!enabled ? <p>{state.controllerName || "The host"} controls this menu.</p> : state.confirm ? <>
        <p>This ends the current game for everyone.</p>
        <button ref={cancel} autoFocus onClick={() => command("cancel")}>Cancel</button>
        <button ref={confirm} onClick={() => command("confirm")}>Confirm {state.confirm === "restart" ? "restart" : "return to lobby"}</button>
      </> : <>
        {(["resume", "restart", "lobby"] as const).map((action, i) => <button ref={state.menuIndex === i ? chosen : undefined} className={state.menuIndex === i ? "selected" : ""} key={action} onClick={() => command(action)}>{ITEMS[i]}</button>)}
        <div className="flex gap-2"><button aria-label="Previous menu item" onClick={() => command("up")}>↑</button><button onClick={() => command("select")}>Select</button><button aria-label="Next menu item" onClick={() => command("down")}>↓</button></div>
        <VolumeRow sound={state.sound} turn={turn} />
      </>}
    </div>
  </div>;
}

function SwipeMenu({ state, command, turn }: Pick<Props, "state" | "command" | "turn">) {
  const [choice, setChoice] = useState<Choice>("cancel"), asking = state.confirm !== null, { sound } = state;
  const what = state.confirm === "restart" ? "Restart game" : "Return to lobby";
  return <div className={`${styles.pause} ${styles.split}`} role="dialog" aria-modal="true" aria-label="Game paused">
    <div className={styles.side}>
      <p className={styles.head}>{state.gameName} · Paused</p>
      {!asking && <div className={`${styles.sound} ${styles.foot}`}>
        {sound.blocked && <p>The TV&apos;s browser keeps sound off until somebody presses a key or clicks on the TV once.</p>}
        <span>TV sound <VolumeBars {...sound} /></span>
        <button onClick={() => turn("mute")}>{sound.muted ? "Sound on" : "Mute"}</button>
      </div>}
    </div>
    <SwipeArea focus screen={`pause:${state.confirm}`} dirs={["up", "down", "left", "right"]}
      names={asking ? { up: "Cancel", down: `Yes, ${what.toLowerCase()}`, ok: "OK" } : { up: "Entry above", down: "Entry below", left: "Quieter", right: "Louder", ok: "OK" }}
      label={asking ? `${what}? Swipe or use the arrow keys to choose, tap or press Enter for OK.` : "Game menu. Swipe up or down to choose, left or right for the volume, tap for OK."}
      press={key => { const step = pauseStep(asking, choice, key); if (step.command) command(step.command); if (step.turn) turn(step.turn); if (step.choice) setChoice(step.choice); }}>
      {asking ? <>
        <h2 className={styles.title}>{what}?</h2>
        <p className={styles.note}>This ends the current game for everyone.</p>
        <ul className={`${styles.list} ${styles.choices}`}>
          <li data-on={choice === "cancel"} aria-current={choice === "cancel" || undefined}>Cancel</li>
          <li data-on={choice === "confirm"} aria-current={choice === "confirm" || undefined}>Yes, {what.toLowerCase()}</li>
        </ul>
        <p className={styles.how} aria-hidden>Swipe to choose, tap for OK</p>
      </> : <>
        <ul className={styles.list}>{ITEMS.map((item, i) => <li key={item} data-on={state.menuIndex === i} aria-current={state.menuIndex === i || undefined}>{item}</li>)}</ul>
        <p className={styles.how} aria-hidden>Swipe to choose, tap for OK<span>Left, right: volume of the TV</span></p>
      </>}
    </SwipeArea>
  </div>;
}
