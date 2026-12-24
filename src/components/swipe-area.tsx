"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { getSocket } from "@/lib/socket";
import { MenuSwipe } from "@/lib/rhythm/menu-swipe";
import { ARM } from "@/lib/swipe-menu";
import type { Dir, RhythmKey } from "@/types/socket";
import styles from "./swipe-area.module.css";

export const KEY_OF: Record<string, RhythmKey> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "ok", " ": "ok" };
const STILL = ["touchstart", "touchmove", "gesturestart", "contextmenu"];

/** Fingers and the mouse on a swipe area. `send` must stay the same function; `also` can silence the area. */
export function useSwipeFingers(area: RefObject<HTMLElement | null>, screen: string, send: (key: RhythmKey) => void, also?: (el: HTMLElement) => boolean) {
  const fingers = useRef<MenuSwipe | null>(null), extra = useRef(also);
  useEffect(() => { extra.current = also; });
  useEffect(() => {
    const el = area.current!, touch = new MenuSwipe(send, () => !document.hidden && getSocket().connected && !el.closest("[inert]") && (extra.current?.(el) ?? true));
    fingers.current = touch;
    const down = (e: PointerEvent) => { if (e.button !== 0) return; if (e.pointerType === "mouse") el.setPointerCapture(e.pointerId); touch.down(e.pointerId, e.clientX, e.clientY, e.timeStamp); };
    const move = (e: PointerEvent) => { const points = e.getCoalescedEvents?.() ?? []; for (const p of points.length ? points : [e]) touch.move(e.pointerId, p.clientX, p.clientY, p.timeStamp); };
    const up = (e: PointerEvent) => touch.up(e.pointerId, e.clientX, e.clientY, e.timeStamp);
    const cancel = (e: PointerEvent) => touch.cancel(e.pointerId);
    const away = () => touch.clear();
    const still = (e: Event) => { if (e.cancelable) e.preventDefault(); }; // no scrolling, zooming or going back
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", cancel);
    for (const type of STILL) el.addEventListener(type, still, { passive: false });
    document.addEventListener("visibilitychange", away); window.addEventListener("blur", away);
    return () => {
      touch.clear(); fingers.current = null;
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", cancel);
      for (const type of STILL) el.removeEventListener(type, still);
      document.removeEventListener("visibilitychange", away); window.removeEventListener("blur", away);
    };
  }, [area, send]);
  // A finger that was down on the last screen must not press anything on this one.
  useEffect(() => { fingers.current?.reset(); }, [screen]);
}

/** The back swipe at the screen's edge would leave the game, and a pull down would reload it. */
export function useStayOnPage() {
  useEffect(() => {
    const root = document.documentElement.style, before = root.overscrollBehavior;
    root.overscrollBehavior = "none";
    const stay = () => window.history.pushState(null, "", window.location.href);
    stay(); window.addEventListener("popstate", stay); return () => { window.removeEventListener("popstate", stay); root.overscrollBehavior = before; };
  }, []);
}

const TURN: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 };
export const Chevron = ({ dir, size = 28 }: { dir: Dir; size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} style={{ transform: `rotate(${TURN[dir]}deg)` }} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 15l7-7 7 7" /></svg>;
/** A dialog elsewhere on the page covers the area: nothing may go on repeating underneath it. */
const uncovered = (el: HTMLElement) => [...document.querySelectorAll('[role="dialog"]')].every(d => d.contains(el));

/** The main remote's menus: most of the screen, to swipe and tap. `dirs` are the directions that do something here. */
export function SwipeArea({ screen, label, dirs, names, press, focus, children }: {
  screen: string; label: string; dirs: Dir[]; names: Partial<Record<RhythmKey, string>>; press: (key: RhythmKey) => void; focus?: boolean; children: React.ReactNode;
}) {
  const area = useRef<HTMLDivElement>(null), now = useRef({ dirs, press }), since = useRef(Infinity), count = useRef(0);
  const [mark, setMark] = useState<{ key: RhythmKey; n: number } | null>(null);
  useEffect(() => { now.current = { dirs, press }; });
  useEffect(() => { since.current = performance.now(); }, [screen]);
  const send = useCallback((key: RhythmKey) => {
    if (key === "ok" ? performance.now() - since.current < ARM : !now.current.dirs.includes(key)) return;
    now.current.press(key); navigator.vibrate?.(8); setMark({ key, n: ++count.current });
  }, []);
  useSwipeFingers(area, screen, send, uncovered);
  useStayOnPage();
  useEffect(() => { if (focus) area.current?.focus(); }, [focus, screen]);

  return <div ref={area} className={styles.area} tabIndex={0} role="application" aria-label={label}
    onKeyDown={e => { const key = KEY_OF[e.key]; if (!key || (key === "ok" && (e.repeat || e.target !== e.currentTarget))) return; e.preventDefault(); send(key); }}>
    {dirs.map(dir => <i key={dir} className={`${styles.edge} ${styles[dir]}`} aria-hidden><Chevron dir={dir} /></i>)}
    {mark && <div key={mark.n} className={styles.flash} aria-hidden>{mark.key === "ok" ? <b>OK</b> : <Chevron dir={mark.key} size={160} />}</div>}
    <div className={styles.content} aria-live="polite">{children}</div>
    {/* For screen readers, which keep swipes for themselves. */}
    <div className={styles.unseen}>{(Object.entries(names) as [RhythmKey, string][]).map(([key, name]) => <button key={key} tabIndex={-1} onClick={() => send(key)}>{name}</button>)}</div>
  </div>;
}
