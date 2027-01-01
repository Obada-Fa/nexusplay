# Token Night

A way to play the whole evening: winning earns tokens, everybody bets tokens on the games, and the same tokens go to
the roulette table. Agreed with the owner on 30 December 2026. Local branch `token-night`; **nothing is pushed or goes to
the TV until the owner says so.**

## What the owner agreed to

1. **Start.** Once the first phone has joined, the TV asks **Just play** or **Token Night**; the main remote picks. It can be changed later under Scores.
2. **Tokens** replace the points. Everybody starts with 50. First place earns 30; second place 15 when there are three or more sides; teammates split it.
3. **Bets.** After a game is picked there are about 20 seconds to bet on the phone: 5 free tokens, plus up to 5 of your own. A correct bet pays 2x with two sides, 3x with more.
   - Whoever sits out bets on **a person** and wins if that person's side wins.
   - Whoever plays may only bet on **themselves** (betting on somebody else would pay them to lose).
4. **One match per bet.** After the match the TV shows who won what, then the menu. Whoever sat out longest plays next.
5. **Roulette.** Take up to half your tokens to the table; what is left goes back to your total. No house loan, no automatic bet, no forced last spin. A lucky number still pays 36x.
6. A draw or a stopped game gives your own tokens back.

**The winner of the night** is whoever has the most tokens. The main remote ends the night under Scores ("End the night: who won?"), once a game has been played and nothing is running. The TV shows the winner and everybody's place, each phone its own place.
It stays until the main remote starts a new night or keeps playing; keeping on changes no tokens. People with equally many tokens share the win.

