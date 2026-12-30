"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getSocket, destroySocket } from "@/lib/socket";
import type { Player, SlitherStatus, PolarStatus, PongStatus, DashStatus, WormsStatus, RhythmStatus } from "@/types/socket";
import { KartPhone } from "@/components/kart/kart-phone";
import { BlocksPhone } from "@/components/blocks/blocks-phone";
import { DotsPhone } from "@/components/dots/dots-phone";
import { GhostPhone } from "@/components/ghost/ghost-phone";
import { WormsPhone } from "@/components/worms-phone";
import { GAMES } from "@/lib/games";
import { DashController } from "@/components/dash-phone";
import { RhythmController } from "@/components/rhythm-phone";
import { LookButton, PaddleController } from "@/components/pong-phone";
import { PolarPhone } from "@/components/polar-phone";
import { SlitherPhone } from "@/components/slither-phone";
import { TowerPhone, TowerStart } from "@/components/tower-phone";
import { RoulettePhone } from "@/components/roulette-phone";
import { ROULETTE_NAME } from "@/lib/roulette/constants";
import { seatKeys, savedName, saveName, savedRoom, saveRoom } from "@/lib/seat";
import { NoServer, useUnreachable } from "@/components/no-server";
import { PhoneAway } from "@/look/phone-away";
import { PhoneBar } from "@/look/phone-bar";
import { PhoneInvite } from "@/look/phone-invite";
import { PhoneJoin } from "@/look/phone-join";
import { PhoneMenu } from "@/look/phone-menu";
import { PhoneBet, PhoneBuyIn, PhoneChoose, PhoneFinal, PhoneWon } from "@/look/phone-night";
import { PhonePause } from "@/look/phone-pause";
import { PhoneRules } from "@/look/phone-rules";
import look from "@/look/phone.module.css";
import type { VolumeAction } from "@/lib/sound/level";
import type { SessionState, RemoteCommand, JoinRequest, NightStatus } from "@/types/socket";
import { Suspense } from "react";

