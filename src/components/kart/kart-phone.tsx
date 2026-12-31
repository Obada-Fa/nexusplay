"use client";

import { useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";
import type { KartStatus, Player } from "@/types/socket";
import { WOOL } from "@/lib/kart/colours";
import { KARTS, type KartId } from "@/lib/kart/engine";
import { ITEM_NAMES } from "@/lib/kart/items";
import { mapCard } from "@/lib/kart/cards";
import { MAP_NAMES, MAPS, type MapId } from "@/lib/kart/track";
import { drawKart, drawWare } from "@/lib/kart/wares";
import { useStayOnPage } from "@/components/swipe-area";
import { keepAwake } from "@/lib/awake";
import s from "./kart.module.css";

/** Sewing takes a slow phone a long moment, so each picture is sewn once for as long as this page is open, one a frame. */
const made = new Map<string, HTMLCanvasElement>(), queue: string[] = [], shown = new Set<() => void>();
let sewing = 0;
const kartPic = (kart: KartId, paint: KartId) => `${kart}:${paint}`;
function sewNext() {
  const key = queue.shift()!, canvas = Object.assign(document.createElement("canvas"), { width: 300, height: 240 }), ctx = canvas.getContext("2d");
  if (ctx) {
    const [name, paint] = key.split(":") as [string, KartId | undefined];
    if (paint) drawKart(ctx, name as KartId, paint, 146, 122, 78); else drawWare(ctx, name, 150, 120, name === "iron" ? 58 : name === "moth" ? 92 : 105);
    made.set(key, canvas); for (const show of shown) show();
  }
  sewing = queue.length ? requestAnimationFrame(sewNext) : 0;
}
/** Puts a picture on the list; `first` for what is wanted this very moment. */
function want(key: string, first = false) {
  if (made.has(key)) return;
  const at = queue.indexOf(key);
  if (at < 0) queue[first ? "unshift" : "push"](key); else if (first) queue.unshift(...queue.splice(at, 1));
  sewing ||= requestAnimationFrame(sewNext);
}

/** A kart or an item, sewn like on the TV. Until the new one is ready, the old one stays. */
function Sewn({ pic, first }: { pic: string; first?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const show = () => { const done = made.get(pic), ctx = canvas.current?.getContext("2d"); if (!done || !ctx) return; ctx.clearRect(0, 0, 300, 240); ctx.drawImage(done, 0, 0); shown.delete(show); };
    shown.add(show); want(pic, first); show(); return () => { shown.delete(show); };
  }, [pic, first]);
  return <canvas ref={canvas} width={300} height={240} aria-hidden />;
}

