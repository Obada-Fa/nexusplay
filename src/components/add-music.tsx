"use client";

import { useEffect, useSyncExternalStore } from "react";
import { choose, claim, drop, retry, uploads, watch, type Upload } from "@/lib/songs/phone";
import type { RhythmScreen } from "@/types/socket";
import styles from "./add-music.module.css";

const NONE: Upload[] = [];
const words = (u: Upload, between: boolean) => u.state === "failed" ? u.why : u.state === "done" ? "On the TV" : u.state === "queued" ? "Waiting"
  : !between ? "Waits until the song is over" : u.state === "asking" ? "Starting…" : u.state === "crowd" ? "Others are sending. Yours is next"
  : u.state === "tv" ? "The TV is making the arrows…" : `Sending ${Math.floor(u.part * 100)}%`;

/** "Add music" on a phone, between songs: the files and how far each one is. */
export function AddMusic({ roomCode, screen }: { roomCode: string; screen: RhythmScreen }) {
  const list = useSyncExternalStore(watch, uploads, () => NONE);
  useEffect(() => { claim(roomCode); }, [roomCode]);
  const between = screen === "songs" || screen === "results" || screen === "remove";
  if (!between && !list.length) return null;
  const busy = list.some(u => u.state === "sending" || u.state === "asking" || u.state === "crowd");
  return <div className={styles.music}>
    {between && <button className={styles.add} onClick={() => choose(roomCode)}>Add music</button>}
    {list.length > 0 && <ul className={styles.list} aria-live="polite">{list.map(u => <li key={u.key} data-state={u.state}>
      <div><b dir="auto">{u.file.name}</b><span>{words(u, between)}</span>{u.state === "sending" && <i style={{ width: `${u.part * 100}%` }} />}</div>
      {u.state === "failed" && u.again && <button onClick={() => retry(u, roomCode)}>Try again</button>}
      {u.state === "queued" || u.state === "asking" || u.state === "crowd" || u.state === "sending" ? <button onClick={() => drop(u)}>Cancel</button>
        : u.state !== "tv" && <button className={styles.close} aria-label="Take off this list" onClick={() => drop(u)}>×</button>}
    </li>)}</ul>}
    {busy && <p className={styles.keep}>Keep your phone on until it is sent.</p>}
  </div>;
}
