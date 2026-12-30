import { CLASSES, STAGES, RULES, type PolarEngine } from "@/lib/polar/engine";
import { HOT, INK, TAB } from "@/look/grounds";
import { fitText, LEAST } from "@/look/fit";
import { ICE, SIDE } from "@/lib/polar/look";
import { u } from "@/look/tv-parts";
import { useTextWidth } from "@/look/use-text-width";
import styles from "./polar-tv.module.css";

export type PolarHud = ReturnType<typeof polarSnapshot>;
export const polarSnapshot = (g: PolarEngine) => ({
  phase: g.phase, stage: g.stage, champion: g.champion, canRematch: g.phase === "matchover" && g.timer <= 0, humans: g.humans().length, waiting: g.upNext.map(p => p.name),
  bears: g.bears.map(b => ({ slot: b.slot, name: b.name, color: b.color, cls: b.cls, wins: b.wins, cpu: !b.playerId, ready: b.ready, knocks: b.knocks })),
});

/** What the ice does, as a small picture: it tips, it melts, or both. */
function StagePicture({ tilt, melt }: { tilt: boolean; melt: boolean }) {
  const line = { stroke: INK, strokeWidth: 9, strokeLinejoin: "round" } as const;
  return <svg viewBox="0 0 430 170" aria-hidden><g transform={tilt ? "rotate(7 215 90)" : undefined}>
    <path d="M95 48H335L375 108V134H55V108Z" fill={SIDE} {...line} /><path d="M95 48H335L375 108H55Z" fill={ICE} {...line} />
    {melt && <><path d="M247 48L268 76H335L354 48Z" fill="var(--np-ground)" /><path d="M247 48L268 76H354" fill="none" {...line} /><path d="M335 48L375 108" fill="none" {...line} /></>}
  </g>{melt && <path d={Array.from({ length: 20 }, (_, i) => { const a = i * Math.PI / 10, r = i % 2 ? 24 : 36; return `${i ? "L" : "M"}${(322 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}`; }).join("") + "Z"} fill={HOT} {...line} />}{melt && <circle cx="322" cy="50" r="12" fill={TAB} />}</svg>;
}

/** PolarBash before and after a match, on the shared screen. The bears stand on the canvas behind it, which also draws the match (lib/polar/render.ts). */
export function PolarTv({ h, roomCode, game }: { h: PolarHud; roomCode: string; game: React.RefObject<PolarEngine | null> }) {
  const width = useTextWidth(), people = h.bears.filter(b => !b.cpu);
  if (h.phase === "matchover") return <Results h={h} onAgain={() => game.current?.toLobby()} />;
  if (h.phase !== "lobby") return null;
  return <div className={styles.view}>
    <h2 className={styles.title}>Pick the ice</h2>
    <div className={styles.stages}>{STAGES.map((s, i) => <button key={s.id} aria-pressed={i === h.stage} onClick={() => game.current?.setStage(i)}><StagePicture tilt={s.tilt} melt={s.melt} /><span>{s.name}</span></button>)}</div>
    <p className={styles.about}>{STAGES[h.stage].blurb.replace(" AND ", " and ")}</p>
    <ul className={styles.seats}>{h.bears.map(b => {
      const name = fitText(b.name, 316, 110, 60, width);
      return <li key={b.slot} style={b.cpu ? undefined : { background: b.color }}><b style={{ fontSize: u(Math.max(LEAST, name.size)) }}>{name.lines.map(l => <span key={l}>{l}</span>)}</b><em data-ready={b.ready}>{b.cpu ? "Computer" : b.ready ? "Ready" : CLASSES.find(c => c.id === b.cls)!.name}</em></li>;
    })}</ul>
    <button className={styles.go} onClick={() => game.current?.startMatch()}>Start</button>
    <p className={styles.foot}><span>{people.length ? "It starts when everybody is ready." : `Join room ${roomCode} on your phone.`}</span><span>{h.waiting.length > 0 ? `Next match: ${h.waiting.join(", ")}` : `First to win ${RULES.winsNeeded} rounds.`}</span></p>
  </div>;
}

function Results({ h, onAgain }: { h: PolarHud; onAgain: () => void }) {
  const best = h.champion === null ? null : h.bears[h.champion], width = useTextWidth(), fit = fitText(`${best?.name ?? "Nobody"} wins!`, 1330, 140, 130, width);
  return <div className={styles.view}>
    <h2 className={styles.won} style={{ fontSize: u(Math.max(LEAST, fit.size)) }}>{fit.lines.map(line => <span key={line}>{line}</span>)}</h2>
    <ol className={styles.list}>{[...h.bears].sort((a, b) => b.wins - a.wins || b.knocks - a.knocks).map(b => <li key={b.slot} style={{ background: b.color }}><b>{b.name}</b><span>{b.wins} {b.wins === 1 ? "round" : "rounds"}</span><span>{b.knocks} {b.knocks === 1 ? "push" : "pushes"}</span></li>)}</ol>
    <div className={styles.after}><button disabled={!h.canRematch} onClick={onAgain}>Next match</button><p>{h.waiting.length > 0 ? `The winner stays. Next in: ${h.waiting.join(", ")}` : "Here or on your phone"}</p></div>
  </div>;
}
