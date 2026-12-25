/** What the shared screen has to say besides the game or the menu: one line, the most urgent first. */
export interface Happening {
  /** "lost": the game server is out of reach and was there before. "never": it hasn't answered yet, and an attempt failed. */
  server: "ok" | "lost" | "never";
  soundOff: boolean;
  /** Names of players whose phone lost its connection; their seats are held. */
  lost: string[];
  /** The game that stopped because this screen dropped out. */
  interrupted: string;
}

/** The same message from long to short; whoever shows it takes the first that fits. Empty: nothing to say. */
export function message({ server, soundOff, lost, interrupted }: Happening): string[] {
  if (server === "lost") return ["Lost the game server. Trying again…", "Server lost…"];
  if (server === "never") return ["The game server doesn't answer. Trying again…", "No server…"];
  if (soundOff) return ["Sound is off. Press a key or click on this TV.", "Sound is off. Press a key here."];
  if (lost.length === 1) return [`${lost[0]} lost connection. Seat held.`, `${lost[0]} lost connection.`, "1 player lost connection."];
  if (lost.length) return [...lost.length === 2 ? [`${lost.join(" and ")} lost connection. Seats held.`] : [], `${lost.length} players lost connection. Seats held.`, `${lost.length} players lost connection.`];
  if (interrupted) return [`This screen reconnected, so ${interrupted} was stopped.`, `${interrupted} was stopped.`];
  return [];
}
export const firstThatFits = (texts: string[], room: number, width: (text: string) => number) => texts.find(text => width(text) <= room) ?? texts.at(-1) ?? "";
