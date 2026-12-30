"use client";

import { useEffect, useEffectEvent, useRef, useState, type MouseEvent } from "react";
import { Speaker } from "@/components/volume";
import type { Board } from "@/lib/evening";
import type { Mode } from "@/lib/night";
import type { useJoinLink } from "@/lib/join-link";
import type { VolumeAction } from "@/lib/sound/level";
import type { GameInfo, SessionState } from "@/types/socket";
import { Backdrop } from "./backdrop";
import { onPlace, placeOf } from "./places";
import { turn as around } from "./shelf";
import { message, type Happening } from "./status";
import { HelpPanel, SoundPanel } from "./tv-panels";
import { TvMenu } from "./tv-menu";
import { countPlayers, Loudness, Message, Qr } from "./tv-parts";
import { TvBets, TvBuyIn, TvChoose, TvPayout, type NightView } from "./tv-night";
import { TvScores } from "./tv-scores";
import { TvStart } from "./tv-start";
import styles from "./tv.module.css";

/**
 * The console between games, on the shared screen: the start screen until somebody joins or presses a key, the menu, and
 * the scores of the evening, which come by themselves after a game that gave points. It stays mounted while a game runs
 * (`shown` is false then), so it knows what the evening was like before.
 * A Token Night has views of its own in between (tv-night.tsx), and before anything else it asks how the evening is played.
 * The menu stands on the place of the chosen game (places.ts); the start and the scores belong to no game and stay green.
 */
