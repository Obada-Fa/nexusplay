import { numberOf, betWords, colourOf } from "@/lib/roulette/phone";
import type { Bet, BetId } from "@/lib/roulette/types";
import styles from "./roulette-phone.module.css";

/** Acts when the finger lands. A click only counts when it comes from a keyboard, so one tap never acts twice. */
export const press = (act: () => void) => ({
  onPointerDown: (e: React.PointerEvent) => { if (e.button === 0) act(); },
  onClick: (e: React.MouseEvent) => { if (e.detail === 0) act(); },
});

/** Red has a diamond and black a spade, so the colours can be told apart by shape too. */
export const Suit = ({ colour }: { colour: string }) => colour === "green" ? null : <svg className={styles.suit} viewBox="0 0 24 24" aria-hidden>
  <path fill="currentColor" d={colour === "red" ? "M12 1l8.5 11L12 23 3.5 12z" : "M12 1c3 5 9.5 7.8 9.5 13a4.7 4.7 0 0 1-8 3.4c.3 2.5 1.2 4.2 2.7 5.6H7.8c1.5-1.4 2.4-3.1 2.7-5.6a4.7 4.7 0 0 1-8-3.4C2.5 8.8 9 6 12 1z"} />
</svg>;

/** A number of the wheel in its own colour. */
export const Pocket = ({ n, big }: { n: number; big?: boolean }) => <span className={styles.pocket} data-colour={colourOf(n)} data-big={big}><b>{n}</b><Suit colour={colourOf(n)} /></span>;

/** The chips that lie on a bet, in the player's own colour like on the TV. */
export const Stake = ({ amount }: { amount: number }) => amount > 0 ? <span key={amount} className={styles.stake}>{amount}</span> : null;

export function BetLabel({ bet }: { bet: BetId }) {
  const n = numberOf(bet), [name, range] = betWords(bet);
  if (n !== null) return <span className={styles.label}><Pocket n={n} /></span>;
  return <span className={styles.label} data-long={name.length > 12}>{(bet === "red" || bet === "black") && <i data-colour={bet}><Suit colour={bet} /></i>}{name} {range}</span>;
}

/** Your bets as a list, with what came back or could come back. */
export function BetList({ bets, note }: { bets: Bet[]; note: (bet: Bet) => { text: string; won?: boolean } }) {
  return <ul className={styles.bets}>{bets.map(b => {
    const { text, won } = note(b);
    return <li key={b.bet} data-won={won}><BetLabel bet={b.bet} /><Stake amount={b.amount} /><em>{text}</em></li>;
  })}</ul>;
}
/** What people play with: the chips of the house, or in a Token Night their own tokens. */
export const money = (state: { tokens: boolean }) => state.tokens ? "tokens" : "chips";
export const inTokens = (state: { tokens: boolean }, text: string) => state.tokens ? text.replace("chips", "tokens") : text;
