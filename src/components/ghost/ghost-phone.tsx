"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { getSocket } from "@/lib/socket";
import type { GhostAction, GhostStatus, Player } from "@/types/socket";
import { GhostIcon } from "@/components/game-icons";
import { SwipeSetup } from "@/components/swipe-setup";
import swipeStyles from "@/components/swipe-area.module.css";
import houseData from "@/lib/ghost/house.json";
import s from "./ghost.module.css";

type Act = (action: GhostAction) => void;

function Stick({ label, lit, onMove }: { label: string; lit?: boolean; onMove: (a: number | null, m: number) => void }) {
  const pad = useRef<HTMLDivElement>(null), knob = useRef<HTMLElement>(null), finger = useRef<number | null>(null), sent = useRef(0), send = useRef(onMove);
  useEffect(() => { send.current = onMove; }, [onMove]);
  useEffect(() => () => { if (finger.current !== null) send.current(null, 0); }, []);
  const at = (e: React.PointerEvent, force = false) => {
    const r = pad.current!.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1, d = Math.hypot(x, y), k = d > 1 ? 1 / d : 1;
    knob.current!.style.transform = `translate(${x * k * 85}%, ${y * k * 85}%)`;
    const now = performance.now(); if (!force && now - sent.current < 33) return; sent.current = now;
    send.current(d < 0.18 ? null : Math.atan2(y, x), Math.min(1, d * 1.25));
  };
  const end = (e: React.PointerEvent) => { if (finger.current !== e.pointerId) return; finger.current = null; knob.current!.style.transform = ""; send.current(null, -1); };
  return (
    <div ref={pad} role="application" aria-label={label} className={`${s.stick} ${lit ? s.lit : ""}`}
      onPointerDown={e => { if (finger.current !== null) return; finger.current = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } at(e, true); }}
      onPointerMove={e => { if (finger.current === e.pointerId) at(e); }} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <i ref={knob} /><span>{label}</span>
    </div>
  );
}

function Press({ kind, label, note, off, wait, onPress }: { kind?: "grab"; label: string; note?: string; off: boolean; wait: number; onPress: () => void }) {
  return <button className={`${s.act} ${kind ? s.grab : ""} ${off ? s.off : ""}`} onPointerDown={e => { e.preventDefault(); if (!off) navigator.vibrate?.(20); onPress(); }}>{label}{note && <small>{note}</small>}<i style={{ width: `${Math.min(1, wait) * 100}%` }} /></button>;
}

/** The private map: only the ghost and the spirits get one. */
function HouseMap({ status }: { status: GhostStatus }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current, x = c?.getContext("2d"), m = status.map; if (!c || !x || !m) return;
    const { grid, furniture, w, h } = houseData, k = c.width / w; x.clearRect(0, 0, c.width, c.height);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { x.fillStyle = grid[j][i] === "#" ? "#070912" : grid[j][i] === "+" ? "#3b4568" : "#262d49"; x.fillRect(i * k, j * k, k + 0.5, k + 0.5); }
    x.fillStyle = "#3d466c"; for (const f of furniture) { x.beginPath(); x.roundRect((f.x + 0.08) * k, (f.y + 0.08) * k, (f.w - 0.16) * k, (f.h - 0.16) * k, k * 0.2); x.fill(); }
    let door = -1; const seen = new Set<string>();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (grid[j][i] === "+" && !seen.has(`${i},${j}`)) {
      door++; const wide = grid[j][i + 1] === "+", tall = !wide && grid[j + 1]?.[i] === "+"; seen.add(wide ? `${i + 1},${j}` : `${i},${j + (tall ? 1 : 0)}`);
      if (m.seals.includes(door)) { x.fillStyle = "#5cb8ff"; x.fillRect(i * k, j * k, k * (wide ? 2 : 1), k * (tall ? 2 : 1)); }
    }
    x.fillStyle = "#ffa733"; for (const [a, b] of m.cells) { x.beginPath(); x.arc(a * k, b * k, k * 0.22, 0, 7); x.fill(); }
    for (const [a, b, face, light, color] of m.hunters) {
      if (light) { x.fillStyle = "#ffe9a855"; x.beginPath(); x.moveTo(a * k, b * k); x.arc(a * k, b * k, 7.5 * k, face - 0.42, face + 0.42); x.fill(); }
      x.fillStyle = color; x.beginPath(); x.arc(a * k, b * k, k * 0.45, 0, 7); x.fill();
      x.strokeStyle = "#fff"; x.lineWidth = k * 0.13; x.beginPath(); x.moveTo(a * k, b * k); x.lineTo((a + Math.cos(face) * 0.85) * k, (b + Math.sin(face) * 0.85) * k); x.stroke();
    }
    const [a, b, face] = m.me, ghost = status.role === "ghost"; x.fillStyle = ghost ? "#ffffff" : status.color; x.shadowColor = "#9fdcff"; x.shadowBlur = k;
    x.beginPath(); x.arc(a * k, b * k, k * 0.6, 0, 7); x.fill(); x.beginPath(); x.moveTo((a + Math.cos(face) * 1.15) * k, (b + Math.sin(face) * 1.15) * k); x.lineTo((a + Math.cos(face + 1) * 0.6) * k, (b + Math.sin(face + 1) * 0.6) * k); x.lineTo((a + Math.cos(face - 1) * 0.6) * k, (b + Math.sin(face - 1) * 0.6) * k); x.fill(); x.shadowBlur = 0;
  }, [status]);
  return <canvas ref={ref} width={houseData.w * 24} height={houseData.h * 24} aria-label="Map of the house" />;
}

