"use client";

import { useCallback, useEffect, useState } from "react";
import { getSocket } from "@/lib/socket";
import { ordinal } from "@/lib/format";
import type { DashStatus, Player } from "@/types/socket";

const list = (names: string[]) => names.join(" & ");

export function DashController({ player, roomCode, status }: { player: Player; roomCode: string; status: DashStatus | null }) {
  const [flashing, setFlashing] = useState(false);
  const jump = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    getSocket().emit("dash_jump", { roomCode });
    setFlashing(true);
    setTimeout(() => setFlashing(false), 80);
  }, [roomCode]);

  const solo = !status || status.phase === "solo";
  const crashed = !!status && !status.running && !status.waiting && !status.idle && (solo || status.place > (status.won ? 1 : 0));
  useEffect(() => { if (crashed) navigator.vibrate?.([60, 40, 90]); }, [crashed]);

  if (status?.phase === "matchover") return (
    <div className="w-full flex-1 flex flex-col landscape:flex-row items-center justify-center gap-5 landscape:gap-10 text-center px-6">
      <div>
        <h2 className="text-4xl landscape:text-3xl font-black" style={{ color: status.won ? "#ffd23f" : "#fff" }}>{status.won ? "You win!" : status.champions.length ? `${list(status.champions)} ${status.champions.length > 1 ? "win" : "wins"}` : "Nobody wins"}</h2>
        <p className="text-sm text-white/70 mt-1">after {status.round} round{status.round === 1 ? "" : "s"}</p>
        <button disabled={!status.canRematch} onClick={() => getSocket().emit("respawn_request", { roomCode })} className="hidden landscape:block mt-4 w-[260px] py-4 rounded-2xl font-black text-lg uppercase bg-red-500 disabled:opacity-40">Rematch</button>
      </div>
      <ol className="w-full max-w-[300px] grid gap-1 landscape:gap-0.5 [@media(max-height:600px)]:order-1">
        {status.table.map((p, i) => <li key={i} className="flex items-center gap-2 rounded-lg bg-white/[0.06] px-3 py-1.5 landscape:py-0 text-sm font-bold">
          <i className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: p.color }} /><span className="truncate flex-1 text-left">{p.name}</span><b className="tabular-nums">{p.wins}</b>
        </li>)}
      </ol>
      <button disabled={!status.canRematch} onClick={() => getSocket().emit("respawn_request", { roomCode })} className="landscape:hidden w-full max-w-[300px] py-5 rounded-2xl font-black text-lg uppercase bg-red-500 disabled:opacity-40">Rematch</button>
    </div>
  );

  let title = "Score", big = String(status?.score ?? 0), note = status?.newBest ? "New best!" : `Best ${status?.best ?? 0}`, button = "TAP", hint = "to jump";
  if (solo) {
    if (status?.waiting) { title = "Next race"; big = "Wait"; note = "The race starts when this run ends"; hint = "hop on the bench"; button = "HOP"; }
    else if (status?.idle) { title = "Solo run"; button = "RUN"; hint = "start"; }
    else if (crashed) { title = "Crashed!"; button = "RETRY"; hint = "run again"; }
  } else {
    const wins = `${status.wins} of ${status.target} wins`;
    note = wins;
    if (status.waiting) { title = status.tiebreak ? "Tiebreak" : "Next round"; big = "Wait"; note = status.tiebreak ? "Only the leaders run this one" : "You run in the next round"; button = "HOP"; hint = "on the bench"; }
    else if (status.phase === "countdown") { title = status.tiebreak ? "Tiebreak!" : `Round ${status.round}`; big = status.countdown ? String(status.countdown) : "Wait"; note = status.countdown ? "Tap to find your cube" : "A player is reconnecting"; }
    else if (status.running) { title = status.phase === "roundover" ? "Round won!" : "Still running"; big = status.phase === "roundover" ? "1st" : `${status.left} of ${status.entered}`; }
    else {
      const deadHeat = status.phase === "roundover" && !status.roundWinners.length && status.won;
      title = deadHeat ? "Dead heat" : status.won ? "Tied for 1st" : "You're out";
      big = deadHeat ? "Tie" : ordinal(status.place); button = "HOP"; hint = "on the bench";
      note = status.phase === "roundover" ? (status.roundWinners.length ? `${list(status.roundWinners)} ${status.roundWinners.length > 1 ? "score" : "scores"} · you have ${status.wins}` : "All down together, nobody scores") : `${status.left} still running · ${wins}`;
    }
  }
  const out = button === "HOP";
  return (
    <div className="w-full flex-1 flex flex-col landscape:flex-row items-center justify-center gap-6 landscape:gap-12 px-6 pb-8 landscape:pb-2 select-none touch-none overscroll-none"
      onPointerDown={jump} onContextMenu={e => e.preventDefault()}>
      <div className="text-center min-w-[150px]">
        <p className={`text-sm font-black uppercase tracking-widest ${crashed ? "text-red-400" : "text-white/70"}`}>{title}</p>
        <p className="text-5xl font-black tabular-nums">{big}</p>
        <p className={`text-sm font-bold ${solo && status?.newBest ? "text-amber-300" : "text-white/70"}`}>{note}</p>
      </div>
      <div className="w-56 h-56 landscape:w-44 landscape:h-44 rounded-full border-4 flex flex-col items-center justify-center gap-2 transition-all duration-75"
        style={{ borderColor: player.color, background: `color-mix(in srgb, ${player.color} ${flashing ? 75 : out ? 18 : 45}%, #0a0a14)`, transform: flashing ? "scale(.9)" : "none", boxShadow: `0 0 ${flashing ? 60 : 24}px color-mix(in srgb, ${player.color} 40%, transparent)` }}>
        <span className="text-4xl font-black text-white drop-shadow-lg">{button}</span>
        <span className="text-[11px] text-white/80 font-mono uppercase tracking-[0.2em]">{hint}</span>
      </div>
    </div>
  );
}
