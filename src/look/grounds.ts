/**
 * The games in the look of the console: each has one background colour of its own, so you know from the doorway what is
 * being played. They fill the whole screen, with the mark and the room code in the corner (tv-corner.tsx).
 * A game that isn't here keeps the bar above it and its own look.
 */
export const GROUNDS: Record<string, string> = {
  dash: "#ffdb2e",   // yellow
  pong: "#c3b1ff",   // lilac
  rhythm: "#ff9cc2", // pink; while playing, every player is a stripe in their own colour
};
export const groundOf = (game: string | undefined | null) => game ? GROUNDS[game] : undefined;

/** The same colours as in look.css, for what is drawn on a canvas. */
export const TAB = "#ffdb2e", HOT = "#f04a22", OFF = "#c9cdb8", PAPER = "#fffbef", INK = "#12291b";
/** The console's font on a canvas. Until it has arrived, the next one in the list is used. */
export const face = (size: number) => `800 ${size}px "Ubuntu Sans derivative Nexus Play", "Ubuntu Sans", system-ui, sans-serif`;
