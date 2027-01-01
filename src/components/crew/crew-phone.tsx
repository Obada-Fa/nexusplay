"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";
import type { CrewStatus, Player } from "@/types/socket";
import { LEVELS } from "@/lib/crew/levels";
import { keepAwake } from "@/lib/awake";
import { useStayOnPage } from "@/components/swipe-area";
import s from "./crew.module.css";

type Name = "left" | "right" | "jump" | "grab";
const GIANT = 1.2;

/** Left, right, jump and grab. `main`: whoever has the main remote also chooses the rooms. */
export function CrewPhone({ player, roomCode, main }: { player: Player; roomCode: string; main: boolean }) {
  const [st, setSt] = useState<CrewStatus | null>(null), was = useRef<CrewStatus | null>(null), line = useRef(""), [sure, setSure] = useState(false);
  useStayOnPage();
  useEffect(() => keepAwake(), []);
  const now = useRef<HTMLButtonElement>(null), choosing = st?.phase === "lobby", at = st?.level; useEffect(() => { if (choosing) now.current?.scrollIntoView({ block: "center" }); }, [choosing, at]);
  useEffect(() => {
    const sock = getSocket(), got = (next: CrewStatus) => {
      const same = JSON.stringify(next); if (same === line.current) return; line.current = same; const old = was.current;
      if (old && next.falls > old.falls) navigator.vibrate?.([70, 40, 120]); else if (next.held && !old?.held) navigator.vibrate?.([20, 30, 20]); else if (next.key && !old?.key) navigator.vibrate?.(60); else if (old && next.roles.join() !== old.roles.join()) navigator.vibrate?.([40, 40, 40]); else if (next.cool <= 0.4 && (old?.cool ?? 1) > 0.4) navigator.vibrate?.([30, 30, 30, 30, 30]);
      was.current = next; setSt(next);
    };
    sock.on("crew_status", got); return () => { sock.off("crew_status", got); };
  }, []);
  const act = (action: "room" | "next" | "again" | "rooms", room?: number) => { setSure(false); getSocket().emit("crew_action", { roomCode, action, ...(room !== undefined && { room }) }); }, mine = { ["--suit" as string]: player.color };

  if (!st) return <div className={s.page} style={mine}><h2><bdi>{player.name}</bdi></h2><p>Getting into your suit…</p></div>;
  if (st.phase === "lobby") return <div className={s.page} style={mine}>
    <h2>{main ? "Choose a room" : <bdi>{player.name}</bdi>}</h2><p>{st.people < 2 ? "You need at least two. Let a friend scan the code on the TV." : main ? "Everybody has to get through." : "The main remote chooses the room."}</p>
    {main && <div className={s.rooms}>{LEVELS.map((l, i) => <button key={l.title} ref={i === st.level ? now : undefined} disabled={st.people < 2} data-done={st.cleared.includes(i)} data-now={i === st.level} onClick={() => act("room", i)}><b>{i + 1}</b><span>{l.title}{st.cleared.includes(i) && <small>done</small>}</span></button>)}</div>}
  </div>;
  if (st.phase === "done" || st.phase === "over") return <div className={s.page} style={mine}>
    <h2>{st.phase === "over" ? "Great crew!" : "You're all through!"}</h2><p>{st.falls ? `You fell ${st.falls === 1 ? "once" : st.falls === 2 ? "twice" : `${st.falls} times`}.` : "You never fell."}</p>
    {main ? <><button className={s.big} onClick={() => act("next")}>{st.phase === "over" ? "Go on" : "Next room"}</button>{st.phase === "done" && <button className={s.small} onClick={() => act("rooms")}>All rooms</button>}</> : <p>{st.phase === "over" ? "The main remote goes on." : "The next room starts soon."}</p>}
  </div>;

  const text = st.phase === "ready" ? st.hint : st.state === "inside" ? "You're through. Jump to come back out and help." : st.state === "loaded" ? "You're in the cannon! Alone? Then Jump fires." : st.held ? "Somebody carries you. Jump to get away." : st.key && st.grab === "Pass" ? st.cool <= 0.4 ? "HOT! Pass it, quick!" : "You have the key. Pass it before it's hot!" : st.key ? "You have the key. To the door!" : st.lamp ? "You have the lamp. Lamp passes it to a friend." : st.mode === "together" ? "Your button. Every flag mixes them." : st.steers ? <>You move <b><bdi>{st.steers}</bdi></b>, not yourself!</> : st.grab === "Toot" ? "You ate beans. Jump, then Toot in the air!" : st.size > GIANT ? "You are the giant: strong." : st.size < 1 ? "You are tiny: you fit anywhere." : null;
  const shown: Name[] = st.mode === "together" ? st.roles.map(r => r === "toot" ? "grab" : r) : ["left", "right", "jump", ...(st.grab ? ["grab" as const] : [])];
  return <div className={s.pad} style={mine}>
    <div className={s.line}><p aria-live="polite">{text ?? st.title}</p>{main && (sure ? <><button onClick={() => act("again")}>Start again</button><button onClick={() => act("rooms")}>All rooms</button><button onClick={() => setSure(false)} aria-label="Close">×</button></> : <button onClick={() => setSure(true)}>Stuck?</button>)}</div>
    {st.secret && <p className={s.secret}><small>Only your phone knows this. Say it out loud!</small>{st.secret}</p>}
    <Buttons key={shown.join()} roomCode={roomCode} names={shown.join()} grab={st.grab} turning={st.mode === "float"} />
  </div>;
}