// ─── Controller Router ──────────────────────────────────────────────────────
function Controller({ player, roomCode, initialGame, galleryIndex, lead, interrupted }: { interrupted: string; player: Player; roomCode: string; initialGame: string; galleryIndex: number; lead: string | null }) {
  const [dead, setDead] = useState(false);
  const [gameActive, setGameActive] = useState(Boolean(initialGame));
  const [gameName, setGameName] = useState(initialGame);
  const [snakeStatus, setSnakeStatus] = useState<SlitherStatus | null>(null);
  const [pongStatus, setPongStatus] = useState<PongStatus | null>(null);
  const [dashStatus, setDashStatus] = useState<DashStatus | null>(null);
  const [rhythmStatus, setRhythmStatus] = useState<RhythmStatus | null>(null);
  const [polarStatus, setPolarStatus] = useState<PolarStatus | null>(null);
  const [wormsStatus, setWormsStatus] = useState<WormsStatus | null>(null);

  useEffect(() => {
    const socket = getSocket();

    const onGameStarted = ({ gameName: gn }: { gameName: string }) => {
      setGameActive(true);
      setDead(false);
      setGameName(gn);

    };

    const onDied = () => {
      setDead(true);
    };

    const onGameEnded = () => {
      setGameActive(false);
      setDead(false);

    };

    const onSnakeStatus = (data: SlitherStatus) => {
      setSnakeStatus(data); setDead(data.dead);
    };
    socket.on("slither_status", onSnakeStatus);
    socket.on("polar_status", setPolarStatus);
    socket.on("pong_status", setPongStatus);
    socket.on("dash_status", setDashStatus);
    socket.on("rhythm_status", setRhythmStatus);
    socket.on("worms_status", setWormsStatus);
    socket.on("game_started", onGameStarted);
    socket.on("player_died", onDied);

    socket.on("game_ended", onGameEnded);

    return () => {
      socket.off("slither_status", onSnakeStatus);
      socket.off("polar_status", setPolarStatus);
      socket.off("pong_status", setPongStatus);
      socket.off("dash_status", setDashStatus);
      socket.off("rhythm_status", setRhythmStatus);
      socket.off("worms_status", setWormsStatus);
      socket.off("game_started", onGameStarted);
      socket.off("player_died", onDied);

      socket.off("game_ended", onGameEnded);
    };
  }, []);

  // ── Gallery remote ────────────────────────────────────────────────────
  if (!gameActive) {
    return <PhoneMenu player={player} roomCode={roomCode} index={galleryIndex} holder={lead} interrupted={interrupted} />;
  }

  // ── Pong ──────────────────────────────────────────────────────────────
  if (gameName === "PongArena") {
    return <PaddleController player={player} roomCode={roomCode} status={pongStatus} />;
  }

  // ── ArrowJam ──────────────────────────────────────────────────────────
  if (gameName === "ArrowJam") return <RhythmController player={player} roomCode={roomCode} status={rhythmStatus} lead={lead} />;

  // ── DashZone ──────────────────────────────────────────────────────────
  if (gameName === "DashZone") return <DashController player={player} roomCode={roomCode} status={dashStatus} />;

  // ── PolarBash ─────────────────────────────────────────────────────────
  if (gameName === "PolarBash") {
    return <PolarPhone player={player} roomCode={roomCode} status={polarStatus} main={!lead} />;
  }

  if (gameName === "WormBlitz") {
    return <WormsPhone player={player} roomCode={roomCode} status={wormsStatus} main={!lead} />;
  }

  if (gameName === "Snake") {
    return <BlocksPhone player={player} roomCode={roomCode} />;
  }

  if (gameName === "PackDrift") {
    return <KartPhone player={player} roomCode={roomCode} />;
  }

  if (gameName === "Dot World") {
    return <DotsPhone player={player} roomCode={roomCode} />;
  }
  if (gameName === "Ghost House") {
    return <GhostPhone player={player} roomCode={roomCode} main={!lead} />;
  }

  // ── SlitherPlay ───────────────────────────────────────────────────────
  return <SlitherPhone player={player} roomCode={roomCode} status={snakeStatus} dead={dead} main={!lead} />;
}

// ─── Join Form ──────────────────────────────────────────────────────────────
type ConnStatus = "connecting" | "connected" | "error";

const ROOM_RETRY_MS = 60000;
const LOST = "Connection lost. Reconnecting…";

