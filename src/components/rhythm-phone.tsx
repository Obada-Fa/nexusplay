"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";
import { ordinal } from "@/lib/format";
import { ClockSync } from "@/lib/rhythm/clock";
import { DIR_COLOR, VERDICT_COLOR } from "@/lib/rhythm/render";
import { SwipeDetector } from "@/lib/rhythm/swipe";
import { MenuSwipe } from "@/lib/rhythm/menu-swipe";
import { LEVELS } from "@/lib/rhythm/types";
import type { Dir, Player, RhythmAction, RhythmKey, RhythmLevel, RhythmStatus } from "@/types/socket";
import styles from "./rhythm-phone.module.css";

const TURN: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 }, ABOUT = ["At most one arrow a beat", "Every half beat", "Fast, now and then two thumbs"], MINE = "nexus:arrowjam-me";
const Arrow = ({ dir, size }: { dir: Dir; size: number }) => <svg viewBox="0 0 24 24" width={size} height={size} style={{ transform: `rotate(${TURN[dir]}deg)` }} aria-hidden><path d="M12 3l8 9h-5v9H9v-9H4z" fill="currentColor" /></svg>;
const mine = (): { level: RhythmLevel; shift: number } => {
  try { const m = JSON.parse(localStorage.getItem(MINE) ?? ""); return { level: [0, 1, 2].includes(m?.level) ? m.level : 0, shift: Number.isFinite(m?.shift) ? m.shift : 0 }; } catch { return { level: 0, shift: 0 }; }
};

export function RhythmController({ player, roomCode, status, lead }: { player: Player; roomCode: string; status: RhythmStatus | null; lead: string | null }) {
  const act = (action: RhythmAction) => getSocket().emit("rhythm_action", { roomCode, action });
  // This phone remembers its level and its own part of the TV set-up.
  useEffect(() => { getSocket().emit("rhythm_action", { roomCode, action: { kind: "hello", ...mine() } }); }, [roomCode]);
  const level = status?.level, shift = status?.shift, known = useRef(false);
  useEffect(() => {
    if (level === undefined || shift === undefined) return;
    const was = mine();
    if (!known.current && (level !== was.level || shift !== was.shift)) { known.current = level === was.level; return; } // our hello is still on its way
    known.current = true;
    try { localStorage.setItem(MINE, JSON.stringify({ level, shift })); } catch { /* private tab */ }
  }, [level, shift]);
  // The back swipe at the screen's edge would leave the game, and a pull down would reload it.
  useEffect(() => {
    const root = document.documentElement.style, before = root.overscrollBehavior;
    root.overscrollBehavior = "none";
    const stay = () => window.history.pushState(null, "", window.location.href);
    stay(); window.addEventListener("popstate", stay); return () => { window.removeEventListener("popstate", stay); root.overscrollBehavior = before; };
  }, []);

  if (!status) return <div className={styles.wait}><h2>ArrowJam</h2><p>Waiting for the TV…</p></div>;
  const s = status;
  if ((s.screen === "play" && s.playing) || (s.screen === "setup" && (s.live || !s.lead))) return <Pad player={player} roomCode={roomCode} status={s} setup={s.screen === "setup"} />;

  const place = s.queue ? <p className={styles.queue}>{s.screen === "play" ? s.queue === 1 ? "You're next: you play the next song" : `${ordinal(s.queue)} in line` : `You wait this one out. ${ordinal(s.queue)} in line`}</p> : s.screen === "play" ? <p className={styles.queue}>You play the next song</p> : null;
  const remote = s.lead && s.screen !== "play";
  return <div className={remote ? `${styles.menu} ${styles.leading}` : styles.menu}>
    <div className={styles.top}>
      {s.screen === "results" && s.place > 0 ? <div className={styles.result}><strong>{s.players > 1 ? ordinal(s.place) : s.score.toLocaleString("en-US")}</strong><span>{s.players > 1 ? `${s.score.toLocaleString("en-US")} points · ` : ""}{Math.round(s.accuracy * 100)}% · {s.best} in a row</span></div>
        : <h2>{s.screen === "play" ? s.song : s.screen === "loading" ? "Get ready…" : s.lead && s.screen === "remove" ? "Remove from the TV?" : s.lead ? "Choose a song" : `${lead ?? "The main remote"} picks the song`}</h2>}
      {place}
      <fieldset className={styles.levels}><legend>Your level</legend>{LEVELS.map((name, i) => <button key={name} aria-pressed={s.level === i} onClick={() => act({ kind: "level", value: i as RhythmLevel })}>{name}</button>)}</fieldset>
      <p className={styles.about}>{ABOUT[s.level]}. Every level can reach 100,000.</p>
    </div>
    {remote && <SwipeRemote screen={`${s.screen}:${s.setUp}`} focus={s.focus} hint={s.hint} press={key => act({ kind: "key", key })} />}
  </div>;
}

