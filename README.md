# Nexus Play

A party-game console for the living room: the TV runs the games in a browser, up to 8 phones are the controllers.

## Start a party

Hosting tonight? [docs/PARTY-NIGHT.md](docs/PARTY-NIGHT.md) has the check of the day before, a good order of games and
what to do when something goes wrong.

```bash
npm install      # once
npm run party
```

This builds the pages and starts everything: the pages (port 3000), the game server (port 3001) and Tower Tumble (port 8090).
Tower Tumble has its own repository: put it in `../tower-tumble` and run `npm ci` there once, or set `TOWER_TUMBLE_DIR`.
Without it the other games work and its tile says so. How the two talk: [docs/GAME-CONTRACT.md](docs/GAME-CONTRACT.md).
When it says `Ready`, open `http://localhost:3000` on the TV's computer and press F11 for full screen.
Guests scan the QR code, or type the address next to it and the room code. Ctrl+C stops both.

- `npm start` does the same without building first: quicker when nothing changed since the last `npm run party`.
- Phones must be on the same network, and the firewall must let ports 3000, 3001 and 8090 through.
- The QR code uses this computer's Wi-Fi address, or its cable address without Wi-Fi. If phones can't open it, press
  **Phone can't connect?** on the TV and try the next address; that browser remembers the choice while the address
  exists. `LAN_IP=192.168.1.20 npm run party` fixes one address instead (Windows PowerShell:
  `$env:LAN_IP="192.168.1.20"; npm run party`).
- A phone that opened the page but gets no answer from the game server says so after a few seconds, with what to try.
- The main remote's menus are swiped, on almost the whole screen: **swipe** to move one step (keep the finger down to go
  on), **tap** for OK. In the game menu left and right choose and a tap starts. In the pause menu up and down choose and
  left and right change the TV's volume; restart and return to lobby ask first, with **Cancel** marked. In the set-up
  of PolarBash, WormBlitz and Ghost House up and down pick the setting and left and right change it. Arrow keys and Enter work too.
- Late guests: the room code is always at the top of the screen, and the QR code comes back in the pause menu, in lobbies
  and with the results. Nobody has to stop the game.
- A phone that was closed, locked or lost Wi-Fi gets its own seat back within 45 seconds, score included. Later it is
  still the same player with the same name, but the score of that match is gone.
- Score of the evening: every finished game with at least two people gives points. The TV shows them when you
  come back from such a game, and under **Scores** in the menu. First place gets 10 points, last place 2, the rest in between; teams share a place, and latecomers start level
  with last place. **Scores** in the menu of the main remote (☰) hides it or starts a new evening. The TV's browser remembers it, and
  12 hours after the last game a new evening starts by itself.
- Token Night: when the first phone has joined, the TV asks **Just play** or **Token Night**; the main remote picks. In a Token
  Night everybody has 50 tokens, first place earns 30, and before every game there are 20 seconds to bet on who wins. SpinRoyale
  is played with those tokens: everybody sits down with all they have, and nobody has to bet. Most tokens
  wins: "End the night" under **Scores** shows the winner. **Scores**
  (☰) on the main remote changes it, which starts the score again. Rules, messages and where the work stands: `docs/TOKEN-NIGHT.md`.
- Sound: click once or press a key on the TV after opening the page; browsers keep sound off until then, and the TV says so.
  One volume counts for all games: **M**, **+** and **−** on the TV, or the speaker button on the main remote. The TV remembers it.
- Before a game the TV shows its rules and every phone its controls, for 12 seconds. The main remote or ENTER starts sooner.
  A game that everybody present has already seen starts straight away.

While changing the code, use `npm run dev`; it starts both too, with slower pages. `npm test`, `npm run lint` and
`npm run build` check the work.

## Nexus TV kit

`npm run kit` builds `kit/nexus-play/`: the pages as plain files and one `server.js`, on one port (8091), with nothing to
install. Copy that folder over `tvapp/games/nexus-play/` in Nexus TV. `node server.js` in the folder runs it anywhere with
Node 22.12 or newer. Build from a clean commit: the version in `kit.json` names it. Tower Tumble is on
the menu there too, but not in this folder: Nexus TV starts its server next to this one, on port 8090 (`TOWER_PORT`). Without it
its entry says why, and every other game works.

- `src/lib/kit/site.js` does what Next.js does otherwise: files, phone redirect, headers and `/api`.
- `GET /health` also says `playing`: a game or its rules card is on this computer's own screen. Nexus TV then gives Back to the
  page (pause menu); otherwise Back leaves the console.

## The other games and how many can play

- **DashZone**, 1–8: alone it is a high-score run. With two or more everybody has a cube on the same
  course; the last one running gets a point, first to 3 wins.
