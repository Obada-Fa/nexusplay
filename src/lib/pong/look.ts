/** How the court is drawn: the cream board, or the score as giant letters. This screen remembers it; the game is the same in both. */
export type PongLook = "box" | "letters";
const KEY = "nexus:pong-look";
export const otherLook = (look: PongLook): PongLook => look === "box" ? "letters" : "box";
export function savedLook(): PongLook { try { return localStorage.getItem(KEY) === "letters" ? "letters" : "box"; } catch { return "box"; } }
export function saveLook(look: PongLook) { try { localStorage.setItem(KEY, look); } catch { /* private window: until the page closes */ } }
