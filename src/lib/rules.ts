/** Seconds the rules card stays when nobody touches anything. */
export const RULES_SECONDS = 12;

/** One thing a thumb does: which part of the phone, and the words under the picture. */
export interface Rules { lines: (players: number) => string[]; left?: string; right?: string; middle?: string }

// At most three lines, short enough to read from the sofa. The numbers are those of the engines (tests/rules.test.mjs compares them).
export const RULES: Record<string, Rules> = {
  snake: {
    lines: () => ["Eat to grow. Don't crash.", "Boxes hold guns, wheels and more.", "Most points after 10 minutes wins."],
    left: "Drag to steer", right: "Boost, and fire",
  },
  dash: {
    lines: n => n > 1 ? ["Everyone runs the same course.", "Hit something and you're out.", "Last one running wins. First to 3."] : ["Jump over everything on the course.", "Hit something and the run is over.", "Beat your best score."],
    middle: "Tap anywhere to jump",
  },
  pong: {
    lines: n => ["Don't let the ball past your side.", n > 2 ? "In a team, each guards half the side." : "Every hit makes the ball faster.", n > 4 ? "First to 3 wins. Winners stay on." : "First to 5 wins."],
    left: "Hold to go up", right: "Hold to go down",
  },
  polarbash: {
    lines: () => ["Push the other bears off the ice.", "The ice breaks: stay off the edge.", "Last bear standing. 3 rounds wins."],
    left: "Drag to walk", right: "Tap to ram",
  },
  worms: {
    lines: () => ["Take turns: walk, aim, fire.", "Wind bends the rockets. Water kills.", "Last team alive wins. Party is short."],
    left: "Walk and aim", right: "Hold, then let go",
  },
  rhythm: {
    lines: () => ["Watch the arrows fall on the TV.", "At the line, swipe the same way.", "The closer in time, the more points."],
    middle: "Swipe anywhere",
  },
  tower: {
    lines: n => ["Take turns firing at the other tower.", n > 2 ? "Two on a side: you fire in turns." : "Falling down hurts as well.", n > 4 ? "Last side standing wins and stays." : "Last side standing wins."],
    middle: "Pull back, let go to fire",
  },
  ghost: {
    lines: () => ["One of you is a ghost, unseen on the TV.", "Light burns it. Batteries run out fast.", "The ghost wins by grabbing everyone."],
    left: "Drag to walk", right: "Drag to shine",
  },
  dots: {
    lines: () => ["Stand in a land to take it.", "Hit from behind: double.", "Take capitals. Most lands wins."],
    left: "Drag to walk", right: "Tap or hold",
  },
  blocks: {
    lines: n => ["Eat to grow. The game gets faster.", "Don't hit a wall or a snake.", n > 1 ? "Last one left wins. First to 3." : "One crash ends it. Beat your best."],
    middle: "Swipe anywhere to turn",
  },
  kart: {
    lines: () => ["Your kart drives itself. Stay in view!", "Drive into a box, then tap your weapon.", "Last one left wins. First to 3."],
    left: "Hold to steer left", right: "Hold to steer right",
  },
  crew: {
    lines: () => ["You are one team. Get the key to the door.", "Everybody has to get through, so help.", "You can stand on friends and throw them."],
    left: "Hold to walk", right: "Jump, and grab",
  },
  roulette: {
    lines: () => ["Bet on your phone before time is up.", "Rarer bets pay more. No chips? You get 50.", "Most chips after 8 rounds wins."],
    middle: "Pick a chip, then tap your bets",
  },
  "roulette-tokens": {
    lines: () => ["You play with your own tokens.", "Bet on your phone. Rarer bets pay more.", "No bet? Then you keep your tokens."],
    middle: "Pick a chip, then tap your bets",
  },
};
/** Which rules a game has now: in a Token Night roulette is played without the help of the house. */
export const rulesOf = (game: string, tokens: boolean) => tokens && `${game}-tokens` in RULES ? `${game}-tokens` : game;

/** The card is for whoever hasn't seen it: a game everybody here already got the rules of starts straight away. */
export class RulesSeen {
  private seen = new Map<string, Set<string>>();
  needed(game: string, here: string[]) {
    const seen = this.seen.get(game);
    return !seen || here.some(id => !seen.has(id));
  }
  shown(game: string, here: string[]) {
    const seen = this.seen.get(game) ?? new Set<string>();
    for (const id of here) seen.add(id);
    this.seen.set(game, seen);
  }
}
