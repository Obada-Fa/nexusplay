/** The one volume of the console. It lives on the shared screen; the main remote only asks for a change. */
export interface Level { volume: number; muted: boolean }
export type VolumeAction = "up" | "down" | "mute";
export const LOUDEST = 10;
export const START: Level = { volume: 8, muted: false };

/** Turning up always gives sound; turning down below the softest step mutes. */
export function change(level: Level, action: VolumeAction): Level {
  if (action === "mute") return { ...level, muted: !level.muted };
  if (level.muted) return action === "up" ? { ...level, muted: false } : level;
  if (action === "up") return { volume: Math.min(LOUDEST, level.volume + 1), muted: false };
  return level.volume > 1 ? { volume: level.volume - 1, muted: false } : { volume: 1, muted: true };
}
/** 3 dB a step, which sounds like equal steps. */
export const gainOf = ({ volume, muted }: Level) => muted ? 0 : 10 ** (-3 * (LOUDEST - volume) / 20);

export function parseLevel(text: string | null): Level {
  try {
    const { volume, muted } = JSON.parse(text ?? "");
    if (Number.isInteger(volume) && volume >= 1 && volume <= LOUDEST) return { volume, muted: muted === true };
  } catch { /* nothing saved, or not ours */ }
  return START;
}