const KEY_OF: Record<string, RhythmKey> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "ok", " ": "ok" };
const NAMES: [RhythmKey, string][] = [["up", "Up"], ["down", "Down"], ["left", "Left"], ["right", "Right"], ["ok", "OK"]];
const DIRS: Dir[] = ["up", "right", "down", "left"];
const STILL = ["touchstart", "touchmove", "gesturestart", "contextmenu"];

/** The main remote in the menus: the TV's selection, on an area to swipe and tap. */
function SwipeRemote({ screen, focus, hint, press }: { screen: string; focus: string; hint: string; press: (key: RhythmKey) => void }) {
  const area = useRef<HTMLDivElement>(null), fingers = useRef<MenuSwipe | null>(null), sender = useRef(press), [mark, setMark] = useState<{ key: RhythmKey; n: number } | null>(null), count = useRef(0);
  useEffect(() => { sender.current = press; });
  const send = useCallback((key: RhythmKey) => { sender.current(key); navigator.vibrate?.(8); setMark({ key, n: ++count.current }); }, []);
  useEffect(() => {
    const el = area.current!, touch = new MenuSwipe(send, () => !document.hidden && getSocket().connected && !el.closest("[inert]"));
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
  }, [send]);
  // A finger that was down on the last screen must not press anything on this one.
  useEffect(() => { fingers.current?.reset(); }, [screen]);

  return <div ref={area} className={styles.swipe} tabIndex={0} role="application" aria-label="TV remote. Swipe or use the arrow keys to move, tap or press Enter for OK."
    onKeyDown={e => { const key = KEY_OF[e.key]; if (!key || (key === "ok" && (e.repeat || e.target !== e.currentTarget))) return; e.preventDefault(); send(key); }}>
    {DIRS.map(dir => <i key={dir} className={`${styles.edge} ${styles[`edge-${dir}`]}`} aria-hidden><Arrow dir={dir} size={28} /></i>)}
    {mark && <div key={mark.n} className={styles.flash} style={{ color: mark.key === "ok" ? "#ff5fa2" : DIR_COLOR[mark.key] }} aria-hidden>{mark.key === "ok" ? <b>OK</b> : <Arrow dir={mark.key} size={150} />}</div>}
    <div className={styles.focus} aria-live="polite"><b>{focus}</b><span>{hint}</span></div>
    <p className={styles.how} aria-hidden><strong>Swipe to move · Tap for OK</strong><span>Keep your finger down to go on</span></p>
    {/* For screen readers, which keep swipes for themselves. */}
    <div className={styles.unseen}>{NAMES.map(([key, name]) => <button key={key} tabIndex={-1} onClick={() => send(key)}>{name}</button>)}</div>
  </div>;
}

