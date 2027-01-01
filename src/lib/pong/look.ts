/** How the court is drawn: the cream board, the score as giant letters, or the dark court PongArena began with. This screen remembers it; the game is the same in all. */
export const LOOKS = { box: "Board", letters: "Letters", original: "Original" } as const;
export type PongLook = keyof typeof LOOKS;
/** What a screen shows on which nobody has chosen. */
export const STANDARD: PongLook = "box";
const KEY = "nexus:pong-look", ORDER = Object.keys(LOOKS) as PongLook[];
export const isLook = (look: unknown): look is PongLook => ORDER.includes(look as PongLook);
export const nextLook = (look: PongLook): PongLook => ORDER[(ORDER.indexOf(look) + 1) % ORDER.length];
export function savedLook(): PongLook { try { const look = localStorage.getItem(KEY); return isLook(look) ? look : STANDARD; } catch { return STANDARD; } }
export function saveLook(look: PongLook) { try { localStorage.setItem(KEY, look); } catch { /* private window: until the page closes */ } }
