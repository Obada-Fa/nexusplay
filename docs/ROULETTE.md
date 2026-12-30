# Roulette (SpinRoyale): the contract between server, TV and phones

Unlike the other games, the **server runs roulette**: rounds, time, chips, bets and the number. The TV page
and the phones only show what they are told and send what somebody wants to do.

| What | Where |
|---|---|
| Every number (times, chips, rounds, payouts, loan, chaos rounds and their switches) and the name | `src/lib/roulette/constants.js` |
| Every bet: its id, its numbers, its place on the table, and which bet lies at a point | `src/lib/roulette/table.js` (plain JavaScript; server, TV and phones use it) |
| What fingers on the phone's table mean | `src/lib/roulette/touch.ts` |
| Types of every message (use these, don't retype them) | `src/lib/roulette/types.ts`, already part of `getSocket()`'s types |
| Rules, no clock or socket | `src/lib/roulette/engine.js` (`wins`, `payout`, `BETS` may be imported by a screen) |
| Server part | `src/lib/roulette/server.js`, wired in `server.js` |
| Tests | `tests/roulette.test.mjs`, `tests/roulette-network.test.mjs`, `tests/roulette-phone.test.mjs`, `tests/roulette-touch.test.mjs`, `tests/roulette-camera.test.mjs` |

## Starting, restarting, ending

These are the console's usual events. Roulette is the game whose `gameName` is exactly `ROULETTE_NAME` (`"SpinRoyale"`).

| TV sends | Effect |
|---|---|
| `game_started {gameIndex, gameName: "SpinRoyale", rules}` | A **new** game: new `gameId`, everybody has 100. With `rules: true` the clock waits until `rules_done {}`. Also "Play again" and "Restart game". |
| the same with `chips: {playerId: number}` | Played with the tokens of a Token Night, see below. Anything but whole numbers from 0 to `maxChips` is refused, and no game starts. |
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

- `bet`: one of the 157 ids in `table.js`; anything else is refused (`bet`). See "The bets".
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

#### The bets

| Bet | Ids | How many | Comes back in total | On a golden number |
|---|---|---|---|---|
| Red, black, low, high, odd, even | `red` `black` `low` `high` `odd` `even` | 6 | 2× | 3× |
| Dozens, columns | `dozen1`…`dozen3`, `col1` (1, 4 … 34) `col2` `col3` (3, 6 … 36) | 6 | 3× | 4× |
| One number | `n0`…`n36` | 37 | 36× | 72× |
| Two neighbours | `n17-20`, `n17-18`, `n0-1` `n0-2` `n0-3` | 60 | 18× | 36× |
| Three | a row `n16-17-18`, `n0-1-2` `n0-2-3` | 14 | 12× | 24× |
| Four | a corner `n16-17-19-20`, `n0-1-2-3` | 23 | 9× | 18× |
| Six | two rows `n16-17-18-19-20-21` | 11 | 6× | 12× |

An id on numbers is always those numbers from small to large. 0 loses for every bet that does not name it.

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
tokens: boolean         // played with the tokens of a Token Night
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
| `bets` | 35 s; 3 s once everybody there pressed Done | Changing a bet takes your Done back and gives the time back |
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
| `bets` | the whole table (below), chips in hand, the place (`place` of `of`), chip picker 5 / 10 / 25 / All, Undo (`canUndo`), Same again (`canAgain`), Done (`done`), countdown. Say "No bet? 5 go on Red". Golden round: the three numbers. Last spin: "Bet at least `mustStake`" |
| `closed` | "No more bets" and your bets (`auto` > 0: "5 put on Red for you"; in last spin `auto` can be more) |
| `spin` | "Watch the TV". No number |
| `result` | the whole screen gold with `won - staked` counting up, or dark with what was lost; number and colour, the bets, chips now, place. `total < 0` or `loan > 0`: show the IOU. `chips` 0 before round 8 is over: "The house lends you 50" |
| `finished` | your place of `of`, your total |

"Pays" means what comes back in total. Take the numbers from `constants.js`, the words from `betName` in `phone.ts`.

### The table on the phone

Drawing, zooming and working out which bet a finger means all happen on the phone; the server gets one short
`roulette_bet` per finished bet. Upright 0 is at the top, on its side it is on the left (as on the TV).

| Fingers | Whole table | Zoomed in |
|---|---|---|
| One, tapped | bets when it lifts | the same, after 280 ms: until then it may be the first of a double-tap |
| One, sliding | aims; lifting bets, lifting beside the table does not | moves the table and bets nothing; hold still for 260 ms first, and it aims |
| Two | zoom, up to 3.2×; never a bet, until both are up | the same |
| Double-tap | two taps are two bets (there is nothing to go back to) | back to the whole table, no bet; a third quick tap is ignored |

While a finger aims, the covered numbers light up and the line above the table names the bet and what it pays.
`pointercancel`, turning the phone and the end of the round bet nothing.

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
- **Chips** (`stage/chips.js`): on a number, a line or a corner everybody's chips are one pile exactly there; on the
  large fields each player has their own place. At `result` only the bets that won stay, and their fields light up.
- **Who won:** at `result` everybody with `won > staked`, biggest win first, stands beside the number; if there is
  nobody, it says so. Cards of winners are gold and larger, those of losers dark with what they lost.
- **Extra effects** (flying chips and sparks when somebody wins): a switch at the top right while people bet, by mouse or
  with the key E. Off at first, remembered on that computer (`localStorage`, `nexus-roulette-effects`). Off, nothing of
  it exists (`stage.extras`). When `Pace` makes the picture smaller, it is off for the rest of that game and the switch
  says "Too slow here". The flat table has no effects and no switch.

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

## With the tokens of a Token Night

`tokens: true` in every state (rules and reasons: `docs/TOKEN-NIGHT.md`, "Roulette"). Different from the above:

- Everybody plays with all their own tokens. No loan, no automatic bet, no last spin (`TOKEN_RULES`). Payouts and golden rounds are the same.
- Whoever comes later is `playing: false` until the TV has said what they have (`roulette_seat`), then they are in at once, or from the next round if the bets are closed. Whoever has no tokens left stays `playing`, but the betting doesn't wait for them.
- `finished` comes early when nobody in the room has chips left. `final.report` is always false: the TV gives the tokens back itself (`Evening.rise`) and goes on to the payout, so there is no "Play again".
- No screen may promise a loan or a bet by the house. The rules card is `RULES["roulette-tokens"]`.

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
