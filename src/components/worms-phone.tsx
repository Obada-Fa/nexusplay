"use client";

import { useCallback, useEffect, useState } from "react";
import { getSocket } from "@/lib/socket";
import { WEAPON, WEAPONS } from "@/lib/worms/weapons";
import type { Player, WormsAction, WormsKey, WormsStatus } from "@/types/socket";
import { SwipeSetup } from "./swipe-setup";
import { WeaponPicture } from "./weapon-picture";
import paint from "./paint-phone.module.css";
import swipeStyles from "./swipe-area.module.css";
import styles from "./worms-phone.module.css";

type Setting = "theme" | "length" | "worms" | "time" | "cpus";
const KEYS: WormsKey[] = ["left", "right", "up", "down", "fire", "jump", "backflip"];
const Arrow = ({ turn }: { turn: number }) => <svg viewBox="-24 -24 48 48" aria-hidden><path d="M0 -17L19 14H-19z" transform={`rotate(${turn})`} /></svg>;

function HoldButton({ k, roomCode, className, label, children }: { k: WormsKey; roomCode: string; className?: string; label: string; children: React.ReactNode }) {
  const [held, setHeld] = useState(false);
  const send = (down: boolean) => { getSocket().emit("worms_input", { roomCode, action: { kind: "key", key: k, down } }); setHeld(down); };
  return <button className={className} data-held={held} aria-label={label} onContextMenu={e => e.preventDefault()}
    onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); send(true); navigator.vibrate?.(10); }}
    onPointerUp={() => held && send(false)} onPointerCancel={() => held && send(false)} onLostPointerCapture={() => held && send(false)}>{children}</button>;
}

