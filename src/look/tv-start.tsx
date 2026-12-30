"use client";

import type { JoinLink } from "@/lib/join-link";
import { Dock } from "./dock";
import { Qr, u } from "./tv-parts";
import styles from "./tv.module.css";

const X = 1400, R = 350, TOP = 96;

/** Nobody is here yet: one large code to scan, and what to type without a camera. */
export function TvStart({ link, roomCode }: { link: JoinLink | null; roomCode: string }) {
  return <>
    <div className={styles.dock} style={{ top: u(TOP) }}>
      <Dock x={X} r={R} tab={520} text={200} label={["Nexus", "Play"]} tone="paper"><Qr link={link} roomCode={roomCode} size={1.4 * R} /></Dock>
    </div>
    <p className={styles.code} style={{ left: u(X), top: u(TOP + 2 * R + 34), transform: "translateX(-50%)" }}><b>{roomCode}</b>{link?.address}</p>
  </>;
}
