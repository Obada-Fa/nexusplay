"use client";

import { getSocket } from "@/lib/socket";
import { GAMES } from "@/lib/games";
import { EveningButton } from "@/components/evening-board";
import { SwipeArea } from "@/components/swipe-area";
import type { Player, SessionState } from "@/types/socket";
import styles from "./swipe-area.module.css";

/** The main remote in the game menu: swipe to the next or the last game, tap to start it. */
export function GalleryRemote({ player, roomCode, galleryIndex, interrupted, evening }: { player: Player; roomCode: string; galleryIndex: number; interrupted: string; evening: SessionState["evening"] }) {
  const index = GAMES[galleryIndex] ? galleryIndex : 0, game = GAMES[index];
  return <div className={styles.screen}>
    <div className={styles.head}><i style={{ background: player.color }} /><span>{player.name}</span><small>R{roomCode}</small><EveningButton roomCode={roomCode} evening={evening} /></div>
    {interrupted && <p className={styles.warn}>The TV is back, but {interrupted} was stopped. Everyone kept their seat.</p>}
    <SwipeArea screen="games" dirs={["left", "right"]} names={{ left: "Previous game", right: "Next game", ok: "Start the game" }}
      label="Game menu. Swipe left or right or use the arrow keys to choose, tap or press Enter to start."
      press={key => { if (key === "ok") getSocket().emit("gallery_select", { roomCode }); else if (key === "left" || key === "right") getSocket().emit("gallery_navigate", { roomCode, direction: key }); }}>
      <p className={styles.kicker}>Choose a game</p>
      <p className={styles.name}>{game.name}</p>
      <div className={styles.bar} style={{ ["--game" as string]: game.color }} />
      <p className={styles.count}>{index + 1} of {GAMES.length}</p>
      <p className={styles.how} aria-hidden>Swipe to choose, tap to start<span>Keep your finger down to go on</span></p>
    </SwipeArea>
  </div>;
}
