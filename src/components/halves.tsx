"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./halves.module.css";

/** How far the knob goes, and how far a thumb must move before it steers: resting it changes nothing. */
const REACH = 56, DEAD = 10;

/**
 * The phone as nothing but a controller: the left half is a stick that stands wherever the thumb comes down, the right
 * half is one button. `steer` gets the angle, or null when the thumb is back in the middle or gone; `press` hears when the button goes down and up.
 * `top`: a second button above it, which may be held as well. `off`: it has nothing to do just now.
 */
export function Halves({ label, steer, press, top }: { label: string; steer: (angle: number | null) => void; press: (down: boolean) => void; top?: { label: string; off: boolean; press: (down: boolean) => void } }) {
  const stick = useRef<HTMLDivElement>(null), knob = useRef<HTMLDivElement>(null);
  const thumb = useRef<{ id: number; x: number; y: number; steers: boolean } | null>(null), finger = useRef<number | null>(null), second = useRef<number | null>(null);
  const [held, setHeld] = useState(false), [topHeld, setTopHeld] = useState(false);
  const calls = useRef({ steer, press, top: top?.press });
  useEffect(() => { calls.current = { steer, press, top: top?.press }; });

  const rest = () => { if (thumb.current?.steers) calls.current.steer(null); thumb.current = null; if (stick.current) { stick.current.removeAttribute("style"); stick.current.dataset.on = "false"; } if (knob.current) knob.current.style.transform = ""; };
  const release = () => { if (finger.current === null) return; finger.current = null; calls.current.press(false); setHeld(false); };
  const releaseTop = () => { if (second.current === null) return; second.current = null; calls.current.top?.(false); setTopHeld(false); };
  // A call or another app takes the fingers away without telling the page.
  useEffect(() => {
    const drop = () => { rest(); release(); releaseTop(); };
    window.addEventListener("blur", drop); document.addEventListener("visibilitychange", drop);
    return () => { drop(); window.removeEventListener("blur", drop); document.removeEventListener("visibilitychange", drop); };
  }, []);

  const place = (x: number, y: number) => { if (stick.current) { stick.current.style.left = `${x}px`; stick.current.style.top = `${y}px`; } };
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (thumb.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    thumb.current = { id: e.pointerId, x, y, steers: false };
    place(x, y); if (stick.current) stick.current.dataset.on = "true";
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const t = thumb.current; if (t?.id !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const dx = x - t.x, dy = y - t.y, d = Math.hypot(dx, dy);
    if (d < DEAD) { if (t.steers) { t.steers = false; if (knob.current) knob.current.style.transform = ""; calls.current.steer(null); } return; }
    t.steers = true;
    const angle = Math.atan2(dy, dx), cos = Math.cos(angle), sin = Math.sin(angle), k = Math.min(d, REACH);
    // The stick comes along with a thumb that goes further, so turning back works at once.
    if (d > REACH) { t.x = x - cos * REACH; t.y = y - sin * REACH; place(t.x, t.y); }
    if (knob.current) knob.current.style.transform = `translate(${cos * k}px, ${sin * k}px)`;
    calls.current.steer(angle);
  };
  const up = (e: React.PointerEvent) => { if (thumb.current?.id === e.pointerId) rest(); };

  const hold = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (finger.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current = e.pointerId; calls.current.press(true); setHeld(true);
  };
  const letGo = (e: React.PointerEvent) => { if (finger.current === e.pointerId) release(); };
  const holdTop = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (second.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    second.current = e.pointerId; calls.current.top?.(true); setTopHeld(true);
  };
  const letGoTop = (e: React.PointerEvent) => { if (second.current === e.pointerId) releaseTop(); };
  const still = (e: React.MouseEvent) => e.preventDefault();

  const button = <button className={styles.right} data-held={held} onPointerDown={hold} onPointerUp={letGo} onPointerCancel={letGo} onContextMenu={still}>{label}</button>;
  return <div className={styles.halves}>
    <div className={styles.left} aria-label="Drag to steer" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={still}>
      <div className={styles.stick} ref={stick} data-on="false"><div className={styles.knob} ref={knob} /></div>
    </div>
    {top ? <div className={styles.stack}>
      <button className={styles.top} data-off={top.off} data-held={topHeld} onPointerDown={holdTop} onPointerUp={letGoTop} onPointerCancel={letGoTop} onContextMenu={still}>{top.label}</button>
      {button}
    </div> : button}
  </div>;
}