/** A lighter thread of the player's wool: dark text and arrows are readable on it, and it on the dark cloth. */
function tint(hex: string) {
  const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const light = (c: number[]) => c.reduce((sum, v, i) => sum + [0.2126, 0.7152, 0.0722][i] * (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4), 0);
  const from = rgb(hex), to = rgb("#fff6e0"), dark = light(rgb("#2f3a3c"));
  let c = from;
  for (let t = 0.02; t <= 1 && (light(c) + 0.05) / (dark + 0.05) < 4.6; t += 0.02) c = from.map((v, i) => Math.round(v + (to[i] - v) * t));
  return `rgb(${c.join(" ")})`;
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

const NAMES: Record<KartId, string> = { trolley: "Shopping trolley", shoe: "Shoe", banana: "Banana", snail: "Snail", toaster: "Toaster", duck: "Duck", bath: "Bathtub", toilet: "Toilet" };

/** Eight karts; the ones that others have are dimmed, and all of them once one is ready. */
function Pick({ st, roomCode }: { st: KartStatus; roomCode: string }) {
  const act = (action: "choose" | "ready", kart?: KartId) => getSocket().emit("kart_action", { roomCode, action, ...(kart ? { what: kart } : {}) }), paint = st.paint ?? undefined;
  // The weapons are sewn after the karts, so none of them is sewn in the middle of a race.
  useEffect(() => { for (const item of ["box", ...Object.keys(ITEM_NAMES)]) want(item); }, []);
  return <div className={s.pick}>
    <h2 className={s.one}>{st.ready ? "Ready!" : "Pick your kart"}</h2>
    <div className={s.karts} data-ready={st.ready} role="radiogroup" aria-label="Your kart">{KARTS.map(id => { const mine = st.kart === id, gone = st.taken.includes(id); return <button key={id} role="radio" aria-checked={mine} aria-label={`${NAMES[id]}${gone ? ", taken" : ""}`} disabled={gone || st.ready} onClick={() => act("choose", id)}><Sewn pic={kartPic(id, mine ? paint ?? id : id)} /></button>; })}</div>
    <button className={s.ready} onClick={() => act("ready")}>{st.ready ? `Change kart (${st.left})` : `Ready (${st.left})`}</button>
  </div>;
}

/** Left half and right half steer, both together brake and then back up; the other button uses what was in the box. The kart goes by itself. */
export function KartPhone({ player, roomCode }: { player: Player; roomCode: string }) {
  const [st, setSt] = useState<KartStatus | null>(null), was = useRef<KartStatus | null>(null), line = useRef("");
  const [steered, setSteered] = useState(false);
  // A first countdown has two things to say: how to drive, and a moment later the boost.
  const [later, setLater] = useState(false), rev = Boolean(st?.rev);
  useStayOnPage();
  // A phone that goes dark in mid-race cannot be steered. (Browsers allow this only over https or on localhost.)
  useEffect(() => keepAwake(), []);
  useEffect(() => { if (!rev) return; const t = setTimeout(() => setLater(true), 1600); return () => { clearTimeout(t); setLater(false); }; }, [rev]);
  useEffect(() => {
    const sock = getSocket(), got = (next: KartStatus) => {
      // Said again every second: nothing is drawn anew for that.
      const same = JSON.stringify(next); if (same === line.current) return; line.current = same;
      const before = was.current;
      if (before?.role === "in" && next.role === "out") navigator.vibrate?.([60, 40, 90]);
      if (next.item && !next.opening && before?.opening) navigator.vibrate?.(35);
      if (next.danger && !before?.danger) navigator.vibrate?.([30, 60, 30]);
      else if (next.charge > (before?.charge ?? 0)) navigator.vibrate?.(next.charge === 2 ? 45 : 18);
      was.current = next; setSt(next);
    };
    sock.on("kart_status", got); return () => { sock.off("kart_status", got); };
  }, []);

  const wool = st?.paint ? WOOL[st.paint] : player.color, cloth = { ["--wool" as string]: tint(wool) }, rounds = (n: number) => `${n} ${n === 1 ? "round" : "rounds"}`;
  const use = () => { navigator.vibrate?.(20); getSocket().emit("kart_action", { roomCode, action: "use" }); };
  if (!st) return <div className={s.page} style={cloth}><h2><bdi>{player.name}</bdi></h2><p>Getting your kart…</p></div>;
  if (st.phase === "map") return <div className={s.page} style={cloth}><Vote st={st} roomCode={roomCode} /></div>;
  if (st.phase === "pick") return <div className={s.page} style={cloth}><Pick st={st} roomCode={roomCode} /></div>;
  if (st.phase === "over") return <div className={s.page} style={cloth}>
    <h2>{st.won ? "You win!" : "Match over"}</h2><p>You won {rounds(st.wins)}.</p>
    <button disabled={!st.again} onClick={() => getSocket().emit("respawn_request", { roomCode })}>Play again</button>
  </div>;
  if (st.phase === "won" && st.role === "in") return <div className={s.page} style={cloth}>
    <h2>{st.won ? "You win the round!" : "Round over"}</h2><p>You have won {rounds(st.wins)}.</p>
  </div>;
  if (st.phase !== "waiting" && st.role !== "in") return <div className={s.page} style={cloth}>
    <h2>{st.role === "out" ? "Out!" : <bdi>{player.name}</bdi>}</h2><p>{st.role === "out" ? "You're back next round." : "You start in the next round."}</p>
    {st.role === "out" && st.phase === "go" && <button className={s.heckle} disabled={!st.heckle} onClick={use}>Throw a button<small>{st.heckle ? "on the road" : "Soon"}</small></button>}
  </div>;

  const item = st.item && !st.opening ? st.item : null;
  const hint = st.danger ? "Catch up!" : rev && (steered || later) ? "Press both sides on GO for a boost" : !steered && (st.phase === "ready" || st.phase === "go") ? "Your kart drives itself. Hold a side to steer." : null;
  return <div className={s.pad} style={cloth} data-danger={Boolean(st.danger)}>
    <p className={s.hint} data-hint={Boolean(hint)} aria-live="polite">{hint ?? "Both sides: back up"}</p>
    <Halves roomCode={roomCode} onSteer={setSteered} />
    <button className={s.item} data-full={Boolean(item)} aria-label={item ? `Use: ${ITEM_NAMES[item]}` : "No weapon yet"}
      onPointerDown={e => { e.preventDefault(); if (item && e.button === 0) use(); }} onClick={e => { if (item && e.detail === 0) use(); }} onContextMenu={e => e.preventDefault()}>
      {st.item ? <><span className={st.opening ? s.opening : undefined}><Sewn pic={st.opening ? "box" : st.item} first /></span><b>{st.opening ? "Opening" : ITEM_NAMES[st.item]}</b></> : <b>Drive into a box</b>}
    </button></div>;
}

/** Its own component, so a thumb that was down when the round ended isn't stuck in the next one. */
function Halves({ roomCode, onSteer }: { roomCode: string; onSteer: (steered: true) => void }) {
  const area = useRef<HTMLDivElement>(null), [held, setHeld] = useState({ left: false, right: false });
  useEffect(() => {
    const el = area.current!, fingers = new Map<number, "left" | "right">(), keys = new Set<string>(); let last = "";
    const send = (again = false) => {
      const on = [...fingers.values(), ...keys], left = on.includes("left"), right = on.includes("right"), both = (left && right) || on.includes("brake"), now = `${left}${right}${both}`;
      if (now === last && !again) return;
      if (now !== last) setHeld({ left, right });
      if (left !== right) onSteer(true);
      last = now; getSocket().emit("kart_input", { roomCode, steer: Number(right) - Number(left), brake: both });
    };
    const side = (e: PointerEvent) => { const b = el.getBoundingClientRect(); return e.clientX < b.left + b.width / 2 ? "left" as const : "right" as const; };
    const down = (e: PointerEvent) => { if (e.button !== 0 || el.closest("[inert]")) return; if (e.pointerType === "mouse") el.setPointerCapture(e.pointerId); fingers.set(e.pointerId, side(e)); send(); };
    const move = (e: PointerEvent) => { if (fingers.has(e.pointerId)) { fingers.set(e.pointerId, side(e)); send(); } };
    const up = (e: PointerEvent) => { if (fingers.delete(e.pointerId)) send(); };
    const clear = () => { fingers.clear(); keys.clear(); send(); };
    const still = (e: Event) => { if (e.cancelable) e.preventDefault(); }; // no scrolling, zooming or going back
    const KEYS: Record<string, string> = { ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", ArrowDown: "brake", s: "brake", " ": "brake" };
    const key = (e: KeyboardEvent) => { const k = KEYS[e.key]; if (!k || e.repeat || (e.key === " " && e.target instanceof HTMLButtonElement)) return; /* Space on the item button is its own */ e.preventDefault(); if (e.type === "keydown") keys.add(k); else keys.delete(k); send(); };
    // Said again while a thumb is down: what was pressed during a pause or a lost connection never arrived.
    const repeat = setInterval(() => { if (last && last !== "falsefalsefalse" && !el.closest("[inert]") && getSocket().connected) send(true); }, 400);
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
    // On the window: a thumb lifted while a pause covers the halves must still count as lifted.
    window.addEventListener("pointerup", up, true); window.addEventListener("pointercancel", up, true);
    // A turned phone has its halves somewhere else: press again.
    const turned = window.matchMedia("(orientation: portrait)"); turned.addEventListener("change", clear);
    for (const type of ["touchstart", "touchmove", "contextmenu"]) el.addEventListener(type, still, { passive: false });
    window.addEventListener("keydown", key); window.addEventListener("keyup", key); window.addEventListener("blur", clear); document.addEventListener("visibilitychange", clear);
    return () => {
      clearInterval(repeat); fingers.clear(); keys.clear(); if (last && last !== "falsefalsefalse") getSocket().emit("kart_input", { roomCode, steer: 0, brake: false });
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up, true); window.removeEventListener("pointercancel", up, true); turned.removeEventListener("change", clear);
      for (const type of ["touchstart", "touchmove", "contextmenu"]) el.removeEventListener(type, still);
      window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); window.removeEventListener("blur", clear); document.removeEventListener("visibilitychange", clear);
    };
  }, [roomCode, onSteer]);
  return <div ref={area} className={s.halves} role="application" aria-label="Hold the left half to steer left, the right half to steer right, both to brake and back up">
    {(["left", "right"] as const).map(side => <div key={side} className={s.patch} data-held={held[side]}><svg viewBox="0 0 100 100" aria-hidden><path d={side === "left" ? "M88 50 H16 M44 20 L14 50 L44 80" : "M12 50 H84 M56 20 L86 50 L56 80"} /></svg></div>)}
  </div>;
}
