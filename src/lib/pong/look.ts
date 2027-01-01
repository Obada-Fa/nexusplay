/** How the court is drawn: the dark neon court PongArena began with, the cream board, or the score as giant letters. This screen remembers it; the game is the same in all. */
export const LOOKS = { original: "Original", box: "Board", letters: "Letters" } as const;
export type PongLook = keyof typeof LOOKS;
/** What a screen shows on which nobody has chosen. */
export const STANDARD: PongLook = "original";
// "-2": what screens remembered while the cream board was the standard doesn't count any more.
const KEY = "nexus:pong-look-2", ORDER = Object.keys(LOOKS) as PongLook[];
export const isLook = (look: unknown): look is PongLook => ORDER.includes(look as PongLook);
export const nextLook = (look: PongLook): PongLook => ORDER[(ORDER.indexOf(look) + 1) % ORDER.length];
export function savedLook(): PongLook { try { const look = localStorage.getItem(KEY); return isLook(look) ? look : STANDARD; } catch { return STANDARD; } }
export function saveLook(look: PongLook) { try { localStorage.setItem(KEY, look); } catch { /* private window: until the page closes */ } }
