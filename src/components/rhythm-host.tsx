"use client";

import { useEffect, useRef, useState } from "react";
import { Dock } from "@/look/dock";
import { GameSymbol } from "@/look/game-symbol";
import { fitText, LEAST } from "@/look/fit";
import { u } from "@/look/tv-parts";
import { useTextWidth } from "@/look/use-text-width";
import { aboutSong, keeping, mostPerName, tabTitle } from "@/lib/rhythm/words";
import { getSocket, getSocketServerUrl } from "@/lib/socket";
import { GROUNDS } from "@/look/grounds";
import { takeSongs } from "@/lib/songs/tv";
import { ordinal } from "@/lib/format";
import { ARROW_PATH, draw } from "@/lib/rhythm/render";
import type { Side } from "@/lib/evening";
import { SETUP, Show, type Item, type Snapshot } from "@/lib/rhythm/show";
import { LEVELS } from "@/lib/rhythm/types";
import { sound } from "@/lib/sound/console";
import type { Player, RhythmAction, RhythmKey, SessionState } from "@/types/socket";
import styles from "./rhythm-host.module.css";

const KEYS: Record<string, RhythmKey> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "ok", " ": "ok" };

/** ArrowJam on the shared screen. Runs from choosing the game until the menu; `epoch` counts restarts, which lead back to the song list. */
export function RhythmHost({ players, away, session, epoch, onRest, onFinish }: { onFinish: (places: Side[]) => void; onRest: (resting: boolean) => void; players: React.RefObject<Map<string, Player>>; away: React.RefObject<Set<string>>; session: SessionState | null; epoch: number }) {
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
    if (process.env.NODE_ENV !== "production") Object.assign(window, { rhythmShow: show });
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

  const resting = snap?.screen === "songs" || snap?.screen === "results";
  useEffect(() => { onRest(resting); }, [resting, onRest]);
  const ended = snap?.screen === "results";
  useEffect(() => { if (ended) sound.play("win"); }, [ended]);
  const wheel = useRef(0);
  const s = snap, show = () => showRef.current;
  const menu = (items: Item[], col = 0) => <Menu items={items} row={s!.col === col ? s!.row : -1} onPoint={i => show()?.point(col, i)} onPress={() => show()?.key("ok", true)} />;
  const note = s ? s.note || (coming && (s.screen === "songs" || s.screen === "results" || s.screen === "remove") ? coming : "") : "";
  return <div className="absolute inset-0"
    onDragOver={e => { e.preventDefault(); setDropping(true); }} onDragLeave={() => setDropping(false)}
    onDrop={e => { e.preventDefault(); setDropping(false); show()?.addFiles([...e.dataTransfer.files]); }}>
    <canvas ref={canvasRef} id="game-arena" className="w-full h-full" style={{ background: GROUNDS.rhythm }} />
    <input ref={pickRef} type="file" multiple hidden accept="audio/*,.mp3,.m4a,.ogg,.opus,.flac,.wav,.aac" onChange={e => { show()?.addFiles([...e.target.files ?? []]); e.target.value = ""; }} />
    {s && s.screen !== "play" && <div className={styles.view}>
      {(s.screen === "songs" || s.screen === "loading") && <div className={styles.all}
        onWheel={e => { if (s.screen === "songs" && !s.col && e.timeStamp - wheel.current > 90 && Math.abs(e.deltaY) > 3) { wheel.current = e.timeStamp; show()?.key(e.deltaY > 0 ? "down" : "up", true); } }}>
        <Songs s={s} onPoint={(col, row) => show()?.point(col, row)} onPlay={() => show()?.key("ok", true)} />
        {s.screen === "songs" && s.col === 1 && <div className={styles.drawer}>{menu(s.side, 1)}</div>}
      </div>}

      {s.screen === "remove" && s.removing && <div className={styles.panel} role="alertdialog" aria-label="Remove songs">
        <h2>{s.removing.count > 1 ? `Remove all ${s.removing.count} of your songs?` : `Remove “${s.removing.title}”?`}</h2>
        <p>{s.removing.count > 1 ? "They are" : "It is"} deleted from this TV&apos;s browser. To play {s.removing.count > 1 ? "them" : "it"} again, add the {s.removing.count > 1 ? "files" : "file"} again.</p>
        {menu(s.items)}</div>}

      {s.screen === "setup" && s.setup.stage === "intro" && <>
        <div className={styles.dock} style={{ top: u(100) }}><Dock x={980} r={190} tab={270} text={110} label="Set up this TV"><svg viewBox="-60 -58 120 116" width="62%" aria-hidden><path d={ARROW_PATH} fill="var(--np-paper)" /></svg></Dock></div>
        <div className={styles.words} style={{ top: u(560), width: u(980) }}><p>Many TVs play sound and picture a little late.</p><p>Listen to four beats. Then everybody swipes up on every beat, eight times.</p></div>
        <div className={styles.right} style={{ top: u(560) }}>{menu(s.items)}</div></>}
      {s.screen === "setup" && s.setup.stage === "run" && <div className={styles.left}><h2>{s.setup.beat < SETUP.listen ? "Listen…" : "Swipe up on every beat!"}</h2>
        <ul className={styles.counts}>{s.setup.swiped.map((p, i) => <li key={i}><i style={{ background: p.color }} /><span>{p.name}</span><b>{p.count}</b></li>)}</ul></div>}
      {s.screen === "setup" && s.setup.stage === "done" && <>
        <div className={styles.left}><h2>{s.setup.ok ? "This TV is set" : "Not enough steady swipes"}</h2>
          <p>{s.setup.ok ? `It is ${s.setup.tv} ms late. The game takes that into account from now on.` : `Nothing changed: ${s.setup.tv} ms. Try again, or play with this.`}</p>
          <p>{s.setup.picture ? `Arrows on screen: ${Math.abs(s.setup.picture)} ms ${s.setup.picture < 0 ? "earlier" : "later"}` : ""}</p></div>
        <div className={styles.right}>{menu(s.items)}</div></>}

      {s.screen === "fix" && <>
        <div className={styles.left}><h2 className={styles.clamp} dir="auto">{s.song}</h2><p>{s.fix.taps ? `Keep tapping: ${s.fix.taps}` : "Do the arrows match the music?"}</p>
          {!s.fix.taps && <p>{s.fix.bpm} beats a minute{s.fix.shift ? `, arrows ${Math.abs(s.fix.shift)} ms ${s.fix.shift < 0 ? "earlier" : "later"}` : ""}</p>}</div>
        <div className={styles.right}>{menu(s.items)}</div></>}

      {s.screen === "results" && <Results s={s}><div className={styles.right}>{menu(s.items)}</div></Results>}

      {s.needSound && <div className={styles.panel} role="alert"><h2>Sound is off</h2><p>Press OK on the TV&apos;s own remote, or click here once.</p></div>}
    </div>}
    {s && <div className={styles.view} data-over>
      {s.screen === "play" && s.needSound && <div className={styles.panel} role="alert"><h2>Sound is off</h2><p>Press OK on the TV&apos;s own remote, or click here once.</p></div>}
      {note && <div className={styles.note} role="status">{note}</div>}
      {dropping && <div className={styles.panel}><h2>Drop your music here</h2></div>}
    </div>}
  </div>;
}

