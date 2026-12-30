import { useState } from "react";
import { ordinal } from "@/lib/format";
import { RULES_OF_PLAY } from "@/lib/roulette/constants";
import { betName, pays, type Look, type PhoneTable, type Pick } from "@/lib/roulette/phone";
import { spot } from "@/lib/roulette/table";
import type { BetId, PhonePlayer, PhoneState } from "@/lib/roulette/types";
import { inTokens, money, Pocket, press } from "./roulette-parts";
import { BettingTable } from "./roulette-table";
import styles from "./roulette-phone.module.css";

const PICKS: Pick[] = [...RULES_OF_PLAY.chipSizes, "all"];

/** What the player should know or do right now: one line, and a smaller one. */
function advice({ note, online, amount, lent }: Look, state: PhoneState, me: PhonePlayer, zoomed: boolean): [string, string] {
  const back = "Double-tap for the whole table";
  if (note) return [inTokens(state, note.text), ""];
  if (!online) return ["Reconnecting…", "Your bets stay on the table"];
  if (state.paused) return ["Paused", "The clock stands still"];
  if (me.done) return ["You're done!", "Change your mind? Just tap a bet"];
  if (state.chaos === "lastspin" && me.staked < me.mustStake) return [`Bet at least ${me.mustStake} chips`, zoomed ? back : "What is missing goes on Red"];
  if (!me.chips) return [`All your ${money(state)} are on the table`, "Press Done, or Undo to take some back"];
  if (me.staked) return [`Tap again to add ${amount}`, zoomed ? back : "Pinch for a closer look"];
  if (lent) return [`The house lent you ${RULES_OF_PLAY.loan} chips`, "Tap a bet and win it back"];
  return [`Tap a number or a line to bet ${amount}`, zoomed ? back : state.tokens ? "No bet? You keep your tokens" : `No bet? ${Math.min(RULES_OF_PLAY.autoBet, me.chips)} go on Red`];
}

export function Betting({ look, state, me, table }: { look: Look; state: PhoneState; me: PhonePlayer; table: PhoneTable }) {
  const [aimed, setAimed] = useState<BetId | null>(null), [zoomed, setZoomed] = useState(false);
  const { amount, seconds } = look, [line, small] = advice(look, state, me, zoomed);
  const missing = Math.max(0, me.mustStake - me.staked), last = state.chaos === "lastspin", running = !state.paused && state.msTotal > 0;
  const golden = aimed !== null && spot(aimed).numbers.some(n => state.gold.includes(n));
  return <div className={styles.table} data-off={!look.online || Boolean(state.paused)}>
    <div className={styles.top}>
      <span className={styles.seconds} data-hurry={seconds <= 5 && !me.done && !state.paused} role="timer" aria-label={`${seconds} seconds left`}>{seconds}</span>
      <p className={styles.round}><b>{last ? "Last spin" : `Round ${state.round} of ${state.rounds}`}</b>{(me.place !== null && state.of > 1 || me.loan > 0) && <span>{me.place !== null && state.of > 1 && <strong>{ordinal(me.place)} of {state.of}</strong>}{me.loan > 0 && <> IOU {me.loan}</>}</span>}</p>
    </div>
    <p className={styles.hand}><b>{me.chips}</b> {money(state)}{me.staked > 0 && <span>{me.staked} on the table</span>}</p>
    {/* A new time left starts the bar again from where it should be. */}
    <div className={styles.time}><i key={`${state.round}:${state.msLeft}`} style={{ animationDuration: `${state.msTotal}ms`, animationDelay: `${state.msLeft - state.msTotal}ms`, animationPlayState: running ? "running" : "paused" }} /></div>

    {/* Always equally high, so that the table never moves under a finger. */}
    <div className={styles.say}>
      {aimed ? <p className={styles.advice} data-aim><b>{betName(aimed)}</b><span>{amount > 0 && `${amount} ${money(state)}, `}pays {pays(aimed)}×{golden && `, golden ${pays(aimed, true)}×`}</span></p>
        : <p className={styles.advice} data-no={Boolean(look.note)} role="status"><b key={look.note?.id}>{line}</b>{small && <span>{small}</span>}</p>}
      {state.gold.length > 0 && <p className={styles.gold}><b>Golden</b>{state.gold.map(n => <Pocket key={n} n={n} />)}<span>pays {pays("n0", true)}×</span></p>}
      {last && <div className={styles.least} data-ok={!missing}><i style={{ transform: `scaleX(${me.mustStake ? Math.min(1, me.staked / me.mustStake) : 1})` }} /><b>{missing ? `${me.staked} of ${me.mustStake}` : "That's enough"}</b></div>}
    </div>

    <BettingTable table={table} bets={me.bets} gold={state.gold} aimed={aimed} aim={setAimed} zoom={setZoomed} off={amount < 1} />

    <div className={styles.chips} role="group" aria-label="Chips for each tap">
      {PICKS.map(pick => <button key={pick} data-chip={pick} aria-pressed={look.chip === pick} aria-disabled={pick === "all" ? !me.chips : pick > me.chips} aria-label={pick === "all" ? `All ${me.chips} ${money(state)}` : `${pick} ${money(state)} for each tap`} {...press(() => table.choose(pick))}>
        <span>{pick === "all" ? "All" : pick}</span>
      </button>)}
    </div>
    <div className={styles.acts}>
      <button disabled={!me.canUndo} {...press(() => table.undo())}>Undo</button>
      <button disabled={!me.canAgain} {...press(() => table.again())}>Same again</button>
      <button className={styles.done} data-on={me.done} aria-disabled={me.done || missing > 0} {...press(() => table.done())}>
        {me.done ? <><b>Done</b><span>Waiting for others</span></> : missing ? <><b>{missing} more</b><span>and you&apos;re done</span></> : <b>Done</b>}
      </button>
    </div>
  </div>;
}
