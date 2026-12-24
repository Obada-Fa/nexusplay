import type { GameInfo } from "@/types/socket";
import { KIT } from "./kit/flag.ts";

// Shelf order; the phone remote shows the same names.
const ALL: GameInfo[] = [
  {
    id: "snake",
    name: "SlitherPlay",
    icon: "🐍",
    description: "A neon snake showdown. Collect, cut off, boost. 2–4 is the sweet spot. Up to 8 players.",
    color: "#8b5cf6",
  },
  {
    id: "dash",
    name: "DashZone",
    icon: "🔷",
    description: "One cube each on the same course. Tap to jump, last one running wins. Alone: beat your best.",
    color: "#ef4444",
  },
  {
    id: "pong",
    name: "PongArena",
    icon: "🏓",
    description: "Paddle battle. 2 duel, 3 or 4 play in teams, more take turns: winners stay.",
    color: "#f59e0b",
  },
  {
    id: "polarbash",
    name: "PolarBash",
    icon: "🐻‍❄️",
    description: "Ram polar bears off shrinking ice. Last bear standing wins.",
    color: "#38bdf8",
  },
  {
    id: "worms",
    name: "WormBlitz",
    icon: "🪱",
    description: "Turn-based artillery war. Destructible worlds, 15 weapons, up to 4 teams.",
    color: "#f472b6",
  },
  {
    id: "rhythm",
    name: "ArrowJam",
    icon: "🎵",
    description: "Swipe the arrows on your phone in time with the music. Songs included, or play your own. Up to 4 at once, more take turns.",
    color: "#ff5fa2",
  },
  {
    id: "tower",
    name: "Tower Tumble",
    icon: "🏰",
    description: "Two towers, two sides. Swipe to aim and fire, knock the others out. Alone against the computer, up to 4 at once, more take turns.",
    color: "#7cc4ff",
  },
  {
    id: "ghost",
    name: "Ghost House",
    icon: "",
    description: "One of you is an invisible ghost. Everyone else hunts it with flashlights before it grabs them. Up to 8 players, the computer fills up.",
    color: "#8fd3ff",
  },
  {
    id: "dots",
    name: "Dot World",
    icon: "",
    description: "The whole Earth in dots. Choose your place, send soldiers, build bases and fire rockets until the world is yours.",
    color: "#ffc933",
  },
];
// Tower Tumble needs its own server next to this one, which Nexus TV doesn't start yet; there it has its own tile.
export const GAMES = ALL.filter(game => !KIT || game.id !== "tower");
