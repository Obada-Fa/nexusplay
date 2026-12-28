"use client";

import type { ReactNode } from "react";
import { fitLines, fitText, LINE } from "./fit";
import { useTextWidth } from "./use-text-width";
import styles from "./dock.module.css";

/**
 * The shape of the console, and the only place that draws it: a yellow tab that comes in from the left edge with a name
 * on it, and a disc in its round bite with what matters (a game, points, the QR code). To try another shape, change
 * this file and dock.module.css; whoever uses it only says how large it is and what goes in.
 */
const OUTLINE = 10, EDGE = 90;

/** The tab from `left` to the bite, round a disc of radius `r` at (x, y). `gap`: the space between them. */
function tabPath(left: number, x: number, y: number, r: number, tab: number, gap: number) {
  const bite = r + gap, half = tab / 2, end = x - Math.sqrt(bite * bite - half * half);
  return `M${left} ${y - half} H${end} A${bite} ${bite} 0 0 0 ${end} ${y + half} H${left} Z`;
}
function Shape({ d, x, y, r, tone, outline }: { d: string; x: number; y: number; r: number; tone: Tone; outline: number }) {
  return <>
    <path d={d} fill="var(--np-ink)" stroke="var(--np-ink)" strokeWidth={2 * outline} strokeLinejoin="round" />
    <path d={d} fill="var(--np-tab)" />
    <circle className={styles.disc} cx={x} cy={y} r={r} fill={`var(--np-${tone})`} stroke="var(--np-ink)" strokeWidth={outline} />
  </>;
}
type Tone = "hot" | "off" | "paper";

/** Sizes in units (look.css). `x`: middle of the disc from the left edge of the screen. `edge`: from there to the label. `text`: largest letters on the tab. `label`: one name, or one line for each. */
export function Dock({ x, r, tab, gap = 22, edge = EDGE, label, text, tone = "hot", children }: {
  x: number; r: number; tab: number; gap?: number; edge?: number; label: string | string[]; text: number; tone?: Tone; children?: ReactNode;
}) {
  const width = useTextWidth(), box = r + OUTLINE, tall = 2 * box;
  const room = x - r - gap - OUTLINE - edge - 16, fitted = typeof label === "string" ? fitText(label, room, tab - 40, text, width) : fitLines(label, room, tab - 40, text, width);
  return <div className={styles.dock} style={{ ["--w" as string]: x + box, ["--h" as string]: tall }}>
    <svg viewBox={`0 0 ${x + box} ${tall}`} aria-hidden><Shape d={tabPath(-40, x, box, r, tab, gap)} x={x} y={box} r={r} tone={tone} outline={OUTLINE} /></svg>
    <p className={styles.label} aria-label={typeof label === "string" ? label : label.join(", ")} style={{ ["--edge" as string]: edge, ["--size" as string]: fitted.size, lineHeight: LINE }}>{fitted.lines.map((line, i) => <span key={i}>{line}</span>)}</p>
    <div className={styles.inside} style={{ ["--x" as string]: x - r, ["--d" as string]: 2 * r }}>{children}</div>
  </div>;
}

/** The mark: the same shape, small and without words. `outline`: thicker where it stands over a game. */
export function Mark({ className, outline = 10 }: { className?: string; outline?: number }) {
  return <svg viewBox={outline > 10 ? "14 72 364 260" : "30 86 332 232"} className={className} role="img" aria-label="Nexus Play">
    <Shape d={tabPath(45, 252, 202, 96, 220, 30)} x={252} y={202} r={96} tone="hot" outline={outline} />
  </svg>;
}
