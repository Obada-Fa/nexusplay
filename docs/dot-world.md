# Dot World

A fast war game for 1 to 8 players plus computer nations, played by everybody on one map on the TV. Every player is a
general with a flag; his soldiers are tiny dots, hundreds of them, who march behind him in rows and columns. The phone is only a stick and one button: there is no map on
it, so everybody looks at the TV.

The map is flat and at night: the sea is dark, every land has its real shape, its border and its name, and the only dots
on it are soldiers. There is one map so far (Europe).

## The rules
1. **Walk.** Drag anywhere on the phone. Your army marches behind your flag and turns to face where you go. Over the
   sea you sail, slower.
2. **Take a land.** Stand in it. A bar under your name fills, and the land fills with your colour. A bigger army is faster, a bigger
   land and a land that belongs to somebody are slower. 25 of your soldiers stay there as its guards, in a small
   square with a frame round it.
3. **Grow.** Every land you own that hangs together with your capital keeps sending you new soldiers. They run to
   wherever you are, in a line.
4. **Fight.** Armies that touch lose one soldier for one soldier, so the bigger army is left standing. A land's guards
   have to be beaten the same way before the land can be taken, and a land is not taken while its owner stands in it.
5. **From behind counts double.** Every army faces the way it walks; a small arrow before its front row shows where.
   Whoever is hit in the half he has his back to loses two soldiers for one. On the march an army turns fast, but
   once it fights it turns to its enemy only slowly, so it matters where you come from. Two armies can take one
   between them.
6. **Capitals.** The land you start in is your capital: it has a star and 75 guards. A capital takes twice as long to
   take, and its owner is warned. Whoever takes it gets half of that nation's lands at once, the nearest first, with
   their guards. What is left gets a new capital: where most of it hangs together, and there the land with the most guards.
7. **Things fall on the map.** After 10 seconds and then every 16, a box lands in a land far from everybody. The
   general who gets there first has it: 100 soldiers, horses (1.8 times as fast for 15 seconds) or a cannon (the
   next army or guards he touches lose 60 at once). A beaten general loses what he picked up.
8. **Forts, farms and ports.** About one land in five is special, with a round sign and a word under its name; they
   are chosen anew for every match, and nobody starts in one. In a **fort** the guards count double: an attacker
   loses two soldiers for every guard. A **farm** counts as two lands for new soldiers: it sends them twice as fast
   and feeds 50 more. Whoever owns a **port** sails as fast as he walks, and so do the parts he sends ahead.
9. **The crown.** Whoever has more lands than everybody else, and at least 3, wears a crown on his name. He keeps it
   while nobody has more than he has. Whoever beats his army gets 100 soldiers, who run to the winner from where it
   happened. The crown stays with the lands, not with the winner.
10. **The shield wall.** Stand still for a second where there is nothing for you to take (a land of your own, or the
    sea) and your army closes into a ring with a line round it. A ring has no back, so nothing counts double against
    it, and a charge breaks on it. It does not close once the fight has begun: whoever is caught is caught. It opens
    the moment you walk. In a land that is not yours, standing still takes the land instead.
11. **The charge.** Walk straight ahead at full speed for 1.3 seconds (the thumb may wander a little) and your army
    is 1.4 times as fast, with white arrows before it and lines trailing behind. When it hits an army, its blows
    count double for one second; from behind as well, they count three times. A turn, slowing down or a fight ends
    the charge. Against a shield wall it does nothing. Horses and a charge do not add up: the faster of the two counts.
12. **Cut the line.** A new soldier who runs into an enemy army on his way is lost. Stand between a general and his
    lands and nobody reaches him. An army that is busy fighting catches nobody, and neither does a general who is
    just back. It costs the army in the way nothing.
