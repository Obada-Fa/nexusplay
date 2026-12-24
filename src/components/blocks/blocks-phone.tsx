"use client";

import { useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";
import type { BlocksStatus, Player } from "@/types/socket";
import { ANGLE, drag, KEYS, move, type Drag } from "@/lib/blocks/input";
import type { Dir } from "@/lib/blocks/engine";
import { useStayOnPage } from "@/components/swipe-area";
import { Swatch } from "./swatch";
import s from "./blocks.module.css";

export function BlocksPhone({ player, roomCode }: { player: Player; roomCode: string }) {
  const [st, setSt] = useState<BlocksStatus | null>(null);
  const area = useRef<HTMLDivElement>(null), was = useRef<BlocksStatus | null>(null);
  useStayOnPage();

  useEffect(() => {
    const sock = getSocket(), got = (next: BlocksStatus) => {
      const old = was.current; was.current = next;
      if (old && next.crashes > old.crashes) navigator.vibrate?.([60, 40, 90]);
      else if (old && next.eats > old.eats) navigator.vibrate?.(25);
      setSt(next);
    };
    sock.on("blocks_status", got); return () => { sock.off("blocks_status", got); };
  }, []);

  useEffect(() => {
    const el = area.current!, fingers = new Map<number, Drag>();
    const turn = (dir: Dir) => { if (!document.hidden && getSocket().connected && !el.closest("[inert]")) getSocket().emit("steer", { roomCode, angle: ANGLE[dir] }); };
    const down = (e: PointerEvent) => { if (e.button !== 0) return; if (e.pointerType === "mouse") el.setPointerCapture(e.pointerId); fingers.set(e.pointerId, drag(e.clientX, e.clientY)); };
    const moved = (e: PointerEvent) => {
      const d = fingers.get(e.pointerId); if (!d) return;
      const points = e.getCoalescedEvents?.() ?? [];
      for (const p of points.length ? points : [e]) { const dir = move(d, p.clientX, p.clientY); if (dir) turn(dir); }
    };
    const up = (e: PointerEvent) => { fingers.delete(e.pointerId); };
    const still = (e: Event) => { if (e.cancelable && !(e.target as Element).closest?.("button")) e.preventDefault(); }; // no scrolling, zooming or going back
    const key = (e: KeyboardEvent) => { const dir = KEYS[e.key]; if (dir && !e.repeat) { e.preventDefault(); turn(dir); } };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", moved); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    for (const type of ["touchstart", "touchmove", "contextmenu"]) el.addEventListener(type, still, { passive: false });
    window.addEventListener("keydown", key);
    return () => {
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", moved); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
      for (const type of ["touchstart", "touchmove", "contextmenu"]) el.removeEventListener(type, still);
      window.removeEventListener("keydown", key);
    };
  }, [roomCode]);

  const color = st?.color || player.color;
  const [title, text] = !st ? ["Snake", "Look at the TV."]
    : st.phase === "matchover" ? [st.solo ? "Crashed!" : st.won ? "You win!" : "Match over", st.solo ? `Score ${st.score}. Best tonight ${st.best}.` : `You won ${st.wins} ${st.wins === 1 ? "round" : "rounds"}.`]
    : st.role === "wait" ? [player.name, "You play in the next round."]
    : st.role === "out" ? ["Out.", "Next round soon."]
    : st.phase === "roundover" ? [st.won ? "Your round!" : player.name, "Next round soon."]
    : st.phase === "ready" ? [player.name, "Find your snake on the TV."]
    : [player.name, "Swipe anywhere to turn."];
  return (
    <div ref={area} className={s.phone} role="application" aria-label="Swipe to steer your snake">
      <Swatch color={color} className={s.mine} />
      <h2>{title}</h2>
      <p aria-live="polite">{text}</p>
      {st?.phase === "matchover" && <button className={s.button} disabled={!st.again} onClick={() => getSocket().emit("respawn_request", { roomCode })}>Play again</button>}
    </div>
  );
}
