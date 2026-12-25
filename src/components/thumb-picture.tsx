import styles from "./thumb-picture.module.css";

/** Where the tip of the thumb rests, and which way it reaches from the edge of the phone. */
function Thumb({ x, y, from, className }: { x: number; y: number; from: "left" | "right"; className: string }) {
  return <g className={className}><g transform={`translate(${x} ${y}) rotate(${from === "left" ? 28 : -28})`}>
    <path d="M-19 0 a19 19 0 0 1 38 0 Q22 44 32 190 H-32 Q-22 44 -19 0z" fill="#f3c6a5" stroke="#1a1420" strokeWidth="4" />
    <path d="M-10 0 v-3 a10 10 0 0 1 20 0 v3 q-10 7 -20 0z" fill="#fff" opacity=".75" />
  </g></g>;
}
const Label = ({ x, y, size, children }: { x: number; y: number; size: number; children: string }) => <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight="900" fill="#fff">{children}</text>;
const ARROW = "M0 -26 L24 0 H10 V26 H-10 V0 H-24z", UP = "M0 -15 L17 12 H-17z";

function Stick() {
  return <><circle cx="104" cy="104" r="50" fill="#ffffff14" stroke="#ffffff50" strokeWidth="3" />
    <g className={styles.steer}><circle cx="104" cy="104" r="20" fill="var(--gc)" stroke="#fff" strokeWidth="3" /><Thumb x={104} y={108} from="left" className="" /></g></>;
}
function Round({ label, size, slow = false, fill = "var(--gc)" }: { label: string; size: number; slow?: boolean; fill?: string }) {
  return <><g className={slow ? styles.held : styles.pressed}><circle cx="296" cy="104" r="40" fill={fill} stroke="#fff" strokeWidth="3" /><Label x={296} y={96} size={size}>{label}</Label></g>
    {slow && <circle cx="296" cy="104" r="48" fill="none" stroke="#ffd23f" strokeWidth="7" pathLength="100" strokeDasharray="100" transform="rotate(-90 296 104)" className={styles.fill} />}
    <Thumb x={300} y={124} from="right" className={slow ? styles.hold : styles.tap} /></>;
}

const PADS: Record<string, () => React.ReactNode> = {
  snake: () => <><Stick /><Round label="⚡" size={34} /></>,
  polarbash: () => <><Stick /><Round label="DASH" size={20} /></>,
  worms: () => <>
    {([[104, 62, 0], [62, 104, -90], [146, 104, 90], [104, 146, 180]] as const).map(([x, y, turn]) => <g key={turn}><rect x={x - 20} y={y - 20} width="40" height="40" rx="10" fill="#ffffff1c" stroke="#ffffff50" strokeWidth="2.5" /><path d={UP} transform={`translate(${x} ${y}) rotate(${turn}) scale(.7)`} fill="#fff" /></g>)}
    <Thumb x={148} y={112} from="left" className={styles.tap} /><Round label="FIRE" size={22} slow fill="#d9621a" /></>,
  pong: () => <>{([[112, 0], [288, 180]] as const).map(([x, turn]) => <g key={turn} className={turn ? styles.second : styles.first}><rect x={x - 62} y="46" width="124" height="116" rx="22" fill="color-mix(in srgb, var(--gc) 45%, #14101c)" stroke="var(--gc)" strokeWidth="4" /><path d={UP} transform={`translate(${x} ${turn ? 82 : 78}) rotate(${turn}) scale(1.4)`} fill="#fff" /></g>)}
    <Thumb x={104} y={126} from="left" className={styles.press1} /><Thumb x={296} y={126} from="right" className={styles.press2} /></>,
  dash: () => <><g className={styles.pressed}><circle cx="200" cy="104" r="64" fill="color-mix(in srgb, var(--gc) 55%, #14101c)" stroke="var(--gc)" strokeWidth="5" /><Label x={200} y={92} size={36}>TAP</Label></g><Thumb x={226} y={128} from="right" className={styles.tap} /></>,
  tower: () => <>
    <g transform="translate(236 92)"><circle r="30" fill="none" stroke="#ffffff50" strokeWidth="3" strokeDasharray="5 8" /><circle r="7" fill="#fff" /><path d="M0 0 L62 -34" stroke="var(--gc)" strokeWidth="7" strokeLinecap="round" strokeDasharray="2 13" /></g>
    <g className={styles.sling}><circle cx="236" cy="92" r="19" fill="var(--gc)" stroke="#fff" strokeWidth="3" /><Thumb x={238} y={98} from="right" className="" /></g></>,
  ghost: () => <><Stick /><path d="M296 104 L372 30 V112z" fill="#ffe9a8" opacity=".8" /><circle cx="296" cy="104" r="50" fill="#ffffff14" stroke="#ffe9a8" strokeWidth="3" />
    <g className={styles.steer}><circle cx="296" cy="104" r="20" fill="#ffe9a8" stroke="#fff" strokeWidth="3" /><Thumb x={298} y={108} from="right" className="" /></g></>,
  dots: () => <>
    <circle cx="200" cy="104" r="74" fill="#d8eef0" stroke="#2b2a33" strokeWidth="4" />
    {[[-40, -30], [-26, -34], [-34, -18], [-20, -22], [-28, -6], [-12, 24], [-4, 36], [18, -30], [32, -24], [24, -14], [40, -10], [30, 2], [44, 6]].map(([x, y], i) => <circle key={i} cx={200 + x} cy={104 + y} r="6" fill={i < 5 ? "#2ed573" : i < 7 ? "#cbbf9f" : "#f2542d"} />)}
    <g className={styles.pressed}><circle cx="232" cy="106" r="13" fill="none" stroke="#2b2a33" strokeWidth="5" /></g><Thumb x={234} y={114} from="right" className={styles.tap} /></>,
  blocks: () => <>
    {[[96, 128], [130, 128], [164, 128], [164, 94]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="30" height="30" fill="var(--gc)" stroke="#fff" strokeWidth="3" />)}
    <g className={styles.up}><path d={ARROW} transform="translate(179 56)" fill="#fff" /></g>
    <Thumb x={260} y={116} from="right" className={styles.swipe} /></>,
  rhythm: () => <>
    <g className={styles.up}><path d={ARROW} transform="translate(120 84) scale(1.25)" fill="#5fe07a" stroke="#fff" strokeWidth="3" strokeLinejoin="round" /></g>
    <g className={styles.right}><path d={ARROW} transform="translate(280 84) rotate(90) scale(1.25)" fill="#ffb02e" stroke="#fff" strokeWidth="3" strokeLinejoin="round" /></g>
    <Thumb x={200} y={116} from="right" className={styles.swipe} /></>,
};

/** What your thumbs do on the phone, drawn and moving. */
export function ThumbPicture({ game, className }: { game: string; className?: string }) {
  return <svg viewBox="0 0 400 236" className={`${styles.picture} ${className ?? ""}`} aria-hidden>
    <defs><clipPath id="thumbs"><path d="M0 0H400V236H0z" /></clipPath></defs>
    <rect x="6" y="6" width="388" height="196" rx="34" fill="#0c0a14" stroke="var(--np-ink)" strokeWidth="6" />
    <rect x="22" y="20" width="356" height="168" rx="20" fill="color-mix(in srgb, var(--gc) 16%, #0a0912)" />
    <g clipPath="url(#thumbs)">{PADS[game]?.()}</g>
  </svg>;
}