/** A few lines to choose from. What the chosen one does stands below all of them, so nothing moves under a mouse. */
function Menu({ items, row, onPoint, onPress }: { items: Item[]; row: number; onPoint: (row: number) => void; onPress: () => void }) {
  return <div className={styles.menu}>
    <ul>{items.map((it, i) => <li key={it.id}><button data-on={row === i} aria-current={row === i || undefined}
      onPointerEnter={e => { if (e.pointerType === "mouse" && (e.movementX || e.movementY)) onPoint(i); }}
      onClick={e => { e.currentTarget.blur(); onPoint(i); onPress(); }}>{it.label}</button></li>)}</ul>
    <p>{items[row]?.hint}</p>
  </div>;
}

/** The record lies here, for the list and while a song gets ready. */
const DISC = { x: 1040, y: 440, r: 220, tab: 260, text: 110, room: 680 }, ROWS = [-2, -1, 1, 2], AT: Record<number, number> = { [-2]: 155, [-1]: 245, 1: 635, 2: 725 };
/** The list turns through the tab; the chosen song is the record. */
function Songs({ s, onPoint, onPlay }: { s: Snapshot; onPoint: (col: number, row: number) => void; onPlay: () => void }) {
  const width = useTextWidth(), loading = s.screen === "loading", open = s.col === 1, at = open ? s.songRow : s.row, song = loading ? undefined : s.items[at];
  const { time, lines } = aboutSong(loading ? s.part < 1 ? "Making the arrows…" : "Getting ready…" : song?.hint ?? "");
  return <>
    {!loading && <ul aria-label="Songs">{ROWS.map(by => s.items[at + by] && <li key={s.items[at + by].id} className={styles.song} style={{ top: u(AT[by]) }}>
      <button dir="auto" data-off={s.items[at + by].off} onClick={e => { e.currentTarget.blur(); onPoint(0, at + by); }}>{s.items[at + by].label}</button></li>)}</ul>}
    <button className={styles.chosen} style={{ top: u(DISC.y - DISC.r - 10) }} disabled={loading} aria-disabled={song?.off} onClick={e => { e.currentTarget.blur(); if (open) onPoint(0, at); else if (!song?.off) onPlay(); }}>
      <Dock x={DISC.x} r={DISC.r} tab={DISC.tab} text={DISC.text} tone={song?.off ? "off" : "hot"} label={tabTitle(s.song, DISC.room, DISC.tab - 40, DISC.text, width)}>
        <svg viewBox="-110 -110 220 220" width="100%" className={styles.record} aria-hidden><circle r="110" />{[97, 83, 69].map(r => <circle key={r} r={r} data-groove />)}<circle r="54" data-label data-off={song?.off} /></svg>
        <span className={styles.symbol}><GameSymbol id="rhythm" /></span>
      </Dock>
    </button>
    {!open && <div className={styles.about}>
      {loading && s.part < 1 ? <b>{Math.round(s.part * 100)}%</b> : time && <b>{time}</b>}
      {lines.map(line => <p key={line}>{line}</p>)}
      {!loading && s.items.length > 5 && <p>Song {at + 1} of {s.items.length}</p>}
    </div>}
    {!loading && !open && <button className={styles.more} onPointerEnter={e => { if (e.pointerType === "mouse") onPoint(1, 0); }} onClick={e => { e.currentTarget.blur(); onPoint(1, 0); }}>
      Add music<svg viewBox="-60 -58 120 116" aria-hidden><path d={ARROW_PATH} transform="rotate(90)" /></svg></button>}
    {!loading && <div className={styles.people}>
      {open && s.mine.count > 0 ? <p>{keeping(s.mine)}</p> : <>
        {s.people ? <Names list={s.seats} /> : <p>Nobody here yet. Scan the code to join.</p>}
        {s.line.length > 0 && <Names list={s.line} first="Then" />}
        {s.mine.loose > 0 && <p>{keeping(s.mine, true)}</p>}</>}
    </div>}
  </>;
}

