"use client";

import { useEffect, useRef, useState } from "react";
import { getSocket, getSocketServerUrl } from "@/lib/socket";
import { takeSongs } from "@/lib/songs/tv";
import { ordinal } from "@/lib/format";
import { draw } from "@/lib/rhythm/render";
import type { Side } from "@/lib/evening";
import { SETUP, Show, type Item, type Snapshot } from "@/lib/rhythm/show";
import { LEVELS } from "@/lib/rhythm/types";
import { sound } from "@/lib/sound/console";
import type { Player, RhythmAction, RhythmKey, SessionState } from "@/types/socket";
import styles from "./rhythm-host.module.css";

const KEYS: Record<string, RhythmKey> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "ok", " ": "ok" };

/** ArrowJam on the shared screen. Runs from choosing the game until the menu; `epoch` counts restarts, which lead back to the song list. */
export function RhythmHost({ players, away, session, epoch, roomCode, zoom, onRest, onFinish }: { onFinish: (places: Side[]) => void; onRest: (resting: boolean) => void; players: React.RefObject<Map<string, Player>>; away: React.RefObject<Set<string>>; session: SessionState | null; epoch: number; roomCode: string; zoom: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null), showRef = useRef<Show | null>(null), pickRef = useRef<HTMLInputElement>(null), leadRef = useRef<string | null>(null), sessionPaused = useRef(false);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [dropping, setDropping] = useState(false);
  const [coming, setComing] = useState("");
  const paused = Boolean(session?.paused), lead = session?.controllerId ?? null;

  useEffect(() => {
    const show = new Show(), socket = getSocket(), soon = new Set<string>();
    showRef.current = show;
    let dirty = true, raf = 0, sentAt = 0, pinged = 0;
    show.onChange = () => { dirty = true; };
    show.onPick = () => pickRef.current?.click();
    show.onFinish = onFinish;
    for (const p of players.current.values()) show.addPlayer(p);
    for (const id of away.current) show.setAway(id, true);
    show.setPaused(sessionPaused.current);
    void show.deck.unlock();
    const volume = () => show.deck.setVolume(sound.gain);
    volume(); const quiet = sound.subscribe(volume);
    // Menu clicks, never over a song or the set-up beat.
    const click = (key: RhythmKey) => { if (!show.deck.playing) sound.play(key === "ok" ? "pick" : "move"); };

    const joined = ({ player }: { player: Player }) => show.addPlayer(player), left = ({ playerId }: { playerId: string }) => show.removePlayer(playerId);
    const gone = ({ playerId }: { playerId: string }) => show.setAway(playerId, true), back = ({ playerId }: { playerId: string }) => show.setAway(playerId, false);
    const swipe = ({ playerId, dir, t }: { playerId: string; dir: "left" | "down" | "up" | "right"; t: number }) => { show.swipe(playerId, dir, t); soon.add(playerId); };
    const action = ({ playerId, action: a }: { playerId: string; action: RhythmAction }) => { if (a.kind === "key" && playerId === leadRef.current) click(a.key); show.action(playerId, a, playerId === leadRef.current); dirty = true; sentAt = 0; };
    socket.on("player_joined", joined); socket.on("player_left", left); socket.on("player_away", gone); socket.on("player_back", back);
    socket.on("player_rhythm_swipe", swipe); socket.on("player_rhythm_action", action);

    const ping = () => { const sent = performance.now(); socket.volatile.emit("rhythm_ping", {}, server => show.sync.add(sent, server, performance.now())); };
    const tell = (id: string) => socket.emit("rhythm_status", show.status(id, id === leadRef.current));
    const songs = takeSongs(socket, show, getSocketServerUrl(), setComing);
    const canvas = canvasRef.current!;
    const resize = () => { const dpr = Math.min(window.devicePixelRatio || 1, 2, 2560 / Math.max(1, canvas.offsetWidth)); canvas.width = canvas.offsetWidth * dpr; canvas.height = canvas.offsetHeight * dpr; };
    resize();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      show.frame(); draw(canvas, show.view()); songs.tick();
      if (now - pinged > (show.sync.ready ? 1000 : 150)) { pinged = now; ping(); }
      if (now - sentAt > 100) { sentAt = now; for (const id of show.ids) tell(id); if (show.screen === "setup") dirty = true; }
      else for (const id of soon) tell(id);
      soon.clear();
      if (dirty) { dirty = false; setSnap(show.snapshot()); }
    };
    raf = requestAnimationFrame(frame);

    const onKey = (e: KeyboardEvent) => { const key = KEYS[e.key]; if (sessionPaused.current || !key || (e.repeat && key === "ok")) return; e.preventDefault(); click(key); show.key(key, true); };
    const wake = () => void show.wake(), visible = () => show.setHidden(document.hidden);
    window.addEventListener("keydown", onKey); window.addEventListener("keydown", wake); window.addEventListener("pointerdown", wake); window.addEventListener("resize", resize); document.addEventListener("visibilitychange", visible);
    return () => {
      cancelAnimationFrame(raf); songs.stop(); quiet(); show.close(); showRef.current = null;
      socket.off("player_joined", joined); socket.off("player_left", left); socket.off("player_away", gone); socket.off("player_back", back);
      socket.off("player_rhythm_swipe", swipe); socket.off("player_rhythm_action", action);
      window.removeEventListener("keydown", onKey); window.removeEventListener("keydown", wake); window.removeEventListener("pointerdown", wake); window.removeEventListener("resize", resize); document.removeEventListener("visibilitychange", visible);
    };
  }, [players, away, onFinish]);
  useEffect(() => { leadRef.current = lead; }, [lead]);
  useEffect(() => { sessionPaused.current = paused; showRef.current?.setPaused(paused); }, [paused]);
  const firstEpoch = useRef(epoch);
  useEffect(() => { if (epoch !== firstEpoch.current) { firstEpoch.current = epoch; showRef.current?.toSongs(); } }, [epoch]);

  const list = (items: Item[], col: number, className = "") => <ul className={`${styles.list} ${className}`}>
    {items.map((it, i) => {
      const on = snap!.col === col && snap!.row === i;
      return <li key={it.id} ref={on ? el => { el?.scrollIntoView({ block: "nearest" }); } : undefined}>
        <button className={on ? styles.on : ""} aria-disabled={it.off} onPointerEnter={e => { if (e.pointerType === "mouse" && (e.movementX || e.movementY)) showRef.current?.point(col, i); }}
          onClick={e => { e.currentTarget.blur(); showRef.current?.point(col, i); if (!it.off) showRef.current?.key("ok", true); }}><b>{it.label}</b><span>{it.hint}</span></button>
      </li>;
    })}
  </ul>;
  const resting = snap?.screen === "songs" || snap?.screen === "results";
  useEffect(() => { onRest(resting); }, [resting, onRest]);
  const ended = snap?.screen === "results";
  useEffect(() => { if (ended) sound.play("win"); }, [ended]);
  const s = snap, first = s?.rows.filter(r => r.place === 1) ?? [];
  return <div className="absolute inset-0 p-4"
    onDragOver={e => { e.preventDefault(); setDropping(true); }} onDragLeave={() => setDropping(false)}
    onDrop={e => { e.preventDefault(); setDropping(false); showRef.current?.addFiles([...e.dataTransfer.files]); }}>
    <canvas ref={canvasRef} id="game-arena" className="w-full h-full rounded-2xl" style={{ background: "#0b0e1f" }} />
    <input ref={pickRef} type="file" multiple hidden accept="audio/*,.mp3,.m4a,.ogg,.opus,.flac,.wav,.aac" onChange={e => { showRef.current?.addFiles([...e.target.files ?? []]); e.target.value = ""; }} />
    {s && <div className={styles.over} style={{ zoom }}>
      {s.screen === "songs" && <div className={styles.page}>
        <header><h1>Arrow<span>Jam</span></h1><p>Swipe the arrows on your phone, in time with the music.</p><div className={styles.room}>Join <strong>{roomCode}</strong></div></header>
        <div className={styles.columns}>
          <section><h2>Songs</h2>
            {s.mine.count > 0 && <p className={styles.mine}><b>Your music: {s.mine.count} {s.mine.count > 1 ? "songs" : "song"}, {s.mine.space} in this browser</b>{s.mine.loose > 0 ? <em>{s.mine.loose === s.mine.count ? "Gone" : `${s.mine.loose} of them will be gone`} when this page closes. {s.mine.why}</em> : !s.mine.promised && <span>Keep your own copies: a private window or a full disk can clear these</span>}</p>}
            {list(s.items, 0)}</section>
          <aside>{list(s.side, 1, styles.tight)}
            <h2>{s.people ? "Playing next" : "Nobody here yet"}</h2>
            {s.people ? <p className={styles.names}>{s.seats.map(p => <span key={p.id}><i style={{ background: p.color }} />{p.name}</span>)}</p> : <p>Scan the code in the menu, or go to this address with room {roomCode}.</p>}
            {s.line.length > 0 && <><h2>In line</h2><p className={styles.names}>{s.line.map(p => <span key={p.id}><i style={{ background: p.color }} />{p.name}</span>)}</p></>}
          </aside>
        </div>
        <footer>Main remote or ↑ ↓ choose · ← → more · OK plays. Everybody picks a level on their own phone.</footer>
      </div>}

      {s.screen === "remove" && s.removing && <div className={styles.center} role="alertdialog" aria-label="Remove songs"><h2>{s.removing.count > 1 ? `Remove all ${s.removing.count} of your songs?` : `Remove “${s.removing.title}”?`}</h2>
        <p>{s.removing.count > 1 ? "They are" : "It is"} deleted from this TV&apos;s browser. To play {s.removing.count > 1 ? "them" : "it"} again, add the {s.removing.count > 1 ? "files" : "file"} again.</p>{list(s.items, 0, styles.row)}</div>}

      {s.screen === "loading" && <div className={styles.center}><h2>{s.song}</h2><p>{s.part < 1 ? `Making the arrows… ${Math.round(s.part * 100)}%` : "Getting ready…"}</p><div className={styles.bar}><i style={{ width: `${Math.max(4, s.part * 100)}%` }} /></div></div>}

      {s.screen === "setup" && s.setup.stage === "intro" && <div className={styles.center}><h2>Set up this TV</h2>
        <p>Many TVs play sound and picture a little late. A beat will play. Listen to four beats, then everybody <b>swipes up on every beat</b>, eight times.</p>{list(s.items, 0, styles.row)}</div>}
      {s.screen === "setup" && s.setup.stage === "run" && <div className={styles.side}><h2>{s.setup.beat < SETUP.listen ? "Listen…" : "Swipe up on every beat!"}</h2>
        <p className={styles.names}>{s.setup.swiped.map((p, i) => <span key={i}><i style={{ background: p.color }} />{p.name} <b>{p.count}</b></span>)}</p></div>}
      {s.screen === "setup" && s.setup.stage === "done" && <div className={styles.side}><h2>{s.setup.ok ? "This TV is set" : "Not enough steady swipes"}</h2>
        <p>{s.setup.ok ? `It is ${s.setup.tv} ms late, and the game now takes that into account. This TV remembers it.` : `Nothing changed: ${s.setup.tv} ms. Try again, or play with this.`}</p>
        <p>Arrows on screen: {s.setup.picture ? `${Math.abs(s.setup.picture)} ms ${s.setup.picture < 0 ? "earlier" : "later"}` : "as they are"}</p>{list(s.items, 0)}</div>}

      {s.screen === "fix" && <div className={styles.side}><h2>{s.song}</h2><p>{s.fix.taps ? `Keep tapping: ${s.fix.taps}` : `${s.fix.bpm} beats a minute${s.fix.shift ? ` · arrows ${Math.abs(s.fix.shift)} ms ${s.fix.shift < 0 ? "earlier" : "later"}` : ""}`}</p>{list(s.items, 0)}</div>}

      {s.screen === "results" && <div className={styles.page}>
        <header><h1>{first.length && s.rows.length > 1 ? `${first.map(r => r.name).join(" & ")} ${first.length > 1 ? "win" : "wins"}!` : s.rows[0]?.record ? "New best!" : "Well done!"}</h1><p>{s.song}</p><div className={styles.room}>Join <strong>{roomCode}</strong></div></header>
        <div className={styles.columns}>
          <section><ol className={styles.results}>{s.rows.map(r => <li key={r.id} style={{ borderColor: r.color }}>
            <em>{ordinal(r.place)}</em><div><b style={{ color: r.color }}>{r.name}</b><span>{LEVELS[r.level]} · {Math.round(r.accuracy * 100)}% · {r.best} in a row{r.record && s.rows.length > 1 ? " · best score yet" : ""}</span></div><strong>{r.score.toLocaleString("en-US")}</strong>
            {s.line.length > 0 && <small>{r.next === "line" ? "Next: waits" : r.next === "gone" ? "Left" : "Next: stays"}</small>}</li>)}</ol>
            {s.line.length > 0 && <p className={styles.swap}>Next song: <b>{s.seats.map(p => p.name).join(", ")}</b></p>}</section>
          <aside>{list(s.items, 0)}</aside>
        </div></div>}

      {s.needSound && <div className={styles.sound} role="alert"><b>Sound is off</b><span>Press OK on the TV&apos;s own remote, or click here once.</span></div>}
      {s.note ? <div className={styles.note} role="status">{s.note}</div>
        : coming && (s.screen === "songs" || s.screen === "results" || s.screen === "remove") && <div className={styles.note} role="status">{coming}</div>}
      {dropping && <div className={styles.sound}><b>Drop your music here</b></div>}
    </div>}
  </div>;
}