- **PongArena**, 1–8: one plays the computer, two duel, three play two against one (someone else is
  alone each game), four play two against two. From five on there is a queue: winners stay.
  Every rally starts gently, the first one of a game slowest, and every hit makes the ball faster. Whoever missed serves from
  their paddle, and holding ▲ or ▼ aims it. The court has three looks, the original dark neon one,
  a board or giant letters: **Look** in the game's menu or on the main remote, or **L** on the TV's keyboard.
- **PolarBash**, 1–4 bears, computer bears fill up; **WormBlitz**, 1–4 teams. With more phones the
  winner stays after a match and the others make room for whoever is waiting.
- **Snake**, 1–8 at once: the old one with square blocks, everyone on one board. Alone you play until you crash, for the best
  score of the evening. With two or more the last snake left wins the round (after 90 seconds: the longest); first to 3, or
  the most wins after 7 rounds. Swipe anywhere on the phone to turn.
- **Ghost House** by Shero, 1–8 at once: one is a ghost only its own phone shows, the others hunt it with flashlights;
  the computer fills up to three. Everyone is the ghost once, or choose the short game (3 rounds at most). It needs
  WebGL 2 on the TV. Rules and code: [docs/ghost-house.md](docs/ghost-house.md).
- **Clay Crew**, 2–8 at once, all on one team: clay astronauts get the key and everybody through the door, in 40 rooms made
  for the number of players. Rules and code: [docs/clay-crew.md](docs/clay-crew.md).

## Speed check on another computer

The game runs in the browser of the computer that shows `/host`; phones only send button presses. So
to know whether, say, an old iMac is quick enough for the TV, open the page there and read the frame rate.

1. On the computer with this project, stop `npm run dev` if it runs (development mode is slower), then:

   ```bash
   npm run party
   ```

2. Find that computer's address: `hostname -I` on Linux (the first number, like `192.168.1.20`),
   `ipconfig` on Windows. A firewall there must let ports 3000, 3001 and 8090 through.
3. On the computer you want to test, on the same network, open `http://<address>:3000/host?fps=1`
   in Chrome. Make the window full screen (F11, or Ctrl+Cmd+F on a Mac), close other programs, and
   plug a laptop into power.
4. Join with at least two phones through the QR code. The more phones, the better the test.
5. Play each game for two minutes. The numbers stand at the top of the screen and start over with
   every game. Read them **before** you go back to the lobby. Don't switch to another window or tab.
6. Write down for every game:

   | Game | Phones | now | avg | worst | longest frame | Felt smooth? |
   |---|---|---|---|---|---|---|
   | SlitherPlay | | | | | | |
   | DashZone | | | | | | |
   | PongArena | | | | | | |
   | PolarBash | | | | | | |
   | WormBlitz | | | | | | |
   | Ghost House | | | | | | |
   | Snake | | | | | | |

   Also note the computer, the browser, the screen's resolution and its refresh rate (usually 60 Hz).

**now** is the last second, **avg** the whole game, **worst** the slowest full second and **longest
frame** the longest hitch. The first second and pauses don't count. On a 60 Hz screen an avg of 58 or more
with a worst above 50 is fine; an avg under 50, or a worst under 30, is visible. A single long frame of
100 ms or so is one hiccup. Without `?fps=1` nothing is measured or shown. On the TV itself, **F** on its keyboard or **▲** in the
menu switches the readout on and off (on Nexus TV there is no address bar to type in).

## SlitherPlay

Open `/host` on the shared screen and have
players scan its QR code or open `/join` on the same network. Select SlitherPlay
and press Enter (or START on a phone). Keep the host tab visible while playing.

- The map fills the whole screen and is black, with a little dust so that one can see oneself move, and a wall of red light
  around it. Time and points stand in one line along the top; the full ranking comes at the end.
- Snakes have shiny scales and the marks of real kinds (each player's colour is a different kind). Only food (berries and
  fireflies), boxes, shots and explosions glow. All of it is painted by the game itself when it starts (`src/lib/slither/textures.ts`);
  there are no picture files.
- One big open map (4800 x 3000) for up to 8 players. The picture follows them: near when they are
  together, further away when they spread, and a small map in the corner shows everybody and every box.
  Wild snakes, steered by the computer, fill the map so that it is busy with two players too
  (12 snakes in all, at least 4 of them wild). They are never in the ranking.
- A snake grows thicker with its length, up to 1.8 times, and hits as thick as it is drawn.
- Ten-minute rounds. Eat berries and fireflies for points and length; cut off another snake for
  100 points. Head-on collisions eliminate both players. Your own tail is safe.
- Steer with the phone joystick; hold Boost to go faster. Boost burns
  earned length, but banked points survive boosts and deaths.
