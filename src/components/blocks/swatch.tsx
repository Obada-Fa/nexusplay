import { INK, markOf } from "@/lib/blocks/render";

/** One block of a player's snake. */
export function Swatch({ color, className }: { color: string; className?: string }) {
  return <svg viewBox="-8 -8 116 116" className={className} aria-hidden>
    <rect x="-4" y="-4" width="108" height="108" fill={color} stroke={INK} strokeWidth="8" />
    <path d={markOf(color)} fill={INK} fillRule="evenodd" />
  </svg>;
}
