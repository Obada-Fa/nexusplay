"use client";

import { useEffect, useState } from "react";
import { SwipeArea } from "@/components/swipe-area";
import { NIGHT, totalOf } from "@/lib/night";
import { getSocket } from "@/lib/socket";
import type { NightBet, NightStatus, Player } from "@/types/socket";
import { ordinal } from "@/lib/format";
import { signed, stakes, story, tokens } from "./night-words";
import { PhoneDock } from "./phone-parts";
import { MODES, Token } from "./token";
import styles from "./phone.module.css";

const Sign = ({ label }: { label: string }) => <PhoneDock small label={label}><Token className={styles.token} /></PhoneDock>;

/** How the evening is played. With the remote: swipe and tap, like every menu. `holder`: who else has it. */
export function PhoneChoose({ roomCode, holder }: { roomCode: string; holder: string | null }) {
  const [at, setAt] = useState(0);
  if (holder) return <div className={`np-unit ${styles.look} ${styles.unit} ${styles.page}`}><Sign label="Tonight" />
    <div className={styles.side} aria-live="polite"><h2>You&apos;re in!</h2><p>{holder} picks how you play tonight.</p></div></div>;
  return <SwipeArea screen="night" dirs={["up", "down", "left", "right"]} names={{ up: MODES[0].name, down: MODES[1].name, ok: "OK" }}
    label="How do you play tonight? Swipe or use the arrow keys to choose, tap or press Enter for OK."
    press={key => { if (key === "ok") getSocket().emit("night_choose", { roomCode, mode: MODES[at].mode }); else setAt(key === "up" || key === "left" ? 0 : 1); }}>
    <div className={`np-unit ${styles.look} ${styles.unit} ${styles.page}`}><Sign label="Tonight" />
      <div className={styles.side}>
        <h2>How do you play tonight?</h2>
        <ul className={styles.choices}>{MODES.map(({ mode, name }, i) => <li key={mode} data-on={at === i} aria-current={at === i || undefined}>{name}</li>)}</ul>
        <p className={styles.about}>{MODES[at].about}</p>
        <p aria-hidden>Swipe up or down, then tap.</p>
      </div>
    </div>
  </SwipeArea>;
}

/** Seconds left, counted from when the message came: the clocks of the TV and the phone are never compared. */
function useSeconds(msLeft: number, message: object) {
  const [left, setLeft] = useState(Math.ceil(msLeft / 1000));
  useEffect(() => {
    const end = performance.now() + msLeft, show = () => setLeft(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    const timer = setInterval(show, 200); return () => clearInterval(timer);
  }, [msLeft, message]);
  return left;
}
const NONE: NightBet = { on: null, own: 0, done: false };

/** The bet on the next game. Whoever plays it can only bet on themselves. */
export function PhoneBet({ me, roomCode, night, people, main }: { me: Player; roomCode: string; night: NightStatus; people: { id: string; name: string; color: string }[]; main: boolean }) {
  const seconds = useSeconds(night.msLeft, night), open = night.phase === "bets", plays = night.may.includes(me.id);
  // What was just tapped, until the TV has answered: two quick taps on + are two tokens.
  const [sent, setSent] = useState<NightBet | null>(null), bet = sent ?? night.bet ?? NONE, most = Math.min(NIGHT.own, night.balance);
  useEffect(() => { if (!sent) return; const timer = setTimeout(() => setSent(null), 700); return () => clearTimeout(timer); }, [sent]);
  const put = (next: Partial<NightBet>) => { const to = { ...bet, done: false, ...next }; setSent(to); getSocket().emit("night_bet", { roomCode, round: night.round, ...to }); };
  const on = people.find(p => p.id === bet.on), start = main && <button className={styles.button} onClick={() => getSocket().emit("night_skip", { roomCode })}>Start now</button>;
  if (!open) return <div className={`np-unit ${styles.look} ${styles.unit} ${styles.page}`}><Sign label={night.game} />
    <div className={styles.side} aria-live="polite"><h2>The bets are in.</h2><p>{on ? `You bet ${tokens(NIGHT.free + bet.own)} on ${on.id === me.id ? "yourself" : on.name}.` : "You didn't bet."}</p><p>{plays ? "" : "Watch the TV."}</p>{start}</div></div>;
  return <div className={`${styles.look} ${styles.bet}`}>
    <div>
      <h2><span>{night.game}</span><b role="timer">{seconds}</b></h2>
      <p>{plays ? "You play. Bet on yourself?" : "You sit this one out. Who wins?"} A right bet pays {night.pays}x.</p>
      <div className={styles.back} data-one={night.may.length < 2 || undefined}>{night.may.map(id => { const p = people.find(p => p.id === id); return p && <button key={id} aria-pressed={bet.on === id} style={{ background: p.color }} onClick={() => put({ on: bet.on === id ? null : id })}>
        {bet.on === id && <Token />}<span>{id === me.id ? "Me" : p.name}</span></button>; })}</div>
    </div>
    <div>
      <div className={styles.louder}><button className={styles.button} aria-label="One token less" disabled={!bet.on || bet.own < 1} onClick={() => put({ own: bet.own - 1 })}>−</button>
        <p aria-live="polite"><b>{NIGHT.free} free{bet.own > 0 && ` + ${bet.own}`}</b>{bet.own > 0 ? `${bet.own} of your ${night.balance}` : "Add your own?"}</p>
        <button className={styles.button} aria-label="One token more" disabled={!bet.on || bet.own >= most} onClick={() => put({ own: bet.own + 1 })}>+</button></div>
      <p className={styles.stakes}>{bet.on ? stakes(bet.own, night.pays) : plays ? "Tap Me to bet." : "Tap a name to bet."}</p>
      <button className={`${styles.button} ${styles.main}`} aria-pressed={bet.done} onClick={() => put({ done: !bet.done })}>{bet.done ? "Waiting for the others…" : bet.on ? "Done" : "No bet this time"}</button>
      {start}
    </div>
  </div>;
}

/** What the last game changed for you. */
export function PhoneWon({ me, roomCode, night, main }: { me: Player; roomCode: string; night: NightStatus; main: boolean }) {
  return <div className={`np-unit ${styles.look} ${styles.unit} ${styles.page}`}><Sign label={signed(night.change ? totalOf(night.change) : 0)} />
    <div className={styles.side} aria-live="polite"><h2>You have {tokens(night.balance)}.</h2>{story(night.change, me.name).map(line => <p key={line}>{line}</p>)}
      {main && night.phase === "payout" && <button className={`${styles.button} ${styles.main}`} onClick={() => getSocket().emit("night_skip", { roomCode })}>Go on</button>}</div></div>;
}

/** The night is over: the most tokens win. */
export function PhoneFinal({ roomCode, night, main }: { roomCode: string; night: NightStatus; main: boolean }) {
  const won = night.place === 1;
  return <div className={`np-unit ${styles.look} ${styles.unit} ${styles.page}`}><Sign label={won ? "Winner" : ordinal(night.place)} />
    <div className={styles.side} aria-live="polite"><h2>{won ? "You win the night!" : `${ordinal(night.place)} place tonight.`}</h2><p>You end with {tokens(night.balance)}.</p>
      {main && <><button className={`${styles.button} ${styles.main}`} onClick={() => getSocket().emit("evening_turn", { roomCode, action: "new" })}>Start a new night</button>
        <button className={styles.button} onClick={() => getSocket().emit("night_skip", { roomCode })}>Keep playing</button></>}</div></div>;
}
