// server.js — NexusPlay Socket.io Game Server
// Run with: node server.js

import { createServer } from "http";
import { Server } from "socket.io";
import { networkInterfaces } from "os";
import { createHash } from "crypto";
import { lanIp } from "./src/lib/lan.js";
import { PhoneTrust, Bucket } from "./src/lib/rhythm/trust.js";
import { cleanDotsInput } from "./src/lib/dots/server.js";
import { cleanGhostInput } from "./src/lib/ghost/server.js";
import { GAME_COUNT } from "./src/lib/game-count.js";
import { TOWER_NAME, cleanTowerStatus, isTicket } from "./src/lib/tower/server.js";
import { ROULETTE_NAME } from "./src/lib/roulette/constants.js";
import { broughtBy, startRoulette, stopRoulette, syncRoulette, wireRoulette } from "./src/lib/roulette/server.js";
import { createRelay } from "./src/lib/songs/relay.js";
import { dropNight, tellNight, wireNight } from "./src/lib/night-server.js";

const PORT = Number(process.env.SOCKET_PORT || 3001);
const HOST = "0.0.0.0"; // Listen on all interfaces so LAN devices can connect
// The Nexus TV kit serves its pages from here too, on this one port. Otherwise Next.js has them, on port 3000.
const site = process.env.NEXUS_WWW ? (await import("./src/lib/kit/site.js")).openSite(process.env.NEXUS_WWW, onlyRoom) : null;

// ─── In-memory room registry ─────────────────────────────────────────────────
// rooms[roomCode] = {
//   hostSocketId: string | null,   // null while the shared screen is away
//   hostKey: string | null,        // secret of that screen; never sent to anyone
//   hostTimer, leadId,             // room deadline while it is away; player who was given the main remote
//   players: Map<socketId, { id, color, name }>,
//   currentGame: { gameIndex: number; gameName: string } | null,
// }
const rooms = new Map();

// ─── Player colour palette ────────────────────────────────────────────────────
// Far apart from each other, so eight players can find themselves from a sofa.
const PLAYER_COLORS = [
  "#FF5A5F", // red
  "#3B9DFF", // blue
  "#FFE14D", // yellow
  "#2ED573", // green
  "#B66DFF", // violet
  "#FF9416", // orange
  "#F1F5F9", // white
  "#FF6FD0", // pink
];

// Music from a phone to the TV. Next.js serves the pages on PAGE_PORT; in the kit they come from here.
const songs = createRelay({ name: PORT, pagePort: site ? "" : process.env.PAGE_PORT || "3000", toHost: (room, event, payload) => { if (room.hostSocketId) io.to(room.hostSocketId).emit(event, payload); } });

// ─── HTTP + Socket.io bootstrap ───────────────────────────────────────────────
const httpServer = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    // `playing`: this computer's own screen shows a game or its rules, so Back on the TV remote is for that page (Nexus TV asks).
    res.end(JSON.stringify({ ok: true, status: "ok", rooms: rooms.size, playing: ownRooms().some(([, room]) => room.currentGame) }));
    return;
  }
  if (songs.http(req, res)) return;
  if (site) { void site(req, res); return; }
  res.writeHead(404);
  res.end();
});

// A whole song may take a while on a busy Wi-Fi, and waits while one is playing (Node's limit is 5 minutes).
httpServer.requestTimeout = 35 * 60000;

// Rooms shown on this very computer, not on somebody's laptop.
function ownRooms() {
  return [...rooms].filter(([, room]) => ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(io.sockets.sockets.get(room.hostSocketId)?.handshake.address));
}
function onlyRoom() { const own = ownRooms(); return own.length === 1 ? own[0][0] : null; }

const io = new Server(httpServer, {
  serveClient: false, // The pages bring their own.
  // Notice a dead phone in about 10 s, not 45: its seat is held, so a false alarm costs nothing.
  pingInterval: 5000,
  pingTimeout: 6000,
  cors: {
    // Allow ALL origins in local dev — phones on the LAN will have a
    // different origin (e.g. http://192.168.x.x:3000) that would otherwise
    // be blocked by a strict allowlist.
    origin: "*",
    methods: ["GET", "POST"],
  },
});

function session(room) {
  const controller = mainRemote(room);
  const players = [...room.players.values()].map(({ id, name, color }) => ({ id, name, color, here: Boolean(room.seats.get(id).socketId) }));
  // Whoever asked for the large QR code still has the remote, and no game is being played.
  const invite = Boolean(room.inviting) && room.inviting === controller?.id && (!room.currentGame || room.session.paused);
  return { ...room.session, invite, players, hostAway: !room.hostSocketId, gameName: room.currentGame?.gameName ?? "", controllerId: controller?.id ?? null, controllerName: controller?.name ?? "" };
}
function broadcast(room) { io.to(room.hostSocketId).emit("session_state", session(room)); for (const id of room.players.keys()) io.to(id).emit("session_state", session(room)); syncRoulette(io, room); }
function controls(room, socket) { return room?.hostSocketId && (room.hostSocketId === socket.id || (socket.data.roomCode && mainRemote(room)?.id === socket.data.playerId)); }
// Whoever was given the remote, else the first player, as long as the phone is connected; a held seat takes it back when its phone returns.
function mainRemote(room) { if (room.seats.get(room.leadId)?.socketId) return room.players.get(room.leadId); for (const p of room.players.values()) if (room.seats.get(p.id).socketId) return p; }

