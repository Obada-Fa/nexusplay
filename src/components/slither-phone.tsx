"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";
import { ordinal } from "@/lib/format";
import type { Player, SlitherStatus } from "@/types/socket";
import paint from "./paint-phone.module.css";
import styles from "./slither-phone.module.css";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** `dead`: a crash is told at once, before the next status. `main`: this is the main remote; only it may end the game. `data-paint`: the bar above gets the player's colour as well (look/phone.module.css). */
export function SlitherPhone({ player, roomCode, status, dead, points, main }: { player: Player; roomCode: string; status: SlitherStatus | null; dead: boolean; points: number; main: boolean }) {
  const colour = { "data-paint": true, style: { background: player.color } }, again = () => getSocket().emit("respawn_request", { roomCode });
  const place = status && status.players > 1 ? `${ordinal(status.place)} of ${status.players}` : "";

  if (status?.phase === "finished") return <div className={paint.page} {...colour}>
    <h2 className={paint.wide}>{status.place === 1 && place ? "You win!" : "Round over"}</h2>
    <p className={paint.huge}>{status.score}</p>
    <p>{[place, status.kills > 0 && `cut off ${status.kills}`].filter(Boolean).join(", ")}</p>
    <button className={paint.again} disabled={status.again > 0} onClick={again}>{status.again ? `Play again in ${status.again}` : "Play again"}</button>
  </div>;

  if (dead) return <div className={`${paint.page} ${styles.dead}`} {...colour}>
    <h2 className={paint.wide}>You crashed!</h2>
    <p className={paint.huge}>{points}</p>
    <p>You keep your points{place && <> and you&apos;re {place}</>}.<br />Your snake starts short again.</p>
    <button className={paint.again} disabled={!status || status.cooldown > 0} onClick={again}>{status?.cooldown ? `Back in ${status.cooldown}` : "Back into the game"}</button>
    {main && <button className={styles.lobby} onClick={() => getSocket().emit("gallery_back", { roomCode })}>Return to lobby</button>}
  </div>;

  const boost = status?.boost ?? 0, kills = status?.kills ?? 0;
  return <div className={`${paint.pad} ${styles.pad}`} {...colour}>
    <div className={styles.info}>
      <p className={paint.name}>{player.name}</p>
      <p className={paint.score}>{status?.score ?? 0}</p>
      <p>{[place, kills > 0 && `cut off ${kills}`].filter(Boolean).join(", ")}</p>
      <p>{status?.phase === "countdown" ? "Get ready. Look at the TV!" : `${clock(status?.remaining ?? 180)} left`}</p>
      <div className={styles.meter} role="img" aria-label={`Boost ${Math.round(boost)}%`}><i style={{ width: `${boost}%` }} /></div>
      <p className={styles.hint}>{boost < 2 ? "Eat to fill your boost" : "Boost makes you shorter. Your points are safe."}</p>
    </div>
    <Controls roomCode={roomCode} />
  </div>;
}

/** The stick on the left, the button on the right. Keyboards work too: arrows or WASD, and Space or Shift. */
function Controls({ roomCode }: { roomCode: string }) {
  const [actionFlash, setActionFlash] = useState(false);
  const joystickRef = useRef<HTMLDivElement>(null);
  const joystickKnobRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const keys = new Set<string>();
    const update = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", " ", "shift"].includes(key)) return;
      event.preventDefault();
      if (event.type === "keydown") keys.add(key); else keys.delete(key);
      const x = Number(keys.has("d") || keys.has("arrowright")) - Number(keys.has("a") || keys.has("arrowleft"));
      const y = Number(keys.has("s") || keys.has("arrowdown")) - Number(keys.has("w") || keys.has("arrowup"));
      if (x || y) getSocket().emit("steer", { roomCode, angle: Math.atan2(y, x) });
      if (key === " " || key === "shift") {
        const boost = keys.has(" ") || keys.has("shift");
        getSocket().emit(boost ? "boost_start" : "boost_end", { roomCode });
        setActionFlash(boost);
      }
    };
    const clear = () => keys.clear();
    window.addEventListener("keydown", update); window.addEventListener("keyup", update); window.addEventListener("blur", clear);
    return () => { window.removeEventListener("keydown", update); window.removeEventListener("keyup", update); window.removeEventListener("blur", clear); };
  }, [roomCode]);
  useEffect(() => {
    const release = () => { getSocket().emit("boost_end", { roomCode }); setActionFlash(false); };
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", release);
    return () => {
      getSocket().emit("boost_end", { roomCode });
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", release);
    };
  }, [roomCode]);

  const handleJoystickMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!joystickRef.current || !joystickKnobRef.current) return;
    if (e.type === "pointerdown") {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const rect = joystickRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const dx = e.clientX - centerX;
    const dy = e.clientY - centerY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const maxDist = rect.width / 2 - 24;
    const clampedDist = Math.min(distance, maxDist);
    const angle = Math.atan2(dy, dx);
    const knobX = Math.cos(angle) * clampedDist;
    const knobY = Math.sin(angle) * clampedDist;
    joystickKnobRef.current.style.transform = `translate(${knobX}px, ${knobY}px)`;
    if (distance > 8) getSocket().emit("steer", { roomCode, angle });
  }, [roomCode]);

  const handleJoystickEnd = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (joystickKnobRef.current) {
      joystickKnobRef.current.style.transform = `translate(0px, 0px)`;
    }
  }, []);

  const handleBoostStart = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    getSocket().emit("boost_start", { roomCode });
    setActionFlash(true);
  }, [roomCode]);

  const handleBoostEnd = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    getSocket().emit("boost_end", { roomCode });
    setActionFlash(false);
  }, [roomCode]);

  return <div className={styles.controls}>
    <div className={styles.stick} ref={joystickRef}
      onPointerDown={handleJoystickMove}
      onPointerMove={(e) => { if (e.buttons > 0) handleJoystickMove(e); }}
      onPointerUp={handleJoystickEnd}
      onPointerCancel={handleJoystickEnd}
      onContextMenu={(e) => e.preventDefault()}>
      <div className={styles.knob} ref={joystickKnobRef} />
    </div>
    <button className={styles.boost} data-held={actionFlash} aria-label="Hold to boost"
      onPointerDown={handleBoostStart}
      onPointerUp={handleBoostEnd}
      onPointerCancel={handleBoostEnd}
      onContextMenu={(e) => e.preventDefault()}>Boost</button>
  </div>;
}
