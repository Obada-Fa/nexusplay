"use client";

import { useCallback, useEffect } from "react";
import { getSocket } from "@/lib/socket";
import type { Player, SlitherStatus } from "@/types/socket";
import { Halves } from "./halves";
import paint from "./paint-phone.module.css";
import styles from "./slither-phone.module.css";

/**
 * Only a controller: points, places and time are on the TV. `dead`: a crash is told at once, before the next status.
 * `main`: this is the main remote; only it may end the game. `data-paint`: the bar above gets the player's colour as well (look/phone.module.css).
 */
export function SlitherPhone({ player, roomCode, status, dead, main }: { player: Player; roomCode: string; status: SlitherStatus | null; dead: boolean; main: boolean }) {
  const colour = { "data-paint": true, style: { background: player.color } }, again = () => getSocket().emit("respawn_request", { roomCode });

  if (status?.phase === "finished") return <div className={paint.page} {...colour}>
    <h2 className={paint.wide}>Round over</h2>
    <button className={paint.again} disabled={status.again > 0} onClick={again}>{status.again ? `Play again in ${status.again}` : "Play again"}</button>
  </div>;

  if (dead) return <div className={`${paint.page} ${styles.dead}`} {...colour}>
    <h2 className={paint.wide}>You crashed!</h2>
    <button className={paint.again} disabled={!status || status.cooldown > 0} onClick={again}>{status?.cooldown ? `Back in ${status.cooldown}` : "Back into the game"}</button>
    {main && <button className={styles.lobby} onClick={() => getSocket().emit("gallery_back", { roomCode })}>Return to lobby</button>}
  </div>;

  return <div className={`${paint.pad} ${styles.pad}`} {...colour}><Controls roomCode={roomCode} /></div>;
}

/** Steer anywhere on the left, boost anywhere on the right. Keyboards work too: arrows or WASD, and Space or Shift. */
function Controls({ roomCode }: { roomCode: string }) {
  // A snake never stops: without a thumb it goes on straight ahead.
  const steer = useCallback((angle: number | null) => { if (angle !== null) getSocket().emit("steer", { roomCode, angle }); }, [roomCode]);
  const boost = useCallback((down: boolean) => { getSocket().emit(down ? "boost_start" : "boost_end", { roomCode }); }, [roomCode]);
  useEffect(() => {
    const keys = new Set<string>();
    const update = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", " ", "shift"].includes(key)) return;
      event.preventDefault();
      if (event.type === "keydown") keys.add(key); else keys.delete(key);
      const x = Number(keys.has("d") || keys.has("arrowright")) - Number(keys.has("a") || keys.has("arrowleft"));
      const y = Number(keys.has("s") || keys.has("arrowdown")) - Number(keys.has("w") || keys.has("arrowup"));
      if (x || y) steer(Math.atan2(y, x));
      if (key === " " || key === "shift") boost(keys.has(" ") || keys.has("shift"));
    };
    const clear = () => { keys.clear(); boost(false); };
    window.addEventListener("keydown", update); window.addEventListener("keyup", update); window.addEventListener("blur", clear); document.addEventListener("visibilitychange", clear);
    return () => { clear(); window.removeEventListener("keydown", update); window.removeEventListener("keyup", update); window.removeEventListener("blur", clear); document.removeEventListener("visibilitychange", clear); };
  }, [steer, boost]);
  return <Halves label="Boost" steer={steer} press={boost} />;
}
