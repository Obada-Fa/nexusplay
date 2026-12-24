# One console: Nexus Play and Tower Tumble

Plan only, 2026-12-24. Nothing here is built. The owner decides before any code.

**Goal:** one screen, one QR code, one name per person. Everybody scans once, picks any game including Tower Tumble, and returns to the same menu afterwards.

## Where we are

| | Nexus Play | Tower Tumble |
|---|---|---|
| Built with | Next.js 16 and React, plus `server.js` | Vite, TypeScript, Express |
| Ports | 3000 (pages) and 3001 (Socket.IO) | 8090 (both) |
| Room | 4-digit code, up to 8 phones | one room, no code, 2 places and a CPU |
| Game runs in | the host browser | the host browser |
| Returning phone | key on the phone, seat held 45 s | token on the phone |
| Who may host | anyone who reaches the server | only the same PC |
| Stats | none | names, wins, head-to-head, in a file outside the kit |
| On Nexus TV | no | yes: `kit.json`, one `server.js`, `www/`, started by `tower_tumble.py` in a kiosk browser |

Both use Socket.IO, and in both the host browser runs the game while the server relays phone input. That makes combining them realistic.

## Options

### A. Launcher in front of separate games
The menu opens the chosen game's own address on the TV and sends the phones there and back.
- **For:** smallest change; a broken game can't break the others.
- **Against:** phones reload at every switch, each game keeps its own room, reconnect and menu, and a phone that misses the switch is lost. Names and stats have to be passed along in the address.
- **Effort:** S–M. **Risk:** low technically, high for the feel: it stays several apps.

### B. Console shell with a game contract (recommended)
Nexus Play becomes the console. It owns the room, QR code, names, seats, menu and stats, and that frame stays on screen the whole time. A game is a package that follows a small contract and runs inside the frame, on the TV and on the phone. Tower Tumble keeps its own repository and code and gets a thin adapter.
- **For:** one join, phones never leave the page, one menu and Leave button everywhere, every later game gets all of it for free. Tower Tumble keeps its tests and still runs alone.
- **Against:** the contract has to be right, and Tower Tumble's server must learn to accept players from the console.
- **Effort:** M for the console, M for Tower Tumble, M for Nexus TV. **Risk:** medium, and it can be stopped after each step.

### C. Full port into Nexus Play
Rewrite Tower Tumble's phone page, lobby and server part inside this repository.
- **For:** one codebase and one style.
- **Against:** throws away a working protocol and many of its 386 tests, stops new Tower Tumble features meanwhile, and ties the game to the console, which clashes with the planned stand-alone web version (its backlog item 29).
- **Effort:** L. **Risk:** high, with little that a player would notice over B.

## Recommendation: B, in steps

### The contract
Start from the kit Nexus TV already reads (`id`, `name`, `version`, `minNode`, `start`, `port`, `health`, `host`, `join`) and add `players: {min, max}`, `art` and `contract: 1`. The console and the game's two pages exchange a few messages:

| Direction | Message | Meaning |
|---|---|---|
| console → game | `init {players: [{id, name, color, seat}], you?}` | who plays; a phone also learns who it is |
| console → game | `players` | someone joined, dropped, returned or left |
| console → game | `pause`, `resume`, `restart`, `stop` | from the console menu |
| game → console | `ready` | loaded |
| game → console | `result {matchId, ranking: [{id, place, score}], vsCpu}` | end of a match, for the stats |

The five current games use the same contract as built-in modules, without a frame. That also splits the 990-line host page into one file per game.

### Joining
- One QR code and code, always from the console, visible in the menu and as a small label in every game.
- A phone joins the console once. When Tower Tumble starts, the phone page shows the game's phone page in a frame; the console bar with the name and Menu stays above it.
- Tower Tumble has 2 places. With more people, the menu asks who plays; the others watch, and winner-stays is an option.
- **Watch out:** Tower Tumble lets only the same PC host, judged by network address. If the console forwarded phone traffic to it, every phone would look like the same PC and could host. So phones connect to port 8090 directly, and the console gives each player a one-time ticket that Tower Tumble's server checks. The host check stays as it is.

### Names and stats
- The console owns a player: a random key on the phone, the name and the colour. The seats built today are the start of this.
- Stats move to one file next to Tower Tumble's, outside the program folder, so updates keep it: games, wins, places per game, and head-to-head.
- Tower Tumble treats the same name as the same person. Its history can be imported by name the first time, after asking. Without the console it keeps its own file.
- Only the console's host reports results; phones can't.

### Back to the menu
- Menu on the main remote and Escape on the TV work in every game, because the console draws them. "Return to lobby" sends `stop`; if the game doesn't answer in 2 seconds the console removes the frame anyway.
- Tower Tumble's own Leave and Restart buttons are hidden while it runs in the console.

### Nexus TV
- Today Nexus Play can't ship as a kit: it needs Next.js and `node_modules` at run time and two ports. Its pages are static, so a static export served by `server.js`, bundled into one file on one port, fits the existing kit format. Next's export doesn't support the phone redirect (`src/proxy.ts`), the header setting or a per-request `/api/local-ip`, so those three move into `server.js`.
- `tower_tumble.py` reads a kit from one fixed folder. It becomes a general kit runner that can start two kits, with Nexus Play as the tile that opens the browser. Tower Tumble's own tile can stay during the change.
- The console works with arrows, Enter and Escape. Still to check: that the TV remote sends those keys to the kiosk browser. The frame must have the keyboard focus when a game needs it.
- **Unknown:** speed on the iMac. PolarBash and WormBlitz draw a lot and have only been run on this PC. Measure this first.

## Steps

| Step | Result you can try | Size |
|---|---|---|
| 0 | Nexus Play running on the iMac in a browser, frame rate noted per game | S |
| 1 | Nexus Play as a kit: one port, one file, started by Nexus TV (built 2026-12-24, `npm run kit`; without Tower Tumble) | M |
| 2 | Contract, with the five games split into modules; no visible change | M |
| 3 | Tower Tumble inside the console on this PC: one QR code, back to the menu | M |
| 4 | Shared names, stats and hall of fame | M |
| 5 | Both kits on Nexus TV, one tile | M |

Stopping after step 3 still leaves a working combined console.

## Risks

| Risk | What we do |
|---|---|
| iMac too slow for two canvas games | step 0 before anything else; lower canvas resolution on the TV if needed |
| Two repositories drift apart | contract version in `kit.json`; the console refuses an unknown one with a clear message |
| Phones on plain http: no wake lock, no install to the home screen | accept for now; https on a home network needs a domain and certificate, a separate decision |
| Console and game both try to handle a dropped phone | console decides; the game only hears `players` |
| Tower Tumble's web version (item 29) needs the same split | do the ticket and seat code once, in Tower Tumble's shared folder |

## Questions for the owner

1. Agree with option B, starting with the speed check on the iMac?
2. Does Tower Tumble keep its own tile on Nexus TV, or only appear inside Nexus Play?
3. Import the existing Tower Tumble stats by name into the shared list?
4. More than two people in Tower Tumble: winner stays, or choose each time?
5. Is the console called Nexus Play on the TV too?
