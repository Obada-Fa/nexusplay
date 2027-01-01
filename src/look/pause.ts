import { LOOKS } from "../lib/pong/look.ts";
import type { SessionState } from "@/types/socket";

/** The words of the pause menu, the same on the TV and on the phone. */
export const ENTRIES = [["resume", "Resume"], ["restart", "Restart game"], ["lobby", "Return to lobby"]] as const;
/** PongArena has one more, which changes the court and leaves the menu open. The server counts them in this order. */
export const entriesOf = ({ gameName, pongLook }: Pick<SessionState, "gameName" | "pongLook">) =>
  gameName === "PongArena" ? [...ENTRIES, ["look", `Look: ${LOOKS[pongLook]}`] as const] : ENTRIES;
export const ENDS = "This ends the game for everyone.";
export function question(confirm: SessionState["confirm"]): { title: string; yes: string } | null {
  const entry = ENTRIES.find(([action]) => action === confirm)?.[1];
  return entry ? { title: `${entry}?`, yes: `Yes, ${entry.toLowerCase()}` } : null;
}