- Boxes with a question mark lie on the map. Drive over one and it gives one of five things:
  a **gun** (every hit makes the other snake a little shorter, always at the end of its tail),
  **wheels** (8 seconds faster, boosting costs nothing, and you drive over other snakes unharmed; who runs into you still crashes), a **shield** (6 seconds nothing can touch you),
  a **magnet** (10 seconds food nearby comes to you) or **mines** (3, dropped behind the tail; they go off
  under anybody else's head and take every tail in reach).
- There are four guns. **Blaster**: 10 quick shots, 2 pieces each. **Shotgun**: 5 wide blasts of 7 pellets, 1 piece each.
  **Laser**: 3 shots that go through everybody on their way, 6 pieces. **Rocket**: 3, slower, and they explode, 8 pieces for
  everybody near. Only a snake that is down to 12 pieces dies of a hit. The shop sells only the blaster, and not while
  the snake has shots left in a better one; the others come out of boxes.
- The same five things are in the shop along the top of the phone. You pay with your own body:
  12, 10, 14, 8 and 10 pieces of length, and never below 12 pieces. Points are never spent.
- Fire is above Boost on the phone: it says which gun and how many shots, shoots for as long as it is held, and
  without shots it drops a mine.
- After a crash, respawn from your phone after a short cooldown. A dashed ring
  provides 2.5 seconds of protection. Highest points wins; eliminations and then
  current length break ties. Start a rematch from any phone or with Enter on the host.
- Desktop controllers also support WASD/arrow keys, Space/Shift to boost, F to fire and 1–5 for the shop.
- Returning to the gallery preserves the connected player roster. If a phone
  disconnects, its seat is held for 45 seconds and it returns by itself. If the host page
  reloads, closes or loses the server, the room is held for 2 minutes: open `/host` in the same browser and everyone
  is still seated, but a running match stops.

The Slither simulation uses a fixed 60 Hz step, spatial collision buckets, capped
body/particle/orb counts, and 10 Hz phone HUD updates.
It runs on the host; phones send controls through the local Socket.io relay.

Verify Slither gameplay and the eight-player network flow with:

```bash
node --test tests/slither*.mjs
```

`node scripts/slither-soak.mjs 100` plays 100 whole rounds without a screen, with one to eight pretend players who
steer, shoot, shop, crash, arrive late and leave, and checks every second of each round that nothing has gone wrong.

## ArrowJam: playing your own songs

1. Open the game on the TV's computer at `http://localhost:3000` and choose **ArrowJam**.
2. **From a phone:** between songs every player's phone has **Add music**. It opens the phone's own file chooser; pick one or more music files or videos (only the sound counts). The phone shows how far each one is, then **On the TV**, or why not. Keep the phone on until it is sent. A song that is playing is never disturbed: whatever is being sent waits until it is over.
   **On the TV's computer:** click **Add my music** with the mouse and pick files, or drag them onto the page.
   MP3 and WAV always work; M4A, OGG, FLAC and the sound of MP4, MOV and WebM videos work in Chrome and Brave. A song may last 20 seconds to 15 minutes and be 200 MB.
3. The TV makes the arrows itself, in a few seconds per song. Pick the song with the main remote.
4. Arrows too fast, too slow or beside the beat? Choose **Fix the arrows**: half or double speed, tap along, earlier or later. This TV remembers it for that song.

The browser on the TV's computer keeps a copy, so the songs are still there after a reload or a restart. Nothing goes to the internet: a song from a phone goes over the home network to the game server, which holds it in a temporary file until the TV has it. Things to know:
- Always open the TV page in the same browser at the same address: `http://localhost:3000` and `http://192.168.…:3000` each have their own songs. A private window forgets them.
- At most 100 songs and 2 GB together. The list shows how much space they take and says so when something can't be kept.
- **Remove songs** (press → on one of your songs) removes that song or all of them, after asking. Your own files are never touched.
- Keep your own copies: a browser may clear what it stored when the disk is nearly full.

How sending is protected (`src/lib/songs/relay.js`): only a seated player of the room gets a permission, for one file, for a short time; the TV fetches it with a key of its own. Sizes are counted while the file arrives, files are named by the server, pages from elsewhere are refused, and the temporary file goes as soon as the TV has it, when anything fails, and at the next start after a crash. It is plain `http`, like the rest of the game, so use your own Wi-Fi. With `npm run party`, the server expects the pages on port 3000 (`PAGE_PORT` if you serve them elsewhere).

The first song starts with **Set up this TV**: a beat plays and everybody swipes up along with it, so the game knows how late the TV's sound is. Do it again after changing the TV, soundbar or picture mode. If the TV says that sound is off, press any key on it once.
