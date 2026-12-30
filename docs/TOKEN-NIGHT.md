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

Later, not now: picking partners (fewest tokens picks first, never the same partner twice in a row) and a finale with double tokens.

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
| `night_skip` | main remote to server to TV | Start now. |
| `host_night` | TV to server | Only from the room's TV. Whole state after each change, checked and cut to size; the server keeps it for phones that reload. |
| `night_state` | server to one phone | Mode, phase (`choose`, `bets`, `reveal`: who backs whom, `over`: the game's own results, `payout`, or none), round, game, `msLeft`, pays, whom this phone may back, its own bet, balance and result. |

Who has bet is visible on the TV at once; on whom only when the betting closes. Times are sent as `msLeft`, clocks are never compared.
When the TV goes away the phase ends and nobody loses anything.

### Screens

- **TV** (`src/look/tv-night.tsx`): the choice, the betting (game, who plays, who has bet, countdown), the payout (each person's change, then the standings). `TvHome` gets them as views; its keyboard rules apply. `TvScores` says tokens.
- **Phone** (`src/look/phone-night.tsx`): the choice for the main remote (swipe and tap, like the menu), the bet (people as large buttons in their colours, own part 0..5, Done), the result. The balance is always visible between games. The Scores panel switches the mode and asks first.

### Roulette (last step)

Do not touch `src/lib/roulette/*`, `src/components/roulette-*` or `tests/roulette*` before the branch `claude/roulette-table-5885b3` is committed and merged:
another session is changing them. Then merge that work into this branch and:

- The betting time becomes the buy-in: 0 up to half the balance, rounded down.
- `game_started` carries the chips per player, checked on the server (whole numbers, players of this room). The engine takes them instead of `startChips`, and the loan, the automatic bet and the last spin are off for this game. Normal roulette stays as it is.
- Whoever brings nothing, or arrives later, watches. The game ends early when nobody has chips left.
- At the end, balance changes by `total - bought in`, once per `gameId`. There is no 30 for the winner. If the game is stopped, the last `total` the TV received counts (it includes bets that are not paid yet).
- Roulette goes on after the TV page is reloaded, so the buy-ins are saved with the evening.

## Build order and checks

1. Rules and tokens, with tests. 2. The choice at the start. 3. Betting and payout. 4. Roulette. One local commit per step.

- [x] Tests for every row of the rules table, saved data that was tampered with, and the messages (a stranger, a wrong round, too many taps).
- [x] The five games with four seats take the line-up the console gives them.
- [x] A simulated evening with 8 phones, headless, on private ports: PongArena, a game for everybody, a stopped game, a phone that drops while betting, a TV reload.
- [x] Just play is the same as before.
- [x] Look at the screens at 1920x1080, and phones upright and sideways.
- [x] `npm test`, `npm run lint`, `npm run build`.
- [ ] Roulette with the same tokens (step 4), waiting for the roulette branch.
- [ ] A headless run with tokens of the other games. Only PongArena, DashZone and a stopped WormBlitz were run; the rest go through the same `settle`, but nobody has watched them do it.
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
- When testing headless, run one simulated evening at a time and not next to the test suite: with two at once the waits run out.
