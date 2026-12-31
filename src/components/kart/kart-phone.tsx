"use client";

import { useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";
import type { KartStatus, Player } from "@/types/socket";
import { WOOL } from "@/lib/kart/colours";
import { KARTS, type KartId } from "@/lib/kart/engine";
import { ITEM_NAMES, type Item } from "@/lib/kart/items";
import { mapCard } from "@/lib/kart/cards";
import { MAP_NAMES, MAPS, type MapId } from "@/lib/kart/track";
import { drawKart, drawWare } from "@/lib/kart/wares";
import { useStayOnPage } from "@/components/swipe-area";
import s from "./kart.module.css";

/** A kart or an item, sewn like on the TV. */
function Sewn({ kart, paint, item }: { kart?: KartId; paint?: KartId; item?: Item | "box" }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d"); if (!ctx) return; ctx.clearRect(0, 0, 300, 240);
    if (kart) drawKart(ctx, kart, paint ?? kart, 146, 122, 78); else if (item) drawWare(ctx, item, 150, 120, item === "iron" ? 58 : item === "moth" ? 92 : 105);
  }, [kart, paint, item]);
  return <canvas ref={canvas} width={300} height={240} aria-hidden />;
}

function MapPicture({ id }: { id: MapId }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const ctx = canvas.current?.getContext("2d"); if (ctx) mapCard(ctx, id, 480, 330); }, [id]);
  return <canvas ref={canvas} width={480} height={330} aria-hidden />;
}

/** Three maps; most votes win, and until everybody has voted one may think again. */
function Vote({ st, roomCode }: { st: KartStatus; roomCode: string }) {
  return <div className={s.pick}>
    <h2>Pick a map ({st.left})</h2>
    <div className={s.maps} role="radiogroup" aria-label="Map">{MAPS.map(id => <button key={id} role="radio" aria-checked={st.vote === id} onClick={() => getSocket().emit("kart_action", { roomCode, action: "map", what: id })}><MapPicture id={id} /><b>{MAP_NAMES[id]}</b></button>)}</div>
  </div>;
}

/** Eight karts; the ones that others have are dimmed. */
function Pick({ st, player, roomCode }: { st: KartStatus; player: Player; roomCode: string }) {
  const act = (action: "choose" | "ready", kart?: KartId) => getSocket().emit("kart_action", { roomCode, action, ...(kart ? { what: kart } : {}) }), paint = st.paint ?? undefined;
  return <div className={s.pick}>
    <h2>{st.ready ? `Ready, ${player.name}` : "Pick your kart"}</h2>
    <div className={s.karts} role="radiogroup" aria-label="Your kart">{KARTS.map(id => { const mine = st.kart === id, gone = st.taken.includes(id); return <button key={id} role="radio" aria-checked={mine} aria-label={id} disabled={gone || (st.ready && !mine)} onClick={() => act("choose", id)}><Sewn kart={id} paint={mine ? paint : id} /></button>; })}</div>
    <button className={s.ready} disabled={st.ready} onClick={() => act("ready")}>{st.ready ? `Starts in ${st.left}` : `Ready (${st.left})`}</button>
  </div>;
}

/** Left half and right half steer, both together brake and then back up; the middle uses what was in the box. The kart goes by itself. */
export function KartPhone({ player, roomCode }: { player: Player; roomCode: string }) {
  const [st, setSt] = useState<KartStatus | null>(null), was = useRef<KartStatus | null>(null);
  useStayOnPage();
  useEffect(() => {
    const sock = getSocket(), got = (next: KartStatus) => {
      if (was.current?.role === "in" && next.role === "out") navigator.vibrate?.([60, 40, 90]);
      if (next.item && !next.opening && was.current?.opening) navigator.vibrate?.(35);
      was.current = next; setSt(next);
    };
    sock.on("kart_status", got); return () => { sock.off("kart_status", got); };
  }, []);

  const cloth = { ["--wool" as string]: st?.paint ? WOOL[st.paint] : player.color }, rounds = (n: number) => `${n} ${n === 1 ? "round" : "rounds"}`;
  if (st?.phase === "map") return <div className={s.page} style={cloth}><Vote st={st} roomCode={roomCode} /></div>;
  if (st?.phase === "pick") return <div className={s.page} style={cloth}><Pick st={st} player={player} roomCode={roomCode} /></div>;
  if (st?.phase === "over") return <div className={s.page} style={cloth}>
    <h2>{st.won ? "You win!" : "Match over"}</h2><p>You won {rounds(st.wins)}.</p>
    <button disabled={!st.again} onClick={() => getSocket().emit("respawn_request", { roomCode })}>Play again</button>
  </div>;
  if (st && st.phase !== "waiting" && st.role !== "in") return <div className={s.page} style={cloth}>
    <h2>{st.role === "out" ? "Out!" : player.name}</h2><p>{st.role === "out" ? "You're back next round." : "You start in the next round."}</p>
  </div>;
  return <div className={s.pad} style={cloth}><Halves roomCode={roomCode} />
    <button className={s.item} data-full={Boolean(st?.item && !st.opening)} aria-label={st?.item && !st.opening ? `Use: ${ITEM_NAMES[st.item]}` : "No weapon yet"}
      onPointerDown={e => { e.preventDefault(); if (st?.item && !st.opening) { navigator.vibrate?.(20); getSocket().emit("kart_action", { roomCode, action: "use" }); } }} onContextMenu={e => e.preventDefault()}>
      {st?.item ? <><span className={st.opening ? s.opening : undefined}><Sewn item={st.opening ? "box" : st.item} /></span><b>{st.opening ? "Opening" : ITEM_NAMES[st.item]}</b></> : <b>Drive into a box</b>}
    </button></div>;
}

