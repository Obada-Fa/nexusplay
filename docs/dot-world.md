# Dot World

A strategy game on an Earth made of dots, for 1 to 8 players plus computer nations. The TV shows the globe, a small map of the whole world and who owns how much. Every phone has its own Earth to turn, zoom and tap.

## How it plays
1. **Lobby.** The main remote sets the computer players and the length (5, 8 or 12 minutes). Everybody taps Ready.
2. **Choose a place** (25 seconds). Tap anywhere on land. Computer nations make room, people don't.
3. **War.** Pick an order at the bottom of the phone, then tap the map.
4. **The end.** Whoever owns 60% of all land wins at once; otherwise the most land when the time is up. A nation under 8 dots falls to whoever attacks it.

| Order | Price | What it does |
|---|---|---|
| Soldiers | free | Send 25%, 50%, 75% or all of them. They take the land next to yours; across the sea they go by ship (three at a time). |
| Base | 60 gold | Land within 6 dots costs attackers about four times as much, the base itself twelve times, and it falls last. Shoots down a rocket every 25 seconds. Rockets start here. |
| City | 90 gold | Room for 120 more soldiers. |
| Mine | 70 gold | 1 gold a second, 3 on or next to a gold spot. |
| Rocket | 80 gold | Clears a small spot and the building on it. Limited range. |
| Atomic bomb | 350 gold | Clears a country. Nobody can enter the burnt land for about 40 seconds. Nothing stops it. |

Every further base, city or mine costs 45% more. Taken cities and mines change hands, bases are lost. Soldiers grow with land and up to a limit; an army that is spread thin is cheap to attack.

Late guests take over the biggest computer nation. Who leaves hands their nation to the computer.

## Where things are
- `src/lib/dots/grid.ts`, `land.ts`: the dots, and which are land. Made by `node scripts/dot-world.mjs` from coastlines drawn by hand in that file (`--show` prints the map).
- `world.ts`: neighbours, coasts, names of places, gold spots. The same on the TV and on phones.
- `engine.ts`: all rules, prices and the computer nations. Runs only on the TV.
- `figures.ts`: soldiers, ships, buildings and rockets, as dots. `render.ts`: the globe (WebGL, about 21,000 points in one call and the figures in a second one).
- `src/components/dots/`: the TV screen, the phone screen and the phone's globe (2D canvas, draws only on a change).
- `tests/dot-world.test.mjs`: the rules, whole computer matches and the relay.

The phones get their numbers about 7 times a second and the map about 3 times a second, as run lengths of owners.