function JoinForm() {
  const searchParams = useSearchParams();
  const [code, setCode] = useState(searchParams.get("code") ?? "");
  const [name, setName] = useState("");
  const [resuming, setResuming] = useState(false);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const [connStatus, setConnStatus] = useState<ConnStatus>(() => {
    if (typeof window !== "undefined") {
      const s = getSocket();
      if (s.connected) return "connected";
    }
    return "connecting";
  });
  const unreachable = useUnreachable(connStatus === "connected");
  const [joinedPlayer, setJoinedPlayer] = useState<Player | null>(null);
  const [joinedRoom, setJoinedRoom] = useState<string>("");
  const [initialGame, setInitialGame] = useState("");
  const [session, setSession] = useState<SessionState | null>(null);
  const [night, setNight] = useState<NightStatus | null>(null);
  const [towerLobby, setTowerLobby] = useState(false);
  const reconnectRef = useRef<JoinRequest | null>(null);
  // The server restarted and the TV hasn't opened the room again yet.
  const [roomGone, setRoomGone] = useState(false);

  useEffect(() => {
    const socket = getSocket();
    // A reloaded page goes straight back to its seat, unless the link names another room.
    const back = savedRoom(), linked = new URLSearchParams(window.location.search).get("code");
    const known = savedName();
    if (back && (!linked || linked === back)) reconnectRef.current = { roomCode: back, playerName: known, ...seatKeys(), resume: true };
    const frame = requestAnimationFrame(() => { setName(current => current || known); setResuming(Boolean(reconnectRef.current)); });
    socket.connect();
    let retry: ReturnType<typeof setTimeout> | undefined, goneSince = 0;
    const found = () => { clearTimeout(retry); goneSince = 0; setRoomGone(false); };

    socket.on("session_state", state => {
      setSession(state);
    });
    socket.on("night_state", setNight);
    socket.on("connect", () => {
      setConnStatus("connected"); setError(old => old === LOST ? "" : old);
      if (reconnectRef.current) socket.emit("player_join", reconnectRef.current);
    });
    socket.on("connect_error", () => setConnStatus("error"));
    socket.on("disconnect", () => {
      socket.sendBuffer = []; clearTimeout(retry);
      setConnStatus("connecting"); setJoining(false);
      setError(LOST);
    });

    socket.on("join_success", ({ player, roomCode: rc, gameName }) => {
      setInitialGame(gameName ?? "");
      reconnectRef.current = { roomCode: rc, playerName: player.name, ...seatKeys() };
      saveRoom(rc); setResuming(false); found();
      setError("");
      setJoining(false);
      setJoinedPlayer(player);
      setJoinedRoom(rc);
    });

    socket.on("join_error", ({ message, resume, gone }) => {
      const seat = reconnectRef.current;
      if (gone && seat && !resume && Date.now() - (goneSince ||= Date.now()) < ROOM_RETRY_MS) {
        setRoomGone(true);
        retry = setTimeout(() => { if (reconnectRef.current) socket.emit("player_join", reconnectRef.current); }, 1500);
        return;
      }
      found();
      if (gone && seat && !resume) { message = "The TV didn't come back, so the room was closed."; setSession(null); }
      setJoinedPlayer(null); reconnectRef.current = null; saveRoom(null); setResuming(false);
      if (resume) return; // The old room is gone: just show the join form.
      setJoining(false);
      setError(message);
    });

    socket.on("room_closed", ({ message }) => {
      found();
      reconnectRef.current = null; saveRoom(null); setSession(null);
      setJoinedPlayer(null);
      setError(message);
    });

    return () => {
      cancelAnimationFrame(frame); clearTimeout(retry);
      socket.off("connect");
      socket.off("connect_error");
      socket.off("disconnect");
      socket.off("session_state"); socket.off("night_state");
      socket.off("join_success");
      socket.off("join_error");
      socket.off("room_closed");
      destroySocket();
    };
  }, []);

  const join = () => {
    if (connStatus !== "connected") {
      setError("Not connected to the game server.");
      return;
    }
    if (code.length !== 4) { setError("Enter all 4 digits."); return; }
    setError("");
    setJoining(true);
    saveName(name.trim());
    getSocket().emit("player_join", {
      roomCode: code,
      playerName: name.trim(),
      ...seatKeys(),
    });
  };

  const leave = () => {
    getSocket().emit("player_leave", {});
    setError(""); setRoomGone(false);
    reconnectRef.current = null; saveRoom(null); setSession(null); setJoinedPlayer(null);
  };

  if (joinedPlayer) {
    const tvAway = roomGone || Boolean(session?.hostAway);
    const main = !tvAway && session?.controllerId === joinedPlayer.id;
    const connected = connStatus === "connected";
    const others = session?.players.filter(p => p.id !== joinedPlayer.id && p.here) ?? [];
    const command = (action: RemoteCommand) => { if (connected && main) getSocket().emit("remote_command", { roomCode: joinedRoom, action }); };
    const turn = (action: VolumeAction) => { if (connected && main) getSocket().emit("sound_turn", { roomCode: joinedRoom, action }); };
    const invite = (open: boolean) => { if (connected && main) getSocket().emit("invite_show", { roomCode: joinedRoom, open }); };
    const card = session?.rules ? GAMES.find(g => g.name === session.gameName) : undefined;
    // After a game the result comes while the TV still shows the game's own; before one it goes as soon as the game is there.
    const nightly = !tvAway && night?.phase && (night.phase === "over" || !session?.gameName) ? night : null;
    const lead = main ? null : session?.controllerName || "The first player";
    return <div className={`np-unit ${look.shell} ${look.unit}`} data-np="phone" style={{ ["--me" as string]: joinedPlayer.color }}>
      <PhoneBar me={joinedPlayer} roomCode={joinedRoom} session={session} night={night} main={main} away={tvAway} connected={connected} others={others} turn={turn} onMenu={() => command("menu")} onInvite={() => invite(true)} onLeave={leave}
        onGive={id => getSocket().emit("remote_give", { roomCode: joinedRoom, playerId: id })} onMode={mode => getSocket().emit("night_choose", { roomCode: joinedRoom, mode })} onEvening={action => getSocket().emit("evening_turn", { roomCode: joinedRoom, action })}>
        {main && !card && session?.gameName === "PongArena" && <LookButton roomCode={joinedRoom} disabled={!connected || session.paused} />}
        {main && towerLobby && !card && session?.gameName === "Tower Tumble" && <TowerStart disabled={!connected || session.paused} onStart={() => getSocket().emit("tower_start", { roomCode: joinedRoom })} />}
      </PhoneBar>
      <div className={`${look.content} ${!tvAway && !nightly && session?.gameName && !card ? look.dark : look.look}`} inert={!connected || Boolean(session?.paused) || (!main && !session?.gameName && !nightly)}>
        {tvAway ? <PhoneAway name={joinedPlayer.name} interrupted={session?.interrupted ?? ""} /> : nightly ? nightly.phase === "choose" ? <PhoneChoose roomCode={joinedRoom} holder={lead} /> : nightly.phase === "final" ? <PhoneFinal roomCode={joinedRoom} night={nightly} main={main} /> : nightly.phase === "buyin" || (nightly.phase === "reveal" && nightly.buy) ? <PhoneBuyIn key={nightly.round} roomCode={joinedRoom} night={nightly} main={main} /> : nightly.phase === "bets" || nightly.phase === "reveal" ? <PhoneBet key={nightly.round} me={joinedPlayer} roomCode={joinedRoom} night={nightly} people={session?.players ?? []} main={main} /> : <PhoneWon me={joinedPlayer} roomCode={joinedRoom} night={nightly} main={main} /> : card ? <PhoneRules key={card.id} game={card} holder={lead} onStart={() => getSocket().emit("rules_skip", { roomCode: joinedRoom })} />
          : session?.gameName === "Tower Tumble" ? <TowerPhone key={joinedPlayer.id} player={joinedPlayer} roomCode={joinedRoom} onLobby={setTowerLobby} />
          : session?.gameName === ROULETTE_NAME ? <RoulettePhone key={joinedPlayer.id} player={joinedPlayer} roomCode={joinedRoom} main={main} />
          : <Controller key={`${joinedPlayer.id}:${session?.revision ?? 0}`} player={joinedPlayer} roomCode={joinedRoom} initialGame={session?.gameName ?? initialGame} galleryIndex={session?.galleryIndex ?? 0} lead={lead} interrupted={session?.interrupted ?? ""} />}
      </div>
      {session?.paused && !tvAway && <PhonePause state={session} game={GAMES.find(g => g.name === session.gameName)} main={main && connected} command={command} turn={turn} onInvite={() => invite(true)} />}
      {session?.invite && main && connected && <PhoneInvite roomCode={joinedRoom} onClose={() => invite(false)} />}
      {unreachable && <div className={`${look.look} ${look.over}`}><NoServer seated /></div>}
    </div>;
  }

  return <PhoneJoin name={name} code={code} busy={resuming ? "Rejoining…" : joining ? "Joining…" : ""} blocked={connStatus === "error"} error={error} note={connStatus === "connected" ? "" : connStatus === "error" ? "The game server doesn't answer. Trying again…" : "Connecting…"}
    onName={setName} onCode={value => { setCode(value); setError(""); }} onJoin={join} unreachable={unreachable && <NoServer seated={false} />} />;
}

// ─── Page wrapper ────────────────────────────────────────────────────────────
export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <div className={`${look.look} ${look.join}`} data-np="phone" />
      }
    >
      <JoinForm />
    </Suspense>
  );
}
