// Roulette on the game server: unlike the other games, the server runs this one; the TV page only shows it.
// Plain JavaScript, like server.js. Events and states: docs/ROULETTE.md
import { randomInt, randomUUID } from "node:crypto";
import { Bucket } from "../rhythm/trust.js";
import { RULES_OF_PLAY, TIMES } from "./constants.js";
import { Roulette } from "./engine.js";

// For tests only: a number below 1 makes every phase shorter.
const scale = Number(process.env.ROULETTE_TIME_SCALE);
const times = scale > 0 && scale < 1
  ? /** @type {typeof TIMES} */ (Object.fromEntries(Object.entries(TIMES).map(([phase, ms]) => [phase, Math.ceil(ms * scale)])))
  : TIMES;
const now = () => performance.now();

/** @param {any} room */
const people = room => [...room.players.values()].map(p => ({ id: p.id, name: p.name, color: p.color, here: Boolean(room.seats.get(p.id).socketId) }));
/** Why the clock stands still. @param {any} room @returns {import("./types.ts").Paused} */
function reason(room) {
  if (!room.hostSocketId) return "tv";
  if (room.session.rules) return "rules";
  if (room.session.paused) return "menu";
  return people(room).some(p => p.here) ? null : "empty";
}

/**
 * The tokens each player has in a Token Night, by id. null: an ordinary game with the house's chips; undefined: not
 * something the TV would send. Somebody who left a moment ago is passed over. @param {any} room @param {unknown} chips
 */
export function broughtBy(room, chips) {
  if (chips === undefined) return null;
  if (!chips || typeof chips !== "object" || Array.isArray(chips)) return undefined;
  const all = Object.entries(chips), most = RULES_OF_PLAY.maxChips;
  if (all.length > RULES_OF_PLAY.maxPlayers || !all.every(([, n]) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= most)) return undefined;
  return new Map(all.filter(([id]) => room.players.has(id)));
}
/** A new game at this table. Nothing is sent before `syncRoulette`. @param {any} room @param {Map<string, number> | null} brought see `broughtBy` */
export function startRoulette(room, brought = null) {
  stopRoulette(room);
  const at = now(), game = new Roulette({ id: randomUUID(), players: people(room), now: at, random: n => randomInt(n), times, brought });
  // With a rules card the clock stands from the start: not a moment of the betting is used up.
  game.setPaused(reason(room), at);
  room.roulette = { game, timer: null };
}
/** The game is over or given up: no more timers. @param {any} room */
export function stopRoulette(room) {
  if (!room.roulette) return;
  clearTimeout(room.roulette.timer);
  room.roulette = null;
}
/** Sends everybody what they may see, and sets the timer for the next step. @param {import("socket.io").Server} io @param {any} room */
function push(io, room) {
  const { game } = room.roulette, at = now();
  if (room.hostSocketId) io.to(room.hostSocketId).emit("roulette_state", game.tvState(at));
  for (const id of room.players.keys()) io.to(id).emit("roulette_state", game.phoneState(id, at));
  clearTimeout(room.roulette.timer);
  const next = game.nextAt();
  room.roulette.timer = next === null ? null : setTimeout(() => { game.tick(now()); push(io, room); }, Math.max(1, Math.ceil(next - at)));
}
/** Called whenever the room changed: players, pause, rules card, the TV. @param {import("socket.io").Server} io @param {any} room */
export function syncRoulette(io, room) {
  if (!room.roulette) return;
  const { game } = room.roulette, at = now();
  game.tick(at);
  game.setPlayers(people(room), at);
  game.setPaused(reason(room), at);
  push(io, room);
}

/** @param {import("socket.io").Server} io @param {import("socket.io").Socket} socket @param {Map<string, any>} rooms */
export function wireRoulette(io, socket, rooms) {
  const taps = new Bucket(12, 8), syncs = new Bucket(4, 2);
  const mine = () => rooms.get(socket.data.roomCode);
  const isHost = (/** @type {any} */ room) => room?.hostSocketId === socket.id;

  for (const action of /** @type {const} */ (["bet", "undo", "again", "done"])) socket.on(`roulette_${action}`, (ask, ack) => {
    const answer = (/** @type {import("./types.ts").Refusal | null} */ error) => { if (typeof ack === "function") ack(error ? { ok: false, error } : { ok: true }); };
    if (!taps.take(now())) return answer("rate");
    if (typeof ask.roomCode !== "string" || !Number.isInteger(ask.round)) return answer("bad");
    const room = mine(), id = socket.data.playerId;
    // Who is asking comes from the connection, never from the message.
    if (!room || ask.roomCode !== socket.data.roomCode || socket.data.isHost || room.seats.get(id)?.socketId !== socket.id) return answer("player");
    if (!room.roulette) return answer("game");
    const { game } = room.roulette, before = game.phase;
    const error = game[action](id, ask, now());
    answer(error);
    if (!error || game.phase !== before) push(io, room);
  });

  // A screen that has just opened asks for the state: it may have been sent before it listened.
  socket.on("roulette_sync", ({ roomCode }) => {
    const room = mine();
    if (!room?.roulette || roomCode !== socket.data.roomCode || !syncs.take(now())) return;
    const { game } = room.roulette, at = now();
    if (isHost(room)) socket.emit("roulette_state", game.tvState(at));
    else if (room.players.has(socket.data.playerId)) socket.emit("roulette_state", game.phoneState(socket.data.playerId, at));
  });

  // Somebody came to a table with tokens later: only the TV knows what they have.
  socket.on("roulette_seat", ({ gameId, playerId, chips, from }) => {
    const room = mine();
    if (!isHost(room) || room.roulette?.game.id !== gameId || !room.players.has(playerId)) return;
    if (!Number.isInteger(chips) || chips < 0 || chips > RULES_OF_PLAY.maxChips) return;
    if (room.roulette.game.bring(playerId, chips, typeof from === "string" ? from : "", now())) push(io, room);
  });

  socket.on("roulette_scored", ({ gameId }) => {
    const room = mine();
    if (!isHost(room) || room.roulette?.game.id !== gameId) return;
    room.roulette.game.scored();
    push(io, room);
  });
}
