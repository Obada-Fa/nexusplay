import { LOUDEST } from "@/lib/sound/level";
import type { SessionState } from "@/types/socket";

type Sound = SessionState["sound"];
export function Speaker({ off, size = 22 }: { off: boolean; size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />{off ? <path d="M16 9.5l5 5m0-5l-5 5" /> : <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />}
  </svg>;
}
export function VolumeBars({ volume, muted, className }: Pick<Sound, "volume" | "muted"> & { className: string }) {
  return <span className={className} data-muted={muted} role="img" aria-label={muted ? "Sound is muted" : `Volume ${volume} of ${LOUDEST}`}>{Array.from({ length: LOUDEST }, (_, i) => <i key={i} data-on={i < volume} style={{ height: `${35 + i * 7}%` }} />)}</span>;
}
