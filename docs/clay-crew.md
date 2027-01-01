# Clay Crew

Friends help each other through the rooms of a broken space station. Asked for on 1 January 2027: the idea of Pico Park, other graphics, many levels, funny, for three people and for more. The owner chose clay, astronauts and "make them funnier". All rooms are our own.

- **Rules** (`src/lib/crew/engine.ts`): get the key, open the door, everybody goes through. Walk, jump, grab. Stand on helmets, push, carry and throw each other. A fall takes the whole team back to the last flag; there is no game over. Five cleared rooms are a chapter: then the evening gets its points, the same for everybody.
- **Rooms** (`src/lib/crew/levels.ts`): one entry in `LEVELS` is one room, made for the number of players. A jump is 2.35 high and about 4.4 wide, a friend to stand on adds 1.3.
- **Picture** (`clay.js`, `stage.js`): everything is modelled in code, no files. Lumps that move together are one shape. `Pace` draws it smaller on a slow screen.
- **Tests**: `tests/helpers-crew.mjs` has players made of code, and in `WAYS` how every room is done. `tests/crew-rooms.test.mjs` plays every room with 2 to 8. A new room needs its way there.

Ten of the planned 40 rooms are in: two or three more of each kind come after the owner has played these.

Not done: the frame rate on the real TV laptop isn't measured.
