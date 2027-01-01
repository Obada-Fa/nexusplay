import { INK, PAPER, TAB } from "./grounds.ts";

/**
 * The place behind the menu, one for each game, on the TV and on the phone: a colour that belongs to the game, and the
 * shades its shapes are drawn in (backdrop.tsx). Neighbours on the shelf look nothing alike, and the shelf goes round.
 * Not to be mixed up with GROUNDS: those are the colours while a game runs, and they also decide which games have a bar.
 *
 * Text may stand on every shade: at least 4.5 with INK, or with PAPER where the place is `dark` (tests/places.test.mjs).
 */
export type Place = { ground: string; shades: string[]; dark?: true; /** Where a phone held upright looks: the middle of the picture (1920 wide) that fills it. */ phone: number };

export const PLACES: Record<string, Place> = {
  snake: { ground: "#f98f55", shades: ["#fba676", "#ef7f42"], phone: 700 }, // garden earth, and the trail of something large
  dash: { ground: "#ffdb2e", shades: ["#f6c700", "#ffe873"], phone: 1000 }, // the track: a floor with spikes, and a cube in the air
  pong: { ground: "#4b369c", shades: ["#5a44b0", "#7259c6"], dark: true, phone: 750 }, // a purple hard court with its lines
  polarbash: { ground: "#7fcfe6", shades: ["#b9e8f4", "#5db8d4"], phone: 1000 }, // ice floes in the sea
  worms: { ground: "#7d4c2d", shades: ["#683c21", "#532d17"], dark: true, phone: 1120 }, // the ground they fight over, full of craters
  rhythm: { ground: "#ff9cc2", shades: ["#ff84b2", "#ffb6d2"], phone: 620 }, // the bars of an equaliser
  tower: { ground: "#f6ead0", shades: ["#ecd6a4", "#e0c186"], phone: 1410 }, // paper, and two wooden towers
  ghost: { ground: "#1d2250", shades: ["#2e3672", "#12163a", "#4a4a86"], dark: true, phone: 1190 }, // a house at night
  dots: { ground: "#0e727c", shades: ["#0b626c"], dark: true, phone: 1290 }, // the sea, and lands made of dots
  blocks: { ground: "#b5c95a", shades: ["#a2b745"], phone: 880 }, // the screen of an old phone
  kart: { ground: "#d18872", shades: ["#93a9b4", "#dccba3", "#a5b394", "#f3e6c8"], phone: 900 }, // patchwork, stitched together
  crew: { ground: "#9fb6ff", shades: ["#fff6dd", "#ee9a72", "#f3cf86", "#8fc4bd"], phone: 1330 }, // the sky outside a space station, in clay, and a planet
  roulette: { ground: "#0c5c44", shades: ["#0a4c38", "#0f6d51", "#6e2230"], dark: true, phone: 700 }, // a casino table, and the wheel
};

/** A game that isn't here stands on the green of the console. */
export const placeOf = (game: string | undefined): Place | undefined => game === undefined ? undefined : PLACES[game];
export const textOn = (place: Place | undefined) => place?.dark ? PAPER : INK;

/** For what stands on the place: its colour, the text and symbols on it, and a tab that isn't yellow on yellow. */
export function onPlace(place: Place | undefined): Record<string, string> {
  if (!place) return {};
  return { "--np-ground": place.ground, color: textOn(place), ...(place.ground === TAB && { "--np-tab": PAPER }) };
}
