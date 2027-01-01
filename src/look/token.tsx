/** The token of a Token Night, in the colour of the text around it. `--cut`: what shows through its lines. */
export function Token({ className }: { className?: string }) {
  return <svg viewBox="-50 -50 100 100" className={className} aria-hidden>
    <circle r="48" fill="currentColor" />
    <circle r="39" fill="none" stroke="var(--cut, var(--np-paper))" strokeWidth="11" strokeDasharray="20.42 20.42" />
    <circle r="22" fill="var(--cut, var(--np-paper))" />
  </svg>;
}
/** The two ways to play an evening, in the words of both screens. */
export const MODES = [
  { mode: "points", name: "Just play", about: "Every game gives points. Nothing at stake." },
  { mode: "tokens", name: "Token Night", about: "Everybody starts with 50 tokens. Win games and bets. Most tokens wins the night." },
] as const;
