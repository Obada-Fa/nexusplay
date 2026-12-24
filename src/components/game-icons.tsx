import { useId } from "react";

// The ghost on the phone of Ghost House.
type IconProps = { size?: number; className?: string };

function Frame({ id, from, to, children, size = 96, className }: IconProps & { id: string; from: string; to: string; children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={from} /><stop offset="1" stopColor={to} /></linearGradient>
        <linearGradient id={`${id}gloss`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".28" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <clipPath id={`${id}clip`}><rect width="120" height="120" rx="30" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}clip)`}>
        <rect width="120" height="120" fill={`url(#${id}bg)`} />
        {children}
        <rect width="120" height="120" fill={`url(#${id}gloss)`} />
      </g>
      <rect x="1" y="1" width="118" height="118" rx="29" fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="2" />
    </svg>
  );
}

export function GhostIcon(p: IconProps) {
  const id = useId().replace(/:/g, "");
  return (
    <Frame id={id} from="#2b3f7a" to="#070816" {...p}>
      <defs>
        <linearGradient id={`${id}beam`} x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#fff3c4" stopOpacity=".95" /><stop offset="1" stopColor="#ffd97a" stopOpacity=".12" /></linearGradient>
        <linearGradient id={`${id}sheet`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#9fc4ee" /></linearGradient>
      </defs>
      {/* flashlight beam */}
      <path d="M22 104 L58 0 H120 V70 Z" fill={`url(#${id}beam)`} />
      {/* ghost */}
      <path d="M44 88 V50 a25 27 0 0 1 50 0 V88 q-6 -9 -12.5 0 q-6.5 9 -12.5 0 q-6.5 -9 -12.5 0 q-6 8 -12.5 0z" fill={`url(#${id}sheet)`} stroke="#0b1026" strokeWidth="2.5" strokeLinejoin="round" />
      <ellipse cx="61" cy="49" rx="4.8" ry="7" fill="#0b1026" /><ellipse cx="78" cy="49" rx="4.8" ry="7" fill="#0b1026" />
      <ellipse cx="69.5" cy="66" rx="5" ry="7" fill="#0b1026" />
      {/* flashlight */}
      <g transform="translate(20 104) rotate(-52)"><rect x="-22" y="-7" width="26" height="14" rx="3" fill="#ff6b6b" stroke="#0b1026" strokeWidth="2" /><path d="M4 -7 l9 -5 v24 l-9 -5z" fill="#ffd23f" stroke="#0b1026" strokeWidth="2" strokeLinejoin="round" /></g>
    </Frame>
  );
}
