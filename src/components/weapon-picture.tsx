import { PICTURES, PIECE_LINE } from "@/lib/worms/pictures";
import type { WeaponId } from "@/lib/worms/weapons";

/** A weapon of WormBlitz, the same picture as on the TV. */
export function WeaponPicture({ id, className }: { id: WeaponId; className?: string }) {
  return <svg viewBox="0 0 64 64" className={className} stroke="var(--np-ink)" strokeWidth={PIECE_LINE} strokeLinejoin="round" strokeLinecap="round" aria-hidden>{PICTURES[id].map(([d, fill]) => <path key={d} d={d} fill={fill} />)}</svg>;
}
