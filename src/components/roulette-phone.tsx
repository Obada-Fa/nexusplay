"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { getSocket } from "@/lib/socket";
import { ordinal } from "@/lib/format";
import { ROULETTE_NAME, RULES_OF_PLAY } from "@/lib/roulette/constants";
import { colourOf, outcome, pays, PhoneTable, type Look } from "@/lib/roulette/phone";
import type { Answer, PhonePlayer, PhoneState } from "@/lib/roulette/types";
import type { Player } from "@/types/socket";
import { Betting } from "./roulette-bets";
import { BetList, Pocket } from "./roulette-parts";
import styles from "./roulette-phone.module.css";

/** Longer than this and the tap is given up: the server's next state tells whether it counted. */
const ANSWER_MS = 5000;

function openTable(roomCode: string) {
  return new PhoneTable({
    send: ({ kind, ...ask }) => new Promise(resolve => {
      const socket = getSocket();
      // Never keep a tap for later.
      if (!socket.connected) return resolve(null);
      const answer = (late: Error | null, reply?: Answer) => resolve(late ? null : reply ?? null);
      const to = socket.timeout(ANSWER_MS), { round, tap } = ask;
      if (kind === "bet") to.emit("roulette_bet", { roomCode, round, tap, bet: (ask as { bet: "red" }).bet, amount: (ask as { amount: number }).amount }, answer);
      else if (kind === "undo") to.emit("roulette_undo", { roomCode, round, tap }, answer);
      else to.emit(kind === "again" ? "roulette_again" : "roulette_done", { roomCode, round }, answer);
    }),
    sync: () => { const socket = getSocket(); if (socket.connected) socket.emit("roulette_sync", { roomCode }); },
    // Before the first tap on a page a browser refuses to vibrate, and complains.
    buzz: pattern => { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(pattern); },
  });
}

/** Roulette on a phone: betting, and what became of it. The server runs the game (docs/ROULETTE.md). */
export function RoulettePhone({ player, roomCode, main }: { player: Player; roomCode: string; main: boolean }) {
  const [table] = useState(() => openTable(roomCode));
  const look = useSyncExternalStore(table.subscribe, table.snapshot, table.snapshot);
  useEffect(() => {
    const socket = getSocket(), receive = (state: unknown) => table.receive(state as PhoneState), offline = () => table.offline();
    socket.on("roulette_state", receive); socket.on("disconnect", offline);
    socket.emit("roulette_sync", { roomCode });
    return () => { socket.off("roulette_state", receive); socket.off("disconnect", offline); table.close(); };
  }, [table, roomCode]);
  return <div className={styles.phone} style={{ ["--me" as string]: player.color }} onContextMenu={e => e.preventDefault()}>
    <Screen look={look} player={player} main={main} table={table} />
  </div>;
}

function Screen({ look, player, main, table }: { look: Look; player: Player; main: boolean; table: PhoneTable }) {
  const { state, me } = look;
  if (!state || state.paused === "rules") return <Plain title="Get ready" text={`${ROULETTE_NAME} starts on the TV in a moment.`} />;
  if (state.phase === "finished") return <Finished state={state} me={me} main={main} />;
  if (state.tokens && !me?.playing) return <Plain title="You're watching" text="You brought no tokens to this table. Look at the TV." wheel />;
  if (state.tokens && me && !me.chips && !me.staked) return <Plain title="Out of chips" text="You watch from here on. Look at the TV." wheel />;
  if (!me?.playing) return <Plain title={`Welcome, ${player.name}!`} text="You're in from the next round. Watch the TV until then." wheel />;
  if (state.phase === "bets") return <Betting key={`${state.gameId}:${state.round}`} look={look} state={state} me={me} table={table} />;
  if (state.phase === "result") return <Result state={state} me={me} />;
  return <Rolling look={look} state={state} me={me} />;
}

const Wheel = ({ slow }: { slow?: boolean }) => <div className={styles.wheel} data-slow={slow} aria-hidden><i /></div>;

function Plain({ title, text, wheel }: { title: string; text: string; wheel?: boolean }) {
  return <div className={styles.plain} role="status"><Wheel slow={!wheel} /><div><h2>{title}</h2><p>{text}</p></div></div>;
}

