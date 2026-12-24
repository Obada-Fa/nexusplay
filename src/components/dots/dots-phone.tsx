"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { getSocket } from "@/lib/socket";
import type { DotsInput, DotsStatus, Player } from "@/types/socket";
import { FIGURES, type Dot } from "@/lib/dots/figures";
import { Figure } from "./figure";
import { PhoneGlobe } from "./phone-globe";
import s from "./dots.module.css";

type Tool = "army" | "base" | "city" | "mine" | "rocket" | "atom";
const TOOLS: { id: Tool; name: string; dots: Dot[]; tip: string }[] = [
  { id: "army", name: "Soldiers", dots: FIGURES.soldier[0], tip: "Tap the land you want to take." },
  { id: "base", name: "Base", dots: FIGURES.base, tip: "Tap your border. A base holds enemies back." },
  { id: "city", name: "City", dots: FIGURES.city, tip: "Tap your land. A city gives room for soldiers." },
  { id: "mine", name: "Mine", dots: FIGURES.mine, tip: "Tap your land, best on a gold spot." },
  { id: "rocket", name: "Rocket", dots: FIGURES.rocket, tip: "Tap an enemy. Starts from your nearest base." },
  { id: "atom", name: "Atom", dots: FIGURES.atom, tip: "Tap anywhere. It burns a whole country." },
];
const time = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
const place = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;

export function DotsPhone({ player, roomCode }: { player: Player; roomCode: string }) {
  const [st, setSt] = useState<DotsStatus | null>(null), [tool, setTool] = useState<Tool>("army"), [share, setShare] = useState(0.5), latest = useRef<DotsStatus | null>(null), kept = useRef<Pick<DotsStatus, "map" | "houses">>({});
  useEffect(() => {
    const sock = getSocket(), got = (d: DotsStatus) => { if (d.map !== undefined) kept.current = { map: d.map, houses: d.houses }; latest.current = { ...d, ...kept.current }; setSt(d); };
    sock.on("dots_status", got); return () => { sock.off("dots_status", got); };
  }, []);
  const act = useCallback((action: DotsInput) => { getSocket().emit("dots_input", { roomCode, action }); }, [roomCode]);
  const me = st && st.me >= 0 ? st.nations[st.me] : null, style = { "--c": me?.color ?? player.color } as CSSProperties;

  if (!st || st.phase === "lobby") return (
    <div className={`${s.phone} ${s.calm}`} style={style}>
      <Figure dots={FIGURES.soldier[0]} color={player.color} className={s.hero} />
      <h2>{player.name}</h2>
      <p>Your land, your soldiers, your rockets. The Earth is on the TV, the orders come from here.</p>
      {st && <>
        {st.lead && <div className={s.steps}>{([["cpus", "Computer players", String(st.cpus)], ["length", "Match", `${st.minutes} min`]] as const).map(([what, name, value]) => <div key={what}><span>{name}</span><button aria-label={`${name}: less`} onClick={() => act({ kind: "lobby", what, dir: -1 })}>−</button><b>{value}</b><button aria-label={`${name}: more`} onClick={() => act({ kind: "lobby", what, dir: 1 })}>+</button></div>)}</div>}
        <button className={`${s.go} ${st.ready ? s.done : ""}`} onClick={() => { navigator.vibrate?.(20); act({ kind: "ready" }); }}>{st.ready ? "Ready. Waiting for the others" : "Ready"}</button>
      </>}
    </div>
  );
  if (st.phase === "matchover") return (
    <div className={`${s.phone} ${s.calm}`} style={style}>
      <Figure dots={FIGURES.soldier[0]} color={me?.color ?? player.color} className={s.hero} />
      <h2>{!me ? "The match is over" : st.winner === st.me ? "You rule the Earth!" : `You came ${place(st.place)}`}</h2>
      {me && <p>{me.gone ? "Your land was taken." : `You own ${me.share}% of all land.`}</p>}
      <button className={s.go} disabled={st.clock > 0} onClick={() => act({ kind: "ready" })}>{st.clock > 0 ? `Play again in ${st.clock}` : "Play again"}</button>
    </div>
  );

  const pick = st.phase === "pick", out = !me || me.gone, active = TOOLS.find(t => t.id === tool)!;
  const tapped = (at: number) => {
    if (out) return; navigator.vibrate?.(15);
    if (pick) act({ kind: "pick", at }); else if (tool === "army") act({ kind: "army", at, share }); else if (tool === "rocket" || tool === "atom") act({ kind: "fire", what: tool, at }); else act({ kind: "build", what: tool, at });
    if (!pick && tool !== "army" && st.gold >= st.price[tool]) setTool("army"); // one tap, one building: back to the soldiers
  };
  return (
    <div className={`${s.phone} ${s.war}`} style={style}>
      <div className={s.stats}>
        {pick ? <><b>Choose your place</b><span>{st.clock} s</span></> : out ? <><b>{me ? "Your land was taken" : "You play in the next match"}</b><span>{time(st.clock)}</span></> : <>
          <div className={s.troops}><b>{st.troops}</b><small>{st.away ? `soldiers, ${st.away} out` : `of ${st.max} soldiers`}</small><i><u style={{ width: `${Math.min(100, st.troops / Math.max(1, st.max) * 100)}%` }} /></i></div>
          <div><b>{st.gold}</b><small>gold, +{st.income}/s</small></div><div><b>{me.share}%</b><small>{place(st.place)}, {time(st.clock)}</small></div></>}
      </div>
      <div className={s.globe}><PhoneGlobe status={latest} want={pick || out ? "any" : tool === "army" || tool === "rocket" || tool === "atom" ? "other" : "mine"} onTap={tapped} /><p key={st.say ? st.sayId : active.id} className={st.say ? s.say : ""}>{st.say || (pick ? "Turn the Earth and tap where you want to start." : out ? "You can watch from here." : active.tip)}</p></div>
      {pick && !out && <div className={s.orders}><button className={`${s.go} ${st.ready ? s.done : ""}`} disabled={st.ready} onClick={() => act({ kind: "ready" })}>{st.ready ? "Waiting for the others" : "Start here"}</button></div>}
      {!pick && !out && <div className={s.orders}>
        <div className={s.share} role="group" aria-label="How many soldiers to send"><span>Send</span>{[0.25, 0.5, 0.75, 1].map(k => <button key={k} aria-pressed={share === k} onClick={() => { setShare(k); setTool("army"); }}>{k === 1 ? "All" : `${k * 100}%`}</button>)}</div>
        <div className={s.tools}>{TOOLS.map(t => { const cost = t.id === "army" ? 0 : st.price[t.id], poor = cost > st.gold || ((t.id === "rocket" || t.id === "atom") && !st.bases); return <button key={t.id} aria-pressed={tool === t.id} className={poor ? s.poor : ""} onClick={() => { navigator.vibrate?.(10); setTool(t.id); }}><Figure dots={t.dots} color={me.color} /><span>{t.name}</span><small>{cost ? `${cost} gold` : "Free"}</small></button>; })}</div>
      </div>}
    </div>
  );
}
