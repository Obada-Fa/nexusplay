"use client";

import { useState, type ReactNode } from "react";
import { placeOf, textOn } from "./places";
import { ahead } from "./shelf";
import styles from "./backdrop.module.css";

/** Drawn in 1920 x 1080. A few large flat shapes: the title, the dock, the symbols and the QR code stand on top of them. */
type Draw = (shades: string[]) => ReactNode;
const band = (d: string, width: number, stroke: string, more?: { dash: string }) => <path d={d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap={more ? "butt" : "round"} strokeLinejoin="round" strokeDasharray={more?.dash} />;

/** Dot World: rows of dots, [first column, how many], from the top. 74 from one to the next. */
const LANDS: [number, number, [number, number][]][] = [
  [1040, 60, [[3, 5], [1, 9], [0, 11], [1, 11], [3, 8], [4, 6]]],
  [470, 790, [[2, 5], [0, 8], [0, 7], [1, 5]]],
];
const cell = 156;
/** Snake: a block at each [column, row], counted from the bottom left. */
const TRAIL = [[3, 0], [4, 0], [5, 0], [5, 1], [6, 1], [7, 1]];

const DRAWINGS: Record<string, Draw> = {
  snake: ([lawn, trail]) => <>
    {band("M-120 900 C180 640 420 700 560 880 S960 1160 1200 900 S1560 560 2060 820", 210, trail)}
    <circle cx="1560" cy="210" r="120" fill={lawn} />
  </>,
  dash: ([floor, cube]) => <>
    <path d="M0 900 H700 L840 690 L980 900 L1120 690 L1260 900 H1920 V1080 H0 Z" fill={floor} />
    <rect x="-125" y="-125" width="250" height="250" transform="translate(1180 215) rotate(18)" fill={cube} />
  </>,
  pong: ([court, line]) => <>
    <path d="M250 -20 H1670 L1960 1100 H-40 Z" fill={court} />
    {band("M250 -20 L-40 1100 M1670 -20 L1960 1100 M80 640 H1840 M960 640 V1100", 16, line)}
  </>,
  polarbash: ([ice, side]) => <>
    <g fill={side}><path d="M1130 164 L1290 54 H1650 L1790 154 L1680 284 H1230 Z" /><path d="M-60 784 L120 674 H400 L560 794 L440 934 H60 Z" /><path d="M690 930 L770 850 H960 L1030 930 L950 1010 H760 Z" /></g>
    <g fill={ice}><path d="M1130 130 L1290 20 H1650 L1790 120 L1680 250 H1230 Z" /><path d="M-60 750 L120 640 H400 L560 760 L440 900 H60 Z" /><path d="M690 900 L770 820 H960 L1030 900 L950 980 H760 Z" /></g>
  </>,
  worms: ([earth, deep]) => <>
    <path d="M0 770 C120 740 210 740 300 756 A150 150 0 0 0 590 760 C720 700 860 690 960 712 A190 190 0 0 0 1330 700 C1520 640 1760 650 1920 700 V1080 H0 Z" fill={earth} />
    <path d="M0 990 C300 930 520 1000 800 980 S1500 900 1920 960 V1080 H0 Z" fill={deep} />
  </>,
  rhythm: ([bar, cap]) => <>{[300, 240, 180, 240, 400, 330, 390, 280].map((tall, i) => <g key={i}>
    <rect x={20 + i * 240} y={1080 - tall} width="200" height={tall} fill={bar} /><rect x={20 + i * 240} y={1080 - tall - 74} width="200" height="44" fill={cap} />
  </g>)}</>,
  tower: ([wood, beam]) => <>
    <path d="M560 1080 V870 H630 V910 H700 V870 H770 V910 H840 V870 H910 V1080 Z" fill={wood} />
    <path d="M1220 1080 V400 H1180 V250 H1260 V310 H1360 V250 H1460 V310 H1560 V250 H1640 V400 H1600 V1080 Z" fill={wood} />
    <path d="M1220 620 H1600 V660 H1220 Z M0 1044 H1920 V1080 H0 Z" fill={beam} />
  </>,
  ghost: ([moon, house, window]) => <>
    <circle cx="1500" cy="270" r="210" fill={moon} />
    <path d="M700 1080 V800 H650 L900 610 L1010 694 V560 H960 L1180 370 L1400 560 H1350 V760 L1450 690 L1700 860 H1650 V1080 Z" fill={house} />
    <path d="M1130 870 V800 A50 50 0 0 1 1230 800 V870 Z M850 930 V850 A50 50 0 0 1 950 850 V930 Z" fill={window} />
  </>,
  dots: ([land]) => <path d={LANDS.flatMap(([x, y, rows]) => rows.flatMap(([from, count], row) => Array.from({ length: count }, (_, i) => `M${x + (from + i) * 74} ${y + row * 74}h.1`))).join("")} stroke={land} strokeWidth="54" strokeLinecap="round" />,
  blocks: ([block]) => <g fill={block}>
    {TRAIL.map(([x, y]) => <rect key={`${x}-${y}`} x={x * cell + 6} y={1080 - (y + 1) * cell} width={cell - 14} height={cell - 14} />)}
    <rect x={7 * cell + 6} y={132} width={cell - 14} height={cell - 14} />
  </g>,
  kart: ([slate, sand, sage, thread]) => <>
    <path d="M0 0 H1180 L1101 425 L0 520 Z" fill={slate} /><path d="M1101 425 L1920 340 V1080 H980 Z" fill={sand} /><path d="M0 520 L560 472 L540 1080 H0 Z" fill={sage} />
    {band("M1180 0 L980 1080 M0 520 L1101 425 L1920 340 M560 472 L540 1080", 12, thread, { dash: "44 26" })}
  </>,
  crew: ([star, planet, ring, station]) => <>
    {[[140, 180], [420, 90], [610, 330], [880, 140], [1010, 420], [1720, 120], [1830, 420], [260, 470], [1180, 90]].map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i % 3 ? 11 : 17} fill={star} />)}
    <circle cx="1400" cy="390" r="230" fill={planet} /><ellipse cx="1400" cy="410" rx="370" ry="92" fill="none" stroke={ring} strokeWidth="36" transform="rotate(-14 1400 410)" /><path d="M1180 322 A230 230 0 0 1 1620 322 Q1500 420 1180 440 Z" fill={planet} />
    <path d="M0 800 H620 Q650 800 650 830 V1080 H0 Z M860 860 Q860 830 890 830 H1920 V1080 H860 Z" fill={station} />
  </>,
  roulette: ([dark, light, red]) => <g transform="translate(700 1300) scale(.78)">
    <circle r="820" fill={dark} />
    {Array.from({ length: 24 }, (_, i) => <path key={i} d="M-94 -714 A720 720 0 0 1 94 -714 L66 -496 A500 500 0 0 0 -66 -496 Z" transform={`rotate(${i * 15 - 180})`} fill={i % 2 ? red : light} />)}
    <circle r="430" fill={light} />
  </g>,
};

