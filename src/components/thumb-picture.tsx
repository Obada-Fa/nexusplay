import { ARROW_PATH } from "@/lib/rhythm/render";
import { groundOf } from "@/look/grounds";
import styles from "./thumb-picture.module.css";

/** Where the tip of the thumb rests, and which way it reaches from the edge of the phone. */
function Thumb({ x, y, from, className }: { x: number; y: number; from: "left" | "right"; className: string }) {
  return <g className={className}><g transform={`translate(${x} ${y}) rotate(${from === "left" ? 28 : -28})`}>
    <path d="M-19 0 a19 19 0 0 1 38 0 Q22 44 32 190 H-32 Q-22 44 -19 0z" fill="#f3c6a5" stroke="#1a1420" strokeWidth="4" />
    <path d="M-10 0 v-3 a10 10 0 0 1 20 0 v3 q-10 7 -20 0z" fill="#fff" opacity=".75" />
  </g></g>;
}
const ARROW = "M0 -26 L24 0 H10 V26 H-10 V0 H-24z", UP = "M0 -15 L17 12 H-17z";

function Stick() {
  return <><circle cx="104" cy="104" r="50" fill="#ffffff14" stroke="#ffffff50" strokeWidth="3" />
    <g className={styles.steer}><circle cx="104" cy="104" r="20" fill="var(--gc)" stroke="#fff" strokeWidth="3" /><Thumb x={104} y={108} from="left" className="" /></g></>;
}
/** The two halves as the phone shows them (halves.tsx), the right one dark while it is held. `above`: a second button over it, which the thumb leaves alone here. */
function Pair({ label, size, above }: { label: string; size: number; above?: string }) {
  const word = (text: string, y: number) => <text x="296" y={y} textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight="800" fontFamily="var(--np-font)" fill="var(--np-ink)">{text}</text>;
  return <><circle cx="104" cy="104" r="52" fill="var(--np-paper)" stroke="var(--np-ink)" strokeWidth="6" />
    <g className={styles.steer}><circle cx="104" cy="104" r="18" fill="var(--np-ink)" /><Thumb x={104} y={108} from="left" className="" /></g>
    {above && <>{word(above, 54)}<path d="M200 87H378" stroke="var(--np-ink)" strokeWidth="6" /></>}
    <g className={styles.half}><path d={above ? "M200 87H378V168a20 20 0 0 1 -20 20H200z" : "M200 20H358a20 20 0 0 1 20 20V168a20 20 0 0 1 -20 20H200z"} fill="transparent" /><path d="M200 20V188" stroke="var(--np-ink)" strokeWidth="6" />{word(label, above ? 116 : 64)}</g>
    <Thumb x={300} y={above ? 156 : 124} from="right" className={styles.tap} /></>;
}