Later, not now: spending tokens (the owner's idea: hinder another player in the next game, or buy a colour or a look), picking partners (fewest tokens picks first, never the same partner twice in a row) and a finale with double tokens.

Look: this belongs to the console, so it has the console's look (`src/look`). No glow, neon, blur, glass, shiny gradients or emojis.

## Design

**The TV keeps the tokens**, like the evening score now (`src/lib/evening.ts`, in this browser's storage). The server checks
who sends a bet and passes it on. Roulette is the exception: the server runs it.

**Bets come before `game_started`.** `launchGame` in `src/app/host/page.tsx` opens the betting; when it closes, today's path runs
unchanged (rules card, then `begin`). No game is running on the server meanwhile, so nothing in the games has to change.
The betting screen shows the game's one-line description, because its rules card comes afterwards.

**Stakes are only taken at the payout**, never when the bet is placed. A stopped game, a closed page or a lost server then costs nobody anything.

### Rules in one place: `src/lib/night.ts` (pure, tested, no clock of its own)

| Part | Rule |
|---|---|
| Earnings | From the `Side[]` every game already gives to `settle`. As with points, it takes two sides with people. 30 / 15 / 0, split among teammates; tied sides share the average of their places. Whole numbers. |
| Seats | PongArena, PolarBash, WormBlitz, ArrowJam and Tower Tumble seat 4; in the others everybody plays. Order: longest since they last played, then who joined first. Phones that are away are passed over. |
| Pays | Fixed when the betting opens, and shown: 2x in PongArena and Tower Tumble or with at most two people playing, otherwise 3x. |
| Winning | The person backed is in a side with first place. |
| Net | Won: `(free + own) * pays - own`. Lost: `-own`. |
| Money back | Everybody shares one place; the person backed is not in the result; the bettor backed somebody else but ended up playing. |
| Limits | One bet each, which can be changed until the betting closes. Own part 0 to 5, never more than the balance. |
| Closing | After 20 s, or 3 s after everybody who is here pressed Done, or when the main remote presses Start now. |
| Skipped | With fewer than two people here. |
| Latecomer | 50 before the first game, afterwards level with the lowest balance of those who are here. |

`Evening` gets a mode: `null` (not asked yet), `"points"` or `"tokens"`, saved with the rest. A new evening, or one older than 12
hours, asks again. Saved evenings without a mode that already have games are `"points"`. `load` limits `gained` to 0..10 today: tokens need more, and
negative numbers. Storage can be edited by anybody, so every loaded value is checked.

### Who plays

The engines seat people in the order they are added, so the console only has to put the line-up first before `begin`: rebuild
`playersRef.current` (PongArena, ArrowJam, Tower Tumble) and `snakesRef.current` (PolarBash, WormBlitz) in that order. Checked by reading the engines, not by
running them: add a test for each of the five.

Several games go on by themselves (PongArena after 7 s when people wait). In Token Night, `settle` ends the round: take the first result only,
ignore rematch requests, leave the game's own results up for about 4 s, then do what `executeRef.current("lobby")` does and show the payout.
"Restart" in the menu keeps the bets; "Return to lobby" gives them back.

### Messages

| Event | From, to | Content and checks |
|---|---|---|
| `night_choose` | main remote to server to TV | `{roomCode, mode}`. Only the main remote (`controls`). |
| `night_bet` | phone to server | `{roomCode, round, on, own, done}`. Player from the connection, never from the message; `on` is a player in the room; `own` a whole number 0..5; rate limited with `Bucket` like roulette. |
| `player_night_bet` | server to TV | The same with `playerId`. The TV checks the rules again. |
| `roulette_seat` | TV to server | `{gameId, playerId, chips, from?}`: somebody came to the roulette table later. Only from the room's TV, 0 to 50,000. |
| `night_skip` | main remote to server to TV | Start now. |
| `host_night` | TV to server | Only from the room's TV. Whole state after each change, checked and cut to size; the server keeps it for phones that reload. |
| `night_state` | server to one phone | Mode, phase (`choose`, `bets`, `reveal`: who backs whom, `over`: the game's own results, `payout`, or none), round, game, `msLeft`, pays, whom this phone may back, its own bet, balance and result. |

Who has bet is visible on the TV at once; on whom only when the betting closes. Times are sent as `msLeft`, clocks are never compared.
When the TV goes away the phase ends and nobody loses anything.

### Screens

- **TV** (`src/look/tv-night.tsx`): the choice, the betting (game, who plays, who has bet, countdown), the payout (each person's change, then the standings). `TvHome` gets them as views; its keyboard rules apply. `TvScores` says tokens.
- **Phone** (`src/look/phone-night.tsx`): the choice for the main remote (swipe and tap, like the menu), the bet (people as large buttons in their colours, own part 0..5, Done), the result. Every phone shows its own tokens at the top, always, also during games; at the roulette table they go up and down with it (`Evening.holding`). The Scores panel switches the mode and asks first.

### Roulette

The new table (branch `claude/roulette-table-5885b3`) is merged here, so its files may be changed like any other.

- **It is a casino: you walk in with your tokens and play.** Nothing is asked first. Everybody with a phone in the room sits at the table with all the tokens they have, and whoever doesn't want to bet just doesn't. The owner's decision of 30 December 2026, after trying a first version
  with a buy-in ("take 20 with you") and viewers: too complicated.
- **`game_started` carries `chips`**, `{playerId: tokens}`. The server (`broughtBy`) wants whole numbers from 0 to 50,000 (`maxChips`) and refuses the whole message otherwise. Somebody who isn't in the room is passed over: they may have left a moment ago.
  Without `chips` it is the usual game. With them the engine uses `TOKEN_RULES`: no loan, no automatic bet, no forced last spin (round 8 is an ordinary round). The payouts and the golden rounds stay. Every state says `tokens: true`, and the screens take their words from that.
- **Whoever comes later** plays too: the server shows them as not `playing` yet, the TV answers with `roulette_seat` and what they have, and they are in at once while the bets are open, else from the next round. Somebody who left and came back under another number gets
  their old seat (`from`), with the bets that still lie there.
- Whoever has lost everything stays at the table without tokens; nobody waits for them to press Done. The game ends after the round in which nobody who is in the room has tokens left. If nobody has any to begin with, the game is played with the house's chips, as in Just play.
- **The tokens stay part of the balance during the game.** `Evening.table` remembers what each person had and the last `total` the TV received, and is saved at every change. At the end `rise` adds `left - in`, once: taking the table away, remembering the paid
  `gameId` and the new balances are one write to the storage. There is no 30 for the winner. Then the usual payout and standings.
- **Stopped** ("Return to lobby"): the last `total` counts, so bets that are not paid yet come back. If nothing changed there is no payout and it isn't counted as a game.
- **Restart** is a stop and a new game with what everybody has left, so the main remote can't undo a loss with it.
- **Reload of the TV**: the game goes on, with the saved table. If the server doesn't have the game any more (it was restarted), everybody gets the last known `total` back at once, without a payout screen. If the game had been paid already, the TV goes back to the menu.
- A new evening, or another mode, forgets an open table: the balances start over anyway.

## Build order and checks

1. Rules and tokens, with tests. 2. The choice at the start. 3. Betting and payout. 4. Roulette. One local commit per step.

- [x] Tests for every row of the rules table, saved data that was tampered with, and the messages (a stranger, a wrong round, too many taps).
- [x] The five games with four seats take the line-up the console gives them.
- [x] A simulated evening with 8 phones, headless, on private ports: PongArena, a game for everybody, a stopped game, a phone that drops while betting, a TV reload.
- [x] Just play is the same as before.
- [x] Look at the screens at 1920x1080, and phones upright and sideways.
- [x] `npm test`, `npm run lint`, `npm run build`.
- [x] Roulette with the same tokens (step 4): tests for every rule above, and a simulated evening with 8 phones.
- [x] A headless evening with tokens for every game except TowerTumble, which has its own server. Most games were ended early by the test, so this checks result, payout and balances, not whole matches.
- [ ] Real phones and the real TV: only the owner can do this.

## Where it stands

Update this after every finished step, so another session can go on from here.

- 30 December 2026: design written. No code yet. `node_modules` is not installed in this worktree (`npm ci`).
- 30 December 2026: **step 1 done**: `src/lib/night.ts` (rules, `Betting` for one game's bets), `Evening` with `mode`, `choose`, `pay`, `expire`, and `tests/night.test.mjs`. The five games with four seats
  do take the line-up in the order they are given it (tested in the engines). First place means first of the people: computers take no place, as with the points.
- To install on this drive: `npm ci --ignore-scripts` (Node 22). `chmod` does nothing here, so esbuild can't run from `node_modules` and `tests/kit.test.mjs` needs `ESBUILD_BINARY_PATH` set to an executable copy of `node_modules/@esbuild/linux-x64/bin/esbuild` elsewhere.
- 30 December 2026: **step 2 done**: the choice on the TV (`tv-night.tsx`) and on the main remote (`phone-night.tsx`), the switch under Scores, the balance in the phone's bar. Changing the mode is a new
  evening in that mode, so it asks first. The messages are in `src/lib/night-server.js`; one game after the other is `src/lib/night-flow.ts` (phases `bets`, `reveal`, `over`, `payout`). The flow already runs in
  `src/app/host/page.tsx`, but its screens are step 3. Until roulette is done (step 4), SpinRoyale in a Token Night is played with its own chips and changes no tokens.
- Testing by hand or headless: the page always looks for the game server on port 3001. If another Nexus Play runs there, a test page joins **that** one. Map the port in the test browser
  (`--host-resolver-rules="MAP night.localhost:3001 127.0.0.1:<own port>"`) and open `http://night.localhost:<page port>`.
- 30 December 2026: **step 3 done**: betting, reveal, payout and standings on the TV (`tv-night.tsx`) and the phone (`phone-night.tsx`), wording in `src/look/night-words.ts`. Simulated headless with 8 phones: PongArena
  with a phone that drops and comes back while betting, DashZone for everybody, a TV reload while betting, a stopped WormBlitz. Just play was run with 5 phones. Phones were simulated at 390x844, 844x390 and 320x568 among others.
- 30 December 2026: **step 4 not started**: `claude/roulette-table-5885b3` has no commits of its own yet and `origin/main` doesn't have that work. Once it is merged: merge `origin/main` here and build the section "Roulette" above.
  Until then SpinRoyale in a Token Night starts without bets, uses its own chips and changes no tokens.
- 30 December 2026: the new roulette table was merged into `token-night` (`c3c3c4d`), and **step 4 is done**: the section "Roulette" above. Simulated headless on a production build with 8 phones: a buy-in, 8 rounds, people going broke, a TV reload in round 2, the payout with the right
  balances, then PongArena with bets. A second run with 4 phones: Restart, nobody buying in, a stopped game, and normal roulette in Just play. Not tried: real phones, the real TV, and the 3D table with tokens (headless shows the flat one).
- 30 December 2026: **the end of the night** (phase `final`, `NightFlow.finish`, `evening_turn` with `end`) and the run through the other games. Next: the owner tries it on the TV, then decides what tokens can buy.
- 30 December 2026: after the owner's first try on the TV the buy-in and the viewers are gone (see "Roulette"), and the phones always show their tokens.
- `npm test` needs Node 22 (`registerHooks`); the system's own Node may be older.
- When testing headless, run one simulated evening at a time and not next to the test suite: with two at once the waits run out.
