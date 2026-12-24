"use client";

import { useCallback, useEffect, useState } from "react";
import { getSocket } from "@/lib/socket";
import type { PongStatus } from "@/types/socket";

const gamesText = (n: number) => n <= 1 ? "You play in the next game" : `You play in ${n} games`;

export function PaddleController({ color, roomCode, status }: { color: string; roomCode: string; status: PongStatus | null }) {
  const side = status?.side;
  if (status && !side) return <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center px-6">
    {status.next === "in" ? <><p className="text-sm font-black uppercase tracking-widest text-amber-300">You&apos;re up!</p><p className="text-6xl font-black tabular-nums">{status.nextIn}</p><p className="text-sm text-white/70">Get your thumbs ready.</p></>
      : <><p className="text-sm font-black uppercase tracking-widest text-white/70">In the queue</p><p className="text-6xl font-black tabular-nums">{status.queue}<span className="text-2xl text-white/60"> of {status.waiting}</span></p><h2 className="text-xl font-black">{gamesText(status.gamesToGo)}</h2></>}
    <p className="text-sm text-white/70">{status.winner ? `${status.winner} won this game` : `${status.playing}, first to ${status.target}`}</p>
  </div>;
  if (status?.phase === "over") return <div className="w-full flex-1 flex flex-col items-center justify-center gap-4 text-center px-6">
    <h2 className="text-4xl landscape:text-3xl font-black" style={{ color: status.won ? "#ffd23f" : "#fff" }}>{status.won ? (status.partner ? `You and ${status.partner} win!` : "You win!") : `${status.winner} ${status.winner?.includes(" & ") ? "win" : "wins"}`}</h2>
    <p className="text-2xl font-bold text-white/70">{status.score} – {status.rivalScore}</p>
    {status.next ? <div>
      <p className="text-lg font-black">{status.next === "stay" ? "You stay on court" : "To the back of the queue"}</p>
      <p className="text-sm text-white/70 mt-1">Next game in {status.nextIn}</p>
    </div> : <button disabled={!status.canRematch} onClick={() => getSocket().emit("respawn_request", { roomCode })} className="w-full max-w-[340px] py-5 landscape:py-4 rounded-2xl font-black text-lg uppercase bg-violet-500 disabled:opacity-40">Rematch</button>}
  </div>;

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-end landscape:justify-center gap-3 px-4 pb-8 landscape:pb-2 select-none touch-none">
      <p className="text-center text-sm font-bold text-white/70">
        {status ? <><b className="text-white">{side === "left" ? "Left" : "Right"}{status.spot && `, ${status.spot} half`}</b> · {status.score} – {status.rivalScore} vs {status.rival}</> : "Setting up the court…"}
        {status?.partner && <span className="block text-white/80">Your partner is {status.partner}</span>}
        {status?.solo && <span className="block text-white/80">You play alone: longer, quicker paddle</span>}
      </p>
      <PaddleButtons color={color} roomCode={roomCode} />
    </div>
  );
}

/** Its own component, so a button that was held when a game ended isn't stuck in the next one. */
function PaddleButtons({ color, roomCode }: { color: string; roomCode: string }) {
  const [heldDir, setHeldDir] = useState<"up" | "down" | null>(null);

  const emitMove = useCallback((direction: "up" | "down" | "stop") => {
    getSocket().emit("pong_move", { roomCode, direction });
  }, [roomCode]);

  const handleUpStart = useCallback((e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    emitMove("up");
    setHeldDir("up");
  }, [emitMove]);

  const handleDownStart = useCallback((e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    emitMove("down");
    setHeldDir("down");
  }, [emitMove]);

  const handleStop = useCallback((e: React.PointerEvent) => {
    try { (e.target as HTMLElement).releasePointerCapture?.(e.pointerId); } catch {}
    emitMove("stop");
    setHeldDir(null);
  }, [emitMove]);

  useEffect(() => {
    const release = () => { emitMove("stop"); setHeldDir(null); };
    window.addEventListener("blur", release);
    return () => window.removeEventListener("blur", release);
  }, [emitMove]);
  // In the player's own colour, like the paddle on the TV.
  const look = (held: boolean) => ({
    background: `color-mix(in srgb, ${color} ${held ? 65 : 26}%, #0a0a14)`, borderColor: `color-mix(in srgb, ${color} ${held ? 100 : 45}%, transparent)`,
    boxShadow: `0 0 ${held ? 40 : 20}px color-mix(in srgb, ${color} ${held ? 60 : 20}%, transparent)`, transform: held ? "scale(.95)" : "none",
  });
  return (
    <div className="w-full flex flex-col items-center gap-4 landscape:w-auto landscape:flex-row landscape:gap-5">
      {([["up", "▲", handleUpStart], ["down", "▼", handleDownStart]] as const).map(([dir, arrow, start]) => (
        <button
          key={dir}
          onPointerDown={start}
          onPointerUp={handleStop}
          onPointerLeave={handleStop}
          onPointerCancel={handleStop}
          onContextMenu={(e) => e.preventDefault()}
          style={look(heldDir === dir)}
          className="w-[80vw] max-w-[340px] h-[27dvh] landscape:max-w-none landscape:w-[42vw] landscape:h-[52vh] shrink-0 rounded-3xl text-5xl font-black text-white border-2 transition-all duration-75"
        >
          {arrow}
        </button>
      ))}
    </div>
  );
}
