# Dot World

A strategy game on an Earth made of dots, for 1 to 8 players plus computer nations. The Earth is split into 123 lands with
real borders and names. It is night: the land is dark, the towns are small lights, and the nations are bright colours.
The TV shows the Earth big, zoomed in on what the people are doing, with a small map of the whole world and who owns how
much. Every phone has its own Earth to turn, zoom and tap.

This is the first playable part of the new game: lands, resources, five buildings, soldiers and tanks. Planes,
helicopters, ships of war, rockets and the Big One are not in yet.

## How it plays
1. **Lobby.** The main remote sets the computer players and the length (8, 12 or 20 minutes). Everybody taps Ready.
2. **Choose a land** (25 seconds). Tap a land. Computer nations make room, people don't. You start with most of that land,
   a headquarters and ten soldiers.
3. **War.** One of your armies is always picked: it has a white ring. Tap a land and it marches there and takes it dot
   by dot. Buildings and units come from the two rows at the bottom of the phone.
4. **The end.** Whoever owns 60% of all land wins at once; otherwise the most land when the time is up.

In the first minute nobody can enter another nation's land.

## Lands and resources
A land is yours when you hold more than half of its dots. Every land gives one thing, shown under its name.

| Resource | Pays for |
|---|---|
| Gold | every building |
| Food | soldiers |
| Steel | tanks and towers |
| Oil | tanks |

Every nation also earns a little of everything by itself, and half of that without a headquarters.

## Buildings
The headquarters builds one building at a time. Choose it, wait until it is ready, then tap one of your lands to place it.
Every further building of a kind costs 30% more. A building is destroyed when its dot is taken; those dots fall last.

| Building | Price | Time | What it does |
|---|---|---|---|
| Headquarters | 150 gold to rebuild | 8 s | Builds everything. Without it you can't build. |
| Works | 60 gold | 5 s | Its land gives two and a half times as much. One per land. |
| Barracks | 70 gold | 6 s | Trains soldiers. |
| Tower | 50 gold, 20 steel | 6 s | Shoots every enemy in its land. Nobody takes a dot there while it stands. One per land. |
| Tank factory | 100 gold, 40 steel | 8 s | Builds tanks. |

The menu opens step by step: Works when you hold two lands, Barracks after your first Works, Tower and Tank factory
after your first Barracks. Time opens each step too, so nobody is stuck. The first tap on anything says in one sentence
what it does.

## Armies
An army stands in a land or is on its way, and every soldier and tank in it is drawn. Tap a land to send the picked army
there, tap another of your armies to pick that one, or drag an army to where it should go. A far land is fine: the army
takes every land on the way and then goes on by itself, and a row of dots shows its way. It crosses a narrow sea by ship.
"Half" sends half of an army. The phone always says what is worth doing next, and the bubble on the map says what the
last tap did.

| Unit | Price | Time | Good against | Loses to |
|---|---|---|---|---|
| Soldiers (5) | 20 food | 5 s | Empty land | Tanks, towers |
| Tank | 30 steel, 10 oil | 9 s | Soldiers, towers | Many soldiers, other tanks |

Where two nations' armies stand in one land they fight, and nobody takes a dot there until one side is gone. Nothing in a
fight is left to chance. Whoever loses a land is told why: no army was there, the army was beaten, or the tower was broken.

## Where things are
- `src/lib/dots/grid.ts`, `land.ts`: the dots, and which are land. Made by `node scripts/dot-world.mjs` from coastlines drawn by hand in that file.
- `lands.ts`: which land every land dot belongs to, and what each land gives. Made by `node scripts/dot-lands.mjs` from the borders of Natural Earth (public domain) in `art/dots/geo/`; the lists of which countries are split or joined are in that script.
- `world.ts`: neighbours, coasts, lands, borders and the ways over the sea. The same on the TV and on phones.
- `engine.ts`: all rules, prices and the computer nations. Runs only on the TV.
- `models.json`, `models.ts`: buildings, soldiers, tanks and ships as clouds of dots, see `docs/dot-world-models.md`.
- `render.ts`: the globe (WebGL: the Earth and its borders in one call, everything that stands on it in a second one). `audio.ts`: all sounds and the music, made in code.
- `src/components/dots/`: the TV screen, the phone screen and the phone's globe (2D canvas, draws only on a change).
- `tests/dot-world.test.mjs`: the lands, the rules, whole computer matches and the relay.

The phones get their numbers about 7 times a second and the map about 3 times a second, as run lengths of owners.
Add `&fps=1` to the TV's address to see how long a picture takes.
