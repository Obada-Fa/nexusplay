// Token Night on the game server: who may say what, and what each phone gets to see. The TV keeps the tokens and the
// rules (night.ts). Plain JavaScript, like server.js. The messages are in docs/TOKEN-NIGHT.md.
import { Bucket } from "./rhythm/trust.js";
import { RULES_OF_PLAY } from "./roulette/constants.js";

/** Most of your own tokens on one bet; the same number as in night.ts. */
export const MOST_OWN = 5;
const RICH = 99999, PHASES = ["", "choose", "bets", "buyin", "reveal", "over", "payout", "final"], OUTCOMES = ["won", "lost", "back"];
const whole = (/** @type {unknown} */ v, lo = 0, hi = RICH) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
/** @param {any} b @param {(id: unknown) => boolean} known */
const isBet = (b, known) => b && typeof b === "object" && (b.on === null || known(b.on)) && whole(b.own, 0, MOST_OWN) && typeof b.done === "boolean";

/** What somebody takes to the roulette table. @param {any} b */
const isBuy = b => b && typeof b === "object" && whole(b.chips, 0, RULES_OF_PLAY.maxChips) && typeof b.done === "boolean";

/** What the TV says about the night, built anew and cut to size; null when it is none of that. @param {any} p @param {(id: unknown) => boolean} known */
export function cleanNight(p, known) {
  if (!p || typeof p !== "object" || ![null, "points", "tokens"].includes(p.mode) || !PHASES.includes(p.phase) || !Array.isArray(p.people)) return null;
  if (!whole(p.round, 0, 1e10) || !whole(p.pays, 2, 3) || !whole(p.msLeft, 0, 60000) || typeof p.game !== "string") return null;
  const people = [];
  for (const one of p.people.slice(0, 8)) {
    if (!one || !known(one.id) || !whole(one.balance) || !Array.isArray(one.may)) return null;
    const c = one.change;
    people.push({
      id: one.id, balance: one.balance, place: whole(one.place, 0, 40) ? one.place : 0, may: one.may.filter(known).slice(0, 8), bet: isBet(one.bet, known) ? { on: one.bet.on, own: one.bet.own, done: one.bet.done } : null,
      buy: isBuy(one.buy) ? { chips: one.buy.chips, done: one.buy.done } : null,
      change: c && typeof c === "object" && whole(c.earned, -RICH) && whole(c.place, 0, 8) ? {
        earned: c.earned, place: c.place,
        bet: c.bet && typeof c.bet.name === "string" && whole(c.bet.own, 0, MOST_OWN) && whole(c.bet.net, -MOST_OWN) && OUTCOMES.includes(c.bet.outcome) ? { name: c.bet.name.slice(0, 16), own: c.bet.own, net: c.bet.net, outcome: c.bet.outcome } : null,
        chips: c.chips && whole(c.chips.in) && whole(c.chips.out) ? { in: c.chips.in, out: c.chips.out } : null,
      } : null,
    });
  }
  return { mode: p.mode, phase: p.phase, round: p.round, game: p.game.slice(0, 20), msLeft: p.msLeft, pays: p.pays, people };
}
/** What one phone may see: its own bet and tokens, not those of the others. `spent`: ms since the TV said it. @param {any} night @param {string} id */
export function phoneNight(night, id, spent = 0) {
  if (!night) return { mode: null, phase: "", round: 0, game: "", msLeft: 0, pays: 2, balance: 0, place: 0, may: [], bet: null, buy: null, change: null };
  const { people, msLeft, ...shared } = night, mine = people.find((/** @type {any} */ p) => p.id === id);
  return { ...shared, msLeft: Math.max(0, Math.round(msLeft - spent)), balance: mine?.balance ?? 0, place: mine?.place ?? 0, may: mine?.may ?? [], bet: mine?.bet ?? null, buy: mine?.buy ?? null, change: mine?.change ?? null };
}

const now = () => performance.now();
/** To one phone, or to all of them. @param {import("socket.io").Server} io @param {any} room */
export function tellNight(io, room, ids = [...room.players.keys()]) {
  for (const id of ids) io.to(id).emit("night_state", phoneNight(room.night?.state, id, room.night ? now() - room.night.at : 0));
}
/** The TV is gone, and with it the bets that were open. @param {import("socket.io").Server} io @param {any} room */
export function dropNight(io, room) { room.night = null; tellNight(io, room); }

/** `controls`: whether this connection is the main remote or the TV. @param {import("socket.io").Server} io @param {import("socket.io").Socket} socket @param {Map<string, any>} rooms @param {(room: any, socket: any) => boolean} controls */
export function wireNight(io, socket, rooms, controls) {
  const taps = new Bucket(12, 6);
  socket.on("night_choose", ({ roomCode, mode }) => {
    const room = rooms.get(roomCode);
    if (!controls(room, socket) || room.currentGame || (mode !== "points" && mode !== "tokens")) return;
    io.to(room.hostSocketId).emit("night_choose", { mode });
  });
  socket.on("night_skip", ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (controls(room, socket) && !room.currentGame) io.to(room.hostSocketId).emit("night_skip", {});
  });
  /** The room, if this phone may say something in this phase and round. Who is asking comes from the connection, never from the message. */
  const open = (/** @type {any} */ roomCode, /** @type {any} */ round, /** @type {string} */ phase) => {
    const room = rooms.get(roomCode), night = room?.night?.state;
    if (!night || !room.hostSocketId || socket.data.roomCode !== roomCode || socket.data.isHost || room.seats.get(socket.data.playerId)?.socketId !== socket.id) return null;
    return night.phase === phase && round === night.round ? room : null;
  };
  socket.on("night_bet", ({ roomCode, round, on, own, done }) => {
    const room = open(roomCode, round, "bets");
    if (!room || !isBet({ on, own, done }, id => room.players.has(id)) || !taps.take(now())) return;
    io.to(room.hostSocketId).emit("player_night_bet", { playerId: socket.data.playerId, round, on, own, done });
  });
  socket.on("night_buy", ({ roomCode, round, chips, done }) => {
    const room = open(roomCode, round, "buyin");
    if (!room || !isBuy({ chips, done }) || !taps.take(now())) return;
    io.to(room.hostSocketId).emit("player_night_buy", { playerId: socket.data.playerId, round, chips, done });
  });
  socket.on("host_night", payload => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostSocketId !== socket.id) return;
    const state = cleanNight(payload, id => room.players.has(id));
    if (!state) return;
    room.night = { state, at: now() };
    tellNight(io, room);
  });
}
