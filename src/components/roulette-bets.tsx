import { useState } from "react";
import { RULES_OF_PLAY } from "@/lib/roulette/constants";
import { betName, betWords, colourOf, numberOf, onBet, onNumbers, pays, type Look, type PhoneTable, type Pick } from "@/lib/roulette/phone";
import type { BetId, PhonePlayer, PhoneState } from "@/lib/roulette/types";
import { Pocket, press, Stake, Suit } from "./roulette-parts";
import styles from "./roulette-phone.module.css";

const SIMPLE: BetId[] = ["red", "black", "low", "high", "dozen1", "dozen2", "dozen3"];
const NUMBERS = Array.from({ length: 37 }, (_, n) => n);
const PICKS: Pick[] = [...RULES_OF_PLAY.chipSizes, "all"];

/** What the player should know or do right now: one line, and a smaller one. */
function advice({ note, online, amount, lent }: Look, state: PhoneState, me: PhonePlayer): [string, string] {
  if (note) return [note.text, ""];
  if (!online) return ["Reconnecting…", "Your bets stay on the table"];
  if (state.paused) return ["Paused", "The clock stands still"];
  if (me.done) return ["You're done!", "Change your mind? Just tap a bet"];
  if (state.chaos === "lastspin" && me.staked < me.mustStake) return [`Bet at least ${me.mustStake} chips`, "What is missing goes on Red"];
  if (!me.chips) return ["All your chips are on the table", "Press Done, or Undo to take some back"];
  if (me.staked) return [`Tap again to add ${amount}`, state.gold.length ? "If gold falls, wins pay more" : "Happy with it? Press Done"];
  if (lent) return [`The house lent you ${RULES_OF_PLAY.loan} chips`, "Tap a bet and win it back"];
  return [`Tap a bet to put ${amount} on it`, `No bet? ${Math.min(RULES_OF_PLAY.autoBet, me.chips)} go on Red`];
}

export function Betting({ look, state, me, table }: { look: Look; state: PhoneState; me: PhonePlayer; table: PhoneTable }) {
  const [picking, setPicking] = useState(false);
  const { amount, seconds } = look, [line, small] = advice(look, state, me);
  // Two numbers fit beside the words; of more, the latest and how many others.
  const numbers = onNumbers(me), shown = numbers.slice(numbers.length > 2 ? -1 : -2), missing = Math.max(0, me.mustStake - me.staked), last = state.chaos === "lastspin";
  const put = (bet: BetId) => { table.bet(bet); setPicking(false); };
  const running = !state.paused && state.msTotal > 0;
  return <div className={styles.table} data-off={!look.online || Boolean(state.paused)}>
    <div className={styles.top}>
      <span className={styles.seconds} data-hurry={seconds <= 5 && !me.done && !state.paused} role="timer" aria-label={`${seconds} seconds left`}>{seconds}</span>
      <p className={styles.round}><b>{last ? "Last spin" : `Round ${state.round} of ${state.rounds}`}</b>{me.loan > 0 ? <span>IOU {me.loan} to the house</span> : last ? <span>Round {state.round} of {state.rounds}</span> : state.chaos === "golden" ? <span>Golden round</span> : null}</p>
    </div>
    <p className={styles.hand}><b>{me.chips}</b> chips{me.staked > 0 && <span>{me.staked} on the table</span>}</p>
    {/* A new time left starts the bar again from where it should be. */}
    <div className={styles.time}><i key={`${state.round}:${state.msLeft}`} style={{ animationDuration: `${state.msTotal}ms`, animationDelay: `${state.msLeft - state.msTotal}ms`, animationPlayState: running ? "running" : "paused" }} /></div>

    <div className={styles.say}>
      <p className={styles.advice} data-no={Boolean(look.note)} role="status"><b key={look.note?.id}>{line}</b>{small && <span>{small}</span>}</p>
      {state.gold.length > 0 && <div className={styles.gold}>
        <p><b>Golden<i> numbers</i></b><span><i>Tap one: </i>pays {pays("n0", true)}×</span></p>
        {state.gold.map(n => <button key={n} data-on={onBet(me, `n${n}`) > 0} aria-label={`Golden number ${n}, pays ${pays("n0", true)} times`} aria-disabled={amount < 1} {...press(() => put(`n${n}`))}><Pocket n={n} /><Stake amount={onBet(me, `n${n}`)} /></button>)}
      </div>}
      {last && <div className={styles.least} data-ok={!missing}><i style={{ transform: `scaleX(${me.mustStake ? Math.min(1, me.staked / me.mustStake) : 1})` }} /><b>{missing ? `${me.staked} of ${me.mustStake}` : "That's enough"}</b></div>}
    </div>

    <div className={styles.felt}>
      {SIMPLE.map(bet => {
        const [name, range] = betWords(bet), on = onBet(me, bet);
        return <button key={bet} className={styles.bet} data-bet={bet} aria-disabled={amount < 1} aria-label={`${betName(bet)}, pays ${pays(bet)} times${on ? `, ${on} on it` : ""}`} {...press(() => put(bet))}>
          <strong>{(bet === "red" || bet === "black") && <Suit colour={bet} />}{name}{range && <span>{range}</span>}</strong><span className={styles.under}><small>pays {pays(bet)}×</small><Stake amount={on} /></span>
        </button>;
      })}
      <button className={styles.bet} data-bet="number" aria-label={`Lucky number, pays ${pays("n0")} times`} {...press(() => setPicking(true))}>
        <strong>Lucky number</strong><small>pays {pays("n0")}×</small>
        {numbers.length > 0 && <span className={styles.numbers}>{shown.map(b => <span key={b.bet}><Pocket n={numberOf(b.bet)!} /><Stake amount={b.amount} /></span>)}{numbers.length > shown.length && <em>+{numbers.length - shown.length}</em>}</span>}
      </button>
    </div>

    <div className={styles.chips} role="group" aria-label="Chips for each tap">
      {PICKS.map(pick => <button key={pick} data-chip={pick} aria-pressed={look.chip === pick} aria-disabled={pick === "all" ? !me.chips : pick > me.chips} aria-label={pick === "all" ? `All ${me.chips} chips` : `${pick} chips for each tap`} {...press(() => table.choose(pick))}>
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

    {picking && <div className={styles.picker} role="dialog" aria-modal="true" aria-label="Lucky number">
      <header>
        <span className={styles.seconds} data-hurry={seconds <= 5}>{seconds}</span>
        <p><b>Your lucky number</b><span>{amount ? `${amount} chips, pays ${pays("n0")}×${state.gold.length ? `, gold ${pays("n0", true)}×` : ""}` : "No chips left"}</span></p>
        <button {...press(() => setPicking(false))}>Back</button>
      </header>
      <div className={styles.pockets}>{NUMBERS.map(n => <button key={n} data-on={onBet(me, `n${n}`) > 0} data-colour={colourOf(n)} data-gold={state.gold.includes(n)} aria-disabled={amount < 1} aria-label={`${n}, ${colourOf(n)}${state.gold.includes(n) ? ", golden" : ""}`} {...press(() => put(`n${n}`))}>
        <b>{n}</b><Suit colour={colourOf(n)} /><Stake amount={onBet(me, `n${n}`)} />
      </button>)}</div>
    </div>}
  </div>;
}
