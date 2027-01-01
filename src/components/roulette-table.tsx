import { memo, useEffect, useRef, useState } from "react";
import { betName, colourOf, numberOf, pays, type PhoneTable } from "@/lib/roulette/phone";
import { SPOTS, spot } from "@/lib/roulette/table";
import { TableTouch, WHOLE, placeOf } from "@/lib/roulette/touch";
import type { Bet, BetId } from "@/lib/roulette/types";
import { Suit } from "./roulette-parts";
import styles from "./roulette-phone.module.css";

/** Everything with a field of its own; the bets between numbers have only a place for the chip. */
const FIELDS = [...SPOTS].filter(([, s]) => s.w > 0).map(([bet]) => bet);
const WORDS: Partial<Record<BetId, string>> = { red: "Red", black: "Black", odd: "Odd", even: "Even", low: "1–18", high: "19–36", dozen1: "1–12", dozen2: "13–24", dozen3: "25–36" };
const part = (n: number) => `${n * 100}%`;
/** A field with chips on it: they lie beside the word where the field is wide, else below it, so both can be read. */
const beside = (w: number, h: number, up: boolean) => up ? h < .1 : w > .1;

/**
 * The whole roulette table. Fingers are followed here and in lib/roulette/touch.ts; zooming only changes a CSS transform,
 * and only a finished bet goes to the server. `aim`: the bet under the finger, or null.
 */
export function BettingTable({ table, bets, gold, aimed, aim, zoom, off }: { table: PhoneTable; bets: Bet[]; gold: number[]; aimed: BetId | null; aim: (bet: BetId | null) => void; zoom: (zoomed: boolean) => void; off: boolean }) {
  const room = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null);
  const [up, setUp] = useState(() => window.innerHeight > window.innerWidth);
  useEffect(() => {
    const box = room.current!, paper = sheet.current!; let edge = { left: 0, top: 0 }, w = 0, h = 0;
    const touch = new TableTouch({
      aim, bet: bet => table.bet(bet),
      view: ({ k, x, y }, smooth) => { paper.dataset.smooth = String(smooth); paper.style.transform = k === WHOLE.k ? "" : `translate(${x}px, ${y}px) scale(${k})`; zoom(k > 1); },
    });
    const size = new ResizeObserver(() => {
      const [nw, nh] = [box.clientWidth, box.clientHeight]; if (Math.abs(nw - w) < 2 && Math.abs(nh - h) < 2) return;
      [w, h] = [nw, nh]; const stands = h > w * .7; setUp(stands); touch.resize({ w, h, up: stands });
    });
    size.observe(box);
    const at = (e: PointerEvent) => [e.pointerId, e.clientX - edge.left, e.clientY - edge.top] as const;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const r = box.getBoundingClientRect(); edge = { left: r.left + box.clientLeft, top: r.top + box.clientTop };
      // So that a finger that slides off the table is still followed.
      try { box.setPointerCapture(e.pointerId); } catch { /* it is up already */ }
      touch.down(...at(e));
    };
    const move = (e: PointerEvent) => touch.move(...at(e)), lift = (e: PointerEvent) => touch.up(...at(e)), lost = (e: PointerEvent) => touch.cancel(e.pointerId);
    box.addEventListener("pointerdown", down); box.addEventListener("pointermove", move); box.addEventListener("pointerup", lift);
    box.addEventListener("pointercancel", lost); box.addEventListener("lostpointercapture", lost);
    return () => {
      size.disconnect(); touch.stop();
      box.removeEventListener("pointerdown", down); box.removeEventListener("pointermove", move); box.removeEventListener("pointerup", lift);
      box.removeEventListener("pointercancel", lost); box.removeEventListener("lostpointercapture", lost);
    };
  }, [table, aim, zoom]);
  const lit = aimed ? spot(aimed).numbers : [];
  return <div ref={room} className={styles.felt} data-up={up} data-off={off} role="group" aria-label="Betting table">
    <div ref={sheet} className={styles.sheet}>
      {FIELDS.map(bet => { const n = numberOf(bet); return <Field key={bet} bet={bet} up={up} table={table} on={bets.some(b => b.bet === bet)} gold={n !== null && gold.includes(n)} lit={bet === aimed || (n !== null && lit.includes(n))} />; })}
      {bets.map(b => <Coin key={b.bet} bet={b.bet} amount={b.amount} up={up} />)}
      {aimed && spot(aimed).w === 0 && <i className={styles.aim} style={{ left: part(placeOf(aimed, up).x), top: part(placeOf(aimed, up).y) }} />}
    </div>
  </div>;
}

const Field = memo(function Field({ bet, up, table, on, gold, lit }: { bet: BetId; up: boolean; table: PhoneTable; on: boolean; gold: boolean; lit: boolean }) {
  const { x, y, w, h } = placeOf(bet, up), n = numberOf(bet);
  // A finger is followed by the table; a click without one comes from a keyboard.
  return <button className={styles.cell} style={{ left: part(x - w / 2), top: part(y - h / 2), width: part(w), height: part(h) }}
    data-colour={n !== null ? colourOf(n) : bet === "red" || bet === "black" ? bet : undefined} data-gold={gold} data-lit={lit} data-on={on ? beside(w, h, up) ? "beside" : "below" : undefined} data-number={n !== null}
    aria-label={`${betName(bet)}${gold ? ", golden" : ""}, pays ${pays(bet)} times`} onClick={e => { if (e.detail === 0) table.bet(bet); }}>
    {(bet === "red" || bet === "black") && <Suit colour={bet} />}<b>{n ?? WORDS[bet] ?? `${pays(bet)}×`}</b>
  </button>;
});

/** The player's chips, where the bet is; on a field a little aside, so that its number stays readable. */
function Coin({ bet, amount, up }: { bet: BetId; amount: number; up: boolean }) {
  const { x, y, w, h } = placeOf(bet, up), aside = beside(w, h, up);
  return <span key={amount} className={styles.coin} style={{ left: part(x + (aside ? w * .27 : 0)), top: part(y + (aside ? 0 : Math.min(h * .26, .13))) }}>{amount}</span>;
}