/** A heartbeat you feel (Android) and hear (every phone). It never says which way the ghost is. */
function useHeartbeat(near: number) {
  const level = useRef(0), ctx = useRef<AudioContext | null>(null);
  useEffect(() => { level.current = near; }, [near]);
  useEffect(() => {
    let timer = 0;
    const thump = (at: number, v: number) => { const c = ctx.current; if (!c || c.state !== "running") return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.17); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.2); };
    const beat = () => { const n = level.current; if (n > 0.02) { navigator.vibrate?.([25 + n * 60, 90, 20 + n * 45]); thump(0, 0.25 + n * 0.75); thump(0.17, 0.15 + n * 0.5); } timer = window.setTimeout(beat, n > 0.02 ? 1050 - n * 620 : 150); };
    const wake = () => { ctx.current ??= new AudioContext(); if (ctx.current.state === "suspended") void ctx.current.resume(); };
    beat(); window.addEventListener("pointerdown", wake);
    return () => { clearTimeout(timer); window.removeEventListener("pointerdown", wake); void ctx.current?.close(); ctx.current = null; };
  }, []);
}

const KEYS: Record<string, [number, number]> = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0] };
const AIM: Record<string, [number, number]> = { arrowup: [0, -1], arrowleft: [-1, 0], arrowdown: [0, 1], arrowright: [1, 0] };

