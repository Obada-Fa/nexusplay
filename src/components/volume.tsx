"use client";

import { useState } from "react";
import { LOUDEST, type VolumeAction } from "@/lib/sound/level";
import type { SessionState } from "@/types/socket";
import styles from "./volume.module.css";

type Sound = SessionState["sound"];
export function Speaker({ off, size = 22 }: { off: boolean; size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />{off ? <path d="M16 9.5l5 5m0-5l-5 5" /> : <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />}
  </svg>;
}
export function VolumeBars({ volume, muted }: Pick<Sound, "volume" | "muted">) {
  return <span className={styles.bars} data-muted={muted} role="img" aria-label={muted ? "Sound is muted" : `Volume ${volume} of ${LOUDEST}`}>{Array.from({ length: LOUDEST }, (_, i) => <i key={i} data-on={i < volume} style={{ height: `${35 + i * 7}%` }} />)}</span>;
}
/** In the top bar of the shared screen, in every game. Keys: M, + and -. */
export function TvVolume({ sound, turn }: { sound: Sound; turn: (action: VolumeAction) => void }) {
  // Without focus on the button, so ENTER keeps starting games.
  const button = (action: VolumeAction, label: string, body: React.ReactNode) => <button aria-label={label} title={label} onClick={e => { e.currentTarget.blur(); turn(action); }}>{body}</button>;
  return <div className={styles.tv} data-muted={sound.muted}>
    {button("mute", sound.muted ? "Sound on (M)" : "Mute (M)", <Speaker off={sound.muted} size={18} />)}
    {sound.muted && <b>MUTED</b>}
    {button("down", "Quieter (-)", "−")}<VolumeBars {...sound} />{button("up", "Louder (+)", "+")}
  </div>;
}
/** On the main remote: a button in the top bar that opens a small panel. The game goes on meanwhile. */
export function PhoneVolume({ sound, turn, disabled }: { sound: Sound; turn: (action: VolumeAction) => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    <button className={styles.open} aria-label="Sound of the TV" disabled={disabled} onClick={() => setOpen(true)}><Speaker off={sound.muted || sound.blocked} /></button>
    {open && !disabled && <div className="session-overlay" role="dialog" aria-modal="true" aria-label="Sound of the TV" onClick={() => setOpen(false)}>
      <div className="session-panel" onClick={e => e.stopPropagation()}>
        <h2 className="text-2xl font-bold">Sound of the TV</h2>
        <VolumeRow sound={sound} turn={turn} />
        <button autoFocus onClick={() => setOpen(false)}>Done</button>
      </div>
    </div>}
  </>;
}
export function VolumeRow({ sound, turn }: { sound: Sound; turn: (action: VolumeAction) => void }) {
  return <div className={styles.row}>
    {sound.blocked && <p>The TV&apos;s browser keeps sound off until somebody presses a key or clicks on the TV once.</p>}
    <div><button aria-label="Quieter" onClick={() => turn("down")}>−</button><VolumeBars {...sound} /><button aria-label="Louder" onClick={() => turn("up")}>+</button></div>
    <button onClick={() => turn("mute")}>{sound.muted ? "Sound on" : "Mute"}</button>
  </div>;
}
