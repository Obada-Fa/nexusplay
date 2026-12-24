export const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n] ?? "th"}`;

/** One or two characters per name for a cube, all different: "Mia" and "Max" become MI and MA, "Player 3" becomes 3. */
export function tags(names: string[]) {
  const letters = names.map(n => [...n.trim().toUpperCase()]);
  const first = letters.map((l, i) => /^player (\d+)$/i.exec(names[i])?.[1] ?? l[0] ?? "");
  const twice = (list: string[], i: number) => list.filter(t => t === list[i]).length > 1;
  const second = first.map((t, i) => twice(first, i) ? letters[i].filter(c => c !== " ").slice(0, 2).join("") : t);
  return second.map((t, i) => t && twice(second, i) ? `${letters[i][0]}${i + 1}` : t);
}
