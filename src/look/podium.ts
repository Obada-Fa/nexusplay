import type { Row } from "@/lib/evening";

/** Who goes on the large tab of the evening scores, with which points, and who is in the list below it. */
export function podium(rows: Row[]): { top: string[]; points: number; rest: Row[] } {
  const first = rows.filter(r => r.place === 1), points = first[0]?.points ?? 0;
  if (!first.length) return { top: ["No points yet"], points, rest: [] };
  // Two names still fit. With more of them nobody is left out: everybody is in the list.
  if (first.length > 2) return { top: [`${first.length} in the lead`], points, rest: rows };
  return { top: first.map(r => r.name), points, rest: rows.slice(first.length) };
}
