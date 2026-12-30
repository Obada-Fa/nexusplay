import type { WormsEngine, WormsSnapshot } from "@/lib/worms/engine";
import { THEMES } from "@/lib/worms/terrain";
import { fitText, LEAST } from "@/look/fit";
import { u } from "@/look/tv-parts";
import { useTextWidth } from "@/look/use-text-width";
import styles from "./worms-tv.module.css";

/** WormBlitz before and after a battle, on the shared screen. During it everything is drawn (lib/worms/render.ts). */
export function WormsTv({ h, roomCode, game }: { h: WormsSnapshot; roomCode: string; game: React.RefObject<WormsEngine | null> }) {
  const g = () => game.current;
  if (h.phase === "gameover") return <Results h={h} onAgain={() => g()?.toLobby()} />;
  if (h.phase !== "lobby") return null;
  const seated = h.humans.filter(x => x.seated), step = (label: string, value: string | number, act: (dir: 1 | -1) => void, of = "") =>
    <li key={label}><span>{label}</span><button aria-label={`${label}: less`} onClick={() => act(-1)}>‹</button><b>{value}{of}</b><button aria-label={`${label}: more`} onClick={() => act(1)}>›</button></li>;
  return <div className={styles.view}>
    <h2 className={styles.title}>Set up the battle</h2>
    <div className={styles.maps}>{THEMES.map((t, i) => <button key={t.id} aria-pressed={i === h.theme} onClick={() => g()?.setTheme(i)}>
      <svg viewBox="0 0 430 170" preserveAspectRatio="none" aria-hidden><rect width="430" height="170" fill={t.sky} /><g stroke="var(--np-ink)" strokeWidth="9"><path d="M-10 118C60 104 70 36 140 40S240 128 300 112S380 60 440 66V190H-10z" fill={`rgb(${t.top})`} /><path d="M-10 146C70 132 82 66 140 70S236 158 300 142S382 92 440 96V190H-10z" fill={`rgb(${t.soilA})`} /><path d="M-10 150H440V190H-10z" fill={t.water[1]} /></g></svg>
      <span>{t.name}</span></button>)}</div>
    <ul className={styles.rows}>
      {step("Match", h.length === "party" ? "Party" : "Classic", () => g()?.cycleLength())}
      {step("Worms per team", h.wormsPer, d => g()?.cycleWorms(d))}
      {step("Time per turn", h.turnTime, d => g()?.cycleTime(d), " s")}
      {step("Computer teams", h.cpus, d => g()?.setCpus(h.cpus + d))}
      {step("Keyboard team", h.keyboard ? "On" : "Off", () => g()?.setKeyboard(!h.keyboard))}
    </ul>
    <div className={styles.side}>
      <ul className={styles.teams}>
        {seated.map(p => <li key={p.id} style={{ background: p.color }}><b>{p.name}</b><span>{p.ready && "Ready"}</span></li>)}
        {h.keyboard && <li><b>Keyboard</b><span>This screen</span></li>}
        {Array.from({ length: h.cpus }, (_, i) => <li key={i} data-cpu><b>Computer {i + 1}</b></li>)}
      </ul>
      <button className={styles.go} disabled={h.teamCount < 2} onClick={() => g()?.startMatch()}>Start with {h.teamCount} teams</button>
    </div>
    <p className={styles.foot}>{h.keyboard ? <>Arrows walk and aim, Space fires, Enter jumps, Backspace flips.<br />Q and E choose the weapon, 1 to 5 set the fuse.</>
      : <>{seated.length ? "Everybody ready on the phone? Then it starts by itself." : `Join room ${roomCode} on your phone.`}{h.next.length > 0 && <><br />Next battle: {h.next.join(", ")}</>}</>}</p>
  </div>;
}

function Results({ h, onAgain }: { h: WormsSnapshot; onAgain: () => void }) {
  const best = h.winner !== null ? h.teams[h.winner] : null, title = best ? `${best.name} ${best.kind === "cpu" ? "win" : "wins"}!` : "Nobody is left!";
  const width = useTextWidth(), fit = fitText(title, 1400, 140, 130, width), rows = [...h.teams].sort((a, b) => b.alive - a.alive || b.hp - a.hp || b.kills - a.kills);
  return <div className={styles.view}>
    <h2 className={styles.won} style={{ fontSize: u(Math.max(LEAST, fit.size)) }}>{fit.lines.map(line => <span key={line}>{line}</span>)}</h2>
    <ol className={styles.list}>{rows.map(t => <li key={t.idx} style={{ background: t.color }}><b>{t.name}</b><span>{t.alive} alive</span><span>{t.kills} {t.kills === 1 ? "kill" : "kills"}</span><span>{t.dealt} damage</span></li>)}</ol>
    <div className={styles.after}><button disabled={!h.canRematch} onClick={onAgain}>Next battle</button><p>{h.next.length > 0 ? `The winner stays. Next in: ${h.next.join(", ")}` : "Here or on your phone"}</p></div>
  </div>;
}
