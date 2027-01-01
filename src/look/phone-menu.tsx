"use client";

import { SwipeArea } from "@/components/swipe-area";
import { GAMES } from "@/lib/games";
import { getSocket } from "@/lib/socket";
import type { Player } from "@/types/socket";
import { Backdrop } from "./backdrop";
import { fitText } from "./fit";
import { GameSymbol } from "./game-symbol";
import { Dot, PhoneDock, useSideways } from "./phone-parts";
import { onPlace, placeOf } from "./places";
import { ahead } from "./shelf";
import { u } from "./tv-parts";
import { useTextWidth } from "./use-text-width";
import styles from "./phone.module.css";

/** Between games. With the remote: the games, to swipe through and tap. Without it (`holder` has it): the same game, and that you are in. */
export function PhoneMenu({ player, roomCode, index: at, holder, interrupted }: { player: Player; roomCode: string; index: number; holder: string | null; interrupted: string }) {
  const index = GAMES[at] ? at : 0, game = GAMES[index], main = holder === null, upright = !useSideways();
  const place = placeOf(game.id), on = onPlace(place);
  // The page itself has the colour too: it shows beside a notch and under the browser's own bars.
  const behind = <>{place && <style>{`:root{--np-ground:${place.ground}}`}</style>}<Backdrop games={GAMES} index={index} phone upright={upright} /></>;
  const news = interrupted && <p className={styles.news}>The TV is back, but {interrupted} was stopped. Everyone kept their seat.</p>;
  if (!main) return <div className={`np-unit ${styles.stage}`} style={on}>
    {behind}{news}<Shelf name={player.name} index={index} waiting />
    <div className={styles.wait} aria-live="polite"><p><Dot color={player.color} />You&apos;re in!</p><p>{holder} has the remote.</p></div>
  </div>;
  return <SwipeArea screen="games" dirs={["left", "right"]} names={{ left: "Previous game", right: "Next game", ok: "Start the game" }}
    label="Game menu. Swipe left or right or use the arrow keys to choose, tap or press Enter to start."
    press={key => { if (key === "ok") getSocket().emit("gallery_select", { roomCode }); else if (key === "left" || key === "right") getSocket().emit("gallery_navigate", { roomCode, direction: key }); }}>
    <div className={`np-unit ${styles.stage}`} style={on}>
      {behind}{news}<Shelf name={player.name} index={index} />
      <p className={styles.hint} aria-hidden>Swipe<br />Tap to play</p>
      <p className={styles.unseen}>{game.name}, {index + 1} of {GAMES.length}</p>
    </div>
  </SwipeArea>;
}

/** The dock, the name of the game, and the games one swipe away, half in view at the edges. */
function Shelf({ name, index, waiting = false }: { name: string; index: number; waiting?: boolean }) {
  const title = fitText(GAMES[index].name, 684, 250, 110, useTextWidth()), side = useSideways();
  return <>
    <div className={styles.dock}><PhoneDock label={name} tone={waiting ? "paper" : "hot"} /></div>
    <div className={styles.games} aria-hidden>{GAMES.map((game, i) => {
      const place = ahead(i, index, GAMES.length), here = place === 0, before = place > GAMES.length / 2, by = before ? GAMES.length - place : place;
      const x = here ? u(568) : before ? u(20 - (by - 1) * 240) : `calc(100vw + ${(by - 1) * 240 - 20} * var(--np-u))`;
      return <div key={game.id} className={styles.game} data-hidden={by > 1 || (waiting && !here)}
        style={{ ["--x" as string]: x, ["--y" as string]: here ? side ? -107 : -204 : side ? 235 : 456, ["--scale" as string]: here ? 0.9 : 0.68, color: here ? waiting ? "var(--np-ink)" : "var(--np-paper)" : "inherit", ["--cut" as string]: here ? waiting ? "var(--np-paper)" : "var(--np-ink)" : undefined }}>
        <GameSymbol id={game.id} name={game.name} holes={!here} /></div>;
    })}</div>
    <h1 className={styles.title} style={{ fontSize: u(title.size) }}>{title.lines.join("\n")}</h1>
  </>;
}
