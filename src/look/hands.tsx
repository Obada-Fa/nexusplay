import type { CSSProperties } from "react";
import { ThumbPicture } from "@/components/thumb-picture";
import { RULES } from "@/lib/rules";
import type { GameInfo } from "@/types/socket";

/** What the thumbs do in this game: the picture in the game's own colour, and a few words under it. */
export function Hands({ game, className, words }: { game: GameInfo; className: string; words: string }) {
  const { left, middle, right } = RULES[game.id];
  return <figure className={className} style={{ ["--gc" as string]: game.id === "snake" ? "#5fe3a6" : game.color } as CSSProperties}>
    <ThumbPicture game={game.id} />
    {/* PongArena's buttons are above each other, and so are their words. */}
    <figcaption className={words} style={game.id === "pong" ? { flexDirection: "column", gap: 0 } : undefined}>{[left, middle, right].map(text => text && <span key={text}>{text}</span>)}</figcaption>
  </figure>;
}
