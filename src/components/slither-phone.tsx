"use client";

import { useCallback, useEffect } from "react";
import { getSocket } from "@/lib/socket";
import { ITEMS, SHOP, type Item } from "@/lib/slither/engine";
import type { Player, SlitherStatus } from "@/types/socket";
import { Halves } from "./halves";
import paint from "./paint-phone.module.css";
import styles from "./slither-phone.module.css";

/** What the shop sells, as a picture of 24 x 24. */
const PICTURES: Record<Item, React.ReactNode> = {
  gun: <path d="M2 7h20v5h-9l-1.2 3.5H8.4L7.2 20H2z" />,
  wheels: <path fillRule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 4.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zm0 3a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z" />,
  shield: <path d="M12 2l8.5 3v6.2c0 5-3.4 8.7-8.5 10.8-5.1-2.1-8.5-5.8-8.5-10.8V5z" />,
  magnet: <path d="M4 3h5.5v9.5a2.5 2.5 0 0 0 5 0V3H20v9.5a8 8 0 0 1-16 0zM4 3h5.5v3H4zm10.5 0H20v3h-5.5z" />,
  mines: <path d="M12 5.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM11 1h2v4h-2zm0 18h2v4h-2zM1 11h4v2H1zm18 0h4v2h-4zM4.2 5.6l1.4-1.4 2.5 2.5-1.4 1.4zm11.7 11.7l1.4-1.4 2.5 2.5-1.4 1.4zm-11.7 1.1l2.5-2.5 1.4 1.4-2.5 2.5zM15.9 6.7l2.5-2.5 1.4 1.4-2.5 2.5z" />,
};

/**
 * A controller: points, places and time are on the TV. `dead`: a crash is told at once, before the next status.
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

  const spare = status?.spare ?? 0, buy = (item: Item) => getSocket().emit("slither_buy", { roomCode, item });
  return <div className={`${paint.pad} ${styles.pad}`} {...colour}>
    {/* The shop is always open: one tap, and the snake pays with that many pieces of its tail. */}
    <div className={styles.shop} aria-label="Shop: you pay with your length">
      {ITEMS.map(item => <button key={item} disabled={spare < SHOP[item].price || (item === "gun" && Boolean(status?.keeps))} onClick={() => buy(item)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">{PICTURES[item]}</svg><b>{SHOP[item].name}</b><span>{`\u2212${SHOP[item].price}`}</span>
      </button>)}
    </div>
    <div className={styles.sticks}><Controls roomCode={roomCode} gun={status?.gun ?? ""} shots={status?.shots ?? 0} mines={status?.mines ?? 0} /></div>
  </div>;
}

/** Steer anywhere on the left; on the right boost below and fire above. Keyboards work too: arrows or WASD, Space or Shift, F to fire, 1 to 5 for the shop. */
function Controls({ roomCode, gun, shots, mines }: { roomCode: string; gun: string; shots: number; mines: number }) {
  // A snake never stops: without a thumb it goes on straight ahead.
  const steer = useCallback((angle: number | null) => { if (angle !== null) getSocket().emit("steer", { roomCode, angle }); }, [roomCode]);
  const boost = useCallback((down: boolean) => { getSocket().emit(down ? "boost_start" : "boost_end", { roomCode }); }, [roomCode]);
  const fire = useCallback((down: boolean) => { getSocket().emit("slither_fire", { roomCode, down }); }, [roomCode]);
  useEffect(() => {
    const keys = new Set<string>();
    const update = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase(), item = ITEMS["12345".indexOf(key)];
      if (!event.repeat && (key === "f" || key === "e")) fire(event.type === "keydown");
      if (event.type === "keydown" && !event.repeat && key.length === 1 && item) getSocket().emit("slither_buy", { roomCode, item });
      if (!["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", " ", "shift"].includes(key)) return;
      event.preventDefault();
      if (event.type === "keydown") keys.add(key); else keys.delete(key);
      const x = Number(keys.has("d") || keys.has("arrowright")) - Number(keys.has("a") || keys.has("arrowleft"));
      const y = Number(keys.has("s") || keys.has("arrowdown")) - Number(keys.has("w") || keys.has("arrowup"));
      if (x || y) steer(Math.atan2(y, x));
      if (key === " " || key === "shift") boost(keys.has(" ") || keys.has("shift"));
    };
    const clear = () => { keys.clear(); boost(false); fire(false); };
    window.addEventListener("keydown", update); window.addEventListener("keyup", update); window.addEventListener("blur", clear); document.addEventListener("visibilitychange", clear);
    return () => { clear(); window.removeEventListener("keydown", update); window.removeEventListener("keyup", update); window.removeEventListener("blur", clear); document.removeEventListener("visibilitychange", clear); };
  }, [steer, boost, fire, roomCode]);
  // The button says what it will do: shoot this gun for as long as it is held and has shots, then lay a mine.
  const top = shots > 0 ? { label: `${gun} ${shots}`, off: false } : mines > 0 ? { label: `Mine ${mines}`, off: false } : { label: "Fire", off: true };
  return <Halves label="Boost" steer={steer} press={boost} top={{ ...top, press: fire }} />;
}
