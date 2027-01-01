import { ROULETTE_NAME } from "./roulette/constants.js";
import type { GameInfo } from "@/types/socket";

// Shelf order; the phone remote shows the same names.
export const GAMES: GameInfo[] = [
  {
    id: "snake",
    name: "SlitherPlay",
    icon: "🐍",
    description: "Snakes on a big dark map. Eat, cut off, open boxes for four guns and wheels. Up to 8 players.",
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
    description: "Everybody on one big map on the TV. Walk your army of dots with your phone, take lands, hit armies from behind and go for the capitals. Most lands wins.",
    color: "#ffc933",
  },
  {
    id: "blocks",
    name: "Snake",
    icon: "",
    description: "The old one with square blocks, everyone on one board. Alone: beat your best.",
    color: "#2ed573",
  },
  {
    id: "kart",
    name: "PackDrift",
    icon: "",
    description: "Your household kart drives itself: hold a side to steer, drive into a box, tap the weapon. Fall out of the picture and you're out. First to 3. Computers fill up to 4.",
    color: "#c5432e",
  },
  {
    id: "crew",
    name: "Clay Crew",
    icon: "",
    description: "Clay astronauts help each other through 40 rooms of a broken space station, with beans, pies and a chicken. Get the key, get everybody out. 2 to 8 players, all on one team.",
    color: "#4f8f97",
  },
  {
    id: "roulette",
    name: ROULETTE_NAME,
    icon: "",
    description: "A casino wheel on the TV, your bets on the phone. Play chips only. 8 rounds, most chips wins.",
    color: "#b3162b",
  },
];
