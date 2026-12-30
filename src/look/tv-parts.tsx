"use client";

import { Speaker, VolumeBars } from "@/components/volume";
import type { JoinLink } from "@/lib/join-link";
import type { SessionState } from "@/types/socket";
import { LEAST } from "./fit";
import { firstThatFits, message, type Happening } from "./status";
import { useTextWidth } from "./use-text-width";
import styles from "./tv.module.css";

type Sound = SessionState["sound"];
/** A length on the TV: `n` pixels of a 1920 x 1080 picture. */
export const u = (n: number) => `calc(${n} * var(--np-u))`;
export const countPlayers = (n: number) => `${n} ${n === 1 ? "player" : "players"}`;

/** The speaker, with how loud it is, or crossed out. */
export function Loudness({ sound }: { sound: Sound }) {
  return <span className={styles.speaker}><Speaker off={sound.muted} />{sound.muted ? "Muted" : <VolumeBars {...sound} className={styles.bars} />}</span>;
}
/** `room`: how much of it fits on the line, in units. */
export function Message({ now, room }: { now: Happening; room: number }) {
  const width = useTextWidth();
  return firstThatFits(message(now), room / LEAST, width);
}

/** `size`: with the light edge that belongs to the code. */
export function Qr({ link, roomCode, size }: { link: JoinLink | null; roomCode: string; size?: number }) {
  const side = size && { width: u(size), height: u(size) };
  // eslint-disable-next-line @next/next/no-img-element -- a data: URL made here; next/image has nothing to optimise
  return link ? <img className={styles.qr} src={link.qr} alt={`QR code to join room ${roomCode}`} style={side || undefined} /> : <i className={styles.qr} style={side || undefined} />;
}
