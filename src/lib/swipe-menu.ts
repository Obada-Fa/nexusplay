// What one swipe or tap means on the main remote's menus. The fingers themselves are read by rhythm/menu-swipe.ts.
import type { RemoteCommand, RhythmKey } from "@/types/socket";
import type { VolumeAction } from "@/lib/sound/level";

/** A new screen doesn't take a tap this long: the second half of a double tap must not start or confirm anything. */
export const ARM = 600;

export const wrap = (index: number, by: number, count: number) => ((index + by) % count + count) % count;

export type Choice = "cancel" | "confirm";
export interface PauseStep { command?: RemoteCommand; turn?: VolumeAction; choice?: Choice }
/** The pause menu. Up and down choose (the TV marks the same entry), left and right are the TV's volume.
 *  On a question, up or left is "Cancel" and down or right is "yes", so a repeating finger never flips back and forth. */
export function pauseStep(asking: boolean, choice: Choice, key: RhythmKey): PauseStep {
  if (asking) return key === "ok" ? { command: choice } : { choice: key === "up" || key === "left" ? "cancel" : "confirm" };
  if (key === "ok") return { command: "select" };
  if (key === "up" || key === "down") return { command: key };
  return { turn: key === "left" ? "down" : "up" };
}

/** A game's set-up: up and down choose the row, left and right change its value, a tap goes to the next row. */
export function setupStep(row: number, rows: number, key: RhythmKey): { row: number; change?: 1 | -1 } {
  if (key === "left" || key === "right") return { row, change: key === "left" ? -1 : 1 };
  return { row: wrap(row, key === "up" ? -1 : 1, rows) };
}

/** Quick swipes come faster than the TV answers: count on from what was just sent, not from what it last said. */
export interface Sent { value: string; at: number }
export const latest = (sent: Sent | null, told: string, now: number) => sent && now - sent.at < 1000 ? sent.value : told;
