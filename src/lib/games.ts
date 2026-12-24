import type { GameInfo } from "@/types/socket";

// Shelf order; the phone remote shows the same names.
export const GAMES: GameInfo[] = [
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
    description: "Tap to jump. Dodge obstacles. One-button rhythm runner.",
    color: "#ef4444",
  },
  {
    id: "pong",
    name: "PongArena",
    icon: "🏓",
    description: "Two-player paddle battle. First to 5 wins.",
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
];