/** Its own component, so that a thumb on a button that is gone isn't stuck. Every finger counts, and may slide from one button to the next. */
function Buttons({ roomCode, names, grab, turning }: { roomCode: string; names: string; grab: CrewStatus["grab"]; turning: boolean }) {
  const shown = useMemo(() => names.split(",").filter(Boolean) as Name[], [names]), area = useRef<HTMLDivElement>(null), [held, setHeld] = useState<Name[]>([]);
  useEffect(() => {
    const el = area.current!, fingers = new Map<number, Name | null>(), keys = new Map<string, Name>(); let last = "0falsefalse";
    const send = (again = false) => {
      const on = new Set([...fingers.values(), ...keys.values()]), x = Number(on.has("right")) - Number(on.has("left")), jump = on.has("jump"), grabs = on.has("grab"), now = `${x}${jump}${grabs}`;
      if (now === last && !again) return; if (now !== last) setHeld([...on].filter(n => n !== null)); if (!again && ((jump && !last.includes("true", 1)) || (grabs && !last.endsWith("true")))) navigator.vibrate?.(12);
      last = now; getSocket().emit("crew_input", { roomCode, x, jump, grab: grabs });
    };
    /** The button under a finger, or the nearest one on that half: nobody looks at the phone. */
    const at = (e: PointerEvent) => { let best: Name | null = null, near = 90; for (const b of el.querySelectorAll<HTMLElement>("[data-name]")) { const r = b.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom)); if (d < near) { near = d; best = b.dataset.name as Name; } } return best; };
    const down = (e: PointerEvent) => { if (e.button !== 0 || el.closest("[inert]")) return; if (e.pointerType === "mouse") el.setPointerCapture(e.pointerId); fingers.set(e.pointerId, at(e)); send(); };
    const move = (e: PointerEvent) => { if (fingers.has(e.pointerId)) { const old = fingers.get(e.pointerId), now = at(e); if (now !== old && (old === "left" || old === "right" || old === null) && now !== "jump" && now !== "grab") { fingers.set(e.pointerId, now); send(); } } };
    const up = (e: PointerEvent) => { if (fingers.delete(e.pointerId)) send(); }, clear = () => { fingers.clear(); keys.clear(); send(); }, still = (e: Event) => { if (e.cancelable) e.preventDefault(); };
    const KEYS: Record<string, Name> = { ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", ArrowUp: "jump", w: "jump", " ": "jump", ArrowDown: "grab", s: "grab" };
    const key = (e: KeyboardEvent) => { const k = KEYS[e.key]; if (!k || e.repeat || !shown.includes(k)) return; e.preventDefault(); if (e.type === "keydown") keys.set(e.key, k); else keys.delete(e.key); send(); };
    // Said again while a thumb is down: what was pressed during a pause or a lost connection never arrived.
    const repeat = setInterval(() => { if (last !== "0falsefalse" && !el.closest("[inert]") && getSocket().connected) send(true); }, 400);
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); window.addEventListener("pointerup", up, true); window.addEventListener("pointercancel", up, true);
    const turned = window.matchMedia("(orientation: portrait)"); turned.addEventListener("change", clear); for (const type of ["touchstart", "touchmove", "contextmenu"]) el.addEventListener(type, still, { passive: false });
    window.addEventListener("keydown", key); window.addEventListener("keyup", key); window.addEventListener("blur", clear); document.addEventListener("visibilitychange", clear);
    return () => {
      clearInterval(repeat); if (last !== "0falsefalse") getSocket().emit("crew_input", { roomCode, x: 0, jump: false, grab: false });
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up, true); window.removeEventListener("pointercancel", up, true); turned.removeEventListener("change", clear); for (const type of ["touchstart", "touchmove", "contextmenu"]) el.removeEventListener(type, still);
      window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); window.removeEventListener("blur", clear); document.removeEventListener("visibilitychange", clear);
    };
  }, [roomCode, shown]);
  const arrow = (way: 1 | -1) => turning ? <path d={way < 0 ? "M30 44 A26 26 0 1 1 30 66 M30 22 V46 H54" : "M70 44 A26 26 0 1 0 70 66 M70 22 V46 H46"} /> : <path d={way < 0 ? "M62 20 L30 50 L62 80" : "M38 20 L70 50 L38 80"} />;
  return <div ref={area} className={s.buttons} data-count={shown.length} role="application" aria-label={`Hold to play: ${shown.join(", ")}`}>
    {shown.map(name => <div key={name} data-name={name} data-held={held.includes(name)} className={s.button}>{name === "left" || name === "right" ? <svg viewBox="0 0 100 100" aria-hidden>{arrow(name === "left" ? -1 : 1)}</svg> : <b>{name === "jump" ? turning ? "Kick" : "Jump" : grab}</b>}</div>)}
  </div>;
}
