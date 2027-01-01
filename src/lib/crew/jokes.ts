import type { CrewEvent, EventKind } from "./engine.ts";

/** What the astronauts say. Short enough to read while something is already going wrong again. */
const SAYS: Partial<Record<EventKind, string[]>> = {
  oof: ["Too heavy!", "Get off my head!", "My back!", "What did you eat?"],
  throw: ["I can fly!", "Put me dooown!", "Not again!", "Tell my mum!"],
  key: ["Mine!", "I have it!", "Shiny!", "Follow me!"],
  enter: ["Bye!", "First!", "Hurry up!", "See you!"],
  caught: ["I moved a toe!", "It was asleep!", "My nose itched!"],
  cannon: ["Wheeee!", "Wrong waaay!", "I regret this!"],
  load: ["Is this safe?", "Cosy in here.", "Don't press it yet!"],
  toot: ["Excuse me!", "Ahh, better.", "That was the floor.", "Turbo!", "Beans!"],
  boing: ["Boing!", "Wooohoo!", "Too high!", "My lunch!"],
  hen: ["Got you!", "Nice birdie!", "It pecked me!", "New hat!"],
  pass: ["Hot! Hot!", "Catch!", "Take it!", "Your turn!"],
  burn: ["AAAH!", "My fingers!", "Hot hot hot!"],
  right: ["Easy!", "I'm a genius!", "Next one!"],
  wrong: ["Oops.", "My thumb slipped!", "Who told me that?", "I can't read!"],
  splat: ["Mmm, cream!", "My face!", "Is it cherry?", "Who ordered pie?", "Needs sugar."],
  fake: ["That was paint!", "Nobody told me!", "WHAAAT"],
};
/** What the others say about it. */
const OTHERS: Partial<Record<EventKind, string[]>> = {
  fall: ["It wasn't me!", "Seriously?", "Who pushed?", "Ha ha ha!", "Every time!", "I saw nothing."],
  toot: ["Ewww!", "Who was that?!", "Open a window!", "I can't breathe!"],
  caught: ["Shhh!", "I said STOP!"], burn: ["Pass it faster!", "Told you!"], wrong: ["Nooo!", "The other one!", "Read it again!"], splat: ["Ha ha ha!", "Good shot!"], choo: ["Bless you!", "Gross!", "Hold on!"], wake: ["Don't. Move.", "Statue!"], crack: ["One at a time!", "You ate too much!"], flag: ["We did it!", "Good team!", "Almost!"], cluck: ["Catch it!", "Left! LEFT!", "Come here!"],
};
/** The station itself, when somebody fell. "@" is the name. */
const FELL = ["@ found the hole!", "@ forgot the floor.", "Gravity 1, @ 0.", "@ went to look for something.", "Everybody thank @!", "@ did that on purpose.", "Bye bye, @!", "That was not the plan, @.", "@ is now a pancake.", "Who taught @ to walk?"];
const TOGETHER_FELL = ["Whose button was that?", "Great teamwork. Really.", "It was somebody else's button!", "Nobody is to blame. Everybody is."];
const DONE = ["Everybody is through!", "Nobody got lost!", "How did that work?", "The station is impressed.", "Even the chicken clapped!", "You call that a plan?", "Messy, but it counts!"];

export interface Line { who: string; text: string }
/** Picks who says what. Never two at once, and never the same line twice in a row. */
export class Jokes {
  private quiet = 0; private last = ""; private random: () => number;
  constructor(random: () => number = Math.random) { this.random = random; }
  private one(list: string[]) { const rest = list.filter(t => t !== this.last); return this.last = rest[Math.floor(this.random() * rest.length)] ?? list[0]; }
  hear(events: readonly CrewEvent[], dt: number, crew: readonly string[]): Line | null {
    this.quiet -= dt; if (this.quiet > 0) return null;
    for (const e of events) {
      const own = e.who && crew.includes(e.who) ? SAYS[e.kind] : undefined, others = crew.filter(id => id !== e.who), theirs = others.length ? OTHERS[e.kind] : undefined;
      if ((!own && !theirs) || this.random() > (e.kind === "cluck" || e.kind === "oof" ? 0.3 : 0.75)) continue;
      const mine = own && (!theirs || this.random() < 0.55); this.quiet = 1.5;
      return mine ? { who: e.who!, text: this.one(own) } : { who: others[Math.floor(this.random() * others.length)], text: this.one(theirs!) };
    }
    return null;
  }
  fell(name: string | undefined) { return name ? this.one(FELL).replace("@", name) : this.one(TOGETHER_FELL); }
  done() { return this.one(DONE); }
}
/** Everything that can be said, for the test. */
export const ALL_LINES = [...Object.values(SAYS), ...Object.values(OTHERS)].flat();