/** From the last bet until the ball lies still. */
function Rolling({ look, state, me }: { look: Look; state: PhoneState; me: PhonePlayer }) {
  const closed = state.phase === "closed";
  return <div className={styles.plain}>
    <div className={styles.head}>
      <Wheel slow={closed} />
      <h2 role="status">{state.paused ? "Paused" : closed ? "No more bets" : "Watch the TV!"}</h2>
      {look.note ? <p className={styles.no}>{look.note.text}</p>
        : me.auto > 0 ? <p>{me.auto} put on Red for you</p>
        : !me.bets.length ? <p>You have no chips on the table this round</p>
        : state.gold.length > 0 ? <p>A golden number pays extra</p> : null}
    </div>
    {me.bets.length > 0 && <div className={styles.side}><h3>Your bets, and what comes back if they win</h3><BetList bets={me.bets} note={b => ({ text: `${b.amount * pays(b.bet)} back` })} /></div>}
  </div>;
}

function Result({ state, me }: { state: PhoneState; me: PhonePlayer }) {
  const result = outcome(state), number = state.number ?? 0;
  if (!result) return null;
  // What won comes first: a long list scrolls.
  const { net } = result, lines = [...result.lines].sort((a, b) => Number(b.back > 0) - Number(a.back > 0)), colour = colourOf(number), gold = state.gold.includes(number);
  const broke = !me.chips && state.round < state.rounds, said = !me.staked ? "No bet this time" : net > 0 ? "You won" : net < 0 ? "You lost" : "You broke even";
  return <div className={styles.plain} data-end={net > 0 ? "won" : net < 0 ? "lost" : "even"}>
    <div className={styles.head}>
      <div className={styles.fell} data-gold={gold}><Pocket n={number} big /><span>{gold ? "Golden number, " : ""}{colour === "green" ? "Zero" : `${colour[0].toUpperCase()}${colour.slice(1)}`}</span></div>
      <p className="sr-only" role="status">{said}{net !== 0 && ` ${Math.abs(net)}`}</p>
      <h2 aria-hidden>{said}</h2>
      {net !== 0 && <p className={styles.net} aria-hidden><CountTo net={net} /></p>}
    </div>
    <div className={styles.side}>
      {lines.length > 0 && <BetList bets={lines} note={b => { const { back } = b as typeof lines[number]; return { text: back ? `${back} back` : "lost", won: back > 0 }; }} />}
      <Standing state={state} me={me} />
      {broke && <p className={styles.house}>{state.tokens ? "Those were your last chips" : `The house lends you ${RULES_OF_PLAY.loan}`}</p>}
    </div>
  </div>;
}

/** A win counts up, for as long as it is large; a loss is simply there. */
function CountTo({ net }: { net: number }) {
  const [shown, setShown] = useState(() => net < 0 || matchMedia("(prefers-reduced-motion: reduce)").matches ? net : 0);
  useEffect(() => {
    if (net < 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const long = Math.min(1600, 500 + net * 6), from = performance.now(); let raf = 0;
    const step = (now: number) => { const x = Math.min(1, Math.max(0, (now - from) / long)); setShown(Math.round(net * (1 - (1 - x) ** 3))); if (x < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [net]);
  return <>{net < 0 ? "−" : "+"}{Math.abs(shown)}</>;
}

function Standing({ state, me }: { state: PhoneState; me: PhonePlayer }) {
  return <dl className={styles.standing}>
    <div><dt>Chips</dt><dd>{me.chips}</dd></div>
    {me.loan > 0 && <div><dt>IOU</dt><dd>−{me.loan}</dd></div>}
    {me.place !== null && state.of > 1 && <div><dt>Place</dt><dd>{ordinal(me.place)}<small> of {state.of}</small></dd></div>}
  </dl>;
}

function Finished({ state, me, main }: { state: PhoneState; me: PhonePlayer | null; main: boolean }) {
  const next = main && !state.tokens ? "Another game? Open the menu at the top." : "Look at the TV for what comes next.";
  if (!me || me.place === null) return <Plain title="That was the last spin" text={`You're in from the next game. ${next}`} />;
  const first = me.place === 1, { total } = me;
  return <div className={styles.plain} data-won={first && !(state.tokens && !total)}>
    <div className={styles.head}>
      <p className={styles.place} data-first={first}>{state.of > 1 ? <>{ordinal(me.place)}<small> of {state.of}</small></> : total}</p>
      <h2 role="status">{state.of < 2 ? "chips at the end" : first && !state.tokens ? "You win!" : "Well played"}</h2>
    </div>
    <div className={styles.side}>
      <dl className={styles.standing}>
        {me.loan > 0 && <><div><dt>Chips</dt><dd>{me.chips}</dd></div><div><dt>IOU</dt><dd>−{me.loan}</dd></div></>}
        <div><dt>Your total</dt><dd>{total}</dd></div>
      </dl>
      <p>{next}</p>
    </div>
  </div>;
}
