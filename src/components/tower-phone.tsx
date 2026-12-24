"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";
import { framePage, openFrame, parseFromPhone } from "@/lib/frame";
import { askTower } from "@/lib/tower/use-tower";
import type { Player, TowerStatus } from "@/types/socket";
import styles from "./tower.module.css";

/** Without a word from the frame for this long, the phone probably can't reach the game's port. */
const SLOW_MS = 9_000;

/** Full screen and sideways, with the console's bar still in the picture. Only Android can; elsewhere nothing happens. */
function goWide() {
  try {
    const turn = () => { (screen.orientation as unknown as { lock?: (to: string) => Promise<void> }).lock?.("landscape").catch(() => {}); };
    if (document.fullscreenElement) turn();
    else document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).then(turn).catch(() => {});
  } catch { /* not on this phone */ }
}

/** For the main remote's bar, whether or not its owner plays: the match starts without whoever hasn't tapped READY. */
export function TowerStart({ disabled, onStart }: { disabled: boolean; onStart: () => void }) {
  // The rules card had its own "Start now" a moment ago: a double tap may not skip the lobby too.
  const [armed, setArmed] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setArmed(true), 700); return () => clearTimeout(timer); }, []);
  return <button className={styles.start} disabled={disabled || !armed} onClick={onStart}>Start now</button>;
}

/** Tower Tumble on a phone: the game's own page for whoever plays, a place in the line for the others. */
export function TowerPhone({ player, roomCode, onLobby }: { player: Player; roomCode: string; onLobby: (lobby: boolean) => void }) {
  const [status, setStatus] = useState<TowerStatus | null>(null);
  useEffect(() => {
    const socket = getSocket(), ask = () => { socket.emit("tower_ask", { roomCode }); };
    socket.on("tower_status", setStatus);
    ask();
    return () => {
      socket.off("tower_status", setStatus);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [roomCode]);
  const lobby = status?.phase === "lobby";
  useEffect(() => { onLobby(lobby); return () => onLobby(false); }, [lobby, onLobby]);
  if (!status) return <div className={styles.wait}><h2>Tower Tumble</h2><p>Loading…</p></div>;
  if (status.seated) return <Frame roomCode={roomCode} after={status.after} />;
  return <div className={styles.wait}>
    <h2>{player.name}, you play {status.soon ? status.phase === "lobby" ? "next" : "in the next match" : "in 2 matches"}</h2>
    <p>{status.playing && <><b>{status.playing}</b>. </>}The winners stay, the others make room for whoever is waiting. You are number {status.queue || 1} in line, and if somebody leaves, the first in line takes their place at once.</p>
  </div>;
}

function Frame({ roomCode, after }: { roomCode: string; after: TowerStatus["after"] }) {
  const frameRef = useRef<HTMLIFrameElement>(null), send = useRef<(type: string, data?: object) => void>(() => {}), afterRef = useRef(after);
  const [page, setPage] = useState<{ origin: string; url: string; port: number } | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "blocked">("loading");
  const [round, setRound] = useState(0);
  useEffect(() => {
    let stale = false;
    void askTower().then(({ port }) => { if (!stale) setPage({ ...framePage(window.location, port, "/"), port }); });
    return () => { stale = true; };
  }, [round]);
  useEffect(() => {
    if (!page) return;
    const socket = getSocket();
    const slow = setTimeout(() => setState(s => s === "loading" ? "blocked" : s), SLOW_MS);
    const frame = openFrame(() => frameRef.current?.contentWindow, page.origin, parseFromPhone, msg => {
      if (msg.type === "wide") { goWide(); return; }
      setState("ok");
      frame.send("after", { then: afterRef.current });
      socket.emit("tower_ask", { roomCode });
    });
    const ticket = ({ ticket }: { ticket: string }) => frame.send("ticket", { ticket });
    send.current = frame.send;
    socket.on("tower_ticket", ticket);
    return () => { clearTimeout(slow); frame.close(); socket.off("tower_ticket", ticket); send.current = () => {}; };
  }, [page, roomCode]);
  useEffect(() => { afterRef.current = after; send.current("after", { then: after }); }, [after]);
  const retry = useCallback(() => { setPage(null); setState("loading"); setRound(n => n + 1); }, []);
  return <div className={styles.phone}>
    {page && <iframe key={round} ref={frameRef} src={page.url} title="Tower Tumble" />}
    {state !== "ok" && <div className={styles.note}>
      {state === "loading" ? <h2>Loading Tower Tumble…</h2> : <>
        <h2>This phone can&apos;t open Tower Tumble</h2>
        <p>The other games work. For this one, the firewall of the TV&apos;s computer must also allow port {page?.port ?? 8090}.</p>
        <button onClick={retry}>Try again</button>
      </>}
    </div>}
  </div>;
}