/** People beside each other on one line, each with their colour. */
function Names({ list, first = "" }: { list: { id: string; name: string; color: string }[]; first?: string }) {
  const width = useTextWidth(), most = mostPerName(list.map(p => width(p.name) * LEAST + 2), 1490 - 92 * list.length - (first ? width(first) * LEAST + 40 : 0));
  return <p className={styles.names}>{first}{list.map(p => <span key={p.id}><i style={{ background: p.color }} /><b style={{ maxWidth: Number.isFinite(most) ? u(most) : undefined }}>{p.name}</b></span>)}</p>;
}

/** The same colours as while playing, the first on top. */
function Results({ s, children }: { s: Snapshot; children: React.ReactNode }) {
  const width = useTextWidth(), first = s.rows.filter(r => r.place === 1), names = first.map(r => r.name);
  const title = names.length && s.rows.length > 1 ? `${names.join(" & ")} ${names.length > 1 ? "win" : "wins"}!` : s.rows[0]?.record ? "New best!" : "Well done!";
  const fit = fitText(title, 1700, 120, 96, width);
  return <>
    <h2 className={styles.title} style={{ fontSize: u(Math.max(LEAST, fit.size)) }}>{fit.lines[0]}{fit.lines[1] && <><br />{fit.lines[1]}</>}</h2>
    <p className={styles.played} dir="auto">{s.song}</p>
    <ol className={styles.lanes}>{s.rows.map(r => <li key={r.id} style={{ background: r.color }}>
      <em>{ordinal(r.place)}</em><b>{r.name}</b><strong>{r.score.toLocaleString("en-US")}</strong>
      <p>{[LEVELS[r.level], `${Math.round(r.accuracy * 100)}%`, `${r.best} in a row`, r.next === "gone" ? "left" : r.record && s.rows.length > 1 ? "best score yet" : ""].filter(Boolean).join(", ")}</p></li>)}</ol>
    {s.line.length > 0 && <div className={styles.next}><Names list={s.seats} first="Next" /></div>}
    {children}
  </>;
}