/** `main`: this phone is the main remote, which sets the game up by swiping. */
export function GhostPhone({ player, roomCode, main }: { player: Player; roomCode: string; main: boolean }) {
  const [st, setSt] = useState<GhostStatus | null>(null);
  const act = useCallback<Act>(action => { getSocket().emit("ghost_input", { roomCode, action }); }, [roomCode]);
  const move = useCallback((a: number | null, m: number) => act({ kind: "move", a, m: Math.max(0, m) }), [act]);
  // m is -1 when the thumb lifts: that switches the light off. A thumb resting in the middle keeps it on.
  const aim = useCallback((a: number | null, m: number) => act({ kind: "aim", on: m >= 0, a }), [act]);
  const role = useRef("hunter");
  useEffect(() => { const sock = getSocket(); sock.on("ghost_status", setSt); return () => { sock.off("ghost_status", setSt); }; }, []);
  useEffect(() => { role.current = st?.role ?? "hunter"; }, [st?.role]);
  // On a computer: WASD to walk, arrows for the light, space and shift for the buttons.
  useEffect(() => {
    const held = new Set<string>(), sum = (map: typeof KEYS) => { let x = 0, y = 0; for (const k of held) if (map[k]) { x += map[k][0]; y += map[k][1]; } return x || y ? Math.atan2(y, x) : null; };
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), down = e.type === "keydown"; if (e.repeat || e.ctrlKey || e.metaKey) return;
      if (KEYS[k] || AIM[k]) { e.preventDefault(); if (down) held.add(k); else held.delete(k); if (KEYS[k]) { const a = sum(KEYS); move(a, a === null ? 0 : 1); } else { const a = sum(AIM); aim(a, a === null ? -1 : 1); } }
      else if (down && k === " ") { e.preventDefault(); act({ kind: role.current === "ghost" ? "grab" : "spirit" }); }
      else if (down && k === "shift") act({ kind: "slip" });
    };
    window.addEventListener("keydown", key); window.addEventListener("keyup", key);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); };
  }, [act, aim, move]);
  useHeartbeat(st?.phase === "playing" ? st.near : 0);
  const scared = st?.scared || (st?.caught && st.role === "hunter");
  useEffect(() => { if (scared) navigator.vibrate?.([300, 60, 200]); }, [scared]);

  const theme = { "--c": st?.color ?? player.color } as CSSProperties;
  const page = (title: string, text: string, body?: React.ReactNode, foot?: React.ReactNode) => <div className={`${s.phone} ${s.menu}`} style={theme}><div><h1>{title}</h1><p>{text}</p></div><div className={s.stack}>{body || <GhostIcon size={170} className={s.emblem} />}</div>{foot ?? <span />}</div>;
  if (!st) return page("Ghost House", "Opening the front door…");
  if (!st.seated) return page("The house is full", "Eight people are playing already. You can join when somebody leaves.");

  if (st.phase === "lobby" && main && st.lead) return <SwipeSetup name="Ghost House" head={<><i style={{ background: st.color }} />{player.name}</>} rows={[
    { id: "cpus", label: "Computer players", value: st.cpus ? String(st.cpus) : "none", note: st.players + st.cpus < 3 ? "More are added, so there are 3 in the house" : "They fill up the house", change: dir => act({ kind: "lobby", what: "cpus", dir }) },
    { id: "length", label: "Length", value: st.short ? "Short" : "Full", note: st.short ? "3 rounds at most" : "Everyone is the ghost once", change: dir => act({ kind: "lobby", what: "length", dir }) },
  ]}>
    <button className={swipeStyles.ready} aria-pressed={st.ready} onClick={() => act({ kind: "ready" })}>{st.ready ? "Ready (tap to cancel)" : "I'm ready"}</button>
  </SwipeSetup>;
  if (st.phase === "lobby") return page("Ghost House", st.ready ? "Waiting for the others to be ready." : "Tap Ready when you want to start.",
    st.lead && <>
      <div className={s.row}>Computer players<span><button aria-label="Fewer" onClick={() => act({ kind: "lobby", what: "cpus", dir: -1 })}>−</button>{st.cpus}<button aria-label="More" onClick={() => act({ kind: "lobby", what: "cpus", dir: 1 })}>+</button></span></div>
      <div className={s.row}>{st.short ? "Short game" : "Everyone is the ghost once"}<span><button aria-label="Change length" onClick={() => act({ kind: "lobby", what: "length", dir: 1 })}>⇄</button></span></div>
    </>,
    <button className={`${s.cta} ${st.ready ? s.on : ""}`} onClick={() => act({ kind: "ready" })}>{st.ready ? "Ready! Tap to undo" : "Ready"}</button>);
  if (st.phase === "matchover") return page(st.isWinner ? "You win!" : st.winner, `You scored ${st.score} ${st.score === 1 ? "point" : "points"}.`, null, <button className={s.cta} onClick={() => act({ kind: "ready" })}>Play again</button>);
  if (st.phase === "roundover") return page(st.ending === "banished" ? "The ghost is gone!" : st.ending === "caught" ? "The ghost got everyone" : "Sunrise!", `You got ${st.gained} ${st.gained === 1 ? "point" : "points"} this round. Watch the TV to see where the ghost really was.`);
  if (st.phase === "intro") return st.role === "ghost"
    ? page("You are the ghost", "Keep your phone to yourself! Nobody can see you on the TV. Sneak up behind people and tap Grab. Light burns you, and Slip takes you through a wall.")
    : page("You are a hunter", `${st.ghostName} is the ghost. Left thumb walks, right thumb shines your flashlight. Your phone beats when the ghost is close.`);

  if (st.role === "ghost") return (
    <div className={`${s.phone} ${s.play} ${st.lit > 0.2 ? s.burnt : ""}`} style={theme}>
      <div className={s.info}><span>{st.lit > 0.2 ? "You're in the light! Run!" : `${st.left} left to grab`}</span><div className={s.meter} aria-label="Your strength"><i className={st.hp < 0.35 ? s.low : ""} style={{ width: `${st.hp * 100}%` }} /></div><em>{st.clock}</em></div>
      <div className={s.center}><HouseMap status={st} /></div>
      <div className={s.left}><Stick label="Float" onMove={move} /></div>
      <div className={s.right}>
        <Press kind="grab" label="Grab" off={st.grabCd > 0 || st.lit > 0.35} wait={st.grabCd} onPress={() => act({ kind: "grab" })} />
        <Press label="Slip" note={st.canSlip ? "through this wall" : "face a wall"} off={st.slipCd > 0 || !st.canSlip} wait={st.slipCd} onPress={() => act({ kind: "slip" })} />
      </div>
    </div>
  );
  if (st.role === "spirit") return (
    <div className={`${s.phone} ${s.play}`} style={theme}>
      <div className={s.info}><span>You&apos;re a spirit. Help the hunters!</span><em>{st.clock}</em></div>
      <div className={s.center}>{st.map ? <HouseMap status={st} /> : null}</div>
      <div className={s.left}><Stick label="Float" onMove={move} /></div>
      <div className={s.right}><Press label={st.act === "seal" ? "Shut door" : "Light room"} note={st.actCd ? `ready in ${st.actCd}` : st.act === "seal" ? "keeps the ghost out" : "burns the ghost"} off={st.actCd > 0} wait={st.actCd / 8} onPress={() => act({ kind: "spirit" })} /></div>
    </div>
  );
  return (
    <div className={`${s.phone} ${s.play} ${scared ? s.fright : ""}`} style={theme}>
      <div className={s.info}><span>Battery</span><div className={s.meter}><i className={st.battery < 25 ? s.low : ""} style={{ width: `${st.battery}%` }} /></div><em>{st.clock}</em></div>
      <div className={s.center}><div className={`${s.heart} ${st.near > 0.02 ? s.beat : ""}`} style={{ "--n": st.near, "--t": `${Math.round((1050 - st.near * 620) / 50) * 50}ms` } as CSSProperties}>
        {st.caught ? "It got you!" : scared ? "It grabbed you! Run!" : st.battery < 5 ? "No battery. Find an orange one" : st.near > 0.55 ? "It's right here!" : st.near > 0.02 ? "Something is close" : "All quiet"}
      </div></div>
      <div className={s.left}><Stick label="Walk" onMove={move} /></div>
      <div className={s.right}><Stick label="Flashlight" lit={st.light} onMove={aim} /></div>
    </div>
  );
}
