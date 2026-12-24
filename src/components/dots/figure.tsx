import { INK, type Dot } from "@/lib/dots/figures";

/** A dot figure as a small picture, with the same dark edge as on the Earth. */
export function Figure({ dots, color, className }: { dots: Dot[]; color: string; className?: string }) {
  const xs = dots.map(d => d[0]), ys = dots.map(d => d[1]), x0 = Math.min(...xs) - 1.1, y0 = Math.min(...ys) - 1.1, w = Math.max(...xs) - x0 + 1.1, h = Math.max(...ys) - y0 + 1.1;
  return <svg viewBox={`${x0} 0 ${w} ${h}`} className={className} aria-hidden="true">{[true, false].map(edge => dots.map(([x, y, size, paint], i) => <circle key={`${edge}${i}`} cx={x} cy={h - (y - y0)} r={size / 2 + (edge ? 0.38 : 0)} fill={edge ? INK : paint || color} />))}</svg>;
}
