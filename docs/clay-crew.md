# Clay Crew

Friends help each other through the rooms of a broken space station. Asked for on 1 January 2027: the idea of Pico Park, other graphics, many levels, funny, for three people and for more. The owner chose clay, astronauts and "make them funnier". All rooms are our own.

- **Rules** (`src/lib/crew/engine.ts`): get the key, open the door, everybody goes through. Walk, jump, grab. Stand on helmets, push, carry and throw each other. A fall takes the whole team back to the last flag; there is no game over. Five cleared rooms are a chapter: then the evening gets its points, the same for everybody.
- **Rooms** (`src/lib/crew/levels.ts`): one entry in `LEVELS` is one room, made for the number of players. A jump is 2.35 high and about 4.4 wide, a friend to stand on adds 1.3.
- **Picture** (`clay.js`, `stage.js`): everything is modelled in code, no files. Lumps that move together are one shape. `Pace` draws it smaller on a slow screen.
- **Tests**: `tests/helpers-crew.mjs` has players made of code, and in `WAYS` how every room is done. `tests/crew-rooms.test.mjs` plays every room with 2 to 8. A new room needs its way there.

All 40 rooms are in. The owner liked the first ten and asked for many more that need thinking and team play, and "how funnier, how better". Rooms 11 to 40 bring:

- **Talking** (`engine.secret`): each phone shows only a part of the colour code, or some of the fake planks.
- **Thinking**: scales that want an exact number (`exact`), doors turned round by every press (`flips`), buttons for one friend only (`who`) or that stay down for a moment (`hold`), planks that carry one (`planks`).
- **Chaos**: every phone moves the next astronaut (`wrong`), one jump for all (`everyJump`), a key that burns (`hot`), left is right (`dizzy`), ice, pies, a sneeze (`sneeze`), chickens, springs, and beans: Toot pushes you up and blows away whoever is behind you.
- **Jokes** (`jokes.ts`): speech bubbles, what the station says after a fall, and a hat in the next room for whoever did something most (`honours`).

When the door is open it stays open after a fall. In the cannon rooms and the sneeze room only the one who falls goes back.

Not done: the frame rate on the real TV laptop isn't measured.
