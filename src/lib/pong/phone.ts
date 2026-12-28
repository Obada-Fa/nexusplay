import type { PongStatus } from "@/types/socket";
import type { PongEngine } from "./engine";

/** What a phone needs to know, with everything that is not on the TV: how far the game goes, and who is waiting. */
export function phoneStatus(g: PongEngine, id: string): PongStatus {
  const three = g.left.paddles.length + g.right.paddles.length === 3 && !g.queue.length;
  return { ...g.status(id), line: g.queue.map(p => p.name), turns: three };
}
