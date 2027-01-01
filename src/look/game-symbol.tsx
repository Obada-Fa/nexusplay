import { useId, type ReactNode } from "react";

/** One colour each: the text colour. What is cut out of a symbol gets `--cut`, the colour it stands on, or is a real hole (`holes`). Drawn in 200 x 200. */
const CUT = "var(--cut, var(--np-ground))";
const line = (d: string, width: number) => <path d={d} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" />;
const blocks = (at: [number, number][]) => at.map(([x, y]) => <rect key={`${x}${y}`} x={7 + x * 48} y={7 + y * 48} width="42" height="42" />);
const GLOBE = [-2, -1, 0, 1, 2].flatMap(y => [-2, -1, 0, 1, 2].filter(x => Math.abs(x * y) < 4).map(x => [112 + x * 29, 82 + y * 29]));

const SYMBOLS: Record<string, ReactNode> = {
  // SlitherPlay: a round, thick snake
  snake: <>{line("M26 170 H128 A34 34 0 0 0 128 102 H74 A34 34 0 0 1 74 34 H156", 44)}<circle cx="156" cy="34" r="30" /><circle cx="162" cy="28" r="9" fill={CUT} /></>,
  dash: <><g transform="translate(72 70) rotate(14)"><rect x="-52" y="-52" width="104" height="104" /><path d="M2 -26h14v32h-14zM28 -26h14v32h-14z" fill={CUT} /></g><path d="M104 192 L148 124 L192 192 Z" /></>,
  pong: <><rect x="8" y="16" width="34" height="112" /><rect x="158" y="72" width="34" height="112" /><circle cx="104" cy="92" r="28" /></>,
  polarbash: <><circle cx="46" cy="48" r="32" /><circle cx="154" cy="48" r="32" /><path d="M100 18 C164 18 186 66 182 112 C178 160 142 184 100 184 C58 184 22 160 18 112 C14 66 36 18 100 18 Z" /><g fill={CUT}><circle cx="62" cy="92" r="11" /><circle cx="138" cy="92" r="11" /><path d="M78 118 H122 L100 144 Z" /></g></>,
  worms: <>{line("M40 156 H96 A44 44 0 0 0 140 112 V58", 76)}<circle cx="42" cy="68" r="32" />{line("M52 40 Q56 14 80 16", 12)}<g fill={CUT}><circle cx="136" cy="56" r="11" /><circle cx="163" cy="56" r="11" /></g></>,
  // ArrowJam: two notes. Its arrows would read as buttons for the menu.
  rhythm: <><path d="M62 22 L184 4 V44 L62 62 Z" /><rect x="62" y="30" width="20" height="134" /><rect x="164" y="20" width="20" height="124" /><ellipse cx="50" cy="164" rx="35" ry="27" transform="rotate(-18 50 164)" /><ellipse cx="152" cy="144" rx="35" ry="27" transform="rotate(-18 152 144)" /></>,
  tower: <g transform="translate(90 180) rotate(12)"><path d="M-54 -172 h30 v24 h14 v-24 h28 v24 h14 v-24 h30 v66 h-14 V0 H-48 V-106 h-14 z" /><path d="M-20 -4 V-40 a14 14 0 0 1 28 0 V-4 z M-14 -96 h16 v26 h-16 z" fill={CUT} /></g>,
  // Ghost House: a house with a ghost standing in it
  ghost: <><path d="M100 6 L194 84 H176 V190 H24 V84 H6 Z" /><rect x="142" y="14" width="28" height="60" /><path fill={CUT} fillRule="evenodd" d="M60 176 V108 A40 40 0 0 1 140 108 V176 L120 158 L100 176 L80 158 Z M78 106 a9 11 0 1 0 18 0 a9 11 0 1 0 -18 0 M104 106 a9 11 0 1 0 18 0 a9 11 0 1 0 -18 0" /></>,
  // Dot World: a globe on its foot, made of dots
  dots: <>{GLOBE.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="11.5" />)}{line("M58 8 A92 92 0 1 0 186 138", 15)}<path d="M88 160 h26 v24 h28 v14 h-82 v-14 h28 z" /></>,
  // Clay Crew: an astronaut's helmet, looking at you
  crew: <><path d="M100 22 A76 72 0 1 1 99 22 Z" /><rect x="52" y="160" width="96" height="34" rx="14" />{line("M146 40 L164 16", 11)}<circle cx="167" cy="13" r="12" /><rect x="44" y="56" width="112" height="82" rx="40" fill={CUT} /><circle cx="79" cy="94" r="15" /><circle cx="121" cy="94" r="15" /></>,
  // PackDrift: a bathtub on wheels, with its tap
  kart: <><path d="M8 84 H192 V100 H184 L170 142 A16 16 0 0 1 155 152 H45 A16 16 0 0 1 30 142 L16 100 H8 Z" />{line("M162 80 V46 H134 V58", 14)}<circle cx="56" cy="164" r="25" /><circle cx="144" cy="164" r="25" /><g fill={CUT}><circle cx="56" cy="164" r="9" /><circle cx="144" cy="164" r="9" /></g></>,
  // SpinRoyale: the wheel from above, with the ball in a pocket
  roulette: <><circle cx="100" cy="100" r="92" /><circle cx="100" cy="100" r="70" fill={CUT} /><path d="M100 100 L100 38 A62 62 0 0 1 144 56 Z M100 100 L162 100 A62 62 0 0 1 144 144 Z M100 100 L100 162 A62 62 0 0 1 56 144 Z M100 100 L38 100 A62 62 0 0 1 56 56 Z" /><circle cx="100" cy="100" r="20" /><circle cx="128" cy="24" r="13" fill={CUT} /></>,
  // Snake, the old one with square blocks
  blocks: <>{blocks([[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3]])}<circle cx="28" cy="172" r="20" /><rect x="111" y="159" width="15" height="15" fill={CUT} /></>,
};

/** A game without a symbol of its own gets the first letter of its name. `holes`: what lies behind the symbol shows through it, whatever it is. */
export function GameSymbol({ id, name = id, className, holes = false }: { id: string; name?: string; className?: string; holes?: boolean }) {
  const mask = useId(), cut = holes && id in SYMBOLS;
  return <svg viewBox="0 0 200 200" className={className} fill="currentColor" aria-hidden>
    {cut ? <><mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><g style={{ color: "#fff", ["--cut" as string]: "#000" }}>{SYMBOLS[id]}</g></mask><rect width="200" height="200" mask={`url(#${mask})`} /></> : SYMBOLS[id] ?? <text x="100" y="168" textAnchor="middle" fontSize="195" fontFamily="var(--np-font)" fontWeight="800">{([...name][0] ?? "?").toUpperCase()}</text>}
  </svg>;
}