/** The swipe area. It never shows coming arrows: those are on the TV. */
function Pad({ player, roomCode, status, setup }: { player: Player; roomCode: string; status: RhythmStatus; setup: boolean }) {
  const area = useRef<HTMLDivElement>(null), sync = useRef<ClockSync | null>(null), [mark, setMark] = useState<{ dir: Dir; n: number } | null>(null), live = useRef(status.live);
  useEffect(() => { live.current = status.live; }, [status.live]);
  useEffect(() => {
    const socket = getSocket(), clock = new ClockSync(), el = area.current!; sync.current = clock;
    let count = 0, timer: ReturnType<typeof setTimeout>;
    // Five times a second at first, then once a second.
    const ping = () => { const sent = performance.now(); socket.volatile.emit("rhythm_ping", {}, server => clock.add(sent, server, performance.now())); timer = setTimeout(ping, count++ < 25 ? 200 : 1000); };
    const fresh = () => { if (document.hidden) return; clock.clear(); count = 0; clearTimeout(timer); ping(); };
    const probe = (_: unknown, ack: () => void) => ack();
    ping(); document.addEventListener("visibilitychange", fresh); socket.on("connect", fresh); socket.on("rhythm_probe", probe);

    const fingers = new Map<number, SwipeDetector>(); let n = 0;
    const down = (e: PointerEvent) => { fingers.set(e.pointerId, new SwipeDetector(e.clientX, e.clientY, e.timeStamp)); };
    const move = (e: PointerEvent) => {
      const finger = fingers.get(e.pointerId); if (!finger) return;
      const points = e.getCoalescedEvents?.() ?? [];
      for (const p of points.length ? points : [e]) {
        const hit = finger.move(p.clientX, p.clientY, p.timeStamp); if (!hit) continue;
        if (live.current) socket.emit("rhythm_swipe", { roomCode, dir: hit.dir, t: clock.ready ? hit.t + clock.offset : null });
        navigator.vibrate?.(8); setMark({ dir: hit.dir, n: ++n }); break;
      }
    };
    const up = (e: PointerEvent) => { move(e); fingers.delete(e.pointerId); };
    const still = (e: Event) => { if (e.cancelable) e.preventDefault(); }; // no scrolling, zooming or going back
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    for (const type of ["touchstart", "touchmove", "gesturestart", "contextmenu"]) el.addEventListener(type, still, { passive: false });
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", fresh); socket.off("connect", fresh); socket.off("rhythm_probe", probe); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); for (const type of ["touchstart", "touchmove", "gesturestart", "contextmenu"]) el.removeEventListener(type, still); };
  }, [roomCode]);
  const { verdict, beats } = status, bad = verdict === "MISS" || verdict === "WRONG WAY";
  useEffect(() => { if (beats && bad) navigator.vibrate?.([18, 40, 18]); }, [beats, bad]);

  return <div ref={area} className={styles.pad} style={{ ["--me" as string]: player.color }}>
    <div className={styles.score}><b>{player.name}</b>{!setup && <strong>{status.score.toLocaleString("en-US")}</strong>}<span>{setup ? "" : LEVELS[status.level]}</span></div>
    <div className={styles.middle}>
      {status.countdown ? <em>{status.countdown}</em> : mark ? <div key={mark.n} className={styles.mark} style={{ color: DIR_COLOR[mark.dir] }}><Arrow dir={mark.dir} size={150} /></div> : <div className={styles.idle}><Arrow dir="up" size={110} /></div>}
      <p className={styles.verdict} style={{ color: VERDICT_COLOR[verdict ?? ""] ?? "#fff" }}>{setup ? status.setUp ? "Thanks!" : !status.live ? "Get ready" : `${beats} of 8` : verdict ?? "Swipe anywhere"}</p>
    </div>
    <p className={styles.eyes}>{setup ? status.live ? "Listen to four beats, then swipe up on every beat" : status.setUp ? "The song starts from the main remote" : "The TV will play a beat to swipe along with" : status.combo > 1 ? `${status.combo} in a row` : "Keep your eyes on the TV"}</p>
  </div>;
}