const PADS: Record<string, () => React.ReactNode> = {
  snake: () => <Pair label="Boost" size={24} above="Fire" />,
  polarbash: () => <Pair label="Ram" size={30} />,
  // As the phone shows it: the cross on the left, Fire on the right, which fills up while it is held.
  worms: () => <>
    {([[104, 60, 0], [60, 104, -90], [148, 104, 90], [104, 148, 180]] as const).map(([x, y, turn]) => <g key={turn}><rect x={x - 20} y={y - 20} width="40" height="40" fill="var(--np-paper)" stroke="var(--np-ink)" strokeWidth="5" /><path d={UP} transform={`translate(${x} ${y}) rotate(${turn}) scale(.75)`} fill="var(--np-ink)" /></g>)}
    <circle cx="296" cy="104" r="42" fill="var(--np-paper)" stroke="var(--np-ink)" strokeWidth="6" /><circle cx="296" cy="104" r="19.5" fill="none" stroke="var(--np-hot)" strokeWidth="39" pathLength="100" strokeDasharray="100" transform="rotate(-90 296 104)" className={styles.fill} />
    <text x="296" y="92" textAnchor="middle" dominantBaseline="central" fontSize="28" fontWeight="800" fontFamily="var(--np-font)" fill="var(--np-ink)">Fire</text>
    <Thumb x={148} y={112} from="left" className={styles.tap} /><Thumb x={300} y={124} from="right" className={styles.hold} /></>,
  // The two buttons are above each other, up on top, and one thumb goes between them.
  pong: () => <>{([[24, 0], [120, 180]] as const).map(([y, turn]) => <g key={turn} className={turn ? styles.lower : styles.upper}><rect x="153" y={y} width="94" height="90" fill="var(--np-paper)" stroke="var(--np-ink)" strokeWidth="6" /><path d={UP} transform={`translate(200 ${y + (turn ? 43 : 47)}) rotate(${turn}) scale(1.4)`} fill="var(--np-ink)" /></g>)}
    <Thumb x={222} y={92} from="right" className={styles.between} /></>,
  dash: () => <><g className={styles.box}><rect x="153" y="26" width="94" height="184" fill="var(--np-paper)" stroke="var(--np-ink)" strokeWidth="6" /><text x="200" y="100" textAnchor="middle" dominantBaseline="central" fontSize="30" fontWeight="800" fontFamily="var(--np-font)" fill="var(--np-ink)">Jump</text></g>
    <Thumb x={222} y={156} from="right" className={styles.tap} /></>,
  tower: () => <>
    <g transform="translate(236 92)"><circle r="30" fill="none" stroke="#ffffff50" strokeWidth="3" strokeDasharray="5 8" /><circle r="7" fill="#fff" /><path d="M0 0 L62 -34" stroke="var(--gc)" strokeWidth="7" strokeLinecap="round" strokeDasharray="2 13" /></g>
    <g className={styles.sling}><circle cx="236" cy="92" r="19" fill="var(--gc)" stroke="#fff" strokeWidth="3" /><Thumb x={238} y={98} from="right" className="" /></g></>,
  ghost: () => <><Stick /><path d="M296 104 L372 30 V112z" fill="#ffe9a8" opacity=".8" /><circle cx="296" cy="104" r="50" fill="#ffffff14" stroke="#ffe9a8" strokeWidth="3" />
    <g className={styles.steer}><circle cx="296" cy="104" r="20" fill="#ffe9a8" stroke="#fff" strokeWidth="3" /><Thumb x={298} y={108} from="right" className="" /></g></>,
  // The stick on the left, the one round button on the right.
  dots: () => <><Stick /><g className={styles.pressed}><circle cx="296" cy="104" r="40" fill="var(--gc)" stroke="#fff" strokeWidth="3" /><text x="296" y="96" textAnchor="middle" dominantBaseline="central" fontSize="17" fontWeight="900" fill="#fff">GUARD</text></g>
    <Thumb x={300} y={124} from="right" className={styles.tap} /></>,
  blocks: () => <>
    {[[96, 128], [130, 128], [164, 128], [164, 94]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="30" height="30" fill="var(--gc)" stroke="#fff" strokeWidth="3" />)}
    <g className={styles.up}><path d={ARROW} transform="translate(179 56)" fill="#fff" /></g>
    <Thumb x={260} y={116} from="right" className={styles.swipe} /></>,
  // A chip, then the field it goes on.
  roulette: () => <>{([["#b3162b", 44], ["#15151c", 206]] as const).map(([c, x]) => <rect key={x} x={x} y="26" width="150" height="80" rx="8" fill={c} stroke="#fff" strokeWidth="3" />)}
    {[84, 200, 316].map((x, i) => <circle key={x} cx={x} cy="152" r="26" fill={["#6d3a9c", "#1f5fae", "#2f7d42"][i]} stroke="#fff" strokeWidth="6" strokeDasharray="10 7" />)}
    <Thumb x={119} y={82} from="left" className={styles.hold} /></>,
  // Walking on the left, jump and grab on the right, as on a phone that lies on its side.
  crew: () => <>{([[22, 84, "M76 74 L50 104 L76 134"], [112, 84, "M142 74 L168 104 L142 134"]] as const).map(([x, w, d]) => <g key={x}><rect x={x} y="36" width={w} height="136" rx="26" fill="#e9dcc0" /><path d={d} fill="none" stroke="#2b2233" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" /></g>)}
    {([[222, 70, "#f5b82e", "Grab"], [298, 84, "#ff8a5c", "Jump"]] as const).map(([x, w, fill, text]) => <g key={x}><rect x={x} y="36" width={w} height="136" rx="26" fill={fill} /><text x={x + w / 2} y="82" textAnchor="middle" dominantBaseline="central" fontSize="23" fontWeight="800" fontFamily="var(--np-font)" fill="#2b2233">{text}</text></g>)}
    <Thumb x={154} y={124} from="left" className={styles.hold} /><Thumb x={340} y={130} from="right" className={styles.tap} /></>,
  // Two patches of cloth: hold one to steer that way.
  kart: () => <>{([[34, "M150 104 H72 M100 76 L70 104 L100 132"], [204, "M250 104 H328 M300 76 L330 104 L300 132"]] as const).map(([x, d]) => <g key={x}><rect x={x} y="32" width="162" height="144" rx="12" fill="#c5432e" /><path d={d} fill="none" stroke="#2f3a3c" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" /></g>)}
    <Thumb x={104} y={122} from="left" className={styles.hold} /><Thumb x={296} y={122} from="right" className="" /></>,
  // Swiped to the left, up and to the right, and the phone shows each.
  rhythm: () => <>{([["left", -90], ["up", 0], ["right", 90]] as const).map(([way, turn]) => <path key={way} className={styles[`way-${way}`]} d={ARROW_PATH} transform={`translate(200 78) rotate(${turn}) scale(.8)`} fill="var(--np-paper)" stroke="var(--np-ink)" strokeWidth="8" strokeLinejoin="round" />)}
    <Thumb x={206} y={160} from="right" className={styles.ways} /></>,
};

/** What your thumbs do on the phone, drawn and moving. */
export function ThumbPicture({ game, className }: { game: string; className?: string }) {
  // Like the phone in the hand: the games in the look of the console have it upright, in the colour of the first player.
  // SlitherPlay, PolarBash and WormBlitz need both thumbs: there it lies on its side.
  const ours = groundOf(game) !== undefined, upright = ours && !["snake", "polarbash", "worms"].includes(game);
  return <svg viewBox="0 0 400 236" className={`${styles.picture} ${className ?? ""}`} aria-hidden>
    <defs><clipPath id="thumbs"><path d="M0 0H400V236H0z" /></clipPath></defs>
    <rect x={upright ? 134 : 6} y={upright ? 4 : 6} width={upright ? 132 : 388} height={upright ? 228 : 196} rx={upright ? 28 : 34} fill={ours ? "var(--np-ink)" : "#0c0a14"} stroke="var(--np-ink)" strokeWidth="6" />
    <rect x={upright ? 144 : 22} y={upright ? 16 : 20} width={upright ? 112 : 356} height={upright ? 204 : 168} rx={upright ? 16 : 20} fill={ours ? "#ff5a5f" : "color-mix(in srgb, var(--gc) 16%, #0a0912)"} />
    <g clipPath="url(#thumbs)">{PADS[game]?.()}</g>
  </svg>;
}
