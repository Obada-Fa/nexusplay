"use client";

import { useEffect, useRef } from "react";
import { INK, RES_COLOR, RES_DOTS } from "@/lib/dots/figures";
import { drawModel, shape, type ModelName } from "@/lib/dots/models";

/** What a land gives, as a few dots: gold a heap of three, food a small plant, steel a block of four, oil one drop. */
export function ResIcon({ kind, className }: { kind: number; className?: string }) {
  const dots = RES_DOTS[kind] ?? RES_DOTS[0];
  return <svg viewBox="-1.5 -1.5 3 3" className={className} aria-hidden="true">{[true, false].map(edge => dots.map(([x, y, r], i) => <circle key={`${edge}${i}`} cx={x} cy={y} r={edge ? r + 0.2 : r} fill={edge ? (kind === 3 ? "#fffaf0" : INK) : RES_COLOR[kind]} />))}</svg>;
}
/** The same picture as text, for the names that are written straight to the page. */
export const resSvg = (kind: number) => `<svg viewBox="-1.5 -1.5 3 3" aria-hidden="true">${[true, false].map(edge => RES_DOTS[kind].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${edge ? r + 0.2 : r}" fill="${edge ? (kind === 3 ? "#fffaf0" : INK) : RES_COLOR[kind]}"/>`).join("")).join("")}</svg>`;

/** A dot model as a small picture, in a nation's colour. */
export function DotModel({ name, color, className }: { name: ModelName; color: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current, x = c?.getContext("2d"); if (!c || !x) return;
    const s = shape(name, "l", name === "soldier" || name === "tank" || name === "ship" ? 0.45 : -0.5), u = Math.min((c.width - 8) / s.wide, (c.height - 8) / s.high);
    x.clearRect(0, 0, c.width, c.height); drawModel(x, s, c.width / 2, c.height - 4 - u * 0.9, u, color, 1, 0.5);
  }, [name, color]);
  return <canvas ref={ref} width={132} height={132} className={className} aria-hidden="true" />;
}