export function TvHome({ shown, keys, games, index, reason, holder, players, board, night, onMode, onSkip, roomCode, join, now, sound, turned, fps, choose, play, turn, toggleFps }: {
  shown: boolean; /** Off while another dialog has the keyboard. */ keys: boolean;
  games: GameInfo[]; index: number; /** Why the chosen game can't be played now. */ reason?: string; holder: string; players: number; board: Board;
  night: NightView | "choose" | null; onMode: (mode: Mode) => void; /** Go on without waiting. */ onSkip: () => void;
  roomCode: string; join: ReturnType<typeof useJoinLink>; now: Happening; sound: SessionState["sound"]; turned: boolean; fps: boolean;
  choose: (index: number) => void; play: () => void; turn: (action: VolumeAction) => void; toggleFps: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [awake, setAwake] = useState(false);
  const [scores, setScores] = useState(false);
  const [panel, setPanel] = useState<"" | "help" | "sound">("");
  // The button a panel was opened with from the keyboard: it gets the focus back.
  const [from, setFrom] = useState("");
  const [was, setWas] = useState({ shown, index, hidden: board.hidden, games: board.games });

  if (!awake && players > 0) setAwake(true);
  if (was.shown !== shown || was.index !== index || was.hidden !== board.hidden) {
    // While a game runs, `games` stays what it was before.
    setWas({ shown, index, hidden: board.hidden, games: was.shown && !shown ? board.games : was.games });
    if (was.shown !== shown) { setScores(shown && board.games > was.games); setPanel(""); }
    else if (was.hidden !== board.hidden) setScores(!board.hidden); // the main remote's "Show it on the TV"
    else setScores(false); // a swipe goes on to the next game
  }
  const phase = night && night !== "choose" ? night.phase : "";
  const view = night === "choose" ? "choose" : phase === "bets" || phase === "buyin" || phase === "reveal" ? "bets" : phase === "payout" ? "payout" : phase === "final" ? "final" : scores && !board.hidden ? "scores" : awake ? "menu" : "start";

  const buttons = () => [...root.current?.querySelectorAll<HTMLElement>(panel ? "[role=dialog] :is(button, a)" : "[data-stop]") ?? []];
  const toMenu = () => { setAwake(true); setScores(false); if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); };
  // The TV's own remote has arrows and Enter only: down goes to the buttons, up back to the games.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (panel && (e.key === "Escape" || e.key === "Backspace")) { e.preventDefault(); setPanel(""); return; }
    const arrow = e.key.startsWith("Arrow"), all = buttons(), at = all.indexOf(document.activeElement as HTMLElement), by = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
    if (arrow) e.preventDefault(); else if (e.key !== "Enter" || at >= 0) return; // Enter on a button presses it
    if (panel) { if (arrow) all[around(Math.max(at, 0), at < 0 ? 0 : by, all.length)]?.focus(); return; }
    if (view === "choose") { if (arrow) all[at < 0 ? 0 : around(at, by, all.length)]?.focus(); return; }
    if (view === "bets" || view === "payout" || view === "final") { if (!arrow && !e.repeat) onSkip(); return; }
    if (view === "scores") { if (!e.repeat) toMenu(); return; }
    if (at >= 0) { if (e.key === "ArrowUp") all[at].blur(); else if (e.key !== "ArrowDown") all[around(at, by, all.length)].focus(); return; }
    if (e.key === "ArrowDown") { all[0]?.focus(); return; }
    if (view === "start") { if (!e.repeat) toMenu(); return; }
    if (e.key === "Enter") { if (!e.repeat) play(); }
    else if (e.key === "ArrowUp") { if (!e.repeat) toggleFps(); }
    else choose(around(index, by, games.length));
  });
  useEffect(() => {
    if (!shown || !keys) return;
    const key = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [shown, keys]);
  useEffect(() => { if (!panel && from) root.current?.querySelector<HTMLElement>(`[data-stop=${from}]`)?.focus(); }, [panel, from]);
  if (!shown) return null;

  // A click leaves no focus behind, so ENTER keeps starting games.
  const press = (act: () => void) => (e: MouseEvent<HTMLElement>) => { if (e.detail) e.currentTarget.blur(); act(); };
  const open = (which: "help" | "sound") => (e: MouseEvent<HTMLElement>) => { setFrom(e.detail ? "" : which); if (which === "help") join.refresh(); press(() => setPanel(which))(e); };
  const help = <button className={styles.button} data-stop="help" key="help" onClick={open("help")}>Phone can&apos;t connect?</button>;
  const on = view === "menu" ? onPlace(placeOf(games[index].id)) : undefined;
  return <div className={styles.home} ref={root}>
    {view === "menu" && <Backdrop games={games} index={index} />}
    <div className={styles.view} style={on} inert={panel !== ""} onClick={e => { if ((view === "start" || view === "scores") && !(e.target as Element).closest("button")) toMenu(); }}>
      {view === "start" ? <TvStart link={join.link} roomCode={roomCode} /> : view === "choose" ? <TvChoose holder={holder} onMode={onMode} /> : view === "bets" ? (night as NightView).buying ? <TvBuyIn night={night as NightView} game={games[(night as NightView).index]} /> : <TvBets night={night as NightView} game={games[(night as NightView).index]} /> : view === "payout" ? <TvPayout night={night as NightView} />
        : view === "final" ? <TvScores board={board} final />
        : view === "scores" ? <TvScores board={board} />
        : <TvMenu games={games} index={index} holder={holder} reason={reason} onChoose={choose} onPlay={play} />}
      <div className={styles.foot}>
        {view === "start" ? help : (view === "menu" || view === "scores") && <>
          {!board.hidden && <button className={styles.button} data-stop="scores" key="scores" onClick={press(() => setScores(!scores))}>{scores ? "Games" : "Scores"}</button>}
          {view === "menu" && <button className={`${styles.button} ${styles.speaker}`} data-stop="sound" key="sound" aria-label="Sound" onClick={open("sound")}><Speaker off={sound.muted} /></button>}
        </>}
      </div>
      {(view === "menu" || view === "choose") && <div className={styles.join}><div><p><b>{roomCode}</b></p>{players > 0 && <p>{countPlayers(players)}</p>}{help}</div><Qr link={join.link} roomCode={roomCode} /></div>}
      {view === "bets" && <div className={styles.join}><Qr link={join.link} roomCode={roomCode} /></div>}
    </div>
    {panel === "help" && <HelpPanel join={join} roomCode={roomCode} onClose={() => setPanel("")} />}
    {panel === "sound" && <SoundPanel sound={sound} turn={turn} onClose={() => setPanel("")} />}
    <div className={styles.status} style={on} role="status">{turned && panel !== "sound" ? <Loudness sound={sound} /> : message(now).length ? <Message now={now} room={1740} /> : fps && "Frame rate: shown during games"}</div>
  </div>;
}
