# Roulette (SpinRoyale): the contract between server, TV and phones

Unlike the other games, the **server runs roulette**: rounds, time, chips, bets and the number. The TV page
and the phones only show what they are told and send what somebody wants to do.

| What | Where |
|---|---|
| Every number (times, chips, rounds, payouts, loan, chaos rounds and their switches) and the name | `src/lib/roulette/constants.js` |
| Types of every message (use these, don't retype them) | `src/lib/roulette/types.ts`, already part of `getSocket()`'s types |
| Rules, no clock or socket | `src/lib/roulette/engine.js` (`wins`, `payout`, `RED`, `BETS` may be imported by a screen) |
| Server part | `src/lib/roulette/server.js`, wired in `server.js` |
| Tests | `tests/roulette.test.mjs`, `tests/roulette-network.test.mjs` |

## Starting, restarting, ending

These are the console's usual events. Roulette is the game whose `gameName` is exactly `ROULETTE_NAME` (`"SpinRoyale"`).

| TV sends | Effect |
|---|---|
| `game_started {gameIndex, gameName: "SpinRoyale", rules}` | A **new** game: new `gameId`, everybody has 100. With `rules: true` the clock waits until `rules_done {}`. Also "Play again" and "Restart game". |
| `game_ended {roomCode}` | The game is dropped: no more states, no score. |
| `game_started` with another name | Same, then the other game. |

**Never send `game_started` to get the screen back after a reload**: that starts over. See "TV reload".

Phones get `session_state` (with `gameName`, `paused`, `rules`, `revision`) and `game_started` as for any game.

## Events of roulette

`roomCode` is the four-digit string. `round` is the `round` of the state the person acted on.
`tap` is any whole number that is new for every tap (for example a counter starting at `Date.now()`):
a message that arrives twice counts once.

### Phone → server, all answered through the acknowledgement

```ts
socket.emit("roulette_bet",   { roomCode: "4242", round: 1, bet: "red", amount: 10, tap: 1771 }, answer => {});
socket.emit("roulette_undo",  { roomCode: "4242", round: 1, tap: 1772 }, answer => {});   // takes back the latest bet
socket.emit("roulette_again", { roomCode: "4242", round: 1 }, answer => {});             // "Same again"
socket.emit("roulette_done",  { roomCode: "4242", round: 1 }, answer => {});
// answer: { ok: true }  or  { ok: false, error: "chips" }
```

- `bet`: `"red" | "black" | "low" | "high" | "dozen1" | "dozen2" | "dozen3" | "n0" … "n36"`.
- `amount`: a whole number from 1 to the chips in hand. "All" is the phone sending `me.chips`.
- Who bets is taken from the connection. A player id in the message is ignored.
- Use `socket.timeout(5000)` and don't let a tap be queued while disconnected (`if (!socket.connected) return`).

| `error` | Meaning | Suggested words |
|---|---|---|
| `bad` | malformed message | (a bug; show nothing) |
| `player` | this connection is not a player of this room | "Join again" |
| `game` | no roulette is running | (nothing) |
| `round` | the message was for another round | "Too late" |
| `phase` | betting is over, or you play from the next round | "No more bets" |
| `paused` | the clock stands still | "Paused" |
| `bet` | unknown bet | (bug) |
| `amount` | not a whole positive number | (bug) |
| `chips` | not enough chips (also "Same again") | "Not enough chips" |
| `limit` | 100 bets on the table already | "That's enough bets" |
| `duplicate` | this `tap` was already counted | (nothing) |
| `nothing` | nothing to undo, or no earlier bet to repeat | (nothing) |
| `already` | Done pressed twice, or "Same again" with bets already placed | (nothing) |
| `half` | Last spin: Done before `me.mustStake` is on the table | "Bet at least N first" |
| `rate` | too many taps (12 at once, then 8 a second) | (nothing) |

### Either screen → server

```ts
socket.emit("roulette_sync", { roomCode: "4242" });   // answered with roulette_state; 4 at once, then 2 a second
```

**Send it when your component mounts**, after listening for `roulette_state`: the state is often sent before
a new screen listens. Silent if no roulette is running.

### TV → server

```ts
socket.emit("roulette_scored", { gameId });   // the places were given to the score of the evening
```

### Server → TV and phones

`roulette_state`: the whole state, each time something changes (a bet, a phase, a player, pause) and after
`roulette_sync`. Nothing is sent just because time passes. Each message replaces the last one.
The TV gets `TvState`, each phone its own `PhoneState`.

## The state

Both:

```ts
gameId: string          // new for every game
phase: "bets" | "closed" | "spin" | "result" | "finished"
round: number           // 1…8
rounds: number          // 8
chaos: "golden" | "lastspin" | null     // rounds 3 and 6; round 8
gold: number[]          // 3 numbers in a golden round (may include 0), else []
msLeft: number          // left in this phase when sent; 0 in "finished"
msTotal: number         // length of the phase; 0 in "finished"
paused: "tv" | "rules" | "menu" | "empty" | null
history: number[]       // last 5 winning numbers, newest first; this round's only from "result" on
```

`TvState` adds:

```ts
role: "tv"
number: number | null   // the winning number, from "closed" on; null in "bets"
players: [{ id, name, color, here, gone, playing,
            chips,      // in hand, not on the table
            loan,       // lent by the house: show as "IOU"
            total,      // chips + unpaid bets - loan: the order of players. Bets are paid when "result" begins:
                  // from then on it is chips - loan, though bets and staked still show the round
            place,      // among those playing; null if not playing (in "finished": null if they never had a bet)
            bets: [{ bet, amount }],   // one line per bet, amounts added
            staked, done, auto,        // auto: how much of staked the house put on Red
            won }]      // chips that came back this round, set from "result" on
final: null | { places: [{ ids: [playerId], place }], report: boolean }   // only in "finished"
```

`PhoneState` adds:

```ts
role: "phone"
number: number | null   // ONLY in "result" and "finished"
of: number              // how many players `place` is among
me: null | { id, playing, chips, loan, total, place, bets, staked, done, auto, won,
             mustStake,   // Last spin: at least this much on the table; else 0
             canUndo, canAgain }   // meaningful while phase is "bets" and not paused
```

`me` is null only for somebody who arrived after the game finished.

Example (phone, after a result):

```json
{ "role": "phone", "gameId": "7f0c…", "phase": "result", "round": 2, "rounds": 8, "chaos": null, "gold": [],
  "msLeft": 5000, "msTotal": 5000, "paused": null, "history": [7, 22], "number": 7, "of": 3,
  "me": { "id": "Qx…", "playing": true, "chips": 130, "loan": 0, "total": 130, "place": 1,
          "bets": [{ "bet": "red", "amount": 20 }], "staked": 20, "done": true, "auto": 0, "won": 40,
          "mustStake": 0, "canUndo": true, "canAgain": false } }
```

## Telling the time

Never compare clocks. When a state arrives: `deadline = performance.now() + msLeft`, and count down to it
locally. While `paused` is not null, show `msLeft` standing still. The next phase starts when the server says
so, not when your countdown reaches 0.

| Phase | Length | What happens |
|---|---|---|
| `bets` | 25 s; 3 s once everybody there pressed Done | Changing a bet takes your Done back and gives the time back |
| `closed` | 2 s | The number has been drawn |
| `spin` | 9 s | The ball must lie still when this ends |
| `result` | 5 s | Chips are paid at its start |
| `finished` | until the TV starts or ends a game | |

## What the phone shows

| State | Phone |
|---|---|
| `session.hostAway` | the console's own "waiting for the TV" (already there) |
| `session.rules` | the console's rules card (needs the tile step; until then `paused: "rules"` → "Get ready") |
| `paused` not null | the console's menu covers it (`menu`); otherwise "Paused" |
| `me.playing` false | "You're in from the next round" (ignore chips) |
| `bets` | chips in hand, six bet buttons and Lucky number, chip picker 5 / 10 / 25 / All, Undo (`canUndo`), Same again (`canAgain`), Done (`done`), countdown. Say "No bet? 5 go on Red". Golden round: the three numbers. Last spin: "Bet at least `mustStake`" |
| `closed` | "No more bets" and your bets (`auto` > 0: "5 put on Red for you"; in last spin `auto` can be more) |
| `spin` | "Watch the TV". No number |
| `result` | number and colour, won or lost (`won - staked`), chips now, place. `total < 0` or `loan > 0`: show the IOU. `chips` 0 before round 8 is over: "The house lends you 50" |
| `finished` | your place of `of`, your total |

Words for the bets: Red, Black, Low 1–18, High 19–36 "pays 2×"; a dozen "pays 3×"; Lucky number "pays 36×".
"Pays" means what comes back in total. In a golden round, if the winning number is golden: 72× on that
number, 3× on the other winning bets, 4× on a winning dozen. Take the numbers from `constants.js`.

## What the TV has to do

- **Restore after a reload or a lost connection.** The server keeps the game and stops its clock
  (`paused: "tv"`). After `host_create_room` answers, `session_state.gameName === "SpinRoyale"` means: open the
  roulette screen without sending `game_started`, then `roulette_sync`. The same `gameId` and `number` come back.
  In `spin`, plan the ball for the `msLeft` there is, or go straight to the number if it is too short.
- **Pause, rules card, leaving** are the console's own (`remote_command`, `rules_done`, `game_ended`).
  "Restart game" (`remote_execute {action: "restart"}`) must work on a restored screen too.
- **The score of the evening:** when `final.report` is true, give `final.places` to `settle` **once per
  `gameId`** (keep a ref: more states may arrive before the server hears you), then send `roulette_scored`.
  It is false for one player alone, and a stopped game never reaches `finished`.
- **Spin:** the number is known in `closed`. Start the ball so that it rests when `spin` ends.

## Rules that are not obvious

- **The clock stops** while the TV is away (phones can't bet then), during the rules card, in the menu,
  and while no phone at all is connected. Time left is kept. The design said "after the fixed time" for a
  missing TV page; stopping was chosen instead, so that nobody is bet for while they cannot act.
  A TV that stays away for 2 minutes closes the room, as for every game.
- **No bet:** 5 (or what is left) go on Red at the end of betting, only for a connected player who was in the
  room when the round's betting began.
- **Last spin:** at least half of the chips, rounded up. What is missing goes on Red, on the same terms.
  Done is refused until then.
- **Loan:** whoever has 0 chips when betting begins gets 50.
- **Latecomer:** gets the chips and debt of the last player. At once while betting is open, else next round.
- **Lost or departed phone:** bets stay and pay. The same phone coming back has its chips again.
- **Places:** by `total` (chips in hand, plus bets not yet paid, minus the loan), equal totals share a place. At the end only those who had a bet at least once.

## Left for the tile step (roulette is not in the menu yet)

1. `src/lib/games.ts`: add `{ id: "roulette", name: ROULETTE_NAME, … }`.
2. `src/lib/game-count.js`: 11 → 12 (server.js takes the number from there).
3. `src/lib/rules.ts`: `RULES.roulette` (tests require one per game; max 3 lines of 42 characters, and `middle` or `left`+`right`).
4. `src/components/rules-card.tsx` `LOGO`, `src/components/game-icons.tsx`, `thumb-picture.tsx` if it needs one.
5. `src/app/host/page.tsx`: `GAME_META.roulette` with `public/games/roulette.webp`; render the TV screen; the
   restore above; keep it out of the canvas and snake paths; `ended` / `inviting` for the join card.
6. `src/app/join/page.tsx`: render the phone screen when `session.gameName === ROULETTE_NAME`, next to
   `TowerPhone` (this can be done with the phone screen, before the tile).
7. `README.md` / party guide: name the game.

To try a screen before the tile exists, a small script can be the TV:
`host_create_room {roomCode, hostKey}`, then `game_started {gameIndex: 0, gameName: "SpinRoyale"}`.
`ROULETTE_TIME_SCALE=0.2` on the game server makes all phases five times shorter (tests only).