/** Its own component, so a thumb that was down when the round ended isn't stuck in the next one. */
function Halves({ roomCode }: { roomCode: string }) {
  const area = useRef<HTMLDivElement>(null), [held, setHeld] = useState({ left: false, right: false });
  useEffect(() => {
    const el = area.current!, fingers = new Map<number, "left" | "right">(), keys = new Set<string>(); let last = "";
    const send = (again = false) => {
      const on = [...fingers.values(), ...keys], left = on.includes("left"), right = on.includes("right"), both = (left && right) || on.includes("brake"), now = `${left}${right}${both}`;
      if (now === last && !again) return;
      if (now !== last) setHeld({ left, right });
      last = now; getSocket().emit("kart_input", { roomCode, steer: Number(right) - Number(left), brake: both });
    };
    const side = (e: PointerEvent) => { const b = el.getBoundingClientRect(); return e.clientX < b.left + b.width / 2 ? "left" as const : "right" as const; };
    const down = (e: PointerEvent) => { if (e.button !== 0 || el.closest("[inert]")) return; if (e.pointerType === "mouse") el.setPointerCapture(e.pointerId); fingers.set(e.pointerId, side(e)); send(); };
    const move = (e: PointerEvent) => { if (fingers.has(e.pointerId)) { fingers.set(e.pointerId, side(e)); send(); } };
    const up = (e: PointerEvent) => { if (fingers.delete(e.pointerId)) send(); };
    const clear = () => { fingers.clear(); keys.clear(); send(); };
    const still = (e: Event) => { if (e.cancelable) e.preventDefault(); }; // no scrolling, zooming or going back
    const KEYS: Record<string, string> = { ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", ArrowDown: "brake", s: "brake", " ": "brake" };
    const key = (e: KeyboardEvent) => { const k = KEYS[e.key]; if (!k || e.repeat) return; e.preventDefault(); if (e.type === "keydown") keys.add(k); else keys.delete(k); send(); };
    // Said again while a thumb is down: what was pressed during a pause or a lost connection never arrived.
    const repeat = setInterval(() => { if (last && last !== "falsefalsefalse" && !el.closest("[inert]") && getSocket().connected) send(true); }, 400);
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    for (const type of ["touchstart", "touchmove", "contextmenu"]) el.addEventListener(type, still, { passive: false });
    window.addEventListener("keydown", key); window.addEventListener("keyup", key); window.addEventListener("blur", clear); document.addEventListener("visibilitychange", clear);
    return () => {
      clearInterval(repeat); fingers.clear(); keys.clear(); if (last && last !== "falsefalsefalse") getSocket().emit("kart_input", { roomCode, steer: 0, brake: false });
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
      for (const type of ["touchstart", "touchmove", "contextmenu"]) el.removeEventListener(type, still);
      window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); window.removeEventListener("blur", clear); document.removeEventListener("visibilitychange", clear);
    };
  }, [roomCode]);
  return <div ref={area} className={s.halves} role="application" aria-label="Hold the left half to steer left, the right half to steer right, both to brake and back up">
    {(["left", "right"] as const).map(side => <div key={side} className={s.patch} data-held={held[side]}><svg viewBox="0 0 100 100" aria-hidden><path d={side === "left" ? "M88 50 H16 M44 20 L14 50 L44 80" : "M12 50 H84 M56 20 L86 50 L56 80"} /></svg></div>)}
    <p>Both: back up</p>
  </div>;
}