// ─── Seats ───────────────────────────────────────────────────────────────────
// A phone that locks, reloads or loses Wi-Fi keeps its player for SEAT_HOLD_MS.
// player.id is the first socket's id and never changes; later sockets join the
// Socket.io room of that name, so io.to(player.id) always reaches the phone.
const SEAT_HOLD_MS = Number(process.env.SEAT_HOLD_MS || 45000);
// The shared screen gets longer: a TV that reboots or a browser that is opened again needs a minute or so.
const HOST_HOLD_MS = Number(process.env.HOST_HOLD_MS || 120000);
// Tells the shared screen that a phone is the one it knew, also after a restart here. Only that screen gets it, and it doesn't give the key away.
const tagOf = seat => seat?.playerKey ? createHash("sha256").update(`evening:${seat.playerKey}`).digest("hex").slice(0, 32) : "";
const forHost = (room, player) => ({ player: { ...player, tag: tagOf(room.seats.get(player.id)) }, totalPlayers: room.players.size });
const isKey = k => typeof k === "string" && k.length >= 16 && k.length <= 64;
// Empty seats don't run out while the shared screen is away: there is nothing to come back to yet.
function holdSeat(roomCode, room, playerId) {
  const seat = room.seats.get(playerId);
  clearTimeout(seat.timer);
  seat.timer = room.hostSocketId ? setTimeout(() => removePlayer(roomCode, room, playerId), SEAT_HOLD_MS) : null;
}
function closeRoom(roomCode, room, message) {
  clearTimeout(room.hostTimer);
  stopRoulette(room);
  songs.dropRoom(room, "tv");
  io.to(roomCode).emit("room_closed", { message });
  for (const [id, seat] of room.seats) {
    clearTimeout(seat.timer);
    const playerSocket = io.sockets.sockets.get(seat.socketId);
    if (playerSocket) { playerSocket.leave(roomCode); if (id !== playerSocket.id) playerSocket.leave(id); playerSocket.data = {}; }
  }
  rooms.delete(roomCode);
}
// The game itself ran in the shared screen's page, so it is over; the room and the seats are not.
// Roulette runs here instead: its clock stops until the screen is back.
function hostGone(roomCode, room) {
  songs.dropRoom(room, "tv");
  room.hostSocketId = null;
  if (!room.roulette) {
    if (room.currentGame) {
      room.session.interrupted = room.currentGame.gameName;
      room.currentGame = null; room.session.revision++;
    }
    room.session.paused = false; room.session.confirm = null;
  }
  room.session.rules = false;
  for (const seat of room.seats.values()) { clearTimeout(seat.timer); seat.timer = null; }
  dropNight(io, room);
  room.hostTimer = setTimeout(() => {
    console.log(`[R] Host of room ${roomCode} did not return.`);
    closeRoom(roomCode, room, "The TV didn't come back, so the room was closed.");
  }, HOST_HOLD_MS);
  broadcast(room);
}
function hostBack(socket, roomCode, room) {
  if (room.hostSocketId) { // Same screen, second tab, or a connection that hasn't timed out yet: the newest one wins.
    const old = io.sockets.sockets.get(room.hostSocketId);
    hostGone(roomCode, room);
    if (old) { old.emit("host_moved", {}); old.data = {}; old.disconnect(true); }
  }
  clearTimeout(room.hostTimer); room.hostTimer = null;
  room.hostSocketId = socket.id;
  socket.join(roomCode); socket.data.isHost = true; socket.data.roomCode = roomCode;
  console.log(`[R] Host is back in room ${roomCode}`);
  socket.emit("room_created", { roomCode, galleryIndex: room.session.galleryIndex });
  for (const player of room.players.values()) {
    socket.emit("player_joined", forHost(room, player));
    if (!room.seats.get(player.id).socketId) { socket.emit("player_away", { playerId: player.id }); holdSeat(roomCode, room, player.id); }
  }
  broadcast(room);
}
function removePlayer(roomCode, room, playerId) {
  const player = room.players.get(playerId);
  if (!player) return;
  const seat = room.seats.get(playerId);
  clearTimeout(seat.timer);
  if (seat.playerKey) { // The oldest one goes when there are too many: nobody may fill the memory.
    room.past.delete(seat.playerKey); room.past.set(seat.playerKey, player);
    if (room.past.size > 32) room.past.delete(room.past.keys().next().value);
  }
  room.players.delete(playerId); room.seats.delete(playerId);
  songs.dropPlayer(room, playerId);
  if (room.leadId === playerId) room.leadId = null;
  broadcast(room);
  console.log(`[P] ${player.name} left room ${roomCode}`);
  io.to(room.hostSocketId).emit("player_left", { playerId, totalPlayers: room.players.size });
}
// "Player 3": the lowest number nobody in the room has.
function freeName(room) {
  const taken = new Set([...room.players.values()].map(p => p.name));
  let n = 1; while (taken.has(`Player ${n}`)) n++;
  return `Player ${n}`;
}
// Two guests called Mia: the second one is "Mia 2", so "Mia can start now" means one person.
function ownName(room, wanted) {
  const taken = new Set([...room.players.values()].map(p => p.name.toLowerCase()));
  let name = wanted;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${wanted.slice(0, 15 - String(n).length).trimEnd()} ${n}`;
  return name;
}
function findSeat(room, playerKey, tabKey) {
  if (!isKey(playerKey)) return null;
  const mine = [...room.seats].filter(([, seat]) => seat.playerKey === playerKey);
  // The same tab may take over a connection that hasn't timed out yet; another tab is another player.
  return (mine.find(([, seat]) => isKey(tabKey) && seat.tabKey === tabKey) ?? mine.find(([, seat]) => !seat.socketId))?.[0] ?? null;
}

// ─── Connection handler ───────────────────────────────────────────────────────
io.on("connection", (socket) => {
  console.log(`[+] Socket connected: ${socket.id}`);
  socket.use(([event, payload], next) => {
    if (event !== "game_ended" && (!payload || typeof payload !== "object")) return;
    const room = rooms.get(socket.data.roomCode);
    // `over`: a Token Night's game has its result, so nobody starts it again.
    if ((room?.session.paused || room?.session.rules || room?.night?.state.phase === "over") && ["steer", "kart_input", "kart_action", "crew_input", "crew_action", "boost_start", "boost_end", "pong_move", "pong_look", "respawn_request", "slither_fire", "slither_buy", "dash_jump", "polar_action", "worms_input", "rhythm_swipe", "rhythm_action", "ghost_input", "dots_input"].includes(event)) return;
    next();
  });

  wireRoulette(io, socket, rooms);
  wireNight(io, socket, rooms, controls);

  // ── HOST: Creates a room ──────────────────────────────────────────────────
  // The same screen gets its room back with `hostKey`. `reclaim` means a new tab that only wants
  // a room nobody is showing: it never takes one from an open tab and never creates one.
  socket.on("host_create_room", ({ roomCode, hostKey, reclaim, interrupted }) => {
    if (typeof roomCode !== "string" || !/^\d{4}$/.test(roomCode) || socket.data.roomCode) return;
    const held = rooms.get(roomCode);
    if (held && isKey(hostKey) && held.hostKey === hostKey && !(reclaim && held.hostSocketId)) { hostBack(socket, roomCode, held); return; }
    if (held || reclaim) {
      socket.emit("room_closed", { message: "Room code already in use.", inUse: Boolean(held) });
      return;
    }

    rooms.set(roomCode, {
      hostSocketId: socket.id,
      hostKey: isKey(hostKey) ? hostKey : null,
      hostTimer: null,
      leadId: null,
      inviting: null, // the player who asked for the large QR code
      players: new Map(),
      seats: new Map(), // playerId → { playerKey, tabKey, socketId | null, timer }
      past: new Map(), // playerKey → player whose seat ran out or who left
      currentGame: null,
      night: null, // { state, at }: what the shared screen last said about the Token Night, for phones that come back
      session: { galleryIndex: 0, paused: false, menuIndex: 0, confirm: null, revision: 0,
        // The rules card is on the screen, so the game hasn't begun. `sound`: volume of the shared screen, which owns it.
        rules: false, sound: { volume: 8, muted: false, blocked: false },
        // How the shared screen draws PongArena's court; the screen owns it, the menu names it.
        pongLook: "original",
        // The score of the evening lives on the shared screen; the main remote only needs to know this much.
        evening: { games: 0, hidden: false },
        // The server restarted under a running game: the screen tells which one was lost.
        interrupted: typeof interrupted === "string" ? interrupted.slice(0, 20) : "" },
    });

    socket.join(roomCode);
    socket.data.isHost = true;
    socket.data.roomCode = roomCode;
    console.log(`[R] Room created: ${roomCode} by host ${socket.id}`);

    socket.emit("room_created", { roomCode, galleryIndex: 0 });
    broadcast(rooms.get(roomCode));
  });

  // ── PLAYER: Joins a room ──────────────────────────────────────────────────
  socket.on("player_join", ({ roomCode, playerName, playerKey, tabKey, resume }) => {
    const room = rooms.get(roomCode);

    if (!room) {
      socket.emit("join_error", { resume: Boolean(resume), gone: true, message: `Room "${roomCode}" not found. Check the code and try again.` });
      return;
    }

    if (socket.data.roomCode) {
      const existing = room.players.get(socket.data.playerId);
      if (existing) socket.emit("join_success", { player: existing, roomCode });
      else socket.emit("join_error", { message: "Already connected to a room. Reload to switch rooms." });
      return;
    }
    const seatId = findSeat(room, playerKey, tabKey);
    if (seatId) {
      const seat = room.seats.get(seatId), player = room.players.get(seatId);
      const old = seat.socketId && io.sockets.sockets.get(seat.socketId);
      clearTimeout(seat.timer);
      Object.assign(seat, { socketId: socket.id, tabKey, timer: null });
      if (old) { old.data = {}; old.disconnect(true); }
      socket.data.roomCode = roomCode; socket.data.isHost = false; socket.data.playerId = seatId;
      socket.join([roomCode, seatId]);
      console.log(`[P] ${player.name} is back in room ${roomCode}`);
      socket.emit("join_success", { player, roomCode, gameName: room.currentGame?.gameName ?? "" });
      broadcast(room); tellNight(io, room, [seatId]);
      io.to(room.hostSocketId).emit("player_back", { playerId: seatId });
      return;
    }
    // The seat ran out, but the guest is known: they come back as the same player, with the same colour if it is free.
    const known = isKey(playerKey) && room.past.get(playerKey);
    // Not while another open page still has that id: it left the room, but may join again.
    const before = known && !room.players.has(known.id) && (known.id === socket.id || !io.sockets.sockets.has(known.id)) ? known : null;
    if (resume && !before) { socket.emit("join_error", { message: "Your seat was released. Join again.", resume: true }); return; }
    if (room.players.size >= 8) { // A held seat gives way to someone who is here.
      for (const [id, seat] of room.seats) if (!seat.socketId) { removePlayer(roomCode, room, id); break; }
    }
    if (room.players.size >= 8) {
      socket.emit("join_error", { message: "This room is full (8 players). Wait for a spot to open." });
      return;
    }
    const colors = PLAYER_COLORS.filter(color => ![...room.players.values()].some(p => p.color === color));
    const id = before?.id ?? socket.id;
    const player = {
      id,
      name: typeof playerName === "string" && playerName.trim() ? ownName(room, playerName.trim().slice(0, 16)) : before ? ownName(room, before.name) : freeName(room),
      color: colors.includes(before?.color) ? before.color : colors[0],
      joinedAt: Date.now(),
    };

    room.players.set(id, player);
    room.seats.set(id, { playerKey: isKey(playerKey) ? playerKey : null, tabKey, socketId: socket.id, timer: null });
    socket.data.playerId = id;
    socket.join([roomCode, id]);

    // Tag the socket so we can find its room on disconnect
    socket.data.roomCode = roomCode;
    socket.data.isHost = false;

    console.log(`[P] ${player.name} (${socket.id}) joined room ${roomCode}`);

    // Confirm to the controller
    socket.emit("join_success", { player, roomCode, gameName: room.currentGame?.gameName ?? "" });

    broadcast(room); tellNight(io, room, [id]);

    // If a game is already active, tell the new player
    if (room.currentGame) {
      socket.emit("game_started", room.currentGame);
    }

    // Notify the host
    io.to(room.hostSocketId).emit("player_joined", forHost(room, player));
  });

  // ── CONTROLLER: Gallery navigation ───────────────────────────────────────
  socket.on("gallery_navigate", ({ roomCode, direction }) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!controls(room, socket) || room.currentGame || (direction !== "left" && direction !== "right")) return;
    io.to(room.hostSocketId).emit("gallery_navigate", {
      playerId: socket.data.playerId,
      direction,
    });
  });

  socket.on("gallery_select", ({ roomCode }) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!controls(room, socket) || room.currentGame) return;
    io.to(room.hostSocketId).emit("gallery_select", {
      playerId: socket.data.playerId,
    });
  });

  socket.on("gallery_back", ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (!controls(room, socket) || !room.currentGame) return;
    room.session.paused = true; room.session.confirm = "lobby"; broadcast(room);
  });
  socket.on("host_gallery", ({ galleryIndex }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostSocketId !== socket.id || !Number.isInteger(galleryIndex) || galleryIndex < 0 || galleryIndex >= GAME_COUNT) return;
    room.session.galleryIndex = galleryIndex; broadcast(room);
  });
  socket.on("remote_command", ({ roomCode, action }) => {
    const room = rooms.get(roomCode);
    if (!controls(room, socket) || !room.currentGame) return;
    const s = room.session;
    room.inviting = null;
    if (action === "menu") { s.paused = true; s.confirm = null; s.menuIndex = 0; }
    else if (!s.paused) return;
    else if (action === "cancel") s.confirm = null;
    else if (action === "confirm" && s.confirm) {
      const execute = s.confirm; s.confirm = null; s.paused = false;
      io.to(room.hostSocketId).emit("remote_execute", { action: execute });
    } else if (!s.confirm) {
      const entries = ["resume", "restart", "lobby"], n = room.currentGame.gameName === "PongArena" ? entries.push("look") : entries.length;
      if (action === "up" || action === "down") s.menuIndex = (s.menuIndex + (action === "up" ? n - 1 : 1)) % n;
      else {
        const selected = action === "select" ? entries[s.menuIndex] : action;
        if (selected === "resume") s.paused = false;
        else if (selected === "restart" || selected === "lobby") s.confirm = selected;
        else if (selected === "look" && entries.includes("look")) io.to(room.hostSocketId).emit("player_pong_look", {});
      }
    }
    broadcast(room);
  });

  // ── MAIN REMOTE: the QR code large on the shared screen; both can put it away ──
  socket.on("invite_show", ({ roomCode, open }) => {
    const room = rooms.get(roomCode);
    if (!controls(room, socket) || typeof open !== "boolean") return;
    if (open && (socket.id === room.hostSocketId || (room.currentGame && !room.session.paused))) return;
    room.inviting = open ? socket.data.playerId : null; broadcast(room);
  });

  // ── MAIN REMOTE: volume and the rules card; the shared screen decides and reports back ──
  socket.on("sound_turn", ({ roomCode, action }) => {
    const room = rooms.get(roomCode);
    if (!controls(room, socket) || !["up", "down", "mute"].includes(action)) return;
    io.to(room.hostSocketId).emit("sound_turn", { action });
  });
  socket.on("host_sound", ({ volume, muted, blocked }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostSocketId !== socket.id || !Number.isInteger(volume) || volume < 0 || volume > 10) return;
    room.session.sound = { volume, muted: Boolean(muted), blocked: Boolean(blocked) }; broadcast(room);
  });
  socket.on("host_pong_look", ({ look }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostSocketId !== socket.id || !["original", "box", "letters"].includes(look)) return;
    room.session.pongLook = look; broadcast(room);
  });
  // ── MAIN REMOTE: the score of the evening; the shared screen keeps it ──
  socket.on("evening_turn", ({ roomCode, action }) => {
    const room = rooms.get(roomCode);
    if (!controls(room, socket) || !["new", "hide", "show", "end"].includes(action) || (action === "end" && room.currentGame)) return;
    io.to(room.hostSocketId).emit("evening_turn", { action });
  });
  socket.on("host_evening", ({ games, hidden }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostSocketId !== socket.id || !Number.isInteger(games) || games < 0 || games > 9999) return;
    room.session.evening = { games, hidden: Boolean(hidden) }; broadcast(room);
  });
  socket.on("rules_skip", ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (!controls(room, socket) || !room.session.rules || room.session.paused) return;
    io.to(room.hostSocketId).emit("rules_skip", {});
  });
  socket.on("rules_done", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostSocketId !== socket.id || !room.session.rules) return;
    room.session.rules = false; broadcast(room);
  });

  // ── MAIN REMOTE: hands the remote to another player ──────────────────────
  socket.on("remote_give", ({ roomCode, playerId }) => {
    const room = rooms.get(roomCode);
    if (!controls(room, socket) || typeof playerId !== "string" || !room.seats.get(playerId)?.socketId) return;
    room.leadId = playerId; room.inviting = null;
    broadcast(room);
  });

  // ── CONTROLLER: Sends movement angle ──────────────────────────────────────
  socket.on("steer", ({ roomCode, angle }) => {
    if (angle !== null && (typeof angle !== "number" || !Number.isFinite(angle))) return;
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    io.to(room.hostSocketId).emit("player_steer", {
      playerId: socket.data.playerId,
      angle,
    });
  });

  // ── CONTROLLER: Boost ─────────────────────────────────────────────────────
  socket.on("boost_start", ({ roomCode }) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    io.to(room.hostSocketId).emit("player_boost_start", {
      playerId: socket.data.playerId,
    });
  });

  socket.on("boost_end", ({ roomCode }) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    io.to(room.hostSocketId).emit("player_boost_end", {
      playerId: socket.data.playerId,
    });
  });

  // ── CONTROLLER: Pong paddle movement ────────────────────────────────────
  // ── CONTROLLER: PackDrift: left, straight or right, and the brake ─────────
  socket.on("kart_input", ({ roomCode, steer, brake }) => {
    if (![-1, 0, 1].includes(steer) || typeof brake !== "boolean") return;
    const room = rooms.get(roomCode);
    if (!room || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    io.to(room.hostSocketId).emit("player_kart_input", { playerId: socket.data.playerId, steer, brake });
  });
  // Uses its item, votes for a map, chooses a kart or is ready to race. The screen knows whether that is possible now.
  socket.on("kart_action", ({ roomCode, action, what } = {}) => {
    const picks = action === "choose" || action === "map"; // a kart or a map, by its name
    if (!["use", "choose", "ready", "map"].includes(action) || (picks && (typeof what !== "string" || what.length > 20))) return;
    const room = rooms.get(roomCode);
    if (!room || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    io.to(room.hostSocketId).emit("player_kart_action", { playerId: socket.data.playerId, action, ...(picks ? { what } : {}) });
  });

  // ── CONTROLLER: Clay Crew: the buttons of an astronaut, and for the main remote which room comes ──
  socket.on("crew_input", ({ roomCode, x, jump, grab }) => {
    if (![-1, 0, 1].includes(x) || typeof jump !== "boolean" || typeof grab !== "boolean") return;
    const room = rooms.get(roomCode);
    if (!room || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    io.to(room.hostSocketId).emit("player_crew_input", { playerId: socket.data.playerId, x, jump, grab });
  });
  socket.on("crew_action", ({ roomCode, action, room: number }) => {
    if (!["room", "next", "again", "rooms"].includes(action) || (action === "room" && !(Number.isInteger(number) && number >= 0 && number < 200))) return;
    const room = rooms.get(roomCode);
    if (!controls(room, socket) || socket.data.roomCode !== roomCode) return;
    io.to(room.hostSocketId).emit("player_crew_action", { playerId: socket.data.playerId, action, ...(action === "room" && { room: number }) });
  });

  socket.on("pong_move", ({ roomCode, direction }) => {
    if (!roomCode || !["up", "down", "stop"].includes(direction)) return;
    const room = rooms.get(roomCode);
    if (!room || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    io.to(room.hostSocketId).emit("player_pong_move", {
      playerId: socket.data.playerId,
      direction,
    });
  });

  // ── MAIN REMOTE: the next look of PongArena's court; the shared screen knows them all ──
  socket.on("pong_look", ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (!controls(room, socket) || room.currentGame?.gameName !== "PongArena") return;
    io.to(room.hostSocketId).emit("player_pong_look", {});
  });

  // ── CONTROLLER: Request respawn after death ───────────────────────────────
  socket.on("respawn_request", ({ roomCode }) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    io.to(room.hostSocketId).emit("player_respawn_request", {
      playerId: socket.data.playerId,
    });
  });

  // ── CONTROLLER: SlitherPlay: the fire button, down and up, and the shop ──
  // A phone that still has the page from before says nothing about down or up: one shot.
  socket.on("slither_fire", ({ roomCode, down }) => {
    const room = rooms.get(roomCode);
    if (!room || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    io.to(room.hostSocketId).emit("player_slither_fire", { playerId: socket.data.playerId, ...(typeof down === "boolean" && { down }) });
  });
  socket.on("slither_buy", ({ roomCode, item }) => {
    if (!["gun", "wheels", "shield", "magnet", "mines"].includes(item)) return;
    const room = rooms.get(roomCode);
    if (!room || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    io.to(room.hostSocketId).emit("player_slither_buy", { playerId: socket.data.playerId, item });
  });

  // ── CONTROLLER: DashZone jump ────────────────────────────────────────────
  socket.on("dash_jump", ({ roomCode }) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    io.to(room.hostSocketId).emit("player_dash_jump", {
      playerId: socket.data.playerId,
    });
  });

  // ── HOST: Tell controller they died ───────────────────────────────────────
  socket.on("player_died", ({ playerId, score }) => {
    // Only the host should send this
    if (!socket.data.isHost || !rooms.get(socket.data.roomCode)?.players.has(playerId)) return;
    io.to(playerId).emit("player_died", { score });
  });

  // ── HOST: Game started (relay to controllers) ─────────────────────────────
  // `chips`: only for roulette in a Token Night, what everybody has.
  socket.on("game_started", ({ gameIndex, gameName, rules, chips }) => {
    const roomCode = socket.data.roomCode;
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room || room.hostSocketId !== socket.id) return;
    const brought = gameName === ROULETTE_NAME ? broughtBy(room, chips) : null;
    if (brought === undefined) return;
    room.currentGame = { gameIndex, gameName }; room.inviting = null;
    if (gameName !== "ArrowJam") songs.dropRoom(room, "closed");
    room.session.interrupted = "";
    room.session.rules = rules === true;
    room.session.paused = false; room.session.confirm = null; room.session.revision++;
    if (gameName === ROULETTE_NAME) startRoulette(room, brought); else stopRoulette(room);
    broadcast(room);
    io.to(roomCode).except(socket.id).emit("game_started", { gameIndex, gameName });
  });

  // ── HOST: Game ended (relay to controllers) ───────────────────────────────
  socket.on("game_ended", () => {
    const roomCode = socket.data.roomCode;
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room || room.hostSocketId !== socket.id) return;
    room.currentGame = null; room.inviting = null;
    stopRoulette(room);
    songs.dropRoom(room, "closed");
    room.session.rules = false;
    room.session.paused = false; room.session.confirm = null; room.session.revision++;
    broadcast(room);
    io.to(roomCode).emit("game_ended");
  });

  socket.on("slither_status", (payload) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostSocketId !== socket.id || !room.players.has(payload.playerId)) return;
    io.to(payload.playerId).volatile.emit("slither_status", payload);
  });

  socket.on("polar_status", (payload) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostSocketId !== socket.id || !room.players.has(payload.playerId)) return;
    io.to(payload.playerId).volatile.emit("polar_status", payload);
  });

  for (const event of ["pong_status", "dash_status", "rhythm_status", "dots_status", "blocks_status", "kart_status", "crew_status"]) socket.on(event, (payload) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostSocketId !== socket.id || !room.players.has(payload.playerId)) return;
    io.to(payload.playerId).volatile.emit(event, payload);
  });

  // ── CONTROLLER: Leaves on purpose, so the seat is free at once ───────────
  socket.on("player_leave", () => {
    const { roomCode, playerId } = socket.data, room = rooms.get(roomCode);
    if (!room || !room.players.has(playerId)) return;
    socket.leave(roomCode); socket.leave(playerId); socket.data = {};
    removePlayer(roomCode, room, playerId);
  });

  // ── CONTROLLER: PolarBash lobby actions (ready, bear class, stage) ──────
  socket.on("polar_action", ({ roomCode, action }) => {
    const room = rooms.get(roomCode);
    if (!room || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    const valid = action && (action.kind === "ready"
      || (action.kind === "class" && typeof action.value === "string")
      || (action.kind === "stage" && (action.dir === 1 || action.dir === -1)));
    if (!valid) return;
    io.to(room.hostSocketId).emit("player_polar_action", { playerId: socket.data.playerId, action });
  });

  socket.on("worms_status", (payload) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostSocketId !== socket.id || !room.players.has(payload.playerId)) return;
    io.to(payload.playerId).volatile.emit("worms_status", payload);
  });

  // ── CONTROLLER: WormBlitz input (held keys, weapon/fuse picks, lobby) ───
  const WORMS_KEYS = ["left", "right", "up", "down", "fire", "jump", "backflip"];
  socket.on("worms_input", ({ roomCode, action }) => {
    const room = rooms.get(roomCode);
    if (!room || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode || !action) return;
    const valid = (action.kind === "key" && WORMS_KEYS.includes(action.key) && typeof action.down === "boolean")
      || (action.kind === "weapon" && typeof action.id === "string" && action.id.length < 20)
      || (action.kind === "fuse" && Number.isInteger(action.value) && action.value >= 1 && action.value <= 5)
      || action.kind === "ready"
      || (action.kind === "lobby" && ["theme", "length", "worms", "time", "cpus"].includes(action.what) && (action.dir === 1 || action.dir === -1));
    if (!valid) return;
    io.to(room.hostSocketId).emit("player_worms_input", { playerId: socket.data.playerId, action });
  });

  // ── ArrowJam ──────────────────────────────────────────────────────────────
  // Phones and the shared screen set their clocks to this one (monotonic, never the time of day), so a
  // swipe counts at the moment it was made and not when it arrives.
  const pings = new Bucket(20, 12), swipes = new Bucket(12, 14), actions = new Bucket(12, 12);
  const trust = new PhoneTrust();
  socket.on("rhythm_ping", (_, ack) => {
    if (typeof ack !== "function" || !socket.data.roomCode || !pings.take(performance.now())) return;
    ack(performance.now());
    if (socket.data.isHost) return;
    // The phone's own delay, measured from here at a moment the phone can't predict.
    setTimeout(() => {
      const sent = performance.now();
      socket.volatile.timeout(2000).emit("rhythm_probe", {}, error => { if (!error) trust.addRtt(performance.now() - sent); });
    }, Math.random() * 150);
  });
  socket.on("rhythm_swipe", ({ roomCode, dir, t }) => {
    const now = performance.now(), room = rooms.get(roomCode);
    if (!room || !room.hostSocketId || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode || room.currentGame?.gameName !== "ArrowJam") return;
    if (!["left", "down", "up", "right"].includes(dir) || !swipes.take(now)) return;
    io.to(room.hostSocketId).emit("player_rhythm_swipe", { playerId: socket.data.playerId, dir, t: trust.check(t, now) });
  });
  socket.on("rhythm_action", ({ roomCode, action }) => {
    const room = rooms.get(roomCode);
    if (!room || !room.hostSocketId || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode || !action || typeof action !== "object") return;
    const level = v => v === 0 || v === 1 || v === 2;
    const clean = action.kind === "hello" && level(action.level) && Number.isFinite(action.shift) ? { kind: "hello", level: action.level, shift: Math.max(-40, Math.min(40, Math.round(action.shift))) }
      : action.kind === "level" && level(action.value) ? { kind: "level", value: action.value }
      : action.kind === "key" && ["up", "down", "left", "right", "ok"].includes(action.key) && controls(room, socket) ? { kind: "key", key: action.key } : null;
    if (!clean || !actions.take(performance.now())) return;
    io.to(room.hostSocketId).emit("player_rhythm_action", { playerId: socket.data.playerId, action: clean });
  });

  // ── Music from a phone ──
  songs.listen(socket, () => ({ room: rooms.get(socket.data.roomCode), roomCode: socket.data.roomCode, playerId: socket.data.playerId, isHost: socket.data.isHost }), new Bucket(10, 2));

  // ── Tower Tumble ──────────────────────────────────────────────────────────
  // Its own server gives the seats. A phone asks here for a ticket, the TV page gets one there, and it comes back
  // to this one phone. See docs/GAME-CONTRACT.md.
  const asks = new Bucket(4, 1);
  socket.on("tower_ask", ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (!room || !room.hostSocketId || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode || room.currentGame?.gameName !== TOWER_NAME) return;
    if (asks.take(performance.now())) io.to(room.hostSocketId).emit("player_tower_ask", { playerId: socket.data.playerId });
  });
  // Start now, from the lobby of Tower Tumble: somebody who never taps READY doesn't hold up the match.
  socket.on("tower_start", ({ roomCode } = {}) => {
    const room = rooms.get(roomCode);
    if (!controls(room, socket) || room.currentGame?.gameName !== TOWER_NAME || room.session.paused || room.session.rules) return;
    io.to(room.hostSocketId).emit("tower_start", {});
  });
  // Only what the TV page of this room sends reaches a phone, and only a player of this room.
  const towerPhone = playerId => {
    const room = rooms.get(socket.data.roomCode);
    return room && room.hostSocketId === socket.id && room.currentGame?.gameName === TOWER_NAME && typeof playerId === "string" && room.players.has(playerId);
  };
  socket.on("tower_ticket", ({ playerId, ticket }) => {
    if (towerPhone(playerId) && isTicket(ticket)) io.to(playerId).emit("tower_ticket", { ticket });
  });
  socket.on("tower_status", (payload) => {
    const status = cleanTowerStatus(payload);
    if (status && towerPhone(status.playerId)) io.to(status.playerId).emit("tower_status", status);
  });

  // ── Ghost House: each phone's status is private, so it only ever goes to that phone ──
  socket.on("ghost_status", (payload) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostSocketId !== socket.id || !room.players.has(payload.playerId)) return;
    io.to(payload.playerId).volatile.emit("ghost_status", payload);
  });

  socket.on("ghost_input", ({ roomCode, action }) => {
    const room = rooms.get(roomCode);
    if (!room || !room.hostSocketId || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    const clean = cleanGhostInput(action);
    if (clean) io.to(room.hostSocketId).emit("player_ghost_input", { playerId: socket.data.playerId, action: clean });
  });

  // ── Dot World: orders from the phones ─────────────────────────────────────
  socket.on("dots_input", ({ roomCode, action }) => {
    const room = rooms.get(roomCode);
    if (!room || !room.hostSocketId || !room.players.has(socket.data.playerId) || socket.data.roomCode !== roomCode) return;
    const clean = cleanDotsInput(action);
    if (clean) io.to(room.hostSocketId).emit("player_dots_input", { playerId: socket.data.playerId, action: clean });
  });

  // ── Disconnect handler ────────────────────────────────────────────────────
  socket.on("disconnect", (reason) => {
    console.log(`[-] Socket disconnected: ${socket.id} (${reason})`);

    const roomCode = socket.data.roomCode;
    if (!roomCode) return;

    const room = rooms.get(roomCode);
    if (!room) return;

    if (socket.data.isHost || room.hostSocketId === socket.id) {
      // Only the page itself disconnects as a client (it left for another page). A reload, a closed
      // tab, a crash or lost Wi-Fi all look the same, so those hold the room.
      if (!room.hostKey || reason === "client namespace disconnect") {
        console.log(`[R] Host left room ${roomCode} — dissolving room.`);
        closeRoom(roomCode, room, "The host closed the room.");
      } else {
        console.log(`[R] Host of room ${roomCode} dropped; room held.`);
        hostGone(roomCode, room);
      }
      return;
    }

    const seat = room.seats.get(socket.data.playerId);
    if (!seat || seat.socketId !== socket.id) return;
    if (!seat.playerKey) { removePlayer(roomCode, room, socket.data.playerId); return; }
    const { playerId } = socket.data;
    seat.socketId = null;
    holdSeat(roomCode, room, playerId);
    console.log(`[P] ${room.players.get(playerId).name} dropped; seat held in room ${roomCode}`);
    broadcast(room);
    io.to(room.hostSocketId).emit("player_away", { playerId });
  });
});

// ─── Start ────────────────────────────────────────────────────────────────────
httpServer.listen(PORT, HOST, () => {
  const lan = lanIp(networkInterfaces(), process.env.LAN_IP);
  console.log(`\n🎮 Game server ready on port ${PORT} (check: http://localhost:${PORT}/health)`);
  console.log(`   Phones reach this computer at ${lan}. Not right? Press "Phone can't connect?" on the TV.`);
  console.log(site ? `   TV page: http://localhost:${PORT}/host\n` : `   Open the TV page on port 3000, not this one: http://localhost:3000\n`);
});
