"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { getSocket } from "@/lib/socket";
import type { DotsInput, DotsStatus, Player } from "@/types/socket";
import { NAMES, type Building, type Unit } from "@/lib/dots/engine";
import { MODEL_OF } from "@/lib/dots/models";
import { RES } from "@/lib/dots/world";
import { DotModel, ResIcon } from "./pictures";
import { PhoneGlobe, phoneWorld } from "./phone-globe";
import s from "./dots.module.css";

const BUILD: Building[] = ["hq", "works", "barracks", "tower", "factory"], TRAIN: Unit[] = ["soldier", "tank"];
const time = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
const place = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
/** A price as small pictures: 60 gold, 20 steel. */
const Price = ({ cost }: { cost: number[] }) => <small>{cost.map((v, i) => v ? <span key={i}><ResIcon kind={i} />{v}</span> : null)}</small>;

export function DotsPhone({ player, roomCode }: { player: Player; roomCode: string }) {
  const [st, setSt] = useState<DotsStatus | null>(null), [chosen, setChosen] = useState(-1), [half, setHalf] = useState(false), latest = useRef<DotsStatus | null>(null), kept = useRef<Pick<DotsStatus, "map" | "houses">>({}), heard = useRef({ say: -1, done: "" });
  useEffect(() => {
    const sock = getSocket(), got = (d: DotsStatus) => {
      if (d.map !== undefined) kept.current = { map: d.map, houses: d.houses }; latest.current = { ...d, ...kept.current }; setSt(d);
      // The phone answers in the hand: a short buzz for a message, a longer one when a building is ready.
      if (d.done && d.done !== heard.current.done) navigator.vibrate?.([40, 50, 40]); else if (d.say && d.sayId !== heard.current.say && heard.current.say >= 0 && /lost|marching|gone/.test(d.say)) navigator.vibrate?.([70, 40, 70]);
      heard.current = { say: d.sayId, done: d.done ?? "" };
    };
    sock.on("dots_status", got); return () => { sock.off("dots_status", got); };
  }, []);
  const act = useCallback((action: DotsInput) => { getSocket().emit("dots_input", { roomCode, action }); }, [roomCode]);
  const me = st && st.me >= 0 ? st.nations[st.me] : null, style = { "--c": me?.color ?? player.color } as CSSProperties;
  const pick = st?.phase === "pick", out = !me || me.gone, placing = !!st?.done && !pick && !out;
  // The army you picked is forgotten once it has left its land.
  const picked = st && chosen >= 0 && st.armies.some(a => a[1] === st.me && a[2] === chosen && a[5] < 0) ? chosen : -1;
  const tapped = useCallback((land: number) => {
    const now = latest.current; if (!now || out) return; navigator.vibrate?.(15);
    if (now.phase === "pick") { act({ kind: "pick", at: land }); return; }
    if (now.done) { act({ kind: "place", at: land }); return; }
    const c = phoneWorld().country[land], here = now.armies.some(a => a[1] === now.me && a[2] === c && a[5] < 0);
    if (picked >= 0 && picked !== c) { act({ kind: "go", to: c, from: picked, share: half ? 0.5 : 1 }); setChosen(-1); }
    else if (here) setChosen(picked === c ? -1 : c);
    else act({ kind: "go", to: c, from: -1, share: half ? 0.5 : 1 });
  }, [act, out, picked, half]);

  if (!st || st.phase === "lobby") return (
    <div className={`${s.phone} ${s.calm}`} style={style}>
      <DotModel name="hq" color={player.color} className={s.hero} />
      <h2>{player.name}</h2>
      <p>Your land, your buildings, your army. The Earth is on the TV, the orders come from here.</p>
      {st && <>
        {st.lead && <div className={s.steps}>{([["cpus", "Computer players", String(st.cpus)], ["length", "Match", `${st.minutes} min`]] as const).map(([what, name, value]) => <div key={what}><span>{name}</span><button aria-label={`${name}: less`} onClick={() => act({ kind: "lobby", what, dir: -1 })}>−</button><b>{value}</b><button aria-label={`${name}: more`} onClick={() => act({ kind: "lobby", what, dir: 1 })}>+</button></div>)}</div>}
        <button className={`${s.go} ${st.ready ? s.done : ""}`} onClick={() => { navigator.vibrate?.(20); act({ kind: "ready" }); }}>{st.ready ? "Ready. Waiting for the others" : "Ready"}</button>
      </>}
    </div>
  );
  if (st.phase === "matchover") return (
    <div className={`${s.phone} ${s.calm}`} style={style}>
      <DotModel name="hq" color={me?.color ?? player.color} className={s.hero} />
      <h2>{!me ? "The match is over" : st.winner === st.me ? "You rule the Earth!" : `You came ${place(st.place)}`}</h2>
      {me && <p>{me.gone ? "Your land was taken." : `You own ${me.share}% of all land.`}</p>}
      <button className={s.go} disabled={st.clock > 0} onClick={() => act({ kind: "ready" })}>{st.clock > 0 ? `Play again in ${st.clock}` : "Play again"}</button>
    </div>
  );

  const world = phoneWorld(), open = BUILD.filter(b => st.open.includes(b)), can = (cost: number[]) => cost.every((v, i) => st.stock[i] >= v), busy = !!st.making || !!st.done;
  const tip = pick ? "Turn the Earth and tap the land you want to start in." : out ? "You can watch from here." : placing ? `Tap one of your lands to place the ${NAMES[st.done!]}.` : picked >= 0 ? `Army in ${world.countries[picked].name} picked. Tap where it should go.` : "Tap a land to send your nearest army there.";
  return (
    <div className={`${s.phone} ${s.war}`} style={style}>
      <div className={s.stats}>
        {pick ? <div className={s.note}><b>Choose your land</b><span>{st.clock} s</span></div> : out ? <div className={s.note}><b>{me ? "Your land was taken" : "You play in the next match"}</b><span>{time(st.clock)}</span></div> :
          RES.map((r, i) => <div key={r} className={s.res}><ResIcon kind={i} /><b>{st.stock[i]}</b><small>{r} +{st.income[i]}</small></div>)}
      </div>
      <div className={s.globe}>
        <PhoneGlobe status={latest} chosen={picked} onTap={tapped} />
        {!pick && !out && <span className={s.where}>{st.lands} {st.lands === 1 ? "land" : "lands"} · {place(st.place)} · {time(st.clock)}</span>}
        {!pick && st.truce > 0 && <span className={s.closed}>Borders open in {time(st.truce)}</span>}
        <p key={st.say ? st.sayId : tip} className={st.say ? s.say : ""}>{st.say || tip}</p>
      </div>
      {pick && !out && <div className={s.orders}><button className={`${s.go} ${st.ready ? s.done : ""}`} disabled={st.ready} onClick={() => act({ kind: "ready" })}>{st.ready ? "Waiting for the others" : "Start here"}</button></div>}
      {!pick && !out && <div className={s.orders}>
        <div className={s.row}><span>Build</span><div className={s.send} role="group" aria-label="How much of an army to send"><span>Send</span><button aria-pressed={!half} onClick={() => setHalf(false)}>All</button><button aria-pressed={half} onClick={() => setHalf(true)}>Half</button></div></div>
        {!open.length && <p className={s.soon}>Buildings come when you hold two lands.</p>}
        {open.length > 0 && <div className={s.tools}>{open.map(b => {
          const making = st.making?.[0] === b, done = st.done === b, cost = st.price[b], poor = !making && !done && (busy || !can(cost));
          return <button key={b} className={done ? s.ready : making ? s.making : poor ? s.poor : ""} onClick={() => { navigator.vibrate?.(10); if (!done) act({ kind: "build", what: b }); }}>
            <DotModel name={MODEL_OF[b]} color={me.color} /><span>{NAMES[b]}</span>{done ? <small>Place it</small> : making ? <small>Building</small> : <Price cost={cost} />}{making && <i className={s.bar}><u style={{ width: `${st.making![1]}%` }} /></i>}
          </button>;
        })}</div>}
        {(st.units.soldier[0] > 0 || st.units.tank[0] > 0) && <>
          <div className={s.row}><span>Train</span></div>
          <div className={s.tools}>{TRAIN.filter(u => st.units[u][0] > 0).map(u => {
            const [, waiting, done] = st.units[u], poor = !can(st.price[u]);
            return <button key={u} className={poor && !waiting ? s.poor : ""} onClick={() => { navigator.vibrate?.(10); act({ kind: "train", what: u }); }}>
              <DotModel name={MODEL_OF[u]} color={me.color} /><span>{NAMES[u]}</span><Price cost={st.price[u]} />{waiting > 0 && <><b className={s.count}>{waiting}</b><i className={s.bar}><u style={{ width: `${done}%` }} /></i></>}
            </button>;
          })}</div>
        </>}
      </div>}
    </div>
  );
}