function Picture({ id, upright }: { id: string; upright: boolean }) {
  const place = placeOf(id), draw = DRAWINGS[id];
  // A phone held upright sees 675 of the 1920.
  return <svg viewBox={upright && place ? `${place.phone - 337} 0 675 1080` : "0 0 1920 1080"} preserveAspectRatio="xMidYMax slice" style={{ background: place?.ground ?? "var(--np-ground)" }}>{place && draw?.(place.shades)}</svg>;
}

/**
 * Behind the menu: the place of the chosen game. Another game comes in over it, from the side it lies on. Nothing moves
 * after that, and then only one picture is left.
 */
export function Backdrop({ games, index, phone = false, upright = false }: { games: { id: string }[]; index: number; phone?: boolean; upright?: boolean }) {
  const [now, setNow] = useState<{ index: number; before: number | null; back: boolean }>({ index, before: null, back: false });
  if (now.index !== index) setNow({ index, before: now.index, back: ahead(index, now.index, games.length) > games.length / 2 });
  const id = games[index].id, dark = textOn(placeOf(id)) !== textOn(undefined);
  return <div className={`${styles.backdrop} ${phone ? styles.phone : ""}`} data-dark={dark || undefined} aria-hidden>
    {now.before !== null && <Picture key={games[now.before].id} id={games[now.before].id} upright={upright} />}
    <div key={`${id}-in`} className={styles.now} data-from={now.before === null ? undefined : now.back ? "left" : "right"} onAnimationEnd={() => setNow(was => was.before === null ? was : { ...was, before: null })}><Picture id={id} upright={upright} /></div>
  </div>;
}