/** WormBlitz on the phone, in the team's colour. Cross, Jump and Fire lie and measure as they always did (worms-phone.module.css). */
export function WormsPhone({ player, roomCode, status, main }: { player: Player; roomCode: string; status: WormsStatus | null; main: boolean }) {
  const [sheet, setSheet] = useState(false);
  const act = useCallback((action: WormsAction) => getSocket().emit("worms_input", { roomCode, action }), [roomCode]);
  useEffect(() => {
    const release = () => { for (const key of KEYS) act({ kind: "key", key, down: false }); };
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", release);
    return () => { release(); window.removeEventListener("blur", release); document.removeEventListener("visibilitychange", release); };
  }, [act]);

  const colour = { "data-paint": true, style: { background: status?.color ?? player.color } };
  const page = (children: React.ReactNode) => <div className={`${paint.page} ${styles.page}`} {...colour}>{children}</div>;
  if (!status) return page(<h2>One moment…</h2>);
  const teams = <ol className={styles.teams}>{status.teams.map(t => <li key={t.name} data-out={!t.alive}><b>{t.name}</b><span>{t.alive ? t.hp : "Out"}</span><i style={{ width: `${Math.min(100, t.hp / Math.max(1, t.max) * 100)}%`, background: t.color }} /></li>)}</ol>;
  const ready = () => act({ kind: "ready" });

  if (status.phase === "lobby") {
    if (!status.seated) return page(<><h2 className={paint.wide}>You play {status.soon ? "in the next battle" : "in 2 battles"}</h2><p>All 4 teams are taken. The winner stays, the others make room for whoever is waiting. You are number {status.queue} in line.</p></>);
    const rows: [Setting, string, string][] = [["theme", "Map", status.theme], ["length", "Match", status.length === "party" ? "Party" : "Classic"], ["worms", "Worms", `${status.wormsPer} per team`], ["time", "Turn", `${status.turnTime} seconds`], ["cpus", "Computer", status.cpus ? `${status.cpus} ${status.cpus === 1 ? "team" : "teams"}` : "no team"]];
    if (main && status.isHost) return <SwipeSetup name="WormBlitz" head={<><i style={{ background: colour.style.background }} />{player.name}</>} rows={rows.map(([id, label, value]) => ({ id, label, value, change: (dir: 1 | -1) => act({ kind: "lobby", what: id, dir }) }))}>
      <button className={swipeStyles.ready} aria-pressed={status.ready} onClick={ready}>{status.ready ? "Ready (tap to cancel)" : "Ready"}</button>
    </SwipeSetup>;
    return page(<>
      <h2 className={paint.wide}>{player.name}</h2>
      <ul className={styles.rows}>{rows.map(([id, label, value]) => <li key={id}><span>{label}</span>
        {status.isHost && <button aria-label={`${label}: back`} onClick={() => act({ kind: "lobby", what: id, dir: -1 })}><Arrow turn={-90} /></button>}<b>{value}</b>
        {status.isHost && <button aria-label={`${label}: on`} onClick={() => act({ kind: "lobby", what: id, dir: 1 })}><Arrow turn={90} /></button>}</li>)}</ul>
      <button className={paint.again} aria-pressed={status.ready} onClick={ready}>{status.ready ? "Ready (tap to cancel)" : "Ready"}</button>
    </>);
  }
  if (status.phase === "gameover") return page(<><h2 className={paint.wide}>{status.isWinner ? "You win!" : status.winner ? `${status.winner} won` : "Nobody is left"}</h2>{teams}<button className={paint.again} disabled={!status.canRematch} onClick={ready}>Next battle</button></>);
  if (!status.seated) return page(<><h2 className={paint.wide}>You play {status.soon ? "in the next battle" : "in 2 battles"}</h2>{status.playing && <p className={paint.wide}>Now: {status.playing}</p>}{teams}</>);
  if (!status.myTurn) {
    const left = status.teams.find(t => t.name === status.teamName)?.alive ?? 0, own = status.playing === status.teamName && (status.phase === "settle" || status.phase === "resolve");
    const [title, text] = left === 0 ? ["Your team is out", "Watch how it ends"] : status.phase === "intro" ? ["Here come the worms", "Find yours on the TV"] : own ? ["That was your turn", "See on the TV what it did"] : [`${status.playing}'s turn`, "Watch the TV"];
    return page(<><h2 className={paint.wide}>{title}</h2><p className={paint.wide}>{text}</p>{teams}</>);
  }

  const w = WEAPON[status.weapon], ammo = status.ammo[status.weapon], wind = Math.round(status.wind * 100), starting = status.phase === "turnstart";
  const fire = starting ? "Wait" : status.sheep ? "Boom" : status.targeting ? "Mark" : status.jet > 0 ? "Stop" : w.mode === "charge" || status.weapon === "homing" ? "Fire" : status.weapon === "skip" ? "Skip" : "Use";
  const hint = status.jet > 0 ? `Fuel ${status.jet.toFixed(1)}` : status.targeting ? "The arrows move the cross. Mark confirms." : status.sheep ? "Boom blows up the sheep!" : status.weapon === "shotgun" && status.shotsLeft > 0 ? "1 more shot" : w.hint.replace("FIRE", "Fire").replace("UP to thrust, ←→ to steer", "Up to fly, left and right to steer");
  return <div className={`${paint.page} ${styles.pad}`} {...colour}><div className={styles.play}>
    <div className={styles.words}>
      <div className={styles.head}><p><b>{status.wormName}</b><span>{status.teamName} {status.myHp}</span></p>
        <p className={styles.clock} data-run={status.retreat}><b>{status.timer}</b><span>{status.retreat ? "Run!" : wind ? <><svg viewBox="-36 -36 72 72" aria-label={wind < 0 ? "Wind to the left" : "Wind to the right"}><path d="M-30 -14H2V-32L34 0L2 32V14H-30z" transform={wind < 0 ? "scale(-1 1)" : undefined} /></svg>{Math.abs(wind)}</> : "No wind"}</span></p></div>
      <button className={styles.weapon} disabled={status.retreat || status.charging} onClick={() => setSheet(true)}><WeaponPicture id={w.id} /><span><b>{w.name}{ammo >= 0 && ` ×${ammo}`}</b><small>{hint}</small></span></button>
      {w.fuse && !status.retreat && <div className={styles.fuses} role="group" aria-label="Seconds until it goes off">{[1, 2, 3, 4, 5].map(v => <button key={v} aria-pressed={status.fuse === v} onClick={() => act({ kind: "fuse", value: v })}>{v}s</button>)}</div>}
    </div>
    <div className={styles.controls}>
      <div className={styles.cross}>
        <i /><HoldButton k="up" label="Up" roomCode={roomCode}><Arrow turn={0} /></HoldButton><i />
        <HoldButton k="left" label="Left" roomCode={roomCode}><Arrow turn={-90} /></HoldButton>
        <HoldButton k="backflip" label="Backflip" roomCode={roomCode}>Flip</HoldButton>
        <HoldButton k="right" label="Right" roomCode={roomCode}><Arrow turn={90} /></HoldButton>
        <i /><HoldButton k="down" label="Down" roomCode={roomCode}><Arrow turn={180} /></HoldButton><i />
      </div>
      <div className={styles.right}>
        <HoldButton k="jump" label="Jump" roomCode={roomCode} className={styles.jump}>Jump</HoldButton>
        <HoldButton k="fire" label={fire} roomCode={roomCode} className={styles.fire}><i style={{ height: `${status.power * 100}%` }} /><span data-wait={starting}>{fire}</span></HoldButton>
      </div>
    </div>
    {sheet && !status.retreat && <div className={styles.sheet} onClick={() => setSheet(false)}><div onClick={e => e.stopPropagation()}>
      <div className={styles.close}><b>Choose a weapon</b><button onClick={() => setSheet(false)}>Close</button></div>
      <div className={styles.grid}>{WEAPONS.map(x => {
        const n = status.ammo[x.id], locked = status.locked.includes(x.id);
        return <button key={x.id} disabled={n === 0 || locked} aria-pressed={x.id === status.weapon} onClick={() => { act({ kind: "weapon", id: x.id }); setSheet(false); }}><WeaponPicture id={x.id} /><b>{x.name}</b>{(locked || n >= 0) && <em>{locked ? `From round ${x.delay + 1}` : n ? `${n} left` : "None left"}</em>}</button>;
      })}</div>
    </div></div>}
  </div></div>;
}
