"use client";

import type { JoinLink } from "@/lib/join-link";
import type { VolumeAction } from "@/lib/sound/level";
import type { SessionState } from "@/types/socket";
import { Mark } from "./dock";
import { message, type Happening } from "./status";
import { CornerQr, Loudness, Message } from "./tv-parts";
import styles from "./tv.module.css";

/**
 * Over a game in the console's look (grounds.ts): the mark, which opens the menu, the room code and the QR code, always top right.
 * Only while there is something to say, a card beside them says it: the volume when somebody turns it, a lost phone, no sound.
 */
export function TvCorner({ roomCode, link, now, sound, turned, paused, narrow, low = false, dark = false, turn, onMenu }: {
  roomCode: string; link: JoinLink | null; now: Happening; sound: SessionState["sound"]; turned: boolean; paused: boolean;
  /** The middle belongs to the score: the card stands left of it, in two short lines instead of a long one. */ narrow: boolean;
  /** The top belongs to the game: the card stands under the room code. */ low?: boolean;
  /** The game is dark there: light letters. */ dark?: boolean;
  turn: (action: VolumeAction) => void; onMenu: () => void;
}) {
  // A click leaves no focus behind, so ENTER stays with the game.
  const press = (act: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => { if (e.detail) e.currentTarget.blur(); act(); };
  return <div className={styles.corner} data-narrow={narrow} data-low={low} data-dark={dark}>
    <div role="status" className={styles.say}>{turned || message(now).length > 0 ? <span>{turned ? <Loudness sound={sound} /> : <Message now={now} room={narrow ? 1000 : 1160} />}</span> : null}</div>
    {/* The pause menu says how loud it is all the time, and a mouse can change it there. */}
    {paused && <div className={styles.turn}>
      <button aria-label="Quieter (-)" onClick={press(() => turn("down"))}>−</button>
      <button aria-label={sound.muted ? "Sound on (M)" : "Mute (M)"} onClick={press(() => turn("mute"))}><Loudness sound={sound} /></button>
      <button aria-label="Louder (+)" onClick={press(() => turn("up"))}>+</button>
    </div>}
    <button className={styles.sign} aria-label={`Menu, room ${roomCode}`} title="Menu (Esc)" disabled={paused} onClick={press(onMenu)}><Mark className={styles.mark} outline={24} /><span>{roomCode}</span></button>
    <CornerQr link={link} roomCode={roomCode} />
  </div>;
}
