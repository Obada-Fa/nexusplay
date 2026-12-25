"use client";

import type { ReactNode } from "react";
import { Speaker, VolumeBars } from "@/components/volume";
import type { VolumeAction } from "@/lib/sound/level";
import type { SessionState } from "@/types/socket";
import { Mark } from "./dock";
import type { Happening } from "./status";
import { countPlayers, Message } from "./tv-parts";
import styles from "./tv.module.css";

/** Above a game or its rules: the room, what is going on, the volume and how many play. `turned`: somebody just changed the volume. */
export function TvBar({ roomCode, players, now, sound, turned, turn, zoom }: { roomCode: string; players: number; now: Happening; sound: SessionState["sound"]; turned: boolean; turn: (action: VolumeAction) => void; zoom: number }) {
  // Without focus on the button, so ENTER stays with the game.
  const button = (action: VolumeAction, label: string, body: ReactNode) => <button aria-label={label} title={label} onClick={e => { e.currentTarget.blur(); turn(action); }}>{body}</button>;
  return <header className={`np-unit ${styles.bar}`} style={{ zoom }}>
    <Mark className={styles.mark} /><span>{roomCode}</span>
    <span role="status"><Message now={now} room={860} /></span>
    <div className={styles.sound} data-turned={turned}>
      {button("down", "Quieter (-)", "−")}
      {button("mute", sound.muted ? "Sound on (M)" : "Mute (M)", <span className={styles.speaker}><Speaker off={sound.muted} /><VolumeBars {...sound} className={styles.bars} /></span>)}
      {button("up", "Louder (+)", "+")}
    </div>
    <span>{countPlayers(players)}</span>
  </header>;
}