13. **Cut-off lands.** A land sends soldiers only while it hangs together with its owner's capital, through his own
    lands. Lands hang together where they touch, and across a short stretch of sea (the dotted lines on the map:
    Britain and France, Spain and Morocco, and so on). A land that is cut off is struck through and says CUT OFF. It
    still counts as a land for winning, and its guards stay. Take the land in the middle of somebody's country and
    everything behind it stops sending.
14. **Beaten?** You are back after 3 seconds, in your capital or another land of yours, with a small army. Nobody is ever out.
15. **Win.** Whoever holds 60% of the lands wins at once; otherwise the most lands when the time is up (3, 5 or 8 minutes).

The button: a **tap** leaves 50 more guards in the land you stand in, if it is yours. **Holding** it sends half of
your army straight ahead on its own (you need 60 soldiers, and can have two such parts out). A part takes every land
on its way, leaves guards there like a general, fights whoever it meets and can be hit from behind. After 7 seconds
of marching, or at the edge of the map, what is left of it runs back to you.

## The screens
- **TV.** The whole map; it moves in on the people's generals when they are close to each other and back out when they
  spread. A bar along the top shows every nation's lands, the most first. A general out of the picture keeps his name
  at the edge.
- **Phone.** Your soldiers, your lands, your place and the clock, in your colour; the stick; the button. On a computer
  the arrow keys or W A S D walk, the space bar leaves guards and E sends half ahead.
- **Lobby.** The main remote sets the computer players and the length. Everybody taps Ready and the match starts at
  once: everybody gets a home far from the others. After a match, Play again starts the next one.

Late guests take over the biggest computer nation. Who leaves hands their nation to the computer.

## The numbers
All in `src/lib/dots/engine.ts`, at the top: 100 soldiers at the start, 1.6 seconds for a free land of middle size with
100 soldiers, a new soldier from every land every 0.7 seconds (up to 150 plus 50 for every land, never more than
1000), 45 soldiers lost each side in a second of fighting. A computer nation gets the colour that looks least like
the colours already on the map. Computer generals are a little slower than people, run from a bigger army, go after a
much smaller one, turn to face one of their own size, run home when their capital is attacked, fetch what falls
close to them, go for a capital they can take, send half ahead when they are big, like forts, farms and ports better
than plain lands, leave guards in a fort, go further and risk more for the general with the crown, and go for the
leader's lands when somebody is close to winning. They would rather take a land that hangs together with their own
than one far off, go for a land that joins their own cut-off lands again or cuts an enemy's off, and half of the time
they see a charge coming and stand still so that it breaks on their shield wall. They charge whenever their way is
long and straight. Words like "FROM BEHIND ×2", "CHARGE ×2" and "CUT OFF" show on the TV only when a person is in it.

## Where things are
- `scripts/dot-lands.mjs` makes `src/lib/dots/lands.ts`: all 124 lands of the Earth with their real shapes, from the
  borders of Natural Earth (public domain) in `art/dots/geo/`. Big countries are split, small ones joined; the lists
  are in that script. Two lands share the very same line, so there is never a gap.
- `world.ts`: one map (a piece of the Earth laid flat), which lands are in the match, which land lies where, and
  which lands hang together (`link`: neighbours, plus lands within 1.25 units of each other across the sea; an island
  further out, like Iceland, gets the shortest way to the rest). A new map is one line in `MAPS`.
- `engine.ts`: all rules and the computer nations. Runs only on the TV.
- `render.ts`: the picture, on a plain 2D canvas. The map is drawn once on a canvas of its own and only repainted where
  a land changes hands; every frame it is copied and the soldiers and flags are drawn on top. A soldier is a speck
  about three pixels across; where each one stands in the block is counted from the middle outwards, so a new one
  joins at the edge and nobody else has to move.
- `audio.ts`: all sounds and the music, made in code.
- `src/components/dots/`: the TV screen and the phone screen.
- `tests/dot-world.test.mjs`: the map, every rule, whole computer matches and the relay.

Add `&fps=1` to the TV's address to see how long a picture takes.
