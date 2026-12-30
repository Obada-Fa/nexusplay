"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { HelpText } from "@/components/join-card";
import { copyText } from "@/lib/copy";
import type { useJoinLink } from "@/lib/join-link";
import type { VolumeAction } from "@/lib/sound/level";
import type { SessionState } from "@/types/socket";
import { Loudness, Qr } from "./tv-parts";
import styles from "./tv.module.css";

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <div className={styles.panel} role="dialog" aria-modal="true" aria-label={title}><h2>{title}</h2>{children}</div>;
}

/** The likely causes, and the next address of this computer. Only trying shows which one phones can reach, so the code is here too. */
export function HelpPanel({ join, roomCode, onClose }: { join: ReturnType<typeof useJoinLink>; roomCode: string; onClose: () => void }) {
  const [copied, setCopied] = useState<"" | "ok" | "failed">(""), { link, next } = join;
  const copy = async () => {
    if (!link) return;
    setCopied(await copyText(link.url) ? "ok" : "failed");
    setTimeout(() => setCopied(""), 2000);
  };
  return <Panel title="Phone can't connect?">
    <div className={styles.help}><div><HelpText link={link} /></div><Qr link={link} roomCode={roomCode} /></div>
    <div className={styles.row}>
      {link && link.of > 1 && <button className={styles.button} autoFocus onClick={next}>Try the next address</button>}
      <button className={styles.button} autoFocus={!link || link.of < 2} onClick={copy}>{copied === "ok" ? "Copied" : copied ? "Didn't work" : "Copy link"}</button>
      <Link className={styles.button} href="/join">Use as controller</Link>
      <button className={styles.button} onClick={onClose}>Close</button>
    </div>
  </Panel>;
}

export function SoundPanel({ sound, turn, onClose }: { sound: SessionState["sound"]; turn: (action: VolumeAction) => void; onClose: () => void }) {
  return <Panel title="Sound">
    <Loudness sound={sound} />
    <div className={styles.row}>
      <button className={styles.button} onClick={() => turn("down")}>Quieter</button>
      <button className={styles.button} autoFocus onClick={() => turn("up")}>Louder</button>
      <button className={styles.button} onClick={() => turn("mute")}>{sound.muted ? "Sound on" : "Mute"}</button>
      <button className={styles.button} onClick={onClose}>Close</button>
    </div>
  </Panel>;
}
