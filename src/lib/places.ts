import { placesOf, type Side } from "./evening.ts";
import type { BlocksEngine } from "@/lib/blocks/engine";
import type { DashEngine } from "@/lib/dash/engine";
import type { GhostEngine } from "@/lib/ghost/engine";
import type { CrewEngine } from "@/lib/crew/engine";
import type { KartEngine } from "@/lib/kart/engine";
import type { DotsEngine } from "@/lib/dots/engine";
import type { PolarEngine } from "@/lib/polar/engine";
import type { PongEngine } from "@/lib/pong/engine";
import type { SlitherEngine } from "@/lib/slither/engine";
import type { Team, WormsEngine } from "@/lib/worms/engine";

/**
 * Who came where, per game, for the score of the evening: the order each game shows in its own results.
 * `over`: the game has a result. A new game adds its two lines here; ArrowJam reports by itself when a song ends.
 */
const game = <G>(over: (g: G) => boolean, places: (g: G) => Side[]) => ({ over, places });
const left = (t: Team) => t.worms.filter(w => w.state === "ok"), hp = (t: Team) => left(t).reduce((n, w) => n + Math.max(0, Math.ceil(w.hp)), 0);

export const SLITHER = game<SlitherEngine>(g => g.phase === "finished", g => placesOf(g.rankings(), (a, b) => b.bank - a.bank || b.kills - a.kills || b.score - a.score, s => [s.player.id]));
/** Whoever came in after the last start took no part. */
export const DASH_ZONE = game<DashEngine>(g => g.phase === "matchover", g => placesOf(g.cubes.filter(c => c.raced), (a, b) => b.wins - a.wins, c => [c.id]));
export const PONG_ARENA = game<PongEngine>(g => g.phase === "over", g => (["left", "right"] as const).map(side => ({ ids: g[side].paddles.flatMap(p => p.id ?? []), place: side === g.winner ? 1 : 2 })));
export const POLAR_BASH = game<PolarEngine>(g => g.phase === "matchover", g => placesOf(g.bears, (a, b) => b.wins - a.wins || b.knocks - a.knocks, b => [b.playerId]));
/** In a draw everybody is level. */
export const WORM_BLITZ = game<WormsEngine>(g => g.phase === "gameover", g => placesOf(g.teams, (a, b) => g.winner === null ? 0 : left(b).length - left(a).length || hp(b) - hp(a) || b.kills - a.kills, t => [t.playerId]));
export const GHOST_HOUSE = game<GhostEngine>(g => g.phase === "matchover", g => placesOf(g.ranking(), (a, b) => b.score - a.score || b.catches - a.catches, a => [a.cpu ? null : a.id]));
export const BLOCKS_SNAKE = game<BlocksEngine>(g => g.phase === "matchover", g => placesOf(g.standings(), (a, b) => b.wins - a.wins, s => [s.id]));
export const KART_RACE = game<KartEngine>(g => g.phase === "over", g => placesOf(g.standings(), (a, b) => b.wins - a.wins, s => [s.cpu ? null : s.id]));
/** One team: everybody shares first place. */
export const CLAY_CREW = game<CrewEngine>(g => g.phase === "over", g => g.ranking().map(id => ({ ids: [id], place: 1 })));
export const DOT_WORLD = game<DotsEngine>(g => g.phase === "matchover", g => g.ranking().map((n, i) => ({ ids: n.cpu ? [] : [n.id], place: i + 1 })));
