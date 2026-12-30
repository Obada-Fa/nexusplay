"use client";

import { useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";
import { sound } from "@/lib/sound/console";
import { framePage, openFrame, parseFromTv, Results } from "@/lib/frame";
import { Table } from "@/lib/tower/table";
import type { Side } from "@/lib/evening";
import type { Player } from "@/types/socket";
import styles from "./tower.module.css";

/** How long the game's page may take before the TV says that something is wrong. It keeps trying. */
const SLOW_MS = 12_000;

/** Tower Tumble on the shared screen, in a frame. `epoch` counts restarts. The line-up is made here; the match is the game's own business. */
export function TowerHost({ port, players, away, paused, epoch, roomCode, zoom, aside, onRest, onFinish }: {
  port: number; players: React.RefObject<Map<string, Player>>; away: React.RefObject<Set<string>>; paused: boolean; epoch: number; roomCode: string; zoom: number; /** the join card is on the screen: the game keeps clear of it */ aside: boolean;
  onRest: (resting: boolean) => void; onFinish: (places: Side[]) => void;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null), send = useRef<(type: string, data?: object) => void>(() => {});
  const pausedRef = useRef(paused), started = useRef(epoch);
  const [src, setSrc] = useState("");
  const [trouble, setTrouble] = useState<"" | "slow" | "lost">("");
  const [next, setNext] = useState<string[]>([]);

  useEffect(() => {
    const { origin, url } = framePage(window.location, port, "/host"), socket = getSocket();
    const table = new Table(), results = new Results(), ready = { current: false };
    let seen = "", told = "", toldAt = 0;
    const lineUp = (type: "init" | "players", again = false) => frame.send(type, {
      code: roomCode, next: again, waiting: table.queue.map(p => p.name),
      players: table.seats.map(({ id, name, side, spot }) => ({ id, name, side, spot, here: !away.current.has(id) })),
    });
    const volume = () => { if (ready.current) frame.send("sound", { gain: sound.gain }); };
    const status = (id: string) => socket.emit("tower_status", { playerId: id, ...table.status(id) });
    // The room as it is now; the game and the phones hear about it only when something changed, and once in a while to be sure.
    const look = () => {
      const room = [...players.current.values()], key = JSON.stringify([room.map(p => [p.id, p.name]), [...away.current]]);
      if (key !== seen) { seen = key; table.sync(room, away.current); if (ready.current) lineUp("players"); }
      const line = JSON.stringify([table.phase, table.seats, table.queue]);
      if (line === told && performance.now() - toldAt < 2000) return;
      if (line !== told) setNext(table.queue.map(p => p.name));
      told = line; toldAt = performance.now();
      for (const p of room) status(p.id);
    };
    const frame = openFrame(() => frameRef.current?.contentWindow, origin, parseFromTv, msg => {
      if (msg.type === "ready") {
        ready.current = true; setTrouble("");
        look(); lineUp("init"); volume();
        if (pausedRef.current) frame.send("pause");
      } else if (msg.type === "state") {
        setTrouble(msg.online ? "" : "lost");
        if (!msg.over && table.phase !== (msg.resting ? "lobby" : "match")) { table.phase = msg.resting ? "lobby" : "match"; seen = ""; look(); }
        onRest(msg.resting);
      } else if (msg.type === "result") {
        const places = results.take(msg, table.seats.map(s => s.id));
        if (!places) return;
        const first = msg.ranking.filter(s => s.place === 1).flatMap(s => s.ids), draw = msg.ranking.every(s => s.place === 1);
        // The computer won: the winners are nobody, so everybody at the table lost.
        const side = table.seats.find(s => first.includes(s.id))?.side, lost = table.seats.find(s => !first.includes(s.id))?.side;
        table.finish(draw ? null : side ?? (lost === 0 ? 1 : 0));
        onFinish(places); look();
      } else if (msg.type === "again") {
        if (table.phase !== "results") return;
        table.next(); lineUp("players", true); look();
      } else socket.emit("tower_ticket", { playerId: msg.id, ticket: msg.ticket });
    });
    send.current = (type, data) => { if (ready.current) frame.send(type, data); };
    const ask = ({ playerId }: { playerId: string }) => {
      look(); status(playerId);
      if (ready.current && table.seats.some(s => s.id === playerId)) frame.send("ticket", { id: playerId });
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Enter" && !e.repeat && !pausedRef.current) { e.preventDefault(); send.current("start"); } };
    // The main remote's "Start now": only before a match. On the results, players tap for the next one.
    const begin = () => { if (table.phase === "lobby") send.current("start"); };
    socket.on("player_tower_ask", ask);
    socket.on("tower_start", begin);
    window.addEventListener("keydown", key);
    const quiet = sound.subscribe(volume), timer = setInterval(look, 250);
    const show = setTimeout(() => setSrc(url), 0);
    // A page that never loaded (the server wasn't there) is loaded again.
    const slow = setInterval(() => { if (!ready.current) { setTrouble("slow"); if (frameRef.current) frameRef.current.src = url; } }, SLOW_MS);
    look();
    return () => {
      frame.close(); quiet(); clearInterval(timer); clearInterval(slow); clearTimeout(show);
      socket.off("player_tower_ask", ask); socket.off("tower_start", begin); window.removeEventListener("keydown", key); send.current = () => {};
    };
  }, [port, players, away, roomCode, onRest, onFinish]);

  useEffect(() => { pausedRef.current = paused; send.current(paused ? "pause" : "resume"); }, [paused]);
  useEffect(() => { if (started.current !== epoch) { started.current = epoch; send.current("restart"); } }, [epoch]);

  // The card and the space around it. The game draws its two towers to both edges, so no corner is free.
  return <div className={styles.tv} style={aside ? { paddingRight: 208 * zoom } : undefined}>
    {src && <iframe ref={frameRef} src={src} title="Tower Tumble" allow="autoplay" tabIndex={-1} />}
    {next.length > 0 && !trouble && <div className={styles.next} style={{ zoom }}>Next in: <b>{next.join(", ")}</b></div>}
    {trouble && <div className={styles.note} style={{ zoom }} role="alert">
      <h2>{trouble === "slow" ? "Tower Tumble doesn't answer yet" : "Lost Tower Tumble. Reconnecting…"}</h2>
      <p>{trouble === "slow" ? "Trying again by itself." : "The match stands still and goes on as soon as it is back."} To play something else: Menu, then Return to lobby.</p>
    </div>}
  </div>;
}
