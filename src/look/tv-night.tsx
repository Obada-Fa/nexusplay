"use client";

import { useEffect, useState } from "react";
import { totalOf, type Mode } from "@/lib/night";
import type { GameInfo, NightState } from "@/types/socket";
import { Dock } from "./dock";
import { fitText, LEAST, LINE } from "./fit";
import { bets, signed } from "./night-words";
import { MODES, Token } from "./token";
import { u } from "./tv-parts";
import { useTextWidth } from "./use-text-width";
import styles from "./tv.module.css";

type Who = { id: string; name: string; color: string; here: boolean };
/** `at`: when `msLeft` was true, on this page's own clock. `index`: the chosen game. `playing`: who has a seat; null is everybody. `who`: the people, in the same order. */
export type NightView = NightState & { at: number; index: number; playing: string[] | null; /** Roulette: what people take to the table, in place of the bets. */ buying: boolean; who: Who[] };

/** The first question of an evening. The main remote answers it; so can this TV's own remote and mouse. */
export function TvChoose({ holder, onMode }: { holder: string; onMode: (mode: Mode) => void }) {
  const title = "How do you play tonight?", { size } = fitText(title, 1740, 180, 150, useTextWidth());
  return <>
    <h1 className={styles.title} style={{ fontSize: u(size) }}>{title}</h1>
    <div className={styles.modes}>{MODES.map(({ mode, name, about }) => <button key={mode} data-stop={mode} onClick={() => onMode(mode)}>
      <b>{mode === "tokens" && <Token />}{name}</b><span>{about}</span>
    </button>)}</div>
    <p className={styles.picks}>{holder ? `${holder} picks on the phone.` : "Pick with the arrows and Enter."} You can change it later, under Scores.</p>
  </>;
}

/** Seconds until `msLeft` after `at` is over. */
function Countdown({ at, msLeft }: { at: number; msLeft: number }) {
  const [left, setLeft] = useState(Math.ceil(msLeft / 1000));
  useEffect(() => {
    const show = () => setLeft(Math.max(0, Math.ceil((at + msLeft - performance.now()) / 1000)));
    const timer = setInterval(show, 100); return () => clearInterval(timer);
  }, [at, msLeft]);
  return left;
}

/** The bets on the chosen game. Who has bet is there at once; on whom only when it has closed. */
export function TvBets({ night, game }: { night: NightView; game: GameInfo }) {
  const { who, people, playing } = night, open = night.phase === "bets", all = !playing || who.every(w => playing.includes(w.id));
  const plays = all ? who : who.filter(w => playing.includes(w.id)), others = who.filter(w => !plays.includes(w));
  const row = (w: Who) => {
    const bet = people.find(p => p.id === w.id)?.bet, on = bet?.on && who.find(x => x.id === bet.on);
    return <Row key={w.id} who={w}>{on ? open || on === w ? <Token /> : `on ${on.name}` : !w.here ? "away" : bet?.done || !open ? "no bet" : ""}</Row>;
  };
  return <section aria-label={`Bets on ${game.name}`}>
    <div className={styles.dock} style={{ top: u(100) }}><Dock x={1250} r={150} tab={230} text={130} label={game.name}><span className={styles.points} style={{ fontSize: u(150) }}><Countdown key={night.phase} at={night.at} msLeft={night.msLeft} /></span></Dock></div>
    <p className={styles.pays}>{open ? <>A right bet<b>pays {night.pays}x</b></> : <>The bets<b>are in</b></>}</p>
    <p className={styles.sort}>{game.description}</p>
    <div className={styles.table}>
      <div data-wide={all || undefined}><h2>{all ? "Everybody plays" : "They play"}</h2><ul>{plays.map(row)}</ul></div>
      {!all && <div><h2>They sit out</h2><ul>{others.map(row)}</ul></div>}
    </div>
  </section>;
}
/** Roulette takes the place of the bets. Who has chosen is there at once; how much only when it has closed. */
export function TvBuyIn({ night, game }: { night: NightView; game: GameInfo }) {
  const open = night.phase === "buyin", buys = night.who.map(w => night.people.find(p => p.id === w.id)?.buy), any = buys.some(b => b?.chips);
  return <section aria-label={`Tokens for ${game.name}`}>
    <div className={styles.dock} style={{ top: u(100) }}><Dock x={1250} r={150} tab={230} text={130} label={game.name}><span className={styles.points} style={{ fontSize: u(150) }}><Countdown key={night.phase} at={night.at} msLeft={night.msLeft} /></span></Dock></div>
    {(open || any) && <p className={styles.pays}>{open ? <>Take up to<b>half</b></> : <>The tokens<b>are in</b></>}</p>}
    <p className={styles.sort}>{open ? "How many tokens do you take to the table? Choose on your phone. What is left at the end is yours again." : any ? "Whoever brings nothing watches." : "Nobody brings any tokens, so there is no game."}</p>
    <div className={styles.table}><div data-wide><h2>{open ? "Who has chosen" : "They bring"}</h2><ul>{night.who.map((w, i) => <Row key={w.id} who={w}>{open ? buys[i]?.done ? <Token /> : w.here ? "" : "away" : buys[i]?.chips || "watches"}</Row>)}</ul></div></div>
  </section>;
}
function Row({ who, children }: { who: Who; children: React.ReactNode }) {
  const name = fitText(who.name, 330, 84, 56, useTextWidth());
  return <li><i style={{ background: who.color }} /><span style={{ fontSize: u(Math.min(name.size, 56)), lineHeight: LINE }}>{name.lines.join("\n")}</span><b>{children}</b></li>;
}

/** Who won what. After this the standings come by themselves. */
export function TvPayout({ night }: { night: NightView }) {
  const rows = night.who.map((w, i) => ({ ...w, change: night.people[i].change })), first = rows.filter(r => r.change?.place === 1 && r.change.earned > 0), table = rows.some(r => r.change?.chips);
  const label = first.length > 2 ? `${first.length} share first place` : first.map(r => r.name);
  const sorted = rows.map(r => ({ ...r, total: r.change ? totalOf(r.change) : 0 })).sort((a, b) => b.total - a.total);
  return <section aria-label="Who won what">
    <div className={styles.dock} style={{ top: u(100) }}><Dock x={1250} r={180} tab={270} text={150} label={label.length ? label : table ? "The house wins" : "No winner"}>{first.length ? <span className={styles.points} style={{ fontSize: u(150) }}>{signed(first[0].change!.earned)}</span> : <span className={styles.symbol}><Token /></span>}</Dock></div>
    <ol className={styles.list} style={{ top: u(508) }}>{sorted.map(r => <Won key={r.id} name={r.name} total={r.total} note={r.change?.chips ? `${r.change.chips.in} in, ${r.change.chips.out} out` : r.change?.bet ? bets[r.change.bet.outcome] : table ? "watched" : ""} />)}</ol>
  </section>;
}
function Won({ name, total, note }: { name: string; total: number; note: string }) {
  const fit = fitText(name, 400, 101, 64, useTextWidth());
  return <li><span style={{ fontSize: u(Math.max(fit.size, LEAST)), lineHeight: LINE }}>{fit.lines.join("\n")}</span><small>{note}</small><b className={styles.change}>{signed(total)}</b></li>;
}
