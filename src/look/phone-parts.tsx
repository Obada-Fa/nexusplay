"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { Dock } from "./dock";
import styles from "./phone.module.css";

const onItsSide = () => window.matchMedia("(orientation: landscape)");
const watch = (changed: () => void) => { const media = onItsSide(); media.addEventListener("change", changed); return () => media.removeEventListener("change", changed); };
/** Whether the phone lies on its side. The styles use the same question. */
export const useSideways = () => useSyncExternalStore(watch, () => onItsSide().matches, () => false);

/** The dock on a phone. The large one has the chosen game, the small one stands above a menu, the rules or the form. */
export function PhoneDock({ label, small, tone, children }: { label: string | string[]; small?: boolean; tone?: "hot" | "off" | "paper"; children?: ReactNode }) {
  return <Dock x={568} r={small ? 130 : 163} tab={small ? 190 : 240} edge={48} text={88} label={label} tone={tone}>{children}</Dock>;
}

/** A question or a few buttons on top of the page. A tap beside it closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose?: () => void; children: ReactNode }) {
  return <div className={`${styles.look} ${styles.over}`} role="dialog" aria-modal="true" aria-label={title} onClick={e => { if (e.target === e.currentTarget) onClose?.(); }} onKeyDown={e => { if (e.key === "Escape") onClose?.(); }}>
    <div className={styles.panel}><h2>{title}</h2>{children}</div>
  </div>;
}

/** The colour a player has in every game. */
export const Dot = ({ color }: { color: string }) => <i className={styles.dot} style={{ background: color }} />;
export const Burger = () => <svg viewBox="0 0 38 28" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" aria-hidden><path d="M3 3h32M3 14h32M3 25h32" /></svg>;
